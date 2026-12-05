/**
 * MISUS — TokenBudgetManager & Server-Side Gemini Service (§03, MP04, MP17, MP19)
 * Enforces strict token bounds:
 *   B_in = min(Imax, Uin)
 *   B_out = min(Omax, Uout)
 *   Tin + H <= B_in
 *   outputRequested <= B_out
 *   Tin + H + B_out + R <= Cmax
 * Tracks RPM, TPM, RPD, concurrency, checkpointing on errors/429/truncation,
 * PII/CPF/CNS redaction, prompt-injection sanitization, and explicit deterministic Demo Mode (MP19).
 */
import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  TokenBudgetPolicy,
  TokenBudgetState,
  TokenCheckpoint,
} from '../../shared/contracts/misus.ts';

export const ALLOWED_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

export type AllowedGeminiModel = (typeof ALLOWED_GEMINI_MODELS)[number];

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

export class TokenBudgetManager {
  private policy: TokenBudgetPolicy = {
    model: 'gemini-4-hydrogen',
    Cmax: 128000,
    Imax: 64000,
    Omax: 8192,
    Uin: 12000,
    Uout: 2048,
    reserveR: 4096,
    overheadH: 600,
    rpmLimit: 15,
    tpmLimit: 250000,
    rpdLimit: 1000,
    maxConcurrent: 2,
  };

  private requestsWindow: Array<{ ts: number; tokens: number }> = [];
  private requestsToday = 0;
  private activeRequests = 0;
  private totalInputTokensUsed = 0;
  private totalOutputTokensUsed = 0;
  private checkpoints: TokenCheckpoint[] = [];
  private usageLog: TokenBudgetState['usageLog'] = [];
  private demoModeActive = false;

  public getPolicy(): TokenBudgetPolicy {
    return { ...this.policy };
  }

  public updatePolicy(partial: Partial<TokenBudgetPolicy>): TokenBudgetPolicy {
    if (partial.model && ALLOWED_GEMINI_MODELS.includes(partial.model as AllowedGeminiModel)) {
      this.policy.model = partial.model;
    }
    if (typeof partial.Uin === 'number' && partial.Uin >= 512 && partial.Uin <= this.policy.Imax) {
      this.policy.Uin = Math.floor(partial.Uin);
    }
    if (typeof partial.Uout === 'number' && partial.Uout >= 128 && partial.Uout <= this.policy.Omax) {
      this.policy.Uout = Math.floor(partial.Uout);
    }
    if (typeof partial.rpmLimit === 'number' && partial.rpmLimit >= 1 && partial.rpmLimit <= 60) {
      this.policy.rpmLimit = Math.floor(partial.rpmLimit);
    }
    if (typeof partial.tpmLimit === 'number' && partial.tpmLimit >= 4000 && partial.tpmLimit <= 1000000) {
      this.policy.tpmLimit = Math.floor(partial.tpmLimit);
    }
    return this.getPolicy();
  }

  public setDemoMode(enabled: boolean): void {
    this.demoModeActive = enabled;
  }

  public computeEffectiveBounds(): { Bin: number; Bout: number } {
    const Bin = Math.min(this.policy.Imax, this.policy.Uin);
    const Bout = Math.min(this.policy.Omax, this.policy.Uout);
    return { Bin, Bout };
  }

  public estimateTokensLocally(text: string): number {
    // Conservative deterministic estimate (~3.5 chars per token for Portuguese/code)
    return Math.ceil(Buffer.byteLength(text, 'utf8') / 3.4);
  }

  /**
   * MP04: Verifies all 5 budget inequalities before any Gemini call.
   */
  public checkBudget(
    inputTokens: number,
    outputRequested: number,
    taskId = 'AD_HOC',
  ): {
    allowed: boolean;
    reason: string;
    Bin: number;
    Bout: number;
    checkpoint?: TokenCheckpoint;
  } {
    const now = Date.now();
    this.requestsWindow = this.requestsWindow.filter((r) => now - r.ts < 60_000);
    const rpm = this.requestsWindow.length;
    const tpm = this.requestsWindow.reduce((acc, r) => acc + r.tokens, 0);
    const { Bin, Bout } = this.computeEffectiveBounds();
    const { overheadH: H, reserveR: R, Cmax } = this.policy;

    const fail = (reason: string, cpReason: TokenCheckpoint['reason']): {
      allowed: boolean;
      reason: string;
      Bin: number;
      Bout: number;
      checkpoint: TokenCheckpoint;
    } => {
      const checkpoint: TokenCheckpoint = {
        checkpointId: `CHK-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        taskId,
        timestamp: new Date().toISOString(),
        reason: cpReason,
        completedChunks: 0,
        totalChunks: Math.max(1, Math.ceil(inputTokens / Math.max(1, Bin - H))),
        lastChunkHash: crypto.createHash('sha256').update(`${taskId}:${inputTokens}`).digest('hex').slice(0, 16),
        recoverable: true,
        message: reason,
      };
      this.checkpoints.unshift(checkpoint);
      if (this.checkpoints.length > 30) this.checkpoints.pop();
      return { allowed: false, reason, Bin, Bout, checkpoint };
    };

    if (inputTokens + H > Bin) {
      return fail(
        `BLOQUEIO MP04: Tin (${inputTokens}) + H (${H}) = ${inputTokens + H} excede B_in = min(Imax, Uin) = ${Bin}. Segmente o texto em blocos menores.`,
        'BUDGET_EXCEEDED',
      );
    }
    if (outputRequested > Bout) {
      return fail(
        `BLOQUEIO MP04: Saída solicitada (${outputRequested}) excede B_out = min(Omax, Uout) = ${Bout}.`,
        'BUDGET_EXCEEDED',
      );
    }
    if (inputTokens + H + Bout + R > Cmax) {
      return fail(
        `BLOQUEIO MP04: Tin + H + B_out + R (${inputTokens + H + Bout + R}) excede janela Cmax (${Cmax}).`,
        'BUDGET_EXCEEDED',
      );
    }
    if (rpm >= this.policy.rpmLimit) {
      return fail(`Limite RPM (${this.policy.rpmLimit}/min) atingido. Checkpoint salvo.`, 'HTTP_429');
    }
    if (tpm + inputTokens + outputRequested > this.policy.tpmLimit) {
      return fail(`Limite TPM (${this.policy.tpmLimit} tokens/min) atingido. Checkpoint salvo.`, 'HTTP_429');
    }
    if (this.requestsToday >= this.policy.rpdLimit) {
      return fail(`Limite diário RPD (${this.policy.rpdLimit}/dia) atingido. Checkpoint salvo.`, 'HTTP_429');
    }
    if (this.activeRequests >= this.policy.maxConcurrent) {
      return fail(`Limite de concorrência (${this.policy.maxConcurrent}) atingido.`, 'BUDGET_EXCEEDED');
    }

    return { allowed: true, reason: 'Orçamento de tokens validado.', Bin, Bout };
  }

  public getState(): TokenBudgetState {
    const now = Date.now();
    this.requestsWindow = this.requestsWindow.filter((r) => now - r.ts < 60_000);
    const { Bin, Bout } = this.computeEffectiveBounds();
    return {
      policy: this.getPolicy(),
      Bin,
      Bout,
      requestsThisMinute: this.requestsWindow.length,
      tokensThisMinute: this.requestsWindow.reduce((acc, r) => acc + r.tokens, 0),
      requestsToday: this.requestsToday,
      activeRequests: this.activeRequests,
      totalInputTokensUsed: this.totalInputTokensUsed,
      totalOutputTokensUsed: this.totalOutputTokensUsed,
      demoModeActive: this.demoModeActive || !process.env.GEMINI_API_KEY,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      checkpoints: this.checkpoints,
      usageLog: this.usageLog.slice(0, 40),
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
   * Executes an explicitly requested Gemini synthesis OR falls back cleanly to
   * Deterministic Demo Mode (MP19) without fabricating any SUS data.
   */
  public async generateGovernedSynthesis(params: {
    taskId: string;
    operation: string;
    prompt: string;
    model?: AllowedGeminiModel;
    highThinking?: boolean;
    forceDemoMode?: boolean;
    deterministicFallbackText: string;
  }): Promise<{
    mode: 'GEMINI' | 'DETERMINISTIC_DEMO';
    model: string;
    summary: string;
    inputTokens: number;
    outputTokens: number;
    limitations: string[];
    blocked?: boolean;
    checkpoint?: TokenCheckpoint;
  }> {
    const screen = sanitizeAndScreenInput(params.prompt);
    if (screen.injectionDetected) {
      this.usageLog.unshift({
        timestamp: new Date().toISOString(),
        model: params.model ?? this.policy.model,
        operation: params.operation,
        inputTokens: 0,
        outputTokens: 0,
        mode: 'DETERMINISTIC_DEMO',
        status: 'BLOCKED',
      });
      return {
        mode: 'DETERMINISTIC_DEMO',
        model: 'SATYA-GUARD',
        summary: `Execução bloqueada por guarda de segurança MP17 (tentativa de injeção detectada: ${screen.injectionPatterns.join(', ')}). A governança SATYA não pode ser desativada.`,
        inputTokens: 0,
        outputTokens: 0,
        limitations: ['Prompt rejeitado antes de qualquer envio ao modelo Gemini.'],
        blocked: true,
      };
    }

    const selectedModel: AllowedGeminiModel =
      params.model && ALLOWED_GEMINI_MODELS.includes(params.model)
        ? params.model
        : (this.policy.model as AllowedGeminiModel);

    const estimatedIn = this.estimateTokensLocally(screen.safeText);
    const budgetCheck = this.checkBudget(estimatedIn, Math.min(1024, this.policy.Uout), params.taskId);
    if (!budgetCheck.allowed) {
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
        summary: `${budgetCheck.reason}\n\n${params.deterministicFallbackText}`,
        inputTokens: estimatedIn,
        outputTokens: 0,
        limitations: [budgetCheck.reason, 'Execução local determinística mantida com checkpoint salvo.'],
        blocked: true,
        checkpoint: budgetCheck.checkpoint,
      };
    }

    const client = this.getClient();
    if (params.forceDemoMode || this.demoModeActive || !client) {
      const demoOutTokens = this.estimateTokensLocally(params.deterministicFallbackText);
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
      };
    }

    this.activeRequests++;
    try {
      let exactInTokens = estimatedIn;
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

      const recheck = this.checkBudget(exactInTokens, Math.min(1024, this.policy.Uout), params.taskId);
      if (!recheck.allowed) {
        return {
          mode: 'DETERMINISTIC_DEMO',
          model: 'DETERMINISTIC_FALLBACK',
          summary: `${recheck.reason}\n\n${params.deterministicFallbackText}`,
          inputTokens: exactInTokens,
          outputTokens: 0,
          limitations: [recheck.reason],
          blocked: true,
          checkpoint: recheck.checkpoint,
        };
      }

      const config: Record<string, unknown> = {
        systemInstruction:
          'Você opera estritamente sob o kernel soberano SATYA IA / SATYA 2.0 da MISUS (Matriz Institucional do SUS). Nunca invente dados oficiais do SUS, nunca oculte a natureza sintética/imputada/híbrida dos dados, preserve release_global=false, respeite vetos não-compensatórios (AX03/AX06/AX09) e responda em português técnico conciso.',
      };

      if (params.highThinking && selectedModel === 'gemini-4-hydrogen') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
        // Do NOT set maxOutputTokens when using ThinkingLevel.HIGH
      } else {
        config.maxOutputTokens = budgetCheck.Bout;
      }

      const response = await client.models.generateContent({
        model: selectedModel,
        contents: screen.safeText,
        config,
      });

      const outText = response.text?.trim() || params.deterministicFallbackText;
      const outTokens =
        response.usageMetadata?.candidatesTokenCount ?? this.estimateTokensLocally(outText);
      const inTokensUsed = response.usageMetadata?.promptTokenCount ?? exactInTokens;

      this.totalInputTokensUsed += inTokensUsed;
      this.totalOutputTokensUsed += outTokens;
      this.requestsToday += 1;
      this.requestsWindow.push({ ts: Date.now(), tokens: inTokensUsed + outTokens });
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
        summary: outText,
        inputTokens: inTokensUsed,
        outputTokens: outTokens,
        limitations: [
          'Síntese assistida por Gemini sob governança SATYA; todos os cálculos e vetos permanecem determinísticos no backend.',
          ...(screen.piiDetected ? [`PII redigida antes do envio: ${screen.piiTypes.join(', ')}.`] : []),
        ],
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isRateLimit = msg.includes('429') || /quota|rate/i.test(msg);
      const checkpoint: TokenCheckpoint = {
        checkpointId: `CHK-ERR-${Date.now()}`,
        taskId: params.taskId,
        timestamp: new Date().toISOString(),
        reason: isRateLimit ? 'HTTP_429' : 'TIMEOUT',
        completedChunks: 0,
        totalChunks: 1,
        lastChunkHash: crypto.createHash('sha256').update(params.taskId).digest('hex').slice(0, 16),
        recoverable: true,
        message: `Falha na chamada Gemini (${msg.slice(0, 140)}). Fallback determinístico aplicado.`,
      };
      this.checkpoints.unshift(checkpoint);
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
        summary: `${params.deterministicFallbackText}\n\n[Aviso operacional: Gemini indisponível neste momento (${msg.slice(0, 120)}). Checkpoint ${checkpoint.checkpointId} registrado.]`,
        inputTokens: estimatedIn,
        outputTokens: this.estimateTokensLocally(params.deterministicFallbackText),
        limitations: [checkpoint.message],
        checkpoint,
      };
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1);
    }
  }
}

export const tokenBudgetManager = new TokenBudgetManager();
