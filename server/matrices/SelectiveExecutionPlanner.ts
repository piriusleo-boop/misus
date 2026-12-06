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
  AnalyticalModuleId,
  DataNature,
  ExecutionMode,
  MISUSDataCell,
  ModeIsolationReport,
  OECDCompositeInput,
  PlannedModuleDecision,
  ScenarioPlanSpec,
  SelectiveExecutionPlan,
  TernaryValue,
} from '../../shared/contracts/misus.ts';
import { MATRICES_MI, PROFILES_MIS, ROUTES_METAMATRIX } from '../../shared/registry/catalogs.ts';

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
