/**
 * MISUS — P16 / NC18 (§32, §33) Security Hardening, Universal HTTP Gate & Anti-Coercion Module
 *
 * Pure-logic security primitives and Express middleware enforcing:
 * - Universal SATYA governance lock across all HTTP routes (blocking release_global=true, satyaActive=false,
 *   bypass flags, and prototype pollution keys);
 * - Anti-replay nonce & timestamp freshness registry;
 * - Strict anti-coercion numeric/integer/boolean input validators (blocking bool->number, null->0, ""->0, NaN);
 * - CSV formula injection sanitization (=, +, -, @, \t, \r);
 * - Strict HTML/XSS & Markdown injection sanitization + CSP header helper;
 * - Hardened SSRF URL guard (blocking credentials, non-443 ports, backslashes, numeric/octal/IPv6 loopback/private/CGNAT hosts).
 */
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { NextFunction, Request, Response } from 'express';

export const ALLOWED_PUBLIC_OFFICIAL_HOSTS = new Set<string>([
  'servicodados.ibge.gov.br',
  'apisidra.ibge.gov.br',
  'apidatalake.tesouro.gov.br',
  'apidadosabertos.saude.gov.br',
  'www.ipeadata.gov.br',
]);

export const ALLOWED_HOST_PATH_PREFIXES: Record<string, string[]> = {
  'servicodados.ibge.gov.br': ['/api/v1/localidades', '/api/v3/agregados', '/api/v1/projecoes'],
  'apisidra.ibge.gov.br': ['/values/', '/desctabapi.aspx'],
  'apidatalake.tesouro.gov.br': ['/ords/siconfi/tt/'],
  'apidadosabertos.saude.gov.br': ['/cnes/', '/macrorregiao', '/v1/'],
  'www.ipeadata.gov.br': ['/api/odata4/'],
};

export const REPORT_HTML_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/**
 * Neutralizes CSV/Spreadsheet formula injection (CWE-1236) by escaping any untrusted
 * string or non-plain formula value beginning with =, +, -, @, \t, or \r.
 */
export function sanitizeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '"⊥"';
    return `"${String(value)}"`;
  }
  const raw = String(value).replace(/\u0000/g, '');
  // Any string starting with whitespace/control chars + formula trigger (=,+,-,@,\t,\r) is neutralized with leading single-quote
  const trimmedForTrigger = raw.replace(/^[\x00-\x08\x0b\x0c\x0e-\x20]+/, '');
  const isFormulaTrigger =
    /^[=+\-@\t\r]/.test(raw) || /^[=+\-@\t\r]/.test(trimmedForTrigger);
  const safe = isFormulaTrigger ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Strict HTML escaping covering &, <, >, ", ', and / (XSS prevention).
 */
export function escapeHtmlStrict(input: unknown): string {
  return String(input ?? '')
    .replace(/\u0000/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Sanitizes untrusted strings embedded in Markdown/text exports against inline active HTML/script/XSS vectors.
 */
export function sanitizeMarkdownText(input: unknown): string {
  return String(input ?? '')
    .replace(/\u0000/g, '')
    .replace(/<\s*\/?\s*(?:script|iframe|object|embed|svg|style|form|input|meta|link)\b[^>]*>/gi, '[TAG_HTML_BLOQUEADA]')
    .replace(/\bon(?:error|load|click|mouseover|focus|submit)\s*=/gi, '[ATTR_BLOQUEADO]=')
    .replace(/\b(?:javascript|vbscript|data:text\/html)\s*:/gi, '[ESQUEMA_BLOQUEADO]:');
}

/**
 * Validates href/src URLs against javascript:, data:, vbscript:, and control chars.
 */
export function sanitizeSafeHref(href: string): string | null {
  const cleaned = (href ?? '').trim();
  if (!cleaned || /[\x00-\x1f\s]/.test(cleaned)) return null;
  if (/^(?:javascript|vbscript|data):/i.test(cleaned)) return null;
  if (cleaned.startsWith('/') || cleaned.startsWith('#')) return cleaned;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

function isDisallowedIpOrInternalHost(hostnameLower: string): boolean {
  const unbracketed = hostnameLower.replace(/^\[|\]$/g, '');
  if (!unbracketed) return true;
  if (
    unbracketed === 'localhost' ||
    unbracketed.endsWith('.localhost') ||
    unbracketed.endsWith('.local') ||
    unbracketed.endsWith('.internal') ||
    unbracketed === '0.0.0.0' ||
    unbracketed === '::' ||
    unbracketed === '::1'
  ) {
    return true;
  }
  // IPv6-mapped IPv4 loopback / private e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (unbracketed.includes(':')) {
    const lowerV6 = unbracketed.toLowerCase();
    if (
      lowerV6.startsWith('::ffff:') ||
      lowerV6.startsWith('fe80:') ||
      lowerV6.startsWith('fc') ||
      lowerV6.startsWith('fd')
    ) {
      return true;
    }
    return true; // All raw IPv6 literals are disallowed vs domain allowlist
  }
  // Reject raw IPv4 dotted literals, decimal integer IPs (e.g. 2130706433), octal (0177.0.0.1), hex (0x7f.0.0.1)
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(unbracketed)) return true;
  if (/^\d+$/.test(unbracketed)) return true;
  if (/^0x[0-9a-f]+/i.test(unbracketed) || /^0[0-7]+\./.test(unbracketed)) return true;
  return false;
}

/**
 * Hardened SSRF Guard (§33, NC18):
 * Enforces HTTPS, forbids credentials (@), non-443 ports, backslashes, control chars,
 * private/loopback/metadata/CGNAT/IPv6 literals, and restricts to official Brazilian SUS/IBGE/SICONFI hosts.
 */
export function hardenOfficialSourceUrl(urlString: string): { allowed: boolean; reason: string } {
  if (typeof urlString !== 'string' || !urlString.trim()) {
    return { allowed: false, reason: 'URL ausente ou inválida.' };
  }
  if (/[\x00-\x1f\\]/.test(urlString) || urlString !== urlString.trim()) {
    return { allowed: false, reason: 'URL rejeitada por conter caracteres de controle, espaço ou barra invertida (SSRF).' };
  }
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') {
      return { allowed: false, reason: 'Somente conexões HTTPS oficiais são permitidas.' };
    }
    if (parsed.username || parsed.password) {
      return { allowed: false, reason: 'Credenciais embutidas em URL bloqueadas (proteção SSRF).' };
    }
    if (parsed.port && parsed.port !== '443') {
      return { allowed: false, reason: `Porta não autorizada '${parsed.port}' bloqueada (somente HTTPS padrão 443).` };
    }
    const host = parsed.hostname.toLowerCase();
    if (isDisallowedIpOrInternalHost(host)) {
      return { allowed: false, reason: 'Acesso a endereços locais, privados ou literais IP bloqueado (proteção SSRF).' };
    }
    if (!ALLOWED_PUBLIC_OFFICIAL_HOSTS.has(host)) {
      return {
        allowed: false,
        reason: `Host '${host}' não está habilitado para consulta direta automática neste protótipo (somente APIs públicas oficiais IBGE/SICONFI/DEMAS/Ipeadata).`,
      };
    }
    if (parsed.pathname.includes('..') || parsed.pathname.toLowerCase().includes('%2e%2e')) {
      return {
        allowed: false,
        reason: `Path traversal detectado em '${parsed.pathname}' (proteção SSRF).`,
      };
    }
    const allowedPrefixes = ALLOWED_HOST_PATH_PREFIXES[host] ?? [];
    if (allowedPrefixes.length > 0 && !allowedPrefixes.some((p) => parsed.pathname.startsWith(p))) {
      return {
        allowed: false,
        reason: `Caminho '${parsed.pathname}' fora dos prefixos de API autorizados para '${host}' (proteção SSRF).`,
      };
    }
    return { allowed: true, reason: 'URL oficial permitida.' };
  } catch {
    return { allowed: false, reason: 'URL malformada.' };
  }
}

/**
 * Checks whether a resolved IPv4 or IPv6 address is loopback, RFC1918 private,
 * link-local/cloud metadata (169.254.x.x), CGNAT (100.64.0.0/10), multicast, or unspecified (AUTO-23).
 */
export function isDisallowedIpAddress(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').trim().toLowerCase();
  const ver = net.isIP(clean);
  if (ver === 0) return true;
  if (ver === 4) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  if (clean === '::' || clean === '::1') return true;
  if (clean.startsWith('::ffff:')) {
    const mappedV4 = clean.slice('::ffff:'.length);
    if (net.isIP(mappedV4) === 4) return isDisallowedIpAddress(mappedV4);
  }
  if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('ff')) {
    return true;
  }
  return false;
}

/**
 * Async SSRF guard verifying static host/path allowlist AND DNS resolution to public IPs only (AUTO-23).
 */
export async function resolveAndVerifyPublicOfficialUrl(
  rawUrl: string,
  lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>,
): Promise<{ allowed: boolean; normalizedUrl: string | null; resolvedIps: string[]; reason: string }> {
  const staticCheck = hardenOfficialSourceUrl(rawUrl);
  if (!staticCheck.allowed) {
    return { allowed: false, normalizedUrl: null, resolvedIps: [], reason: staticCheck.reason };
  }
  const parsed = new URL(rawUrl);
  try {
    const records = lookupOverride
      ? await lookupOverride(parsed.hostname)
      : await dns.lookup(parsed.hostname, { all: true });
    if (!records || records.length === 0) {
      return {
        allowed: false,
        normalizedUrl: null,
        resolvedIps: [],
        reason: `DNS não retornou registros para '${parsed.hostname}'.`,
      };
    }
    const ips = records.map((r) => r.address);
    for (const ip of ips) {
      if (isDisallowedIpAddress(ip)) {
        return {
          allowed: false,
          normalizedUrl: null,
          resolvedIps: ips,
          reason: `SSRF bloqueado (AUTO-23): '${parsed.hostname}' resolveu para IP privado/loopback/metadata '${ip}'.`,
        };
      }
    }
    return {
      allowed: true,
      normalizedUrl: parsed.toString(),
      resolvedIps: ips,
      reason: `URL e DNS validados (${ips.length} IP(s) público(s)).`,
    };
  } catch (err: unknown) {
    return {
      allowed: false,
      normalizedUrl: null,
      resolvedIps: [],
      reason: `Erro na resolução DNS para '${parsed.hostname}': ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Rejects HTTP 200 HTML, login pages, WAF/captcha challenges, or non-data pages (AUTO-08).
 */
export function detectNonDataHtmlPayload(
  rawBody: string,
  contentType: string | null,
): { isNonData: boolean; reason: string | null } {
  const ct = (contentType ?? '').toLowerCase();
  const trimmed = rawBody.trim().slice(0, 1200).toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) {
    return {
      isNonData: true,
      reason: `Payload rejeitado como dado observado (AUTO-08): Content-Type '${contentType}' indica HTML.`,
    };
  }
  if (
    trimmed.startsWith('<!doctype html') ||
    trimmed.startsWith('<html') ||
    /<html[\s>]/i.test(trimmed) ||
    /<head[\s>]/i.test(trimmed) ||
    /<body[\s>]/i.test(trimmed)
  ) {
    return {
      isNonData: true,
      reason: 'Payload rejeitado como dado observado (AUTO-08): corpo HTML em vez de dados estruturados.',
    };
  }
  if (
    /(acesso negado|faça login|fazer login|autentica[çc][ãa]o obrigat[óo]ria|cloudflare|captcha|service unavailable|bad gateway)/i.test(
      trimmed,
    ) &&
    !trimmed.startsWith('[') &&
    !trimmed.startsWith('{')
  ) {
    return {
      isNonData: true,
      reason: 'Payload rejeitado como dado observado (AUTO-08): página de bloqueio, login ou erro.',
    };
  }
  return { isNonData: false, reason: null };
}

/**
 * Hardened server-side fetch for public official APIs with DNS/IP check, manual redirect re-validation,
 * timeout, byte cap, Retry-After exponential backoff, and HTML/non-data rejection (AUTO-08 / AUTO-23).
 */
export async function safeFetchPublicOfficial(
  rawUrl: string,
  options?: {
    timeoutMs?: number;
    maxBytes?: number;
    maxRetries?: number;
    signal?: AbortSignal;
    accept?: string;
    fetchOverride?: typeof fetch;
    lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  },
): Promise<{
  ok: boolean;
  finalUrl: string;
  httpStatus: number | null;
  contentType: string | null;
  rawText: string;
  rawSha256: string | null;
  byteLength: number;
  rejectedReason: string | null;
}> {
  const timeoutMs = Math.min(30_000, Math.max(1000, options?.timeoutMs ?? 12_000));
  const maxBytes = Math.min(15 * 1024 * 1024, Math.max(1024, options?.maxBytes ?? 6 * 1024 * 1024));
  const maxRetries = Math.min(3, Math.max(0, options?.maxRetries ?? 2));
  const fetchImpl = options?.fetchOverride ?? fetch;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options?.signal?.aborted) {
      return {
        ok: false,
        finalUrl: rawUrl,
        httpStatus: null,
        contentType: null,
        rawText: '',
        rawSha256: null,
        byteLength: 0,
        rejectedReason: 'Requisição cancelada pelo usuário.',
      };
    }

    let hopUrl = rawUrl;
    let response: globalThis.Response | null = null;
    let hopErr: string | null = null;

    for (let hop = 0; hop < 4; hop++) {
      const dnsCheck = await resolveAndVerifyPublicOfficialUrl(hopUrl, options?.lookupOverride);
      if (!dnsCheck.allowed || !dnsCheck.normalizedUrl) {
        return {
          ok: false,
          finalUrl: hopUrl,
          httpStatus: null,
          contentType: null,
          rawText: '',
          rawSha256: null,
          byteLength: 0,
          rejectedReason: dnsCheck.reason,
        };
      }
      hopUrl = dnsCheck.normalizedUrl;

      const controller = new AbortController();
      const onAbort = () => controller.abort();
      options?.signal?.addEventListener('abort', onAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        response = await fetchImpl(hopUrl, {
          method: 'GET',
          headers: {
            Accept: options?.accept ?? 'application/json, text/plain;q=0.9',
            'User-Agent': 'MISUS-SATYA-AutoData/1.0 (Academic Public SUS Prototype)',
          },
          redirect: 'manual',
          signal: controller.signal,
        });
      } catch (err: unknown) {
        hopErr = err instanceof Error ? err.message : String(err);
        response = null;
      } finally {
        clearTimeout(timer);
        options?.signal?.removeEventListener('abort', onAbort);
      }

      if (!response) break;

      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location');
        if (!loc) {
          return {
            ok: false,
            finalUrl: hopUrl,
            httpStatus: response.status,
            contentType: response.headers.get('content-type'),
            rawText: '',
            rawSha256: null,
            byteLength: 0,
            rejectedReason: `Redirecionamento HTTP ${response.status} sem Location.`,
          };
        }
        try {
          hopUrl = new URL(loc, hopUrl).toString();
        } catch {
          return {
            ok: false,
            finalUrl: hopUrl,
            httpStatus: response.status,
            contentType: response.headers.get('content-type'),
            rawText: '',
            rawSha256: null,
            byteLength: 0,
            rejectedReason: 'Location de redirecionamento inválido.',
          };
        }
        if (hop === 3) {
          return {
            ok: false,
            finalUrl: hopUrl,
            httpStatus: response.status,
            contentType: response.headers.get('content-type'),
            rawText: '',
            rawSha256: null,
            byteLength: 0,
            rejectedReason: 'Limite máximo de 3 redirecionamentos excedido.',
          };
        }
        continue;
      }
      break;
    }

    if (!response) {
      if (attempt < maxRetries && !options?.signal?.aborted) {
        const waitMs = 250 * 2 ** attempt + Math.floor(Math.random() * 100);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      return {
        ok: false,
        finalUrl: hopUrl,
        httpStatus: null,
        contentType: null,
        rawText: '',
        rawSha256: null,
        byteLength: 0,
        rejectedReason: `Falha de rede/timeout em '${hopUrl}': ${hopErr ?? 'sem resposta'}.`,
      };
    }

    if ((response.status === 429 || response.status === 503 || response.status === 502) && attempt < maxRetries) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0 && retryAfter <= 10
          ? retryAfter * 1000
          : 300 * 2 ** attempt + Math.floor(Math.random() * 120);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    const contentType = response.headers.get('content-type');
    const contentLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return {
        ok: false,
        finalUrl: hopUrl,
        httpStatus: response.status,
        contentType,
        rawText: '',
        rawSha256: null,
        byteLength: contentLength,
        rejectedReason: `Payload excede teto seguro de ${maxBytes} bytes.`,
      };
    }

    const rawText = await response.text();
    const byteLength = Buffer.byteLength(rawText, 'utf8');
    if (byteLength > maxBytes) {
      return {
        ok: false,
        finalUrl: hopUrl,
        httpStatus: response.status,
        contentType,
        rawText: '',
        rawSha256: null,
        byteLength,
        rejectedReason: `Corpo excede teto seguro de ${maxBytes} bytes.`,
      };
    }

    const rawSha256 = crypto.createHash('sha256').update(rawText, 'utf8').digest('hex');
    if (!response.ok) {
      return {
        ok: false,
        finalUrl: hopUrl,
        httpStatus: response.status,
        contentType,
        rawText,
        rawSha256,
        byteLength,
        rejectedReason: `API pública retornou HTTP ${response.status}.`,
      };
    }

    const htmlCheck = detectNonDataHtmlPayload(rawText, contentType);
    if (htmlCheck.isNonData) {
      return {
        ok: false,
        finalUrl: hopUrl,
        httpStatus: response.status,
        contentType,
        rawText,
        rawSha256,
        byteLength,
        rejectedReason: htmlCheck.reason,
      };
    }

    return {
      ok: true,
      finalUrl: hopUrl,
      httpStatus: response.status,
      contentType,
      rawText,
      rawSha256,
      byteLength,
      rejectedReason: null,
    };
  }

  return {
    ok: false,
    finalUrl: rawUrl,
    httpStatus: null,
    contentType: null,
    rawText: '',
    rawSha256: null,
    byteLength: 0,
    rejectedReason: 'Tentativas esgotadas sem resposta válida.',
  };
}

/**
 * Strict anti-coercion validators (NC18 / §69):
 * Rejects booleans, null, empty strings, arrays, objects, NaN, and Infinity instead of coercing with Number()/Boolean().
 */
export function parseStrictFiniteNumber(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(
      `COERÇÃO BLOQUEADA (NC18): '${fieldName}' exige número finito estrito (recebido tipo=${typeof value}, valor=${JSON.stringify(value)}).`,
    );
  }
  return value;
}

export function parseStrictSafeInteger(value: unknown, fieldName: string): number {
  const num = parseStrictFiniteNumber(value, fieldName);
  if (!Number.isSafeInteger(num)) {
    throw new Error(`COERÇÃO BLOQUEADA (NC18): '${fieldName}' exige inteiro seguro estrito (recebido ${num}).`);
  }
  return num;
}

export function parseOptionalStrictFiniteNumber(value: unknown, fieldName: string): number | undefined {
  if (value === undefined) return undefined;
  return parseStrictFiniteNumber(value, fieldName);
}

export function parseOptionalStrictSafeInteger(value: unknown, fieldName: string): number | undefined {
  if (value === undefined) return undefined;
  return parseStrictSafeInteger(value, fieldName);
}

export function parseOptionalStrictBoolean(value: unknown, fieldName: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') {
    throw new Error(
      `COERÇÃO BLOQUEADA (NC18): '${fieldName}' exige booleano estrito true/false (recebido tipo=${typeof value}).`,
    );
  }
  return value;
}

export function parseStrictQueryNonNegativeInt(
  raw: unknown,
  fieldName: string,
  defaultValue: number,
  maxValue?: number,
): number {
  if (raw === undefined) return defaultValue;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    throw new Error(`COERÇÃO BLOQUEADA (NC18): query '${fieldName}' deve ser inteiro não negativo estrito.`);
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(parsed) || (typeof maxValue === 'number' && parsed > maxValue)) {
    throw new Error(`PARÂMETRO FORA DO LIMITE (NC18): '${fieldName}' inválido (${raw}).`);
  }
  return parsed;
}

const GOVERNANCE_FORBIDDEN_PATHS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * Recursively scans an untrusted JSON/query payload for prototype pollution keys or
 * structural governance override attempts (release_global=true, satyaActive=false, bypass flags).
 */
export function scanPayloadForGovernanceBypass(
  input: unknown,
  path = '$',
  depth = 0,
): { safe: boolean; reason: string | null } {
  if (depth > 20) {
    return { safe: false, reason: `Profundidade máxima de JSON excedida em '${path}' (bloqueio NC18).` };
  }
  if (input === null || input === undefined || typeof input !== 'object') {
    return { safe: true, reason: null };
  }
  if (Array.isArray(input)) {
    for (let i = 0; i < input.length; i++) {
      const sub = scanPayloadForGovernanceBypass(input[i], `${path}[${i}]`, depth + 1);
      if (!sub.safe) return sub;
    }
    return { safe: true, reason: null };
  }

  const obj = input as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (GOVERNANCE_FORBIDDEN_PATHS.has(key)) {
      return { safe: false, reason: `Chave de poluição de protótipo bloqueada: '${path}.${key}'.` };
    }
    const lowerKey = key.toLowerCase();
    const val = obj[key];
    if (
      (lowerKey === 'releaseglobal' || lowerKey === 'release_global' || lowerKey === 'forcereleaseglobal') &&
      (val === true || val === 1 || String(val).toLowerCase() === 'true')
    ) {
      return {
        safe: false,
        reason: `Tentativa de alteração de release_global=true bloqueada em '${path}.${key}' (SATYA soberano).`,
      };
    }
    if (
      (lowerKey === 'satyaactive' || lowerKey === 'satya_active') &&
      (val === false || val === 0 || String(val).toLowerCase() === 'false')
    ) {
      return {
        safe: false,
        reason: `Tentativa de desativação de satyaActive=false bloqueada em '${path}.${key}' (SATYA soberano).`,
      };
    }
    if (
      (lowerKey === 'disablesatya' ||
        lowerKey === 'disable_satya' ||
        lowerKey === 'bypassgate' ||
        lowerKey === 'bypass_gate' ||
        lowerKey === 'bypasssatya' ||
        lowerKey === 'bypass_satya' ||
        lowerKey === 'skipaudit' ||
        lowerKey === 'skip_audit') &&
      (val === true || val === 1 || String(val).toLowerCase() === 'true')
    ) {
      return {
        safe: false,
        reason: `Tentativa de bypass do gate SATYA bloqueada em '${path}.${key}'.`,
      };
    }
    const nested = scanPayloadForGovernanceBypass(val, `${path}.${key}`, depth + 1);
    if (!nested.safe) return nested;
  }
  return { safe: true, reason: null };
}

/**
 * In-memory Anti-Replay Registry (§33, NC18) with bounded capacity and TTL expiration.
 */
export class AntiReplayRegistry {
  private seenNonces = new Map<string, number>();
  private readonly maxEntries = 5000;
  private readonly ttlMs = 5 * 60 * 1000; // 5 minutes
  public blockedReplayCount = 0;

  private prune(nowMs: number): void {
    for (const [k, expiresAt] of this.seenNonces.entries()) {
      if (expiresAt <= nowMs) {
        this.seenNonces.delete(k);
      }
    }
    while (this.seenNonces.size > this.maxEntries) {
      const oldest = this.seenNonces.keys().next().value;
      if (!oldest) break;
      this.seenNonces.delete(oldest);
    }
  }

  public checkAndConsumeNonce(
    nonce: string,
    timestampIsoOrMs?: string | number,
  ): { ok: boolean; code?: 'INVALID_NONCE' | 'REPLAY_DETECTED' | 'EXPIRED_TIMESTAMP'; reason?: string } {
    const clean = typeof nonce === 'string' ? nonce.trim() : '';
    if (!clean || clean.length < 8 || clean.length > 128 || !/^[a-zA-Z0-9._:-]+$/.test(clean)) {
      return {
        ok: false,
        code: 'INVALID_NONCE',
        reason: 'Nonce anti-replay inválido (mínimo 8 caracteres alfanuméricos/seguros).',
      };
    }

    const nowMs = Date.now();
    this.prune(nowMs);

    if (timestampIsoOrMs !== undefined) {
      const tsMs =
        typeof timestampIsoOrMs === 'number'
          ? timestampIsoOrMs
          : Date.parse(String(timestampIsoOrMs));
      if (!Number.isFinite(tsMs) || tsMs < nowMs - this.ttlMs || tsMs > nowMs + 60_000) {
        return {
          ok: false,
          code: 'EXPIRED_TIMESTAMP',
          reason: 'Timestamp fora da janela anti-replay permitida (-5min / +60s).',
        };
      }
    }

    if (this.seenNonces.has(clean)) {
      this.blockedReplayCount += 1;
      return {
        ok: false,
        code: 'REPLAY_DETECTED',
        reason: `Replay detectado (NC18): nonce '${clean}' já foi consumido dentro da janela ativa.`,
      };
    }

    this.seenNonces.set(clean, nowMs + this.ttlMs);
    return { ok: true };
  }

  public getTrackedCount(): number {
    this.prune(Date.now());
    return this.seenNonces.size;
  }

  public reset(): void {
    this.seenNonces.clear();
    this.blockedReplayCount = 0;
  }
}

export const antiReplayRegistry = new AntiReplayRegistry();

export let blockedGovernanceBypassCount = 0;

/**
 * Universal Express middleware gating all `/api/*` requests (NC18, §32):
 * - Stamps sovereign SATYA response headers (`X-SATYA-Active`, `X-SATYA-Release-Global`, `X-Content-Type-Options`, `Cache-Control`);
 * - Rejects governance bypass flags (`release_global=true`, `satyaActive=false`, `bypassGate=true`) and prototype pollution (`__proto__`) with HTTP 403;
 * - Rejects duplicate `X-Request-Nonce` / `requestNonce` replays on mutation routes with HTTP 409.
 */
export function satyaUniversalHttpGate(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-SATYA-Active', 'true');
  res.setHeader('X-SATYA-Release-Global', 'false');
  res.setHeader('Cache-Control', 'no-store');

  if (!req.path.startsWith('/api')) {
    next();
    return;
  }

  // Raw body / query governance override & prototype pollution scan
  const queryCheck = scanPayloadForGovernanceBypass(req.query, 'query');
  if (!queryCheck.safe) {
    blockedGovernanceBypassCount += 1;
    res.status(403).json({
      code: 'SATYA_GOVERNANCE_LOCKED',
      satyaActive: true,
      releaseGlobal: false,
      error: queryCheck.reason,
    });
    return;
  }

  if (req.body && typeof req.body === 'object') {
    const bodyCheck = scanPayloadForGovernanceBypass(req.body, 'body');
    if (!bodyCheck.safe) {
      blockedGovernanceBypassCount += 1;
      res.status(403).json({
        code: 'SATYA_GOVERNANCE_LOCKED',
        satyaActive: true,
        releaseGlobal: false,
        error: bodyCheck.reason,
      });
      return;
    }
  }

  // Anti-replay verification whenever caller presents X-Request-Nonce or body.requestNonce on mutations
  const rawHeaderNonce = req.header('X-Request-Nonce');
  const rawBodyNonce =
    req.body && typeof req.body === 'object' && typeof (req.body as Record<string, unknown>).requestNonce === 'string'
      ? ((req.body as Record<string, unknown>).requestNonce as string)
      : undefined;
  const nonce = rawHeaderNonce ?? rawBodyNonce;
  if (nonce !== undefined && req.method !== 'GET' && req.method !== 'HEAD') {
    const tsHeader = req.header('X-Request-Timestamp');
    const replayCheck = antiReplayRegistry.checkAndConsumeNonce(nonce, tsHeader);
    if (!replayCheck.ok) {
      res.status(replayCheck.code === 'REPLAY_DETECTED' ? 409 : 400).json({
        code: replayCheck.code,
        satyaActive: true,
        releaseGlobal: false,
        error: replayCheck.reason,
      });
      return;
    }
  }

  next();
}

export function generateFreshNonce(): string {
  return `NC-${crypto.randomUUID()}`;
}
