/**
 * MISUS — Shared TypeScript Contracts & Runtime Validators
 * Governed by SATYA IA / SATYA 2.0 Sovereign Kernel
 */

export const EPISTEMIC_STATES = [
  'OBSERVADO',
  'CALCULADO',
  'ESTIMADO',
  'NÃO_VERIFICADO',
  'CONFLITANTE',
  'INSUFICIENTE',
] as const;
export type EpistemicState = (typeof EPISTEMIC_STATES)[number];

export const OPERATIONAL_STATUSES = [
  'PASS',
  'FAIL',
  'INSUFFICIENT',
  'CONFLICT',
] as const;
export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number];

export const SOURCE_ACCESS_LEVELS = [
  'INDIRECT',
  'ACCESS_FAILED',
  'ACCESS_PARTIAL',
  'ACCESS_DIRECT_TEXT',
  'ACCESS_DIRECT_STRUCTURED',
  'ACCESS_DIRECT_VERIFIED',
] as const;
export type SourceAccessLevel = (typeof SOURCE_ACCESS_LEVELS)[number];

export const DATA_NATURES = [
  'REAL',
  'SINTÉTICO',
  'IMPUTADO',
  'HÍBRIDO',
] as const;
export type DataNature = (typeof DATA_NATURES)[number];

export type ExecutionMode = 'REAL' | 'SINTÉTICO' | 'HÍBRIDO';

export const DATA_LAYERS = [
  'RAW',
  'CLEANED',
  'HARMONIZED',
  'TRANSFORMED',
  'ANALYSIS_READY',
  'RESULT',
] as const;
export type DataLayer = (typeof DATA_LAYERS)[number];

export type MissingnessType = 'MCAR' | 'MAR' | 'MNAR' | 'UNASSESSED';

export type TernaryValue = 1 | 0 | '⊥';

export const MANDATORY_SUS_DISCLAIMER =
  'Este dado não constitui registro oficial do SUS e não deve ser usado para decisão clínica, orçamentária ou institucional real sem substituição por fonte primária verificada.';

export type OriginDisplayLabel =
  | 'REAL — OBSERVADO'
  | 'SINTÉTICO — SIMULAÇÃO'
  | 'IMPUTADO — ESTIMATIVA'
  | 'HÍBRIDO — CONTÉM DADOS SINTÉTICOS OU IMPUTADOS';

export function getOriginDisplayLabel(nature: DataNature): OriginDisplayLabel {
  switch (nature) {
    case 'SINTÉTICO':
      return 'SINTÉTICO — SIMULAÇÃO';
    case 'IMPUTADO':
      return 'IMPUTADO — ESTIMATIVA';
    case 'HÍBRIDO':
      return 'HÍBRIDO — CONTÉM DADOS SINTÉTICOS OU IMPUTADOS';
    case 'REAL':
    default:
      return 'REAL — OBSERVADO';
  }
}

/**
 * Mandatory 20-field ProvenanceRecord required by §17.3 for ProvenanceTooltip
 * and universal propagation across all tables, charts, matrices, and exports.
 */
export interface ProvenanceRecord {
  id: string;
  origin: DataNature;
  originLabel: OriginDisplayLabel;
  whyNotReal: string;
  realSourceAttempted: string;
  realAccessStatus: SourceAccessLevel;
  realAccessTimestamp: string;
  generationOrImputationMethod: string;
  methodReference: string;
  parametersAndSeed: string;
  modelAssumptions: string;
  missingnessMechanism: MissingnessType;
  uncertaintyAndInterval: string;
  imputationRatioPct: number;
  syntheticRatioPct: number;
  sensitivitySummary: string;
  epistemicState: EpistemicState;
  operationalStatus: OperationalStatus;
  versionAndTimestamp: string;
  lineagePath: string[];
  allowedUses: string[];
  prohibitedUses: string[];
  susDisclaimer: string;
}

export interface MISUSDataCell {
  cell_id: string;
  entity_id: string;
  matrix_id: string;
  variable_id: string;
  variable_name: string;
  value: number | string | null;
  unit: string;
  period: string;
  territory: string;
  stratum: string;
  layer: DataLayer;
  valid_from: string;
  valid_to: string | null;
  system_from: string;
  system_to: string | null;
  epistemic_state: EpistemicState;
  operational_status: OperationalStatus;
  data_nature: DataNature;
  provenance: ProvenanceRecord;
  lineage_ids: string[];
  formula_ref?: string;
  uncertainty_low?: number | null;
  uncertainty_high?: number | null;
  quarantine_reason?: string | null;
}

export interface ValidationIssue {
  field: string;
  code: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
}

export function validateMISUSDataCell(cell: unknown): {
  valid: boolean;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  if (!cell || typeof cell !== 'object') {
    return {
      valid: false,
      issues: [{ field: 'root', code: 'INVALID_OBJECT', message: 'Célula MISUSDataCell ausente ou malformada.', severity: 'ERROR' }],
    };
  }
  const c = cell as Partial<MISUSDataCell>;
  if (!c.cell_id || typeof c.cell_id !== 'string') {
    issues.push({ field: 'cell_id', code: 'MISSING_ID', message: 'cell_id obrigatório.', severity: 'ERROR' });
  }
  if (!c.matrix_id || !/^MI(0[1-9]|1[0-9]|20)$/.test(c.matrix_id)) {
    issues.push({ field: 'matrix_id', code: 'INVALID_MATRIX', message: 'matrix_id deve pertencer a MI01..MI20.', severity: 'ERROR' });
  }
  if (!c.epistemic_state || !EPISTEMIC_STATES.includes(c.epistemic_state)) {
    issues.push({
      field: 'epistemic_state',
      code: 'INVALID_EPISTEMIC_STATE',
      message: `Estado epistêmico inválido. Taxonomia fechada: ${EPISTEMIC_STATES.join(', ')}.`,
      severity: 'ERROR',
    });
  }
  if (!c.operational_status || !OPERATIONAL_STATUSES.includes(c.operational_status)) {
    issues.push({
      field: 'operational_status',
      code: 'INVALID_OP_STATUS',
      message: `Status operacional inválido. Permitidos: ${OPERATIONAL_STATUSES.join(', ')}.`,
      severity: 'ERROR',
    });
  }
  if (!c.data_nature || !DATA_NATURES.includes(c.data_nature)) {
    issues.push({
      field: 'data_nature',
      code: 'INVALID_DATA_NATURE',
      message: `Natureza do dado inválida. Permitidas: ${DATA_NATURES.join(', ')}.`,
      severity: 'ERROR',
    });
  }
  if (!c.layer || !DATA_LAYERS.includes(c.layer)) {
    issues.push({ field: 'layer', code: 'INVALID_LAYER', message: 'Camada de dados inválida.', severity: 'ERROR' });
  }
  if (!c.valid_from || !c.system_from) {
    issues.push({ field: 'bitemporal', code: 'MISSING_BITEMPORAL', message: 'Timestamps bitemporais valid_from e system_from são obrigatórios.', severity: 'ERROR' });
  }
  if (!c.provenance || typeof c.provenance !== 'object') {
    issues.push({ field: 'provenance', code: 'MISSING_PROVENANCE', message: 'ProvenanceRecord obrigatório em toda célula.', severity: 'ERROR' });
  } else {
    if (c.data_nature !== 'REAL' && !c.provenance.susDisclaimer) {
      issues.push({ field: 'provenance.susDisclaimer', code: 'MISSING_DISCLAIMER', message: 'Aviso obrigatório do SUS ausente para dado não-real.', severity: 'ERROR' });
    }
    if (c.data_nature === 'SINTÉTICO' && c.epistemic_state === 'OBSERVADO') {
      issues.push({
        field: 'epistemic_state',
        code: 'SYNTHETIC_AS_OBSERVED',
        message: 'Dado sintético jamais pode ser rotulado como OBSERVADO.',
        severity: 'ERROR',
      });
    }
    if (c.data_nature === 'IMPUTADO' && c.epistemic_state === 'OBSERVADO') {
      issues.push({
        field: 'epistemic_state',
        code: 'IMPUTED_AS_OBSERVED',
        message: 'Dado imputado jamais pode ser rotulado como OBSERVADO.',
        severity: 'ERROR',
      });
    }
  }
  return { valid: issues.filter((i) => i.severity === 'ERROR').length === 0, issues };
}

export interface CorpusSection {
  id: string;
  documentId: string;
  level: number;
  title: string;
  lineStart: number;
  lineEnd: number;
  byteStart: number;
  byteEnd: number;
  contentClass: 'NORMATIVE' | 'FORMULA' | 'EXAMPLE' | 'TABLE' | 'CODE' | 'HISTORICAL_TEST';
  sha256: string;
}

export interface CorpusFormula {
  id: string;
  documentId: string;
  line: number;
  expression: string;
  contextHeading: string;
}

export interface CorpusDeduplicationRecord {
  id: string;
  sha256: string;
  canonicalDocId: string;
  canonicalLines: string;
  duplicateOccurrences: Array<{
    documentId: string;
    fileName: string;
    lineStart: number;
    lineEnd: number;
    byteStart: number;
    byteEnd: number;
    heading: string;
  }>;
  byteLength: number;
  exactMatchVerified: boolean;
}

export interface RuleEntry {
  ruleId: string;
  sourceDocId: string;
  sourceFileName: string;
  sectionTitle: string;
  lineStart: number;
  category:
    | 'SATYA_CORE'
    | 'MISUS_AXIOM'
    | 'MISUS_MATRIX'
    | 'MISUS_DATA'
    | 'OCDE_JRC'
    | 'CONITEC'
    | 'CIPI_TDM_MAPP'
    | 'LOGIC_MATH'
    | 'SECURITY_GOVERNANCE';
  normativeText: string;
  contentClass: 'NORMATIVE' | 'FORMULA' | 'HISTORICAL_TEST' | 'EXAMPLE';
  crossReferences: string[];
  sha256: string;
}

export interface CorpusDocumentRecord {
  documentId: string;
  fileName: string;
  relativePath: string;
  encodingUtf8Valid: boolean;
  truncatedOrCorrupted: boolean;
  byteLength: number;
  lineCount: number;
  sha256: string;
  versionDetected: string;
  sectionsCount: number;
  formulasCount: number;
  tablesCount: number;
  codeBlocksCount: number;
  normativeRulesCount: number;
  historicalTestsSeparatedCount: number;
  externalReferences: string[];
  coveragePct: number;
  gaps: string[];
  processedAt: string;
  sections: CorpusSection[];
  formulas: CorpusFormula[];
}

export interface CorpusReadReport {
  status: OperationalStatus;
  totalFiles: number;
  totalBytes: number;
  totalLines: number;
  totalRulesIndexed: number;
  exactDuplicatesCollapsed: number;
  originalsPreserved: boolean;
  documents: CorpusDocumentRecord[];
  deduplications: CorpusDeduplicationRecord[];
  rules: RuleEntry[];
  gaps: string[];
  note: string;
}

export interface TokenBudgetPolicy {
  model: string;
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

export interface TokenCheckpoint {
  checkpointId: string;
  taskId: string;
  timestamp: string;
  reason: 'BUDGET_EXCEEDED' | 'HTTP_429' | 'TIMEOUT' | 'TRUNCATED_OUTPUT' | 'MANUAL_PAUSE';
  completedChunks: number;
  totalChunks: number;
  lastChunkHash: string;
  recoverable: boolean;
  message: string;
}

export interface TokenBudgetState {
  policy: TokenBudgetPolicy;
  Bin: number;
  Bout: number;
  requestsThisMinute: number;
  tokensThisMinute: number;
  requestsToday: number;
  activeRequests: number;
  totalInputTokensUsed: number;
  totalOutputTokensUsed: number;
  demoModeActive: boolean;
  geminiConfigured: boolean;
  checkpoints: TokenCheckpoint[];
  usageLog: Array<{
    timestamp: string;
    model: string;
    operation: string;
    inputTokens: number;
    outputTokens: number;
    mode: 'GEMINI' | 'DETERMINISTIC_DEMO';
    status: 'OK' | 'BLOCKED' | 'ERROR';
  }>;
}

export interface ObligationRecord {
  id: string;
  domain: 'EVIDENCE' | 'MATH' | 'LOGIC' | 'DOMAIN' | 'SAFETY' | 'GOVERNANCE';
  description: string;
  status: OperationalStatus;
  witness: string;
  refutationAttempted: boolean;
  refutationResult: string;
  epistemicState: EpistemicState;
}

export interface AccessRecord {
  accessId: string;
  sourceId: string;
  sourceName: string;
  url: string;
  method: string;
  timestamp: string;
  httpStatus: number | null;
  accessLevel: SourceAccessLevel;
  sha256: string | null;
  byteLength: number;
  notes: string;
}

export interface EvidenceRecord {
  evidenceId: string;
  accessId: string;
  locator: string;
  excerpt: string;
  claimIds: string[];
  admissible: boolean;
  admissibilityReason: string;
  epistemicState: EpistemicState;
  version: number;
  revoked: boolean;
}

export interface ClaimRecord {
  claimId: string;
  statement: string;
  matrixId: string;
  epistemicState: EpistemicState;
  operationalStatus: OperationalStatus;
  dataNature: DataNature;
  evidenceIds: string[];
  dependsOnClaimIds: string[];
  version: number;
  revoked: boolean;
  revocationReason?: string;
}

export interface AuditAxisResult {
  axis: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L';
  name: string;
  status: OperationalStatus;
  details: string;
  obligationsChecked: number;
}

export interface SATYAVerificationReport {
  taskId: string;
  kernelVersion: string;
  satyaActive: true;
  releaseGlobal: false;
  gateF22Passed: boolean;
  gateProduct: 0 | 1;
  overallStatus: OperationalStatus;
  obligations: ObligationRecord[];
  auditAxes: AuditAxisResult[];
  revocationsCount: number;
  verifierDiscriminationChecked: boolean;
  outputCompositionConsistent: boolean;
  timestamp: string;
}

export interface FormulaSymbolDetail {
  symbol: string;
  meaning: string;
  unit: string;
  domain: string;
  valueUsed?: string;
}

export interface FormulaExplanation {
  formulaId: string;
  name: string;
  expression: string;
  sourceRef: string;
  symbols: FormulaSymbolDetail[];
  steps: string[];
  resultFormatted: string;
  errorBound: string;
  limitations: string[];
}

export interface MatrixSpec {
  id: string;
  codeNumber: number;
  name: string;
  grain: string;
  minimumColumns: string[];
  functionSummary: string;
  centralQuestion: string;
  connectedMatrices: string[];
  transversal: boolean;
  profiles: string[];
  methods: string[];
  blockers: string[];
  guideSteps: string[];
}

export interface ProfileSpec {
  id: string;
  name: string;
  matrices: string[];
  grain: string;
  outputs: string;
  blockers: string;
}

export interface InterfaceContract {
  id: string;
  from: string;
  to: string;
  route: string;
  operatorType: 'RELATIONAL_JOIN' | 'ARITHMETIC_COMPOSE' | 'BOOLEAN_COMPOSE' | 'CONSERVATION_CHECK' | 'GOVERNANCE_AUDIT' | 'SELF_TRANSFORM';
  description: string;
  compatibilityRule: string;
  nonSymmetricReason: string;
  vetoCondition: string;
}

export interface HyperedgeSpec {
  id: string;
  name: string;
  matrices: string[];
  couplingType: string;
  simultaneityCondition: string;
  vetoRule: string;
}

export interface RouteSpec {
  id: string;
  matrices: string[];
  flow: string;
}

export interface AxiomSpec {
  id: string;
  name: string;
  rule: string;
}

export interface CandidateInstitution {
  id: string;
  name: string;
  acronym: string;
  category: 'FEDERAL_SUS' | 'REGULACAO_CTI' | 'CONTROLE_FISCAL' | 'ESTATISTICA_PESQUISA' | 'GESTAO_FEDERATIVA' | 'INTERNACIONAL';
  roleDescription: string;
  status: 'CANDIDATA — NÃO PACTUADA';
  officialUrl: string;
}

export interface CandidateSource {
  id: string;
  name: string;
  institution: string;
  domain: string;
  url: string;
  accessType: 'PUBLIC_API' | 'PUBLIC_PORTAL' | 'RESTRICTED_INSTITUTIONAL';
  liveConnectorSupported: boolean;
  description: string;
  status: 'CANDIDATA — NÃO PACTUADA';
}

export interface ScenarioPlanSpec {
  planId: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
  name: string;
  description: string;
  careFloorDelta: number;
  capacityHoursMargin: number;
  budgetBalance: number;
  cashFlowMin: number;
  equityLossWorstGroup: number;
  incrementalCost: number;
  incrementalQaly: number;
  requiresNewResources: boolean;
}

export interface ScenarioEvaluationResult {
  planId: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
  name: string;
  description: string;
  admissible: boolean;
  paretoEfficient: boolean;
  vetos: string[];
  metrics: {
    careFloorDelta: number;
    capacityHoursMargin: number;
    budgetBalance: number;
    cashFlowMin: number;
    equityLossWorstGroup: number;
    incrementalCost: number;
    incrementalQaly: number;
    icer: number | null;
    nmb: number | null;
  };
  epistemicState: EpistemicState;
  operationalStatus: OperationalStatus;
  provenance: ProvenanceRecord;
}

export interface OECDCompositeInput {
  units: string[];
  indicators: Array<{
    id: string;
    name: string;
    polarity: 1 | -1;
    weight?: number;
  }>;
  matrix: Array<Array<number | null>>;
  normalization: 'MIN_MAX' | 'Z_SCORE';
  weighting: 'EQUAL' | 'CUSTOM' | 'PCA';
  aggregation: 'LINEAR' | 'GEOMETRIC' | 'MCA_CONDORCET';
  imputation: 'NONE' | 'MEAN' | 'HOT_DECK' | 'MULTIPLE_IMPUTATION';
  seed?: number;
  dataNature: DataNature;
  sourceNote: string;
}

export interface OECDCompositeResult {
  status: OperationalStatus;
  epistemicState: EpistemicState;
  dataNature: DataNature;
  missingCellsCount: number;
  totalCellsCount: number;
  imputationApplied: string;
  rubinSummary?: {
    m: number;
    pooledMean: number;
    withinVarianceU: number;
    betweenVarianceB: number;
    totalVarianceT: number;
    fractionMissingInfo: number;
  };
  cronbachAlpha: number | null;
  correlationMatrix: number[][];
  pcaEigenvalues: number[];
  pcaVarianceExplainedPct: number[];
  weightsUsed: number[];
  normalizedMatrix: Array<Array<number | null>>;
  scores: Array<{
    unit: string;
    score: number | null;
    rank: number | null;
    linearScore: number | null;
    geometricScore: number | null;
    mcaScore: number | null;
    rankShiftSensitivity: number;
    provenance: ProvenanceRecord;
  }>;
  caveatsTriggered: string[];
  formulas: FormulaExplanation[];
  provenance: ProvenanceRecord;
}

export interface AnalysisTaskRecord {
  taskId: string;
  title: string;
  question: string;
  territory: string;
  period: string;
  profileId: string;
  targetMatrices: string[];
  routeId: string;
  mode: ExecutionMode;
  modelUsed: string;
  createdAt: string;
  completedAt: string;
  status: OperationalStatus;
  epistemicState: EpistemicState;
  dataNature: DataNature;
  cells: MISUSDataCell[];
  scenarios: ScenarioEvaluationResult[];
  oecdResult?: OECDCompositeResult;
  claims: ClaimRecord[];
  evidences: EvidenceRecord[];
  accessRecords: AccessRecord[];
  satyaReport: SATYAVerificationReport;
  formulas: FormulaExplanation[];
  aiSynthesis?: {
    model: string;
    mode: 'GEMINI' | 'DETERMINISTIC_DEMO';
    summary: string;
    inputTokens: number;
    outputTokens: number;
    limitations: string[];
  };
  provenance: ProvenanceRecord;
}

export interface UnitTestResult {
  id: string;
  group: 'MP' | 'SATYA' | 'SATYA_IA';
  name: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  assertionSummary: string;
}
