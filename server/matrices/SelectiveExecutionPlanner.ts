/**
 * MISUS — SelectiveExecutionPlanner & ModeIsolationGuard (§13, NC05, NC20)
 * Pure, deterministic planning and isolation verification under SATYA §02 proportionality:
 *  - NC20: Selects ONLY the matrices and analytical engines demanded by the user's question,
 *    route, profile, or explicit inputs (zero monolithic auto-execution of unrelated engines).
 *  - NC05: Enforces hard isolation between REAL, SINTÉTICO, and HÍBRIDO execution modes
 *    (REAL never silently falls back to synthetic cells/fixtures; SINTÉTICO never runs live
 *    external fetches; HÍBRIDO segregates real vs synthetic cells and computes real ratios).
 */
import type {
  AnalysisCatalogBundle,
  AnalysisFieldDescriptor,
  AnalysisPlanPreview,
  AnalysisPurpose,
  AnalysisSelectionV1,
  AnalyticalModuleId,
  BridgeWeightEntry,
  CatalogPage,
  DataNature,
  ElementaryOperationCatalogDescriptor,
  ElementaryOperationId,
  ElementaryOperationSpec,
  EpistemicState,
  ExecutionMode,
  FieldBindingState,
  FieldRole,
  HyperedgeId,
  MISUSDataCell,
  MatrixId,
  ModeIsolationReport,
  OECDCompositeInput,
  OperationalStatus,
  PeriodNormalization,
  PlannedModuleDecision,
  ProfileId,
  PurposeCatalogDescriptor,
  RequiredCellSpec,
  RouteId,
  ScenarioPlanSpec,
  SelectiveExecutionPlan,
  Territory,
  TerritoryScheme,
  TerritoryType,
  TernaryValue,
  VisualizationKind,
  VisualizationKindCatalogDescriptor,
} from '../../shared/contracts/misus.ts';
import {
  MATRIX_IDS,
  MISUS_ANALYSIS_POLICY,
  MISUS_ANALYSIS_POLICY_VERSION,
  normalizeAnalysisPolicy,
  PROFILE_IDS,
  REQUIRED_MATRIX_CONTEXT_KEYS,
  ROUTE_IDS,
} from '../../shared/contracts/misus.ts';
import {
  CANDIDATE_INSTITUTIONS,
  CANDIDATE_SUS_SOURCES,
  HYPEREDGES_H,
  INTERFACE_CONTRACTS_K,
  MATRICES_MI,
  PROFILES_MIS,
  ROUTES_METAMATRIX,
  TRANSFORMATION_ROUTINES_TR,
} from '../../shared/registry/catalogs.ts';
import { OFFICIAL_DATASET_CATALOG } from '../data/OfficialDatasetConnectors.ts';
import {
  compileRequiredCellSpecs,
  CURRENT_MEASURE_DEFINITION_VERSION,
  MATRIX_REQUIRED_VARIABLES,
  NON_SYNTHESIZABLE_MATRICES,
  normalizePeriodInterval,
  resolveLatestVerifiedPeriodFromMetadata,
} from '../data/RequirementPlanner.ts';
import { TERRITORY_CATALOG_VERSION, territoryCatalog } from '../data/TerritoryCatalogEngine.ts';
import { sha256Canonical } from '../data/TransformationEngine.ts';
import { getScientificMethodCatalog } from '../methods/ScientificMethodsEngine.ts';
import {
  getAllMatrixContracts,
  getAllProfileContracts,
  getProfileContract,
  validateProfileContract,
} from './MatrixContractEngine.ts';
import { evaluateMatchedPairRate, evaluatePartialSumEnvelope } from '../methods/MathematicalKernel.ts';
import { resolveMetamatrixCell } from './MetaMatrixEngine.ts';

export interface SelectivePlanningInput {
  question: string;
  routeId: string;
  profileId: string;
  mode: ExecutionMode;
  explicitModules?: AnalyticalModuleId[];
  explicitMatrices?: string[];
  realCells?: MISUSDataCell[];
  scenarioPlans?: ScenarioPlanSpec[];
  oecdInput?: OECDCompositeInput;
  economicInput?: {
    costA: number;
    costB: number;
    effectA: number;
    effectB: number;
    thresholdLambda: number;
    discountRate: number;
    horizonYears: number;
    cashInitial: number;
    cashInflows: number[];
    cashOutflows: number[];
    budgetAuthorized: number;
  };
  mathMatrixInput?: number[][];
  ternaryInput?: TernaryValue[];
  hasMissingValuesInCells?: boolean;
  useIsolatedDemoFixture?: boolean;
}

const REGEX_SCENARIO = /\b(plano[s]?|carteira|cen[áa]rio[s]?|pareto|veto[s]?|admiss[íi]ve|omega\s*0|ω0|a[–-]g|mi17|mi18)\b/i;
const REGEX_ECONOMIC = /\b(rcei|icer|bml|nmb|vpl|or[çc]ament|caixa|liquidez|custo|financeir|econ[ôo]mic|qaly|daly|siops|siconfi|mi14|mi15|mi16)\b/i;
const REGEX_OECD = /\b(ocde|oecd|jrc|indicador\s+composto|[íi]ndice\s+composto|ranking|pondera[çc][ãa]o|rubin|cronbach|pca|normaliza[çc][ãa]o)\b/i;
const REGEX_DETERMINANT = /\b(determinante|bareiss|leibniz|matriz\s+quadrada|sistema\s+linear|invers[ãa]o|singular)\b/i;
const REGEX_TERNARY = /\b(tern[áa]ri|aus[êe]ncia|missing|incomplet|⊥|n\+|lacuna)\b/i;

const ALL_MATRIX_IDS = MATRICES_MI.map((m) => m.id);
const VALID_MATRIX_SET = new Set(ALL_MATRIX_IDS);

export function planSelectiveExecution(input: SelectivePlanningInput): SelectiveExecutionPlan {
  const route = ROUTES_METAMATRIX.find((r) => r.id === input.routeId) ?? ROUTES_METAMATRIX[4];
  const profile = PROFILES_MIS.find((p) => p.id === input.profileId);
  const explicitSet = new Set<AnalyticalModuleId>(input.explicitModules ?? []);
  const q = input.question ?? '';

  const allowDemoFixture =
    (input.mode === 'SINTÉTICO' && input.useIsolatedDemoFixture !== false) ||
    input.useIsolatedDemoFixture === true;

  const hasRealScenarioPlans = Boolean(input.scenarioPlans && input.scenarioPlans.length > 0);
  const hasRealEconomicInput = Boolean(input.economicInput);
  const hasRealOecdInput = Boolean(input.oecdInput);
  const hasMathMatrixInput = Boolean(input.mathMatrixInput && input.mathMatrixInput.length > 0);
  const hasTernaryInput = Boolean(input.ternaryInput && input.ternaryInput.length > 0);
  const hasNullInRealCells = Boolean(
    input.hasMissingValuesInCells || input.realCells?.some((c) => c.value === null || c.value === undefined),
  );

  const modules: PlannedModuleDecision[] = [];

  // 1. DATA_ACQUISITION — always required
  modules.push({
    moduleId: 'DATA_ACQUISITION',
    disposition: 'RUN',
    reason:
      input.mode === 'REAL'
        ? 'Aquisição estritamente real (sem fallback sintético silencioso).'
        : input.mode === 'SINTÉTICO'
          ? 'Geração sintética UNECE/ONS estritamente isolada de consultas externas.'
          : 'Aquisição híbrida com segregação explícita entre células reais e sintéticas.',
    triggerBasis: 'MANDATORY_GOVERNANCE',
    matricesInvolved: ['MI01'],
  });

  // 2. SCENARIO_OPTIMIZER (Plans A-G, MI12/MI17/MI18)
  const scenarioByExplicit = explicitSet.has('SCENARIO_OPTIMIZER');
  const scenarioByInput = hasRealScenarioPlans;
  const scenarioByQuestion = REGEX_SCENARIO.test(q);
  const scenarioByRoute = route.matrices.includes('MI18') || route.matrices.includes('MI17');
  const scenarioWanted = scenarioByExplicit || scenarioByInput || scenarioByQuestion || scenarioByRoute;

  if (!scenarioWanted) {
    modules.push({
      moduleId: 'SCENARIO_OPTIMIZER',
      disposition: 'SKIPPED_OUT_OF_SCOPE',
      reason: 'Pergunta e rota não exigem avaliação de carteira/cenários (Planos A–G / MI18).',
      triggerBasis: 'NOT_NEEDED',
      matricesInvolved: ['MI12', 'MI17', 'MI18'],
    });
  } else if (!hasRealScenarioPlans && !allowDemoFixture) {
    modules.push({
      moduleId: 'SCENARIO_OPTIMIZER',
      disposition: 'BLOCKED_MISSING_REAL_DATA',
      reason: 'Execução factual bloqueia uso de fixtures demonstrativos Planos A–G sem planos reais fornecidos.',
      triggerBasis: 'MISSING_REAL_INPUTS',
      matricesInvolved: ['MI12', 'MI17', 'MI18'],
    });
  } else {
    modules.push({
      moduleId: 'SCENARIO_OPTIMIZER',
      disposition: 'RUN',
      reason: scenarioByExplicit
        ? 'Solicitado explicitamente via explicitModules.'
        : scenarioByInput
          ? 'Carteira de planos fornecida pelo usuário.'
          : scenarioByQuestion
            ? 'Pergunta institucional solicita avaliação de planos, vetos ou carteira.'
            : `Rota ${route.id} inclui matrizes de cenários/decisão (${route.matrices.filter((m) => m === 'MI17' || m === 'MI18').join(', ')}).`,
      triggerBasis: scenarioByExplicit
        ? 'EXPLICIT_REQUEST'
        : scenarioByInput
          ? 'USER_SUPPLIED_INPUT'
          : scenarioByQuestion
            ? 'QUESTION_INTENT'
            : 'ROUTE_PROFILE_SCOPE',
      matricesInvolved: ['MI12', 'MI17', 'MI18'],
    });
  }

  // 3. ECONOMIC_SUS (RCEI/BML/Cashflow, MI14/MI15/MI16)
  const econByExplicit = explicitSet.has('ECONOMIC_SUS');
  const econByInput = hasRealEconomicInput;
  const econByQuestion = REGEX_ECONOMIC.test(q);
  const econByRoute = route.matrices.some((m) => ['MI14', 'MI15', 'MI16'].includes(m));
  const econWanted = econByExplicit || econByInput || econByQuestion || econByRoute;

  if (!econWanted) {
    modules.push({
      moduleId: 'ECONOMIC_SUS',
      disposition: 'SKIPPED_OUT_OF_SCOPE',
      reason: 'Pergunta e rota não envolvem avaliação econômica (RCEI/BML), orçamento (MI14) ou caixa (MI15).',
      triggerBasis: 'NOT_NEEDED',
      matricesInvolved: ['MI13', 'MI14', 'MI15', 'MI16'],
    });
  } else if (!hasRealEconomicInput && !allowDemoFixture) {
    modules.push({
      moduleId: 'ECONOMIC_SUS',
      disposition: 'BLOCKED_MISSING_REAL_DATA',
      reason: 'Execução factual bloqueia parâmetros econômicos demonstrativos sem alternativas comparativas reais (economicInput).',
      triggerBasis: 'MISSING_REAL_INPUTS',
      matricesInvolved: ['MI13', 'MI14', 'MI15', 'MI16'],
    });
  } else {
    modules.push({
      moduleId: 'ECONOMIC_SUS',
      disposition: 'RUN',
      reason: econByExplicit
        ? 'Solicitado explicitamente via explicitModules.'
        : econByInput
          ? 'Parâmetros econômicos reais fornecidos pelo usuário.'
          : econByQuestion
            ? 'Pergunta institucional demanda avaliação econômica, orçamentária ou de caixa.'
            : `Rota ${route.id} inclui matrizes econômico-financeiras (${route.matrices.filter((m) => ['MI14', 'MI15', 'MI16'].includes(m)).join(', ')}).`,
      triggerBasis: econByExplicit
        ? 'EXPLICIT_REQUEST'
        : econByInput
          ? 'USER_SUPPLIED_INPUT'
          : econByQuestion
            ? 'QUESTION_INTENT'
            : 'ROUTE_PROFILE_SCOPE',
      matricesInvolved: ['MI13', 'MI14', 'MI15', 'MI16'],
    });
  }

  // 4. OECD_COMPOSITE (S01-S10 composite indicator)
  const oecdByExplicit = explicitSet.has('OECD_COMPOSITE');
  const oecdByInput = hasRealOecdInput;
  const oecdByQuestion = REGEX_OECD.test(q);
  const oecdWanted = oecdByExplicit || oecdByInput || oecdByQuestion;

  if (!oecdWanted) {
    modules.push({
      moduleId: 'OECD_COMPOSITE',
      disposition: 'SKIPPED_OUT_OF_SCOPE',
      reason: 'Pergunta não solicita indicador composto OCDE/JRC, ranking, ponderação ou imputação múltipla.',
      triggerBasis: 'NOT_NEEDED',
      matricesInvolved: ['MI19'],
    });
  } else if (!hasRealOecdInput && !allowDemoFixture) {
    modules.push({
      moduleId: 'OECD_COMPOSITE',
      disposition: 'BLOCKED_MISSING_REAL_DATA',
      reason: 'Execução factual bloqueia matriz demonstrativa OCDE/JRC sem indicadores comparativos multiterritoriais reais fornecidos em oecdInput.',
      triggerBasis: 'MISSING_REAL_INPUTS',
      matricesInvolved: ['MI19'],
    });
  } else {
    modules.push({
      moduleId: 'OECD_COMPOSITE',
      disposition: 'RUN',
      reason: oecdByExplicit
        ? 'Solicitado explicitamente via explicitModules.'
        : oecdByInput
          ? 'Matriz de indicadores OCDE/JRC fornecida pelo usuário.'
          : 'Pergunta institucional solicita explicitamente indicador composto / OCDE-JRC.',
      triggerBasis: oecdByExplicit ? 'EXPLICIT_REQUEST' : oecdByInput ? 'USER_SUPPLIED_INPUT' : 'QUESTION_INTENT',
      matricesInvolved: ['MI19'],
    });
  }

  // 5. MATH_DETERMINANT_CHECK (Bareiss/Leibniz)
  const detByExplicit = explicitSet.has('MATH_DETERMINANT_CHECK');
  const detByInput = hasMathMatrixInput;
  const detByQuestion = REGEX_DETERMINANT.test(q);
  const detWanted = detByExplicit || detByInput || detByQuestion;

  if (!detWanted) {
    modules.push({
      moduleId: 'MATH_DETERMINANT_CHECK',
      disposition: 'SKIPPED_OUT_OF_SCOPE',
      reason: 'Nenhuma matriz linear/determinante solicitada pela pergunta ou entrada.',
      triggerBasis: 'NOT_NEEDED',
      matricesInvolved: [],
    });
  } else if (!hasMathMatrixInput && !allowDemoFixture) {
    modules.push({
      moduleId: 'MATH_DETERMINANT_CHECK',
      disposition: 'BLOCKED_MISSING_REAL_DATA',
      reason: 'Execução factual exige matriz real explícita (mathMatrixInput) para cálculo de determinante.',
      triggerBasis: 'MISSING_REAL_INPUTS',
      matricesInvolved: [],
    });
  } else {
    modules.push({
      moduleId: 'MATH_DETERMINANT_CHECK',
      disposition: 'RUN',
      reason: detByExplicit
        ? 'Solicitado explicitamente via explicitModules.'
        : detByInput
          ? 'Matriz numérica fornecida pelo usuário.'
          : 'Pergunta solicita verificação de determinante / sistema linear.',
      triggerBasis: detByExplicit ? 'EXPLICIT_REQUEST' : detByInput ? 'USER_SUPPLIED_INPUT' : 'QUESTION_INTENT',
      matricesInvolved: [],
    });
  }

  // 6. TERNARY_MISSINGNESS_BOUNDS ({1, 0, ⊥})
  const ternByExplicit = explicitSet.has('TERNARY_MISSINGNESS_BOUNDS');
  const ternByInput = hasTernaryInput;
  const ternByQuestion = REGEX_TERNARY.test(q);
  const ternWanted = ternByExplicit || ternByInput || ternByQuestion || hasNullInRealCells;

  if (!ternWanted) {
    modules.push({
      moduleId: 'TERNARY_MISSINGNESS_BOUNDS',
      disposition: 'SKIPPED_OUT_OF_SCOPE',
      reason: 'Ausência de células nulas ou solicitação explícita de limites ternários {1, 0, ⊥}.',
      triggerBasis: 'NOT_NEEDED',
      matricesInvolved: [],
    });
  } else if (!hasTernaryInput && !hasNullInRealCells && !allowDemoFixture) {
    modules.push({
      moduleId: 'TERNARY_MISSINGNESS_BOUNDS',
      disposition: 'BLOCKED_MISSING_REAL_DATA',
      reason: 'Execução factual bloqueia vetor ternário demonstrativo sem vetor real ou células nulas.',
      triggerBasis: 'MISSING_REAL_INPUTS',
      matricesInvolved: [],
    });
  } else {
    modules.push({
      moduleId: 'TERNARY_MISSINGNESS_BOUNDS',
      disposition: 'RUN',
      reason: ternByExplicit
        ? 'Solicitado explicitamente via explicitModules.'
        : ternByInput
          ? 'Vetor ternário fornecido pelo usuário.'
          : hasNullInRealCells
            ? 'Células da tarefa contêm valores ausentes (⊥) exigindo limites n+ ≤ N+ ≤ n+ + n?.'
            : 'Pergunta solicita explicitamente análise de ausência / lógica ternária.',
      triggerBasis: ternByExplicit
        ? 'EXPLICIT_REQUEST'
        : ternByInput || hasNullInRealCells
          ? 'USER_SUPPLIED_INPUT'
          : 'QUESTION_INTENT',
      matricesInvolved: [],
    });
  }

  // 7. SATYA_VERIFICATION_GATE — ALWAYS RUN (sovereign non-disableable)
  modules.push({
    moduleId: 'SATYA_VERIFICATION_GATE',
    disposition: 'RUN',
    reason: 'Governança SATYA IA / SATYA 2.0 (Gate F22 + Auditoria A–L) é obrigatória e não desativável.',
    triggerBasis: 'MANDATORY_GOVERNANCE',
    matricesInvolved: ['MI01', 'MI20'],
  });

  // Derive selectedMatrices strictly from scope (never blindly forcing MI18 on every route!)
  const matrixSet = new Set<string>(['MI01', 'MI20']);
  if (input.explicitMatrices && input.explicitMatrices.length > 0) {
    for (const m of input.explicitMatrices) {
      if (VALID_MATRIX_SET.has(m)) matrixSet.add(m);
    }
  } else {
    for (const m of route.matrices) {
      if (VALID_MATRIX_SET.has(m)) matrixSet.add(m);
    }
  }
  if (input.realCells) {
    for (const c of input.realCells) {
      if (VALID_MATRIX_SET.has(c.matrix_id)) matrixSet.add(c.matrix_id);
    }
  }
  const willRunScenarios = modules.some((m) => m.moduleId === 'SCENARIO_OPTIMIZER' && m.disposition === 'RUN');
  const willRunEcon = modules.some((m) => m.moduleId === 'ECONOMIC_SUS' && m.disposition === 'RUN');
  const willRunOecd = modules.some((m) => m.moduleId === 'OECD_COMPOSITE' && m.disposition === 'RUN');
  if (willRunScenarios) matrixSet.add('MI18');
  if (willRunEcon && !matrixSet.has('MI16')) matrixSet.add('MI16');
  if (willRunOecd) matrixSet.add('MI19');

  const selectedMatrices = ALL_MATRIX_IDS.filter((id) => matrixSet.has(id));
  const omittedMatrices = ALL_MATRIX_IDS.filter((id) => !matrixSet.has(id));
  const executedModuleIds = modules.filter((m) => m.disposition === 'RUN').map((m) => m.moduleId);
  const skippedModuleIds = modules.filter((m) => m.disposition === 'SKIPPED_OUT_OF_SCOPE').map((m) => m.moduleId);
  const blockedModuleIds = modules.filter((m) => m.disposition === 'BLOCKED_MISSING_REAL_DATA').map((m) => m.moduleId);

  return {
    planVersion: 'SELECTIVE-PLAN-1.0',
    questionSummary: q.trim().slice(0, 180),
    selectedRouteId: route.id,
    selectedProfileId: profile?.id ?? input.profileId,
    selectedMatrices,
    omittedMatrices,
    modules,
    executedModuleIds,
    skippedModuleIds,
    blockedModuleIds,
    proportionalityNote: `Execução seletiva SATYA §02: ${selectedMatrices.length}/20 matrizes em escopo (${omittedMatrices.length} omitidas), ${executedModuleIds.length} módulo(s) executados, ${skippedModuleIds.length} dispensado(s) fora de escopo, ${blockedModuleIds.length} bloqueado(s) por ausência de dados reais.`,
  };
}

/**
 * Pure, deterministic verifier of strict REAL / SINTÉTICO / HÍBRIDO isolation (NC05, §13).
 */
export function evaluateModeIsolation(params: {
  requestedMode: ExecutionMode;
  cells: MISUSDataCell[];
  externalFetchAttempted: boolean;
  externalFetchBlockedBySyntheticMode: boolean;
  syntheticFallbackBlocked: boolean;
  blockedModuleIds: AnalyticalModuleId[];
  hybridExplicitlyAuthorized: boolean;
}): ModeIsolationReport {
  const realCells = params.cells.filter((c) => c.data_nature === 'REAL');
  const syntheticCells = params.cells.filter((c) => c.data_nature === 'SINTÉTICO');
  const imputedCells = params.cells.filter((c) => c.data_nature === 'IMPUTADO');
  const hybridCells = params.cells.filter((c) => c.data_nature === 'HÍBRIDO');

  const total = params.cells.length;
  const realRatioPct = total > 0 ? Number(((realCells.length / total) * 100).toFixed(2)) : 0;
  const syntheticRatioPct =
    total > 0 ? Number((((syntheticCells.length + imputedCells.length + hybridCells.length) / total) * 100).toFixed(2)) : 0;

  const violations: string[] = [];
  const notes: string[] = [];

  if (params.requestedMode === 'REAL') {
    if (syntheticCells.length > 0 || imputedCells.length > 0 || hybridCells.length > 0) {
      violations.push(
        `VIOLAÇÃO NC05 (REAL): Modo REAL recebeu ${syntheticCells.length} célula(s) SINTÉTICO, ${imputedCells.length} IMPUTADO e ${hybridCells.length} HÍBRIDO.`,
      );
    }
    if (realCells.length === 0) {
      notes.push('Modo REAL estrito sem células reais primárias obtidas: fallback sintético bloqueado (fail-closed).');
    } else if (params.blockedModuleIds.length > 0) {
      notes.push(
        `Modo REAL parcial: ${realCells.length} célula(s) reais preservadas; módulo(s) bloqueado(s) sem insumos reais: ${params.blockedModuleIds.join(', ')}.`,
      );
    } else {
      notes.push(`Modo REAL estrito íntegro: 100% das ${realCells.length} célula(s) são de natureza REAL.`);
    }
  } else if (params.requestedMode === 'SINTÉTICO') {
    if (params.externalFetchAttempted) {
      violations.push('VIOLAÇÃO NC05 (SINTÉTICO): Tentativa de consulta externa ao vivo ocorreu em modo SINTÉTICO.');
    }
    if (realCells.length > 0) {
      violations.push(`VIOLAÇÃO NC05 (SINTÉTICO): ${realCells.length} célula(s) REAL misturadas sem autorização HÍBRIDA.`);
    }
    if (params.externalFetchBlockedBySyntheticMode) {
      notes.push('Consulta externa ao vivo foi bloqueada automaticamente porque o modo solicitado é SINTÉTICO.');
    }
    notes.push(`Modo SINTÉTICO isolado: ${syntheticCells.length} célula(s) sintéticas geradas sob UNECE/ONS (0 consultas externas).`);
  } else {
    if (!params.hybridExplicitlyAuthorized) {
      violations.push('VIOLAÇÃO NC05 (HÍBRIDO): Execução híbrida sem autorização explícita do usuário.');
    }
    const contaminatedReal = realCells.filter((c) => c.observation_mask === 0 && c.epistemic_state === 'OBSERVADO');
    if (contaminatedReal.length > 0) {
      violations.push(`VIOLAÇÃO NC05 (HÍBRIDO): ${contaminatedReal.length} célula(s) reais com máscara inconsistente.`);
    }
    if (realCells.length === 0) {
      notes.push('Modo HÍBRIDO sem células reais obtidas: natureza efetiva rebaixada honestamente para SINTÉTICO (0% real).');
    } else if (syntheticCells.length === 0 && imputedCells.length === 0 && hybridCells.length === 0) {
      notes.push('Modo HÍBRIDO com 100% células reais observadas e 0 células sintéticas.');
    } else {
      notes.push(
        `Modo HÍBRIDO segregado: ${realCells.length} célula(s) REAL (${realRatioPct}%) separadas de ${syntheticCells.length + imputedCells.length} sintética(s)/imputada(s) (${syntheticRatioPct}%).`,
      );
    }
  }

  let effectiveDataNature: DataNature;
  if (params.requestedMode === 'REAL') {
    effectiveDataNature = 'REAL';
  } else if (params.requestedMode === 'SINTÉTICO') {
    effectiveDataNature = 'SINTÉTICO';
  } else {
    if (realCells.length > 0 && (syntheticCells.length > 0 || imputedCells.length > 0 || hybridCells.length > 0)) {
      effectiveDataNature = 'HÍBRIDO';
    } else if (realCells.length > 0) {
      effectiveDataNature = 'REAL';
    } else {
      effectiveDataNature = 'SINTÉTICO';
    }
  }

  return {
    requestedMode: params.requestedMode,
    effectiveDataNature,
    isolationPassed: violations.length === 0,
    syntheticFallbackBlocked: params.syntheticFallbackBlocked,
    externalFetchAttempted: params.externalFetchAttempted,
    externalFetchBlockedBySyntheticMode: params.externalFetchBlockedBySyntheticMode,
    hybridExplicitlyAuthorized: params.hybridExplicitlyAuthorized,
    realCellsCount: realCells.length,
    syntheticCellsCount: syntheticCells.length,
    imputedCellsCount: imputedCells.length,
    realRatioPct,
    syntheticRatioPct,
    realCellIds: realCells.map((c) => c.cell_id),
    syntheticCellIds: syntheticCells.map((c) => c.cell_id),
    imputedCellIds: imputedCells.map((c) => c.cell_id),
    violations,
    notes,
  };
}

/* ============================================================================
 * P03–P08: CATÁLOGO PASSIVO UNIFICADO, PRÉVIA DE PLANO E OPERAÇÕES ELEMENTARES
 * ============================================================================ */

export const PURPOSE_CATALOG: PurposeCatalogDescriptor[] = [
  {
    id: 'DIAGNOSTICO_SITUACIONAL',
    label: 'Diagnóstico situacional do SUS',
    canonicalCategory: 'FORMULACAO',
    description: 'Mapeamento da situação demográfica, epidemiológica, capacidade assistencial e financiamento no recorte territorial e temporal.',
    defaultProfileId: 'MIS-12',
    defaultRouteId: 'R-E',
    primaryMatrices: ['MI01', 'MI06', 'MI09', 'MI14', 'MI15', 'MI20'],
  },
  {
    id: 'FORMULACAO_POLITICA_PROGRAMA',
    label: 'Formulação de política ou programa',
    canonicalCategory: 'FORMULACAO',
    description: 'Estruturação de diretrizes, prioridades assistenciais, população-alvo e base normativa para programas do SUS.',
    defaultProfileId: 'MIS-01',
    defaultRouteId: 'R-A',
    primaryMatrices: ['MI01', 'MI02', 'MI03', 'MI06', 'MI12', 'MI18', 'MI20'],
  },
  {
    id: 'IMPLEMENTACAO_ORGANIZACAO_SERVICO',
    label: 'Implementação e organização de serviço',
    canonicalCategory: 'IMPLEMENTACAO',
    description: 'Dimensionamento de rede física (CNES), força de trabalho (CBO/FTE), fluxos assistenciais e logística de insumos.',
    defaultProfileId: 'MIS-05',
    defaultRouteId: 'R-C',
    primaryMatrices: ['MI01', 'MI07', 'MI08', 'MI09', 'MI10', 'MI11', 'MI20'],
  },
  {
    id: 'MONITORAMENTO_DESEMPENHO',
    label: 'Monitoramento de desempenho e cobertura',
    canonicalCategory: 'MONITORAMENTO',
    description: 'Acompanhamento de cobertura da Atenção Primária, taxas de ocupação, tempos de espera em filas e metas pactuadas.',
    defaultProfileId: 'MIS-03',
    defaultRouteId: 'R-B',
    primaryMatrices: ['MI01', 'MI06', 'MI07', 'MI08', 'MI10', 'MI19', 'MI20'],
  },
  {
    id: 'AVALIACAO_IMPACTO_EFETIVIDADE',
    label: 'Avaliação de impacto, custo-efetividade e ATS',
    canonicalCategory: 'AVALIACAO',
    description: 'Avaliação de evidências científicas, custos unitários reais, custo-efetividade incremental (RCEI/BML) e sensibilidade.',
    defaultProfileId: 'MIS-11',
    defaultRouteId: 'R-D',
    primaryMatrices: ['MI01', 'MI05', 'MI13', 'MI16', 'MI17', 'MI18', 'MI20'],
  },
  {
    id: 'GESTAO_ALOCACAO_FINANCIAMENTO',
    label: 'Gestão, alocação orçamentária e fluxo de caixa',
    canonicalCategory: 'GESTAO',
    description: 'Análise de sustentabilidade fiscal ASPS (MI14) separada do cronograma de desembolso e liquidez de caixa (MI15).',
    defaultProfileId: 'MIS-12',
    defaultRouteId: 'R-E',
    primaryMatrices: ['MI01', 'MI13', 'MI14', 'MI15', 'MI17', 'MI18', 'MI20'],
  },
  {
    id: 'REVISAO_REORGANIZACAO_REDE',
    label: 'Revisão, regionalização e reorganização da rede',
    canonicalCategory: 'REVISAO',
    description: 'Avaliação federativa, pactuação CIB/CIT, referenciamento regional e gatilhos de revisão de metas e carteira.',
    defaultProfileId: 'MIS-15',
    defaultRouteId: 'R-T',
    primaryMatrices: ['MI01', 'MI03', 'MI04', 'MI08', 'MI14', 'MI19', 'MI20'],
  },
];

export const VALID_PURPOSE_IDS = new Set<AnalysisPurpose>([
  ...PURPOSE_CATALOG.map((p) => p.id),
  'FORMULACAO',
  'IMPLEMENTACAO',
  'MONITORAMENTO',
  'AVALIACAO',
  'GESTAO',
  'REVISAO',
]);

export const ELEMENTARY_OPERATIONS_CATALOG: ElementaryOperationCatalogDescriptor[] = [
  {
    id: 'RAW_VALUE',
    label: 'Leitura direta de célula observada ou estimada',
    formulaExpression: 'v(c)',
    description: 'Exibe o valor exato da célula vinculada à chave lógica sem agregação.',
    requiredPreconditions: ['Chave lógica completa verificada no escopo.'],
    forbiddenWhen: ['Nunca converte ausência (⊥) em zero.'],
  },
  {
    id: 'COUNT_ROWS',
    label: 'Contagem de registros observados',
    formulaExpression: 'n_obs = |{c ∈ C : value(c) ≠ ⊥}|; n_missing = |{c ∈ C : value(c) = ⊥}|',
    description: 'Conta separadamente células preenchidas e lacunas explícitas.',
    requiredPreconditions: ['Coleção de células do recorte selecionado.'],
    forbiddenWhen: ['Proibido omitir contagem de lacunas (n_missing).'],
  },
  {
    id: 'COUNT_UNIQUE_ENTITIES',
    label: 'Contagem de entidades ou territórios distintos',
    formulaExpression: 'n_uniq = |{entity_key(c) : c ∈ C}|',
    description: 'Conta entidades territoriais ou estabelecimentos distintos sem duplicação.',
    requiredPreconditions: ['Chave de entidade canônica definida no contrato da matriz.'],
    forbiddenWhen: ['Proibido contar linhas duplicadas em join N:M como entidades distintas.'],
  },
  {
    id: 'SUM_ADDITIVE',
    label: 'Soma de quantidades extensivas aditivas',
    formulaExpression: 'S = ∑_{i=1}^n x_i',
    description: 'Soma exclusivamente quantidades aditivas extensivas de mesma unidade, moeda/ano-base e períodos disjuntos.',
    requiredPreconditions: [
      'Mesma unidade canônica (unit_id) em todos os termos.',
      'Variável extensiva aditiva (contagem discreta ou valor monetário não cumulativo).',
      'Períodos disjuntos ou recortes territoriais disjuntos.',
    ],
    forbiddenWhen: [
      'Unidades distintas (ex.: R$ + % + dias + habitantes).',
      'Taxas, proporções ou médias intensivas sem denominador.',
      'Estoques em instantes distintos ou períodos cumulativos sobrepostos (ex.: 2022-2024 + 2024).',
    ],
  },
  {
    id: 'MEAN',
    label: 'Média aritmética simples de valores compatíveis',
    formulaExpression: 'x̄ = (1/n) ∑_{i=1}^n x_i',
    description: 'Calcula a média amostral sobre células observadas de mesma variável e unidade.',
    requiredPreconditions: ['n ≥ 1 células numéricas observadas com mesma unidade.'],
    forbiddenWhen: ['Proibido tratar média de taxas municipais com populações diferentes como taxa regional agregada.'],
  },
  {
    id: 'MEDIAN',
    label: 'Mediana e amplitude interquartil',
    formulaExpression: 'Med(x) = x_{((n+1)/2)} (n ímpar) ou (x_{(n/2)} + x_{(n/2+1)})/2 (n par)',
    description: 'Medida de tendência central robusta a valores extremos sobre células de mesma unidade.',
    requiredPreconditions: ['n ≥ 1 células numéricas com mesma unidade.'],
    forbiddenWhen: ['Unidades heterogêneas.'],
  },
  {
    id: 'PROPORTION',
    label: 'Proporção verificada com numerador contido no denominador',
    formulaExpression: 'p = N / D, com 0 ≤ N ≤ D e D > 0',
    description: 'Calcula proporção adimensional ou percentual verificando inclusão de universo e D > 0.',
    requiredPreconditions: ['D > 0', '0 ≤ N ≤ D', 'Mesmo território e competência.'],
    forbiddenWhen: ['D ≤ 0 ou N > D (universo incompatível).'],
  },
  {
    id: 'RATE',
    label: 'Taxa epidemiológica ou assistencial com base k',
    formulaExpression: 'Taxa = (N / D) × k, com D > 0',
    description: 'Calcula taxa padronizada por base populacional k (ex.: 1.000 ou 100.000 hab.) a partir de N e D explícitos.',
    requiredPreconditions: ['Numerador N e denominador populacional D > 0 no mesmo território e período.'],
    forbiddenWhen: ['D = 0 ou agregação por média simples de taxas sem recompor ∑N / ∑D.'],
  },
  {
    id: 'ABS_DIFF',
    label: 'Variação absoluta entre dois recortes ou períodos',
    formulaExpression: 'Δ = x_2 − x_1',
    description: 'Diferença absoluta entre dois valores de mesma variável, unidade e definição metodológica.',
    requiredPreconditions: ['Exatamente 2 células comparáveis com mesma unidade e measure_definition_version.'],
    forbiddenWhen: ['Ruptura metodológica sem ponte ou unidades distintas.'],
  },
  {
    id: 'REL_DIFF',
    label: 'Variação relativa percentual',
    formulaExpression: 'Δ_% = ((x_2 − x_1) / |x_1|) × 100, com x_1 ≠ 0',
    description: 'Variação percentual entre base x_1 e valor comparado x_2.',
    requiredPreconditions: ['x_1 ≠ 0', 'Mesma variável, unidade e definição metodológica.'],
    forbiddenWhen: ['Base x_1 = 0 (divisão por zero bloqueada).'],
  },
  {
    id: 'COVERAGE_RATIO',
    label: 'Razão de cobertura assistencial ou populacional',
    formulaExpression: 'Cob_% = min(100, (Pop_coberta / Pop_alvo) × 100), com Pop_alvo > 0',
    description: 'Avalia cobertura assistencial sobre população-alvo oficial do mesmo território e competência.',
    requiredPreconditions: ['Pop_alvo > 0 no mesmo território e competência.'],
    forbiddenWhen: ['Pop_alvo ≤ 0 ou territórios divergentes.'],
  },
  {
    id: 'STOCK_BALANCE',
    label: 'Balanço conservativo de fila ou estoque regulador',
    formulaExpression: 'Estoque_{t+1} = Estoque_t + Entradas_t − Atendimentos_t − Saídas_t ≥ 0',
    description: 'Verifica conservação de estoque/fila assistencial sem estoques negativos.',
    requiredPreconditions: ['Estoque inicial, entradas e saídas na mesma unidade e janela temporal.'],
    forbiddenWhen: ['Resultado negativo (violação física de conservação) ou soma de estoques em instantes distintos.'],
  },
  {
    id: 'ECONOMIC_COST',
    label: 'Custo econômico total (separado de tabela SIGTAP e orçamento/caixa)',
    formulaExpression: 'C_total = Q_proc × C_unit_real',
    description: 'Valoração por custo unitário econômico real (MI13), sem confundir com repasse SIGTAP, dotação (MI14) ou caixa (MI15).',
    requiredPreconditions: ['Quantidade física Q_proc ≥ 0 e custo unitário econômico C_unit_real ≥ 0.'],
    forbiddenWhen: ['Fusão indevida entre custo econômico (MI13), orçamento (MI14) e caixa (MI15) — AX06/AX07.'],
  },
  {
    id: 'ICER_NMB',
    label: 'Razão de Custo-Efetividade Incremental (RCEI) e Benefício Monetário Líquido (BML)',
    formulaExpression: 'RCEI = (C_B − C_A)/(E_B − E_A) se ΔE ≠ 0; BML = λ·(E_B − E_A) − (C_B − C_A)',
    description: 'Avaliação econômica comparativa entre alternativas A e B explicitamente parametrizadas.',
    requiredPreconditions: ['Alternativas A e B reais ou explicitamente parametrizadas e limiar λ > 0.'],
    forbiddenWhen: ['ΔE = 0 para RCEI (usar BML/dominância) ou ausência de comparador parametrizado (proibido fabricar 1.28/0.72/0.84).'],
  },
];

export const VALID_ELEMENTARY_OPERATION_IDS = new Set<ElementaryOperationId>(
  ELEMENTARY_OPERATIONS_CATALOG.map((o) => o.id),
);

export const VISUALIZATION_KINDS_CATALOG: VisualizationKindCatalogDescriptor[] = [
  {
    kind: 'DYNAMIC_TABLE',
    label: 'Tabela e Matriz Dinâmica Auditável',
    description: 'Grade tabular completa com linhas, colunas, valores, estado epistêmico, natureza do dado e clique para abrir o relatório analítico de cada célula.',
    requiredRoles: ['DIMENSION', 'MEASURE'],
    warnings: ['Lacunas (⊥) são exibidas explicitamente com seu motivo; nunca ocultadas ou convertidas em zero.'],
  },
  {
    kind: 'MATRIX_HEATMAP',
    label: 'Mapa de Calor Matricial por Unidade',
    description: 'Codificação visual de intensidade apenas dentro da mesma variável e unidade canônica, com padrão visual distinto para células reais, sintéticas e bloqueadas.',
    requiredRoles: ['DIMENSION', 'MEASURE'],
    warnings: ['A escala de cor nunca mistura variáveis de unidades diferentes (ex.: R$ com % ou dias).'],
  },
  {
    kind: 'BAR_COMPARISON',
    label: 'Gráfico de Barras Comparativo',
    description: 'Compara valores de uma mesma medida e unidade entre territórios, estratos ou dimensões, preservando selo de origem em cada barra.',
    requiredRoles: ['DIMENSION', 'MEASURE'],
    warnings: ['Exige mesma unidade canônica em todas as barras comparadas.'],
  },
  {
    kind: 'TIME_SERIES_LINE',
    label: 'Série Temporal com Lacunas Explícitas',
    description: 'Evolução cronológica para ≥ 2 períodos ordenados, interrompendo o traço onde houver lacuna (⊥) sem interpolar artificialmente.',
    requiredRoles: ['DIMENSION', 'MEASURE'],
    warnings: ['Requer pelo menos 2 períodos distintos; rupturas metodológicas (ex.: SISAB→SIAPS) são sinalizadas.'],
  },
  {
    kind: 'SCATTER_CORRELATION',
    label: 'Dispersão X × Y Pareada por Chave Canônica',
    description: 'Cruza duas medidas numéricas pareadas pela mesma chave lógica (território × período × estrato).',
    requiredRoles: ['MEASURE', 'MEASURE'],
    warnings: ['Exige pares observados na mesma chave lógica; não infere causalidade a partir de correlação.'],
  },
  {
    kind: 'DISTRIBUTION_HISTOGRAM',
    label: 'Distribuição, Mediana e Quantis',
    description: 'Apresenta mínimo, Q1, mediana, média, Q3, máximo e dispersão das unidades territoriais ou estratos observados.',
    requiredRoles: ['MEASURE'],
    warnings: ['Calculado exclusivamente sobre células numéricas de mesma variável e unidade.'],
  },
  {
    kind: 'STACKED_COMPOSITION',
    label: 'Composição e Cobertura por Chave Lógica',
    description: 'Decompõe partes mutuamente exclusivas de um mesmo universo (ex.: Q_REAL + Q_SYNTH + Q_BLOCK = 100%).',
    requiredRoles: ['DIMENSION', 'MEASURE'],
    warnings: ['Aplicável apenas a partes mutuamente exclusivas que compõem o mesmo denominador.'],
  },
  {
    kind: 'METAMATRIX_K_GRAPH',
    label: 'Metamatriz Dirigida K (20×20) e Hiperarestas H1–H5',
    description: 'Mapa dirigido completo das 400 posições (r, c) de K, destacando contratos K01–K08, assimetria (r→c ≠ c→r) e diagonal de autotransformação.',
    requiredRoles: ['DIMENSION'],
    warnings: ['A diagonal r = c representa autotransformação temporal/interna, nunca identidade trivial I_20.'],
  },
];

export const VALID_VISUALIZATION_KINDS = new Set<VisualizationKind>(
  VISUALIZATION_KINDS_CATALOG.map((v) => v.kind),
);

function mapContractTypeToValueType(
  t: string,
): AnalysisFieldDescriptor['valueType'] {
  const upper = t.toUpperCase();
  if (upper === 'NUMBER' || upper === 'INTEGER') return 'NUMBER';
  if (upper === 'BOOLEAN') return 'BOOLEAN';
  if (upper === 'DATE_ISO' || upper === 'DATE') return 'DATE';
  if (upper === 'INTERVAL') return 'INTERVAL';
  if (upper === 'ENUM') return 'ENUM';
  return 'STRING';
}

/**
 * Builds the exhaustive passive catalog of `AnalysisFieldDescriptor` covering:
 * - All 23 variable templates in `MATRIX_REQUIRED_VARIABLES` across MI01–MI20 (`EXECUTABLE`)
 * - All 93 `typedFields` in `MATRIX_TYPED_CONTRACTS` across MI01–MI20
 * - All `rowGrainKeys` and `REQUIRED_MATRIX_CONTEXT_KEYS` across MI01–MI20
 * Every descriptor has the canonical unique key:
 * `${matrixId}::${fieldId}::${definitionVersion}::${unitId ?? 'NONE'}::${grain}::${role}` (P03.2).
 */
export function buildAnalysisFieldCatalog(): AnalysisFieldDescriptor[] {
  const descriptors: AnalysisFieldDescriptor[] = [];
  const seenIds = new Set<string>();
  const defVer = CURRENT_MEASURE_DEFINITION_VERSION;

  const executableTemplateByMatrixAndVar = new Map<string, (typeof MATRIX_REQUIRED_VARIABLES)[number]>();
  for (const tpl of MATRIX_REQUIRED_VARIABLES) {
    executableTemplateByMatrixAndVar.set(`${tpl.matrix_id}::${tpl.variable_id}`, tpl);
  }

  // 1. All 23 executable templates from MATRIX_REQUIRED_VARIABLES
  for (const tpl of MATRIX_REQUIRED_VARIABLES) {
    const role: FieldRole = tpl.variable_kind === 'IDENTITY_OR_NORM' ? 'DOCUMENT' : 'MEASURE';
    const unitId = tpl.unit_id || null;
    const id = `${tpl.matrix_id}::${tpl.variable_id}::${defVer}::${unitId ?? 'NONE'}::${tpl.grain}::${role}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const matMeta = MATRICES_MI.find((m) => m.id === tpl.matrix_id);
    const allowedOps: ElementaryOperationId[] =
      role === 'DOCUMENT'
        ? ['RAW_VALUE', 'COUNT_ROWS', 'COUNT_UNIQUE_ENTITIES']
        : tpl.variable_kind === 'DISCRETE_COUNT'
          ? ['RAW_VALUE', 'COUNT_ROWS', 'COUNT_UNIQUE_ENTITIES', 'SUM_ADDITIVE', 'MEAN', 'MEDIAN', 'PROPORTION', 'RATE', 'ABS_DIFF', 'REL_DIFF', 'COVERAGE_RATIO']
          : tpl.variable_kind === 'SIGNED_MONETARY_BALANCE'
            ? ['RAW_VALUE', 'COUNT_ROWS', 'SUM_ADDITIVE', 'MEAN', 'MEDIAN', 'ABS_DIFF', 'REL_DIFF', 'ECONOMIC_COST', 'ICER_NMB']
            : tpl.variable_kind === 'STOCK_FLOW_QUEUE'
              ? ['RAW_VALUE', 'COUNT_ROWS', 'MEAN', 'MEDIAN', 'ABS_DIFF', 'REL_DIFF', 'STOCK_BALANCE']
              : ['RAW_VALUE', 'COUNT_ROWS', 'MEAN', 'MEDIAN', 'PROPORTION', 'RATE', 'ABS_DIFF', 'REL_DIFF', 'COVERAGE_RATIO'];

    const nonSynth = NON_SYNTHESIZABLE_MATRICES.has(tpl.matrix_id) || !tpl.synthesizable;
    descriptors.push({
      id,
      canonicalKey: id,
      matrixId: tpl.matrix_id,
      matrixName: matMeta?.name ?? tpl.matrix_id,
      fieldId: tpl.variable_id,
      label: tpl.variable_name,
      description: `Variável operacional requerida pela dimensão ${tpl.matrix_id} (${tpl.grain}, unidade: ${tpl.unit_id}).`,
      role,
      valueType: 'NUMBER',
      unitId,
      unit: unitId,
      domain: 'R',
      grain: tpl.grain,
      definitionVersion: defVer,
      variableKind: tpl.variable_kind,
      bindingState: 'EXECUTABLE',
      datasetPriority: [...tpl.dataset_priority],
      consumedByMethods: [...tpl.formula_consumers],
      catalogOnlyReason: null,
      requiredForMatrixContract: true,
      synthesizable: !nonSynth,
      nonSynthesizableReason: nonSynth
        ? (tpl.non_synthesizable_reason ?? `Matriz ${tpl.matrix_id} não admite síntese (AUTO-14).`)
        : null,
      allowedOperations: allowedOps,
    });
  }

  // 2. All typedFields and rowGrainKeys from MATRIX_TYPED_CONTRACTS (all 20 matrices)
  const matrixContracts = getAllMatrixContracts();
  for (const contract of matrixContracts) {
    const mId = contract.id;
    const matMeta = MATRICES_MI.find((m) => m.id === mId);

    // 2a. Row grain keys as DIMENSION fields
    for (const grainKey of contract.rowGrainKeys) {
      const role: FieldRole = 'DIMENSION';
      const id = `${mId}::${grainKey}::${defVer}::NONE::${contract.grain}::${role}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const isCanonicalExecutableContext =
        (REQUIRED_MATRIX_CONTEXT_KEYS as readonly string[]).includes(grainKey) ||
        grainKey === 'territory_code' ||
        grainKey === 'period';

      descriptors.push({
        id,
        canonicalKey: id,
        matrixId: mId,
        matrixName: matMeta?.name ?? contract.name,
        fieldId: grainKey,
        label: `Chave de grão: ${grainKey} (${mId})`,
        description: `Dimensão estrutural do grão canônico (${contract.grain}) da matriz ${mId}.`,
        role,
        valueType: 'STRING',
        unitId: null,
        unit: null,
        domain: 'STRING',
        grain: contract.grain,
        definitionVersion: defVer,
        bindingState: isCanonicalExecutableContext ? 'EXECUTABLE' : 'CATALOG_ONLY',
        datasetPriority: [],
        consumedByMethods: [],
        catalogOnlyReason: isCanonicalExecutableContext
          ? null
          : `Chave de grão contratual '${grainKey}' da matriz ${mId} depende de vínculo específico da fonte.`,
        requiredForMatrixContract: true,
        synthesizable: false,
        nonSynthesizableReason: 'Chave estrutural de grão/identidade nunca é sintetizada.',
        allowedOperations: ['RAW_VALUE', 'COUNT_ROWS', 'COUNT_UNIQUE_ENTITIES'],
      });
    }

    // 2b. All 93 typedFields across MI01–MI20
    for (const tf of contract.typedFields) {
      const role: FieldRole =
        tf.type === 'currency' || tf.type === 'ratio'
          ? 'MEASURE'
          : tf.id.endsWith('_id') || tf.id.endsWith('_code') || tf.id === 'territory_code' || tf.id === 'period'
            ? 'DIMENSION'
            : tf.id.includes('hash') || tf.id.includes('citation') || tf.id.includes('norm') || tf.id.includes('doi')
              ? 'DOCUMENT'
              : 'CONTEXT';
      const unitId = tf.unit || null;
      const id = `${mId}::${tf.id}::${defVer}::${unitId ?? 'NONE'}::${contract.grain}::${role}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const hasDirectTemplate = executableTemplateByMatrixAndVar.has(`${mId}::${tf.id}`);
      const matrixTemplates = MATRIX_REQUIRED_VARIABLES.filter((t) => t.matrix_id === mId);
      const dsPriority = Array.from(new Set(matrixTemplates.flatMap((t) => t.dataset_priority)));
      const bindingState: FieldBindingState = hasDirectTemplate ? 'EXECUTABLE' : 'CATALOG_ONLY';

      descriptors.push({
        id,
        canonicalKey: id,
        matrixId: mId,
        matrixName: matMeta?.name ?? contract.name,
        fieldId: tf.id,
        label: `${tf.id} — ${tf.label}`,
        description: tf.label,
        role,
        valueType: mapContractTypeToValueType(tf.type),
        unitId,
        unit: unitId,
        domain: tf.type,
        grain: contract.grain,
        definitionVersion: defVer,
        bindingState,
        datasetPriority: dsPriority,
        consumedByMethods: [],
        catalogOnlyReason:
          bindingState === 'CATALOG_ONLY'
            ? `Campo contratual '${tf.id}' da matriz ${mId} está catalogado em MATRIX_TYPED_CONTRACTS sem conector primário automático.`
            : null,
        requiredForMatrixContract: !tf.nullable || tf.indispensable,
        synthesizable: !NON_SYNTHESIZABLE_MATRICES.has(mId) && role === 'MEASURE',
        nonSynthesizableReason: NON_SYNTHESIZABLE_MATRICES.has(mId)
          ? `Matriz ${mId} não admite síntese (AUTO-14).`
          : role !== 'MEASURE'
            ? 'Campo dimensional/contextual/documental não sintetizável.'
            : null,
        allowedOperations:
          role === 'MEASURE'
            ? ['RAW_VALUE', 'COUNT_ROWS', 'MEAN', 'MEDIAN', 'ABS_DIFF', 'REL_DIFF']
            : ['RAW_VALUE', 'COUNT_ROWS', 'COUNT_UNIQUE_ENTITIES'],
      });
    }
  }

  return descriptors;
}

/**
 * Builds the passive unified `AnalysisCatalogBundle` (`GET /api/analysis/catalog` — P04).
 * Pure read-only metadata snapshot: zero network I/O, zero Gemini calls, zero task creation.
 */
export function buildAnalysisCatalogBundle(options?: {
  corpusSnapshotHash?: string | null;
}): AnalysisCatalogBundle {
  const fields = buildAnalysisFieldCatalog();
  const matrixContractsById = new Map(getAllMatrixContracts().map((c) => [c.id, c]));
  const profileContractsById = new Map(getAllProfileContracts().map((c) => [c.id, c]));
  const terrStats = territoryCatalog.getStats();
  const methodCatalog = getScientificMethodCatalog();

  const matrices = MATRICES_MI.map((m) => {
    const typedContract = matrixContractsById.get(m.id as MatrixId)!;
    const mFields = fields.filter((f) => f.matrixId === m.id);
    const execCount = mFields.filter((f) => f.bindingState === 'EXECUTABLE').length;
    const catOnlyCount = mFields.filter((f) => f.bindingState !== 'EXECUTABLE').length;
    return {
      ...m,
      typedContract,
      fieldsCount: mFields.length,
      executableFieldsCount: execCount,
      catalogOnlyFieldsCount: catOnlyCount,
    };
  });

  const profiles = PROFILES_MIS.map((p) => ({
    ...p,
    typedContract: profileContractsById.get(p.id as ProfileId)!,
  }));

  const schemes: TerritoryScheme[] = [
    'IBGE_BR',
    'IBGE_REGIAO',
    'IBGE_UF',
    'IBGE_MUN7',
    'IBGE_MUN6',
    'IBGE_RG_IMEDIATA',
    'IBGE_RG_INTERMEDIARIA',
    'MS_MACRORREGIAO',
    'MS_CIR',
    'CNES_ESTAB',
    'DF_RA',
  ];
  const types: TerritoryType[] = [
    'BRASIL',
    'GRANDE_REGIAO',
    'UF',
    'DISTRITO_FEDERAL',
    'MACRORREGIAO_SAUDE',
    'REGIAO_SAUDE',
    'REGIAO_INTERMEDIARIA',
    'REGIAO_IMEDIATA',
    'MUNICIPIO',
    'ESTABELECIMENTO',
    'REGIAO_ADMINISTRATIVA_DF',
  ];

  const catalogVersion = `MISUS-CAT-1.0::${terrStats.catalogVersion}:N=${terrStats.totalTerritories}::F=${fields.length}`;

  return {
    catalogVersion,
    corpusSnapshotHash: options?.corpusSnapshotHash ?? null,
    generatedAt: new Date().toISOString(),
    purposes: PURPOSE_CATALOG,
    matrices,
    profiles,
    routes: ROUTES_METAMATRIX,
    hyperedges: HYPEREDGES_H,
    interfaceContractsK: INTERFACE_CONTRACTS_K,
    territoriesSummary: {
      catalogVersion: `${terrStats.catalogVersion}:N=${terrStats.totalTerritories}`,
      totalTerritories: terrStats.totalTerritories,
      byType: terrStats.byType,
      schemes,
      types,
      fullNationalMunicipalitiesLoaded: terrStats.fullNationalMunicipalitiesLoaded,
    },
    datasets: OFFICIAL_DATASET_CATALOG,
    candidateSources: CANDIDATE_SUS_SOURCES,
    candidateInstitutions: CANDIDATE_INSTITUTIONS,
    fields,
    scientificMethods: methodCatalog.methods,
    transformationRoutines: TRANSFORMATION_ROUTINES_TR.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.rule,
      formula: r.rule,
    })),
    elementaryOperations: ELEMENTARY_OPERATIONS_CATALOG,
    visualizationKinds: VISUALIZATION_KINDS_CATALOG,
  };
}

export interface FacetValueItem {
  id: string;
  label: string;
  subtitle?: string;
  matrixId?: string;
  role?: string;
  bindingState?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Passive cursor-paginated facet/dimension values endpoint (`GET /api/analysis/facets` — P04).
 * Rejects unknown facet/field keys or restricted individual data fail-closed.
 */
export function getAnalysisFacetPage(params: {
  facetKey: string;
  matrixId?: string;
  q?: string;
  cursor?: string | null;
  limit?: number;
}): CatalogPage<FacetValueItem> {
  const facetKey = (params.facetKey ?? '').trim();
  if (!facetKey) {
    throw new Error("Parâmetro 'facetKey' obrigatório para consulta paginada de facetas.");
  }
  if (/cpf|cns|paciente_individual|prontuario_nominal/i.test(facetKey)) {
    throw new Error(
      `Faceta '${facetKey}' bloqueada (RESTRICTED): microdados nominais/individuais não são expostos.`,
    );
  }

  const matrixFilter = params.matrixId?.trim() || '';
  if (matrixFilter && !(MATRIX_IDS as readonly string[]).includes(matrixFilter)) {
    throw new Error(`Matriz '${matrixFilter}' inválida na consulta de facetas.`);
  }

  const allFields = buildAnalysisFieldCatalog();
  const limit = Math.min(200, Math.max(1, params.limit ?? 50));
  const qClean = (params.q ?? '').trim().toLowerCase();

  let rawItems: FacetValueItem[] = [];

  if (facetKey === 'territory') {
    const terrs = territoryCatalog.searchAllMatching({ q: qClean || undefined });
    rawItems = terrs.map((t) => ({
      id: t.territory_id,
      label: `${t.name} (${t.official_code})`,
      subtitle: `${t.type} · ${t.scheme}`,
      metadata: {
        officialCode: t.official_code,
        type: t.type,
        scheme: t.scheme,
        ufSigla: t.uf_sigla ?? null,
      },
    }));
  } else if (facetKey === 'period') {
    const periods = [
      { id: '2025-Q1', label: '1º trimestre de 2025 (2025-Q1)', subtitle: 'Trimestral' },
      { id: '2024', label: 'Exercício anual de 2024', subtitle: 'Anual' },
      { id: '2024-B6', label: '6º bimestre fiscal de 2024 (RREO/SIOPS)', subtitle: 'Bimestral' },
      { id: '2024-12', label: 'Dezembro de 2024 (2024-12)', subtitle: 'Mensal' },
      { id: '2023', label: 'Exercício anual de 2023', subtitle: 'Anual' },
      { id: '2022', label: 'Exercício anual de 2022', subtitle: 'Anual' },
      { id: '2022-2024', label: 'Intervalo plurianual 2022 a 2024', subtitle: 'Série histórica' },
      { id: 'LATEST_OFFICIAL', label: 'Última competência oficial comum verificada localmente', subtitle: 'Resolução estrita por metadados' },
    ];
    rawItems = periods;
  } else if (facetKey === 'stratum') {
    rawItems = [
      { id: 'DEFAULT', label: 'Total do recorte territorial (sem subestrato adicional)', subtitle: 'Estrato padrão' },
      { id: 'URBANO', label: 'Estrato Urbano', subtitle: 'Situação de domicílio' },
      { id: 'RURAL', label: 'Estrato Rural', subtitle: 'Situação de domicílio' },
      { id: 'FAIXA_ETARIA_IDOSO_60MAIS', label: 'População idosa (60 anos ou mais)', subtitle: 'Ciclo de vida' },
      { id: 'MATERNO_INFANTIL', label: 'Rede Materno-Infantil / Rede Alyne', subtitle: 'Linha de cuidado prioritária' },
      { id: 'VULNERABILIDADE_ALTA', label: 'Estrato de alta vulnerabilidade socioepidemiológica (AX03)', subtitle: 'Monitoramento de equidade' },
    ];
  } else if (facetKey === 'matrix') {
    rawItems = MATRICES_MI.map((m) => ({
      id: m.id,
      label: `${m.id} — ${m.name}`,
      subtitle: m.grain,
      matrixId: m.id,
    }));
  } else if (facetKey === 'profile') {
    rawItems = PROFILES_MIS.map((p) => ({
      id: p.id,
      label: `${p.id} — ${p.name}`,
      subtitle: `Rota padrão: ${getProfileContract(p.id as ProfileId)?.defaultRouteId ?? 'R-A'}`,
    }));
  } else if (facetKey === 'route') {
    rawItems = ROUTES_METAMATRIX.map((r) => ({
      id: r.id,
      label: `${r.id} — ${r.flow}`,
      subtitle: r.matrices.join(' → '),
    }));
  } else if (facetKey === 'dataset') {
    rawItems = OFFICIAL_DATASET_CATALOG.filter(
      (ds) => !matrixFilter || ds.target_matrices.includes(matrixFilter as MatrixId),
    ).map((ds) => ({
      id: ds.dataset_id,
      label: `${ds.dataset_id} — ${ds.title}`,
      subtitle: `${ds.organ} · ${ds.adapter_status}`,
      metadata: { organ: ds.organ, adapterStatus: ds.adapter_status, periodicity: ds.periodicity },
    }));
  } else if (facetKey === 'source') {
    rawItems = CANDIDATE_SUS_SOURCES.map((s) => ({
      id: s.id,
      label: `${s.name} (${s.institution})`,
      subtitle: `${s.domain} · ${s.accessType}`,
    }));
  } else if (facetKey === 'institution') {
    rawItems = CANDIDATE_INSTITUTIONS.map((inst) => ({
      id: inst.id,
      label: `${inst.acronym} — ${inst.name}`,
      subtitle: inst.roleDescription,
    }));
  } else if (facetKey === 'method') {
    rawItems = getScientificMethodCatalog().methods.map((m) => ({
      id: m.methodId,
      label: `${m.methodId} — ${m.name}`,
      subtitle: `${m.domain} · ${m.maturity}`,
    }));
  } else if (facetKey === 'field' || facetKey === 'fields') {
    rawItems = allFields
      .filter((f) => !matrixFilter || f.matrixId === matrixFilter)
      .map((f) => ({
        id: f.id,
        label: `${f.matrixId}/${f.fieldId} — ${f.label}`,
        subtitle: `${f.role} · ${f.bindingState} · ${f.unitId ?? 'sem unidade'}`,
        matrixId: f.matrixId,
        role: f.role,
        bindingState: f.bindingState,
      }));
  } else {
    // Check if facetKey matches a specific fieldId or descriptor id in AnalysisFieldDescriptor[]
    const matchingFields = allFields.filter(
      (f) =>
        (f.fieldId === facetKey || f.id === facetKey) &&
        (!matrixFilter || f.matrixId === matrixFilter),
    );
    if (matchingFields.length === 0) {
      throw new Error(
        `Faceta ou campo '${facetKey}' não reconhecido no catálogo canônico de campos analíticos.`,
      );
    }
    rawItems = matchingFields.map((f) => ({
      id: f.id,
      label: `${f.matrixId} · ${f.label}`,
      subtitle: `Grão: ${f.grain} · Unidade: ${f.unitId ?? 'N/A'} · Estado: ${f.bindingState}`,
      matrixId: f.matrixId,
      role: f.role,
      bindingState: f.bindingState,
    }));
  }

  if (qClean) {
    rawItems = rawItems.filter((item) =>
      `${item.id} ${item.label} ${item.subtitle ?? ''}`.toLowerCase().includes(qClean),
    );
  }

  rawItems.sort((a, b) => a.id.localeCompare(b.id, 'pt-BR'));

  const catalogVersion = `FACET-1.0::${facetKey}::${matrixFilter || 'ALL'}::N=${rawItems.length}`;
  const filterSignature = `${facetKey}|${matrixFilter}|${qClean}`;

  let offset = 0;
  if (params.cursor && params.cursor.trim().length > 0) {
    let decoded: { sig?: string; ver?: string; off?: number } | null = null;
    try {
      decoded = JSON.parse(Buffer.from(params.cursor.trim(), 'base64url').toString('utf8')) as {
        sig?: string;
        ver?: string;
        off?: number;
      };
    } catch {
      throw new Error('Cursor de paginação de faceta malformado ou inválido.');
    }
    if (
      !decoded ||
      decoded.sig !== filterSignature ||
      decoded.ver !== catalogVersion ||
      typeof decoded.off !== 'number' ||
      !Number.isInteger(decoded.off) ||
      decoded.off < 0
    ) {
      throw new Error('Cursor de paginação de faceta inválido ou desatualizado para o filtro atual.');
    }
    offset = decoded.off;
  }

  const items = rawItems.slice(offset, offset + limit);
  const nextOffset = offset + items.length;
  const hasMore = nextOffset < rawItems.length;
  const encodeCursor = (off: number): string =>
    Buffer.from(JSON.stringify({ sig: filterSignature, ver: catalogVersion, off }), 'utf8').toString('base64url');

  return {
    items,
    totalAvailable: rawItems.length,
    returnedCount: items.length,
    nextCursor: hasMore ? encodeCursor(nextOffset) : null,
    prevCursor: offset > 0 ? encodeCursor(Math.max(0, offset - limit)) : null,
    hasMore,
    truncated: false,
    catalogVersion,
    filterEcho: {
      facetKey,
      matrixId: matrixFilter || null,
      q: qClean || null,
      limit,
    },
  };
}

/**
 * Expands a period range (e.g. `2022` to `2024` ANNUAL) or list of period strings into
 * canonical `PeriodNormalization[]` without silent fallback to `2024` (P05).
 */
export function resolvePeriodsFromScopeSelection(
  scope: AnalysisSelectionV1['scope'],
  candidateDatasetsOrTerritories?: string[] | Territory[],
): PeriodNormalization[] {
  const candidateDatasets: string[] = Array.isArray(candidateDatasetsOrTerritories) &&
    candidateDatasetsOrTerritories.length > 0 &&
    typeof candidateDatasetsOrTerritories[0] === 'string'
      ? (candidateDatasetsOrTerritories as string[])
      : OFFICIAL_DATASET_CATALOG.map((d) => d.dataset_id);
  const mode = scope.periodSelectionMode;
  if (mode === 'LATEST_OFFICIAL') {
    return [resolveLatestVerifiedPeriodFromMetadata(candidateDatasets, OFFICIAL_DATASET_CATALOG)];
  }
  if (mode === 'RANGE') {
    if (!scope.periodRange || !scope.periodRange.from || !scope.periodRange.to) {
      throw new Error("Modo de período 'RANGE' exige 'periodRange.from' e 'periodRange.to' explícitos.");
    }
    const yFrom = Number(scope.periodRange.from);
    const yTo = Number(scope.periodRange.to);
    if (!Number.isInteger(yFrom) || !Number.isInteger(yTo) || yTo < yFrom || yTo - yFrom > 30) {
      throw new Error(
        `Intervalo temporal inválido (${scope.periodRange.from}..${scope.periodRange.to}); informe anos inteiros válidos com fim >= início.`,
      );
    }
    const norms: PeriodNormalization[] = [];
    for (let y = yFrom; y <= yTo; y++) {
      norms.push(normalizePeriodInterval(String(y)));
    }
    return norms;
  }

  if (!Array.isArray(scope.periods) || scope.periods.length === 0) {
    throw new Error('Seleção de período obrigatória: informe pelo menos uma competência ou período válido.');
  }
  if (mode === 'SINGLE' && scope.periods.length !== 1) {
    throw new Error("Modo de período 'SINGLE' exige exatamente 1 período selecionado.");
  }

  const seen = new Set<string>();
  const norms: PeriodNormalization[] = [];
  for (const raw of scope.periods) {
    if (typeof raw !== 'string' || !raw.trim()) {
      throw new Error('Período vazio ou inválido na lista de competências.');
    }
    const trimmed = raw.trim();
    const norm =
      trimmed.toUpperCase() === 'LATEST_OFFICIAL'
        ? resolveLatestVerifiedPeriodFromMetadata(candidateDatasets, OFFICIAL_DATASET_CATALOG)
        : normalizePeriodInterval(trimmed);
    if (!seen.has(norm.canonical_period)) {
      seen.add(norm.canonical_period);
      norms.push(norm);
    }
  }
  return norms;
}

/**
 * Resolves explicit territories from `AnalysisScopeSelection` without silent fallback to `BR` (P05).
 */
export function resolveTerritoriesFromScopeSelection(scope: AnalysisSelectionV1['scope']): Territory[] {
  const mode = scope.territorySelectionMode;
  if (mode === 'ALL_OF_TYPE_AND_FILTER') {
    const filter = scope.territoryFilter;
    if (!filter || (!filter.type && !filter.ufCode && !filter.parentId && !filter.query)) {
      throw new Error(
        "Modo 'ALL_OF_TYPE_AND_FILTER' exige 'territoryFilter' explícito (tipo, UF, pai ou busca).",
      );
    }
    const matched = territoryCatalog.searchAllMatching({
      type: filter.type ?? 'ALL',
      ufCode: filter.ufCode,
      parentId: filter.parentId,
      q: filter.query,
      competenceDate: filter.competenceDate,
    });
    if (matched.length === 0) {
      throw new Error('Nenhum território do catálogo oficial corresponde ao filtro informado.');
    }
    return matched;
  }

  if (!Array.isArray(scope.territoryIds) || scope.territoryIds.length === 0) {
    throw new Error('Seleção de território obrigatória: informe pelo menos um territoryId oficial.');
  }
  if (mode === 'SINGLE' && scope.territoryIds.length !== 1) {
    throw new Error("Modo territorial 'SINGLE' exige exatamente 1 território selecionado.");
  }

  const seen = new Set<string>();
  const resolved: Territory[] = [];
  for (const tid of scope.territoryIds) {
    if (typeof tid !== 'string' || !tid.trim()) {
      throw new Error('territoryId inválido ou vazio na seleção.');
    }
    const terr = territoryCatalog.requireTerritory(tid.trim());
    if (!seen.has(terr.territory_id)) {
      seen.add(terr.territory_id);
      resolved.push(terr);
    }
  }
  return resolved;
}

/**
 * Validates and normalizes an incoming `AnalysisSelectionV1` payload fail-closed without silent coercion (P03.4, P05).
 */
export function validateAnalysisSelectionV1(raw: unknown): {
  valid: boolean;
  selection: AnalysisSelectionV1 | null;
  errors: string[];
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, selection: null, errors: ['Payload de seleção analítica ausente ou não é um objeto.'] };
  }
  const s = raw as Record<string, unknown>;

  if (s.schemaVersion !== 'ANALYSIS-SELECTION-1.0') {
    errors.push(`schemaVersion inválido: esperado 'ANALYSIS-SELECTION-1.0', recebido '${String(s.schemaVersion)}'.`);
  }
  if (typeof s.includeMaterialDependencies !== 'boolean') {
    errors.push("Campo booleano 'includeMaterialDependencies' deve ser boolean estrito (sem coerção).");
  }
  if (typeof s.omega0Only !== 'boolean') {
    errors.push("Campo booleano 'omega0Only' deve ser boolean estrito (sem coerção).");
  }
  if (typeof s.purpose !== 'string' || !VALID_PURPOSE_IDS.has(s.purpose as AnalysisPurpose)) {
    errors.push(`Finalidade institucional 'purpose' inválida: '${String(s.purpose)}'.`);
  }
  if (
    s.dataAccess !== 'LOCAL_SNAPSHOT' &&
    s.dataAccess !== 'AUTHORIZED_REFRESH'
  ) {
    errors.push(`Modo de acesso 'dataAccess' inválido: '${String(s.dataAccess)}'.`);
  }
  let canonicalPolicy = MISUS_ANALYSIS_POLICY;
  try {
    canonicalPolicy = normalizeAnalysisPolicy(s.orchestrationPolicy);
  } catch (err: unknown) {
    errors.push(
      err instanceof Error ? err.message : `Política 'orchestrationPolicy' inválida: '${String(s.orchestrationPolicy)}'.`,
    );
  }
  if (typeof s.seed !== 'number' || !Number.isSafeInteger(s.seed)) {
    errors.push("Campo 'seed' deve ser inteiro seguro.");
  }

  // Validate arrays of IDs
  const profileIds: ProfileId[] = [];
  if (!Array.isArray(s.profileIds)) {
    errors.push("Campo 'profileIds' deve ser um array.");
  } else {
    for (const pid of s.profileIds) {
      if (typeof pid !== 'string' || !(PROFILE_IDS as readonly string[]).includes(pid)) {
        errors.push(`Perfil analítico desconhecido em profileIds: '${String(pid)}'.`);
      } else if (!profileIds.includes(pid as ProfileId)) {
        profileIds.push(pid as ProfileId);
      }
    }
  }

  const routeIds: RouteId[] = [];
  if (!Array.isArray(s.routeIds)) {
    errors.push("Campo 'routeIds' deve ser um array.");
  } else {
    for (const rid of s.routeIds) {
      if (typeof rid !== 'string' || !(ROUTE_IDS as readonly string[]).includes(rid)) {
        errors.push(`Rota metamatricial desconhecida em routeIds: '${String(rid)}'.`);
      } else if (!routeIds.includes(rid as RouteId)) {
        routeIds.push(rid as RouteId);
      }
    }
  }

  const matrixIds: MatrixId[] = [];
  if (!Array.isArray(s.matrixIds)) {
    errors.push("Campo 'matrixIds' deve ser um array.");
  } else {
    for (const mid of s.matrixIds) {
      if (typeof mid !== 'string' || !(MATRIX_IDS as readonly string[]).includes(mid)) {
        errors.push(`Matriz desconhecida em matrixIds: '${String(mid)}'.`);
      } else if (!matrixIds.includes(mid as MatrixId)) {
        matrixIds.push(mid as MatrixId);
      }
    }
  }

  if (profileIds.length === 0 && routeIds.length === 0 && matrixIds.length === 0) {
    errors.push('Selecione pelo menos 1 matriz (MI01–MI20), 1 perfil (MIS-01–MIS-16) ou 1 rota (R-A–R-T).');
  }

  const validDatasetIds = new Set(OFFICIAL_DATASET_CATALOG.map((d) => d.dataset_id));
  const datasetIds: string[] = [];
  if (Array.isArray(s.datasetIds)) {
    for (const did of s.datasetIds) {
      if (typeof did !== 'string' || !validDatasetIds.has(did)) {
        errors.push(`Dataset oficial desconhecido em datasetIds: '${String(did)}'.`);
      } else if (!datasetIds.includes(did)) {
        datasetIds.push(did);
      }
    }
  }

  const validSourceIds = new Set(CANDIDATE_SUS_SOURCES.map((src) => src.id));
  const sourceIds: string[] = [];
  if (Array.isArray(s.sourceIds)) {
    for (const sid of s.sourceIds) {
      if (typeof sid !== 'string' || !validSourceIds.has(sid)) {
        errors.push(`Fonte candidata desconhecida em sourceIds: '${String(sid)}'.`);
      } else if (!sourceIds.includes(sid)) {
        sourceIds.push(sid);
      }
    }
  }

  const validInstitutionIds = new Set(CANDIDATE_INSTITUTIONS.map((i) => i.id));
  const institutionIds: string[] = [];
  if (Array.isArray(s.institutionIds)) {
    for (const iid of s.institutionIds) {
      if (typeof iid !== 'string' || !validInstitutionIds.has(iid)) {
        errors.push(`Instituição desconhecida em institutionIds: '${String(iid)}'.`);
      } else if (!institutionIds.includes(iid)) {
        institutionIds.push(iid);
      }
    }
  }

  const allFieldCatalog = buildAnalysisFieldCatalog();
  const validFieldIds = new Set<string>();
  for (const f of allFieldCatalog) {
    validFieldIds.add(f.id);
    validFieldIds.add(f.fieldId);
    validFieldIds.add(`${f.matrixId}::${f.fieldId}`);
  }
  validFieldIds.add('territory_id');
  validFieldIds.add('variable_id');

  const checkFieldArray = (arr: unknown, label: string): string[] => {
    if (arr === undefined) return [];
    if (!Array.isArray(arr)) {
      errors.push(`Campo '${label}' deve ser um array.`);
      return [];
    }
    const out: string[] = [];
    for (const fid of arr) {
      if (typeof fid !== 'string' || !validFieldIds.has(fid)) {
        errors.push(`Campo analítico desconhecido em ${label}: '${String(fid)}'.`);
      } else if (!out.includes(fid)) {
        out.push(fid);
      }
    }
    return out;
  };

  const selectedFieldIds = checkFieldArray(s.selectedFieldIds, 'selectedFieldIds');
  const rowDimensionIds = checkFieldArray(s.rowDimensionIds, 'rowDimensionIds');
  const colDimensionIds = checkFieldArray(s.colDimensionIds, 'colDimensionIds');
  const measureFieldIds = checkFieldArray(s.measureFieldIds, 'measureFieldIds');

  const validMethodIds = new Set(getScientificMethodCatalog().methods.map((m) => m.methodId));
  const scientificMethodIds: string[] = [];
  if (Array.isArray(s.scientificMethodIds)) {
    for (const mid of s.scientificMethodIds) {
      if (typeof mid !== 'string' || !validMethodIds.has(mid)) {
        errors.push(`Método científico desconhecido em scientificMethodIds: '${String(mid)}'.`);
      } else if (!scientificMethodIds.includes(mid)) {
        scientificMethodIds.push(mid);
      }
    }
  }

  const validRoutineIds = new Set(TRANSFORMATION_ROUTINES_TR.map((r) => r.id));
  const transformationRoutineIds: string[] = [];
  if (Array.isArray(s.transformationRoutineIds)) {
    for (const tid of s.transformationRoutineIds) {
      if (typeof tid !== 'string' || !validRoutineIds.has(tid)) {
        errors.push(`Rotina de transformação desconhecida em transformationRoutineIds: '${String(tid)}'.`);
      } else if (!transformationRoutineIds.includes(tid)) {
        transformationRoutineIds.push(tid);
      }
    }
  }

  const elementaryOperations: ElementaryOperationSpec[] = [];
  if (Array.isArray(s.elementaryOperations)) {
    for (const op of s.elementaryOperations) {
      if (!op || typeof op !== 'object') {
        errors.push('Item inválido em elementaryOperations.');
        continue;
      }
      const opRec = op as ElementaryOperationSpec;
      if (!VALID_ELEMENTARY_OPERATION_IDS.has(opRec.id)) {
        errors.push(`Operação elementar desconhecida: '${String(opRec.id)}'.`);
      } else {
        elementaryOperations.push(opRec);
      }
    }
  }

  const visualizationSpecs: AnalysisSelectionV1['visualizationSpecs'] = [];
  if (Array.isArray(s.visualizationSpecs)) {
    for (const vs of s.visualizationSpecs) {
      if (!vs || typeof vs !== 'object') {
        errors.push('Item inválido em visualizationSpecs.');
        continue;
      }
      const vRec = vs as AnalysisSelectionV1['visualizationSpecs'][number];
      if (!VALID_VISUALIZATION_KINDS.has(vRec.kind)) {
        errors.push(`Tipo de visualização desconhecido: '${String(vRec.kind)}'.`);
      } else {
        visualizationSpecs.push(vRec);
      }
    }
  }

  if (!s.scope || typeof s.scope !== 'object' || Array.isArray(s.scope)) {
    errors.push("Objeto 'scope' é obrigatório em AnalysisSelectionV1.");
  } else {
    const scopeCheck = s.scope as Partial<AnalysisSelectionV1['scope']>;
    const terrMode = scopeCheck.territorySelectionMode ?? 'SINGLE';
    if (
      terrMode !== 'ALL_OF_TYPE_AND_FILTER' &&
      (!Array.isArray(scopeCheck.territoryIds) ||
        scopeCheck.territoryIds.map((t) => String(t).trim()).filter(Boolean).length === 0)
    ) {
      errors.push('Selecione explicitamente ao menos um território válido em scope.territoryIds.');
    }
    const perMode = scopeCheck.periodSelectionMode ?? 'SINGLE';
    if (perMode === 'RANGE') {
      if (
        !scopeCheck.periodRange ||
        !scopeCheck.periodRange.from ||
        !scopeCheck.periodRange.to
      ) {
        errors.push('Intervalo de período inválido: informe periodRange.from e periodRange.to.');
      }
    } else if (
      perMode !== 'LATEST_OFFICIAL' &&
      (!Array.isArray(scopeCheck.periods) ||
        scopeCheck.periods.map((p) => String(p).trim()).filter(Boolean).length === 0)
    ) {
      errors.push('Selecione explicitamente ao menos um período/competência válido em scope.periods.');
    }
  }

  if (errors.length > 0) {
    return { valid: false, selection: null, errors };
  }

  const scopeRaw = s.scope as AnalysisSelectionV1['scope'];
  const normalized: AnalysisSelectionV1 = {
    schemaVersion: 'ANALYSIS-SELECTION-1.0',
    selectionId:
      typeof s.selectionId === 'string' && s.selectionId.trim()
        ? s.selectionId.trim()
        : `SEL-${Date.now()}`,
    createdAt:
      typeof s.createdAt === 'string' && s.createdAt.trim()
        ? s.createdAt.trim()
        : new Date().toISOString(),
    title: typeof s.title === 'string' ? s.title : undefined,
    purpose: s.purpose as AnalysisPurpose,
    profileIds,
    routeIds,
    matrixIds,
    includeMaterialDependencies: s.includeMaterialDependencies as boolean,
    scope: {
      territoryScheme: scopeRaw.territoryScheme ?? 'MULTI_SCHEME',
      territorySelectionMode: scopeRaw.territorySelectionMode ?? 'SINGLE',
      territoryIds: Array.isArray(scopeRaw.territoryIds) ? scopeRaw.territoryIds.map(String) : [],
      territoryFilter: scopeRaw.territoryFilter,
      periodSelectionMode: scopeRaw.periodSelectionMode ?? 'SINGLE',
      periods: Array.isArray(scopeRaw.periods) ? scopeRaw.periods.map(String) : [],
      periodRange: scopeRaw.periodRange,
      strata:
        Array.isArray(scopeRaw.strata) && scopeRaw.strata.length > 0
          ? scopeRaw.strata.map(String)
          : ['DEFAULT'],
      facetFilters: Array.isArray(scopeRaw.facetFilters) ? scopeRaw.facetFilters : [],
    },
    datasetSelectionMode:
      s.datasetSelectionMode === 'EXPLICIT_SUBSET' || s.datasetSelectionMode === 'ALL_COMPATIBLE'
        ? s.datasetSelectionMode
        : 'AUTO_PRIORITY',
    datasetIds,
    sourceIds,
    institutionIds,
    selectedFieldIds,
    rowDimensionIds,
    colDimensionIds,
    measureFieldIds,
    elementaryOperations,
    scientificMethodIds,
    transformationRoutineIds,
    visualizationSpecs,
    dataAccess: s.dataAccess as AnalysisSelectionV1['dataAccess'],
    orchestrationPolicy: canonicalPolicy,
    omega0Only: s.omega0Only as boolean,
    seed: s.seed as number,
    question: typeof s.question === 'string' ? s.question : undefined,
    useGemini: typeof s.useGemini === 'boolean' ? s.useGemini : undefined,
    enableSearchGrounding: typeof s.enableSearchGrounding === 'boolean' ? s.enableSearchGrounding : undefined,
    hyperedgeIds: Array.isArray(s.hyperedgeIds) ? (s.hyperedgeIds as HyperedgeId[]) : undefined,
    bridgeWeights: Array.isArray(s.bridgeWeights) ? (s.bridgeWeights as BridgeWeightEntry[]) : undefined,
    allowPeriodBridge: typeof s.allowPeriodBridge === 'boolean' ? s.allowPeriodBridge : undefined,
    allowTerritoryBridge: typeof s.allowTerritoryBridge === 'boolean' ? s.allowTerritoryBridge : undefined,
  };

  return { valid: true, selection: normalized, errors: [] };
}

/**
 * Pure passive plan preview `PLAN(selection, catalogSnapshot)` (`POST /api/analysis/plan` — P05).
 * Executes zero external fetches, zero Gemini calls, and creates zero tasks.
 */
export function buildAnalysisPlanPreview(
  rawSelection: unknown,
  options?: {
    corpusSnapshotHash?: string | null;
    unconfirmedSuggestedMatrices?: MatrixId[];
  },
): AnalysisPlanPreview {
  const validation = validateAnalysisSelectionV1(rawSelection);
  if (!validation.valid || !validation.selection) {
    throw new Error(`Seleção analítica inválida (fail-closed): ${validation.errors.join(' ')}`);
  }
  const sel = validation.selection;
  const blockers: string[] = [];
  const warnings: string[] = [];

  // 1. Validate profile coexistence (e.g. MIS-11 vs MIS-12 non-fusion rule)
  const nonFusablePairsDetected: Array<{ left: ProfileId; right: ProfileId; reason: string }> = [];
  const profileErrors: string[] = [];
  for (let i = 0; i < sel.profileIds.length; i++) {
    const pA = sel.profileIds[i];
    const others = sel.profileIds.filter((_, idx) => idx !== i);
    const pCheck = validateProfileContract({
      profileId: pA,
      fusedWithProfileIds: others,
    });
    if (!pCheck.valid) {
      for (const errMsg of pCheck.blockers) {
        const otherId = others.find((o) => errMsg.includes(o)) ?? others[0];
        if (
          otherId &&
          !nonFusablePairsDetected.some(
            (pair) =>
              (pair.left === pA && pair.right === otherId) ||
              (pair.left === otherId && pair.right === pA),
          )
        ) {
          nonFusablePairsDetected.push({
            left: pA,
            right: otherId,
            reason: errMsg,
          });
        }
        if (!profileErrors.includes(errMsg)) {
          profileErrors.push(errMsg);
          blockers.push(errMsg);
        }
      }
    }
  }

  // 2. Separate M_user from M_dep (MI01, MI20, route/profile/K dependencies) and M_suggest
  const userSet = new Set<MatrixId>();
  for (const m of sel.matrixIds) {
    userSet.add(m);
  }
  // If user selected profiles or routes without explicit matrixIds, derive primary matrices from selected profiles/routes
  if (userSet.size === 0) {
    for (const pid of sel.profileIds) {
      const pc = getProfileContract(pid);
      if (pc) {
        for (const m of pc.primaryMatrices) userSet.add(m);
      }
    }
    for (const rid of sel.routeIds) {
      const rSpec = ROUTES_METAMATRIX.find((r) => r.id === rid);
      if (rSpec) {
        for (const m of rSpec.matrices) {
          if ((MATRIX_IDS as readonly string[]).includes(m)) userSet.add(m as MatrixId);
        }
      }
    }
  }

  const userSelectedMatrices: MatrixId[] = (MATRIX_IDS as readonly MatrixId[]).filter((m) => userSet.has(m));
  const dependencyMatricesAdded: AnalysisPlanPreview['dependencyMatricesAdded'] = [];
  const execSet = new Set<MatrixId>(userSelectedMatrices);

  const addDependencyMatrix = (
    mId: MatrixId,
    reason: AnalysisPlanPreview['dependencyMatricesAdded'][number]['reason'],
    requiredBy: string,
  ) => {
    if (execSet.has(mId)) return;
    if (sel.includeMaterialDependencies) {
      execSet.add(mId);
      dependencyMatricesAdded.push({ matrixId: mId, reason, requiredBy });
    } else if (reason === 'MANDATORY_TRANSVERSAL_MI01' || reason === 'MANDATORY_TRANSVERSAL_MI20') {
      blockers.push(
        `Dependência transversal obrigatória '${mId}' (${reason} requerida por ${requiredBy}) está ausente da seleção e 'includeMaterialDependencies' é false.`,
      );
    } else {
      warnings.push(
        `Recorte granular ativo: matriz '${mId}' (${reason} de ${requiredBy}) omitida por escolha explícita (includeMaterialDependencies=false).`,
      );
    }
  };

  // Transversal governance matrices MI01 and MI20
  addDependencyMatrix('MI01', 'MANDATORY_TRANSVERSAL_MI01', 'Governança territorial e populacional soberana SATYA');
  addDependencyMatrix('MI20', 'MANDATORY_TRANSVERSAL_MI20', 'Trilha de auditoria e recibos criptográficos SATYA/ED16');

  // Route dependencies when routes are explicitly selected
  for (const rid of sel.routeIds) {
    const rSpec = ROUTES_METAMATRIX.find((r) => r.id === rid);
    if (rSpec) {
      for (const m of rSpec.matrices) {
        if ((MATRIX_IDS as readonly string[]).includes(m) && !userSet.has(m as MatrixId)) {
          addDependencyMatrix(m as MatrixId, 'ROUTE_DEPENDENCY', `Rota ${rid}`);
        }
      }
    }
  }

  // Profile primary matrix dependencies when both matrixIds and profileIds are provided
  for (const pid of sel.profileIds) {
    const pc = getProfileContract(pid);
    if (pc) {
      for (const m of pc.primaryMatrices) {
        if (!userSet.has(m)) {
          addDependencyMatrix(m, 'ROUTE_DEPENDENCY', `Perfil ${pid}`);
        }
      }
    }
  }

  const effectiveMatrices: MatrixId[] = (MATRIX_IDS as readonly MatrixId[]).filter((m) => execSet.has(m));
  const unconfirmedSuggestedMatrices: MatrixId[] = (options?.unconfirmedSuggestedMatrices ?? []).filter(
    (m) => !execSet.has(m),
  );

  // 3. Resolve territories and periods fail-closed
  let resolvedTerritoriesRaw: Territory[] = [];
  try {
    resolvedTerritoriesRaw = resolveTerritoriesFromScopeSelection(sel.scope);
  } catch (err: unknown) {
    blockers.push(err instanceof Error ? err.message : String(err));
  }

  const prelimDatasets = Array.from(
    new Set(
      MATRIX_REQUIRED_VARIABLES.filter((v) => execSet.has(v.matrix_id)).flatMap((v) => v.dataset_priority),
    ),
  );
  let resolvedPeriods: PeriodNormalization[] = [];
  try {
    resolvedPeriods = resolvePeriodsFromScopeSelection(
      sel.scope,
      sel.datasetIds.length > 0 ? sel.datasetIds : prelimDatasets,
    );
  } catch (err: unknown) {
    blockers.push(err instanceof Error ? err.message : String(err));
  }

  const resolvedStrata =
    sel.scope.strata && sel.scope.strata.length > 0 ? sel.scope.strata : ['DEFAULT'];

  // 4. Separate executable vs catalog-only selected fields
  const allFields = buildAnalysisFieldCatalog();
  const selectedFieldDescriptors =
    sel.selectedFieldIds.length > 0 || sel.measureFieldIds.length > 0
      ? allFields.filter(
          (f) =>
            execSet.has(f.matrixId) &&
            (sel.selectedFieldIds.includes(f.id) ||
              sel.selectedFieldIds.includes(f.fieldId) ||
              sel.selectedFieldIds.includes(`${f.matrixId}::${f.fieldId}`) ||
              sel.measureFieldIds.includes(f.id) ||
              sel.measureFieldIds.includes(f.fieldId) ||
              sel.measureFieldIds.includes(`${f.matrixId}::${f.fieldId}`)),
        )
      : allFields.filter((f) => execSet.has(f.matrixId) && f.bindingState === 'EXECUTABLE' && f.role !== 'DIMENSION');

  const executableVariableIds = Array.from(
    new Set(
      selectedFieldDescriptors
        .filter((f) => f.bindingState === 'EXECUTABLE')
        .map((f) => f.fieldId),
    ),
  );

  const catalogOnlyFields = selectedFieldDescriptors
    .filter((f) => f.bindingState !== 'EXECUTABLE')
    .map((f) => ({
      fieldId: f.fieldId,
      matrixId: f.matrixId,
      reason: `Campo '${f.fieldId}' da matriz ${f.matrixId} está catalogado no contrato tipado (${f.bindingState}), sem conector automático de ingestão primária; permanece visível como metadado contratual sem inflar cobertura executada.`,
    }));

  if (catalogOnlyFields.length > 0) {
    warnings.push(
      `${catalogOnlyFields.length} campo(s) selecionado(s) pertencem ao catálogo contratual tipado (CATALOG_ONLY) e não contam como cobertura executada.`,
    );
  }

  // 5. Compile RequiredCellSpec[] across all (M_exec × T_sel × P_sel × S_sel)
  const plannedCellSpecs: RequiredCellSpec[] =
    resolvedTerritoriesRaw.length > 0 && resolvedPeriods.length > 0
      ? compileRequiredCellSpecs({
          targetMatrices: effectiveMatrices,
          territories: resolvedTerritoriesRaw,
          periods: resolvedPeriods,
          strata: resolvedStrata,
          variableIds:
            sel.selectedFieldIds.length > 0 || sel.measureFieldIds.length > 0
              ? executableVariableIds.length > 0
                ? executableVariableIds
                : undefined
              : undefined,
        })
      : [];

  // 6. Candidate datasets
  const neededDatasetIds = new Set<string>(
    plannedCellSpecs.flatMap((s) => s.dataset_priority),
  );
  if (sel.datasetSelectionMode === 'EXPLICIT_SUBSET' && sel.datasetIds.length > 0) {
    neededDatasetIds.clear();
    for (const id of sel.datasetIds) neededDatasetIds.add(id);
  } else if (sel.datasetSelectionMode === 'ALL_COMPATIBLE') {
    for (const ds of OFFICIAL_DATASET_CATALOG) {
      if (ds.target_matrices.some((m) => execSet.has(m))) {
        neededDatasetIds.add(ds.dataset_id);
      }
    }
  }

  const candidateDatasets: AnalysisPlanPreview['candidateDatasets'] = OFFICIAL_DATASET_CATALOG.filter((ds) =>
    neededDatasetIds.has(ds.dataset_id),
  ).map((ds) => {
    const willQueryLive =
      sel.dataAccess === 'AUTHORIZED_REFRESH' &&
      ds.adapter_status === 'IMPLEMENTADO_LIVE';
    return {
      datasetId: ds.dataset_id,
      title: ds.title,
      organ: ds.organ,
      adapterStatus: ds.adapter_status,
      targetMatrices: ds.target_matrices,
      willQueryLive,
      reason: willQueryLive
        ? 'Conector oficial ao vivo autorizado para sincronização sob demanda na execução.'
        : sel.dataAccess === 'LOCAL_SNAPSHOT'
          ? 'Modo LOCAL_SNAPSHOT: leitura restrita ao armazenamento local verificado (zero requisição externa).'
          : `Fonte catalogada com status ${ds.adapter_status} (não simula acesso ao vivo).`,
    };
  });

  // 7. Enumerate all directed positions in K over M_exec × M_exec (including diagonal r === c)
  const plannedDirectedCrossings: AnalysisPlanPreview['plannedDirectedCrossings'] = [];
  for (const fromM of effectiveMatrices) {
    for (const toM of effectiveMatrices) {
      const resolved = resolveMetamatrixCell(fromM, toM);
      const gridCell = resolved.gridCell;
      const precheckStatus: AnalysisPlanPreview['plannedDirectedCrossings'][number]['precheckStatus'] =
        gridCell.status === 'SELF_TRANSFORM'
          ? 'CANDIDATE_SELF_TRANSFORM'
          : gridCell.status === 'CONTRACTED'
            ? 'CANDIDATE_CONTRACTED'
            : gridCell.status === 'TRANSVERSAL_CONTRACTED'
              ? 'CANDIDATE_TRANSVERSAL'
              : 'BLOCKED_UNCONTRACTED';
      plannedDirectedCrossings.push({
        fromMatrix: fromM,
        toMatrix: toM,
        cellKind: gridCell.status,
        contractId: gridCell.contractId ?? null,
        inScope: true,
        precheckStatus,
        reason: gridCell.description,
      });
    }
  }

  // 8. Enumerate hyperedges H1–H5
  const plannedHyperedges: AnalysisPlanPreview['plannedHyperedges'] = HYPEREDGES_H.map((h) => {
    const reqM = h.matrices as MatrixId[];
    const present = reqM.filter((m) => execSet.has(m));
    const missing = reqM.filter((m) => !execSet.has(m));
    const inScope = missing.length === 0;
    return {
      hyperedgeId: h.id,
      name: h.name,
      requiredMatrices: reqM,
      presentMatrices: present,
      missingMatrices: missing,
      inScope,
      reason: inScope
        ? `Todas as matrizes requeridas (${reqM.join(', ')}) estão em escopo para verificação conjunta.`
        : `Hiperaresta fora de escopo completo: faltam ${missing.join(', ')}.`,
    };
  });

  // 9. Elementary operations pre-check
  const opsToPreview: ElementaryOperationSpec[] =
    sel.elementaryOperations.length > 0
      ? sel.elementaryOperations
      : [
          {
            id: 'RAW_VALUE',
            label: 'Leitura direta de célula observada ou estimada',
            formulaExpression: 'v(c)',
            inputFieldIds: executableVariableIds,
            groupByFieldIds: ['territory', 'period'],
          },
          {
            id: 'COUNT_ROWS',
            label: 'Contagem de registros observados e lacunas',
            formulaExpression: 'n_obs, n_missing',
            inputFieldIds: executableVariableIds,
            groupByFieldIds: ['matrix_id'],
          },
        ];

  const plannedElementaryOperations: AnalysisPlanPreview['plannedElementaryOperations'] = opsToPreview.map((op) => {
    if (op.id === 'SUM_ADDITIVE' && op.inputFieldIds.length > 1) {
      const units = new Set<string>();
      for (const fid of op.inputFieldIds) {
        const fd = allFields.find((f) => f.id === fid || f.fieldId === fid || `${f.matrixId}::${f.fieldId}` === fid);
        if (fd?.unitId) units.add(fd.unitId);
      }
      if (units.size > 1) {
        const msg = `Operação SUM_ADDITIVE bloqueada: proibida soma entre variáveis de unidades heterogêneas (${Array.from(units).join(' vs ')}).`;
        blockers.push(msg);
        return {
          operationId: op.id,
          label: op.label,
          admissibleInPreview: false,
          blockReason: msg,
        };
      }
    }
    return {
      operationId: op.id,
      label: op.label,
      admissibleInPreview: true,
      blockReason: null,
    };
  });

  // 10. Scientific methods pre-check
  const methodCatalogById = new Map(getScientificMethodCatalog().methods.map((m) => [m.methodId, m]));
  const plannedScientificMethods: AnalysisPlanPreview['plannedScientificMethods'] = sel.scientificMethodIds.map(
    (mId) => {
      const spec = methodCatalogById.get(mId)!;
      if (spec.maturity === 'CATALOGADO' || spec.maturity === 'BLOQUEADO_LACUNA_CORPUS') {
        return {
          methodId: mId,
          name: spec.name,
          disposition: 'CATALOG_ONLY',
          reason: `Método com status ${spec.maturity}: documentado no protocolo, bloqueado para execução automática sem dados/rotina dedicada.`,
        };
      }
      return {
        methodId: mId,
        name: spec.name,
        disposition: 'REQUIRES_DATA_AT_EXECUTION',
        reason: `Método ${spec.maturity} (${spec.domain}): será avaliado sobre os insumos verificados na execução.`,
      };
    },
  );

  const terrStats = territoryCatalog.getStats();
  const catalogVersion = `MISUS-CAT-1.0::${terrStats.catalogVersion}:N=${terrStats.totalTerritories}::F=${allFields.length}`;
  const corpusSnapshotHash = options?.corpusSnapshotHash ?? null;

  const selectionDigest = sha256Canonical({
    schemaVersion: sel.schemaVersion,
    policyVersion: MISUS_ANALYSIS_POLICY_VERSION,
    purpose: sel.purpose,
    profileIds: sel.profileIds,
    routeIds: sel.routeIds,
    matrixIds: sel.matrixIds,
    includeMaterialDependencies: sel.includeMaterialDependencies,
    scope: sel.scope,
    datasetSelectionMode: sel.datasetSelectionMode,
    datasetIds: sel.datasetIds,
    selectedFieldIds: sel.selectedFieldIds,
    rowDimensionIds: sel.rowDimensionIds,
    colDimensionIds: sel.colDimensionIds,
    measureFieldIds: sel.measureFieldIds,
    elementaryOperations: sel.elementaryOperations,
    scientificMethodIds: sel.scientificMethodIds,
    transformationRoutineIds: sel.transformationRoutineIds,
    dataAccess: sel.dataAccess,
    orchestrationPolicy: MISUS_ANALYSIS_POLICY,
    omega0Only: sel.omega0Only,
    seed: sel.seed,
  });

  const planDigest = sha256Canonical({
    selectionDigest,
    policyVersion: MISUS_ANALYSIS_POLICY_VERSION,
    orchestrationPolicy: MISUS_ANALYSIS_POLICY,
    catalogVersion,
    corpusSnapshotHash,
    userSelectedMatrices,
    dependencyMatricesAdded,
    resolvedTerritoryIds: resolvedTerritoriesRaw.map((t) => t.territory_id),
    resolvedPeriods: resolvedPeriods.map((p) => p.canonical_period),
    resolvedStrata,
    plannedSpecKeys: plannedCellSpecs.map((s) => s.spec_key),
  });

  const canExecute =
    blockers.length === 0 &&
    resolvedTerritoriesRaw.length > 0 &&
    resolvedPeriods.length > 0 &&
    plannedCellSpecs.length > 0;

  const primaryProfileId: ProfileId = sel.profileIds[0] ?? 'MIS-01';
  const primaryRouteId: RouteId =
    sel.routeIds[0] ?? getProfileContract(primaryProfileId)?.defaultRouteId ?? 'R-A';

  return {
    planId: `PLAN-${planDigest.slice(0, 12).toUpperCase()}`,
    planDigest,
    selectionDigest,
    catalogVersion,
    corpusSnapshotHash,
    valid: canExecute,
    canExecute,
    profileId: primaryProfileId,
    routeId: primaryRouteId,
    selectedMatrices: effectiveMatrices,
    requiredCellSpecs: plannedCellSpecs,
    priorityDatasets: candidateDatasets.map((d) => d.datasetId),
    selectedMethods: undefined,
    resolvedScope: {
      strata: resolvedStrata,
    },
    userSelectedMatrices,
    dependencyMatricesAdded,
    unconfirmedSuggestedMatrices,
    resolvedTerritories: resolvedTerritoriesRaw.map((t) => ({
      territoryId: t.territory_id,
      name: t.name,
      type: t.type,
      scheme: t.scheme,
      officialCode: t.official_code,
    })),
    resolvedPeriods,
    resolvedStrata,
    plannedCellSpecsCount: plannedCellSpecs.length,
    plannedCellSpecsSample: plannedCellSpecs.slice(0, 25),
    plannedCellSpecs,
    executableFieldsCount:
      executableVariableIds.length > 0
        ? executableVariableIds.length
        : new Set(plannedCellSpecs.map((s) => `${s.matrix_id}::${s.variable_id}`)).size,
    catalogOnlyFields,
    candidateDatasets,
    plannedDirectedCrossings,
    plannedHyperedges,
    plannedElementaryOperations,
    plannedScientificMethods,
    profileCoexistenceCheck: {
      valid: nonFusablePairsDetected.length === 0,
      selectedProfiles: sel.profileIds,
      nonFusablePairsDetected,
      errors: profileErrors,
    },
    blockers,
    warnings,
  };
}

function isStockVariableCell(c: MISUSDataCell, opSpec?: ElementaryOperationSpec): boolean {
  if (opSpec?.variableKind === 'STOCK_FLOW_QUEUE') return true;
  if (c.matrix_id === 'MI01' && /^pop_|populac/i.test(c.variable_id)) return true;
  if (/^(pop_total|populacao_total|cnes_estabelecimentos_sus|workforce_cbo_fte|queue_stock_balance|leitos_|estabelecimentos_|profissionais_|habitantes)/i.test(c.variable_id)) {
    return true;
  }
  const tpl = MATRIX_REQUIRED_VARIABLES.find(
    (v) => v.matrix_id === c.matrix_id && v.variable_id === c.variable_id,
  );
  if (tpl?.variable_kind === 'STOCK_FLOW_QUEUE') return true;
  return /\b(popula[çc][ãa]o|habitantes|leitos|estabelecimentos|profissionais|estoque|saldo_fila)\b/i.test(
    `${c.variable_name} ${c.unit}`,
  );
}

function isIntensiveOrRatioUnit(unit: string): boolean {
  const u = unit.trim();
  if (!u) return false;
  return (
    u.includes('%') ||
    /p\.p\.|pontos?\s+percentuais?|por\s+\d+|\/\s*\d+|taxa|propor[çc][ãa]o|raz[ãa]o|[íi]ndice|raz[ãa]o|coeficiente|R\$\s*\/\s*hab|dias?\s+m[ée]di/i.test(
      u,
    )
  );
}

function getCellDefinitionVersion(c: MISUSDataCell): string {
  return (
    c.scopeBinding?.definitionVersion ??
    c.syntheticSpecMeta?.measure_definition_version ??
    `v${c.version ?? 1}`
  );
}

function getCellPairGrainKey(c: MISUSDataCell): string {
  const terr = c.scopeBinding?.territoryId || c.syntheticSpecMeta?.territory_id || c.territory;
  const period = c.scopeBinding?.period || c.syntheticSpecMeta?.reference_period || c.period;
  const stratum = c.scopeBinding?.stratum || c.syntheticSpecMeta?.stratum_id || c.stratum || 'GERAL';
  const defVer = getCellDefinitionVersion(c);
  return `${terr}::${period}::${stratum}::${defVer}`;
}

function getStrictEntityKey(c: MISUSDataCell): string | null {
  const entity =
    (c.scopeBinding?.entityKey && c.scopeBinding.entityKey.trim()) ||
    (c.entity_id && c.entity_id.trim()) ||
    '';
  return entity.length > 0 ? entity : null;
}

function roundForDisplay(n: number, maxDecimals = 4): number {
  if (!Number.isFinite(n)) return n;
  const factor = Math.pow(10, maxDecimals);
  return Math.round((n + Number.EPSILON) * factor) / factor;
}

/**
 * Executes a Data Analyst Elementary Operation over a set of resolved `MISUSDataCell[]`
 * with strict unit, denominator, period, mask, and domain validation (EX13–EX16).
 */
export function executeElementaryOperation(params: {
  operation: ElementaryOperationSpec | ElementaryOperationId;
  cells: MISUSDataCell[];
  numeratorValue?: number;
  denominatorValue?: number;
  unit?: string;
}): {
  admissible: boolean;
  status: OperationalStatus;
  epistemicState: EpistemicState;
  dataNature: DataNature | 'NONE';
  derivedFromSimulation: boolean;
  value: number | null;
  formattedValue: string;
  unit: string;
  symbolicFormula: string;
  formulaExpression: string;
  substitutedExpression: string;
  stepByStepSubstitution: string;
  stepByStep: string[];
  inputs: Array<{
    symbol: string;
    label: string;
    value: number | string | null;
    unit: string;
    sourceRef: string;
  }>;
  coverageText: string;
  errorCode: string | null;
  blockReason: string | null;
  limitations: string[];
  inputCellsUsed: MISUSDataCell[];
} {
  const { cells } = params;
  const operation: ElementaryOperationSpec =
    typeof params.operation === 'string'
      ? {
          id: params.operation,
          label:
            ELEMENTARY_OPERATIONS_CATALOG.find((o) => o.id === params.operation)?.label ??
            params.operation,
          formulaExpression:
            ELEMENTARY_OPERATIONS_CATALOG.find((o) => o.id === params.operation)?.formulaExpression ??
            params.operation,
          inputFieldIds: [],
          groupByFieldIds: [],
        }
      : params.operation;

  const matchField = (c: MISUSDataCell, fId: string): boolean =>
    c.variable_id === fId ||
    c.variable_name === fId ||
    `${c.matrix_id}::${c.variable_id}` === fId ||
    fId.startsWith(`${c.matrix_id}::${c.variable_id}::`);

  const allMatchingScope =
    operation.inputFieldIds.length > 0
      ? cells.filter((c) => operation.inputFieldIds.some((f) => matchField(c, f)))
      : cells;

  const revokedCells = allMatchingScope.filter((c) => Boolean(c.revoked) || c.system_to != null);
  const quarantinedCells = allMatchingScope.filter(
    (c) => !c.revoked && c.system_to == null && Boolean(c.quarantine_reason),
  );
  const activeCells = allMatchingScope.filter(
    (c) => !c.revoked && c.system_to == null && !c.quarantine_reason,
  );

  // Strict type error detection: reject non-finite numbers, strings, booleans without silent coercion
  const typeErrorCells = activeCells.filter(
    (c) =>
      c.value !== null &&
      c.value !== undefined &&
      (typeof c.value !== 'number' || !Number.isFinite(c.value)),
  );

  // Strict mask validation (EX13 / E08): undefined masks are NEVER coerced to 1
  const isStrictMaskValid = (c: MISUSDataCell): c is MISUSDataCell & { value: number } => {
    if (typeof c.value !== 'number' || !Number.isFinite(c.value)) return false;
    if (c.value_defined_mask !== 1 || c.admissibility_mask !== 1) return false;
    if (c.epistemic_state === 'CONFLITANTE' || c.epistemic_state === 'INSUFICIENTE' || c.epistemic_state === 'NÃO_VERIFICADO') {
      return false;
    }
    if (c.data_nature === 'REAL' && c.epistemic_state === 'OBSERVADO' && c.observation_mask !== 1) {
      return false;
    }
    return true;
  };

  const numericCells = activeCells.filter(isStrictMaskValid);
  const maskExcludedCells = activeCells.filter(
    (c) =>
      typeof c.value === 'number' &&
      Number.isFinite(c.value) &&
      !isStrictMaskValid(c),
  );
  const missingCells = activeCells.filter(
    (c) => c.value === null || c.value === undefined || c.value_defined_mask === 0,
  );

  const fmtNum = (n: number, u?: string | null): string =>
    `${n.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}${u ? ` ${u}` : ''}`;

  const computeEffectiveOrigin = (
    used: MISUSDataCell[],
    isDerivedOp: boolean,
  ): {
    epistemicState: EpistemicState;
    dataNature: DataNature | 'NONE';
    derivedFromSimulation: boolean;
  } => {
    if (used.length === 0) {
      return { epistemicState: 'INSUFICIENTE', dataNature: 'NONE', derivedFromSimulation: false };
    }
    const hasSynth = used.some((c) => c.data_nature === 'SINTÉTICO');
    const hasHybrid = used.some((c) => c.data_nature === 'HÍBRIDO');
    const hasReal = used.some((c) => c.data_nature === 'REAL');
    const anyEstimated = used.some((c) => c.epistemic_state === 'ESTIMADO');
    const dataNature: DataNature =
      hasHybrid || (hasReal && hasSynth) ? 'HÍBRIDO' : hasSynth ? 'SINTÉTICO' : 'REAL';
    const derivedFromSimulation = hasSynth || hasHybrid || anyEstimated;
    let epistemicState: EpistemicState = derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO';
    if (!isDerivedOp && used.length === 1 && !derivedFromSimulation && used[0].epistemic_state === 'OBSERVADO') {
      epistemicState = 'OBSERVADO';
    }
    return { epistemicState, dataNature, derivedFromSimulation };
  };

  const expectedTotal =
    typeof operation.expectedUniverseCount === 'number' && operation.expectedUniverseCount > 0
      ? operation.expectedUniverseCount
      : allMatchingScope.length;

  const wrapResult = (r: {
    admissible: boolean;
    value: number | null;
    formattedValue: string;
    unit: string | null;
    formulaExpression: string;
    substitutedExpression: string;
    stepByStep: string[];
    blockReason: string | null;
    errorCode?: string | null;
    limitations?: string[];
    inputCellsUsed: MISUSDataCell[];
    epistemicStateOverride?: EpistemicState;
    isDerivedOp?: boolean;
    coverageTextOverride?: string;
  }) => {
    const origin = r.admissible
      ? computeEffectiveOrigin(r.inputCellsUsed, r.isDerivedOp ?? true)
      : { epistemicState: 'INSUFICIENTE' as EpistemicState, dataNature: 'NONE' as const, derivedFromSimulation: false };

    const realUsed = r.inputCellsUsed.filter((c) => c.data_nature === 'REAL').length;
    const synthUsed = r.inputCellsUsed.filter((c) => c.data_nature !== 'REAL').length;
    const excludedCount =
      revokedCells.length + quarantinedCells.length + maskExcludedCells.length + missingCells.length + typeErrorCells.length;
    const coverageText =
      r.coverageTextOverride ??
      (expectedTotal > 0
        ? `${r.inputCellsUsed.length} de ${expectedTotal} válida(s) (${realUsed} real(is), ${synthUsed} simulada(s), ${excludedCount} excluída(s)/lacuna(s))`
        : '0 registros no recorte');

    const extraAuditNotes: string[] = [];
    if (revokedCells.length > 0) {
      extraAuditNotes.push(`${revokedCells.length} célula(s) revogada(s) ou expirada(s) excluída(s) do cálculo.`);
    }
    if (maskExcludedCells.length > 0) {
      extraAuditNotes.push(
        `${maskExcludedCells.length} célula(s) bloqueada(s) por máscara ausente/inadmissível (value_defined_mask/admissibility_mask/observation_mask ≠ 1) ou estado conflitante.`,
      );
    }
    if (quarantinedCells.length > 0) {
      extraAuditNotes.push(`${quarantinedCells.length} célula(s) em quarentena excluída(s).`);
    }

    const finalStepByStep = [...r.stepByStep];
    for (const note of extraAuditNotes) {
      if (!finalStepByStep.includes(note)) finalStepByStep.push(note);
    }

    const effectiveEpistemic = r.admissible
      ? (r.epistemicStateOverride ?? origin.epistemicState)
      : typeErrorCells.length > 0
        ? ('NÃO_VERIFICADO' as EpistemicState)
        : ('INSUFICIENTE' as EpistemicState);

    return {
      admissible: r.admissible,
      status: (r.admissible ? 'PASS' : r.errorCode === 'TYPE_COERCION_BLOCKED' ? 'FAIL' : 'INSUFFICIENT') as OperationalStatus,
      epistemicState: effectiveEpistemic,
      dataNature: r.admissible ? origin.dataNature : ('NONE' as const),
      derivedFromSimulation: origin.derivedFromSimulation,
      value: r.value,
      formattedValue: r.formattedValue,
      unit: r.unit ?? params.unit ?? '',
      symbolicFormula: r.formulaExpression,
      formulaExpression: r.formulaExpression,
      substitutedExpression: r.substitutedExpression,
      stepByStepSubstitution: r.substitutedExpression,
      stepByStep: finalStepByStep,
      inputs: r.inputCellsUsed.map((c, idx) => ({
        symbol: `x_${idx + 1}`,
        label: c.variable_name,
        value: c.value,
        unit: c.unit,
        sourceRef: c.cell_id,
      })),
      coverageText,
      errorCode: r.errorCode ?? null,
      blockReason: r.blockReason,
      limitations: [...(r.limitations ?? []), ...extraAuditNotes],
      inputCellsUsed: r.inputCellsUsed,
    };
  };

  if (typeErrorCells.length > 0 && operation.id !== 'COUNT_ROWS') {
    const reason = `Operação ${operation.id} bloqueada: detectado tipo inválido não numérico (${typeErrorCells
      .map((c) => `${c.cell_id}=${typeof c.value}:${String(c.value)}`)
      .join(', ')}), sem coerção silenciosa.`;
    return wrapResult({
      admissible: false,
      value: null,
      formattedValue: 'Bloqueado (erro de tipo)',
      unit: params.unit ?? typeErrorCells[0]?.unit ?? null,
      formulaExpression: operation.formulaExpression,
      substitutedExpression: 'Entrada inválida rejeitada (TYPE_COERCION_BLOCKED)',
      stepByStep: [reason],
      blockReason: reason,
      errorCode: 'TYPE_COERCION_BLOCKED',
      inputCellsUsed: [],
    });
  }

  switch (operation.id) {
    case 'RAW_VALUE': {
      const c0 = numericCells[0];
      if (!c0) {
        const firstInvalid = activeCells[0] ?? revokedCells[0];
        const reason =
          revokedCells.length > 0 && activeCells.length === 0
            ? 'Célula revogada (revoked=true); leitura direta bloqueada.'
            : maskExcludedCells.length > 0
              ? 'Valor bloqueado por máscara de definição/admissibilidade/observação incompleta ou não verificada.'
              : 'Ausência de valor observado ou estimado na chave solicitada.';
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: '⊥ (Sem dado válido)',
          unit: firstInvalid?.unit ?? null,
          formulaExpression: 'v(c)',
          substitutedExpression: 'v(c) = ⊥',
          stepByStep: [reason],
          blockReason: reason,
          errorCode: maskExcludedCells.length > 0 ? 'MASK_BLOCKED' : revokedCells.length > 0 ? 'REVOKED' : 'MISSING_VALUE',
          inputCellsUsed: [],
        });
      }
      if (numericCells.length > 1) {
        const reason = `Leitura direta (RAW_VALUE) bloqueada: ${numericCells.length} células candidatas encontradas (${numericCells.map((c) => c.cell_id).join(', ')}); especifique uma única chave/célula.`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (múltiplas células candidatas)',
          unit: c0.unit ?? null,
          formulaExpression: 'v(c)',
          substitutedExpression: `|candidatos| = ${numericCells.length} > 1 (ambíguo)`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'MULTIPLE_RAW_CANDIDATES',
          inputCellsUsed: [],
        });
      }
      return wrapResult({
        admissible: true,
        value: c0.value,
        formattedValue: fmtNum(c0.value, c0.unit),
        unit: c0.unit,
        formulaExpression: 'v(c)',
        substitutedExpression: `v(${c0.cell_id}) = ${c0.value} ${c0.unit}`,
        stepByStep: [
          `Localizada célula ${c0.cell_id} (${c0.variable_name}) em ${c0.territory} (${c0.period}).`,
          `Valor lido diretamente sem transformação: ${fmtNum(c0.value, c0.unit)} (${c0.data_nature}).`,
        ],
        blockReason: null,
        inputCellsUsed: [c0],
        isDerivedOp: false,
      });
    }

    case 'COUNT_ROWS': {
      const nDefined = numericCells.length;
      const nObservedReal = numericCells.filter(
        (c) => c.data_nature === 'REAL' && c.epistemic_state === 'OBSERVADO' && c.observation_mask === 1,
      ).length;
      const nDerivedReal = numericCells.filter(
        (c) => c.data_nature === 'REAL' && !(c.epistemic_state === 'OBSERVADO' && c.observation_mask === 1),
      ).length;
      const nSimulated = numericCells.filter((c) => c.data_nature !== 'REAL').length;
      const nMiss = missingCells.length;
      const nMaskExcl = maskExcludedCells.length + typeErrorCells.length;
      const nRevExcl = revokedCells.length + quarantinedCells.length;
      const countSummary =
        nSimulated > 0
          ? `${nDefined} valor(es) definido(s) (${nObservedReal} oficial(is), ${nSimulated} simulado(s)) · ${nMiss} lacuna(s)`
          : `${nObservedReal} registro(s) oficial(is)${nDerivedReal > 0 ? ` + ${nDerivedReal} derivado(s)` : ''} · ${nMiss} lacuna(s)`;
      return wrapResult({
        admissible: true,
        value: nDefined,
        formattedValue: countSummary,
        unit: 'registros',
        formulaExpression:
          'n_def = |{c : def(c)=1 ∧ adm(c)=1}|; n_obs_real = |{c ∈ REAL : obs(c)=1}|; n_missing = |{c : v(c)=⊥}|',
        substitutedExpression: `n_def = ${nDefined} (oficiais=${nObservedReal}, simulados=${nSimulated}, derivados_reais=${nDerivedReal}); n_missing = ${nMiss}; n_excl_mask_ou_rev=${nMaskExcl + nRevExcl}`,
        stepByStep: [
          `Total de registros avaliados no recorte: ${allMatchingScope.length}.`,
          `Valores numéricos válidos e admissíveis: ${nDefined} (${nObservedReal} oficial(is) observado(s) e ${nSimulated} simulado(s)${nDerivedReal > 0 ? `, ${nDerivedReal} derivado(s)` : ''}).`,
          `Registros com ausência explícita: ${nMiss}${nMaskExcl > 0 ? `; excluídos por máscara/tipo: ${nMaskExcl}` : ''}${nRevExcl > 0 ? `; revogados/quarentena: ${nRevExcl}` : ''}.`,
        ],
        blockReason: null,
        inputCellsUsed: numericCells,
        epistemicStateOverride: nSimulated > 0 ? 'ESTIMADO' : 'CALCULADO',
      });
    }

    case 'COUNT_UNIQUE_ENTITIES': {
      const resolvedKeys = new Set<string>();
      const missingEntityIds: string[] = [];
      for (const c of activeCells) {
        const k = getStrictEntityKey(c);
        if (k) {
          resolvedKeys.add(k);
        } else {
          missingEntityIds.push(c.cell_id);
        }
      }
      if (missingEntityIds.length > 0 && resolvedKeys.size === 0) {
        const reason = `Contagem de entidades únicas bloqueada: nenhuma célula possui scopeBinding.entityKey ou entity_id explícito (proibido usar fallback em nome de território).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (identificador de entidade ausente)',
          unit: 'entidades',
          formulaExpression: 'n_uniq = |{entity_id(c) : c ∈ C}|',
          substitutedExpression: `Chave de entidade ausente em ${missingEntityIds.length} célula(s)`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'MISSING_ENTITY_KEY',
          inputCellsUsed: [],
        });
      }
      const limitations =
        missingEntityIds.length > 0
          ? [
              `${missingEntityIds.length} célula(s) sem entity_id/scopeBinding.entityKey explícito não foram agrupadas para evitar colisão nominal.`,
            ]
          : [];
      return wrapResult({
        admissible: true,
        value: resolvedKeys.size,
        formattedValue: `${resolvedKeys.size} unidade(s) distinta(s)`,
        unit: 'entidades',
        formulaExpression: 'n_uniq = |{entity_key(c) : c ∈ C}|',
        substitutedExpression: `n_uniq = |{${Array.from(resolvedKeys).join(', ')}}| = ${resolvedKeys.size}`,
        stepByStep: [
          `Identificadas ${resolvedKeys.size} chave(s) explícita(s) de entidade (entityKey/entity_id) entre ${activeCells.length} célula(s) ativa(s).`,
        ],
        blockReason: null,
        limitations,
        inputCellsUsed: activeCells.filter((c) => getStrictEntityKey(c) !== null),
      });
    }

    case 'SUM_ADDITIVE': {
      if (numericCells.length === 0) {
        const reason =
          maskExcludedCells.length > 0
            ? 'Soma bloqueada: parcelas disponíveis possuem máscara ausente ou inadmissível.'
            : 'Nenhuma célula numérica disponível para soma aditiva.';
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: '⊥ (Sem parcelas numéricas)',
          unit: null,
          formulaExpression: 'S = ∑_{i=1}^n x_i',
          substitutedExpression: '∑ ∅ = ⊥ (ausência nunca é convertida em 0)',
          stepByStep: [
            'Nenhuma parcela numérica válida disponível; soma bloqueada para não converter ausência (⊥) em zero.',
          ],
          blockReason: reason,
          errorCode: maskExcludedCells.length > 0 ? 'MASK_BLOCKED' : 'NO_NUMERIC_ADDENDS',
          inputCellsUsed: [],
        });
      }

      const distinctUnits = Array.from(new Set(numericCells.map((c) => c.unit.trim())));
      if (distinctUnits.length > 1) {
        const reason = `Soma aditiva bloqueada: proibida soma entre unidades heterogêneas (${distinctUnits.join(' + ')}).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (unidades heterogêneas)',
          unit: null,
          formulaExpression: 'S = ∑_{i=1}^n x_i',
          substitutedExpression: `Unidades incompatíveis: ${distinctUnits.join(' ≠ ')}`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'UNIT_MISMATCH',
          inputCellsUsed: [],
        });
      }

      const unit0 = distinctUnits[0] ?? '';
      if (isIntensiveOrRatioUnit(unit0)) {
        const reason = `Soma aditiva bloqueada: a unidade '${unit0}' representa grandeza intensiva ou razão (taxa, proporção, p.p., índice ou valor per capita) que não pode ser somada diretamente.`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (grandeza intensiva não aditiva)',
          unit: unit0,
          formulaExpression: 'S = ∑_{i=1}^n x_i',
          substitutedExpression: `Unidade intensiva '${unit0}' não admite soma direta`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'INTENSIVE_UNIT_BLOCKED',
          inputCellsUsed: [],
        });
      }

      // Check cumulative/overlapping periods AND summing stock variables across periods (EX14)
      const byTerrVarStratum = new Map<string, Set<string>>();
      const stockCellsPeriods = new Map<string, Set<string>>();
      for (const c of numericCells) {
        const k = `${c.territory}::${c.variable_id}::${c.stratum}`;
        const pSet = byTerrVarStratum.get(k) ?? new Set<string>();
        pSet.add(c.period);
        byTerrVarStratum.set(k, pSet);

        if (isStockVariableCell(c, operation)) {
          const sp = stockCellsPeriods.get(k) ?? new Set<string>();
          sp.add(c.period);
          stockCellsPeriods.set(k, sp);
        }
      }

      for (const [k, periods] of stockCellsPeriods.entries()) {
        if (periods.size > 1) {
          const reason = `Soma aditiva bloqueada em ${k}: variável de estoque (${Array.from(periods).join(', ')}) não pode ser somada entre períodos distintos para evitar dupla contagem.`;
          return wrapResult({
            admissible: false,
            value: null,
            formattedValue: 'Bloqueado (estoque em múltiplos períodos)',
            unit: unit0,
            formulaExpression: 'Estoque não aditivo no tempo',
            substitutedExpression: `Proibida soma temporal de estoque (${Array.from(periods).join(' + ')})`,
            stepByStep: [reason],
            blockReason: reason,
            errorCode: 'STOCK_TEMPORAL_SUM_BLOCKED',
            inputCellsUsed: [],
          });
        }
      }

      for (const [tvKey, pSet] of byTerrVarStratum.entries()) {
        const pList = Array.from(pSet);
        const hasRange = pList.some((p) => /^\d{4}-\d{4}$/.test(p));
        if (hasRange && pList.length > 1) {
          const reason = `Soma aditiva bloqueada em ${tvKey}: períodos cumulativos/sobrepostos (${pList.join(', ')}) não podem ser somados sem desagregação de fluxo.`;
          return wrapResult({
            admissible: false,
            value: null,
            formattedValue: 'Bloqueado (períodos sobrepostos)',
            unit: unit0,
            formulaExpression: 'S = ∑_{i=1}^n x_i',
            substitutedExpression: `Períodos sobrepostos: ${pList.join(' + ')}`,
            stepByStep: [reason],
            blockReason: reason,
            errorCode: 'OVERLAPPING_PERIODS',
            inputCellsUsed: [],
          });
        }
      }

      // Check version homogeneity across cells of the same variable
      const versions = Array.from(new Set(numericCells.map(getCellDefinitionVersion)));
      if (versions.length > 1) {
        const reason = `Soma aditiva bloqueada: versões de definição incompatíveis (${versions.join(' vs ')}).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (versões distintas)',
          unit: unit0,
          formulaExpression: 'S = ∑_{i=1}^n x_i',
          substitutedExpression: `Definições incompatíveis: ${versions.join(' ≠ ')}`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'DEFINITION_VERSION_MISMATCH',
          inputCellsUsed: [],
        });
      }

      const rawSum = numericCells.reduce((acc, c) => acc + c.value, 0);
      if (!Number.isFinite(rawSum)) {
        const reason = 'Soma aditiva bloqueada: resultado não finito.';
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (valor não finito)',
          unit: unit0,
          formulaExpression: 'S = ∑_{i=1}^n x_i',
          substitutedExpression: 'Overflow numérico',
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'NON_FINITE_RESULT',
          inputCellsUsed: [],
        });
      }

      const hasIncompleteCoverage =
        missingCells.length > 0 ||
        maskExcludedCells.length > 0 ||
        revokedCells.length > 0 ||
        quarantinedCells.length > 0 ||
        (typeof operation.expectedUniverseCount === 'number' &&
          operation.expectedUniverseCount > numericCells.length);

      let partialEnvelopeLimitations: string[] = [];
      let sumLabelPrefix = 'Soma calculada';
      if (hasIncompleteCoverage) {
        const nonNegative = !numericCells.some((c) => c.value < 0) && !/saldo|resultado|superávit|déficit|variação/i.test(unit0 + numericCells[0].variable_name);
        const env = evaluatePartialSumEnvelope({
          targetId: `OP::SUM::${numericCells[0].variable_id}`,
          label: `Subtotal observado — ${numericCells[0].variable_name}`,
          items: [
            ...numericCells.map((c) => ({
              id: c.cell_id,
              cellId: c.cell_id,
              value: c.value,
              dataNature: c.data_nature,
            })),
            ...missingCells.map((c) => ({
              id: c.cell_id,
              cellId: c.cell_id,
              value: null,
              dataNature: c.data_nature,
            })),
          ],
          unit: unit0,
          nonNegativeDomain: nonNegative,
          expectedCount: operation.expectedUniverseCount ?? allMatchingScope.length,
        });
        partialEnvelopeLimitations = env.limitations;
        sumLabelPrefix = 'Subtotal parcial observado (não representa total completo do universo)';
      }

      const sum = roundForDisplay(rawSum, 6);
      const termsStr = numericCells.map((c) => `${c.value}`).join(' + ');
      return wrapResult({
        admissible: true,
        value: sum,
        formattedValue: `${fmtNum(sum, unit0)}${hasIncompleteCoverage ? ' (subtotal parcial)' : ''}`,
        unit: unit0,
        formulaExpression: hasIncompleteCoverage ? 'S_obs = ∑_{i ∈ Obs} x_i (subconjunto com lacunas)' : 'S = ∑_{i=1}^n x_i',
        substitutedExpression: `${hasIncompleteCoverage ? 'S_obs' : 'S'} = ${termsStr} = ${fmtNum(sum, unit0)}`,
        stepByStep: [
          `Verificada homogeneidade de unidade canônica ('${unit0}') e natureza aditiva em ${numericCells.length} célula(s).`,
          `${sumLabelPrefix}: ${termsStr} = ${fmtNum(sum, unit0)}.`,
          ...partialEnvelopeLimitations,
        ],
        limitations: partialEnvelopeLimitations,
        blockReason: null,
        inputCellsUsed: numericCells,
      });
    }

    case 'MEAN': {
      if (numericCells.length === 0) {
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: '⊥ (Sem dados)',
          unit: null,
          formulaExpression: 'x̄ = (1/n) ∑_{i=1}^n x_i',
          substitutedExpression: 'n = 0 → ⊥',
          stepByStep: ['Não há valores numéricos válidos para calcular a média no recorte escolhido.'],
          blockReason: 'Não há valores numéricos válidos para calcular este resultado no recorte escolhido.',
          errorCode: maskExcludedCells.length > 0 ? 'MASK_BLOCKED' : 'NO_VALID_DATA',
          inputCellsUsed: [],
        });
      }
      const distinctUnits = Array.from(new Set(numericCells.map((c) => c.unit.trim())));
      if (distinctUnits.length > 1) {
        const reason = `Média bloqueada: unidades heterogêneas (${distinctUnits.join(', ')}).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (unidades heterogêneas)',
          unit: null,
          formulaExpression: 'x̄ = (1/n) ∑_{i=1}^n x_i',
          substitutedExpression: `Unidades distintas: ${distinctUnits.join(' ≠ ')}`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'UNIT_MISMATCH',
          inputCellsUsed: [],
        });
      }
      const unit0 = distinctUnits[0] ?? '';
      // EX14: Block unweighted simple mean of rates/proportions across multiple observations (requires weighted N/D)
      if (numericCells.length >= 2 && isIntensiveOrRatioUnit(unit0)) {
        const reason = `Média aritmética simples bloqueada para unidade '${unit0}': taxas, proporções e índices não podem ser combinados por média simples entre unidades/períodos sem ponderação explícita pelo denominador (∑ N_i / ∑ D_i).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (exige média ponderada)',
          unit: unit0,
          formulaExpression: 'Razão ponderada = (∑ N_i / ∑ D_i) × k',
          substitutedExpression: `Média simples não ponderada proibida para '${unit0}' (n=${numericCells.length})`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'UNWEIGHTED_RATE_MEAN_BLOCKED',
          inputCellsUsed: [],
        });
      }

      const sum = numericCells.reduce((acc, c) => acc + c.value, 0);
      const rawMean = sum / numericCells.length;
      const mean = roundForDisplay(rawMean, 6);
      return wrapResult({
        admissible: true,
        value: mean,
        formattedValue: fmtNum(mean, unit0),
        unit: unit0,
        formulaExpression: 'x̄ = (1/n) ∑_{i=1}^n x_i',
        substitutedExpression: `x̄ = (${numericCells.map((c) => c.value).join(' + ')}) / ${numericCells.length} = ${mean} ${unit0}`,
        stepByStep: [
          `Reunidas n = ${numericCells.length} célula(s) com unidade '${unit0}'.`,
          `Soma = ${sum}; Média aritmética x̄ = ${fmtNum(mean, unit0)}.`,
        ],
        blockReason: null,
        inputCellsUsed: numericCells,
      });
    }

    case 'MEDIAN': {
      if (numericCells.length === 0) {
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: '⊥ (Sem dados)',
          unit: null,
          formulaExpression: 'Med(x)',
          substitutedExpression: 'n = 0 → ⊥',
          stepByStep: ['Não há valores numéricos válidos para calcular a mediana no recorte escolhido.'],
          blockReason: 'Não há valores numéricos válidos para calcular este resultado no recorte escolhido.',
          errorCode: maskExcludedCells.length > 0 ? 'MASK_BLOCKED' : 'NO_VALID_DATA',
          inputCellsUsed: [],
        });
      }
      const distinctUnits = Array.from(new Set(numericCells.map((c) => c.unit.trim())));
      if (distinctUnits.length > 1) {
        const reason = `Mediana bloqueada: unidades heterogêneas (${distinctUnits.join(', ')}).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (unidades heterogêneas)',
          unit: null,
          formulaExpression: 'Med(x)',
          substitutedExpression: `Unidades distintas: ${distinctUnits.join(' ≠ ')}`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'UNIT_MISMATCH',
          inputCellsUsed: [],
        });
      }
      const sorted = [...numericCells].sort((a, b) => a.value - b.value);
      const n = sorted.length;
      const mid = Math.floor(n / 2);
      const rawMedian = n % 2 === 1 ? sorted[mid].value : (sorted[mid - 1].value + sorted[mid].value) / 2;
      const median = roundForDisplay(rawMedian, 6);
      const unit0 = distinctUnits[0] ?? '';
      return wrapResult({
        admissible: true,
        value: median,
        formattedValue: fmtNum(median, unit0),
        unit: unit0,
        formulaExpression: 'Med(x)',
        substitutedExpression: `Med([${sorted.map((c) => c.value).join(', ')}]) = ${median} ${unit0}`,
        stepByStep: [
          `Valores ordenados (n = ${n}): [${sorted.map((c) => c.value).join(', ')}].`,
          `Mediana calculada = ${fmtNum(median, unit0)}.`,
        ],
        blockReason: null,
        inputCellsUsed: sorted,
      });
    }

    case 'PROPORTION':
    case 'COVERAGE_RATIO':
    case 'RATE': {
      // RATE must have explicit scaleFactor unless denominator unit defines population/exposure base explicitly
      if (operation.id === 'RATE' && (typeof operation.scaleFactor !== 'number' || !Number.isFinite(operation.scaleFactor) || operation.scaleFactor <= 0)) {
        const reason = 'Operação RATE bloqueada: exige escala contratada explícita (scaleFactor > 0, ex.: 1.000 ou 100.000); proibido assumir base silenciosamente.';
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (escala de taxa não contratada)',
          unit: params.unit ?? 'taxa sem escala',
          formulaExpression: '(N / D) × k',
          substitutedExpression: 'scaleFactor ausente',
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'MISSING_RATE_SCALE',
          inputCellsUsed: [],
        });
      }

      const numCandidates = operation.numeratorFieldId
        ? activeCells.filter((c) => matchField(c, operation.numeratorFieldId!))
        : numericCells[0]
          ? [numericCells[0]]
          : [];
      const denCandidates = operation.denominatorFieldId
        ? activeCells.filter((c) => matchField(c, operation.denominatorFieldId!))
        : numericCells[1]
          ? [numericCells[1]]
          : [];

      const validNumByGrain = new Map<string, MISUSDataCell & { value: number }>();
      const validDenByGrain = new Map<string, MISUSDataCell & { value: number }>();
      for (const c of numCandidates) {
        if (isStrictMaskValid(c)) validNumByGrain.set(getCellPairGrainKey(c), c);
      }
      for (const c of denCandidates) {
        if (isStrictMaskValid(c)) validDenByGrain.set(getCellPairGrainKey(c), c);
      }

      // Check unit compatibility inside numerator set and denominator set
      const numUnits = Array.from(new Set(Array.from(validNumByGrain.values()).map((c) => c.unit.trim())));
      const denUnits = Array.from(new Set(Array.from(validDenByGrain.values()).map((c) => c.unit.trim())));
      if (numUnits.length > 1 || denUnits.length > 1) {
        const reason = `Operação ${operation.id} bloqueada: unidades heterogêneas em numerador (${numUnits.join(', ')}) ou denominador (${denUnits.join(', ')}).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (unidades heterogêneas)',
          unit: operation.id === 'RATE' ? `por ${operation.scaleFactor?.toLocaleString('pt-BR')}` : '%',
          formulaExpression: operation.id === 'RATE' ? '(∑ N_i / ∑ D_i) × k' : '(∑ N_i / ∑ D_i) × 100',
          substitutedExpression: `Unidades heterogêneas`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'UNIT_MISMATCH',
          inputCellsUsed: [],
        });
      }

      const allGrainKeys = Array.from(new Set([...validNumByGrain.keys(), ...validDenByGrain.keys()]));
      const matchedPairs: Array<{ grainKey: string; num: MISUSDataCell & { value: number }; den: MISUSDataCell & { value: number } }> = [];
      for (const gk of allGrainKeys) {
        const nCell = validNumByGrain.get(gk);
        const dCell = validDenByGrain.get(gk);
        if (nCell && dCell) {
          matchedPairs.push({ grainKey: gk, num: nCell, den: dCell });
        }
      }

      // Detect scope/version mismatch explicitly when both exist in candidates but on different grains
      if (matchedPairs.length === 0 && validNumByGrain.size > 0 && validDenByGrain.size > 0) {
        const nSample = Array.from(validNumByGrain.values())[0];
        const dSample = Array.from(validDenByGrain.values())[0];
        const reason = `Operação ${operation.id} bloqueada: numerador (${getCellPairGrainKey(nSample)}) e denominador (${getCellPairGrainKey(dSample)}) não estão no mesmo escopo/período/estrato/versão.`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (desalinhamento de escopo N vs D)',
          unit: operation.id === 'RATE' ? `por ${operation.scaleFactor?.toLocaleString('pt-BR')}` : '%',
          formulaExpression: operation.id === 'RATE' ? '(N / D) × k' : '(N / D) × 100',
          substitutedExpression: `Escopo N ≠ Escopo D`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'SCOPE_MISMATCH',
          inputCellsUsed: [],
        });
      }

      if (matchedPairs.length === 0) {
        const reason = `Operação ${operation.id} exige numerador N e denominador D válidos no mesmo escopo (território, período, estrato e versão).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: '⊥ (Numerador/denominador ausente)',
          unit: operation.id === 'RATE' ? `por ${operation.scaleFactor?.toLocaleString('pt-BR') ?? 'base k'}` : '%',
          formulaExpression: operation.id === 'RATE' ? '(N / D) × k' : '(N / D) × 100',
          substitutedExpression: `Pares válidos = 0`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'UNMATCHED_PAIR',
          inputCellsUsed: [],
        });
      }

      const k = operation.id === 'RATE' ? operation.scaleFactor! : (operation.scaleFactor ?? 100);
      const unitOut = params.unit ?? (operation.id === 'RATE' ? `por ${k.toLocaleString('pt-BR')}` : '%');
      const isProp = operation.id === 'PROPORTION' || operation.id === 'COVERAGE_RATIO';

      const rateEnvelope = evaluateMatchedPairRate({
        targetId: `OP::${operation.id}`,
        label: operation.label,
        pairs: allGrainKeys.map((gk) => {
          const nCell = validNumByGrain.get(gk);
          const dCell = validDenByGrain.get(gk);
          return {
            id: gk,
            numerator: nCell ? nCell.value : null,
            denominator: dCell ? dCell.value : null,
            dataNature: nCell && dCell ? (nCell.data_nature === 'REAL' && dCell.data_nature === 'REAL' ? 'REAL' : 'HÍBRIDO') : undefined,
          };
        }),
        scale: k,
        unit: unitOut,
        isProportion: isProp,
      });

      if (rateEnvelope.value === null) {
        const reason = rateEnvelope.limitations[0] ?? rateEnvelope.gaps[0]?.reason ?? `Operação ${operation.id} bloqueada por violação de domínio (D ≤ 0 ou N fora de [0, D]).`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (violação de domínio N/D)',
          unit: unitOut,
          formulaExpression: isProp ? '(N / D) × 100, com 0 ≤ N ≤ D' : '(N / D) × k',
          substitutedExpression: reason,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: rateEnvelope.errorCode ?? 'INVALID_RATIO_DOMAIN',
          inputCellsUsed: [],
        });
      }

      const validMatched = matchedPairs.filter(
        (mp) => mp.den.value > 0 && (!isProp || (mp.num.value >= 0 && mp.num.value <= mp.den.value)),
      );
      const sumN = validMatched.reduce((acc, p) => acc + p.num.value, 0);
      const sumD = validMatched.reduce((acc, p) => acc + p.den.value, 0);
      const rawRatioVal = (sumN / sumD) * k;
      const val = roundForDisplay(rawRatioVal, 6);
      const partialNote =
        rateEnvelope.excludedUnmatchedIds.length > 0
          ? [
              `${rateEnvelope.excludedUnmatchedIds.length} par(es) incompleto(s) ou inválido(s) excluído(s) (${rateEnvelope.excludedUnmatchedIds.join(', ')}); taxa restrita aos pares completos.`,
            ]
          : [];

      const usedCells = validMatched.flatMap((p) => [p.num, p.den]);
      return wrapResult({
        admissible: true,
        value: val,
        formattedValue: `${fmtNum(val, unitOut)}${rateEnvelope.excludedUnmatchedIds.length > 0 ? ' (pares completos)' : ''}`,
        unit: unitOut,
        formulaExpression: validMatched.length > 1 ? `(∑ N_i / ∑ D_i) × ${k}` : `(N / D) × ${k}`,
        substitutedExpression: `(${sumN} / ${sumD}) × ${k} = ${val} ${unitOut}`,
        stepByStep: [
          `Pares alinhados por território, período, estrato e versão: ${validMatched.length} de ${allGrainKeys.length}.`,
          `Numerador somado ∑N = ${sumN} (${validMatched[0].num.unit}); Denominador somado ∑D = ${sumD} (${validMatched[0].den.unit}) (D > 0 verificado).`,
          `Resultado = (${sumN} / ${sumD}) × ${k} = ${fmtNum(val, unitOut)}.`,
          ...partialNote,
        ],
        limitations: partialNote,
        blockReason: null,
        inputCellsUsed: usedCells,
      });
    }

    case 'ABS_DIFF':
    case 'REL_DIFF': {
      // When cells are passed, NEVER let numeratorValue/denominatorValue bypass invalid masks/revocation/unit mismatch
      if (cells.length > 0 && numericCells.length < 2) {
        const reason =
          revokedCells.length > 0
            ? `Comparação ${operation.id} bloqueada: célula(s) revogada(s) impedem o par válido.`
            : maskExcludedCells.length > 0
              ? `Comparação ${operation.id} bloqueada: máscara de definição/admissibilidade ausente ou inválida em uma das células.`
              : `Comparação ${operation.id} exige pelo menos 2 células numéricas válidas.`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: '⊥ (Exige ≥ 2 pontos válidos)',
          unit: null,
          formulaExpression: operation.id === 'ABS_DIFF' ? 'Δ = x_2 − x_1' : 'Δ_% = ((x_2 − x_1)/x_1) × 100',
          substitutedExpression: `n_valid = ${numericCells.length} < 2`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: maskExcludedCells.length > 0 ? 'MASK_BLOCKED' : 'INSUFFICIENT_POINTS',
          inputCellsUsed: [],
        });
      }

      const hasExplicitPair =
        cells.length === 0 &&
        typeof params.numeratorValue === 'number' &&
        Number.isFinite(params.numeratorValue) &&
        typeof params.denominatorValue === 'number' &&
        Number.isFinite(params.denominatorValue);

      if (numericCells.length < 2 && !hasExplicitPair) {
        const reason = `Comparação ${operation.id} exige pelo menos 2 células numéricas válidas e admissíveis.`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: '⊥ (Exige ≥ 2 pontos)',
          unit: null,
          formulaExpression: operation.id === 'ABS_DIFF' ? 'Δ = x_2 − x_1' : 'Δ_% = ((x_2 − x_1)/x_1) × 100',
          substitutedExpression: `n = ${numericCells.length} < 2`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'INSUFFICIENT_POINTS',
          inputCellsUsed: [],
        });
      }

      // Sort chronologically when multiple periods exist for deterministic base -> target ordering
      const ordered = [...numericCells];
      if (ordered.length >= 2) {
        const samePeriod = ordered.every((c) => c.period === ordered[0].period);
        if (!samePeriod) {
          ordered.sort((a, b) => a.period.localeCompare(b.period));
        }
      }

      const c1 = ordered[0];
      const c2 = ordered[ordered.length - 1];
      if (!hasExplicitPair && c1 && c2 && c1.unit.trim() !== c2.unit.trim()) {
        const reason = `Comparação ${operation.id} bloqueada: unidades distintas ('${c1.unit}' vs '${c2.unit}').`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (unidades distintas)',
          unit: null,
          formulaExpression: operation.id === 'ABS_DIFF' ? 'Δ = x_2 − x_1' : 'Δ_% = ((x_2 − x_1)/x_1) × 100',
          substitutedExpression: `${c1.unit} ≠ ${c2.unit}`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'UNIT_MISMATCH',
          inputCellsUsed: [],
        });
      }

      if (!hasExplicitPair && c1 && c2) {
        const v1 = getCellDefinitionVersion(c1);
        const v2 = getCellDefinitionVersion(c2);
        if (v1 !== v2) {
          const reason = `Comparação ${operation.id} bloqueada: versões de definição distintas (${v1} vs ${v2}).`;
          return wrapResult({
            admissible: false,
            value: null,
            formattedValue: 'Bloqueado (versões distintas)',
            unit: null,
            formulaExpression: operation.id === 'ABS_DIFF' ? 'Δ = x_2 − x_1' : 'Δ_% = ((x_2 − x_1)/x_1) × 100',
            substitutedExpression: `${v1} ≠ ${v2}`,
            stepByStep: [reason],
            blockReason: reason,
            errorCode: 'DEFINITION_VERSION_MISMATCH',
            inputCellsUsed: [],
          });
        }
      }

      const x1 = hasExplicitPair ? params.denominatorValue! : c1.value;
      const x2 = hasExplicitPair ? params.numeratorValue! : c2.value;
      const baseUnit = params.unit ?? c1?.unit ?? '';

      // Compute rawDiff WITHOUT premature rounding (EX15)
      const rawDiff = x2 - x1;
      if (!Number.isFinite(rawDiff)) {
        const reason = 'Diferença bloqueada: resultado não finito.';
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (não finito)',
          unit: baseUnit,
          formulaExpression: 'Δ = x_2 − x_1',
          substitutedExpression: 'Overflow numérico',
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'NON_FINITE_RESULT',
          inputCellsUsed: [],
        });
      }

      const pairUsed = hasExplicitPair ? [] : [c1, c2];

      if (operation.id === 'ABS_DIFF') {
        const diff = roundForDisplay(rawDiff, 6);
        // Differences between '%' series must be expressed in 'p.p.' (pontos percentuais), NEVER '%'
        const diffUnit = baseUnit.trim() === '%' ? 'p.p.' : baseUnit;
        return wrapResult({
          admissible: true,
          value: diff,
          formattedValue: fmtNum(diff, diffUnit),
          unit: diffUnit,
          formulaExpression: 'Δ = x_2 − x_1',
          substitutedExpression: `Δ = ${x2} − ${x1} = ${diff} ${diffUnit}`.trim(),
          stepByStep: [
            `Base x_1 = ${x1} ${baseUnit}.`,
            `Comparado x_2 = ${x2} ${baseUnit}.`,
            `Variação absoluta Δ = ${fmtNum(diff, diffUnit)}${baseUnit.trim() === '%' ? ' (diferença entre percentuais expressa em pontos percentuais, p.p.)' : ''}.`,
          ],
          blockReason: null,
          inputCellsUsed: pairUsed,
        });
      }

      // REL_DIFF (EX15)
      if (x1 === 0) {
        const reason = 'Variação relativa (REL_DIFF) bloqueada: valor de base x_1 = 0 (divisão por zero).';
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (base x_1 = 0)',
          unit: '%',
          formulaExpression: 'Δ_% = ((x_2 − x_1)/x_1) × 100',
          substitutedExpression: `x_1 = 0, x_2 = ${x2}`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'ZERO_RELATIVE_BASE',
          inputCellsUsed: [],
        });
      }

      if (x1 < 0 && operation.allowSignedRelativeBase !== true) {
        const reason = `Variação relativa (REL_DIFF) bloqueada: base x_1 = ${x1} < 0 sem contrato explícito para base assinada (allowSignedRelativeBase). Evita distorção de sinal pelo denominador |x_1|.`;
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (base negativa sem contrato)',
          unit: '%',
          formulaExpression: 'Δ_% = ((x_2 − x_1)/x_1) × 100 (exige x_1 > 0)',
          substitutedExpression: `x_1 = ${x1} < 0`,
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'NEGATIVE_RELATIVE_BASE_BLOCKED',
          inputCellsUsed: [],
        });
      }

      const rawRel = ((rawDiff / (operation.allowSignedRelativeBase ? Math.abs(x1) : x1)) * 100);
      if (!Number.isFinite(rawRel)) {
        const reason = 'Variação relativa bloqueada: resultado não finito (overflow).';
        return wrapResult({
          admissible: false,
          value: null,
          formattedValue: 'Bloqueado (overflow)',
          unit: '%',
          formulaExpression: 'Δ_% = ((x_2 − x_1)/x_1) × 100',
          substitutedExpression: 'Não finito',
          stepByStep: [reason],
          blockReason: reason,
          errorCode: 'NON_FINITE_RESULT',
          inputCellsUsed: [],
        });
      }

      const rel = roundForDisplay(rawRel, 6);
      const denomExpr = operation.allowSignedRelativeBase ? `|${x1}|` : `${x1}`;
      return wrapResult({
        admissible: true,
        value: rel,
        formattedValue: `${rel.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`,
        unit: '%',
        formulaExpression: operation.allowSignedRelativeBase
          ? 'Δ_% = ((x_2 − x_1)/|x_1|) × 100'
          : 'Δ_% = ((x_2 − x_1)/x_1) × 100',
        substitutedExpression: `((${x2} − ${x1}) / ${denomExpr}) × 100 = ${rel}%`,
        stepByStep: [
          `Base x_1 = ${x1} ${baseUnit} (${operation.allowSignedRelativeBase ? 'base assinada explicitamente contratada' : 'x_1 > 0 verificado'}).`,
          `Comparado x_2 = ${x2} ${baseUnit}.`,
          `Diferença bruta não arredondada = ${rawDiff}; Variação relativa Δ_% = ${rel.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%.`,
        ],
        blockReason: null,
        inputCellsUsed: pairUsed,
      });
    }

    default: {
      const reason = `Operação '${operation.id}' requer parâmetros contrafactuais ou fluxos dedicados não presentes nas células simples selecionadas.`;
      return wrapResult({
        admissible: false,
        value: null,
        formattedValue: 'Bloqueado (pré-condição ausente)',
        unit: null,
        formulaExpression: operation.formulaExpression,
        substitutedExpression: 'Insumos dedicados ausentes',
        stepByStep: [reason],
        blockReason: reason,
        errorCode: 'MISSING_DEDICATED_PARAMETERS',
        inputCellsUsed: [],
      });
    }
  }
}



