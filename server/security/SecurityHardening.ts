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
import type { NextFunction, Request, Response } from 'express';

export const ALLOWED_PUBLIC_OFFICIAL_HOSTS = new Set<string>([
  'servicodados.ibge.gov.br',
  'apisidra.ibge.gov.br',
  'apidatalake.tesouro.gov.br',
  'apidadosabertos.saude.gov.br',
]);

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
        reason: `Host '${host}' não está habilitado para consulta direta automática neste protótipo (somente APIs públicas oficiais IBGE/SICONFI/DEMAS).`,
      };
    }
    return { allowed: true, reason: 'URL oficial permitida.' };
  } catch {
    return { allowed: false, reason: 'URL malformada.' };
  }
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
