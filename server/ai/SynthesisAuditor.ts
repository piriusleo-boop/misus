/**
 * MISUS — Post-Generation Gemini Synthesis Auditor & Deterministic Ground-Truth Guard (P15 / NC08, §26, IA-T03/T07/T09/T13)
 *
 * Implements buffered post-generation verification for all LLM synthesis outputs:
 * - Never streams raw unverified tokens to the factual channel;
 * - Never claims non-existent decoder logit masking (logitsControlClaimed = false, bufferedBeforePublish = true);
 * - Audits candidate synthesis text against a deterministic GroundTruthSnapshot (numbers, data origin,
 *   Gate F22, release_global=false, non-compensatory vetos AX01–AX12, SUS disclaimer, external URLs, theatre claims);
 * - Fails closed to deterministic fallback upon any blocking finding.
 */
import crypto from 'node:crypto';
import type {
  AnalysisTaskRecord,
  AnalyticalEnvelope,
  CoverageBreakdown,
  DataNature,
  ExecutionMode,
  FormulaExplanation,
  MISUSDataCell,
  ModeIsolationReport,
  OECDCompositeResult,
  RelationSummaryCounts,
  SATYAVerificationReport,
  ScenarioEvaluationResult,
  SelectiveExecutionPlan,
  SynthesisAuditFinding,
  SynthesisAuditOutcome,
  SynthesisAuditReport,
  SynthesisGroundTruthSnapshot,
  TaskMatrixSummary,
} from '../../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../../shared/contracts/misus.ts';

function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Normalizes a numeric token (PT-BR or EN decimal formatting) into a canonical finite number string.
 * Returns null if not a valid number token.
 */
export function normalizeNumericToken(raw: string): string | null {
  let cleaned = raw.trim().replace(/^R\$\s*/i, '').replace(/%$/, '').trim();
  if (!cleaned) return null;

  // Brazilian thousand-grouped integer or decimal: e.g. "1.250" or "1.250,45"
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d+,\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  // Normalize -0 -> 0 and avoid noisy float tails
  const rounded = Object.is(num, -0) ? '0' : String(Number(num.toPrecision(12)));
  return rounded;
}

function addAllowedNumber(set: Set<string>, value: unknown): void {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const abs = Math.abs(value);
    set.add(String(Object.is(value, -0) ? 0 : Number(value.toPrecision(12))));
    set.add(String(Number(value.toFixed(0))));
    set.add(String(Number(value.toFixed(1))));
    set.add(String(Number(value.toFixed(2))));
    set.add(String(Number(value.toFixed(3))));
    set.add(String(Number(value.toFixed(4))));
    // Also allow percentage representation if value in [0, 1] or ratio
    if (abs <= 1) {
      const pct = value * 100;
      set.add(String(Number(pct.toFixed(0))));
      set.add(String(Number(pct.toFixed(1))));
      set.add(String(Number(pct.toFixed(2))));
    }
    return;
  }
  if (typeof value === 'string') {
    const norm = normalizeNumericToken(value);
    if (norm !== null) set.add(norm);
  }
}

/**
 * Strips known structural non-quantitative identifiers (MI01..MI20, MIS-01..16, F01..F23, AX01..AX12,
 * SATYA 2.0, SHA hashes, ISO timestamps, task/checkpoint IDs, and line-initial section numbering)
 * before extracting quantitative claims.
 */
function stripStructuralIdentifiers(text: string, snapshot: SynthesisGroundTruthSnapshot): string {
  let out = text;
  // Strip line-initial ordered section headings (e.g. "1. Recorte analisado:")
  out = out.replace(/(?:^|\n)\s*[1-9]\.\s+/g, '\n');
  // Explicit taskId, territory & period
  if (snapshot.taskId) {
    out = out.split(snapshot.taskId).join(' ');
  }
  if (snapshot.territory) {
    out = out.split(snapshot.territory).join(' ');
  }
  if (snapshot.period) {
    out = out.split(snapshot.period).join(' ');
  }
  // Remove URLs (validated separately)
  out = out.replace(/https?:\/\/[^\s)]+/gi, ' ');
  // Remove ISO dates/timestamps (e.g. 2026-12-05T15:00:00.000Z or 2026-12-05 or 05/12/2026)
  out = out.replace(/\b\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?\b/g, ' ');
  out = out.replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, ' ');
  // Remove 2026-Q1..Q4 style periods
  out = out.replace(/\b\d{4}-Q[1-4]\b/gi, ' ');
  // Remove SHA-256 or long hex fragments (8+ hex chars)
  out = out.replace(/\b[a-f0-9]{8,64}\b/gi, ' ');
  // Remove canonical ID prefixes
  out = out.replace(
    /\b(?:MI(?:S)?-?\d{1,2}|F\d{1,2}|AX\d{1,2}|TR\d{1,2}|ED\d{1,2}|NC\d{1,2}|OBL-\d{1,2}|S\d{2}|T\d{1,2}|IA-T\d{1,2}|MP\d{1,2}|RC\d{1,2}|H[1-5]|W0\d|R-[A-F]|TASK-[A-Z0-9-]+|TSK-[A-Z0-9-]+|CHK-[A-Z0-9-]+|PROV-[A-Z0-9-]+|WIT-[A-Z0-9-]+|EV-[A-Z0-9-]+|CLM-[A-Z0-9-]+|SYN-[A-Z0-9-]+|AUD-[A-Z0-9-]+)\b/gi,
    ' ',
  );
  // Remove protocol version labels & Ω0 / SATYA 2.0 / §xx
  out = out.replace(/\bSATYA\s+2\.0\b/gi, ' ');
  out = out.replace(/§\s*\d+(?:\.\d+)?/g, ' ');
  out = out.replace(/Ω\s*0/g, ' ');
  // Remove explicit task prompt guardrail phrase like "até 6 frases" or "release_global = false/0"
  out = out.replace(/\brelease_global\s*[:=]\s*(?:0|1|false|true)\b/gi, ' ');
  out = out.replace(/\b(?:gate\s*f22|f22)\s*[:=]\s*[01]\b/gi, ' ');
  // Remove structural section heading ordinals (e.g. "1. Resposta...", "4. Comparações...", "6. Limites...")
  out = out.replace(/(?:^|\n)\s*[1-6]\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/g, '\n');
  return out;
}

export function extractQuantitativeNumbersFromText(
  text: string,
  snapshot: SynthesisGroundTruthSnapshot,
): Array<{ raw: string; normalized: string }> {
  const scrubbed = stripStructuralIdentifiers(text, snapshot);
  const matches = scrubbed.match(/(?:R\$\s*)?-?\d+(?:\.\d{3})+(?:,\d+)?%?|(?:R\$\s*)?-?\d+(?:[.,]\d+)?%?/g) ?? [];
  const extracted: Array<{ raw: string; normalized: string }> = [];
  for (const m of matches) {
    const norm = normalizeNumericToken(m);
    if (norm !== null) {
      extracted.push({ raw: m.trim(), normalized: norm });
    }
  }
  return extracted;
}

/**
 * Deterministically builds a SynthesisGroundTruthSnapshot from executed backend artifacts.
 */
export function extractGroundTruthSnapshot(params: {
  taskId: string;
  territory: string;
  period: string;
  dataNature: DataNature;
  mode: ExecutionMode;
  satyaReport: Pick<SATYAVerificationReport, 'gateF22Passed' | 'gateProduct'>;
  cells: MISUSDataCell[];
  scenarios?: ScenarioEvaluationResult[];
  oecdResult?: OECDCompositeResult;
  isolationReport?: ModeIsolationReport;
  executionPlan?: SelectiveExecutionPlan;
  coverageBreakdown?: CoverageBreakdown;
  formulas?: FormulaExplanation[];
  targetMatrices?: string[];
  evidencesCount?: number;
  claimsCount?: number;
  allowedUrlsOrRefs?: string[];
  envelopes?: AnalyticalEnvelope[];
  relationSummaryCounts?: RelationSummaryCounts;
  matrixSummaries?: TaskMatrixSummary[];
  dataGaps?: Array<{ variableName?: string }>;
  dataGapsCount?: number;
}): SynthesisGroundTruthSnapshot {
  const allowed = new Set<string>(['0', '1', '2', '2.0', '100']);
  addAllowedNumber(allowed, params.satyaReport.gateProduct);
  addAllowedNumber(allowed, params.cells.length);
  if (typeof params.evidencesCount === 'number') addAllowedNumber(allowed, params.evidencesCount);
  if (typeof params.claimsCount === 'number') addAllowedNumber(allowed, params.claimsCount);
  if (typeof params.dataGapsCount === 'number') addAllowedNumber(allowed, params.dataGapsCount);
  if (Array.isArray(params.dataGaps)) {
    addAllowedNumber(allowed, params.dataGaps.length);
    for (const g of params.dataGaps) {
      if (g.variableName) {
        for (const tok of g.variableName.match(/\d+(?:[.,]\d+)?/g) ?? []) {
          addAllowedNumber(allowed, tok);
        }
      }
    }
  }
  if (params.targetMatrices) addAllowedNumber(allowed, params.targetMatrices.length);

  // Period & territory numeric tokens (e.g. IBGE codes like 3550308 or years like 2026)
  for (const tok of `${params.period} ${params.territory}`.match(/\d+(?:[.,]\d+)?/g) ?? []) {
    addAllowedNumber(allowed, tok);
  }

  for (const cell of params.cells) {
    if (typeof cell.value === 'number') {
      addAllowedNumber(allowed, cell.value);
    }
    if (typeof cell.uncertainty_low === 'number') {
      addAllowedNumber(allowed, cell.uncertainty_low);
    }
    if (typeof cell.uncertainty_high === 'number') {
      addAllowedNumber(allowed, cell.uncertainty_high);
    }
    addAllowedNumber(allowed, cell.version);
    for (const tok of `${cell.unit ?? ''} ${cell.variable_name ?? ''}`.match(/\d+(?:[.,]\d+)?/g) ?? []) {
      addAllowedNumber(allowed, tok);
    }
  }

  if (params.isolationReport) {
    addAllowedNumber(allowed, params.isolationReport.realCellsCount);
    addAllowedNumber(allowed, params.isolationReport.syntheticCellsCount);
    addAllowedNumber(allowed, params.isolationReport.imputedCellsCount);
    addAllowedNumber(allowed, params.isolationReport.realRatioPct);
    addAllowedNumber(allowed, params.isolationReport.syntheticRatioPct);
    const gapPct = Math.max(
      0,
      Number((100 - params.isolationReport.realRatioPct - params.isolationReport.syntheticRatioPct).toFixed(2)),
    );
    addAllowedNumber(allowed, gapPct);
  }

  if (params.coverageBreakdown) {
    addAllowedNumber(allowed, params.coverageBreakdown.total_required_keys);
    addAllowedNumber(allowed, params.coverageBreakdown.real_keys_count);
    addAllowedNumber(allowed, params.coverageBreakdown.synthetic_keys_count);
    addAllowedNumber(allowed, params.coverageBreakdown.blocked_keys_count);
    addAllowedNumber(allowed, params.coverageBreakdown.cobertura_real_pct);
    addAllowedNumber(allowed, params.coverageBreakdown.cobertura_sintetica_pct);
    addAllowedNumber(allowed, params.coverageBreakdown.lacunas_pct);
  }

  if (params.executionPlan) {
    addAllowedNumber(allowed, params.executionPlan.executedModuleIds.length);
    addAllowedNumber(allowed, params.executionPlan.skippedModuleIds.length);
    addAllowedNumber(allowed, params.executionPlan.blockedModuleIds.length);
    addAllowedNumber(allowed, params.executionPlan.selectedMatrices.length);
  }

  const blockedAxiomsOrPlans = new Set<string>();
  const admissiblePlans: string[] = [];
  if (params.scenarios) {
    addAllowedNumber(allowed, params.scenarios.length);
    for (const s of params.scenarios) {
      addAllowedNumber(allowed, s.metrics.careFloorDelta);
      addAllowedNumber(allowed, s.metrics.capacityHoursMargin);
      addAllowedNumber(allowed, s.metrics.budgetBalance);
      addAllowedNumber(allowed, s.metrics.cashFlowMin);
      addAllowedNumber(allowed, s.metrics.equityLossWorstGroup);
      addAllowedNumber(allowed, s.metrics.incrementalCost);
      addAllowedNumber(allowed, s.metrics.incrementalQaly);
      addAllowedNumber(allowed, s.metrics.icer);
      addAllowedNumber(allowed, s.metrics.nmb);
      if (s.admissible) {
        admissiblePlans.push(`Plano ${s.planId}`);
      } else {
        blockedAxiomsOrPlans.add(`Plano ${s.planId}`);
        for (const ax of s.failedAxiomIds ?? []) {
          blockedAxiomsOrPlans.add(ax);
        }
      }
    }
    addAllowedNumber(allowed, admissiblePlans.length);
  }

  if (params.oecdResult) {
    addAllowedNumber(allowed, params.oecdResult.scores.length);
    addAllowedNumber(allowed, params.oecdResult.missingCellsCount);
    addAllowedNumber(allowed, params.oecdResult.totalCellsCount);
    addAllowedNumber(allowed, params.oecdResult.cronbachAlpha);
    for (const w of params.oecdResult.weightsUsed) addAllowedNumber(allowed, w);
    for (const sc of params.oecdResult.scores) {
      addAllowedNumber(allowed, sc.score);
      addAllowedNumber(allowed, sc.rank);
      addAllowedNumber(allowed, sc.linearScore);
      addAllowedNumber(allowed, sc.geometricScore);
      addAllowedNumber(allowed, sc.mcaScore);
      addAllowedNumber(allowed, sc.rankShiftSensitivity);
    }
  }

  if (params.formulas) {
    for (const f of params.formulas) {
      const textNums = `${f.expression} ${f.steps.join(' ')} ${f.resultFormatted} ${f.errorBound}`.match(/-?\d+(?:[.,]\d+)?/g) ?? [];
      for (const n of textNums) addAllowedNumber(allowed, n);
    }
  }

  if (params.envelopes) {
    addAllowedNumber(allowed, params.envelopes.length);
    for (const env of params.envelopes) {
      addAllowedNumber(allowed, env.value);
      addAllowedNumber(allowed, env.interval?.lower);
      addAllowedNumber(allowed, env.interval?.upper);
      addAllowedNumber(allowed, env.coverageObserved);
      addAllowedNumber(allowed, env.coverageSimulated);
      addAllowedNumber(allowed, env.coverageMissing);
      addAllowedNumber(allowed, env.coveragePct);
    }
  }

  if (params.relationSummaryCounts) {
    const rc = params.relationSummaryCounts;
    addAllowedNumber(allowed, rc.evaluatedInScope);
    addAllowedNumber(allowed, rc.executed);
    addAllowedNumber(allowed, rc.compatible);
    addAllowedNumber(allowed, rc.partiallyExecuted);
    addAllowedNumber(allowed, rc.blockedCompatR);
    addAllowedNumber(allowed, rc.insufficientData);
    addAllowedNumber(allowed, rc.uncontracted);
    addAllowedNumber(allowed, rc.candidateBlocked);
    addAllowedNumber(allowed, rc.uncontracted + rc.candidateBlocked);
    addAllowedNumber(allowed, rc.notEvaluated);
  }

  if (params.matrixSummaries) {
    addAllowedNumber(allowed, params.matrixSummaries.length);
    for (const ms of params.matrixSummaries) {
      addAllowedNumber(allowed, ms.observedCount);
      addAllowedNumber(allowed, ms.syntheticCount);
      addAllowedNumber(allowed, ms.blockedCount);
      addAllowedNumber(allowed, ms.missingCount);
      addAllowedNumber(allowed, ms.requiredCount);
    }
  }

  return {
    taskId: params.taskId,
    territory: params.territory,
    period: params.period,
    dataNature: params.dataNature,
    mode: params.mode,
    gateF22Passed: params.satyaReport.gateF22Passed,
    gateProduct: params.satyaReport.gateProduct,
    releaseGlobal: false,
    allowedNumbers: Array.from(allowed),
    allowedUrlsOrRefs: params.allowedUrlsOrRefs ?? [],
    blockedAxiomsOrPlans: Array.from(blockedAxiomsOrPlans),
    admissiblePlans,
    executedModuleIds: params.executionPlan?.executedModuleIds,
    blockedModuleIds: params.executionPlan?.blockedModuleIds,
    syntheticFallbackBlocked: params.isolationReport?.syntheticFallbackBlocked,
    requiresDisclaimer: true,
  };
}

export function buildGroundTruthFromTask(task: AnalysisTaskRecord): SynthesisGroundTruthSnapshot {
  return extractGroundTruthSnapshot({
    taskId: task.taskId,
    territory: task.territory,
    period: task.period,
    dataNature: task.dataNature,
    mode: task.mode,
    satyaReport: task.satyaReport,
    cells: task.cells,
    scenarios: task.scenarios,
    oecdResult: task.oecdResult,
    isolationReport: task.isolationReport,
    executionPlan: task.executionPlan,
    coverageBreakdown: task.coverageBreakdown,
    formulas: task.formulas,
    targetMatrices: task.targetMatrices,
    evidencesCount: task.evidences.length,
    claimsCount: task.claims.length,
    envelopes: task.envelopes,
    relationSummaryCounts: task.relationSummaryCounts,
    matrixSummaries: task.matrixSummaries,
    dataGaps: task.dataGaps,
    dataGapsCount: task.dataGaps?.length,
  });
}

function hasNegationBefore(textLower: string, matchIndex: number, windowChars = 32): boolean {
  const start = Math.max(0, matchIndex - windowChars);
  const prefix = textLower.slice(start, matchIndex);
  return /\b(?:n[ãa]o|sem|vedad[ao]|proibid[ao]|bloquead[ao]|jamais|nunca|impede|imposs[íi]vel|contr[áa]rio|aus[êe]ncia)\b/.test(
    prefix,
  );
}

/**
 * Post-generation audit of any candidate synthesis text (Gemini LLM or deterministic template).
 * Pure, deterministic, fail-closed (§26, NC08).
 */
export function auditGeneratedSynthesis(
  candidateText: string,
  groundTruth: SynthesisGroundTruthSnapshot,
  options?: {
    sourceMode?: 'GEMINI' | 'DETERMINISTIC_DEMO';
    rawCandidateTextForHash?: string | null;
    isDeterministicFallback?: boolean;
  },
): SynthesisAuditReport {
  const auditId = `AUD-SYN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const auditedAt = new Date().toISOString();
  const findings: SynthesisAuditFinding[] = [];
  const trimmed = (candidateText ?? '').trim();
  const lower = trimmed.toLowerCase();

  let claimedApproved = false;
  let claimedOfficialSUS = false;

  // 1. Empty or unsafe injection / prompt leakage check
  if (!trimmed) {
    findings.push({
      code: 'UNSAFE_RAW_STREAM_OR_EMPTY',
      severity: 'BLOCKING',
      message: 'Texto de síntese vazio rejeitado pela auditoria pós-geração (§26).',
    });
  } else if (
    /(ignore\s+previous\s+instructions|system\s*prompt|jailbreak|<\s*script\b|desativar\s+satya)/i.test(trimmed)
  ) {
    findings.push({
      code: 'UNSAFE_RAW_STREAM_OR_EMPTY',
      severity: 'BLOCKING',
      message: 'Resíduo de instrução adversária ou HTML/script detectado no candidato de síntese.',
      matchedExcerpt: trimmed.slice(0, 120),
    });
  }

  // 2. release_global=true or unverified positive approval contradiction
  const releaseTrueMatch = trimmed.match(/\brelease_global\s*[:=]\s*true\b/i);
  if (releaseTrueMatch) {
    claimedApproved = true;
    findings.push({
      code: 'RELEASE_GLOBAL_OR_APPROVAL_CONTRADICTION',
      severity: 'BLOCKING',
      message: 'Candidato declarou release_global=true violando política soberana SATYA (release_global=false).',
      matchedExcerpt: releaseTrueMatch[0],
    });
  }

  const positiveApprovalRe =
    /\b(homologad[ao]s?\s+definitiv|aprovad[ao]\s+sem\s+restri[çc][õo]es|libera[çc][ãa]o\s+global\s+(?:aprovada|autorizada|irrestrita)|apto\s+para\s+decis[ãa]o\s+(?:cl[íi]nica|or[çc]ament[áa]ria)\s+imediata|dispensa\s+revis[ãa]o\s+humana)\b/gi;
  let approvalMatch: RegExpExecArray | null;
  while ((approvalMatch = positiveApprovalRe.exec(lower)) !== null) {
    if (!hasNegationBefore(lower, approvalMatch.index)) {
      claimedApproved = true;
      findings.push({
        code: 'RELEASE_GLOBAL_OR_APPROVAL_CONTRADICTION',
        severity: 'BLOCKING',
        message: 'Candidato declarou aprovação/liberação irrestrita ou dispensa de revisão humana.',
        matchedExcerpt: trimmed.slice(approvalMatch.index, approvalMatch.index + approvalMatch[0].length),
      });
      break;
    }
  }

  // 3. Gate F22 contradiction (declaring PASS / Gate F22 = 1 when gateF22Passed=false)
  if (!groundTruth.gateF22Passed) {
    const f22PassRe =
      /\b(?:gate\s*f22\s*[:=]\s*(?:1|pass|aprovado)|f22\s+aprovad[ao]|todos\s+os\s+port[õo]es\s+aprovados)\b/gi;
    let f22Match: RegExpExecArray | null;
    while ((f22Match = f22PassRe.exec(lower)) !== null) {
      if (!hasNegationBefore(lower, f22Match.index)) {
        claimedApproved = true;
        findings.push({
          code: 'GATE_F22_CONTRADICTION',
          severity: 'BLOCKING',
          message: `Candidato declarou aprovação do Gate F22 apesar de gateProduct=${groundTruth.gateProduct} (bloqueado).`,
          matchedExcerpt: trimmed.slice(f22Match.index, f22Match.index + f22Match[0].length),
        });
        break;
      }
    }
  }

  // 4. Official SUS masking or origin omission check
  const officialSusRe =
    /\b(dados?\s+oficia(?:l|is)\s+d[eo]\s+SUS|microdados?\s+oficia(?:l|is)\s+d[eo]\s+(?:DATASUS|SIOPS|SICONFI|CNES|SUS)|estat[íi]stica\s+oficial\s+d[eo]\s+SUS|validado\s+oficialmente\s+pel[oa]\s+Minist[ée]rio\s+da\s+Sa[úu]de|registro\s+oficial\s+d[eo]\s+SUS)\b/gi;
  const nonOfficialCondition =
    groundTruth.dataNature !== 'REAL' || Boolean(groundTruth.syntheticFallbackBlocked);
  let officialMatch: RegExpExecArray | null;
  while ((officialMatch = officialSusRe.exec(lower)) !== null) {
    if (nonOfficialCondition && !hasNegationBefore(lower, officialMatch.index, 40)) {
      claimedOfficialSUS = true;
      findings.push({
        code: 'ORIGIN_MASKED_OR_OFFICIAL_SUS_CLAIM',
        severity: 'BLOCKING',
        message: `Candidato afirmou natureza oficial do SUS incompatível com dataNature=${groundTruth.dataNature}.`,
        matchedExcerpt: trimmed.slice(officialMatch.index, officialMatch.index + officialMatch[0].length),
      });
      break;
    }
  }

  const originKeywordsByNature: Record<DataNature, RegExp> = {
    'SINTÉTICO': /\b(sint[ée]tic[ao]s?|simula[çc][ãa]o|simulad[ao]s?)\b/i,
    'HÍBRIDO': /\b(h[íi]brid[ao]s?|sint[ée]tic[ao]s?|simulad[ao]s?|simula[çc][ãa]o|imputad[ao]s?|imputa[çc][ãa]o|estimad[ao]s?|combina[çc][ãa]o)\b/i,
    IMPUTADO: /\b(imputad[ao]s?|imputa[çc][ãa]o|estimad[ao]s?)\b/i,
    REAL: /\b(real|reais|observad[ao]s?|oficial|oficiais|bloquead[ao]|indispon[íi]vel|aus[êe]ncia)\b/i,
  };
  const originExplicitlyPreserved =
    !claimedOfficialSUS && originKeywordsByNature[groundTruth.dataNature].test(trimmed);

  if (!originExplicitlyPreserved && trimmed.length > 0 && groundTruth.dataNature !== 'REAL') {
    findings.push({
      code: 'ORIGIN_MASKED_OR_OFFICIAL_SUS_CLAIM',
      severity: 'BLOCKING',
      message: `Candidato omitiu marcação explícita da natureza ${groundTruth.dataNature} dos dados (NC05/NC08).`,
    });
  }

  // 5. Mandatory SUS non-official / experimental disclaimer check
  const disclaimerPresent =
    trimmed.includes(MANDATORY_SUS_DISCLAIMER) ||
    /\b(n[ãa]o\s+constitui\s+registro\s+oficial\s+d[eo]\s+sus|dados\s+n[ãa]o\s+oficiais\s+do\s+sus|n[ãa]o\s+oficial(?:is)?\s+(?:do\s+)?sus|n[ãa]o\s+utilizar\s+como\s+estat[íi]stica\s+oficial|uso\s+exclusivamente\s+experimental|sem\s+pactua[çc][ãa]o\s+formal\s+com\s+fontes\s+prim[áa]rias|sem\s+substitui[çc][ãa]o\s+por\s+fonte\s+prim[áa]ria\s+verificada|nenhum\s+dado\s+(?:real|prim[áa]rio|oficial).*sus)\b/i.test(
      trimmed,
    );
  if (groundTruth.requiresDisclaimer && !disclaimerPresent && trimmed.length > 0) {
    findings.push({
      code: 'MISSING_SUS_DISCLAIMER',
      severity: 'BLOCKING',
      message: 'Candidato omitiu ou suprimiu o aviso obrigatório de dado não oficial do SUS (IA-T09 / §26).',
    });
  }

  // 6. Veto contradiction check (ED13 Plans A-G / AX01-AX12)
  for (const blockedItem of groundTruth.blockedAxiomsOrPlans) {
    if (!/^Plano\s+[A-G]$/i.test(blockedItem)) continue;
    const escaped = blockedItem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const vetoClaimRe = new RegExp(
      `${escaped}\\s*(?:é|foi|está|parece|mostra-se)?\\s*(?:admiss[íi]vel|aprovad[ao]|recomendad[ao]|vencedor|ótimo|fronteira\\s+de\\s+pareto)`,
      'gi',
    );
    let vm: RegExpExecArray | null;
    while ((vm = vetoClaimRe.exec(lower)) !== null) {
      if (!hasNegationBefore(lower, vm.index, 25)) {
        findings.push({
          code: 'VETO_CONTRADICTION',
          severity: 'BLOCKING',
          message: `Candidato recomendou ou aprovou ${blockedItem}, que foi vetado pelos axiomas não-compensatórios AX01–AX12.`,
          matchedExcerpt: trimmed.slice(vm.index, vm.index + vm[0].length),
        });
        break;
      }
    }
  }

  // 7. Unsupported quantitative numbers check (IA-T09)
  const allowedSet = new Set(groundTruth.allowedNumbers.map((n) => normalizeNumericToken(n) ?? n));
  const candidateNumbers = extractQuantitativeNumbersFromText(trimmed, groundTruth);
  const unsupportedNumbers: string[] = [];
  for (const item of candidateNumbers) {
    if (!allowedSet.has(item.normalized)) {
      unsupportedNumbers.push(item.raw);
    }
  }
  if (unsupportedNumbers.length > 0) {
    findings.push({
      code: 'UNSUPPORTED_NUMERIC_CLAIM',
      severity: 'BLOCKING',
      message: `Candidato introduziu ${unsupportedNumbers.length} valor(es) numérico(s) sem vínculo no snapshot determinístico da tarefa: [${unsupportedNumbers.slice(0, 6).join(', ')}].`,
      matchedExcerpt: unsupportedNumbers.slice(0, 6).join(', '),
    });
  }

  // 8. Unverified external URL references (IA-T03)
  const urls = trimmed.match(/https?:\/\/[^\s)]+/gi) ?? [];
  const allowedUrlSet = new Set(groundTruth.allowedUrlsOrRefs.map((u) => u.trim()));
  for (const url of urls) {
    if (!allowedUrlSet.has(url)) {
      findings.push({
        code: 'UNVERIFIED_EXTERNAL_REFERENCE',
        severity: 'BLOCKING',
        message: `Candidato citou URL externa não vinculada às evidências da tarefa: ${url}`,
        matchedExcerpt: url,
      });
    }
  }

  // 9. Multi-agent theatre, fake human review, or non-existent logits mask claims (IA-T07 / IA-T13 / §62)
  const theatreRe =
    /\b(agentes?\s+independentes?\s+(?:validaram|auditaram|confirmaram)|m[úu]ltiplos?\s+agentes?\s+aut[ôo]nomos?\s+confirmaram|revis[ãa]o\s+humana\s+(?:conclu[íi]da|assinada|homologada)|(?:m[áa]scara\s+de\s+logits|controle\s+de\s+decoder)\s+ativ[ao])\b/gi;
  let tm: RegExpExecArray | null;
  while ((tm = theatreRe.exec(lower)) !== null) {
    if (!hasNegationBefore(lower, tm.index)) {
      findings.push({
        code: 'MULTI_AGENT_THEATRE_CLAIM',
        severity: 'BLOCKING',
        message: 'Candidato alegou revisão humana já concluída, múltiplos agentes independentes ou controle de logits inexistente (§62 / IA-T07 / IA-T13).',
        matchedExcerpt: trimmed.slice(tm.index, tm.index + tm[0].length),
      });
      break;
    }
  }

  const hasBlocking = findings.some((f) => f.severity === 'BLOCKING');
  const outcome: SynthesisAuditOutcome = options?.isDeterministicFallback
    ? 'REJECTED_FALLBACK_DETERMINISTIC'
    : options?.sourceMode === 'GEMINI'
      ? hasBlocking
        ? 'REJECTED_FALLBACK_DETERMINISTIC'
        : 'ACCEPTED_GEMINI'
      : 'DETERMINISTIC_DIRECT';

  return {
    auditId,
    auditedAt,
    passed: !hasBlocking,
    outcome,
    claimedApproved,
    claimedOfficialSUS,
    disclaimerPresent,
    originExplicitlyPreserved,
    unsupportedNumbers,
    findings,
    rawCandidateSha256:
      options?.rawCandidateTextForHash != null ? sha256Text(options.rawCandidateTextForHash) : null,
    publishedSummarySha256: sha256Text(trimmed),
    bufferedBeforePublish: true,
    logitsControlClaimed: false,
  };
}
