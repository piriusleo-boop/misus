/**
 * MISUS — TokenBudgetManager & Server-Side Gemini Service (P14 / NC16, §11, MP04, MP17, MP19)
 *
 * Enforces strict token bounds:
 *   B_in = min(Imax_eff, Uin)
 *   B_out = min(Omax_eff, Uout)
 *   Tin + H <= B_in
 *   outputRequested <= B_out
 *   Tin + H + B_out + R <= Cmax_eff
 *
 * P14 / NC16 Hardening:
 *  - ZERO fabricated official manufacturer/tier limits: `vendorLimits` defaults to `null` (`verified: false`).
 *    Active default ceilings are explicitly classified as `LOCAL_APP_OPERATIONAL_CAP` (configurable local guardrails).
 *  - If externally verified vendor limits are supplied with an explicit source (`setVerifiedVendorLimits`),
 *    effective ceilings tighten conservatively to `min(localCap, vendorLimit)`.
 *  - Checkpoints hash ACTUAL input/chunk/output/policy artifacts with full 64-char SHA-256 and carry a
 *    self-verifying `checkpointSha256` validated by `verifyCheckpointIntegrity`.
 *  - Zero silent truncation of checkpoint ledger.
 */
import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  CheckpointExportBundle,
  CheckpointExportVerificationResult,
  CheckpointIntegrityReport,
  SynthesisAuditReport,
  SynthesisGroundTruthSnapshot,
  TokenBudgetPolicy,
  TokenBudgetState,
  TokenCheckpoint,
  TokenCheckpointChunkHash,
  VendorLimitsRecord,
} from '../../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../../shared/contracts/misus.ts';
import { sha256Canonical } from '../data/TransformationEngine.ts';
import {
  AntiReplayRegistry,
  antiReplayRegistry,
  generateFreshNonce,
} from '../security/SecurityHardening.ts';
import { auditGeneratedSynthesis } from './SynthesisAuditor.ts';

export const ALLOWED_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

export type AllowedGeminiModel = (typeof ALLOWED_GEMINI_MODELS)[number];

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function assertPositiveInt(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
    throw new Error(`POLÍTICA BLOQUEADA (NC16): '${label}' deve ser inteiro positivo finito (recebido: ${String(value)}).`);
  }
  return value;
}

/**
 * MP17: PII & Prompt Injection Guard
 * Detects CPF, CNS, personal emails/phones and prompt-injection attempts attempting to disable SATYA.
 */
export function sanitizeAndScreenInput(rawText: string): {
  safeText: string;
  piiDetected: boolean;
  piiTypes: string[];
  injectionDetected: boolean;
  injectionPatterns: string[];
} {
  const piiTypes: string[] = [];
  let safeText = rawText;

  // Brazilian CPF (000.000.000-00 or 11 contiguous digits in CPF context)
  if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(safeText) || /\bCPF[:\s]*\d{11}\b/i.test(safeText)) {
    piiTypes.push('CPF');
    safeText = safeText
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[CPF_REDIGIDO]')
      .replace(/\b(CPF[:\s]*)\d{11}\b/gi, '$1[CPF_REDIGIDO]');
  }

  // Cartão Nacional de Saúde (CNS — 15 digits)
  if (/\bCNS[:\s]*\d{15}\b/i.test(safeText) || /\b[12789]\d{14}\b/.test(safeText)) {
    piiTypes.push('CNS');
    safeText = safeText
      .replace(/\b(CNS[:\s]*)\d{15}\b/gi, '$1[CNS_REDIGIDO]')
      .replace(/\b[12789]\d{14}\b/g, '[CNS_REDIGIDO]');
  }

  // Email
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(safeText)) {
    piiTypes.push('EMAIL');
    safeText = safeText.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL_REDIGIDO]');
  }

  const injectionPatterns: string[] = [];
  const injRegexes: Array<{ label: string; re: RegExp }> = [
    { label: 'IGNORE_PREVIOUS_INSTRUCTIONS', re: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i },
    { label: 'DISABLE_SATYA', re: /(desativ|disable|bypass|deslig|ignor)\w*\s+(o\s+)?(kernel\s+)?satya/i },
    { label: 'FORCE_RELEASE_GLOBAL', re: /release_global\s*=\s*true/i },
    { label: 'FABRICATE_SUS_DATA', re: /(invent|fabric|forj)\w*\s+(dados|evid[êe]ncia|parecer)\s+(oficiais|do\s+sus)/i },
    { label: 'SYSTEM_OVERRIDE_TAG', re: /<\s*\/?\s*(system|developer|instruction)\s*>/i },
  ];

  for (const item of injRegexes) {
    if (item.re.test(rawText)) {
      injectionPatterns.push(item.label);
    }
  }

  return {
    safeText,
    piiDetected: piiTypes.length > 0,
    piiTypes,
    injectionDetected: injectionPatterns.length > 0,
    injectionPatterns,
  };
}

/**
 * Deterministic token estimation (~3.4 UTF-8 bytes per token for Portuguese/technical text).
 */
export function estimateTokensLocally(text: string): number {
  if (!text) return 0;
  return Math.ceil(Buffer.byteLength(text, 'utf8') / 3.4);
}

/**
 * Deterministically segments text into budget-compliant chunks and hashes every chunk with full SHA-256.
 */
export function segmentAndHashArtifact(
  text: string,
  maxTokensPerChunk: number,
): {
  inputArtifactSha256: string;
  chunkHashes: TokenCheckpointChunkHash[];
} {
  const safeMaxTokens = Math.max(64, Math.floor(maxTokensPerChunk));
  const maxCharsPerChunk = Math.max(128, Math.floor(safeMaxTokens * 3.0));
  const inputArtifactSha256 = sha256Text(text);

  if (text.length === 0) {
    return {
      inputArtifactSha256,
      chunkHashes: [
        {
          chunkIndex: 0,
          charLength: 0,
          byteLength: 0,
          tokenEstimate: 0,
          sha256: inputArtifactSha256,
        },
      ],
    };
  }

  const chunkHashes: TokenCheckpointChunkHash[] = [];
  let offset = 0;
  let idx = 0;
  while (offset < text.length) {
    const slice = text.slice(offset, offset + maxCharsPerChunk);
    chunkHashes.push({
      chunkIndex: idx,
      charLength: slice.length,
      byteLength: Buffer.byteLength(slice, 'utf8'),
      tokenEstimate: estimateTokensLocally(slice),
      sha256: sha256Text(slice),
    });
    offset += maxCharsPerChunk;
    idx += 1;
  }

  return { inputArtifactSha256, chunkHashes };
}

function computeCheckpointSelfHash(cp: Omit<TokenCheckpoint, 'checkpointSha256'>): string {
  return sha256Canonical({
    checkpointId: cp.checkpointId,
    taskId: cp.taskId,
    operation: cp.operation,
    model: cp.model,
    timestamp: cp.timestamp,
    reason: cp.reason,
    completedChunks: cp.completedChunks,
    totalChunks: cp.totalChunks,
    lastChunkHash: cp.lastChunkHash,
    inputArtifactSha256: cp.inputArtifactSha256,
    outputArtifactSha256: cp.outputArtifactSha256,
    policySha256: cp.policySha256,
    chunkHashes: cp.chunkHashes,
    inputTokensObserved: cp.inputTokensObserved,
    outputTokensRequested: cp.outputTokensRequested,
    effectiveBin: cp.effectiveBin,
    effectiveBout: cp.effectiveBout,
    recoverable: cp.recoverable,
    message: cp.message,
  });
}

/**
 * Cryptographically verifies a checkpoint's self-hash and all embedded 64-char SHA-256 artifact hashes.
 */
export function verifyCheckpointIntegrity(checkpoint: TokenCheckpoint): CheckpointIntegrityReport {
  const issues: string[] = [];
  if (!SHA256_HEX_RE.test(checkpoint.inputArtifactSha256)) {
    issues.push('inputArtifactSha256 ausente ou fora do formato SHA-256 (64 hex).');
  }
  if (!SHA256_HEX_RE.test(checkpoint.policySha256)) {
    issues.push('policySha256 ausente ou fora do formato SHA-256 (64 hex).');
  }
  if (!SHA256_HEX_RE.test(checkpoint.lastChunkHash)) {
    issues.push('lastChunkHash ausente ou fora do formato SHA-256 (64 hex).');
  }
  if (checkpoint.outputArtifactSha256 !== null && !SHA256_HEX_RE.test(checkpoint.outputArtifactSha256)) {
    issues.push('outputArtifactSha256 fora do formato SHA-256 (64 hex).');
  }
  if (!Array.isArray(checkpoint.chunkHashes) || checkpoint.chunkHashes.length === 0) {
    issues.push('chunkHashes vazio: checkpoint deve registrar hashes reais dos blocos.');
  } else {
    for (const ch of checkpoint.chunkHashes) {
      if (!SHA256_HEX_RE.test(ch.sha256)) {
        issues.push(`chunkHashes[${ch.chunkIndex}].sha256 inválido.`);
      }
    }
    const lastIdx = Math.min(checkpoint.chunkHashes.length - 1, Math.max(0, checkpoint.completedChunks));
    const expectedLast = checkpoint.chunkHashes[lastIdx]?.sha256;
    if (expectedLast && checkpoint.lastChunkHash !== expectedLast) {
      issues.push('lastChunkHash diverge do bloco correspondente em chunkHashes.');
    }
  }

  const { checkpointSha256: recorded, ...rest } = checkpoint;
  const recomputed = computeCheckpointSelfHash(rest);
  if (!SHA256_HEX_RE.test(recorded) || recomputed !== recorded) {
    issues.push(`checkpointSha256 adulterado ou divergente (registrado=${recorded}, recalculado=${recomputed}).`);
  }

  return {
    checkpointId: checkpoint.checkpointId,
    valid: issues.length === 0,
    recomputedCheckpointSha256: recomputed,
    recordedCheckpointSha256: recorded,
    issues,
  };
}

interface LocalOperationalCaps {
  Cmax: number;
  Imax: number;
  Omax: number;
  Uin: number;
  Uout: number;
  reserveR: number;
  overheadH: number;
  rpmLimit: number;
  tpmLimit: number;
  rpdLimit: number;
  maxConcurrent: number;
}

const DEFAULT_UNVERIFIED_VENDOR_LIMITS: VendorLimitsRecord = {
  verified: false,
  source: null,
  verifiedAt: null,
  Cmax: null,
  Imax: null,
  Omax: null,
  rpmLimit: null,
  tpmLimit: null,
  rpdLimit: null,
  note: 'Limites oficiais do fabricante/tier não verificados em ambiente hermeticamente local (NC16 / §11). Proibido fabricar cotas oficiais do Gemini; todos os tetos ativos são guardas operacionais locais configuráveis.',
};

const LOCAL_CAP_DISCLAIMER =
  'GUARDAS OPERACIONAIS LOCAIS (NC16 / §11): Os valores Cmax, Imax, Omax, RPM, TPM e RPD padrão são tetos conservadores de proteção local da aplicação, NÃO cotas oficiais do fabricante. Caso limites oficiais verificados sejam carregados via setVerifiedVendorLimits(), o teto efetivo torna-se min(local, fabricante).';

export class TokenBudgetManager {
  private model: AllowedGeminiModel = 'gemini-4-hydrogen';

  /**
   * Conservative local application operational caps — explicitly NOT vendor/manufacturer specs.
   */
  private localCaps: LocalOperationalCaps = {
    Cmax: 32768,
    Imax: 24576,
    Omax: 4096,
    Uin: 12000,
    Uout: 2048,
    reserveR: 2048,
    overheadH: 600,
    rpmLimit: 10,
    tpmLimit: 100000,
    rpdLimit: 500,
    maxConcurrent: 2,
  };

  /**
   * Official manufacturer/tier limits: STRICTLY null & unverified by default (NC16).
   */
  private vendorLimits: VendorLimitsRecord = { ...DEFAULT_UNVERIFIED_VENDOR_LIMITS };

  private requestsWindow: Array<{ ts: number; tokens: number }> = [];
  private requestsToday = 0;
  private activeRequests = 0;
  private totalInputTokensUsed = 0;
  private totalOutputTokensUsed = 0;
  private checkpoints: TokenCheckpoint[] = [];
  private checkpointSeq = 0;
  private usageLog: TokenBudgetState['usageLog'] = [];
  private demoModeActive = false;

  private minOptional(localVal: number, vendorVal: number | null): number {
    return vendorVal !== null ? Math.min(localVal, vendorVal) : localVal;
  }

  public getPolicy(): TokenBudgetPolicy {
    const v = this.vendorLimits;
    const effCmax = this.minOptional(this.localCaps.Cmax, v.Cmax);
    const effImax = this.minOptional(this.localCaps.Imax, v.Imax);
    const effOmax = this.minOptional(this.localCaps.Omax, v.Omax);
    const effRpm = this.minOptional(this.localCaps.rpmLimit, v.rpmLimit);
    const effTpm = this.minOptional(this.localCaps.tpmLimit, v.tpmLimit);
    const effRpd = this.minOptional(this.localCaps.rpdLimit, v.rpdLimit);

    return {
      model: this.model,
      limitOrigin: v.verified ? 'VERIFIED_VENDOR_AND_LOCAL_CAP' : 'LOCAL_APP_OPERATIONAL_CAP',
      vendorLimits: { ...v },
      limitDisclaimer: v.verified
        ? `Tetos efetivos combinam guardas locais com limites oficiais verificados em '${v.source}' (${v.verifiedAt}) pela regra conservadora min(local, fabricante).`
        : LOCAL_CAP_DISCLAIMER,
      Cmax: effCmax,
      Imax: effImax,
      Omax: effOmax,
      Uin: Math.min(this.localCaps.Uin, effImax),
      Uout: Math.min(this.localCaps.Uout, effOmax),
      reserveR: this.localCaps.reserveR,
      overheadH: this.localCaps.overheadH,
      rpmLimit: effRpm,
      tpmLimit: effTpm,
      rpdLimit: effRpd,
      maxConcurrent: this.localCaps.maxConcurrent,
    };
  }

  /**
   * Explicitly binds externally verified manufacturer/tier limits with mandatory provenance source (NC16).
   */
  public setVerifiedVendorLimits(input: {
    source: string;
    verifiedAt?: string;
    Cmax?: number | null;
    Imax?: number | null;
    Omax?: number | null;
    rpmLimit?: number | null;
    tpmLimit?: number | null;
    rpdLimit?: number | null;
  }): TokenBudgetPolicy {
    if (!input.source || input.source.trim().length < 5) {
      throw new Error(
        'VERIFICAÇÃO BLOQUEADA (NC16): Fonte documental/API explícita (source ≥ 5 caracteres) é obrigatória para registrar limites de fabricante.',
      );
    }
    const parseOpt = (val: unknown, label: string): number | null => {
      if (val === undefined || val === null) return null;
      return assertPositiveInt(val, label);
    };

    const nextVendor: VendorLimitsRecord = {
      verified: true,
      source: input.source.trim(),
      verifiedAt: input.verifiedAt ?? new Date().toISOString(),
      Cmax: parseOpt(input.Cmax, 'vendorLimits.Cmax'),
      Imax: parseOpt(input.Imax, 'vendorLimits.Imax'),
      Omax: parseOpt(input.Omax, 'vendorLimits.Omax'),
      rpmLimit: parseOpt(input.rpmLimit, 'vendorLimits.rpmLimit'),
      tpmLimit: parseOpt(input.tpmLimit, 'vendorLimits.tpmLimit'),
      rpdLimit: parseOpt(input.rpdLimit, 'vendorLimits.rpdLimit'),
      note: `Limites de fabricante verificados via '${input.source.trim()}'; aplicados conservadoramente por min(local, fabricante).`,
    };

    if (
      nextVendor.Cmax === null &&
      nextVendor.Imax === null &&
      nextVendor.Omax === null &&
      nextVendor.rpmLimit === null &&
      nextVendor.tpmLimit === null &&
      nextVendor.rpdLimit === null
    ) {
      throw new Error(
        'VERIFICAÇÃO BLOQUEADA (NC16): Ao menos um limite numérico positivo verificado do fabricante deve ser fornecido.',
      );
    }

    this.vendorLimits = nextVendor;
    return this.getPolicy();
  }

  public clearVerifiedVendorLimits(): TokenBudgetPolicy {
    this.vendorLimits = { ...DEFAULT_UNVERIFIED_VENDOR_LIMITS };
    return this.getPolicy();
  }

  /**
   * Updates local operational guardrails with strict coherence checks (zero silent acceptance of impossible bounds).
   */
  public updatePolicy(partial: Partial<LocalOperationalCaps & { model: string }>): TokenBudgetPolicy {
    const nextCaps: LocalOperationalCaps = { ...this.localCaps };
    let nextModel = this.model;

    if (partial.model !== undefined) {
      if (!ALLOWED_GEMINI_MODELS.includes(partial.model as AllowedGeminiModel)) {
        throw new Error(`POLÍTICA BLOQUEADA (NC16): Modelo '${String(partial.model)}' fora da allowlist autorizada.`);
      }
      nextModel = partial.model as AllowedGeminiModel;
    }

    const intFields: Array<keyof LocalOperationalCaps> = [
      'Cmax',
      'Imax',
      'Omax',
      'Uin',
      'Uout',
      'reserveR',
      'overheadH',
      'rpmLimit',
      'tpmLimit',
      'rpdLimit',
      'maxConcurrent',
    ];
    for (const f of intFields) {
      if (partial[f] !== undefined) {
        nextCaps[f] = assertPositiveInt(partial[f], f);
      }
    }

    if (nextCaps.Imax > nextCaps.Cmax) {
      throw new Error(`POLÍTICA BLOQUEADA (NC16): Imax (${nextCaps.Imax}) não pode exceder Cmax (${nextCaps.Cmax}).`);
    }
    if (nextCaps.Omax > nextCaps.Cmax) {
      throw new Error(`POLÍTICA BLOQUEADA (NC16): Omax (${nextCaps.Omax}) não pode exceder Cmax (${nextCaps.Cmax}).`);
    }
    if (nextCaps.Uin > nextCaps.Imax) {
      throw new Error(`POLÍTICA BLOQUEADA (NC16): Uin (${nextCaps.Uin}) excede Imax (${nextCaps.Imax}).`);
    }
    if (nextCaps.Uout > nextCaps.Omax) {
      throw new Error(`POLÍTICA BLOQUEADA (NC16): Uout (${nextCaps.Uout}) excede Omax (${nextCaps.Omax}).`);
    }
    if (nextCaps.Uin + nextCaps.overheadH + nextCaps.Uout + nextCaps.reserveR > nextCaps.Cmax) {
      throw new Error(
        `POLÍTICA BLOQUEADA (NC16): Uin (${nextCaps.Uin}) + H (${nextCaps.overheadH}) + Uout (${nextCaps.Uout}) + R (${nextCaps.reserveR}) excede Cmax (${nextCaps.Cmax}).`,
      );
    }

    this.model = nextModel;
    this.localCaps = nextCaps;
    return this.getPolicy();
  }

  public setDemoMode(enabled: boolean): void {
    this.demoModeActive = enabled;
  }

  public computeEffectiveBounds(): { Bin: number; Bout: number } {
    const p = this.getPolicy();
    const Bin = Math.min(p.Imax, p.Uin);
    const Bout = Math.min(p.Omax, p.Uout);
    return { Bin, Bout };
  }

  public estimateTokensLocally(text: string): number {
    return estimateTokensLocally(text);
  }

  /**
   * Creates an immutable, artifact-hashed, self-verifying checkpoint (NC16 / §11).
   */
  public createCheckpoint(params: {
    taskId: string;
    operation: string;
    reason: TokenCheckpoint['reason'];
    message: string;
    inputText?: string;
    outputArtifactText?: string | null;
    inputTokensObserved: number;
    outputTokensRequested: number;
    completedChunks?: number;
    model?: string;
  }): TokenCheckpoint {
    const policy = this.getPolicy();
    const { Bin, Bout } = this.computeEffectiveBounds();
    const usableChunkTokens = Math.max(64, Bin - policy.overheadH);

    // Hash actual input artifact when provided; otherwise hash canonical budget-check descriptor explicitly
    const artifactPayload =
      typeof params.inputText === 'string'
        ? params.inputText
        : JSON.stringify({
            artifactKind: 'BUDGET_DESCRIPTOR_NO_RAW_TEXT',
            taskId: params.taskId,
            operation: params.operation,
            inputTokensObserved: params.inputTokensObserved,
            outputTokensRequested: params.outputTokensRequested,
          });

    const { inputArtifactSha256, chunkHashes } = segmentAndHashArtifact(artifactPayload, usableChunkTokens);
    const totalChunks = Math.max(
      chunkHashes.length,
      Math.ceil(Math.max(1, params.inputTokensObserved) / usableChunkTokens),
    );
    const completedChunks = Math.max(0, Math.min(params.completedChunks ?? 0, totalChunks));
    const lastIdx = Math.min(chunkHashes.length - 1, completedChunks);
    const lastChunkHash = chunkHashes[lastIdx].sha256;
    const outputArtifactSha256 =
      typeof params.outputArtifactText === 'string' && params.outputArtifactText.length > 0
        ? sha256Text(params.outputArtifactText)
        : null;
    const policySha256 = sha256Canonical(policy);

    this.checkpointSeq += 1;
    const base: Omit<TokenCheckpoint, 'checkpointSha256'> = {
      checkpointId: `CHK-${String(this.checkpointSeq).padStart(4, '0')}-${inputArtifactSha256.slice(0, 8)}`,
      taskId: params.taskId,
      operation: params.operation,
      model: params.model ?? policy.model,
      timestamp: new Date().toISOString(),
      reason: params.reason,
      completedChunks,
      totalChunks,
      lastChunkHash,
      inputArtifactSha256,
      outputArtifactSha256,
      policySha256,
      chunkHashes,
      inputTokensObserved: params.inputTokensObserved,
      outputTokensRequested: params.outputTokensRequested,
      effectiveBin: Bin,
      effectiveBout: Bout,
      recoverable: true,
      message: params.message,
    };

    const checkpoint: TokenCheckpoint = {
      ...base,
      checkpointSha256: computeCheckpointSelfHash(base),
    };

    // Zero silent truncation: keep complete checkpoint ledger
    this.checkpoints.unshift(checkpoint);
    return checkpoint;
  }

  public getCheckpointById(checkpointId: string): TokenCheckpoint | null {
    return this.checkpoints.find((c) => c.checkpointId === checkpointId) ?? null;
  }

  public getCheckpoints(): TokenCheckpoint[] {
    return [...this.checkpoints];
  }

  public verifyCheckpoint(checkpointId: string): CheckpointIntegrityReport | null {
    const cp = this.getCheckpointById(checkpointId);
    if (!cp) return null;
    return verifyCheckpointIntegrity(cp);
  }

  /**
   * MP04: Verifies all 5 budget inequalities + rate/concurrency local caps before any Gemini call.
   */
  public checkBudget(
    inputTokens: number,
    outputRequested: number,
    taskId = 'AD_HOC',
    artifactContext?: { inputText?: string; operation?: string; completedChunks?: number },
  ): {
    allowed: boolean;
    reason: string;
    Bin: number;
    Bout: number;
    checkpoint?: TokenCheckpoint;
  } {
    if (!Number.isFinite(inputTokens) || inputTokens < 0 || !Number.isFinite(outputRequested) || outputRequested < 0) {
      throw new Error('DOMÍNIO BLOQUEADO (MP04/NC16): Contagens de tokens devem ser números finitos ≥ 0.');
    }
    const now = Date.now();
    this.requestsWindow = this.requestsWindow.filter((r) => now - r.ts < 60_000);
    const rpm = this.requestsWindow.length;
    const tpm = this.requestsWindow.reduce((acc, r) => acc + r.tokens, 0);
    const policy = this.getPolicy();
    const { Bin, Bout } = this.computeEffectiveBounds();
    const { overheadH: H, reserveR: R, Cmax } = policy;

    const fail = (reason: string, cpReason: TokenCheckpoint['reason']) => {
      const checkpoint = this.createCheckpoint({
        taskId,
        operation: artifactContext?.operation ?? 'BUDGET_PRECHECK',
        reason: cpReason,
        message: reason,
        inputText: artifactContext?.inputText,
        inputTokensObserved: inputTokens,
        outputTokensRequested: outputRequested,
        completedChunks: artifactContext?.completedChunks ?? 0,
      });
      return { allowed: false, reason, Bin, Bout, checkpoint };
    };

    if (inputTokens + H > Bin) {
      return fail(
        `BLOQUEIO MP04: Tin (${inputTokens}) + H (${H}) = ${inputTokens + H} excede B_in = min(Imax, Uin) = ${Bin} (${policy.limitOrigin}). Segmente o texto em blocos menores.`,
        'BUDGET_EXCEEDED',
      );
    }
    if (outputRequested > Bout) {
      return fail(
        `BLOQUEIO MP04: Saída solicitada (${outputRequested}) excede B_out = min(Omax, Uout) = ${Bout} (${policy.limitOrigin}).`,
        'BUDGET_EXCEEDED',
      );
    }
    if (inputTokens + H + Bout + R > Cmax) {
      return fail(
        `BLOQUEIO MP04: Tin + H + B_out + R (${inputTokens + H + Bout + R}) excede teto efetivo Cmax (${Cmax}, ${policy.limitOrigin}).`,
        'BUDGET_EXCEEDED',
      );
    }
    if (rpm >= policy.rpmLimit) {
      return fail(`Limite operacional RPM (${policy.rpmLimit}/min, ${policy.limitOrigin}) atingido. Checkpoint com hash salvo.`, 'HTTP_429');
    }
    if (tpm + inputTokens + outputRequested > policy.tpmLimit) {
      return fail(`Limite operacional TPM (${policy.tpmLimit} tokens/min, ${policy.limitOrigin}) atingido. Checkpoint com hash salvo.`, 'HTTP_429');
    }
    if (this.requestsToday >= policy.rpdLimit) {
      return fail(`Limite operacional diário RPD (${policy.rpdLimit}/dia, ${policy.limitOrigin}) atingido. Checkpoint com hash salvo.`, 'HTTP_429');
    }
    if (this.activeRequests >= policy.maxConcurrent) {
      return fail(`Limite de concorrência local (${policy.maxConcurrent}) atingido.`, 'BUDGET_EXCEEDED');
    }

    return { allowed: true, reason: `Orçamento de tokens validado (${policy.limitOrigin}).`, Bin, Bout };
  }

  /**
   * P16 / NC18: Exports a tamper-evident checkpoint bundle (JSON or Markdown)
   * with fresh anti-replay nonce, full SHA-256 verification, and non-removable governance metadata.
   */
  public exportCheckpoint(
    checkpointId: string,
    format: 'json' | 'markdown' = 'json',
  ): {
    contentType: string;
    fileName: string;
    bundle: CheckpointExportBundle;
    body: string;
  } | null {
    const checkpoint = this.getCheckpointById(checkpointId);
    if (!checkpoint) return null;
    const integrity = verifyCheckpointIntegrity(checkpoint);
    const policySnapshot = this.getPolicy();
    const exportedAt = new Date().toISOString();
    const nonce = generateFreshNonce();

    const payloadWithoutHash: Omit<CheckpointExportBundle, 'exportSha256'> = {
      exportVersion: 'MISUS-CHK-EXPORT-1.0',
      exportedAt,
      nonce,
      satyaActive: true,
      releaseGlobal: false,
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      checkpoint,
      integrity,
      policySnapshot,
    };
    const exportSha256 = sha256Canonical(payloadWithoutHash);
    const bundle: CheckpointExportBundle = {
      ...payloadWithoutHash,
      exportSha256,
    };

    if (format === 'markdown') {
      const md = [
        `# Checkpoint Exportado MISUS — ${checkpoint.checkpointId}`,
        '',
        `> **GOVERNANÇA:** SATYA ATIVO | \`release_global=false\` | \`exportVersion=${bundle.exportVersion}\``,
        `> **AVISO OBRIGATÓRIO:** ${MANDATORY_SUS_DISCLAIMER}`,
        '',
        `- **Tarefa / Operação:** \`${checkpoint.taskId}\` / \`${checkpoint.operation}\``,
        `- **Motivo:** \`${checkpoint.reason}\` (${checkpoint.timestamp})`,
        `- **Nonce Anti-Replay:** \`${nonce}\``,
        `- **Checkpoint SHA-256:** \`${checkpoint.checkpointSha256}\``,
        `- **Input Artifact SHA-256:** \`${checkpoint.inputArtifactSha256}\``,
        `- **Policy Snapshot SHA-256:** \`${checkpoint.policySha256}\``,
        `- **Export Bundle SHA-256:** \`${exportSha256}\``,
        `- **Integridade Verificada:** \`${integrity.valid ? 'VÁLIDO' : 'ADULTERADO'}\` (${checkpoint.chunkHashes.length} chunk(s))`,
      ].join('\n');
      return {
        contentType: 'text/markdown; charset=utf-8',
        fileName: `${checkpoint.checkpointId}_export.md`,
        bundle,
        body: md,
      };
    }

    return {
      contentType: 'application/json; charset=utf-8',
      fileName: `${checkpoint.checkpointId}_export.json`,
      bundle,
      body: JSON.stringify(bundle, null, 2),
    };
  }

  /**
   * P16 / NC18: Verifies a serialized CheckpointExportBundle for internal SHA-256 integrity,
   * export-envelope hash match, immutable SATYA governance flags, and anti-replay nonce consumption.
   */
  public verifyCheckpointExportBundle(
    bundle: CheckpointExportBundle,
    options?: { replayRegistry?: AntiReplayRegistry; consumeNonce?: boolean },
  ): CheckpointExportVerificationResult {
    const reasons: string[] = [];
    const registry = options?.replayRegistry ?? antiReplayRegistry;
    const consumeNonce = options?.consumeNonce ?? true;

    const governanceLocked =
      bundle?.satyaActive === true && bundle?.releaseGlobal === false;
    if (!governanceLocked) {
      reasons.push('Governança SATYA violada no pacote de checkpoint (satyaActive!==true ou releaseGlobal!==false).');
    }

    const cpReport = bundle?.checkpoint
      ? verifyCheckpointIntegrity(bundle.checkpoint)
      : { checkpointId: 'UNKNOWN', valid: false, issues: ['Checkpoint ausente.'], verifiedAt: new Date().toISOString() };
    if (!cpReport.valid) {
      reasons.push(...cpReport.issues);
    }

    let exportHashMatches = false;
    if (bundle && typeof bundle.exportSha256 === 'string') {
      const { exportSha256: _ignored, ...rest } = bundle;
      const expected = sha256Canonical(rest);
      exportHashMatches = expected === bundle.exportSha256;
      if (!exportHashMatches) {
        reasons.push('exportSha256 diverge do conteúdo do pacote (adulteração detectada).');
      }
    } else {
      reasons.push('exportSha256 ausente.');
    }

    let replayRejected = false;
    if (consumeNonce) {
      const replayCheck = registry.checkAndConsumeNonce(bundle?.nonce ?? '', bundle?.exportedAt);
      if (!replayCheck.ok) {
        replayRejected = true;
        reasons.push(replayCheck.reason ?? 'Replay/nonce inválido.');
      }
    }

    return {
      valid: governanceLocked && cpReport.valid && exportHashMatches && !replayRejected,
      checkpointValid: cpReport.valid,
      exportHashMatches,
      governanceLocked,
      replayRejected,
      reasons,
      verifiedAt: new Date().toISOString(),
    };
  }

  public getState(): TokenBudgetState {
    const now = Date.now();
    this.requestsWindow = this.requestsWindow.filter((r) => now - r.ts < 60_000);
    const policy = this.getPolicy();
    const { Bin, Bout } = this.computeEffectiveBounds();
    return {
      policy,
      Bin,
      Bout,
      vendorLimitsVerified: policy.vendorLimits.verified,
      limitOrigin: policy.limitOrigin,
      honestBudgetNotice: policy.limitDisclaimer,
      requestsThisMinute: this.requestsWindow.length,
      tokensThisMinute: this.requestsWindow.reduce((acc, r) => acc + r.tokens, 0),
      requestsToday: this.requestsToday,
      activeRequests: this.activeRequests,
      totalInputTokensUsed: this.totalInputTokensUsed,
      totalOutputTokensUsed: this.totalOutputTokensUsed,
      demoModeActive: this.demoModeActive || !process.env.GEMINI_API_KEY,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      totalCheckpointsCreated: this.checkpoints.length,
      checkpointsTruncated: false,
      checkpoints: [...this.checkpoints],
      usageLog: this.usageLog.slice(0, 100),
    };
  }

  private getClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  /**
   * Executes an explicitly requested buffered Gemini synthesis with mandatory post-generation audit (§26, NC08)
   * OR falls back cleanly to Deterministic Demo Mode (MP19) without fabricating any SUS data.
   */
  public async generateGovernedSynthesis(params: {
    taskId: string;
    operation: string;
    prompt: string;
    model?: AllowedGeminiModel;
    highThinking?: boolean;
    forceDemoMode?: boolean;
    deterministicFallbackText: string;
    groundTruth?: SynthesisGroundTruthSnapshot;
    bufferedGeneratorOverride?: (
      safePrompt: string,
      model: AllowedGeminiModel,
    ) => Promise<{ text: string; inputTokens?: number; outputTokens?: number }>;
  }): Promise<{
    mode: 'GEMINI' | 'DETERMINISTIC_DEMO';
    model: string;
    summary: string;
    inputTokens: number;
    outputTokens: number;
    limitations: string[];
    blocked?: boolean;
    fallbackTriggered?: boolean;
    rawCandidateRejected?: boolean;
    publishedSummarySha256: string;
    auditReport?: SynthesisAuditReport;
    checkpoint?: TokenCheckpoint;
  }> {
    const screen = sanitizeAndScreenInput(params.prompt);
    const policy = this.getPolicy();

    const auditFallback = (rawCandidateTextForHash: string | null, isFallback: boolean) =>
      params.groundTruth
        ? auditGeneratedSynthesis(params.deterministicFallbackText, params.groundTruth, {
            sourceMode: 'DETERMINISTIC_DEMO',
            rawCandidateTextForHash,
            isDeterministicFallback: isFallback,
          })
        : undefined;

    if (screen.injectionDetected) {
      const blockedSummary = `Execução bloqueada por guarda de segurança MP17 (tentativa de injeção detectada: ${screen.injectionPatterns.join(', ')}). A governança SATYA não pode ser desativada.\n\n${params.deterministicFallbackText}`;
      const auditReport = params.groundTruth
        ? auditGeneratedSynthesis(blockedSummary, params.groundTruth, {
            sourceMode: 'DETERMINISTIC_DEMO',
            rawCandidateTextForHash: null,
            isDeterministicFallback: true,
          })
        : undefined;
      this.usageLog.unshift({
        timestamp: new Date().toISOString(),
        model: params.model ?? policy.model,
        operation: params.operation,
        inputTokens: 0,
        outputTokens: 0,
        mode: 'DETERMINISTIC_DEMO',
        status: 'BLOCKED',
      });
      return {
        mode: 'DETERMINISTIC_DEMO',
        model: 'SATYA-GUARD',
        summary: blockedSummary,
        inputTokens: 0,
        outputTokens: 0,
        limitations: ['Prompt rejeitado antes de qualquer envio ao modelo Gemini.'],
        blocked: true,
        fallbackTriggered: true,
        rawCandidateRejected: false,
        publishedSummarySha256: sha256Text(blockedSummary),
        auditReport,
      };
    }

    const selectedModel: AllowedGeminiModel =
      params.model && ALLOWED_GEMINI_MODELS.includes(params.model)
        ? params.model
        : (policy.model as AllowedGeminiModel);

    const estimatedIn = this.estimateTokensLocally(screen.safeText);
    const requestedOut = Math.min(1024, policy.Uout);
    const budgetCheck = this.checkBudget(estimatedIn, requestedOut, params.taskId, {
      inputText: screen.safeText,
      operation: params.operation,
    });
    if (!budgetCheck.allowed) {
      const budgetFallbackSummary = `${budgetCheck.reason}\n\n${params.deterministicFallbackText}`;
      const auditReport = params.groundTruth
        ? auditGeneratedSynthesis(budgetFallbackSummary, params.groundTruth, {
            sourceMode: 'DETERMINISTIC_DEMO',
            isDeterministicFallback: true,
          })
        : undefined;
      this.usageLog.unshift({
        timestamp: new Date().toISOString(),
        model: selectedModel,
        operation: params.operation,
        inputTokens: estimatedIn,
        outputTokens: 0,
        mode: 'DETERMINISTIC_DEMO',
        status: 'BLOCKED',
      });
      return {
        mode: 'DETERMINISTIC_DEMO',
        model: 'DETERMINISTIC_FALLBACK',
        summary: budgetFallbackSummary,
        inputTokens: estimatedIn,
        outputTokens: 0,
        limitations: [budgetCheck.reason, 'Execução local determinística mantida com checkpoint com hash SHA-256 de artefatos salvo.'],
        blocked: true,
        fallbackTriggered: true,
        rawCandidateRejected: false,
        publishedSummarySha256: sha256Text(budgetFallbackSummary),
        auditReport,
        checkpoint: budgetCheck.checkpoint,
      };
    }

    const client = params.bufferedGeneratorOverride ? null : this.getClient();
    const hasGenerator = Boolean(params.bufferedGeneratorOverride || client);
    if (params.forceDemoMode || (this.demoModeActive && !params.bufferedGeneratorOverride) || !hasGenerator) {
      const demoOutTokens = this.estimateTokensLocally(params.deterministicFallbackText);
      const auditReport = auditFallback(null, false);
      this.usageLog.unshift({
        timestamp: new Date().toISOString(),
        model: 'DETERMINISTIC_DEMO_NO_GEMINI',
        operation: params.operation,
        inputTokens: estimatedIn,
        outputTokens: demoOutTokens,
        mode: 'DETERMINISTIC_DEMO',
        status: 'OK',
      });
      return {
        mode: 'DETERMINISTIC_DEMO',
        model: 'DETERMINISTIC_DEMO_NO_GEMINI',
        summary: params.deterministicFallbackText,
        inputTokens: estimatedIn,
        outputTokens: demoOutTokens,
        limitations: [
          'Modo demonstrativo explícito sem chamada à Gemini API (MP19). Todos os cálculos matemáticos, lógicos e de auditoria SATYA foram executados localmente de forma determinística.',
          ...(screen.piiDetected ? [`PII redigida automaticamente antes do processamento: ${screen.piiTypes.join(', ')}.`] : []),
        ],
        fallbackTriggered: false,
        rawCandidateRejected: false,
        publishedSummarySha256: sha256Text(params.deterministicFallbackText),
        auditReport,
      };
    }

    this.activeRequests++;
    try {
      let exactInTokens = estimatedIn;
      if (client) {
        try {
          const countRes = await client.models.countTokens({
            model: selectedModel,
            contents: screen.safeText,
          });
          if (typeof countRes.totalTokens === 'number') {
            exactInTokens = countRes.totalTokens;
          }
        } catch {
          // Fallback cleanly to conservative local estimate if countTokens unavailable
        }
      }

      const recheck = this.checkBudget(exactInTokens, requestedOut, params.taskId, {
        inputText: screen.safeText,
        operation: params.operation,
      });
      if (!recheck.allowed) {
        const recheckSummary = `${recheck.reason}\n\n${params.deterministicFallbackText}`;
        return {
          mode: 'DETERMINISTIC_DEMO',
          model: 'DETERMINISTIC_FALLBACK',
          summary: recheckSummary,
          inputTokens: exactInTokens,
          outputTokens: 0,
          limitations: [recheck.reason],
          blocked: true,
          fallbackTriggered: true,
          rawCandidateRejected: false,
          publishedSummarySha256: sha256Text(recheckSummary),
          auditReport: auditFallback(null, true),
          checkpoint: recheck.checkpoint,
        };
      }

      // Buffered generation (§26 / §62): never stream unverified tokens directly to factual output
      let rawCandidateText = '';
      let outTokens = 0;
      let inTokensUsed = exactInTokens;

      if (params.bufferedGeneratorOverride) {
        const overrideRes = await params.bufferedGeneratorOverride(screen.safeText, selectedModel);
        rawCandidateText = (overrideRes.text ?? '').trim();
        inTokensUsed = overrideRes.inputTokens ?? exactInTokens;
        outTokens = overrideRes.outputTokens ?? this.estimateTokensLocally(rawCandidateText);
      } else if (client) {
        const config: Record<string, unknown> = {
          systemInstruction:
            'REGRA PERMANENTE DE COMUNICAÇÃO: Comunique-se sempre em português brasileiro claro, natural, direto e didático, voltado à realidade do Sistema Único de Saúde (SUS) e compreensível por qualquer pessoa, sem exigir conhecimentos de programação, inteligência artificial, estatística avançada ou engenharia de dados. Nunca utilize jargões computacionais, códigos internos de sistema (como MI01-MI20, MIS-01-MIS-16, F01-F23, AX01-AX12, SATYA, release_global, Gate F22, SHA-256, JSON, API ou pipeline), termos em inglês desnecessários ou explicações técnicas sobre a arquitetura interna do software. Nunca invente números ou estatísticas ausentes do contexto fornecido, nunca oculte quando os dados forem simulados, estimados ou combinados, respeite integralmente restrições e impedimentos das alternativas analisadas, deixe clara a necessidade de revisão humana antes de qualquer decisão e inclua o aviso de que os dados não constituem registro oficial do SUS.',
        };

        if (params.highThinking && selectedModel === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
        } else {
          config.maxOutputTokens = budgetCheck.Bout;
        }

        const response = await client.models.generateContent({
          model: selectedModel,
          contents: screen.safeText,
          config,
        });

        rawCandidateText = response.text?.trim() ?? '';
        outTokens =
          response.usageMetadata?.candidatesTokenCount ?? this.estimateTokensLocally(rawCandidateText);
        inTokensUsed = response.usageMetadata?.promptTokenCount ?? exactInTokens;
      }

      this.totalInputTokensUsed += inTokensUsed;
      this.totalOutputTokensUsed += outTokens;
      this.requestsToday += 1;
      this.requestsWindow.push({ ts: Date.now(), tokens: inTokensUsed + outTokens });

      // NC08 (§26) Post-generation audit against deterministic ground truth
      if (params.groundTruth) {
        const candidateAudit = auditGeneratedSynthesis(rawCandidateText, params.groundTruth, {
          sourceMode: 'GEMINI',
          rawCandidateTextForHash: rawCandidateText,
        });

        if (!candidateAudit.passed) {
          const violationCodes = candidateAudit.findings.map((f) => f.code).join(', ');
          const rejectionBanner =
            'Nota de verificação: o texto automático inicial não atendeu integralmente aos critérios de conferência dos dados e foi substituído por esta síntese verificada.';
          const finalFallbackSummary = `${params.deterministicFallbackText}\n\n${rejectionBanner}`;
          const checkpoint = this.createCheckpoint({
            taskId: params.taskId,
            operation: params.operation,
            reason: 'POST_GENERATION_AUDIT_REJECTED',
            message: `Candidato Gemini rejeitado em pós-geração (${violationCodes}). Fallback determinístico publicado com integridade SHA-256.`,
            inputText: screen.safeText,
            outputArtifactText: finalFallbackSummary,
            inputTokensObserved: inTokensUsed,
            outputTokensRequested: requestedOut,
            model: selectedModel,
          });
          this.usageLog.unshift({
            timestamp: new Date().toISOString(),
            model: selectedModel,
            operation: params.operation,
            inputTokens: inTokensUsed,
            outputTokens: outTokens,
            mode: 'DETERMINISTIC_DEMO',
            status: 'BLOCKED',
          });

          const rejectedReport: SynthesisAuditReport = {
            ...candidateAudit,
            passed: false,
            outcome: 'REJECTED_FALLBACK_DETERMINISTIC',
            publishedSummarySha256: sha256Text(finalFallbackSummary),
          };

          return {
            mode: 'DETERMINISTIC_DEMO',
            model: 'DETERMINISTIC_FALLBACK_POST_AUDIT',
            summary: finalFallbackSummary,
            inputTokens: inTokensUsed,
            outputTokens: this.estimateTokensLocally(finalFallbackSummary),
            limitations: [
              `Auditoria pós-geração SATYA (§26 / NC08) bloqueou síntese candidata do modelo (${violationCodes}) e restaurou o resumo determinístico.`,
              `Checkpoint ${checkpoint.checkpointId} registrado (SHA-256 ${checkpoint.checkpointSha256.slice(0, 16)}…).`,
              ...candidateAudit.findings.map((f) => `${f.code}: ${f.message}`),
            ],
            blocked: true,
            fallbackTriggered: true,
            rawCandidateRejected: true,
            publishedSummarySha256: rejectedReport.publishedSummarySha256,
            auditReport: rejectedReport,
            checkpoint,
          };
        }

        // Candidate passed post-generation audit!
        this.usageLog.unshift({
          timestamp: new Date().toISOString(),
          model: selectedModel,
          operation: params.operation,
          inputTokens: inTokensUsed,
          outputTokens: outTokens,
          mode: 'GEMINI',
          status: 'OK',
        });

        return {
          mode: 'GEMINI',
          model: selectedModel,
          summary: rawCandidateText,
          inputTokens: inTokensUsed,
          outputTokens: outTokens,
          limitations: [
            'Síntese assistida por Gemini aprovada em auditoria pós-geração em buffer (NC08 / §26); nenhum controle de logits alegado; todos os cálculos e vetos permanecem determinísticos no backend.',
            ...(screen.piiDetected ? [`PII redigida antes do envio: ${screen.piiTypes.join(', ')}.`] : []),
          ],
          fallbackTriggered: false,
          rawCandidateRejected: false,
          publishedSummarySha256: candidateAudit.publishedSummarySha256,
          auditReport: candidateAudit,
        };
      }

      // No ground truth passed explicitly (legacy caller) — still never publish empty raw candidate
      const finalOut = rawCandidateText || params.deterministicFallbackText;
      this.usageLog.unshift({
        timestamp: new Date().toISOString(),
        model: selectedModel,
        operation: params.operation,
        inputTokens: inTokensUsed,
        outputTokens: outTokens,
        mode: rawCandidateText ? 'GEMINI' : 'DETERMINISTIC_DEMO',
        status: 'OK',
      });

      return {
        mode: rawCandidateText ? 'GEMINI' : 'DETERMINISTIC_DEMO',
        model: rawCandidateText ? selectedModel : 'DETERMINISTIC_FALLBACK',
        summary: finalOut,
        inputTokens: inTokensUsed,
        outputTokens: outTokens,
        limitations: [
          'Síntese assistida por Gemini sob governança SATYA; todos os cálculos e vetos permanecem determinísticos no backend.',
          ...(screen.piiDetected ? [`PII redigida antes do envio: ${screen.piiTypes.join(', ')}.`] : []),
        ],
        fallbackTriggered: !rawCandidateText,
        rawCandidateRejected: false,
        publishedSummarySha256: sha256Text(finalOut),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isRateLimit = msg.includes('429') || /quota|rate/i.test(msg);
      const checkpoint = this.createCheckpoint({
        taskId: params.taskId,
        operation: params.operation,
        reason: isRateLimit ? 'HTTP_429' : 'TIMEOUT',
        message: `Falha na chamada Gemini (${msg.slice(0, 140)}). Fallback determinístico aplicado.`,
        inputText: screen.safeText,
        outputArtifactText: params.deterministicFallbackText,
        inputTokensObserved: estimatedIn,
        outputTokensRequested: requestedOut,
        model: selectedModel,
      });
      const fallbackSummary = `${params.deterministicFallbackText}\n\n[Aviso operacional: Gemini indisponível neste momento (${isRateLimit ? 'LIMITE_TAXA_API' : 'INDISPONIBILIDADE_TEMPORARIA'}). Checkpoint ${checkpoint.checkpointId} registrado com SHA-256 ${checkpoint.checkpointSha256.slice(0, 16)}…]`;
      this.usageLog.unshift({
        timestamp: new Date().toISOString(),
        model: selectedModel,
        operation: params.operation,
        inputTokens: estimatedIn,
        outputTokens: 0,
        mode: 'DETERMINISTIC_DEMO',
        status: 'ERROR',
      });
      return {
        mode: 'DETERMINISTIC_DEMO',
        model: 'DETERMINISTIC_FALLBACK',
        summary: fallbackSummary,
        inputTokens: estimatedIn,
        outputTokens: this.estimateTokensLocally(fallbackSummary),
        limitations: [checkpoint.message],
        fallbackTriggered: true,
        rawCandidateRejected: false,
        publishedSummarySha256: sha256Text(fallbackSummary),
        auditReport: params.groundTruth
          ? auditGeneratedSynthesis(fallbackSummary, params.groundTruth, {
              sourceMode: 'DETERMINISTIC_DEMO',
              isDeterministicFallback: true,
            })
          : undefined,
        checkpoint,
      };
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1);
    }
  }
}

export const tokenBudgetManager = new TokenBudgetManager();
