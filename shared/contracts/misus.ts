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

/**
 * Canonical SATYA 2.0 §03 Operational Status axis (distinct from test/gate outcomes PASS/FAIL!).
 */
export const SATYA_OPERATIONAL_STATUSES = [
  'PROCESSADO',
  'NÃO_PROCESSADO',
  'PROCESSAMENTO_INCOMPLETO',
  'ACESSO_INDISPONÍVEL',
] as const;
export type SATYAOperationalStatus = (typeof SATYA_OPERATIONAL_STATUSES)[number];

/**
 * Distinct Gate / Verification / Test outcome metadata (SATYA 2.0 §03 line 83:
 * PASS/FAIL/NOT_RUN/NA_JUSTIFIED are verification metadata, never epistemic states or operational statuses).
 */
export const VERIFICATION_OUTCOMES = [
  'PASS',
  'FAIL',
  'INSUFFICIENT',
  'CONFLICT',
  'NOT_RUN',
  'NA_JUSTIFIED',
] as const;
export type VerificationOutcome = (typeof VERIFICATION_OUTCOMES)[number];

/**
 * Legacy gate-outcome subset retained for transitional compatibility; never conflate with SATYA_OPERATIONAL_STATUSES.
 */
export const OPERATIONAL_STATUSES = [
  'PASS',
  'FAIL',
  'INSUFFICIENT',
  'CONFLICT',
] as const;
export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number];

/**
 * Canonical SATYA 2.0 §03 Source Access axis (6 closed values).
 */
export const SATYA_SOURCE_ACCESS_STATES = [
  'NÃO_ACESSADA',
  'LOCALIZADA',
  'ABERTA_PARCIAL',
  'ABERTA_SUFICIENTE',
  'ABERTA_INTEGRAL',
  'INACESSÍVEL',
] as const;
export type SATYASourceAccessState = (typeof SATYA_SOURCE_ACCESS_STATES)[number];

export const FALSIFIABILITY_STATES = [
  'NÃO_APLICÁVEL',
  'FALSEÁVEL_NÃO_TESTADO',
  'TESTE_EXECUTADO_SOBREVIVEU',
  'TESTE_EXECUTADO_REFUTADO',
  'NÃO_FALSEÁVEL_COMO_FORMULADO',
] as const;
export type FalsifiabilityState = (typeof FALSIFIABILITY_STATES)[number];

export const CORROBORATION_STATES = [
  'FONTE_ÚNICA',
  'MÚLTIPLAS_FONTES_DEPENDENTES',
  'MÚLTIPLAS_FONTES_INDEPENDENTES',
  'CORROBORAÇÃO_NÃO_AVALIADA',
] as const;
export type CorroborationState = (typeof CORROBORATION_STATES)[number];

export const COVERAGE_STATES = [
  'COBERTURA_ALTA',
  'COBERTURA_PARCIAL',
  'COBERTURA_INSUFICIENTE',
] as const;
export type CoverageState = (typeof COVERAGE_STATES)[number];

export const CONSISTENCY_STATES = [
  'CONSISTENTE',
  'INCONSISTÊNCIA_INTERNA',
  'CONFLITO_ENTRE_FONTES',
] as const;
export type ConsistencyState = (typeof CONSISTENCY_STATES)[number];

export const COMPARABILITY_STATES = [
  'COMPARÁVEL',
  'COMPARABILIDADE_NÃO_VERIFICADA',
] as const;
export type ComparabilityState = (typeof COMPARABILITY_STATES)[number];

export const SEMANTIC_STATES = [
  'SEMANTICAMENTE_VALIDADO',
  'SEMÂNTICA_NÃO_VERIFICADA',
  'SEMANTICAMENTE_INCOMPATÍVEL',
] as const;
export type SemanticState = (typeof SEMANTIC_STATES)[number];

export const MATHEMATICAL_STATES = [
  'MATEMATICAMENTE_VALIDADO',
  'MATEMATICAMENTE_NÃO_VALIDADO',
  'OPERAÇÃO_INCOMPATÍVEL',
] as const;
export type MathematicalState = (typeof MATHEMATICAL_STATES)[number];

export const ANALYSIS_INTENT_STATES = [
  'PRESPECIFIED',
  'AMENDED',
  'EXPLORATORY',
  'POST_HOC',
] as const;
export type AnalysisIntentState = (typeof ANALYSIS_INTENT_STATES)[number];

export const RISK_LEVELS = [
  'LOW',
  'MODERATE',
  'HIGH',
  'CRITICAL',
] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const INFORMATION_ORIGINS = [
  'INFORMAÇÃO_FORNECIDA_PELO_USUÁRIO',
  'INFORMAÇÃO_CONTIDA_EM_ARQUIVO_FORNECIDO',
  'INFORMAÇÃO_OBTIDA_POR_FONTE_ACESSADA',
  'INFORMAÇÃO_CALCULADA_PELO_SISTEMA',
  'INFORMAÇÃO_INFERIDA_PELO_SISTEMA',
  'INFORMAÇÃO_RECUPERADA_DA_MEMÓRIA_PARAMÉTRICA',
] as const;
export type InformationOrigin = (typeof INFORMATION_ORIGINS)[number];

export const CLAIM_CATEGORIES = [
  'EMPÍRICO',
  'ANALÍTICO',
  'DEFINICIONAL',
  'NORMATIVO',
  'METODOLÓGICO',
  'DECLARATIVO',
] as const;
export type ClaimCategory = (typeof CLAIM_CATEGORIES)[number];

export const CLAIM_AUXILIARY_TYPES = [
  'FACTUAL',
  'NUMÉRICO',
  'MÉTODO',
  'RESULTADO',
  'INTERPRETATIVO',
  'CAUSAL',
  'COMPARATIVO',
  'RECOMENDAÇÃO',
  'DECLARAÇÃO',
] as const;
export type ClaimAuxiliaryType = (typeof CLAIM_AUXILIARY_TYPES)[number];

export const SATYA_TASK_MODES = ['LEVE', 'PADRÃO', 'CRÍTICO'] as const;
export type SATYATaskMode = (typeof SATYA_TASK_MODES)[number];

export const EXECUTION_PROFILES = [
  'MANUAL_CONVERSACIONAL',
  'INSTRUMENTADO',
  'CONTROLADO',
] as const;
export type ExecutionProfile = (typeof EXECUTION_PROFILES)[number];

export const WORKFLOW_PHASES = [
  'REGISTERED',
  'ACQUIRED',
  'VALIDATED',
  'TRANSFORMED',
  'ANALYSIS_READY',
  'EXECUTED',
  'TESTED',
  'AUDITED',
  'AUTHORIZED',
  'RELEASED',
  'BLOCKED',
  'REVOKED',
] as const;
export type WorkflowPhase = (typeof WORKFLOW_PHASES)[number];

export const ENGINEERING_MATURITY_STATES = [
  'CATALOGADO',
  'ESPECIFICADO',
  'IMPLEMENTADO',
  'TESTADO',
  'BLOQUEADO',
] as const;
export type EngineeringMaturityState = (typeof ENGINEERING_MATURITY_STATES)[number];

export const SOURCE_ACCESS_LEVELS = [
  'INDIRECT',
  'ACCESS_FAILED',
  'ACCESS_PARTIAL',
  'ACCESS_DIRECT_TEXT',
  'ACCESS_DIRECT_STRUCTURED',
  'ACCESS_DIRECT_VERIFIED',
] as const;
export type SourceAccessLevel = (typeof SOURCE_ACCESS_LEVELS)[number];

export function mapAccessLevelToSATYAAccess(level: SourceAccessLevel): SATYASourceAccessState {
  switch (level) {
    case 'ACCESS_FAILED':
      return 'INACESSÍVEL';
    case 'INDIRECT':
      return 'LOCALIZADA';
    case 'ACCESS_PARTIAL':
      return 'ABERTA_PARCIAL';
    case 'ACCESS_DIRECT_TEXT':
    case 'ACCESS_DIRECT_STRUCTURED':
      return 'ABERTA_SUFICIENTE';
    case 'ACCESS_DIRECT_VERIFIED':
      return 'ABERTA_INTEGRAL';
  }
}

export interface SATYAAxesProfile {
  epistemic_state: EpistemicState;
  operational_status: SATYAOperationalStatus;
  source_access: SATYASourceAccessState;
  falsifiability: FalsifiabilityState;
  corroboration: CorroborationState;
  coverage: CoverageState;
  consistency: ConsistencyState;
  comparability: ComparabilityState;
  semantics: SemanticState;
  mathematics: MathematicalState;
  analysis_intent: AnalysisIntentState;
  risk: RiskLevel;
  origin: InformationOrigin;
  claim_category: ClaimCategory;
}

export interface TaskPremiseRecord {
  id: string;
  text: string;
  addedByExecutor: boolean;
  justification: string;
}

export interface TaskSnapshotSigma {
  snapshot_id: string;
  policy_version: string;
  corpus_snapshot_hash: string | null;
  code_version: string;
  parameters_hash: string;
  created_at: string;
}

/**
 * Universal SATYA 2.0 §02 & MISUS-DATA §1.2 Task Contract:
 * T = (Q, D, C, Γ, E, M, O, V, P, A, σ)
 * Unknown fields remain null (never coerced to 0 or empty claims).
 */
export interface SATYATaskContract {
  task_id: string;
  version: number;
  idempotency_key: string;
  question_literal: string;
  auxiliary_questions: string[];
  purpose: string;
  consumer: string;
  decision_scope: string;
  expected_output: string;
  exclusions: string[];
  object_identity: string;
  domain: string;
  population: string | null;
  universe: string | null;
  grain: string;
  territory: string;
  territory_version: string | null;
  period_start: string;
  period_end: string | null;
  time_basis: string;
  estimand: string;
  comparators: string[];
  outcomes: string[];
  claim_category: ClaimCategory;
  mode: SATYATaskMode;
  risk: RiskLevel;
  execution_profile: ExecutionProfile;
  permissions: string[];
  custodian: string | null;
  review_required: boolean;
  criteria: string[];
  tolerances: string | null;
  stop_rule: string;
  premises_gamma: TaskPremiseRecord[];
  required_sources: string[];
  required_methods: string[];
  allowed_actions: string[];
  policy_version: string;
  snapshot_sigma: TaskSnapshotSigma;
  workflow_phase: WorkflowPhase;
  satya_operational_status: SATYAOperationalStatus;
}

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

/** MISUS-DATA §5.3 closed technical metadata reasons for absence, suppression, censorship, and zeros */
export const MISSING_REASONS = [
  'MISSING_NOT_REPORTED',
  'NOT_OBSERVED',
  'NOT_PROCESSED',
  'OUT_OF_SCOPE',
  'SUPPRESSED',
  'CENSORED',
  'ZERO_MEASURED',
  'ZERO_STRUCTURAL',
  'CONFLICT',
  'INVALID',
  'NOT_APPLICABLE_JUSTIFIED',
] as const;
export type MissingReason = (typeof MISSING_REASONS)[number];

export const TRANSFORM_ROUTINE_IDS = [
  'TR01',
  'TR02',
  'TR03',
  'TR04',
  'TR05',
  'TR06',
  'TR07',
  'TR08',
  'TR09',
  'TR10',
  'TR11',
  'TR12',
  'TR13',
] as const;
export type TransformRoutineId = (typeof TRANSFORM_ROUTINE_IDS)[number];

export interface DataPartitionCounts {
  raw: number;
  accepted: number;
  quarantined: number;
  duplicatesOfRepresentation: number;
  excludedJustified: number;
  partitionExact: boolean;
}

export interface BitemporalSnapshot {
  snapshot_id: string;
  task_id: string;
  policy_version: string;
  valid_at: string;
  system_at: string;
  cell_count: number;
  cell_ids: string[];
  canonical_sha256: string;
  created_at: string;
}

export interface TransformRunRecord {
  runId: string;
  routineId: TransformRoutineId;
  ruleVersion: string;
  status: OperationalStatus;
  inputCount: number;
  partitionCounts: DataPartitionCounts;
  outputCells: MISUSDataCell[];
  quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }>;
  warnings: string[];
  diagnostics: Record<string, unknown>;
  lineagePreserved: boolean;
  executedAt: string;
}

export interface EDComponentBinding {
  id: string;
  name: string;
  modulePath: string;
  symbolName: string;
  maturity: 'IMPLEMENTADO' | 'PARCIAL';
  notes: string;
}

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

export interface ProvenanceAncestryStats {
  totalAncestors: number;
  realCount: number;
  syntheticCount: number;
  imputedCount: number;
  hybridCount: number;
  realRatioPct: number;
  syntheticRatioPct: number;
  imputationRatioPct: number;
  originBreakdownMethod:
    | 'DIRECT_CELL_ANCESTRY'
    | 'WEIGHTED_PARENT_PROVENANCE'
    | 'NO_ANCESTORS';
}

export const SYNTHETIC_METHODS = [
  'PARAMETRIC_MONTE_CARLO',
  'CONSTRAINED_FIXTURE',
  'DISTRIBUTIONAL_SAMPLING',
] as const;
export type SyntheticMethod = (typeof SYNTHETIC_METHODS)[number];

export const SYNTHETIC_DISTRIBUTION_TYPES = [
  'FIXED',
  'BOUNDED_UNIFORM',
  'TRUNCATED_NORMAL',
] as const;
export type SyntheticDistributionType = (typeof SYNTHETIC_DISTRIBUTION_TYPES)[number];

export interface SyntheticVariableSpec {
  matrix_id: string;
  variable_id: string;
  variable_name: string;
  unit: string;
  stratum: string;
  layer: DataLayer;
  distribution: SyntheticDistributionType;
  center: number;
  spread: number;
  minAllowed: number;
  maxAllowed: number;
  nonNegative: boolean;
  sourceJustification: string;
}

export interface SyntheticConstraintRule {
  id: string;
  description: string;
  kind:
    | 'DOMAIN_BOUNDS'
    | 'NON_NEGATIVITY'
    | 'PERCENTAGE_0_100'
    | 'CONSERVATION_SUM'
    | 'SCHEMA_CONTRACT'
    | 'NO_OBSERVADO_LABEL';
  variableIds?: string[];
}

export interface SyntheticSpec {
  specId: string;
  specVersion: string;
  methodologyReference: string;
  territory: string;
  period: string;
  method: SyntheticMethod;
  prngAlgorithm: 'MULBERRY32';
  seed: number;
  whyNotReal: string;
  realSourceAttempted: string;
  realAccessStatus: SourceAccessLevel;
  targetMatrices: string[];
  variables: SyntheticVariableSpec[];
  constraints: SyntheticConstraintRule[];
  privacyGuarantee: {
    disclosureRiskModel: 'NO_MICRODATA_USED';
    realIndividualRecordsUsed: 0;
    reidentificationRisk: 'ZERO_NO_REAL_MICRODATA';
    notes: string;
  };
  sensitivityPerturbationSeeds: number[];
  createdAt: string;
  specSha256: string;
}

export interface SyntheticVariableSensitivity {
  variableId: string;
  matrixId: string;
  distribution: SyntheticDistributionType;
  primaryValue: number;
  minObserved: number;
  maxObserved: number;
  relativeSpanPct: number;
}

export interface SyntheticValidationCheck {
  id: string;
  passed: boolean;
  message: string;
}

export interface SyntheticValidation {
  validationId: string;
  specId: string;
  runId: string;
  passed: boolean;
  schemaValidCount: number;
  schemaTotalCount: number;
  domainBoundsViolations: string[];
  structuralConstraintViolations: string[];
  epistemicLabelViolations: string[];
  reproducibilityVerified: boolean;
  utilityFidelity: {
    measuredAgainstRealMicrodata: false;
    parameterConsistencyRmse: number;
    withinDeclaredBoundsRatioPct: number;
    summary: string;
  };
  privacyAssessment: {
    passed: boolean;
    realMicrodataRecordsExposed: 0;
    status: 'NO_REAL_MICRODATA_USED';
    notes: string;
  };
  sensitivityAnalysis: {
    executed: boolean;
    seedsEvaluated: number[];
    perVariableObservedRange: SyntheticVariableSensitivity[];
    maxRelativeSpanPct: number;
    summary: string;
  };
  checks: SyntheticValidationCheck[];
  validatedAt: string;
}

export interface SyntheticRun {
  runId: string;
  spec: SyntheticSpec;
  cells: MISUSDataCell[];
  cellCount: number;
  outputSha256: string;
  validation: SyntheticValidation;
  executedAt: string;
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
  ancestryStats?: ProvenanceAncestryStats;
  syntheticRunId?: string;
  syntheticSpecSha256?: string;
}

export interface MISUSDataCell {
  cell_id: string;
  version?: number;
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
  satya_operational_status?: SATYAOperationalStatus;
  data_nature: DataNature;
  /** MISUS-DATA §3.3 three distinct masks (never collapsed into one) */
  observation_mask?: 0 | 1;
  value_defined_mask?: 0 | 1;
  admissibility_mask?: 0 | 1;
  missing_reason?: string | null;
  satya_axes?: Partial<SATYAAxesProfile>;
  provenance: ProvenanceRecord;
  lineage_ids: string[];
  formula_ref?: string;
  uncertainty_low?: number | null;
  uncertainty_high?: number | null;
  quarantine_reason?: string | null;
  revoked?: boolean;
  revocation_reason?: string | null;
  /** Vínculo verificável servidor-emitido de escopo territorial, temporal e semântico (§08.1) */
  scopeBinding?: import('./territorialScope.ts').ScopeBinding;
  /** Metadados canônicos derivados exclusivamente de RequiredCellSpec para células SINTÉTICAS (nunca forja scopeBinding oficial) */
  syntheticSpecMeta?: {
    spec_key: string;
    territory_id: string;
    territory_scheme: string;
    reference_period: string;
    grain: string;
    stratum_id: string;
    measure_definition_version: string;
    unit_id: string;
  };
}

export interface ValidationIssue {
  field: string;
  code: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
}

export function validateSATYAAxesProfile(profile: unknown): {
  valid: boolean;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  if (!profile || typeof profile !== 'object') {
    return {
      valid: false,
      issues: [{ field: 'axes', code: 'INVALID_OBJECT', message: 'SATYAAxesProfile ausente ou malformado.', severity: 'ERROR' }],
    };
  }
  const p = profile as Partial<SATYAAxesProfile>;
  const checkEnum = <T extends readonly string[]>(field: string, val: unknown, allowed: T) => {
    if (typeof val !== 'string' || !allowed.includes(val)) {
      issues.push({
        field,
        code: 'INVALID_CLOSED_AXIS',
        message: `Valor inválido para eixo fechado ${field}: ${String(val)}. Permitidos: ${allowed.join(', ')}.`,
        severity: 'ERROR',
      });
    }
  };

  checkEnum('epistemic_state', p.epistemic_state, EPISTEMIC_STATES);
  checkEnum('operational_status', p.operational_status, SATYA_OPERATIONAL_STATUSES);
  checkEnum('source_access', p.source_access, SATYA_SOURCE_ACCESS_STATES);
  checkEnum('falsifiability', p.falsifiability, FALSIFIABILITY_STATES);
  checkEnum('corroboration', p.corroboration, CORROBORATION_STATES);
  checkEnum('coverage', p.coverage, COVERAGE_STATES);
  checkEnum('consistency', p.consistency, CONSISTENCY_STATES);
  checkEnum('comparability', p.comparability, COMPARABILITY_STATES);
  checkEnum('semantics', p.semantics, SEMANTIC_STATES);
  checkEnum('mathematics', p.mathematics, MATHEMATICAL_STATES);
  checkEnum('analysis_intent', p.analysis_intent, ANALYSIS_INTENT_STATES);
  checkEnum('risk', p.risk, RISK_LEVELS);
  checkEnum('origin', p.origin, INFORMATION_ORIGINS);
  checkEnum('claim_category', p.claim_category, CLAIM_CATEGORIES);

  // Cross-axis SATYA §03 invariants
  if (p.origin === 'INFORMAÇÃO_RECUPERADA_DA_MEMÓRIA_PARAMÉTRICA' && p.epistemic_state === 'OBSERVADO') {
    issues.push({
      field: 'origin',
      code: 'PARAMETRIC_AS_OBSERVED',
      message: 'SATYA §03: Memória paramétrica jamais pode receber estado OBSERVADO.',
      severity: 'ERROR',
    });
  }
  if (
    (p.operational_status === 'NÃO_PROCESSADO' || p.operational_status === 'ACESSO_INDISPONÍVEL') &&
    (p.epistemic_state === 'OBSERVADO' || p.epistemic_state === 'CALCULADO')
  ) {
    issues.push({
      field: 'operational_status',
      code: 'UNPROCESSED_AS_VERIFIED',
      message: `SATYA §03: Status operacional ${p.operational_status} é incompatível com estado ${p.epistemic_state}.`,
      severity: 'ERROR',
    });
  }
  if (
    p.origin === 'INFORMAÇÃO_OBTIDA_POR_FONTE_ACESSADA' &&
    (p.source_access === 'NÃO_ACESSADA' || p.source_access === 'INACESSÍVEL') &&
    p.epistemic_state === 'OBSERVADO'
  ) {
    issues.push({
      field: 'source_access',
      code: 'UNACCESSED_AS_OBSERVED',
      message: `SATYA §03: Acesso ${p.source_access} não sustenta estado OBSERVADO.`,
      severity: 'ERROR',
    });
  }
  if (
    (p.semantics === 'SEMANTICAMENTE_INCOMPATÍVEL' || p.mathematics === 'OPERAÇÃO_INCOMPATÍVEL') &&
    p.consistency === 'CONSISTENTE' &&
    p.epistemic_state === 'CALCULADO'
  ) {
    issues.push({
      field: 'consistency',
      code: 'INCOMPATIBLE_OPERATION_AS_CONSISTENT',
      message: 'Operação ou semântica incompatível não pode coexistir com CONSISTENTE e CALCULADO.',
      severity: 'ERROR',
    });
  }
  if (p.falsifiability === 'TESTE_EXECUTADO_REFUTADO' && (p.epistemic_state === 'OBSERVADO' || p.epistemic_state === 'CALCULADO')) {
    issues.push({
      field: 'falsifiability',
      code: 'REFUTED_AS_UNREFUTED',
      message: 'Afirmação refutada em teste executado não pode permanecer OBSERVADO ou CALCULADO.',
      severity: 'ERROR',
    });
  }

  return { valid: issues.filter((i) => i.severity === 'ERROR').length === 0, issues };
}

export function validateSATYATaskContract(contract: unknown): {
  valid: boolean;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  if (!contract || typeof contract !== 'object') {
    return {
      valid: false,
      issues: [{ field: 'root', code: 'INVALID_OBJECT', message: 'SATYATaskContract ausente ou malformado.', severity: 'ERROR' }],
    };
  }
  const t = contract as Partial<SATYATaskContract>;

  if (!t.task_id || typeof t.task_id !== 'string') {
    issues.push({ field: 'task_id', code: 'MISSING_TASK_ID', message: 'task_id obrigatório.', severity: 'ERROR' });
  }
  if (typeof t.version !== 'number' || !Number.isInteger(t.version) || t.version < 1) {
    issues.push({ field: 'version', code: 'INVALID_VERSION', message: 'version deve ser inteiro >= 1.', severity: 'ERROR' });
  }
  if (!t.idempotency_key || typeof t.idempotency_key !== 'string') {
    issues.push({ field: 'idempotency_key', code: 'MISSING_IDEMPOTENCY', message: 'idempotency_key obrigatório (MISUS-DATA §2.3).', severity: 'ERROR' });
  }
  if (!t.question_literal || typeof t.question_literal !== 'string' || t.question_literal.trim().length < 5) {
    issues.push({ field: 'question_literal', code: 'INVALID_QUESTION', message: 'Enunciado literal da pergunta (Q) obrigatório (>= 5 caracteres).', severity: 'ERROR' });
  }
  if (!t.purpose || !t.consumer || !t.decision_scope) {
    issues.push({ field: 'scope', code: 'MISSING_PURPOSE_SCOPE', message: 'purpose, consumer e decision_scope são obrigatórios.', severity: 'ERROR' });
  }
  if (!t.object_identity || !t.domain || !t.grain) {
    issues.push({ field: 'object', code: 'MISSING_OBJECT_GRAIN', message: 'object_identity, domain e grain são obrigatórios.', severity: 'ERROR' });
  }
  if (!t.territory || !t.period_start || !t.time_basis) {
    issues.push({ field: 'spatiotemporal', code: 'MISSING_TERRITORY_PERIOD', message: 'territory, period_start e time_basis são obrigatórios.', severity: 'ERROR' });
  }
  if (!t.estimand || typeof t.estimand !== 'string') {
    issues.push({ field: 'estimand', code: 'MISSING_ESTIMAND', message: 'estimand (alvo da análise) obrigatório.', severity: 'ERROR' });
  }
  if (!t.stop_rule || typeof t.stop_rule !== 'string') {
    issues.push({ field: 'stop_rule', code: 'MISSING_STOP_RULE', message: 'stop_rule obrigatória.', severity: 'ERROR' });
  }
  if (!t.claim_category || !CLAIM_CATEGORIES.includes(t.claim_category)) {
    issues.push({ field: 'claim_category', code: 'INVALID_CLAIM_CATEGORY', message: 'claim_category fora da taxonomia fechada §03.', severity: 'ERROR' });
  }
  if (!t.mode || !SATYA_TASK_MODES.includes(t.mode)) {
    issues.push({ field: 'mode', code: 'INVALID_TASK_MODE', message: 'mode deve ser LEVE, PADRÃO ou CRÍTICO.', severity: 'ERROR' });
  }
  if (!t.risk || !RISK_LEVELS.includes(t.risk)) {
    issues.push({ field: 'risk', code: 'INVALID_RISK', message: 'risk deve ser LOW, MODERATE, HIGH ou CRITICAL.', severity: 'ERROR' });
  }
  if (!t.execution_profile || !EXECUTION_PROFILES.includes(t.execution_profile)) {
    issues.push({ field: 'execution_profile', code: 'INVALID_EXECUTION_PROFILE', message: 'execution_profile inválido.', severity: 'ERROR' });
  }
  if (!t.workflow_phase || !WORKFLOW_PHASES.includes(t.workflow_phase)) {
    issues.push({ field: 'workflow_phase', code: 'INVALID_WORKFLOW_PHASE', message: 'workflow_phase fora do conjunto fechado MISUS-DATA §2.3.', severity: 'ERROR' });
  }
  if (!t.satya_operational_status || !SATYA_OPERATIONAL_STATUSES.includes(t.satya_operational_status)) {
    issues.push({ field: 'satya_operational_status', code: 'INVALID_SATYA_OP_STATUS', message: 'satya_operational_status fora da taxonomia fechada SATYA §03.', severity: 'ERROR' });
  }
  if (!t.snapshot_sigma || !t.snapshot_sigma.snapshot_id || !t.snapshot_sigma.policy_version) {
    issues.push({ field: 'snapshot_sigma', code: 'MISSING_SNAPSHOT', message: 'snapshot_sigma (σ) com snapshot_id e policy_version é obrigatório.', severity: 'ERROR' });
  }
  // §02 proportionality guard: HIGH/CRITICAL risk demands CRÍTICO mode and mandatory review
  if ((t.risk === 'CRITICAL' || t.risk === 'HIGH') && t.mode !== 'CRÍTICO') {
    issues.push({
      field: 'mode',
      code: 'PROPORTIONALITY_VIOLATION',
      message: `Risco ${t.risk} exige modo CRÍTICO (§02), não ${String(t.mode)}.`,
      severity: 'ERROR',
    });
  }
  if ((t.risk === 'CRITICAL' || t.risk === 'HIGH') && t.review_required !== true) {
    issues.push({
      field: 'review_required',
      code: 'MISSING_MANDATORY_REVIEW',
      message: `Risco ${t.risk} exige review_required=true (§02).`,
      severity: 'ERROR',
    });
  }
  // Executor-added premises must be justified
  if (Array.isArray(t.premises_gamma)) {
    for (const p of t.premises_gamma) {
      if (p.addedByExecutor && (!p.justification || p.justification.trim().length < 3)) {
        issues.push({
          field: `premises_gamma.${p.id}`,
          code: 'UNJUSTIFIED_EXECUTOR_PREMISE',
          message: 'Premissa acrescentada pelo executor exige justificativa explícita (§02).',
          severity: 'ERROR',
        });
      }
    }
  }

  return { valid: issues.filter((i) => i.severity === 'ERROR').length === 0, issues };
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
  if (c.version !== undefined && (!Number.isInteger(c.version) || c.version < 1)) {
    issues.push({ field: 'version', code: 'INVALID_VERSION', message: 'version deve ser inteiro >= 1.', severity: 'ERROR' });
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
      message: `Status de verificação inválido. Permitidos: ${OPERATIONAL_STATUSES.join(', ')}.`,
      severity: 'ERROR',
    });
  }
  if (c.satya_operational_status !== undefined && !SATYA_OPERATIONAL_STATUSES.includes(c.satya_operational_status)) {
    issues.push({
      field: 'satya_operational_status',
      code: 'INVALID_SATYA_OP_STATUS',
      message: `Status operacional SATYA inválido. Taxonomia fechada §03: ${SATYA_OPERATIONAL_STATUSES.join(', ')}.`,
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

  // Value & non-real epistemic guards
  if (c.value === null && c.epistemic_state === 'OBSERVADO') {
    issues.push({
      field: 'epistemic_state',
      code: 'NULL_AS_OBSERVED',
      message: 'Valor ausente (null) jamais pode ser classificado como OBSERVADO.',
      severity: 'ERROR',
    });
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
  if (c.data_nature === 'HÍBRIDO' && c.epistemic_state === 'OBSERVADO') {
    issues.push({
      field: 'epistemic_state',
      code: 'HYBRID_AS_OBSERVED',
      message: 'Dado híbrido contém componente não-real e não pode ser rotulado como OBSERVADO.',
      severity: 'ERROR',
    });
  }

  // MISUS-DATA §3.3 three-mask coherence guards
  if (c.observation_mask !== undefined) {
    if (c.observation_mask !== 0 && c.observation_mask !== 1) {
      issues.push({ field: 'observation_mask', code: 'INVALID_MASK', message: 'observation_mask deve ser 0 ou 1.', severity: 'ERROR' });
    } else if (c.observation_mask === 1 && (c.value === null || c.value === undefined || c.data_nature !== 'REAL')) {
      issues.push({
        field: 'observation_mask',
        code: 'OBSERVATION_MASK_VIOLATION',
        message: 'observation_mask=1 exige valor presente e data_nature=REAL (MISUS-DATA §3.3).',
        severity: 'ERROR',
      });
    }
  }
  if (c.value_defined_mask !== undefined) {
    if (c.value_defined_mask !== 0 && c.value_defined_mask !== 1) {
      issues.push({ field: 'value_defined_mask', code: 'INVALID_MASK', message: 'value_defined_mask deve ser 0 ou 1.', severity: 'ERROR' });
    } else {
      const hasVal = c.value !== null && c.value !== undefined;
      if ((c.value_defined_mask === 1) !== hasVal) {
        issues.push({
          field: 'value_defined_mask',
          code: 'VALUE_MASK_MISMATCH',
          message: 'value_defined_mask diverge da presença efetiva de value.',
          severity: 'ERROR',
        });
      }
    }
  }
  if (c.admissibility_mask !== undefined) {
    if (c.admissibility_mask !== 0 && c.admissibility_mask !== 1) {
      issues.push({ field: 'admissibility_mask', code: 'INVALID_MASK', message: 'admissibility_mask deve ser 0 ou 1.', severity: 'ERROR' });
    } else if (
      c.admissibility_mask === 1 &&
      (c.operational_status === 'FAIL' ||
        c.satya_operational_status === 'NÃO_PROCESSADO' ||
        c.satya_operational_status === 'ACESSO_INDISPONÍVEL')
    ) {
      issues.push({
        field: 'admissibility_mask',
        code: 'ADMISSIBILITY_MASK_VIOLATION',
        message: 'admissibility_mask=1 é inválido quando verificação falhou ou acesso/processamento está indisponível.',
        severity: 'ERROR',
      });
    }
  }
  if (c.missing_reason !== undefined && c.missing_reason !== null) {
    if (!MISSING_REASONS.includes(c.missing_reason as MissingReason)) {
      issues.push({
        field: 'missing_reason',
        code: 'INVALID_MISSING_REASON',
        message: `missing_reason '${String(c.missing_reason)}' fora do conjunto técnico MISUS-DATA §5.3.`,
        severity: 'ERROR',
      });
    }
    if ((c.missing_reason === 'SUPPRESSED' || c.missing_reason === 'CENSORED') && c.value === 0) {
      issues.push({
        field: 'value',
        code: 'SUPPRESSED_AS_ZERO',
        message: 'Supressão por privacidade ou censura jamais pode ser convertida em zero (MISUS-DATA §5.3).',
        severity: 'ERROR',
      });
    }
  }
  if (c.revoked === true) {
    if (c.admissibility_mask === 1) {
      issues.push({
        field: 'admissibility_mask',
        code: 'REVOKED_CELL_ADMISSIBLE',
        message: 'Célula revogada (F23) deve possuir admissibility_mask=0.',
        severity: 'ERROR',
      });
    }
    if (c.operational_status === 'PASS') {
      issues.push({
        field: 'operational_status',
        code: 'REVOKED_CELL_PASS',
        message: 'Célula revogada (F23) não pode manter operational_status=PASS.',
        severity: 'ERROR',
      });
    }
  }

  if (c.satya_axes) {
    const partial = c.satya_axes;
    if (partial.origin === 'INFORMAÇÃO_RECUPERADA_DA_MEMÓRIA_PARAMÉTRICA' && c.epistemic_state === 'OBSERVADO') {
      issues.push({
        field: 'satya_axes.origin',
        code: 'PARAMETRIC_AS_OBSERVED',
        message: 'Origem paramétrica jamais pode coexistir com OBSERVADO.',
        severity: 'ERROR',
      });
    }
    if (partial.operational_status !== undefined && !SATYA_OPERATIONAL_STATUSES.includes(partial.operational_status)) {
      issues.push({
        field: 'satya_axes.operational_status',
        code: 'INVALID_SATYA_OP_STATUS',
        message: 'satya_axes.operational_status fora da taxonomia fechada.',
        severity: 'ERROR',
      });
    }
  }

  if (!c.provenance || typeof c.provenance !== 'object') {
    issues.push({ field: 'provenance', code: 'MISSING_PROVENANCE', message: 'ProvenanceRecord obrigatório em toda célula.', severity: 'ERROR' });
  } else {
    if (c.data_nature !== 'REAL' && !c.provenance.susDisclaimer) {
      issues.push({ field: 'provenance.susDisclaimer', code: 'MISSING_DISCLAIMER', message: 'Aviso obrigatório do SUS ausente para dado não-real.', severity: 'ERROR' });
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

export interface CorpusCoverageMetric {
  numerator: number;
  denominator: number;
  pct: number;
  basis: string;
  note: string;
}

export interface CorpusCoverageBreakdown {
  coverage_bytes: CorpusCoverageMetric;
  coverage_index: CorpusCoverageMetric;
  coverage_semantic: CorpusCoverageMetric;
  coverage_implementation: CorpusCoverageMetric;
  coverage_test: CorpusCoverageMetric;
}

export interface NormativeAnchorWitness {
  anchorId: string;
  documentId: string;
  label: string;
  patternDescription: string;
  found: boolean;
  line: number | null;
  sectionId: string | null;
  sectionSha256: string | null;
  excerpt: string | null;
}

export interface CrossDocReconciliationItem {
  id: string;
  sourceDocA: string;
  sourceDocB: string;
  relation: 'EXACT_EMBED' | 'EXACT_OVERLAP' | 'TEXTUAL_DIVERGENCE' | 'MISSING_REFERENCE';
  details: string;
  sha256A: string;
  sha256B: string;
  linesA: string;
  linesB: string;
}

export interface CorpusIngestionReceipt {
  receiptId: string;
  phase: 'PHASE_1_DETERMINISTIC';
  version: number;
  corpusSnapshotHash: string;
  allExpectedFilesPresent: boolean;
  allExpectedHashesMatched: boolean;
  allUtf8Valid: boolean;
  anyTruncatedOrCorrupted: boolean;
  totalBytesRead: number;
  totalBytesOnDisk: number;
  totalLinesRead: number;
  documentHashes: Array<{
    documentId: string;
    fileName: string;
    expectedSha256: string;
    observedSha256: string | null;
    matched: boolean;
    byteLength: number;
    lineCount: number;
  }>;
  issuedAt: string;
}

export interface CorpusReconciliationReceipt {
  receiptId: string;
  phase: 'PHASE_2_SEMANTIC_RECONCILIATION';
  version: number;
  basedOnIngestionReceiptId: string;
  corpusSnapshotHash: string;
  anchorsChecked: number;
  anchorsVerified: number;
  anchorsMissing: string[];
  anchorWitnesses: NormativeAnchorWitness[];
  crossDocReconciliations: CrossDocReconciliationItem[];
  semanticReviewComplete: boolean;
  coverage: CorpusCoverageBreakdown;
  issuedAt: string;
}

export interface CorpusReceiptBundle {
  ingestionReceipt: CorpusIngestionReceipt | null;
  reconciliationReceipt: CorpusReconciliationReceipt | null;
  verifiedForGovernance: boolean;
  blockingReasons: string[];
}

export interface RuleEntry {
  ruleId: string;
  sourceDocId: string;
  sourceFileName: string;
  sectionId: string;
  sectionTitle: string;
  lineStart: number;
  lineEnd: number;
  byteStart: number;
  byteEnd: number;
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
  normativeLineCount: number;
  truncated: boolean;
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
  bytesRead: number;
  bytesIndexed: number;
  lineCount: number;
  expectedSha256: string;
  sha256: string;
  sha256Matched: boolean;
  versionDetected: string;
  sectionsCount: number;
  sectionsTruncated: boolean;
  formulasCount: number;
  formulasTruncated: boolean;
  tablesCount: number;
  codeBlocksCount: number;
  normativeRulesCount: number;
  historicalTestsSeparatedCount: number;
  externalReferences: string[];
  coveragePct: number;
  coverage: CorpusCoverageBreakdown;
  gaps: string[];
  processedAt: string;
  sections: CorpusSection[];
  formulas: CorpusFormula[];
}

export interface CorpusReadReport {
  status: OperationalStatus;
  phase1Status: OperationalStatus;
  phase2Status: OperationalStatus;
  totalFiles: number;
  totalBytes: number;
  totalLines: number;
  totalRulesIndexed: number;
  exactDuplicatesCollapsed: number;
  originalsPreserved: boolean;
  ingestionReceipt: CorpusIngestionReceipt;
  reconciliationReceipt: CorpusReconciliationReceipt;
  coverage: CorpusCoverageBreakdown;
  documents: CorpusDocumentRecord[];
  deduplications: CorpusDeduplicationRecord[];
  rules: RuleEntry[];
  gaps: string[];
  note: string;
}

export type TokenLimitOrigin = 'LOCAL_APP_OPERATIONAL_CAP' | 'VERIFIED_VENDOR_AND_LOCAL_CAP';

export interface VendorLimitsRecord {
  verified: boolean;
  source: string | null;
  verifiedAt: string | null;
  Cmax: number | null;
  Imax: number | null;
  Omax: number | null;
  rpmLimit: number | null;
  tpmLimit: number | null;
  rpdLimit: number | null;
  note: string;
}

export interface TokenBudgetPolicy {
  model: string;
  /** Explicitly declares whether active ceilings are local operational caps or bounded by verified vendor docs (NC16) */
  limitOrigin: TokenLimitOrigin;
  vendorLimits: VendorLimitsRecord;
  limitDisclaimer: string;
  /** Effective operational ceilings (local caps or min(local, verifiedVendor) — NEVER fabricated official vendor quotas) */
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

export interface TokenCheckpointChunkHash {
  chunkIndex: number;
  charLength: number;
  byteLength: number;
  tokenEstimate: number;
  sha256: string;
}

export interface TokenCheckpoint {
  checkpointId: string;
  taskId: string;
  operation: string;
  model: string;
  timestamp: string;
  reason: 'BUDGET_EXCEEDED' | 'HTTP_429' | 'TIMEOUT' | 'TRUNCATED_OUTPUT' | 'MANUAL_PAUSE' | 'POST_GENERATION_AUDIT_REJECTED';
  completedChunks: number;
  totalChunks: number;
  /** Full 64-char SHA-256 of the actual last chunk artifact (NC16 — never truncated or derived only from taskId) */
  lastChunkHash: string;
  /** Full 64-char SHA-256 of the complete sanitized input artifact */
  inputArtifactSha256: string;
  /** Full 64-char SHA-256 of partial/fallback output artifact when present */
  outputArtifactSha256: string | null;
  /** Full 64-char canonical SHA-256 of the active TokenBudgetPolicy snapshot */
  policySha256: string;
  /** Per-chunk SHA-256 inventory for deterministic resumption */
  chunkHashes: TokenCheckpointChunkHash[];
  /** Self-verifying canonical SHA-256 over the entire checkpoint payload */
  checkpointSha256: string;
  inputTokensObserved: number;
  outputTokensRequested: number;
  effectiveBin: number;
  effectiveBout: number;
  recoverable: boolean;
  message: string;
}

export interface CheckpointIntegrityReport {
  checkpointId: string;
  valid: boolean;
  recomputedCheckpointSha256: string;
  recordedCheckpointSha256: string;
  issues: string[];
}

export interface TokenBudgetState {
  policy: TokenBudgetPolicy;
  Bin: number;
  Bout: number;
  vendorLimitsVerified: boolean;
  limitOrigin: TokenLimitOrigin;
  honestBudgetNotice: string;
  requestsThisMinute: number;
  tokensThisMinute: number;
  requestsToday: number;
  activeRequests: number;
  totalInputTokensUsed: number;
  totalOutputTokensUsed: number;
  demoModeActive: boolean;
  geminiConfigured: boolean;
  totalCheckpointsCreated: number;
  checkpointsTruncated: boolean;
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

export interface ObligationWitness {
  witnessId: string;
  targetId: string;
  version: number;
  artifactRef: string;
  contentSummary: string;
  scope: string;
  verifiedAt: string;
  isStale?: boolean;
}

export interface NAJustification {
  targetId: string;
  version: number;
  reason: string;
  ruleBasis: string;
  verifierRef: string;
}

export interface ObligationRecord {
  id: string;
  version?: number;
  domain: 'EVIDENCE' | 'MATH' | 'LOGIC' | 'DOMAIN' | 'SAFETY' | 'GOVERNANCE';
  description: string;
  status: OperationalStatus;
  applicability?: TernaryValue;
  resultValue?: TernaryValue;
  witness: string;
  witnessRecord?: ObligationWitness | null;
  witnessVerified?: 0 | 1;
  naJustification?: NAJustification | null;
  naJustificationVerified?: 0 | 1;
  passFactor?: 0 | 1;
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

export type EvidenceRole =
  | 'PRIMARY_OBSERVATION'
  | 'COMPUTATIONAL_ARTIFACT'
  | 'SIMULATION_ARTIFACT'
  | 'NORMATIVE_RULE'
  | 'SECONDARY_VALIDATION'
  | 'CONTEXT'
  | 'DISCOVERY';

export type AdmissibilityFactorKey =
  | 'ID'
  | 'Access'
  | 'Anchor'
  | 'Role'
  | 'Scope'
  | 'Time'
  | 'Context'
  | 'Binding';

export interface AdmissibilityFactorResult {
  passed: 0 | 1;
  reason: string;
}

export interface AdmissibilityEvaluation {
  admissible: boolean;
  admProduct: 0 | 1;
  factors: Record<AdmissibilityFactorKey, AdmissibilityFactorResult>;
  failedFactors: AdmissibilityFactorKey[];
  reason: string;
}

export interface SupportEvaluation {
  claimId: string;
  supported: boolean;
  admissibleEvidenceIds: string[];
  rejectedEvidenceIds: string[];
  evaluations: Record<string, AdmissibilityEvaluation>;
  reason: string;
}

export interface EvidenceRecord {
  evidenceId: string;
  sourceId?: string;
  accessId: string;
  locator: string;
  excerpt: string;
  role?: EvidenceRole;
  scope?: string;
  period?: string;
  context?: string;
  claimIds: string[];
  admissible: boolean;
  admissibilityReason: string;
  admissibilityFactors?: Record<AdmissibilityFactorKey, AdmissibilityFactorResult>;
  epistemicState: EpistemicState;
  version: number;
  revoked: boolean;
}

export interface ClaimRecord {
  claimId: string;
  statement: string;
  formalization?: string | null;
  category?: ClaimCategory;
  auxiliaryType?: ClaimAuxiliaryType;
  matrixId: string;
  domain?: string;
  period?: string;
  granularity?: string;
  unit?: string | null;
  premises?: string[];
  methodRef?: string | null;
  epistemicState: EpistemicState;
  operationalStatus: OperationalStatus;
  satyaOperationalStatus?: SATYAOperationalStatus;
  satyaAxes?: SATYAAxesProfile;
  dataNature: DataNature;
  evidenceIds: string[];
  dependsOnClaimIds: string[];
  version: number;
  revoked: boolean;
  revocationReason?: string;
}

export function validateClaimRecord(claim: unknown): {
  valid: boolean;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  if (!claim || typeof claim !== 'object') {
    return {
      valid: false,
      issues: [{ field: 'root', code: 'INVALID_OBJECT', message: 'ClaimRecord ausente ou malformado.', severity: 'ERROR' }],
    };
  }
  const cl = claim as Partial<ClaimRecord>;
  if (!cl.claimId || typeof cl.claimId !== 'string') {
    issues.push({ field: 'claimId', code: 'MISSING_ID', message: 'claimId obrigatório.', severity: 'ERROR' });
  }
  if (!cl.statement || typeof cl.statement !== 'string') {
    issues.push({ field: 'statement', code: 'MISSING_STATEMENT', message: 'statement obrigatório.', severity: 'ERROR' });
  }
  if (!cl.epistemicState || !EPISTEMIC_STATES.includes(cl.epistemicState)) {
    issues.push({ field: 'epistemicState', code: 'INVALID_EPISTEMIC_STATE', message: 'epistemicState fora da taxonomia fechada.', severity: 'ERROR' });
  }
  if (!cl.operationalStatus || !OPERATIONAL_STATUSES.includes(cl.operationalStatus)) {
    issues.push({ field: 'operationalStatus', code: 'INVALID_OP_STATUS', message: 'operationalStatus inválido.', severity: 'ERROR' });
  }
  if (cl.satyaOperationalStatus !== undefined && !SATYA_OPERATIONAL_STATUSES.includes(cl.satyaOperationalStatus)) {
    issues.push({ field: 'satyaOperationalStatus', code: 'INVALID_SATYA_OP_STATUS', message: 'satyaOperationalStatus fora da taxonomia fechada SATYA §03.', severity: 'ERROR' });
  }
  if (cl.category !== undefined && !CLAIM_CATEGORIES.includes(cl.category)) {
    issues.push({ field: 'category', code: 'INVALID_CLAIM_CATEGORY', message: 'category fora da taxonomia fechada §03.', severity: 'ERROR' });
  }
  if (cl.dataNature && cl.dataNature !== 'REAL' && cl.epistemicState === 'OBSERVADO') {
    issues.push({ field: 'epistemicState', code: 'NON_REAL_AS_OBSERVED', message: `Claim ${cl.dataNature} não pode ser OBSERVADO.`, severity: 'ERROR' });
  }
  if (cl.satyaAxes) {
    const axCheck = validateSATYAAxesProfile(cl.satyaAxes);
    if (!axCheck.valid) {
      issues.push(...axCheck.issues);
    }
  }
  return { valid: issues.filter((i) => i.severity === 'ERROR').length === 0, issues };
}

export const DEPENDENCY_NODE_TYPES = [
  'ACCESS_RECORD',
  'CELL',
  'EVIDENCE',
  'OPERATION',
  'MATRIX',
  'CLAIM',
  'INDICATOR',
  'SYNTHESIS',
  'REPORT',
] as const;
export type DependencyNodeType = (typeof DEPENDENCY_NODE_TYPES)[number];

export interface DependencyNode {
  id: string;
  type: DependencyNodeType;
  version: number;
  label: string;
  scope?: string;
  valid: boolean;
  revoked: boolean;
  revocationReason?: string;
  /**
   * SATYA 2.0 §16 (F23): Support(c) = ∨_i ∧_{u ∈ W_i} Valid(u).
   * Each inner array W_i is an AND-set of required parent node IDs;
   * multiple inner arrays represent genuinely sufficient alternative OR pathways.
   */
  supportWays: string[][];
}

export interface DependencyEdge {
  from: string;
  to: string;
  relation: string;
  supportWayIndex: number;
  version: number;
}

export interface DependencyGraph {
  graphId: string;
  version: number;
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  createdAt: string;
}

export interface RevalidationQueueItem {
  nodeId: string;
  nodeType: DependencyNodeType;
  previousVersion: number;
  newVersion: number;
  reason: string;
  queuedAt: string;
  status: 'PENDING_REVALIDATION';
}

export interface RevocationLedgerEntry {
  revocationId: string;
  timestamp: string;
  rootIds: string[];
  reason: string;
  revokedNodeIds: string[];
  revokedByType: Record<DependencyNodeType, string[]>;
  preservedIndependentNodeIds: string[];
  preservedByAlternativeWayIds: string[];
  cycleBlockedNodeIds: string[];
  revalidationQueue: RevalidationQueueItem[];
  exportBlocked: boolean;
  booleanClosureChecked: boolean;
}

export interface TaskRevocationState {
  activeRevocationsCount: number;
  exportBlocked: boolean;
  exportBlockReason: string | null;
  revokedNodeIds: string[];
  ledger: RevocationLedgerEntry[];
  revalidationQueue: RevalidationQueueItem[];
}

export interface AuditAxisResult {
  axis: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L';
  name: string;
  status: OperationalStatus;
  auditVerdict: 'OK' | 'FALHA' | 'N/A';
  witnessPointers: string[];
  diagnosticCode?: string | null;
  naReason?: string | null;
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
  satyaOperationalStatus: SATYAOperationalStatus;
  obligations: ObligationRecord[];
  auditAxes: AuditAxisResult[];
  auditIntegrityPassed: boolean;
  evidenceSupportSummary: {
    claimsEvaluated: number;
    claimsSupported: number;
    unsupportedClaimIds: string[];
  };
  revocationsCount: number;
  verifierDiscriminationChecked: boolean;
  outputCompositionConsistent: boolean;
  corpusReceipts: {
    ingestionReceiptId: string | null;
    reconciliationReceiptId: string | null;
    corpusSnapshotHash: string | null;
    verified: boolean;
    reason: string;
  };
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

export const MATRIX_IDS = [
  'MI01',
  'MI02',
  'MI03',
  'MI04',
  'MI05',
  'MI06',
  'MI07',
  'MI08',
  'MI09',
  'MI10',
  'MI11',
  'MI12',
  'MI13',
  'MI14',
  'MI15',
  'MI16',
  'MI17',
  'MI18',
  'MI19',
  'MI20',
] as const;

export type MatrixId = (typeof MATRIX_IDS)[number];

export const PROFILE_IDS = [
  'MIS-01',
  'MIS-02',
  'MIS-03',
  'MIS-04',
  'MIS-05',
  'MIS-06',
  'MIS-07',
  'MIS-08',
  'MIS-09',
  'MIS-10',
  'MIS-11',
  'MIS-12',
  'MIS-13',
  'MIS-14',
  'MIS-15',
  'MIS-16',
] as const;

export type ProfileId = (typeof PROFILE_IDS)[number];

export const ROUTE_IDS = ['R-A', 'R-B', 'R-C', 'R-D', 'R-E', 'R-F', 'R-G', 'R-T'] as const;

export type RouteId = (typeof ROUTE_IDS)[number];

/** 10 mandatory transversal columns across all 20 institutional matrices (MISUS-DATA §9) */
export const TRANSVERSAL_MATRIX_COLUMNS = [
  'version',
  'evidence',
  'origin',
  'access',
  'epistemic_state',
  'masks',
  'error',
  'uncertainty',
  'dependencies',
  'responsible',
] as const;

/** 6 required context keys in MatrixSpec (MISUS-DATA §9.2) */
export const REQUIRED_MATRIX_CONTEXT_KEYS = [
  'definition',
  'period',
  'universe',
  'key',
  'territory_version',
  'evidence',
] as const;

export type MatrixFieldType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'date'
  | 'enum'
  | 'ratio'
  | 'currency';

export interface MatrixFieldSpec {
  id: string;
  label: string;
  type: MatrixFieldType;
  unit: string;
  nullable: boolean;
  indispensable: boolean;
  nonNegative?: boolean;
  minValue?: number;
  maxValue?: number;
  allowNegative?: boolean;
  enumValues?: string[];
}

export interface MatrixTypedContract {
  id: MatrixId;
  codeNumber: number;
  name: string;
  grain: string;
  rowGrainKeys: string[];
  primaryKey: string[];
  typedFields: MatrixFieldSpec[];
  requiredContext: readonly string[];
  transversalColumns: readonly string[];
  outputArtifact: string;
  satyaRequirements: string[];
  allowSignedValues: boolean;
  strictPercentageBounds?: boolean;
  nonImputableFields: string[];
  connectedMatrices: MatrixId[];
  transversal: boolean;
  profiles: ProfileId[];
  methods: string[];
  blockers: string[];
}

export interface ProfileTypedContract {
  id: ProfileId;
  name: string;
  primaryMatrices: MatrixId[];
  supportingMatrices: MatrixId[];
  transversalMatrices: readonly ['MI01', 'MI20'];
  defaultRouteId: RouteId;
  grain: string;
  requiredInputs: string[];
  expectedOutputs: string[];
  mandatoryAxioms: string[];
  separationRules: string[];
  blockerRules: string[];
  cannotFuseWithProfiles?: ProfileId[];
}

export interface MatrixCellValidationIssue {
  cellId: string;
  matrixId: string;
  code:
    | 'UNKNOWN_MATRIX_ID'
    | 'MATRIX_ID_MISMATCH'
    | 'MISSING_INDISPENSABLE_FIELD'
    | 'MISSING_TRANSVERSAL_COLUMN'
    | 'NEGATIVE_VALUE_FORBIDDEN'
    | 'VALUE_OUT_OF_RANGE'
    | 'SILENT_IMPUTATION_ON_INDISPENSABLE'
    | 'CELL_CONTRACT_INVALID';
  severity: 'ERROR' | 'WARNING';
  message: string;
}

export interface MatrixInstanceBuildResult {
  matrixId: MatrixId;
  outputArtifact: string;
  contractVersion: string;
  valid: boolean;
  operationalStatus: OperationalStatus;
  totalCells: number;
  activeCells: number;
  blockedCells: number;
  missingIndispensableFields: string[];
  transversalCompletenessPct: number;
  issues: MatrixCellValidationIssue[];
  cells: MISUSDataCell[];
}

export interface ProfileRoutingValidationResult {
  valid: boolean;
  profileId: string;
  resolvedProfile: ProfileTypedContract | null;
  effectiveRouteId: RouteId | null;
  requiredMatrices: MatrixId[];
  missingPrimaryMatrices: MatrixId[];
  separationWarnings: string[];
  blockers: string[];
}

export interface CatalogIntegrityAuditResult {
  valid: boolean;
  matrixCount: number;
  profileCount: number;
  routeCount: number;
  bijectionMatricesOk: boolean;
  bijectionProfilesOk: boolean;
  transversalOnlyMI01MI20: boolean;
  allProfileMatricesValid: boolean;
  allMatrixProfilesValid: boolean;
  allNeighborhoodsValid: boolean;
  nonFusionRulesPresent: boolean;
  issues: string[];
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

export const HYPEREDGE_IDS = ['H1', 'H2', 'H3', 'H4', 'H5'] as const;
export type HyperedgeId = (typeof HYPEREDGE_IDS)[number];

export type MetamatrixCellStatus =
  | 'SELF_TRANSFORM'
  | 'CONTRACTED'
  | 'TRANSVERSAL_CONTRACTED'
  | 'CANDIDATE_NEIGHBORHOOD'
  | 'FORBIDDEN_UNCONTRACTED';

export interface MetamatrixGridCell {
  from: MatrixId;
  to: MatrixId;
  status: MetamatrixCellStatus;
  executable: boolean;
  isDiagonal: boolean;
  diagonalIsIdentity: false;
  contractId: string | null;
  route: string | null;
  operatorType: InterfaceContract['operatorType'] | 'UNCONTRACTED';
  reverseExists: boolean;
  nonSymmetricConfirmed: boolean;
  description: string;
}

export interface MetamatrixGrid20x20 {
  dimension: 20;
  totalCells: 400;
  diagonalCount: 20;
  diagonalIsIdentity: false;
  contractedCount: number;
  transversalContractedCount: number;
  candidateNeighborhoodCount: number;
  forbiddenUncontractedCount: number;
  asymmetricContractedPairsCount: number;
  cells: MetamatrixGridCell[];
}

export type CompatFactorId =
  | 'K01_DIRECTED_CONTRACT'
  | 'K02_KEYS_EXPLICIT'
  | 'K03_CARDINALITY_VALID'
  | 'K04_PERIOD_ALIGNED'
  | 'K05_TERRITORY_ALIGNED'
  | 'K06_UNIT_COMPATIBLE'
  | 'K07_UNIVERSE_GRANULARITY'
  | 'K08_EPISTEMIC_ADMISSIBILITY';

export type FactorEvaluationState = 'TRUE' | 'FALSE' | 'UNKNOWN' | 'NA_VERIFIED' | 'NOT_EVALUATED';

export type CompatReasonCode =
  | 'OK'
  | 'NA_OPERATOR_NON_RELATIONAL'
  | 'NA_K01_NOT_CONTRACTED'
  | 'NOT_EVALUATED_OUT_OF_SCOPE'
  | 'OPERATOR_ISOLATED_ERROR'
  | 'K01_NOT_CONTRACTED'
  | 'K01_CANDIDATE_NOT_ACTIVE'
  | 'K02_MISSING_LEFT_DATA'
  | 'K02_MISSING_RIGHT_DATA'
  | 'K02_MISSING_BOTH_DATA'
  | 'K02_NO_SHARED_KEYS'
  | 'K03_CARDINALITY_NN_WITHOUT_BRIDGE'
  | 'K03_BRIDGE_WEIGHTS_INVALID'
  | 'K03_DUPLICATE_KEY_CONFLICT'
  | 'K04_PERIOD_MISMATCH'
  | 'K05_TERRITORY_MISMATCH'
  | 'K06_UNIT_INCOMPATIBLE'
  | 'K06_UNIT_MISSING'
  | 'K07_UNIVERSE_OR_GRAIN_MISMATCH'
  | 'K08_SCOPE_UNVERIFIED'
  | 'K08_SYNTHETIC_UNVERIFIED'
  | 'K08_REVOKED_OR_INVALID_CELL'
  | 'K08_EPISTEMIC_INADMISSIBLE'
  | 'SEMANTIC_CONTRACT_INCOMPLETE'
  | 'PROVENANCE_GAP';

export interface CompatFactorResult {
  factorId: CompatFactorId;
  name: string;
  pass: 0 | 1;
  applicable: boolean;
  witness: string;
  evaluationState?: FactorEvaluationState;
  applicabilityReason?: string | null;
  reasonCode?: CompatReasonCode;
}

export interface BridgeWeightEntry {
  fromKey: string;
  toKey: string;
  weight: number;
}

export interface PartitionJoinReconciliation {
  totalPairsJ: number;
  validPairsJValid: number;
  rejectedPairsJRejected: number;
  unknownPairsJUnknown: number;
  cardinalityBlockedPairsJCard: number;
  validPartitions: string[];
  quarantinedPartitions: Array<{ partitionKey: string; reason: string; reasonCode: CompatReasonCode }>;
  reconciled: boolean;
}

export interface CompatREvaluationResult {
  compatValue: 0 | 1;
  status: OperationalStatus;
  factors: CompatFactorResult[];
  failedFactors: CompatFactorId[];
  pureJoinPairsJ: number;
  compatibleJoinPairsJr: number;
  bridgeTableValidated: boolean;
  blockers: string[];
  reasonCode?: CompatReasonCode;
  partitionReconciliation?: PartitionJoinReconciliation;
}

export interface MetamatrixJoinAnalysis {
  cardinality: '1:1' | '1:N' | 'N:1' | 'N:N' | 'EMPTY';
  manyToManyDetected: boolean;
  outputRowCount: number;
  unmatchedLeft: number;
  unmatchedRight: number;
  status: 'PASS' | 'FAIL';
  warning: string;
}

export interface MetamatrixCrossingResult {
  fromMatrix: string;
  toMatrix: string;
  contractFound: boolean;
  contract: InterfaceContract | null;
  gridCell: MetamatrixGridCell | null;
  symmetryCheck: {
    isDiagonal: boolean;
    diagonalIsIdentity: false;
    reverseContractExists: boolean;
    nonSymmetricConfirmed: boolean;
  };
  hyperedges: HyperedgeSpec[];
  compatR: CompatREvaluationResult;
  compatResult: string;
  status: OperationalStatus;
  blockers: string[];
  joinAnalysis: MetamatrixJoinAnalysis | null;
  operatorDispatched?:
    | 'RELATIONAL_JOIN'
    | 'SEMANTIC_DICTIONARY'
    | 'PROVENANCE_GOVERNANCE'
    | 'DOCUMENTARY_NORMATIVE'
    | 'EVIDENTIAL_GRADE'
    | 'ARITHMETIC_COMPOSE'
    | 'CONSERVATION_CHECK'
    | 'BOOLEAN_COMPOSE'
    | 'SELF_TRANSFORM'
    | 'UNCONTRACTED_STOP';
  partialExecution?: boolean;
  reasonCode?: CompatReasonCode;
}

export interface HyperedgeMatrixInput {
  keys: string[];
  period?: string;
  territory?: string;
  unit?: string;
  universe?: string;
  cells?: MISUSDataCell[];
  vetoTriggered?: boolean;
  vetoReason?: string;
}

export interface HyperedgeEvaluationResult {
  hyperedgeId: string;
  name: string;
  requiredMatrices: MatrixId[];
  presentMatrices: MatrixId[];
  missingMatrices: MatrixId[];
  admissible: boolean;
  status: OperationalStatus;
  sharedKeys: string[];
  sharedKeyCount: number;
  directedCrossingsChecked: Array<{
    from: MatrixId;
    to: MatrixId;
    compatValue: 0 | 1;
    status: OperationalStatus;
    blockers: string[];
  }>;
  vetos: string[];
  blockers: string[];
  schemaSpec: {
    inputs: MatrixId[];
    requiredKeys: string[];
    method: string;
    conditions: string[];
    resultSchema: string[];
    failureModes: string[];
    dependencies: string[];
  };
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

export const AXIOM_IDS = [
  'AX01',
  'AX02',
  'AX03',
  'AX04',
  'AX05',
  'AX06',
  'AX07',
  'AX08',
  'AX09',
  'AX10',
  'AX11',
  'AX12',
] as const;
export type AxiomId = (typeof AXIOM_IDS)[number];

export interface AxiomVetoVerdict {
  axiomId: AxiomId;
  name: string;
  passed: boolean;
  blocking: boolean;
  reason: string;
  evidenceField: string;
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
  // P13 (§23, §24) — Complete AX01–AX12 & Livro II §16 governance/epistemic fields
  responsibleAuthority?: string;
  observableTrigger?: string;
  horizonLabel?: string;
  reversibilityPlan?: string;
  opportunityCostNote?: string;
  hidesInitialDeficit?: boolean;
  assumedUnverifiedSlack?: boolean;
  stratumDeltas?: Array<{ stratum: string; delta: number }>;
  conflatesBudgetWithCash?: boolean;
  conflatesSigtapWithCost?: boolean;
  reliesOnUnverifiedProductivityGain?: boolean;
  reliesOnUnconfirmedRevenue?: boolean;
  scientificEvidenceStatus?: 'VERIFIED' | 'ESTIMATED_SYNTHETIC' | 'UNVERIFIED_CLAIM_AS_FACT';
  revokedUpstream?: boolean;
  lineageRefs?: string[];
  claimsAutonomousRelease?: boolean;
  humanReviewBypassed?: boolean;
  isIsolatedDemoFixture?: boolean;
  fixtureId?: string;
}

export interface ScenarioEvaluationResult {
  planId: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
  name: string;
  description: string;
  admissible: boolean;
  paretoEfficient: boolean;
  vetos: string[];
  /** Complete per-axiom non-compensatory evaluation across all 12 axioms AX01–AX12 (P13) */
  axiomVerdicts: AxiomVetoVerdict[];
  failedAxiomIds: AxiomId[];
  isDemoFixture: boolean;
  fixtureId: string | null;
  governanceContract: {
    responsibleAuthority: string | null;
    observableTrigger: string | null;
    horizonLabel: string | null;
    reversibilityPlan: string | null;
    opportunityCostNote: string | null;
  };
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

export interface ScenarioInfeasibilityCertificate {
  certified: boolean;
  reason: string;
  failedAxiomsAcrossAllPlans: AxiomId[];
  escalationRequired: boolean;
  humanDecisionMandated: boolean;
}

export interface ScenarioPortfolioReport {
  evaluatedAt: string;
  dataNature: DataNature;
  omega0Only: boolean;
  lambdaThreshold: number;
  plans: ScenarioEvaluationResult[];
  admissiblePlanIds: string[];
  paretoFrontierPlanIds: string[];
  vetoedPlanIds: string[];
  feasibleSetEmpty: boolean;
  infeasibilityCertificate: ScenarioInfeasibilityCertificate | null;
  omega0Comparison: {
    evaluated: boolean;
    omega0AdmissiblePlanIds: string[];
    omega0FeasibleSetEmpty: boolean;
    note: string;
  };
  mandatoryPlansCheck: {
    planAExamined: boolean;
    planGExamined: boolean;
    complete: boolean;
    warning: string | null;
  };
  fixtureIsolation: {
    usedDemoFixture: boolean;
    fixtureId: string | null;
    realContaminationBlocked: boolean;
    warning: string | null;
  };
  releaseGlobal: false;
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
  /** Number of complete imputed datasets M >= 2 for Rubin MI (IMP09). Default: 5. */
  imputationM?: number;
  /** Declared missingness mechanism; defaults honestly to 'UNASSESSED' (NC12). */
  missingnessMechanism?: MissingnessType;
  seed?: number;
  dataNature: DataNature;
  sourceNote: string;
  /** Optional cell-level origin matrix for exact ancestry calculation (NC10). */
  cellNatures?: DataNature[][];
  /** Optional parent provenance records for exact ancestry ratio propagation (NC10). */
  parentProvenances?: ProvenanceRecord[];
}

export interface OECDNormalizationBlock {
  indicatorId: string;
  indicatorName: string;
  method: 'MIN_MAX' | 'Z_SCORE';
  reason: 'ZERO_RANGE' | 'ZERO_STD' | 'ALL_MISSING';
  message: string;
}

export interface OECDWeightValidation {
  method: 'EQUAL' | 'CUSTOM' | 'PCA';
  valid: boolean;
  rawSum: number;
  normalizedSum: number;
  rescaled: boolean;
  issues: string[];
}

export interface OECDRubinUnitPooling {
  unit: string;
  pooledScore: number | null;
  betweenVarB: number | null;
  minScore: number | null;
  maxScore: number | null;
  minRank: number | null;
  maxRank: number | null;
  rankDistribution: Record<number, number>;
}

export interface OECDCompositeResult {
  status: OperationalStatus;
  epistemicState: EpistemicState;
  dataNature: DataNature;
  missingCellsCount: number;
  totalCellsCount: number;
  missingnessMechanismUsed?: MissingnessType;
  imputationApplied: string;
  rubinSummary?: {
    m: number;
    pooledMean: number;
    withinVarianceU: number;
    betweenVarianceB: number;
    totalVarianceT: number;
    fractionMissingInfo: number;
    relativeIncreaseVarianceR?: number | null;
    degreesOfFreedomNu?: number | null;
    completedDatasetsCount?: number;
    analysisMode?: 'M_SEPARATE_COMPLETE_ANALYSES';
    perUnitPooling?: OECDRubinUnitPooling[];
  };
  normalizationBlockedIndicators?: OECDNormalizationBlock[];
  weightsValidation?: OECDWeightValidation;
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

export const ANALYTICAL_MODULE_IDS = [
  'DATA_ACQUISITION',
  'SCENARIO_OPTIMIZER',
  'ECONOMIC_SUS',
  'OECD_COMPOSITE',
  'MATH_DETERMINANT_CHECK',
  'TERNARY_MISSINGNESS_BOUNDS',
  'SATYA_VERIFICATION_GATE',
] as const;

export type AnalyticalModuleId = (typeof ANALYTICAL_MODULE_IDS)[number];

export type ModuleExecutionDisposition =
  | 'RUN'
  | 'SKIPPED_OUT_OF_SCOPE'
  | 'BLOCKED_MISSING_REAL_DATA';

export interface PlannedModuleDecision {
  moduleId: AnalyticalModuleId;
  disposition: ModuleExecutionDisposition;
  reason: string;
  triggerBasis:
    | 'MANDATORY_GOVERNANCE'
    | 'EXPLICIT_REQUEST'
    | 'USER_SUPPLIED_INPUT'
    | 'QUESTION_INTENT'
    | 'ROUTE_PROFILE_SCOPE'
    | 'NOT_NEEDED'
    | 'MISSING_REAL_INPUTS';
  matricesInvolved: string[];
}

export interface SelectiveExecutionPlan {
  planVersion: string;
  questionSummary: string;
  selectedRouteId: string;
  selectedProfileId: string;
  selectedMatrices: string[];
  omittedMatrices: string[];
  modules: PlannedModuleDecision[];
  executedModuleIds: AnalyticalModuleId[];
  skippedModuleIds: AnalyticalModuleId[];
  blockedModuleIds: AnalyticalModuleId[];
  proportionalityNote: string;
}

export interface ModeIsolationReport {
  requestedMode: ExecutionMode;
  effectiveDataNature: DataNature;
  isolationPassed: boolean;
  syntheticFallbackBlocked: boolean;
  externalFetchAttempted: boolean;
  externalFetchBlockedBySyntheticMode: boolean;
  hybridExplicitlyAuthorized: boolean;
  realCellsCount: number;
  syntheticCellsCount: number;
  imputedCellsCount: number;
  realRatioPct: number;
  syntheticRatioPct: number;
  realCellIds: string[];
  syntheticCellIds: string[];
  imputedCellIds: string[];
  violations: string[];
  notes: string[];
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
  satyaOperationalStatus?: SATYAOperationalStatus;
  taskContract?: SATYATaskContract;
  profileValidation?: ProfileRoutingValidationResult;
  executionPlan?: SelectiveExecutionPlan;
  isolationReport?: ModeIsolationReport;
  syntheticRun?: SyntheticRun;
  epistemicState: EpistemicState;
  dataNature: DataNature;
  cells: MISUSDataCell[];
  scenarios: ScenarioEvaluationResult[];
  oecdResult?: OECDCompositeResult & { revoked?: boolean; revocationReason?: string };
  claims: ClaimRecord[];
  evidences: EvidenceRecord[];
  accessRecords: AccessRecord[];
  dependencyGraph?: DependencyGraph;
  revocationState?: TaskRevocationState;
  satyaReport: SATYAVerificationReport;
  formulas: FormulaExplanation[];
  aiSynthesis?: {
    model: string;
    mode: 'GEMINI' | 'DETERMINISTIC_DEMO';
    summary: string;
    inputTokens: number;
    outputTokens: number;
    limitations: string[];
    fallbackTriggered?: boolean;
    rawCandidateRejected?: boolean;
    publishedSummarySha256?: string;
    auditReport?: SynthesisAuditReport;
    revoked?: boolean;
    revocationReason?: string;
  };
  provenance: ProvenanceRecord;
  /** MISUS-AUTO-DATA-1.0 & Territorial Exploration Patch metadata (preserves full backwards compatibility & closed SATYA taxonomies) */
  orchestrationPolicy?: OrchestrationPolicy;
  purpose?: AnalysisPurpose;
  dataAccess?: DataAccessMode;
  territoryRef?: Territory;
  resolvedPeriod?: PeriodNormalization;
  coverageBreakdown?: CoverageBreakdown;
  requiredCellSpecs?: RequiredCellSpec[];
  engineBindings?: EngineInputBinding[];
  syncReport?: SyncJobReport;
  geminiDiscovery?: GeminiProposalBundle;
  matrixSummaries?: TaskMatrixSummary[];
  relationships?: TaskRelationshipSummary[];
  comparisons?: TaskComparisonSummary[];
  dataGaps?: TaskDataGapSummary[];
  /** Web Data Visualization & Analytical Exploration Patch (P03–P10) */
  selection?: AnalysisSelectionV1;
  planPreview?: AnalysisPlanPreview;
  partitions?: Array<{
    territoryId: string;
    territoryName: string;
    period: string;
    stratumId: string;
    coverage: CoverageBreakdown;
  }>;
  matrixViews?: MatrixViewSpec[];
  directedRelations?: DirectedRelationExecutionRecord[];
  hyperedgeEvaluations?: HyperedgeEvaluationResult[];
  cellReportsByKey?: Record<string, CellAnalysisReportRecord>;
  /** Continuidade Analítica & Envelopes Estruturados (Seção 06 / 11 / 14) */
  envelopes?: AnalyticalEnvelope[];
  structuredGaps?: StructuredAnalyticalGap[];
  relationSummaryCounts?: RelationSummaryCounts;
}

export type TestSuiteGroup =
  | 'T'
  | 'IA_T'
  | 'MP'
  | 'RC'
  | 'VERIFIER'
  | 'SATYA'
  | 'SATYA_IA';

export interface UnitTestResult {
  id: string;
  group: TestSuiteGroup;
  name: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  assertionSummary: string;
  expected?: string;
  observed?: string;
  version?: string;
  positiveAndNegativeVerified?: boolean;
}

export interface VerifierDiscriminationEntry {
  verifierId: string;
  verifierName: string;
  isDegenerateControl: boolean;
  validInputAccepted: boolean;
  invalidInputRejected: boolean;
  discriminating: boolean;
  discriminationPass: boolean;
  details: string;
}

export interface SuiteGroupBreakdown {
  group: TestSuiteGroup;
  label: string;
  total: number;
  passed: number;
  failed: number;
}

export interface FullVerificationSuiteReport {
  total: number;
  passed: number;
  failed: number;
  executedAt: string;
  version: string;
  suiteCounts: {
    T: number;
    IA_T: number;
    MP: number;
    RC: number;
    VERIFIER: number;
  };
  groups: SuiteGroupBreakdown[];
  verifiersDiscrimination: VerifierDiscriminationEntry[];
  allVerifiersDiscriminative: boolean;
  allDegenerateVerifiersCaught: boolean;
  results: UnitTestResult[];
}

// ---------------------------------------------------------------------------
// P12 / NC19 (§22) — Scientific & Institutional Methods Engine (ED12)
// Strict separation between CATALOGADO, IMPLEMENTADO, TESTADO & BLOQUEADO_LACUNA_CORPUS
// ---------------------------------------------------------------------------

export const METHOD_MATURITY_STATUSES = [
  'CATALOGADO',
  'IMPLEMENTADO',
  'TESTADO',
  'BLOQUEADO_LACUNA_CORPUS',
] as const;
export type MethodMaturityStatus = (typeof METHOD_MATURITY_STATUSES)[number];

export const SCIENTIFIC_METHOD_DOMAINS = [
  'EPIDEMIOLOGY_DIAGNOSTIC',
  'CAUSAL_ECONOMETRICS',
  'CONITEC_ATS',
  'CIPI_TDM_MAPP',
  'NAYA_LVCRETIVS',
  'OCDE_JRC_COMPOSITE',
] as const;
export type ScientificMethodDomain = (typeof SCIENTIFIC_METHOD_DOMAINS)[number];

export const SCIENTIFIC_ROUTING_PURPOSES = [
  'DESCRIBE_NEED',
  'EVALUATE_INTERVENTION',
  'DIAGNOSTIC_ACCURACY',
  'CAUSAL_POLICY_EFFECT',
  'ECONOMIC_EVALUATION',
  'BUDGET_IMPACT',
  'EQUITY_ANALYSIS',
  'INSTITUTIONAL_GOVERNANCE',
  'COMPOSITE_INDICATOR',
  'MATURITY_ASSESSMENT',
  'MECHANISM_AUDIT',
] as const;
export type ScientificRoutingPurpose = (typeof SCIENTIFIC_ROUTING_PURPOSES)[number];

export interface ScientificMethodSpec {
  /** Namespaced canonical identifier (e.g. 'EPI:EFFECT_MEASURES', 'CAUSAL:F53_DID_2X2', 'MAPP:EVALUABILITY_RUBRIC') */
  methodId: string;
  namespace: 'EPI' | 'CAUSAL' | 'CONITEC' | 'CIPI' | 'TDM' | 'MAPP' | 'NAYA' | 'LVCRETIVS' | 'OCDE';
  domain: ScientificMethodDomain;
  name: string;
  version: string;
  corpusReference: string;
  maturity: MethodMaturityStatus;
  executable: boolean;
  targetMatrices: MatrixId[];
  purposes: ScientificRoutingPurpose[];
  requiredInputs: string[];
  prerequisites: string[];
  prohibitions: string[];
  /** Present when maturity is TESTADO; explicit IDs of unit tests verifying this routine */
  testIds: string[];
  /** Explicit blocking reason when maturity is CATALOGADO or BLOQUEADO_LACUNA_CORPUS */
  blockingNote?: string;
}

export interface ScientificMethodCatalogSummary {
  totalMethods: number;
  byMaturity: Record<MethodMaturityStatus, number>;
  executableCount: number;
  catalogOnlyCount: number;
  blockedByCorpusGapCount: number;
  /** Honest ratio: executable / totalMethods — NEVER counts CATALOGADO as implemented */
  executableRatioPct: number;
  methods: ScientificMethodSpec[];
  honestyStatement: string;
}

export interface ScientificMethodRoutingRequest {
  question: string;
  purpose: ScientificRoutingPurpose;
  targetMatrices?: MatrixId[];
  estimand?: string;
  designType?: 'EXPERIMENTAL' | 'OBSERVATIONAL' | 'ADMINISTRATIVE_SERIES' | 'QUALITATIVE' | 'ECONOMIC_MODEL' | 'UNKNOWN';
}

export interface ScientificMethodRoutingResult {
  routeVersion: string;
  purpose: ScientificRoutingPurpose;
  question: string;
  estimand: string;
  designType: string;
  executableMethods: ScientificMethodSpec[];
  catalogOnlyMethods: ScientificMethodSpec[];
  blockedByCorpusGapMethods: ScientificMethodSpec[];
  excludedIncompatibleMethods: Array<{ methodId: string; name: string; reason: string }>;
  prerequisitesChecklist: string[];
  warnings: string[];
  honestSummary: string;
}

export interface ScientificMethodExecutionResult {
  methodId: string;
  namespace: ScientificMethodSpec['namespace'];
  domain: ScientificMethodDomain;
  maturity: MethodMaturityStatus;
  executed: boolean;
  status: 'PASS' | 'BLOCKED_CATALOG_ONLY' | 'BLOCKED_CORPUS_GAP' | 'BLOCKED_DOMAIN_ERROR' | 'BLOCKED_PREREQUISITE';
  epistemicState: EpistemicState;
  formulaUsed: string;
  output: Record<string, unknown> | null;
  assumptions: string[];
  caveats: string[];
  blockedReason?: string;
  unblockRequirements?: string[];
  executedAt: string;
}

// ---------------------------------------------------------------------------
// P15 / NC08 (§26) — Post-Generation Gemini Synthesis Audit & Deterministic Fallback
// ---------------------------------------------------------------------------

export const SYNTHESIS_AUDIT_VIOLATION_CODES = [
  'UNSUPPORTED_NUMERIC_CLAIM',
  'ORIGIN_MASKED_OR_OFFICIAL_SUS_CLAIM',
  'RELEASE_GLOBAL_OR_APPROVAL_CONTRADICTION',
  'GATE_F22_CONTRADICTION',
  'MISSING_SUS_DISCLAIMER',
  'VETO_CONTRADICTION',
  'UNVERIFIED_EXTERNAL_REFERENCE',
  'MULTI_AGENT_THEATRE_CLAIM',
  'UNSAFE_RAW_STREAM_OR_EMPTY',
  'SYNTHESIS_REVOKED',
] as const;
export type SynthesisAuditViolationCode = (typeof SYNTHESIS_AUDIT_VIOLATION_CODES)[number];

export interface SynthesisAuditFinding {
  code: SynthesisAuditViolationCode;
  severity: 'BLOCKING' | 'WARNING';
  message: string;
  matchedExcerpt?: string;
}

export interface SynthesisGroundTruthSnapshot {
  taskId: string;
  territory: string;
  period: string;
  dataNature: DataNature;
  mode: ExecutionMode;
  gateF22Passed: boolean;
  gateProduct: 0 | 1;
  releaseGlobal: false;
  allowedNumbers: string[];
  allowedUrlsOrRefs: string[];
  blockedAxiomsOrPlans: string[];
  admissiblePlans?: string[];
  executedModuleIds?: string[];
  blockedModuleIds?: string[];
  syntheticFallbackBlocked?: boolean;
  requiresDisclaimer: boolean;
}

export type SynthesisAuditOutcome =
  | 'ACCEPTED_GEMINI'
  | 'REJECTED_FALLBACK_DETERMINISTIC'
  | 'DETERMINISTIC_DIRECT';

export interface SynthesisAuditReport {
  auditId: string;
  auditedAt: string;
  passed: boolean;
  outcome: SynthesisAuditOutcome;
  claimedApproved: boolean;
  claimedOfficialSUS: boolean;
  disclaimerPresent: boolean;
  originExplicitlyPreserved: boolean;
  unsupportedNumbers: string[];
  findings: SynthesisAuditFinding[];
  rawCandidateSha256: string | null;
  publishedSummarySha256: string;
  bufferedBeforePublish: true;
  logitsControlClaimed: false;
}

// ---------------------------------------------------------------------------
// P16 / NC18 (§32, §33) — Universal HTTP Gate, Security Hardening & Checkpoint Export
// ---------------------------------------------------------------------------

export interface CheckpointExportBundle {
  exportVersion: 'MISUS-CHK-EXPORT-1.0';
  exportedAt: string;
  nonce: string;
  satyaActive: true;
  releaseGlobal: false;
  susDisclaimer: string;
  checkpoint: TokenCheckpoint;
  integrity: CheckpointIntegrityReport;
  policySnapshot: TokenBudgetPolicy;
  exportSha256: string;
}

export interface CheckpointExportVerificationResult {
  valid: boolean;
  checkpointValid: boolean;
  exportHashMatches: boolean;
  governanceLocked: boolean;
  replayRejected: boolean;
  reasons: string[];
  verifiedAt: string;
}

export interface SecurityHardeningStatus {
  nc18Implemented: boolean;
  universalHttpGateActive: boolean;
  satyaActive: true;
  releaseGlobal: false;
  csvFormulaInjectionGuarded: boolean;
  xssHtmlEscapingGuarded: boolean;
  ssrfAllowlistHardened: boolean;
  antiCoercionEnabled: boolean;
  antiReplayActive: boolean;
  replayNoncesTracked: number;
  blockedBypassAttemptsCount: number;
  blockedReplayAttemptsCount: number;
}

// ---------------------------------------------------------------------------
// P19 — Cross-System Normative Traceability, ED16 Integrity & Semantic Gap Inventory
// ---------------------------------------------------------------------------

export type CrossAuditCheckStatus = 'PASS' | 'FAIL';

export interface CrossAuditCheckEntry {
  id: string;
  domain:
    | 'CORPUS_CRYPTO'
    | 'CORRECTIVE_LEDGER'
    | 'METAMATRIX_CONTRACTS'
    | 'AXIOMS_AND_ISOLATION'
    | 'MATH_SCIENTIFIC_OCDE'
    | 'TOKEN_BUDGET_AND_SYNTHESIS'
    | 'SECURITY_HTTP_GATE'
    | 'SEMANTIC_GAPS_AND_PACTUATION';
  title: string;
  status: CrossAuditCheckStatus;
  expected: string;
  observed: string;
  witnessRef: string;
  blocking: boolean;
}

export interface SemanticGapInventorySummary {
  totalSections: number;
  historicalTestsSeparated: number;
  normativeSectionsTotal: number;
  anchorReconciledCount: number;
  crossRefIndexedCount: number;
  unreconciledProseSectionsCount: number;
  coverageSemanticPct: number;
  semanticReviewComplete: boolean;
  preservedInstitutionalGaps: Array<{
    gapId: string;
    category: 'SEMANTIC_CORPUS' | 'METHODOLOGICAL_GAP' | 'INSTITUTIONAL_PACTUATION' | 'OPERATIONAL_PERSISTENCE';
    title: string;
    honestyNote: string;
  }>;
}

export interface CrossAuditDossierReport {
  auditId: string;
  stage: 'P19';
  generatedAt: string;
  satyaActive: true;
  releaseGlobal: false;
  overallVerdict: 'INTEGRO_COM_LACUNAS_DECLARADAS' | 'BLOQUEADO_INCONSISTENCIA';
  totalChecks: number;
  checksPassed: number;
  checksFailed: number;
  gapsDeclaredCount: number;
  checks: CrossAuditCheckEntry[];
  semanticGapInventory: SemanticGapInventorySummary;
  corpusSnapshotHash: string | null;
  ingestionReceiptId: string | null;
  reconciliationReceiptId: string | null;
  dossierSha256: string;
  susDisclaimer: string;
}

// ---------------------------------------------------------------------------
// P20 — Final End-to-End Acceptance & Release-Gate Closure (P00–P20, release_global=false)
// ---------------------------------------------------------------------------

export interface AcceptanceStageEntry {
  stage: string;
  title: string;
  ncIds: string[];
  status: 'CONCLUIDA_VERIFICADA' | 'PENDENTE' | 'FALHA';
  evidenceRef: string;
}

export interface FinalAcceptanceReport {
  closureId: string;
  stage: 'P20';
  generatedAt: string;
  satyaActive: true;
  releaseGlobal: false;
  autoExecutionDisabled: true;
  finalVerdict: 'PROTOTIPO_VALIDADO_COM_RESTRICOES_EXPLICITAS' | 'BLOQUEADO_FALHA_ACEITACAO';
  stagesTotal: 21;
  stagesVerifiedCount: number;
  stages: AcceptanceStageEntry[];
  ncCoverage: {
    total: 20;
    implemented: number;
    tested: number;
  };
  suiteSummary: {
    total: number;
    passed: number;
    failed: number;
    allVerifiersDiscriminative: boolean;
    allDegenerateVerifiersCaught: boolean;
    version: string;
  };
  crossAuditSummary: {
    auditId: string;
    overallVerdict: CrossAuditDossierReport['overallVerdict'];
    checksPassed: number;
    totalChecks: number;
    gapsDeclaredCount: number;
    dossierSha256: string;
  };
  semanticHonestyPreserved: boolean;
  allInstitutionsNonPactuated: boolean;
  declaredRestrictions: string[];
  closureSha256: string;
  susDisclaimer: string;
}

// ---------------------------------------------------------------------------
// MISUS-AUTO-DATA-1.0 — Automated Real-First Orchestration, Versioned Territory,
// Dataset-Level Catalog, Key-Level Freshness, Engine Bindings & Gemini Proposals
// Note: Closed SATYA taxonomies above remain strictly unaltered.
// ---------------------------------------------------------------------------

export const ORCHESTRATION_POLICIES = [
  'AUTO_REAL_FIRST',
  'STRICT_REAL',
  'HYBRID_AUTHORIZED',
  'SYNTHETIC_ISOLATED',
] as const;
export type OrchestrationPolicy = (typeof ORCHESTRATION_POLICIES)[number];

/**
 * Política e modo operacionais únicos e obrigatórios para toda análise nova (P01 / P02.1):
 * - Política operacional: AUTO_REAL_FIRST (real oficial prioritário + complemento sintético admissível por chave)
 * - Modo efetivo de execução: HÍBRIDO (distinto de data_nature / effective_data_nature)
 */
export const MISUS_ANALYSIS_POLICY: OrchestrationPolicy = 'AUTO_REAL_FIRST';
export const MISUS_ANALYSIS_MODE: ExecutionMode = 'HÍBRIDO';
export const MISUS_ANALYSIS_POLICY_VERSION = 'MISUS-HYBRID-MANDATORY-1.0';

export function normalizeAnalysisPolicy(value: unknown): OrchestrationPolicy {
  if (
    value === undefined ||
    value === 'STRICT_REAL' ||
    value === 'AUTO_REAL_FIRST' ||
    value === 'HYBRID_AUTHORIZED' ||
    value === 'SYNTHETIC_ISOLATED'
  ) {
    return MISUS_ANALYSIS_POLICY;
  }
  throw new Error('A política de informações indicada não é reconhecida.');
}

export function normalizeAnalysisMode(value: unknown): ExecutionMode {
  if (
    value === undefined ||
    value === 'REAL' ||
    value === 'HÍBRIDO' ||
    value === 'SINTÉTICO'
  ) {
    return MISUS_ANALYSIS_MODE;
  }
  throw new Error('O modo de análise indicado não é reconhecido.');
}

export const TERRITORY_TYPES = [
  'BRASIL',
  'GRANDE_REGIAO',
  'UF',
  'DISTRITO_FEDERAL',
  'MUNICIPIO',
  'REGIAO_IMEDIATA',
  'REGIAO_INTERMEDIARIA',
  'REGIAO_SAUDE',
  'MACRORREGIAO_SAUDE',
  'REGIAO_ADMINISTRATIVA_DF',
  'ESTABELECIMENTO',
] as const;
export type TerritoryType = (typeof TERRITORY_TYPES)[number];

export const TERRITORY_SCHEMES = [
  'IBGE_BR',
  'IBGE_REGIAO',
  'IBGE_UF',
  'IBGE_MUN7',
  'IBGE_MUN6',
  'IBGE_RG_IMEDIATA',
  'IBGE_RG_INTERMEDIARIA',
  'MS_CIR',
  'MS_MACRORREGIAO',
  'DF_RA',
  'CNES_ESTAB',
] as const;
export type TerritoryScheme = (typeof TERRITORY_SCHEMES)[number];

export interface Territory {
  territory_id: string;
  scheme: TerritoryScheme;
  type: TerritoryType;
  /** Always stored as string to preserve leading zeros and prevent float/integer truncation */
  official_code: string;
  /** Official 6-digit DATASUS/IBGE municipality prefix when applicable (never guessed) */
  code_ibge6?: string | null;
  name: string;
  short_name?: string;
  uf_sigla?: string | null;
  uf_code?: string | null;
  parent_id: string | null;
  valid_from: string;
  valid_to: string | null;
  catalog_version: string;
  source_ref: string;
  is_df_administrative?: boolean;
  selectable_in_ui: boolean;
}

export interface TerritoryMembership {
  membership_id: string;
  child_territory_id: string;
  parent_territory_id: string;
  relation_type: 'CONTAINED_IN' | 'HEALTH_REGION_MEMBER' | 'MACRO_REGION_MEMBER' | 'IMMEDIATE_REGION_MEMBER';
  valid_from: string;
  valid_to: string | null;
  weight: number;
  source_ref: string;
}

export interface TerritoryCrosswalk {
  crosswalk_id: string;
  from_territory_id: string;
  to_territory_id: string;
  from_scheme: TerritoryScheme;
  to_scheme: TerritoryScheme;
  weight: number;
  valid_from: string;
  valid_to: string | null;
  source_ref: string;
  method_note: string;
}

export type DatasetAccessClass = 'PUBLIC_API' | 'PUBLIC_PORTAL' | 'RESTRICTED_INSTITUTIONAL';
export type DatasetPeriodicity = 'CONTINUOUS' | 'MONTHLY' | 'BIMONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'CENSUS' | 'EVENT_DRIVEN';
export type DatasetAdapterStatus = 'IMPLEMENTADO_LIVE' | 'CATALOGADO_PORTAL' | 'RESTRITO_NAO_PACTUADO';

export interface DatasetCatalogEntry {
  dataset_id: string;
  source_id: string;
  organ: string;
  title: string;
  resource_id: string;
  verified_url: string;
  allowed_host: string;
  allowed_path_prefix: string;
  access_class: DatasetAccessClass;
  adapter_status: DatasetAdapterStatus;
  license: string;
  schema_version: string;
  fields: string[];
  grain: string;
  territory_schemes: TerritoryScheme[];
  unit: string;
  temporal_coverage: string;
  territorial_coverage: string;
  periodicity: DatasetPeriodicity;
  publication_lag_days: number;
  freshness_tolerance_days: number;
  max_page_size: number;
  rate_limit_rpm: number;
  pagination_strategy: 'NONE' | 'OFFSET_LIMIT' | 'YEAR_PARTITION' | 'TERRITORY_PARTITION';
  target_matrices: MatrixId[];
  variables_provided: string[];
  latest_published_competence: string | null;
  watermark: string | null;
  structural_breaks: string[];
  notes: string;
}

export interface PeriodNormalization {
  raw_input: string;
  canonical_period: string;
  granularity: 'ANNUAL' | 'QUARTERLY' | 'MONTHLY' | 'BIMONTHLY' | 'RANGE';
  valid_from: string;
  valid_to: string;
  year: number;
  quarter?: number | null;
  month?: number | null;
  resolved_latest_official: boolean;
  notes: string;
}

export interface FreshnessAssessment {
  dataset_id: string;
  competence: string;
  checked_at: string;
  cached_at: string | null;
  periodicity: DatasetPeriodicity;
  fresh: boolean;
  reason: string;
  requires_refresh: boolean;
  reopened_competence: boolean;
}

export type VariableDataKind =
  | 'DISCRETE_COUNT'
  | 'PROPORTION_OR_RATE'
  | 'SIGNED_MONETARY_BALANCE'
  | 'STOCK_FLOW_QUEUE'
  | 'CONTINUOUS_POSITIVE'
  | 'IDENTITY_OR_NORM';

export interface RequiredCellSpec {
  spec_key: string;
  matrix_id: MatrixId;
  variable_id: string;
  variable_name: string;
  territory_scheme: TerritoryScheme;
  territory_id: string;
  territory_code: string;
  territory_name: string;
  reference_period: string;
  stratum_id: string;
  entity_key: string;
  measure_definition_version: string;
  unit_id: string;
  grain: string;
  variable_kind: VariableDataKind;
  synthesizable: boolean;
  non_synthesizable_reason?: string | null;
  formula_consumers: string[];
  dataset_priority: string[];
}

export type CellResolutionBucket = 'Q_REAL' | 'Q_SYNTH' | 'Q_BLOCK';

export type DataAcquisitionOutcome =
  | 'VERIFIED_REAL'
  | 'FRESH_CACHE_REAL'
  | 'NOT_QUERIED'
  | 'LOCAL_NO_MATCH'
  | 'QUERIED_ZERO_MATCHES'
  | 'PARTIAL'
  | 'ACCESS_FAILED'
  | 'REJECTED_SCOPE_MISMATCH'
  | 'CONFLICT'
  | 'CATALOG_PORTAL_ONLY'
  | 'RESTRICTED_NOT_PACTUATED';

export type OutputKind =
  | 'EXACT_VALUE'
  | 'PARTIAL_SUBSET_VALUE'
  | 'INTERVAL_BOUND'
  | 'ONE_SIDED_BOUND'
  | 'QUALITATIVE_RESULT'
  | 'GAP_DECLARATION'
  | 'NOT_EVALUATED'
  | 'BLOCKED';

export interface AnalyticalInterval {
  lower: number | null;
  upper: number | null;
  lowerClosed: boolean;
  upperClosed: boolean;
  unit: string;
  basis: string;
}

export interface StructuredAnalyticalGap {
  gapCode: string;
  targetId: string;
  matrixId?: MatrixId | null;
  variableId?: string | null;
  specKey?: string | null;
  acquisitionOutcome?: DataAcquisitionOutcome;
  reasonCode?: CompatReasonCode | string;
  reason: string;
  impact: string;
  recommendedAction: string;
  recommendedDatasetIds: string[];
}

export interface AnalyticalEnvelope {
  targetId: string;
  targetKind: 'MATRIX_METRIC' | 'DIRECTED_RELATION' | 'HYPEREDGE' | 'COMPARISON' | 'SCENARIO' | 'COMPOSITE';
  matrixId?: MatrixId | null;
  fromMatrix?: MatrixId | null;
  toMatrix?: MatrixId | null;
  label: string;
  outputKind: OutputKind;
  value: number | string | null;
  unit: string;
  interval: AnalyticalInterval | null;
  epistemicState: EpistemicState;
  operationalStatus: OperationalStatus;
  dataNature: DataNature | 'NONE';
  derivedFromSimulation: boolean;
  coverageObserved: number;
  coverageSimulated: number;
  coverageMissing: number;
  coverageDenominatorKnown: boolean;
  coveragePct: number | null;
  assumptions: string[];
  domainConditions: string[];
  limitations: string[];
  gaps: StructuredAnalyticalGap[];
  sourceCellIds: string[];
  provenanceSummary: string;
  formulaUsed?: string | null;
  errorCode?: string | null;
}

export interface RelationSummaryCounts {
  evaluatedInScope: number;
  executed: number;
  compatible: number;
  partiallyExecuted: number;
  blockedCompatR: number;
  insufficientData: number;
  uncontracted: number;
  candidateBlocked: number;
  notEvaluated: number;
}

export interface KeyResolutionEntry {
  spec_key: string;
  matrix_id: MatrixId;
  variable_id: string;
  bucket: CellResolutionBucket;
  cell_id: string | null;
  dataset_id: string | null;
  reason: string;
  superseded_prior_synthetic_id?: string | null;
  acquisition_outcome?: DataAcquisitionOutcome;
  external_attempted?: boolean;
  external_attempt_timestamp?: string | null;
}

export interface CoverageBreakdown {
  total_required_keys: number;
  real_keys_count: number;
  synthetic_keys_count: number;
  blocked_keys_count: number;
  cobertura_real_pct: number;
  cobertura_sintetica_pct: number;
  lacunas_pct: number;
  effective_data_nature: DataNature;
  denominator_known?: boolean;
  has_admissible_data?: boolean;
  effective_origin_status?: DataNature | 'SEM_BASE_ADMISSIVEL';
  cobertura_real_pct_nullable?: number | null;
  cobertura_sintetica_pct_nullable?: number | null;
  lacunas_pct_nullable?: number | null;
  by_matrix: Array<{
    matrix_id: MatrixId;
    total: number;
    real: number;
    synthetic: number;
    blocked: number;
    real_pct: number;
    synthetic_pct: number;
    blocked_pct: number;
  }>;
  entries: KeyResolutionEntry[];
}

export interface EngineInputBinding {
  binding_id: string;
  consumer_engine: 'ECONOMIC_SUS' | 'OECD_COMPOSITE' | 'SCENARIO_OPTIMIZER' | 'MATH_DETERMINANT_CHECK' | 'TERNARY_MISSINGNESS_BOUNDS';
  executed: boolean;
  blocked_reason: string | null;
  input_cell_ids: string[];
  real_input_count: number;
  synthetic_input_count: number;
  effective_input_nature: DataNature | 'NONE';
  formula_unchanged_verified: true;
  notes: string;
}

export interface SyncDatasetOutcome {
  dataset_id: string;
  source_id: string;
  organ: string;
  status: 'SYNCED_LIVE' | 'FRESH_CACHE_REUSED' | 'UNAVAILABLE_NETWORK' | 'CATALOG_PORTAL_ONLY' | 'RESTRICTED_NOT_PACTUATED' | 'REJECTED_NON_DATA' | 'CANCELLED';
  competence: string;
  pages_fetched: number;
  records_parsed: number;
  cells_emitted: number;
  quarantined_count: number;
  superseded_synthetic_count: number;
  access_record: AccessRecord | null;
  freshness: FreshnessAssessment | null;
  raw_sha256: string | null;
  message: string;
}

export interface SyncJobReport {
  sync_id: string;
  job_key: string;
  territory_id: string;
  territory_name: string;
  period: PeriodNormalization;
  started_at: string;
  completed_at: string;
  sync_only: boolean;
  cancelled: boolean;
  datasets_attempted: number;
  datasets_synced_live: number;
  datasets_reused_fresh: number;
  datasets_unavailable: number;
  total_real_cells_ingested: number;
  total_superseded_synthetic_cells: number;
  f23_invalidated_task_ids: string[];
  outcomes: SyncDatasetOutcome[];
  sus_disclaimer: string;
}

export interface AutoJobProgress {
  job_id: string;
  job_key: string;
  kind: 'SYNC_ONLY' | 'AUTO_ANALYSIS';
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
  stage:
    | 'VALIDATING_SCOPE'
    | 'RESOLVING_TERRITORY'
    | 'PLANNING_REQUIREMENTS'
    | 'SYNCING_OFFICIAL_DATASETS'
    | 'SELECTIVE_SYNTHETIC_FALLBACK'
    | 'RUNNING_ENGINES_AND_SATYA'
    | 'DONE'
    | 'CANCELLED'
    | 'FAILED';
  progress_pct: number;
  message: string;
  started_at: string;
  updated_at: string;
  completed_at: string | null;
  task_id: string | null;
  sync_report: SyncJobReport | null;
  error: string | null;
}

export interface GeminiProposalBundle {
  proposal_id: string;
  mode: 'GEMINI_GROUNDED' | 'DETERMINISTIC_FALLBACK';
  model: string;
  generated_at: string;
  question_literal: string;
  interpreted_intent: {
    suggested_profile_id: ProfileId;
    suggested_route_id: RouteId;
    suggested_matrices: MatrixId[];
    suggested_territory_query: string | null;
    suggested_period_hint: string | null;
    rationale: string;
  };
  data_requirements: Array<{
    matrix_id: MatrixId;
    variable_id: string;
    description: string;
    priority_dataset_ids: string[];
  }>;
  source_candidates: Array<{
    title: string;
    url: string;
    organ: string;
    discovery_only: true;
    allowlisted: boolean;
    rejection_reason?: string | null;
  }>;
  mapping_proposals: Array<{
    dataset_id: string;
    source_field: string;
    target_matrix: MatrixId;
    target_variable: string;
    validated_by_backend: boolean;
  }>;
  synthetic_spec_proposals: Array<{
    matrix_id: MatrixId;
    variable_id: string;
    suggested_kind: VariableDataKind;
    admissible: boolean;
    backend_note: string;
  }>;
  evidence_extraction_proposals: Array<{
    claim_hint: string;
    source_url: string;
    status: 'DISCOVERY_ONLY_UNVERIFIED';
  }>;
  grounding_urls: string[];
  rejected_llm_claims: string[];
  tool_calls_executed: string[];
  disclaimer: string;
}

export type AnalysisPurpose =
  | 'FORMULACAO'
  | 'IMPLEMENTACAO'
  | 'MONITORAMENTO'
  | 'AVALIACAO'
  | 'GESTAO'
  | 'REVISAO'
  | 'DIAGNOSTICO_SITUACIONAL'
  | 'FORMULACAO_POLITICA_PROGRAMA'
  | 'IMPLEMENTACAO_ORGANIZACAO_SERVICO'
  | 'MONITORAMENTO_DESEMPENHO'
  | 'AVALIACAO_IMPACTO_EFETIVIDADE'
  | 'GESTAO_ALOCACAO_FINANCIAMENTO'
  | 'REVISAO_REORGANIZACAO_REDE';

export type DataAccessMode = 'LOCAL_SNAPSHOT' | 'AUTHORIZED_REFRESH';

export interface ExploreContext {
  selectedTaskId: string | null;
  territory: Territory | null;
  period: PeriodNormalization | null;
  purpose: AnalysisPurpose | null;
  activeMatrixId: MatrixId | null;
  orchestrationPolicy: OrchestrationPolicy;
  dataAccess: DataAccessMode;
}

export interface TaskMatrixSummary {
  matrixId: MatrixId;
  matrixName: string;
  status: 'OBSERVED' | 'PARTIAL' | 'SYNTHETIC' | 'INSUFFICIENT' | 'NOT_EVALUATED';
  observedCount: number;
  syntheticCount: number;
  blockedCount: number;
  missingCount: number;
  requiredCount: number;
  headlineFindings: string[];
  keyFindings: string[];
  interpretationRule: string;
  blockReasons: string[];
  envelope?: AnalyticalEnvelope;
}

export interface TaskRelationshipSummary {
  fromMatrix: MatrixId;
  toMatrix: MatrixId;
  status:
    | 'COMPATIVEL'
    | 'PARCIALMENTE_EXECUTADA'
    | 'BLOQUEADA'
    | 'SEM_DADOS'
    | 'NAO_CONTRATADA'
    | 'NAO_AVALIADA'
    | 'VERIFIED'
    | 'INCOMPATIBLE'
    | 'PENDING_DATA';
  summary: string;
  reason: string;
  blockers: string[];
  reasonCode?: CompatReasonCode;
  operatorType?: MetamatrixGridCell['operatorType'];
  operatorDispatched?: MetamatrixCrossingResult['operatorDispatched'];
}

export interface TaskComparisonSummary {
  comparisonId?: string;
  matrixId?: MatrixId;
  variableId?: string;
  variableName: string;
  label: string;
  kind: 'TEMPORAL' | 'TERRITORIAL' | 'ECONOMIC_COMPARATIVE' | 'COMPOSITE_MULTITERRITORIAL';
  purposeKind?: 'TEMPORAL' | 'TERRITORIAL' | 'ECONOMIC_COMPARATIVE' | 'COMPOSITE_MULTITERRITORIAL';
  available: boolean;
  baseLabel?: string | null;
  comparatorLabel?: string | null;
  baseValue?: number | null;
  comparatorValue?: number | null;
  absoluteDiff?: number | null;
  relativeDiffPct?: number | null;
  unit?: string | null;
  coverageText?: string | null;
  status?: OperationalStatus;
  interpretation?: string | null;
  reportKey?: string | null;
  constraints?: string[];
  summary: string;
  reason: string;
  blockReason: string | null;
}

export interface TaskDataGapSummary {
  specKey: string;
  matrixId: MatrixId;
  variableId: string;
  variableName: string;
  reason: string;
  recommendedAction: string;
  recommendedDatasetIds: string[];
}

export type { ScopeBinding } from './territorialScope.ts';

/* ============================================================================
 * P03–P10: EXPLORAÇÃO ANALÍTICA E WEB DATA VISUALIZATION (AUTOCONTIDO)
 * ============================================================================ */

export type FieldRole = 'DIMENSION' | 'MEASURE' | 'CONTEXT' | 'DOCUMENT' | 'DERIVED';

export type FieldBindingState =
  | 'EXECUTABLE'
  | 'CATALOG_ONLY'
  | 'MISSING_BINDING'
  | 'RESTRICTED';

export interface ExplanationContent {
  targetType:
    | 'CELL'
    | 'DIMENSION'
    | 'AGGREGATE'
    | 'COMPARISON'
    | 'METAMATRIX_CELL'
    | 'VIEW'
    | 'GAP'
    | 'HYPEREDGE'
    | 'CATALOG_FIELD';
  targetRef?: string;
  taskRef?: string;
  snapshotRef?: string;
  version?: string;
  shortText?: string;
  question?: string;
  meaning?: string;
  scopeText?: string;
  howObtained?: string;
  resultText?: string;
  interpretation?: string;
  coverageText?: string;
  provenanceText?: string;
  validityText?: string;
  limitations?: string[];
  gapsAndActions?: string[];
  dependencyRefs?: string[];
  evidenceRefs?: string[];
  whatItMeans: string;
  shortAnswer: string;
  whatItAnswers: string;
  exactScope: {
    dimension?: string;
    indicator?: string;
    territory?: string;
    period?: string;
    stratum?: string;
    grain?: string;
    unit?: string;
    universe?: string;
    definitionVersion?: string;
    axisRow?: string;
    axisColumn?: string;
  };
  originAndMethod: {
    originClass: string;
    sourceOrMethod: string;
    acquisitionStatus?: string;
    queriedAt?: string;
  };
  howItWasCalculated: {
    operationLabel: string;
    symbolicFormula: string;
    substitutedFormula: string;
    inputsUsed: Array<{
      symbol: string;
      label: string;
      value: number | string | null;
      unit: string;
      origin: string;
    }>;
    stepByStepLines: string[];
  };
  substantiveInterpretation: string;
  coverageAndQuality: {
    coverageText: string;
    observedCount?: number;
    simulatedCount?: number;
    missingCount?: number;
    totalCount?: number | null;
    coveragePct?: number | null;
    masksSummary: string;
    statusLabel: string;
  };
  limitationsAndProhibitions: string[];
  missingnessAndRemediation: {
    isMissingOrBlocked: boolean;
    reason: string | null;
    remediation: string | null;
    recommendedDatasets: string[];
  };
  technicalTrace: {
    targetRef: string;
    snapshotRef?: string;
    lineageIds?: string[];
    scopeReceiptSha256?: string | null;
    contentSha256?: string | null;
    compatRFactors?: Array<{
      factorId: string;
      status: string;
      witness: string;
    }>;
    dependencyInfo?: {
      nodeId?: string;
      revoked?: boolean;
      revocationReason?: string | null;
      upstreamCount?: number;
      downstreamCount?: number;
    };
  };
}

export interface AnalysisFieldDescriptor {
  /** Chave única: `${matrixId}::${fieldId}::${definitionVersion}::${unitId ?? 'NONE'}::${grain}::${role}` */
  id: string;
  canonicalKey: string;
  matrixId: MatrixId;
  matrixName: string;
  fieldId: string;
  label: string;
  description: string;
  role: FieldRole;
  valueType: 'NUMBER' | 'STRING' | 'BOOLEAN' | 'DATE' | 'INTERVAL' | 'ENUM';
  unitId: string | null;
  unit: string | null;
  domain: string;
  grain: string;
  definitionVersion: string;
  variableKind?: VariableDataKind;
  bindingState: FieldBindingState;
  datasetPriority: string[];
  consumedByMethods: string[];
  catalogOnlyReason: string | null;
  requiredForMatrixContract: boolean;
  synthesizable: boolean;
  nonSynthesizableReason: string | null;
  allowedOperations: ElementaryOperationId[];
}

export interface CatalogPage<T> {
  items: T[];
  totalAvailable: number;
  returnedCount: number;
  nextCursor: string | null;
  prevCursor: string | null;
  hasMore: boolean;
  truncated: false;
  catalogVersion: string;
  filterEcho: Record<string, string | number | boolean | null>;
}

export interface AnalysisFacetSelection {
  facetKey: string;
  matrixId?: MatrixId;
  selectionMode: 'EXPLICIT_VALUES' | 'ALL_MATCHING_FILTER';
  selectedValues: string[];
  filterQuery?: string;
}

export interface AnalysisScopeSelection {
  territoryScheme: TerritoryScheme | 'MULTI_SCHEME' | string;
  territorySelectionMode: 'SINGLE' | 'MULTIPLE' | 'ALL_OF_TYPE_AND_FILTER';
  territoryIds: string[];
  territoryFilter?: {
    type?: TerritoryType;
    ufCode?: string;
    parentId?: string;
    query?: string;
    competenceDate?: string;
  };
  periodSelectionMode: 'SINGLE' | 'MULTIPLE' | 'RANGE' | 'LATEST_OFFICIAL';
  periods: string[];
  periodRange?: { from: string; to: string; granularity: 'ANNUAL' | 'QUARTERLY' | 'MONTHLY' | 'BIMONTHLY' };
  strata: string[];
  facetFilters: AnalysisFacetSelection[];
}

export type ElementaryOperationId =
  | 'RAW_VALUE'
  | 'COUNT_ROWS'
  | 'COUNT_UNIQUE_ENTITIES'
  | 'SUM_ADDITIVE'
  | 'MEAN'
  | 'MEDIAN'
  | 'PROPORTION'
  | 'RATE'
  | 'ABS_DIFF'
  | 'REL_DIFF'
  | 'COVERAGE_RATIO'
  | 'STOCK_BALANCE'
  | 'ECONOMIC_COST'
  | 'ICER_NMB';

export interface ElementaryOperationSpec {
  id: ElementaryOperationId;
  label: string;
  formulaExpression: string;
  inputFieldIds: string[];
  numeratorFieldId?: string;
  denominatorFieldId?: string;
  scaleFactor?: number;
  allowSignedRelativeBase?: boolean;
  variableKind?: VariableDataKind;
  expectedUniverseCount?: number;
  groupByFieldIds: string[];
  orderBy?: Array<{ fieldId: string; direction: 'ASC' | 'DESC' }>;
}

export type VisualizationKind =
  | 'MATRIX_HEATMAP'
  | 'DYNAMIC_TABLE'
  | 'BAR_COMPARISON'
  | 'TIME_SERIES_LINE'
  | 'SCATTER_CORRELATION'
  | 'DISTRIBUTION_HISTOGRAM'
  | 'STACKED_COMPOSITION'
  | 'METAMATRIX_K_GRAPH';

export interface VisualizationRouteSpec {
  id: string;
  kind: VisualizationKind;
  title: string;
  xFieldId: string;
  yFieldId: string;
  seriesFieldId?: string;
  colorFieldId?: string;
  matrixId?: MatrixId;
  fromMatrix?: MatrixId;
  toMatrix?: MatrixId;
}

export interface AnalysisSelectionV1 {
  schemaVersion: 'ANALYSIS-SELECTION-1.0';
  selectionId: string;
  createdAt: string;
  title?: string;
  purpose: AnalysisPurpose;
  profileIds: ProfileId[];
  routeIds: RouteId[];
  matrixIds: MatrixId[];
  includeMaterialDependencies: boolean;
  scope: AnalysisScopeSelection;
  datasetSelectionMode: 'AUTO_PRIORITY' | 'EXPLICIT_SUBSET' | 'ALL_COMPATIBLE';
  datasetIds: string[];
  sourceIds: string[];
  institutionIds: string[];
  selectedFieldIds: string[];
  rowDimensionIds: string[];
  colDimensionIds: string[];
  measureFieldIds: string[];
  elementaryOperations: ElementaryOperationSpec[];
  scientificMethodIds: string[];
  transformationRoutineIds: string[];
  visualizationSpecs: VisualizationRouteSpec[];
  dataAccess: DataAccessMode;
  orchestrationPolicy: OrchestrationPolicy;
  omega0Only: boolean;
  seed: number;
  question?: string;
  useGemini?: boolean;
  enableSearchGrounding?: boolean;
  hyperedgeIds?: HyperedgeId[];
  bridgeWeights?: BridgeWeightEntry[];
  allowPeriodBridge?: boolean;
  allowTerritoryBridge?: boolean;
}

export interface PurposeCatalogDescriptor {
  id: AnalysisPurpose;
  label: string;
  canonicalCategory: 'FORMULACAO' | 'IMPLEMENTACAO' | 'MONITORAMENTO' | 'AVALIACAO' | 'GESTAO' | 'REVISAO';
  description: string;
  defaultProfileId: ProfileId;
  defaultRouteId: RouteId;
  primaryMatrices: MatrixId[];
}

export interface ElementaryOperationCatalogDescriptor {
  id: ElementaryOperationId;
  label: string;
  formulaExpression: string;
  description: string;
  requiredPreconditions: string[];
  forbiddenWhen: string[];
}

export interface VisualizationKindCatalogDescriptor {
  kind: VisualizationKind;
  label: string;
  description: string;
  requiredRoles: string[];
  warnings: string[];
}

export interface AnalysisCatalogBundle {
  catalogVersion: string;
  corpusSnapshotHash: string | null;
  generatedAt: string;
  purposes: PurposeCatalogDescriptor[];
  matrices: Array<
    MatrixSpec & {
      typedContract: MatrixTypedContract;
      fieldsCount: number;
      executableFieldsCount: number;
      catalogOnlyFieldsCount: number;
    }
  >;
  profiles: Array<
    ProfileSpec & {
      typedContract: ProfileTypedContract;
    }
  >;
  routes: RouteSpec[];
  hyperedges: HyperedgeSpec[];
  interfaceContractsK: InterfaceContract[];
  territoriesSummary: {
    catalogVersion: string;
    totalTerritories: number;
    byType: Record<string, number>;
    schemes: TerritoryScheme[];
    types: TerritoryType[];
    fullNationalMunicipalitiesLoaded: boolean;
  };
  datasets: DatasetCatalogEntry[];
  candidateSources: CandidateSource[];
  candidateInstitutions: CandidateInstitution[];
  fields: AnalysisFieldDescriptor[];
  scientificMethods: ScientificMethodSpec[];
  transformationRoutines: Array<{ id: string; name: string; description: string; formula: string }>;
  elementaryOperations: ElementaryOperationCatalogDescriptor[];
  visualizationKinds: VisualizationKindCatalogDescriptor[];
}

export interface AnalysisPlanPreview {
  planId: string;
  planDigest: string;
  selectionDigest: string;
  catalogVersion: string;
  corpusSnapshotHash: string | null;
  valid: boolean;
  canExecute: boolean;
  profileId: ProfileId;
  routeId: RouteId;
  selectedMatrices: MatrixId[];
  requiredCellSpecs: RequiredCellSpec[];
  priorityDatasets: string[];
  selectedMethods?: AnalyticalModuleId[];
  resolvedScope: {
    strata: string[];
  };
  userSelectedMatrices: MatrixId[];
  dependencyMatricesAdded: Array<{
    matrixId: MatrixId;
    reason: 'MANDATORY_TRANSVERSAL_MI01' | 'MANDATORY_TRANSVERSAL_MI20' | 'ROUTE_DEPENDENCY' | 'CONTRACT_K_DEPENDENCY' | 'HYPEREDGE_DEPENDENCY';
    requiredBy: string;
  }>;
  unconfirmedSuggestedMatrices: MatrixId[];
  resolvedTerritories: Array<{
    territoryId: string;
    name: string;
    type: TerritoryType;
    scheme: TerritoryScheme;
    officialCode: string;
  }>;
  resolvedPeriods: PeriodNormalization[];
  resolvedStrata: string[];
  plannedCellSpecsCount: number;
  plannedCellSpecsSample: RequiredCellSpec[];
  plannedCellSpecs: RequiredCellSpec[];
  executableFieldsCount: number;
  catalogOnlyFields: Array<{
    fieldId: string;
    matrixId: MatrixId;
    reason: string;
  }>;
  candidateDatasets: Array<{
    datasetId: string;
    title: string;
    organ: string;
    adapterStatus: DatasetAdapterStatus;
    targetMatrices: MatrixId[];
    willQueryLive: boolean;
    reason: string;
  }>;
  plannedDirectedCrossings: Array<{
    fromMatrix: MatrixId;
    toMatrix: MatrixId;
    cellKind: MetamatrixCellStatus;
    contractId: string | null;
    inScope: boolean;
    precheckStatus: 'CANDIDATE_CONTRACTED' | 'CANDIDATE_SELF_TRANSFORM' | 'CANDIDATE_TRANSVERSAL' | 'BLOCKED_UNCONTRACTED';
    reason: string;
  }>;
  plannedHyperedges: Array<{
    hyperedgeId: string;
    name: string;
    requiredMatrices: MatrixId[];
    presentMatrices: MatrixId[];
    missingMatrices: MatrixId[];
    inScope: boolean;
    reason: string;
  }>;
  plannedElementaryOperations: Array<{
    operationId: ElementaryOperationId;
    label: string;
    admissibleInPreview: boolean;
    blockReason: string | null;
  }>;
  plannedScientificMethods: Array<{
    methodId: string;
    name: string;
    disposition: 'READY' | 'REQUIRES_DATA_AT_EXECUTION' | 'CATALOG_ONLY' | 'BLOCKED_PRECONDITION';
    reason: string;
  }>;
  profileCoexistenceCheck: {
    valid: boolean;
    selectedProfiles: ProfileId[];
    nonFusablePairsDetected: Array<{ left: ProfileId; right: ProfileId; reason: string }>;
    errors: string[];
  };
  blockers: string[];
  warnings: string[];
}

export interface MatrixViewCell {
  cellKey: string;
  rowKey: string;
  colKey: string;
  value: number | string | null;
  formattedValue: string;
  unit: string;
  dataNature: DataNature;
  epistemicState: EpistemicState;
  operationalStatus: OperationalStatus;
  revoked: boolean;
  missingOrBlockReason?: string | null;
  reportKey: string;
  cellKind?:
    | 'DATA'
    | 'ZERO_MEASURED'
    | 'SYNTHETIC'
    | 'GAP'
    | 'EMPTY'
    | 'DIMENSION'
    | 'AGGREGATE'
    | 'DIFF'
    | 'REVOKED'
    | 'CONFLICT';
  acquisitionOutcome?: DataAcquisitionOutcome;
  shortExplanation?: string;
}

export interface MatrixViewSpec {
  viewId: string;
  matrixId: MatrixId;
  matrixName: string;
  viewKind:
    | 'CANONICAL_CONTRACT'
    | 'CANONICAL_CONTRACT_TABLE'
    | 'PROJECTION_1D'
    | 'PROJECTION_2D'
    | 'TEMPORAL_COMPARISON'
    | 'TERRITORIAL_COMPARISON'
    | 'BLOCKED_OR_EMPTY';
  title: string;
  subtitle: string;
  rowGrainKeys: string[];
  columns: Array<{
    key: string;
    label: string;
    unit?: string;
    role: 'DIMENSION' | 'MEASURE' | 'DIFF' | 'CONTEXT';
  }>;
  rows: Array<{
    rowKey: string;
    rowLabel: string;
    cells: Record<string, MatrixViewCell>;
  }>;
  totals?: Record<string, MatrixViewCell>;
  status: OperationalStatus;
  emptyOrBlockReason: string | null;
  provenanceSummary: {
    realCount: number;
    syntheticCount: number;
    blockedCount: number;
  };
  selectedIndicatorId?: string;
  disambiguationNote?: string | null;
  explanation?: ExplanationContent;
}

export interface DirectedRelationExecutionRecord {
  from: MatrixId;
  to: MatrixId;
  gridStatus: MetamatrixCellStatus;
  executableInCatalog: boolean;
  isDiagonal: boolean;
  diagonalIsIdentity: false;
  contractId?: string | null;
  route?: RouteId | string | null;
  operatorType: MetamatrixGridCell['operatorType'];
  operatorDispatched?: MetamatrixCrossingResult['operatorDispatched'];
  reverseExists: boolean;
  nonSymmetricConfirmed: boolean;
  executionStatus:
    | 'COMPATIBLE'
    | 'PARTIALLY_EXECUTED'
    | 'BLOCKED_COMPAT_R'
    | 'BLOCKED_CANDIDATE'
    | 'FORBIDDEN_UNCONTRACTED'
    | 'INSUFFICIENT_DATA'
    | 'NOT_EVALUATED';
  compatR: CompatREvaluationResult | null;
  joinAnalysis: MetamatrixJoinAnalysis | null;
  summary: string;
  blockers: string[];
  reportKey: string;
  reasonCode?: CompatReasonCode;
  envelope?: AnalyticalEnvelope;
  evaluatedInScope?: boolean;
  notApplicableDetails?: string | null;
  explanation?: ExplanationContent;
}

export interface CellReportRef {
  reportKey: string;
  kind:
    | 'DATA_CELL'
    | 'REQUIRED_SPEC'
    | 'K_POSITION'
    | 'CROSS_RESULT'
    | 'PROJECTION_CELL'
    | 'HYPEREDGE'
    | 'CATALOG_FIELD';
  taskId: string | null;
  matrixId?: MatrixId;
  fromMatrix?: MatrixId;
  toMatrix?: MatrixId;
  cellId?: string | null;
  specKey?: string | null;
  fieldId?: string | null;
  hyperedgeId?: string | null;
}

export interface CellAnalysisReportRecord {
  reportKey: string;
  taskId: string;
  targetKind:
    | 'DATA_CELL'
    | 'REQUIRED_SPEC'
    | 'K_POSITION'
    | 'CROSS_RESULT'
    | 'PROJECTION_CELL'
    | 'HYPEREDGE'
    | 'CATALOG_FIELD';
  identification: {
    matrixId: MatrixId | null;
    matrixName: string;
    fieldId: string;
    fieldLabel: string;
    rowKey: string;
    colKey: string;
    territoryId: string;
    territoryName: string;
    period: string;
    grain: string;
    stratum: string;
    version: number;
  };
  valueAndSemantics: {
    rawValue: number | string | null;
    formattedValue: string;
    unit: string;
    scale: string;
    polarity: number;
    domain: string;
    observationMask: 0 | 1;
    valueDefinedMask: 0 | 1;
    admissibilityMask: 0 | 1;
    semanticInterpretation: string;
  };
  originAndProvenance: {
    dataNature: DataNature;
    originLabel: string;
    epistemicState: EpistemicState;
    operationalStatus: OperationalStatus;
    satyaOperationalStatus: SATYAOperationalStatus | undefined;
    provenance24: ProvenanceRecord;
    datasetId: string | null;
    sourceId: string | null;
    accessId: string | null;
    sourceUrl: string | null;
    sha256: string | null;
    retrievedAt: string;
    scopeReceiptSha256: string | null;
    lineageIds: string[];
  };
  formulaAndCalculation: {
    operationId: ElementaryOperationId | string | null;
    operationLabel: string;
    methodId: string | null;
    symbolicFormula: string;
    plainLanguageExplanation: string;
    inputs: Array<{
      symbol: string;
      label: string;
      value: number | string | null;
      unit: string;
      sourceRef: string;
    }>;
    stepByStepSubstitution: string;
    resultFormatted: string;
  };
  metamatrixAndCrossings: {
    matrixPositionInK: string;
    relatedContracts: string[];
    compatR: CompatREvaluationResult | null;
    joinCardinality: string;
    hyperedges: Array<HyperedgeId | string>;
  };
  qualityAndBlocks: {
    missingnessClass: string;
    missingOrBlockReason: string | null;
    qualityGatesPassed: string[];
    blockers: string[];
    recommendedAction: string | null;
    recommendedDatasetIds: string[];
  };
  revocationAndDependencies: {
    nodeId: string;
    revoked: boolean;
    revocationReason: string | null;
    upstreamNodeIds: string[];
    downstreamNodeIds: string[];
    exportBlocked: boolean;
  };
  governanceAndDisclaimers: {
    releaseGlobal: false;
    humanReviewRequired: true;
    allowedUses: string[];
    prohibitedUses: string[];
    susDisclaimer: string;
  };
  explanation?: ExplanationContent;
}

export type Provenance24Fields = ProvenanceRecord;



