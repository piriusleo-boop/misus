/**
 * MISUS — MatrixBuilder (ED09), MetaMatrixEngine (ED10), Task Orchestrator, & ReportAssembler (ED16)
 * Orchestrates explicit user-triggered analyses across MI01–MI20, 20x20 directed Metamatrix K,
 * hyperedges H, SATYA verification, and static exports (Markdown, CSV, JSON, print-HTML)
 * preserving non-removable provenance badges and mandatory SUS disclaimers.
 */
import type {
  AccessRecord,
  AnalysisPlanPreview,
  AnalysisPurpose,
  AnalysisSelectionV1,
  AnalysisTaskRecord,
  AnalyticalEnvelope,
  AnalyticalModuleId,
  CellAnalysisReportRecord,
  ClaimRecord,
  CoverageBreakdown,
  DataAccessMode,
  DataAcquisitionOutcome,
  DataNature,
  DependencyEdge,
  DependencyGraph,
  DependencyNode,
  DirectedRelationExecutionRecord,
  ElementaryOperationId,
  EngineInputBinding,
  EpistemicState,
  EvidenceRecord,
  ExecutionMode,
  ExplanationContent,
  FormulaExplanation,
  GeminiProposalBundle,
  HyperedgeEvaluationResult,
  HyperedgeId,
  HyperedgeMatrixInput,
  MISUSDataCell,
  MatrixId,
  MatrixViewCell,
  MatrixViewSpec,
  OECDCompositeInput,
  OECDCompositeResult,
  OperationalStatus,
  OutputKind,
  PeriodNormalization,
  Provenance24Fields,
  RelationSummaryCounts,
  RequiredCellSpec,
  ScenarioEvaluationResult,
  ScenarioPlanSpec,
  SourceAccessLevel,
  StructuredAnalyticalGap,
  SyncJobReport,
  SyntheticRun,
  TaskComparisonSummary,
  TaskDataGapSummary,
  TaskMatrixSummary,
  TaskRelationshipSummary,
  TaskRevocationState,
  TernaryValue,
  Territory,
} from '../../shared/contracts/misus.ts';
import {
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
  MATRIX_IDS,
  validateMISUSDataCell,
} from '../../shared/contracts/misus.ts';
import { logicalKey } from '../../shared/contracts/territorialScope.ts';
import {
  HYPEREDGES_H,
  MATRICES_MI,
  ROUTES_METAMATRIX,
} from '../../shared/registry/catalogs.ts';
import { extractGroundTruthSnapshot } from '../ai/SynthesisAuditor.ts';
import { tokenBudgetManager, type AllowedGeminiModel } from '../ai/TokenBudgetManager.ts';
import { corpusReader } from '../corpus/CorpusReader.ts';
import {
  evaluateScenariosPlans,
  misusDataStore,
  provenancePropagator,
  syntheticDataEngine,
} from '../data/MISUSDataEngine.ts';
import { officialDatasetConnectors } from '../data/OfficialDatasetConnectors.ts';
import {
  compileRequiredCellSpecs,
  MATRIX_REQUIRED_VARIABLES,
  NON_SYNTHESIZABLE_MATRICES,
  normalizePeriodInterval,
  resolveRequiredCellsByKeyOperational,
  serverScopeReceiptVerifier,
  specToScopeKey,
} from '../data/RequirementPlanner.ts';
import { buildValidatedSyntheticRunForCells } from '../data/SyntheticDataProtocol.ts';
import { territoryCatalog } from '../data/TerritoryCatalogEngine.ts';
import { sha256Canonical } from '../data/TransformationEngine.ts';
import { computeOECDComposite } from '../indicators/OECDCompositeEngine.ts';
import {
  evaluateEconomicSUS,
  evaluatePartialSumEnvelope,
  evaluateTernaryBounds,
  reconcileDeterminant,
} from '../methods/MathematicalKernel.ts';
import { satyaKernel } from '../satya/SATYAKernel.ts';
import {
  escapeHtmlStrict,
  sanitizeCsvValue,
  sanitizeMarkdownText,
} from '../security/SecurityHardening.ts';
import {
  buildTypedMatrixInstance,
  getMatrixContract,
  isValidMatrixId,
  validateProfileContract,
} from './MatrixContractEngine.ts';
import {
  buildMetamatrixGrid20x20,
  evaluateHyperedge,
  executeDirectedCrossing,
  extractRelationalKeyFromCell,
  findContractedChain,
  resolveMetamatrixCell,
  type DirectedCrossingInput,
} from './MetaMatrixEngine.ts';
import {
  buildAnalysisFieldCatalog,
  ELEMENTARY_OPERATIONS_CATALOG,
  evaluateModeIsolation,
  executeElementaryOperation,
  planSelectiveExecution,
} from './SelectiveExecutionPlanner.ts';

export class ExportBlockedError extends Error {
  public readonly code = 'EXPORT_BLOCKED_F23' as const;
  public readonly taskId: string;
  public readonly revocationState: TaskRevocationState;

  constructor(taskId: string, revocationState: TaskRevocationState) {
    super(
      `Exportação bloqueada por revogação F23 ativa na tarefa ${taskId}: ${revocationState.exportBlockReason ?? `${revocationState.revokedNodeIds.length} nó(s) invalidados`}. Revalide uma nova versão antes de exportar.`,
    );
    this.name = 'ExportBlockedError';
    this.taskId = taskId;
    this.revocationState = revocationState;
  }
}

const verifyCellScopeReceipt = (cell: MISUSDataCell): boolean =>
  Boolean(cell.scopeBinding && serverScopeReceiptVerifier(cell.scopeBinding, cell));

function formatMatrixHumanName(matrixId: string): string {
  return MATRICES_MI.find((m) => m.id === matrixId)?.name ?? matrixId;
}

function isSystemicSecurityError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = `${err.name} ${err.message}`;
  return /Violação crítica|SATYA|ScenarioFixtureIsolationError|release_global|corpus|SHA-256|pol[ií]tica.*bloquead|tamper|adulterad/i.test(
    msg,
  );
}

function matchRequiredSpecForEntry(
  specs: RequiredCellSpec[] | undefined,
  entry: { spec_key: string; matrix_id: string; variable_id: string },
): RequiredCellSpec | undefined {
  if (!specs || specs.length === 0) return undefined;
  const exact = specs.find((s) => {
    if (s.matrix_id !== entry.matrix_id || s.variable_id !== entry.variable_id) return false;
    const logical = logicalKey(specToScopeKey(s));
    if (logical === entry.spec_key) return true;
    const legacy = `${s.matrix_id}::${s.variable_id}::${s.territory_id}::${s.reference_period}::${s.stratum_id}`;
    if (legacy === entry.spec_key || `${s.matrix_id}:${s.variable_id}` === entry.spec_key) return true;
    if (entry.spec_key.startsWith('[')) {
      try {
        const arr = JSON.parse(entry.spec_key) as unknown[];
        if (
          Array.isArray(arr) &&
          arr[0] === s.matrix_id &&
          arr[1] === s.variable_id &&
          (arr[3] === s.territory_id || arr[4] === s.territory_code) &&
          arr[5] === s.reference_period &&
          (arr[7] === s.stratum_id || !arr[7])
        ) {
          return true;
        }
      } catch {
        // ignore parse failure
      }
    }
    return false;
  });
  if (exact) return exact;
  // Never guess between multiple territories, periods, or strata (EX03):
  const sameVarSpecs = specs.filter((s) => s.matrix_id === entry.matrix_id && s.variable_id === entry.variable_id);
  if (sameVarSpecs.length === 1) return sameVarSpecs[0];
  const distinctLogicalKeys = new Set(sameVarSpecs.map((s) => logicalKey(specToScopeKey(s))));
  if (distinctLogicalKeys.size === 1) return sameVarSpecs[0];
  return undefined;
}

function formatAcquisitionOutcomePtBr(outcome?: DataAcquisitionOutcome): string {
  switch (outcome) {
    case 'VERIFIED_REAL':
      return 'Obtido diretamente de fonte oficial verificada';
    case 'FRESH_CACHE_REAL':
      return 'Obtido de cópia local verificada dentro do prazo de validade';
    case 'NOT_QUERIED':
      return 'Fonte externa não consultada neste modo de acesso';
    case 'LOCAL_NO_MATCH':
      return 'Sem registro correspondente no repositório local para este recorte';
    case 'QUERIED_ZERO_MATCHES':
      return 'Consulta realizada com resposta válida, porém 0 registros encontrados para o recorte';
    case 'PARTIAL':
      return 'Cobertura parcial obtida; parte das chaves permaneceu sem resposta';
    case 'ACCESS_FAILED':
      return 'Falha de conexão ou indisponibilidade da fonte externa durante a consulta';
    case 'REJECTED_SCOPE_MISMATCH':
      return 'Registro descartado por divergência de território, período ou unidade';
    case 'CONFLICT':
      return 'Conflito entre fontes ou versões sem resolução automática';
    case 'CATALOG_PORTAL_ONLY':
      return 'Base apenas catalogada como portal, sem extração automatizada disponível';
    case 'RESTRICTED_NOT_PACTUATED':
      return 'Acesso restrito ou não pactuado para consulta automatizada';
    default:
      return 'Status de aquisição não detalhado';
  }
}

function isStockMetricCell(
  matrixId: string,
  variableId: string,
  variableName: string,
  unit: string,
): boolean {
  if (matrixId === 'MI01' && /^pop_|populac/i.test(variableId)) return true;
  if (/^(pop_total|populacao_total|cnes_estabelecimentos_sus|workforce_cbo_fte|queue_stock_balance|leitos_|estabelecimentos_|profissionais_|habitantes)/i.test(variableId)) {
    return true;
  }
  const tpl = MATRIX_REQUIRED_VARIABLES.find(
    (v) => v.matrix_id === matrixId && v.variable_id === variableId,
  );
  if (tpl?.variable_kind === 'STOCK_FLOW_QUEUE') return true;
  return /\b(popula[çc][ãa]o|habitantes|leitos|estabelecimentos|profissionais|estoque|saldo_fila)\b/i.test(
    `${variableName} ${unit}`,
  );
}

function deriveEffectiveDataNature(cells: MISUSDataCell[], fallback: DataNature = 'NONE' as DataNature): DataNature {
  if (cells.length === 0) return fallback;
  const hasReal = cells.some((c) => c.data_nature === 'REAL');
  const hasSynth = cells.some((c) => c.data_nature === 'SINTÉTICO');
  const hasHybrid = cells.some((c) => c.data_nature === 'HÍBRIDO');
  const hasImputed = cells.some((c) => c.data_nature === 'IMPUTADO');
  if (hasHybrid || (hasReal && (hasSynth || hasImputed))) return 'HÍBRIDO';
  if (hasSynth) return 'SINTÉTICO';
  if (hasImputed) return 'IMPUTADO';
  return 'REAL';
}

function buildExplanationContentForReport(
  report: CellAnalysisReportRecord,
  opts?: {
    targetType?: ExplanationContent['targetType'];
    shortAnswer?: string;
    whatItMeans?: string;
    whatItAnswers?: string;
    acquisitionStatus?: string;
    sourceOrMethod?: string;
    observedCount?: number;
    simulatedCount?: number;
    missingCount?: number;
    totalCount?: number | null;
    coveragePct?: number | null;
    coverageText?: string;
    limitations?: string[];
    remediation?: string | null;
    axisRow?: string;
    axisColumn?: string;
    universe?: string;
    definitionVersion?: string;
    stepByStepLines?: string[];
    snapshotRef?: string;
    compatRFactors?: Array<{ factorId: string; status: string; witness: string }>;
  },
): ExplanationContent {
  const targetType: ExplanationContent['targetType'] =
    opts?.targetType ??
    (report.targetKind === 'K_POSITION'
      ? 'METAMATRIX_CELL'
      : report.targetKind === 'HYPEREDGE'
        ? 'HYPEREDGE'
        : report.targetKind === 'PROJECTION_CELL'
          ? 'AGGREGATE'
          : report.targetKind === 'REQUIRED_SPEC'
            ? 'GAP'
            : report.targetKind === 'CATALOG_FIELD'
              ? 'CATALOG_FIELD'
              : 'CELL');

  const shortAnswer =
    opts?.shortAnswer ??
    `${report.identification.fieldLabel}: ${report.valueAndSemantics.formattedValue}${report.qualityAndBlocks.missingOrBlockReason ? ` — ${report.qualityAndBlocks.missingOrBlockReason}` : ''}`;

  const whatItMeans = opts?.whatItMeans ?? report.valueAndSemantics.semanticInterpretation;

  const whatItAnswers =
    opts?.whatItAnswers ??
    `Responde qual é a situação de '${report.identification.fieldLabel}' em ${report.identification.territoryName} (${report.identification.period}, estrato ${report.identification.stratum}).`;

  const coverageText =
    opts?.coverageText ??
    (typeof opts?.totalCount === 'number' && opts.totalCount > 0
      ? `${opts.observedCount ?? 0} observado(s), ${opts.simulatedCount ?? 0} simulado(s), ${opts.missingCount ?? 0} lacuna(s) de ${opts.totalCount} (${opts.coveragePct ?? 0}%)`
      : report.valueAndSemantics.valueDefinedMask === 1
        ? 'Registro definido para esta unidade de análise'
        : 'Registro sem valor definido (lacuna preservada)');

  const masksSummary = `observado=${report.valueAndSemantics.observationMask}, definido=${report.valueAndSemantics.valueDefinedMask}, admissível=${report.valueAndSemantics.admissibilityMask}`;

  const baseLimitations = opts?.limitations ?? [
    ...report.qualityAndBlocks.blockers,
    ...(report.revocationAndDependencies.revoked
      ? [report.revocationAndDependencies.revocationReason ?? 'Item revogado (F23); não utilizar em síntese ou decisão.']
      : []),
    'Uso exclusivo de apoio analítico; revisão humana obrigatória (releaseGlobal=false).',
  ];

  const isMissingOrBlocked =
    report.valueAndSemantics.rawValue === null ||
    report.qualityAndBlocks.blockers.length > 0 ||
    report.revocationAndDependencies.revoked;

  const scopeText = `${report.identification.matrixName} | ${report.identification.territoryName} | ${report.identification.period} | estrato ${report.identification.stratum} | grão ${report.identification.grain}`;
  const howObtained = opts?.sourceOrMethod ?? report.originAndProvenance.provenance24.generationOrImputationMethod;
  const stepLines =
    opts?.stepByStepLines ??
    (report.formulaAndCalculation.stepByStepSubstitution
      ? [report.formulaAndCalculation.stepByStepSubstitution]
      : [report.formulaAndCalculation.plainLanguageExplanation]);

  return {
    targetType,
    targetRef: report.reportKey,
    taskRef: report.taskId,
    snapshotRef: opts?.snapshotRef,
    version: `v${report.identification.version}`,
    shortText: shortAnswer,
    question: whatItAnswers,
    meaning: whatItMeans,
    scopeText,
    howObtained,
    resultText: report.valueAndSemantics.formattedValue,
    interpretation: report.valueAndSemantics.semanticInterpretation,
    coverageText,
    provenanceText: `${report.originAndProvenance.originLabel} — ${howObtained}`,
    validityText: `${report.originAndProvenance.epistemicState} (${report.originAndProvenance.operationalStatus})`,
    limitations: Array.from(new Set(baseLimitations.filter(Boolean))),
    gapsAndActions: [
      ...(report.qualityAndBlocks.missingOrBlockReason ? [report.qualityAndBlocks.missingOrBlockReason] : []),
      ...(opts?.remediation ?? report.qualityAndBlocks.recommendedAction
        ? [opts?.remediation ?? report.qualityAndBlocks.recommendedAction!]
        : []),
    ],
    dependencyRefs: [
      ...report.revocationAndDependencies.upstreamNodeIds,
      ...report.revocationAndDependencies.downstreamNodeIds,
    ],
    evidenceRefs: report.originAndProvenance.lineageIds,
    whatItMeans,
    shortAnswer,
    whatItAnswers,
    exactScope: {
      dimension: report.identification.matrixName,
      indicator: report.identification.fieldLabel,
      territory: report.identification.territoryName,
      period: report.identification.period,
      stratum: report.identification.stratum,
      grain: report.identification.grain,
      unit: report.valueAndSemantics.unit || 'adimensional',
      universe: opts?.universe ?? `${report.identification.territoryName} (${report.identification.period})`,
      definitionVersion: opts?.definitionVersion ?? `v${report.identification.version}`,
      axisRow: opts?.axisRow ?? report.identification.rowKey,
      axisColumn: opts?.axisColumn ?? report.identification.colKey,
    },
    originAndMethod: {
      originClass: report.originAndProvenance.originLabel,
      sourceOrMethod: howObtained,
      acquisitionStatus: opts?.acquisitionStatus,
      queriedAt: report.originAndProvenance.retrievedAt,
    },
    howItWasCalculated: {
      operationLabel: report.formulaAndCalculation.operationLabel,
      symbolicFormula: report.formulaAndCalculation.symbolicFormula,
      substitutedFormula: report.formulaAndCalculation.stepByStepSubstitution,
      inputsUsed: report.formulaAndCalculation.inputs.map((inp) => ({
        symbol: inp.symbol,
        label: inp.label,
        value: inp.value,
        unit: inp.unit,
        origin: inp.sourceRef,
      })),
      stepByStepLines: stepLines,
    },
    substantiveInterpretation: report.valueAndSemantics.semanticInterpretation,
    coverageAndQuality: {
      coverageText,
      observedCount: opts?.observedCount,
      simulatedCount: opts?.simulatedCount,
      missingCount: opts?.missingCount,
      totalCount: opts?.totalCount ?? null,
      coveragePct: opts?.coveragePct ?? null,
      masksSummary,
      statusLabel: `${report.originAndProvenance.epistemicState} / ${report.originAndProvenance.operationalStatus}`,
    },
    limitationsAndProhibitions: Array.from(new Set(baseLimitations.filter(Boolean))),
    missingnessAndRemediation: {
      isMissingOrBlocked,
      reason: report.qualityAndBlocks.missingOrBlockReason,
      remediation: opts?.remediation ?? report.qualityAndBlocks.recommendedAction,
      recommendedDatasets: report.qualityAndBlocks.recommendedDatasetIds,
    },
    technicalTrace: {
      targetRef: report.reportKey,
      snapshotRef: opts?.snapshotRef,
      lineageIds: report.originAndProvenance.lineageIds,
      scopeReceiptSha256: report.originAndProvenance.scopeReceiptSha256,
      contentSha256: report.originAndProvenance.sha256,
      compatRFactors: opts?.compatRFactors,
      dependencyInfo: {
        nodeId: report.revocationAndDependencies.nodeId,
        revoked: report.revocationAndDependencies.revoked,
        revocationReason: report.revocationAndDependencies.revocationReason,
        upstreamCount: report.revocationAndDependencies.upstreamNodeIds.length,
        downstreamCount: report.revocationAndDependencies.downstreamNodeIds.length,
      },
    },
  };
}

function buildMatrixViewExplanation(view: MatrixViewSpec, task: AnalysisTaskRecord): ExplanationContent {
  const total =
    view.provenanceSummary.realCount + view.provenanceSummary.syntheticCount + view.provenanceSummary.blockedCount;
  const pct = total > 0 ? Number((((view.provenanceSummary.realCount + view.provenanceSummary.syntheticCount) / total) * 100).toFixed(1)) : 0;
  const covText = `${view.provenanceSummary.realCount} real(is), ${view.provenanceSummary.syntheticCount} simulado(s), ${view.provenanceSummary.blockedCount} lacuna(s) (${pct}% preenchido)`;
  const whatItAnswers =
    view.viewKind === 'TEMPORAL_COMPARISON'
      ? `Mostra como os indicadores da dimensão ${view.matrixName} evoluíram entre os períodos analisados e quais variações (Δ e Δ%) são matematicamente admissíveis.`
      : view.viewKind === 'TERRITORIAL_COMPARISON'
        ? `Compara os indicadores da dimensão ${view.matrixName} entre territórios no mesmo período e estrato, sem misturar recortes.`
        : view.viewKind === 'PROJECTION_1D'
          ? `Resume cada indicador da dimensão ${view.matrixName} com sua operação agregada homogênea permitida.`
          : view.viewKind === 'PROJECTION_2D'
            ? `Cruza território e competência para um indicador específico da dimensão ${view.matrixName}.`
            : view.viewKind === 'BLOCKED_OR_EMPTY'
              ? `Explica por que a dimensão ${view.matrixName} está vazia ou fora do recorte executado nesta tarefa.`
              : `Apresenta todos os registros no grão contratual [${view.rowGrainKeys.join(', ')}] da dimensão ${view.matrixName}.`;

  const whatItMeans =
    view.emptyOrBlockReason ??
    `${view.title}: ${view.rows.length} linha(s) estruturada(s) sob status ${view.status}.`;

  return {
    targetType: 'VIEW',
    targetRef: view.viewId,
    taskRef: task.taskId,
    shortText: `${view.title} · ${covText}`,
    question: whatItAnswers,
    meaning: whatItMeans,
    scopeText: `${view.matrixName} | Território: ${task.territory} | Período: ${task.period} | Grão: ${view.rowGrainKeys.join(', ')}`,
    howObtained: 'Construção determinística a partir das células materializadas e lacunas Q_BLOCK da tarefa.',
    resultText: `${view.rows.length} linha(s) (${view.status})`,
    interpretation: whatItMeans,
    coverageText: covText,
    provenanceText: `${view.provenanceSummary.realCount} oficial(is), ${view.provenanceSummary.syntheticCount} simulado(s)`,
    validityText: view.status,
    whatItMeans,
    shortAnswer: `${view.title}: ${covText}`,
    whatItAnswers,
    exactScope: {
      dimension: view.matrixName,
      territory: task.territory,
      period: task.period,
      grain: view.rowGrainKeys.join(', '),
      indicator: view.selectedIndicatorId,
    },
    originAndMethod: {
      originClass:
        view.provenanceSummary.realCount > 0 && view.provenanceSummary.syntheticCount > 0
          ? 'HÍBRIDO'
          : view.provenanceSummary.syntheticCount > 0
            ? 'SINTÉTICO'
            : view.provenanceSummary.realCount > 0
              ? 'REAL'
              : 'SEM DADOS',
      sourceOrMethod: 'Visão matricial contratual gerada sem preenchimento silencioso de lacunas.',
    },
    howItWasCalculated: {
      operationLabel: view.viewKind,
      symbolicFormula: `Grão = [${view.rowGrainKeys.join(', ')}]`,
      substitutedFormula: `${view.rows.length} linha(s) × ${view.columns.length} coluna(s)`,
      inputsUsed: [],
      stepByStepLines: [view.subtitle, ...(view.disambiguationNote ? [view.disambiguationNote] : [])],
    },
    substantiveInterpretation: whatItMeans,
    coverageAndQuality: {
      coverageText: covText,
      observedCount: view.provenanceSummary.realCount,
      simulatedCount: view.provenanceSummary.syntheticCount,
      missingCount: view.provenanceSummary.blockedCount,
      totalCount: total,
      coveragePct: pct,
      masksSummary: 'Cada célula preserva suas próprias máscaras (observado, definido, admissível).',
      statusLabel: view.status,
    },
    limitationsAndProhibitions: [
      ...(view.emptyOrBlockReason ? [view.emptyOrBlockReason] : []),
      ...(view.disambiguationNote ? [view.disambiguationNote] : []),
      'Células vazias ou revogadas permanecem separadas e não são somadas nem convertidas em zero.',
    ],
    missingnessAndRemediation: {
      isMissingOrBlocked: view.viewKind === 'BLOCKED_OR_EMPTY' || view.status !== 'PASS',
      reason: view.emptyOrBlockReason,
      remediation: view.provenanceSummary.blockedCount > 0 ? 'Sincronizar ou fornecer os registros primários pendentes.' : null,
      recommendedDatasets: [],
    },
    technicalTrace: {
      targetRef: view.viewId,
      lineageIds: [],
    },
  };
}

function buildCauseOrientedRecommendedAction(blockReason: string | null | undefined): string | null {
  if (!blockReason) return null;
  const lower = blockReason.toLowerCase();
  if (/unidade|moeda|ano-base|intensiv|heterog[eê]ne/i.test(lower)) {
    return 'Selecione medidas com unidade e conceito comparáveis para este cálculo.';
  }
  if (/denominador|divis[aã]o por zero/i.test(lower)) {
    return 'Confira se a base numérica do denominador está disponível e diferente de zero no recorte escolhido.';
  }
  if (/contrato|n[aã]o execut[aá]vel|vizinhan[cç]a/i.test(lower)) {
    return 'Não existe uma regra validada para relacionar diretamente estas dimensões; consulte os resultados individuais de cada dimensão.';
  }
  if (/metadado|escopo|scopebinding|territ[oó]rio|per[ií]odo|gr[aã]o|universo/i.test(lower)) {
    return 'Confira a identidade territorial, o período e o nível de detalhe das informações incluídas no recorte.';
  }
  if (/revogad|f23/i.test(lower)) {
    return 'Uma informação utilizada foi substituída ou invalidada; consulte a versão válida ou solicite uma nova análise.';
  }
  if (/n[aã]o sintetiz[aá]vel|sem modelo/i.test(lower)) {
    return 'Consulte as informações documentais disponíveis e a lacuna indicada; este item depende de registro verificável e não admite simulação.';
  }
  return 'Consulte uma fonte oficial autorizada para este recorte ou selecione um indicador com informações disponíveis ou método de simulação admissível.';
}

export class MetaMatrixOrchestrator {
  private tasks = new Map<string, AnalysisTaskRecord>();

  public listTasks(): AnalysisTaskRecord[] {
    return Array.from(this.tasks.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getTask(taskId: string): AnalysisTaskRecord | undefined {
    return this.tasks.get(taskId);
  }

  /**
   * Builds the full typed SATYA F23 DependencyGraph G=(V,E) connecting ONLY the artifacts
   * actually produced by the selective execution plan (zero phantom operation/indicator nodes).
   */
  public buildTaskDependencyGraph(params: {
    taskId: string;
    createdAt: string;
    accessRecords: AccessRecord[];
    cells: MISUSDataCell[];
    evidences: EvidenceRecord[];
    claims: ClaimRecord[];
    targetMatrices: string[];
    executedModules?: {
      econ: boolean;
      scenarios: boolean;
      oecd: boolean;
    };
  }): DependencyGraph {
    const executed = params.executedModules ?? { econ: true, scenarios: true, oecd: true };
    const nodes: DependencyNode[] = [];
    const edges: DependencyEdge[] = [];
    const addNode = (node: DependencyNode, relation: string) => {
      nodes.push(node);
      node.supportWays.forEach((way, idx) => {
        for (const parentId of way) {
          edges.push({
            from: parentId,
            to: node.id,
            relation,
            supportWayIndex: idx,
            version: node.version,
          });
        }
      });
    };

    const accessIds = new Set(params.accessRecords.map((a) => a.accessId));
    const fallbackAccessId = params.accessRecords[params.accessRecords.length - 1]?.accessId ?? params.accessRecords[0]?.accessId;

    // 1. ACCESS_RECORD root nodes
    for (const acc of params.accessRecords) {
      addNode(
        {
          id: acc.accessId,
          type: 'ACCESS_RECORD',
          version: 1,
          label: `${acc.sourceName} (${acc.accessLevel})`,
          scope: acc.sourceId,
          valid: true,
          revoked: false,
          supportWays: [],
        },
        'ACCESS_ROOT',
      );
    }

    // 2. CELL nodes depending on their recorded access/lineage records
    const cellsByMatrix = new Map<string, string[]>();
    for (const cell of params.cells) {
      const cellParents = (cell.lineage_ids ?? []).filter((id) => accessIds.has(id));
      if (cellParents.length === 0 && fallbackAccessId) {
        cellParents.push(fallbackAccessId);
      }
      addNode(
        {
          id: cell.cell_id,
          type: 'CELL',
          version: cell.version ?? 1,
          label: `${cell.matrix_id}:${cell.variable_id}`,
          scope: `${cell.matrix_id}/${cell.territory}/${cell.period}`,
          valid: !cell.revoked,
          revoked: Boolean(cell.revoked),
          supportWays: cellParents.length > 0 ? [cellParents] : [],
        },
        'ACCESS_TO_CELL',
      );
      const list = cellsByMatrix.get(cell.matrix_id) ?? [];
      list.push(cell.cell_id);
      cellsByMatrix.set(cell.matrix_id, list);
    }

    // 3. EVIDENCE nodes depending on their accessRecord
    for (const ev of params.evidences) {
      const evParents: string[] = [];
      if (accessIds.has(ev.accessId)) evParents.push(ev.accessId);
      addNode(
        {
          id: ev.evidenceId,
          type: 'EVIDENCE',
          version: ev.version,
          label: ev.locator,
          scope: ev.scope,
          valid: !ev.revoked,
          revoked: ev.revoked,
          supportWays: evParents.length > 0 ? [evParents] : [],
        },
        'ACCESS_TO_EVIDENCE',
      );
    }

    // 4. MATRIX nodes for every target matrix AND every matrix that owns task cells
    const allMatrixIds = Array.from(new Set([...params.targetMatrices, ...cellsByMatrix.keys()]));
    const matrixNodeIds: string[] = [];
    for (const mi of allMatrixIds) {
      const matNodeId = `MAT-${params.taskId}-${mi}`;
      matrixNodeIds.push(matNodeId);
      const matCells = cellsByMatrix.get(mi) ?? [];
      const parents = matCells.length > 0 ? matCells : fallbackAccessId ? [fallbackAccessId] : [];
      addNode(
        {
          id: matNodeId,
          type: 'MATRIX',
          version: 1,
          label: `Matriz ${mi} (${params.taskId})`,
          scope: mi,
          valid: true,
          revoked: false,
          supportWays: parents.length > 0 ? [parents] : [],
        },
        'CELLS_TO_MATRIX',
      );
    }

    // 5. OPERATION & INDICATOR nodes ONLY for modules actually executed (NC20)
    const allCellIds = params.cells.map((c) => c.cell_id);
    const opEconId = `OP-${params.taskId}-ECON`;
    const opScenId = `OP-${params.taskId}-SCENARIOS`;
    const opOcdeId = `OP-${params.taskId}-OCDE`;
    const indOcdeId = `IND-${params.taskId}-OCDE`;
    const ev1Id = params.evidences[0]?.evidenceId;
    const ev2Id = params.evidences[1]?.evidenceId ?? ev1Id;

    if (executed.econ) {
      addNode(
        {
          id: opEconId,
          type: 'OPERATION',
          version: 1,
          label: 'MathematicalKernel:evaluateEconomicSUS',
          scope: 'MI14,MI15,MI16',
          valid: true,
          revoked: false,
          supportWays: ev1Id ? [[ev1Id, ...allCellIds.slice(0, 2)]] : allCellIds.length > 0 ? [allCellIds.slice(0, 2)] : [],
        },
        'INPUTS_TO_OPERATION',
      );
    }

    if (executed.scenarios) {
      const scenParents = [
        ...(ev2Id ? [ev2Id] : []),
        ...(executed.econ ? [opEconId] : allCellIds.slice(0, 2)),
      ];
      addNode(
        {
          id: opScenId,
          type: 'OPERATION',
          version: 1,
          label: 'ScenarioOptimizer:evaluateScenariosPlans (Planos A–G)',
          scope: 'MI18',
          valid: true,
          revoked: false,
          supportWays: scenParents.length > 0 ? [scenParents] : [],
        },
        'INPUTS_TO_OPERATION',
      );
    }

    if (executed.oecd) {
      addNode(
        {
          id: opOcdeId,
          type: 'OPERATION',
          version: 1,
          label: 'OECDCompositeEngine:computeOECDComposite (S01–S10)',
          scope: 'OCDE_JRC',
          valid: true,
          revoked: false,
          supportWays: allCellIds.length > 0 ? [allCellIds] : ev1Id ? [[ev1Id]] : [],
        },
        'INPUTS_TO_OPERATION',
      );
      addNode(
        {
          id: indOcdeId,
          type: 'INDICATOR',
          version: 1,
          label: 'Indicador Composto OCDE/JRC',
          scope: 'OCDE_JRC',
          valid: true,
          revoked: false,
          supportWays: [[opOcdeId]],
        },
        'OPERATION_TO_INDICATOR',
      );
    }

    // 7. CLAIM nodes depending on their evidences, upstream claims, and executed operations
    const claimIds: string[] = [];
    for (const cl of params.claims) {
      claimIds.push(cl.claimId);
      const parents = new Set<string>([...cl.evidenceIds, ...cl.dependsOnClaimIds]);
      if (cl.matrixId === 'MI16' && executed.econ) parents.add(opEconId);
      if (cl.matrixId === 'MI18' && executed.scenarios) parents.add(opScenId);
      const matNode = `MAT-${params.taskId}-${cl.matrixId}`;
      if (matrixNodeIds.includes(matNode)) parents.add(matNode);
      addNode(
        {
          id: cl.claimId,
          type: 'CLAIM',
          version: cl.version,
          label: cl.statement,
          scope: cl.matrixId,
          valid: !cl.revoked,
          revoked: cl.revoked,
          supportWays: parents.size > 0 ? [Array.from(parents)] : [],
        },
        'SUPPORTS_CLAIM',
      );
    }

    // 8. SYNTHESIS node depending on claims and executed indicator
    const synId = `SYN-${params.taskId}`;
    const synParents = [...claimIds, ...(executed.oecd ? [indOcdeId] : []), ...(claimIds.length === 0 && matrixNodeIds.length > 0 ? matrixNodeIds : [])];
    addNode(
      {
        id: synId,
        type: 'SYNTHESIS',
        version: 1,
        label: `Síntese Analítica (${params.taskId})`,
        scope: 'TASK_SYNTHESIS',
        valid: true,
        revoked: false,
        supportWays: synParents.length > 0 ? [synParents] : [],
      },
      'DERIVES_SYNTHESIS',
    );

    // 9. REPORT node depending on synthesis, claims, matrices, and executed indicator
    const rptId = `RPT-${params.taskId}`;
    const rptParents = [synId, ...(executed.oecd ? [indOcdeId] : []), ...claimIds, ...matrixNodeIds];
    addNode(
      {
        id: rptId,
        type: 'REPORT',
        version: 1,
        label: `Dossiê Institucional MISUS (${params.taskId})`,
        scope: 'REPORT_EXPORT',
        valid: true,
        revoked: false,
        supportWays: [rptParents],
      },
      'ASSEMBLES_REPORT',
    );

    return {
      graphId: `DAG-${params.taskId}`,
      version: 1,
      nodes,
      edges,
      createdAt: params.createdAt,
    };
  }

  /**
   * Executes a directed crossing K(from -> to) via ED10 MetaMatrixEngine with full Compat_r evaluation.
   * NC07 (§19): ZERO default demo keys are ever fabricated when leftKeys/rightKeys are omitted.
   */
  public executeMetamatrixCrossing(params: DirectedCrossingInput) {
    return executeDirectedCrossing(params);
  }

  /**
   * Runs a governed E01–E12 institutional analysis task ONLY on explicit user invocation (POST /api/tasks).
   * Enforces:
   *  - NC05 (§13): Strict REAL / SINTÉTICO / HÍBRIDO isolation (zero silent synthetic fallback in REAL;
   *    zero live external fetch in SINTÉTICO; explicit cell segregation in HÍBRIDO).
   *  - NC20 (§13): Question-driven selective execution under SATYA §02 proportionality (only executes
   *    matrices and modules genuinely demanded by the user's question, route, or explicit inputs).
   */
  public async runAnalysisTask(params: {
    title: string;
    question: string;
    territory: string;
    period: string;
    profileId: string;
    routeId: string;
    mode: ExecutionMode;
    seed?: number;
    omega0Only?: boolean;
    tryLiveOfficialSource?: boolean;
    model?: AllowedGeminiModel;
    highThinking?: boolean;
    forceDemoMode?: boolean;
    explicitModules?: AnalyticalModuleId[];
    explicitMatrices?: string[];
    realCells?: MISUSDataCell[];
    preResolvedSyntheticCells?: MISUSDataCell[];
    preResolvedAccessRecords?: AccessRecord[];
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
    useIsolatedDemoFixture?: boolean;
    purpose?: AnalysisPurpose;
    dataAccess?: DataAccessMode;
    territoryRef?: Territory;
    resolvedPeriod?: PeriodNormalization;
    coverageBreakdown?: CoverageBreakdown;
    requiredCellSpecs?: RequiredCellSpec[];
    engineBindings?: EngineInputBinding[];
    syncReport?: SyncJobReport;
    geminiDiscovery?: GeminiProposalBundle;
    hybridAuthorizationReason?: string;
    selection?: AnalysisSelectionV1;
    planPreview?: AnalysisPlanPreview;
    partitions?: Array<{
      territoryId: string;
      territoryName: string;
      period: string;
      stratumId: string;
      coverage: CoverageBreakdown;
    }>;
    bufferedGeneratorOverride?: (
      safePrompt: string,
      model: AllowedGeminiModel,
    ) => Promise<{ text: string; inputTokens?: number; outputTokens?: number }>;
  }): Promise<AnalysisTaskRecord> {
    const validation = satyaKernel.taskController.validateTaskInput(params);
    if (!validation.valid) {
      throw new Error(validation.issues.join(' '));
    }

    // Fail-closed validation of institutional profile (MIS-01–MIS-16) and explicit matrices (MI01–MI20) (§17, §18)
    const initialProfileCheck = validateProfileContract({
      profileId: params.profileId,
      routeId: params.routeId,
      targetMatrices: params.explicitMatrices,
    });
    if (!initialProfileCheck.valid) {
      throw new Error(initialProfileCheck.blockers.join(' | '));
    }
    if (Array.isArray(params.explicitMatrices)) {
      const invalidMatrix = params.explicitMatrices.find((m) => !isValidMatrixId(m));
      if (invalidMatrix) {
        throw new Error(
          `Matriz explícita inválida '${invalidMatrix}': apenas MI01–MI20 são admitidas (§17).`,
        );
      }
    }

    const taskId = `TASK-${Date.now()}`;
    const createdAt = new Date().toISOString();
    const seed = params.seed ?? 20260401;
    const route = ROUTES_METAMATRIX.find((r) => r.id === params.routeId) ?? ROUTES_METAMATRIX[4];
    const allowDemoFixture =
      (params.mode === 'SINTÉTICO' && params.useIsolatedDemoFixture !== false) ||
      params.useIsolatedDemoFixture === true;

    // Validate any user-supplied real cells strictly before planning/execution (NC05)
    const validatedSuppliedRealCells: MISUSDataCell[] = [];
    if (Array.isArray(params.realCells) && params.realCells.length > 0) {
      if (params.mode === 'SINTÉTICO') {
        throw new Error(
          'Isolamento NC05: Células reais não podem ser misturadas em uma execução SINTÉTICO. Use modo REAL ou HÍBRIDO explicitamente.',
        );
      }
      for (const rc of params.realCells) {
        const cellCheck = validateMISUSDataCell(rc);
        if (!cellCheck.valid) {
          throw new Error(
            `Célula real inválida (${rc.cell_id ?? 'sem ID'}): ${cellCheck.issues.map((i) => i.message).join(' | ')}`,
          );
        }
        if (rc.data_nature !== 'REAL') {
          throw new Error(
            `Isolamento NC05: Célula '${rc.cell_id}' fornecida em realCells possui data_nature='${rc.data_nature}' (exigido 'REAL').`,
          );
        }
        validatedSuppliedRealCells.push(rc);
      }
    }

    // 1. Question-driven Selective Execution Plan (NC20)
    const executionPlan = planSelectiveExecution({
      question: params.question,
      routeId: route.id,
      profileId: params.profileId,
      mode: params.mode,
      explicitModules: params.explicitModules,
      explicitMatrices: params.explicitMatrices,
      realCells: validatedSuppliedRealCells,
      scenarioPlans: params.scenarioPlans,
      oecdInput: params.oecdInput,
      economicInput: params.economicInput,
      mathMatrixInput: params.mathMatrixInput,
      ternaryInput: params.ternaryInput,
      useIsolatedDemoFixture: params.useIsolatedDemoFixture,
    });
    const targetMatrices = executionPlan.selectedMatrices;
    const profileValidation = validateProfileContract({
      profileId: params.profileId,
      routeId: route.id,
      targetMatrices,
    });
    const shouldRun = (mod: AnalyticalModuleId) => executionPlan.executedModuleIds.includes(mod);

    // 2. Strict Mode-Isolated Data Acquisition (NC05)
    const accessRecords: AccessRecord[] = [];
    const realCells: MISUSDataCell[] = [...validatedSuppliedRealCells];
    let externalFetchAttempted = false;
    let externalFetchBlockedBySyntheticMode = false;

    if (validatedSuppliedRealCells.length > 0) {
      accessRecords.push({
        accessId: `ACC-USER-REAL-${taskId}`,
        sourceId: 'USER_SUPPLIED_REAL_DATASET',
        sourceName: 'Conjunto Primário Real Fornecido pelo Usuário',
        url: `local://user-real-upload/${taskId}`,
        method: 'USER_UPLOAD_VALIDATED',
        timestamp: createdAt,
        httpStatus: null,
        accessLevel: 'ACCESS_DIRECT_STRUCTURED',
        sha256: null,
        byteLength: validatedSuppliedRealCells.length,
        notes: `${validatedSuppliedRealCells.length} célula(s) reais validadas via SchemaValidator (ED04).`,
      });
    }

    if (Array.isArray(params.preResolvedAccessRecords) && params.preResolvedAccessRecords.length > 0) {
      accessRecords.push(...params.preResolvedAccessRecords);
      externalFetchAttempted = true;
    }

    if (params.mode === 'SINTÉTICO') {
      if (params.tryLiveOfficialSource) {
        externalFetchBlockedBySyntheticMode = true;
      }
      if (accessRecords.length === 0) {
        accessRecords.push({
          accessId: `ACC-${Date.now()}-SYN`,
          sourceId: 'SYNTHETIC_MODE',
          sourceName: 'Modo Sintético Isolado Solicitado pelo Usuário',
          url: 'local://synthetic-engine',
          method: 'SYNTHETIC_PRNG',
          timestamp: createdAt,
          httpStatus: null,
          accessLevel: 'INDIRECT',
          sha256: null,
          byteLength: 0,
          notes: externalFetchBlockedBySyntheticMode
            ? 'Execução em modo SINTÉTICO (UNECE/ONS). Consulta externa ao vivo bloqueada por isolamento NC05.'
            : 'Execução explicitamente solicitada em modo SINTÉTICO isolado (UNECE/ONS).',
        });
      }
    } else if (params.tryLiveOfficialSource) {
      externalFetchAttempted = true;
      const resolvedTerritory = params.territoryRef ?? territoryCatalog.requireTerritory(undefined, params.territory);
      const normalizedPeriod = params.resolvedPeriod ?? normalizePeriodInterval(params.period);
      const { result } = await officialDatasetConnectors.syncDataset({
        datasetId: 'DS-IBGE-LOCALIDADES-MUN',
        territory: resolvedTerritory,
        period: normalizedPeriod,
      });
      if (result.accessRecord) accessRecords.push(result.accessRecord);
      if (result.cells.length > 0) {
        realCells.push(...result.cells);
      }
    } else if (realCells.length === 0 && accessRecords.length === 0) {
      accessRecords.push({
        accessId: `ACC-${Date.now()}-${params.mode === 'REAL' ? 'REAL-UNAVAIL' : 'HYBRID-GAP'}`,
        sourceId: 'LOCAL_EXECUTION_NO_EXTERNAL_FETCH',
        sourceName: 'Execução Local sem Consulta Externa Automática',
        url: 'local://misus/no-external-fetch',
        method: 'LOCAL_STATE_CHECK',
        timestamp: createdAt,
        httpStatus: null,
        accessLevel: params.mode === 'REAL' ? 'ACCESS_FAILED' : 'INDIRECT',
        sha256: null,
        byteLength: 0,
        notes:
          params.mode === 'REAL'
            ? 'Modo REAL estrito: sem dados reais fornecidos ou sincronizados localmente. Fallback sintético BLOQUEADO (fail-closed NC05).'
            : 'Modo HÍBRIDO autorizado: sem registros primários locais para este recorte; complemento sintético UNECE/ONS segregado e marcado.',
      });
    }

    // Generate synthetic cells ONLY for admissible key-level gaps (NEVER in private REAL mode, NEVER by whole-matrix skip!)
    let syntheticCells: MISUSDataCell[] = [];
    let syntheticRun: SyntheticRun | undefined;
    let syntheticFallbackBlocked = false;
    let resolvedCoverageBreakdown = params.coverageBreakdown;
    let resolvedRequiredCellSpecs = params.requiredCellSpecs;
    let resolvedTerritoryObj = params.territoryRef;
    let resolvedPeriodObj = params.resolvedPeriod;

    if (params.mode === 'REAL') {
      if (realCells.length === 0 || executionPlan.blockedModuleIds.length > 0) {
        syntheticFallbackBlocked = true;
      }
    } else if (Array.isArray(params.preResolvedSyntheticCells)) {
      // Key-level resolved synthetic cells provided by AutoDataOrchestrator (never overwriting real keys)
      syntheticCells = params.preResolvedSyntheticCells.filter((c) => c.data_nature === 'SINTÉTICO');
    } else if (params.mode === 'HÍBRIDO') {
      // Unified key-level pipeline (P03): resolve territory + period + key-level RequiredCellSpec[]
      if (!resolvedTerritoryObj && params.territory?.trim()) {
        try {
          resolvedTerritoryObj = territoryCatalog.requireTerritory(undefined, params.territory);
        } catch {
          resolvedTerritoryObj = undefined;
        }
      }
      if (!resolvedPeriodObj && params.period?.trim()) {
        try {
          resolvedPeriodObj = normalizePeriodInterval(params.period);
        } catch {
          resolvedPeriodObj = undefined;
        }
      }

      if (resolvedTerritoryObj && resolvedPeriodObj) {
        const localVerifiedReal = (misusDataStore.getAllByLayer().ANALYSIS_READY ?? []).filter(
          (c) =>
            c.data_nature === 'REAL' &&
            !c.revoked &&
            (c.scopeBinding
              ? c.scopeBinding.territoryId === resolvedTerritoryObj!.territory_id &&
                c.scopeBinding.period === resolvedPeriodObj!.canonical_period
              : c.territory === resolvedTerritoryObj!.name && c.period === resolvedPeriodObj!.canonical_period),
        );
        const existingRealIds = new Set(realCells.map((c) => c.cell_id));
        const combinedRealPool: MISUSDataCell[] = [
          ...realCells,
          ...localVerifiedReal.filter((c) => !existingRealIds.has(c.cell_id)),
        ];

        const specs = compileRequiredCellSpecs({
          targetMatrices: targetMatrices as MatrixId[],
          territory: resolvedTerritoryObj,
          period: resolvedPeriodObj,
        });
        const effectiveDataAccess: DataAccessMode =
          params.dataAccess ?? (params.tryLiveOfficialSource ? 'AUTHORIZED_REFRESH' : 'LOCAL_SNAPSHOT');
        const keyResolution = resolveRequiredCellsByKeyOperational({
          specs,
          period: resolvedPeriodObj,
          realCellsPool: combinedRealPool,
          seed,
          dataAccess: effectiveDataAccess,
        });

        for (const matched of keyResolution.realCells) {
          if (!existingRealIds.has(matched.cell_id)) {
            realCells.push(matched);
            existingRealIds.add(matched.cell_id);
          }
        }
        const suppliedRealMatrixVarKeys = new Set(
          realCells.map((c) => `${c.matrix_id}::${c.variable_id}`),
        );
        syntheticCells = keyResolution.syntheticCells.filter(
          (s) => !suppliedRealMatrixVarKeys.has(`${s.matrix_id}::${s.variable_id}`),
        );
        resolvedCoverageBreakdown = keyResolution.coverageBreakdown;
        resolvedRequiredCellSpecs = specs;
      } else {
        // Non-catalog label fallback (e.g. adversarial/test labels): preserve key-level non-overwrite and block non-synthesizable matrices
        const synthesizableMatrices = (targetMatrices as MatrixId[]).filter((m) => !NON_SYNTHESIZABLE_MATRICES.has(m));
        if (synthesizableMatrices.length > 0) {
          const synResult = syntheticDataEngine.generateSyntheticCells({
            territory: params.territory,
            period: params.period,
            seed,
            method: 'PARAMETRIC_MONTE_CARLO',
            whyNotReal:
              params.hybridAuthorizationReason ||
              'Modo híbrido automático: informações oficiais priorizadas; informações simuladas complementam somente as lacunas admissíveis.',
            realSourceAttempted: accessRecords[0]?.sourceName ?? 'Base local verificada (nenhuma consulta externa realizada)',
            realAccessStatus: accessRecords[0]?.accessLevel ?? 'INDIRECT',
            targetMatrices: synthesizableMatrices,
          });
          const realMatrixVarKeys = new Set(
            realCells.map((c) => `${c.matrix_id}::${c.variable_id}::${c.territory}::${c.period}::${c.stratum}`),
          );
          syntheticCells = synResult.cells.filter(
            (s) => !realMatrixVarKeys.has(`${s.matrix_id}::${s.variable_id}::${s.territory}::${s.period}::${s.stratum}`),
          );
          syntheticRun = synResult.run;
        }
      }
    } else {
      // Private/engine-level isolated SINTÉTICO test path (never reachable via operational HTTP routes)
      if (targetMatrices.length > 0) {
        const synResult = syntheticDataEngine.generateSyntheticCells({
          territory: params.territory,
          period: params.period,
          seed,
          method: 'PARAMETRIC_MONTE_CARLO',
          whyNotReal: 'Modo SINTÉTICO isolado executado em verificação controlada de isolamento.',
          realSourceAttempted: accessRecords[0]?.sourceName ?? 'Base local verificada (nenhuma consulta externa realizada)',
          realAccessStatus: accessRecords[0]?.accessLevel ?? 'INDIRECT',
          targetMatrices,
        });
        syntheticCells = synResult.cells;
        syntheticRun = synResult.run;
      }
    }

    if (syntheticCells.length > 0 && !syntheticRun) {
      syntheticRun = buildValidatedSyntheticRunForCells({
        territory: params.territory,
        period: params.period,
        seed,
        cells: syntheticCells,
        whyNotReal:
          params.hybridAuthorizationReason ||
          'Modo híbrido automático: informações oficiais priorizadas; informações simuladas complementam somente as lacunas admissíveis.',
        realSourceAttempted:
          accessRecords[0]?.sourceName ?? 'Base local verificada (nenhuma consulta externa realizada)',
        realAccessStatus: accessRecords[0]?.accessLevel ?? 'INDIRECT',
      });
    }

    const allCells: MISUSDataCell[] = [...realCells, ...syntheticCells];

    const isolationReport = evaluateModeIsolation({
      requestedMode: params.mode,
      cells: allCells,
      externalFetchAttempted,
      externalFetchBlockedBySyntheticMode,
      syntheticFallbackBlocked,
      blockedModuleIds: executionPlan.blockedModuleIds,
      hybridExplicitlyAuthorized: params.mode === 'HÍBRIDO',
    });

    const dataNature: DataNature = isolationReport.effectiveDataNature;
    const realDataObtained = realCells.length > 0;

    if (allCells.length > 0) {
      misusDataStore.ingestCells(allCells);
    }

    // 3. Selective execution of ONLY in-scope modules (NC20, D13 — bounded per-target isolation, systemic security stops propagate)
    const formulas: FormulaExplanation[] = [];
    const moduleIsolationGaps: StructuredAnalyticalGap[] = [];
    let scenarios: ScenarioEvaluationResult[] = [];
    let econ: ReturnType<typeof evaluateEconomicSUS> | null = null;
    let detCheck: ReturnType<typeof reconcileDeterminant> | null = null;
    let ternaryCheck: ReturnType<typeof evaluateTernaryBounds> | null = null;
    let oecdResult: OECDCompositeResult | undefined;

    const allCellProvenances = allCells.map((c) => c.provenance);

    if (shouldRun('SCENARIO_OPTIMIZER')) {
      const hasUserPlans = Array.isArray(params.scenarioPlans) && params.scenarioPlans.length > 0;
      if (!hasUserPlans && !allowDemoFixture) {
        scenarios = [];
      } else {
        try {
          scenarios = evaluateScenariosPlans({
            plans: params.scenarioPlans,
            omega0Only: Boolean(params.omega0Only),
            dataNature,
            seed,
            useIsolatedDemoFixture: !hasUserPlans && allowDemoFixture,
            parentProvenances: allCellProvenances.length > 0 ? allCellProvenances : undefined,
          });
        } catch (err) {
          if (isSystemicSecurityError(err)) throw err;
          moduleIsolationGaps.push({
            gapCode: 'OPERATOR_ISOLATED_ERROR',
            targetId: 'MODULE::SCENARIO_OPTIMIZER',
            matrixId: 'MI18',
            reasonCode: 'OPERATOR_ISOLATED_ERROR',
            reason: err instanceof Error ? err.message : 'Erro isolado na avaliação de cenários.',
            impact: 'Comparação de cenários isolada sem invalidar indicadores independentes.',
            recommendedAction: 'Revisar os parâmetros das alternativas comparativas sem descartar as demais dimensões.',
            recommendedDatasetIds: [],
          });
        }
      }
    }

    if (shouldRun('ECONOMIC_SUS')) {
      const econArgs =
        params.economicInput ??
        (allowDemoFixture
          ? {
              costA: 1200000,
              costB: 1380000,
              effectA: 100,
              effectB: 124,
              thresholdLambda: 40000,
              discountRate: 0.05,
              horizonYears: 5,
              cashInitial: 2.0,
              cashInflows: [4.0, 4.0, 4.0],
              cashOutflows: [3.8, 4.1, 3.7],
              budgetAuthorized: 6.0,
            }
          : null);
      if (econArgs) {
        try {
          econ = evaluateEconomicSUS(econArgs);
          formulas.push(...econ.formulas);
        } catch (err) {
          if (isSystemicSecurityError(err)) throw err;
          moduleIsolationGaps.push({
            gapCode: 'OPERATOR_ISOLATED_ERROR',
            targetId: 'MODULE::ECONOMIC_SUS',
            matrixId: 'MI16',
            reasonCode: 'OPERATOR_ISOLATED_ERROR',
            reason: err instanceof Error ? err.message : 'Erro isolado na avaliação econômica comparativa.',
            impact: 'Avaliação econômica isolada sem descartar as demais dimensões.',
            recommendedAction: 'Verificar custos, efetividade e horizonte financeiro das alternativas informadas.',
            recommendedDatasetIds: [],
          });
        }
      }
    }

    if (shouldRun('MATH_DETERMINANT_CHECK')) {
      const mat =
        params.mathMatrixInput ??
        (allowDemoFixture
          ? [
              [2, 1, 0],
              [1, 3, 1],
              [0, 1, 2],
            ]
          : null);
      if (mat) {
        try {
          detCheck = reconcileDeterminant(mat);
          formulas.push(detCheck.explanation);
        } catch (err) {
          if (isSystemicSecurityError(err)) throw err;
          moduleIsolationGaps.push({
            gapCode: 'OPERATOR_ISOLATED_ERROR',
            targetId: 'MODULE::MATH_DETERMINANT_CHECK',
            reasonCode: 'OPERATOR_ISOLATED_ERROR',
            reason: err instanceof Error ? err.message : 'Erro isolado no verificador de determinante.',
            impact: 'Verificador algébrico isolado sem descartar células nem síntese independentes.',
            recommendedAction: 'Conferir a matriz quadrada informada para validação algébrica.',
            recommendedDatasetIds: [],
          });
        }
      }
    }

    if (shouldRun('TERNARY_MISSINGNESS_BOUNDS')) {
      const vec: TernaryValue[] | null =
        params.ternaryInput ??
        (allCells.some((c) => c.value === null)
          ? allCells.map((c): TernaryValue => (c.value === null ? '⊥' : typeof c.value === 'number' && c.value > 0 ? 1 : 0))
          : allowDemoFixture
            ? [1, 1, 0, '⊥', 1, '⊥']
            : null);
      if (vec) {
        try {
          ternaryCheck = evaluateTernaryBounds(vec);
          formulas.push(ternaryCheck.explanation);
        } catch (err) {
          if (isSystemicSecurityError(err)) throw err;
          moduleIsolationGaps.push({
            gapCode: 'OPERATOR_ISOLATED_ERROR',
            targetId: 'MODULE::TERNARY_MISSINGNESS_BOUNDS',
            reasonCode: 'OPERATOR_ISOLATED_ERROR',
            reason: err instanceof Error ? err.message : 'Erro isolado na verificação ternária.',
            impact: 'Verificação ternária isolada sem descartar as demais células.',
            recommendedAction: 'Verificar o vetor ternário de entrada.',
            recommendedDatasetIds: [],
          });
        }
      }
    }

    if (shouldRun('OECD_COMPOSITE')) {
      const oecdInput: OECDCompositeInput | null =
        params.oecdInput ??
        (allowDemoFixture
          ? {
              units: [`${params.territory} — Norte`, `${params.territory} — Sul`, `${params.territory} — Leste`, `${params.territory} — Oeste`],
              indicators: [
                { id: 'IND-COB', name: 'Cobertura APS (%)', polarity: 1 },
                { id: 'IND-CAP', name: 'Capacidade Segura (%)', polarity: 1 },
                { id: 'IND-ESP', name: 'Tempo Médio de Espera (dias)', polarity: -1 },
              ],
              matrix: [
                [78.5, 84.0, 22.0],
                [91.2, 90.5, 11.0],
                [64.0, null, 34.0],
                [82.4, 79.0, 18.5],
              ],
              normalization: 'MIN_MAX',
              weighting: 'EQUAL',
              aggregation: 'LINEAR',
              imputation: 'MULTIPLE_IMPUTATION',
              seed,
              dataNature,
              sourceNote: `${params.territory} (${params.period}) — Matriz ${dataNature}`,
              parentProvenances: allCellProvenances.length > 0 ? allCellProvenances : undefined,
            }
          : null);
      if (oecdInput) {
        if (params.oecdInput && !params.oecdInput.parentProvenances && !params.oecdInput.cellNatures && allCellProvenances.length > 0) {
          oecdInput.parentProvenances = allCellProvenances;
        }
        try {
          oecdResult = computeOECDComposite(oecdInput);
          formulas.push(...oecdResult.formulas);
        } catch (err) {
          if (isSystemicSecurityError(err)) throw err;
          moduleIsolationGaps.push({
            gapCode: 'OPERATOR_ISOLATED_ERROR',
            targetId: 'MODULE::OECD_COMPOSITE',
            matrixId: 'MI18',
            reasonCode: 'OPERATOR_ISOLATED_ERROR',
            reason: err instanceof Error ? err.message : 'Erro isolado no indicador composto OCDE/JRC.',
            impact: 'Indicador composto isolado sem descartar indicadores primários independentes.',
            recommendedAction: 'Conferir a matriz multiterritorial de entrada (>= 3 unidades comparáveis).',
            recommendedDatasetIds: [],
          });
        }
      }
    }

    // 4. Record local deterministic computation/artifact access only when real data or local simulation ran
    const hasExecutableData = allCells.length > 0;
    const localArtifactAccess: AccessRecord = {
      accessId: `ACC-LOCAL-${taskId}`,
      sourceId: dataNature === 'REAL' ? accessRecords[0].sourceId : 'MISUS_LOCAL_ENGINE',
      sourceName:
        dataNature === 'REAL'
          ? accessRecords[0].sourceName
          : `Motor local determinístico MISUS (seed=${seed}, natureza=${dataNature})`,
      url: dataNature === 'REAL' ? accessRecords[0].url : `local://misus/task/${taskId}`,
      method: dataNature === 'REAL' ? accessRecords[0].method : 'LOCAL_DETERMINISTIC_COMPUTATION',
      timestamp: new Date().toISOString(),
      httpStatus: dataNature === 'REAL' ? accessRecords[0].httpStatus : null,
      accessLevel: hasExecutableData ? 'ACCESS_DIRECT_STRUCTURED' : 'ACCESS_FAILED',
      sha256: null,
      byteLength: allCells.length,
      notes: hasExecutableData
        ? `Artefato local estruturado da tarefa ${taskId} (${allCells.length} células: ${isolationReport.realCellsCount} reais, ${isolationReport.syntheticCellsCount} sintéticas; módulos=[${executionPlan.executedModuleIds.join(', ')}]).`
        : params.mode === 'REAL'
          ? `Nenhuma célula disponível em modo REAL estrito (${taskId}); fallback sintético bloqueado por NC05.`
          : `Nenhuma célula materializada para o recorte (${taskId}): sem registros oficiais verificados disponíveis e dimensões requeridas sem cobertura simulada admissível.`,
    };
    accessRecords.push(localArtifactAccess);

    // 5. Build ONLY claims corresponding to executed modules (or explicit insufficiency claim whenever 0 cells exist)
    const claims: ClaimRecord[] = [];
    const draftEvidences: EvidenceRecord[] = [];
    const primaryAccessForEv1 =
      dataNature === 'REAL' && accessRecords[0].accessLevel !== 'ACCESS_FAILED'
        ? accessRecords[0]
        : localArtifactAccess;

    if (!hasExecutableData) {
      const insuffStatement =
        params.mode === 'REAL'
          ? `Recorte ${params.territory} (${params.period}) em modo REAL estrito sem dados primários verificados; execução fail-closed sem fallback sintético (NC05).`
          : `Recorte ${params.territory} (${params.period}) sob política híbrida sem registros primários oficiais verificados e sem células simuladas admissíveis para as dimensões selecionadas (${targetMatrices.join(', ')}); lacuna preservada explicitamente.`;
      claims.push({
        claimId: `CLM-${taskId}-01`,
        statement: insuffStatement,
        category: 'DECLARATIVO',
        matrixId: (targetMatrices[0] as MatrixId) ?? 'MI01',
        period: params.period,
        epistemicState: 'INSUFICIENTE',
        operationalStatus: 'INSUFFICIENT',
        satyaOperationalStatus: 'ACESSO_INDISPONÍVEL',
        dataNature,
        evidenceIds: [`EV-${taskId}-01`],
        dependsOnClaimIds: [],
        version: 1,
        revoked: false,
      });
      draftEvidences.push({
        evidenceId: `EV-${taskId}-01`,
        sourceId: accessRecords[0].sourceId,
        accessId: accessRecords[0].accessId,
        locator: `${accessRecords[0].sourceId} @ ${params.period}`,
        excerpt: accessRecords[0].notes,
        role: 'CONTEXT',
        scope: `METAMATRIZ:${params.territory}:${targetMatrices.join(',')}`,
        period: params.period,
        context:
          params.mode === 'REAL'
            ? `Modo REAL estrito bloqueou fallback sintético para ${taskId}.`
            : `Política híbrida sem dados primários oficiais verificados e sem cobertura simulada admissível para ${taskId}.`,
        claimIds: [`CLM-${taskId}-01`],
        admissible: false,
        admissibilityReason: 'Pendente avaliação Adm(e,c) em 8 fatores.',
        epistemicState: 'INSUFICIENTE',
        version: 1,
        revoked: false,
      });
    } else {
      const claim1Id = `CLM-${taskId}-01`;
      const ev1ClaimIds = [claim1Id];
      claims.push({
        claimId: claim1Id,
        statement: `Recorte ${params.territory} (${params.period}) avaliado seletivamente (${targetMatrices.join(', ')}) sob natureza ${dataNature} (${getOriginDisplayLabel(dataNature)}; ${isolationReport.realRatioPct}% real / ${isolationReport.syntheticRatioPct}% sintético).`,
        category: dataNature === 'REAL' ? 'EMPÍRICO' : 'METODOLÓGICO',
        matrixId: 'MI01',
        period: params.period,
        epistemicState: dataNature === 'REAL' ? 'OBSERVADO' : 'ESTIMADO',
        operationalStatus: 'PASS',
        satyaOperationalStatus: 'PROCESSADO',
        dataNature,
        evidenceIds: [`EV-${taskId}-01`],
        dependsOnClaimIds: [],
        version: 1,
        revoked: false,
      });

      if (econ) {
        const claim2Id = `CLM-${taskId}-02`;
        ev1ClaimIds.push(claim2Id);
        claims.push({
          claimId: claim2Id,
          statement: `RCEI do plano avaliado = R$ ${econ.rcei?.toFixed(2) ?? 'N/A'}/QALY; BML = R$ ${econ.bml.toFixed(2)} (não compensa vetos materiais).`,
          category: 'ANALÍTICO',
          matrixId: 'MI16',
          period: params.period,
          epistemicState: 'CALCULADO',
          operationalStatus: 'PASS',
          satyaOperationalStatus: 'PROCESSADO',
          dataNature,
          evidenceIds: [`EV-${taskId}-01`],
          dependsOnClaimIds: [claim1Id],
          version: 1,
          revoked: false,
        });
      }

      draftEvidences.push({
        evidenceId: `EV-${taskId}-01`,
        sourceId: primaryAccessForEv1.sourceId,
        accessId: primaryAccessForEv1.accessId,
        locator: `${primaryAccessForEv1.sourceId} @ ${params.period}`,
        excerpt: primaryAccessForEv1.notes,
        role: dataNature === 'REAL' ? 'PRIMARY_OBSERVATION' : 'SIMULATION_ARTIFACT',
        scope: `METAMATRIZ:${params.territory}:${targetMatrices.join(',')}`,
        period: params.period,
        context: `Execução seletiva ${taskId} sob natureza ${dataNature} (${getOriginDisplayLabel(dataNature)}); aviso SUS preservado.`,
        claimIds: ev1ClaimIds,
        admissible: false,
        admissibilityReason: 'Pendente avaliação Adm(e,c) em 8 fatores.',
        epistemicState: dataNature === 'REAL' ? 'OBSERVADO' : 'ESTIMADO',
        version: 1,
        revoked: false,
      });

      if (scenarios.length > 0) {
        const claimScenId = `CLM-${taskId}-03`;
        const deps = [claim1Id, ...(econ ? [`CLM-${taskId}-02`] : [])];
        claims.push({
          claimId: claimScenId,
          statement: `Fronteira de Pareto admissível: [${scenarios.filter((s) => s.paretoEfficient).map((s) => `Plano ${s.planId}`).join(', ')}]. Vetos não-compensatórios preservados (MI14/MI15/MI10).`,
          category: 'ANALÍTICO',
          matrixId: 'MI18',
          period: params.period,
          epistemicState: 'CALCULADO',
          operationalStatus: 'PASS',
          satyaOperationalStatus: 'PROCESSADO',
          dataNature,
          evidenceIds: [`EV-${taskId}-02`],
          dependsOnClaimIds: deps,
          version: 1,
          revoked: false,
        });
        draftEvidences.push({
          evidenceId: `EV-${taskId}-02`,
          sourceId: localArtifactAccess.sourceId,
          accessId: localArtifactAccess.accessId,
          locator: `ScenarioOptimizer:ED13 (Planos A–G, seed=${seed})`,
          excerpt: `Planos admissíveis: ${scenarios.filter((s) => s.admissible).map((s) => s.planId).join(', ')}. Vetos rígidos aplicados sem compensação.`,
          role: 'COMPUTATIONAL_ARTIFACT',
          scope: `METAMATRIZ:${params.territory}:MI18`,
          period: params.period,
          context: `Avaliação determinística de carteira sob AX03/AX06/AX09 (natureza=${dataNature}).`,
          claimIds: [claimScenId],
          admissible: false,
          admissibilityReason: 'Pendente avaliação Adm(e,c) em 8 fatores.',
          epistemicState: 'CALCULADO',
          version: 1,
          revoked: false,
        });
      }
    }

    const accessMap = new Map(accessRecords.map((a) => [a.accessId, a]));
    const evidences: EvidenceRecord[] = draftEvidences.map((ev) => {
      const targetClaim = claims.find((c) => ev.claimIds.includes(c.claimId)) ?? claims[0];
      const adm = satyaKernel.evidenceValidator.evaluateAdmissibility(ev, accessMap.get(ev.accessId), targetClaim);
      return {
        ...ev,
        admissible: adm.admissible,
        admissibilityReason: adm.reason,
        admissibilityFactors: adm.factors,
      };
    });

    const readerReceipts = corpusReader.getReceiptBundle();
    const corpusReceipts = readerReceipts.ingestionReceipt
      ? readerReceipts
      : (satyaKernel.getBoundCorpusReceipts() ?? readerReceipts);
    const contractBuilt = satyaKernel.taskController.buildAndValidateTaskContract({
      taskId,
      question: params.question,
      territory: params.territory,
      period: params.period,
      profileId: params.profileId,
      routeId: route.id,
      targetMatrices,
      policyVersion: satyaKernel.policy.kernelVersion,
      corpusSnapshotHash: corpusReceipts.ingestionReceipt?.corpusSnapshotHash ?? null,
    });
    const taskContract = {
      ...contractBuilt.contract,
      required_methods: executionPlan.executedModuleIds,
      workflow_phase: 'AUDITED' as const,
      satya_operational_status: 'PROCESSADO' as const,
    };

    const mathChecksPassed =
      (detCheck ? detCheck.reconciled : true) && (econ ? !econ.cashVetoTriggered : true);
    const logicChecksPassed = ternaryCheck
      ? ternaryCheck.lowerBoundNPlus <= ternaryCheck.upperBoundNPlus
      : true;

    // 6a. Pre-synthesis SATYA Kernel verification (non-disableable, enforcing OBL-07 isolation & fail-closed REAL)
    const preSatyaReport = satyaKernel.verifyTask({
      taskId,
      cells: allCells,
      evidences,
      claims,
      accessRecords,
      mathChecksPassed,
      logicChecksPassed,
      vetoViolations: [],
      dataNature,
      corpusReceipts,
      taskContract,
      isolationReport,
    });

    const originDescriptionByNature: Record<DataNature, string> = {
      REAL: 'informações reais obtidas de fontes oficiais',
      'SINTÉTICO': 'informações simuladas exclusivamente para fins demonstrativos ou analíticos',
      'HÍBRIDO': 'combinação de informações reais e informações simuladas ou estimadas',
      IMPUTADO: 'informações estimadas para preencher lacunas nos dados',
    };

    // Build decision-oriented structural summaries (§11.2, §11.3, P05.5 — zero Math.max distortion, honest denominators)
    const coverageEntries = resolvedCoverageBreakdown?.entries ?? params.coverageBreakdown?.entries ?? [];
    const formatValHuman = (v: number | string | null): string =>
      typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? 'sem dado');

    const matrixSummaries: TaskMatrixSummary[] = targetMatrices.map((mId) => {
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const matCells = allCells.filter((c) => c.matrix_id === mId);
      const matEntries = coverageEntries.filter((e) => e.matrix_id === mId);
      const obsCells = matCells.filter((c) => c.data_nature === 'REAL');
      const synCells = matCells.filter((c) => c.data_nature === 'SINTÉTICO');
      const blockedEntries = matEntries.filter((e) => e.bucket === 'Q_BLOCK');

      const observedCount =
        matEntries.length > 0 ? matEntries.filter((e) => e.bucket === 'Q_REAL').length : obsCells.length;
      const syntheticCount =
        matEntries.length > 0 ? matEntries.filter((e) => e.bucket === 'Q_SYNTH').length : synCells.length;
      const blockedCount = blockedEntries.length;
      const requiredCount = observedCount + syntheticCount + blockedCount;

      let status: TaskMatrixSummary['status'] = 'INSUFFICIENT';
      if (observedCount > 0 && blockedCount === 0 && syntheticCount === 0) {
        status = 'OBSERVED';
      } else if (observedCount > 0 || syntheticCount > 0) {
        status =
          blockedCount > 0
            ? 'PARTIAL'
            : syntheticCount > 0 && observedCount === 0
              ? 'SYNTHETIC'
              : 'PARTIAL';
      } else {
        status = 'INSUFFICIENT';
      }

      const headlineFindings = matCells.map(
        (c) =>
          `${c.variable_name}: ${formatValHuman(c.value)}${c.unit ? ` ${c.unit}` : ''} (${c.data_nature === 'REAL' ? 'observado oficial' : 'simulado controlado'})`,
      );
      const blockReasons = blockedEntries
        .map((e) => e.reason)
        .filter((r): r is string => Boolean(r));

      return {
        matrixId: mId as MatrixId,
        matrixName: matMeta?.name ?? mId,
        status,
        observedCount,
        syntheticCount,
        blockedCount,
        missingCount: blockedCount,
        requiredCount,
        denominatorKnown: requiredCount > 0,
        hasAdmissibleData: observedCount > 0 || syntheticCount > 0,
        headlineFindings,
        keyFindings: headlineFindings,
        interpretationRule:
          matMeta?.functionSummary ??
          'Avaliar indicadores desta dimensão estritamente dentro do recorte territorial e temporal selecionado.',
        blockReasons,
      };
    });

    const dataGaps: TaskDataGapSummary[] = coverageEntries
      .filter((e) => e.bucket === 'Q_BLOCK')
      .map((e) => {
        const spec = matchRequiredSpecForEntry(resolvedRequiredCellSpecs ?? params.requiredCellSpecs, e);
        const dsList = spec?.dataset_priority ?? [];
        return {
          specKey: e.spec_key,
          matrixId: e.matrix_id,
          variableId: e.variable_id,
          variableName: spec?.variable_name ?? e.variable_id,
          reason: e.reason || 'Sem registro oficial verificado para a chave lógica solicitada.',
          recommendedAction:
            dsList.length > 0
              ? `Sincronizar fonte oficial (${dsList.join(', ')}) ou fornecer base primária verificada para este território e competência.`
              : 'Fornecer registro primário verificado para este território e competência.',
          recommendedDatasetIds: dsList,
        };
      });

    // Structured gaps list (combining data gaps + any bounded isolated module errors)
    const structuredGaps: StructuredAnalyticalGap[] = [
      ...coverageEntries
        .filter((e) => e.bucket === 'Q_BLOCK')
        .map((e): StructuredAnalyticalGap => {
          const spec = matchRequiredSpecForEntry(resolvedRequiredCellSpecs ?? params.requiredCellSpecs, e);
          const dsList = spec?.dataset_priority ?? [];
          return {
            gapCode: e.acquisition_outcome ?? 'MISSING_REQUIRED_CELL',
            targetId: `SPEC::${e.spec_key}`,
            matrixId: e.matrix_id as MatrixId,
            variableId: e.variable_id,
            specKey: e.spec_key,
            reasonCode: e.acquisition_outcome ?? 'MISSING_REQUIRED_CELL',
            acquisitionOutcome: e.acquisition_outcome as DataAcquisitionOutcome | undefined,
            reason: e.reason || 'Sem registro oficial verificado para a chave lógica solicitada.',
            impact: 'Chave lógica ausente preservada como lacuna sem interpolação silenciosa.',
            recommendedAction:
              dsList.length > 0
                ? `Sincronizar fonte oficial (${dsList.join(', ')}) ou fornecer base primária verificada.`
                : 'Fornecer registro primário verificado para este território e competência.',
            recommendedDatasetIds: dsList,
          };
        }),
      ...moduleIsolationGaps,
    ];

    // P07.1 + Continuity §08–§12: Full 20×20 Metamatrix K inventory with selective in-scope evaluation
    // Out-of-scope positions are honestly marked NOT_EVALUATED (never falsely INSUFFICIENT_DATA / BLOCKED).
    const pairKeySet = new Set<string>();
    const pairsToEvaluate: Array<[MatrixId, MatrixId]> = [];
    const validTargetMatrices = targetMatrices.filter(isValidMatrixId);
    for (const fromM of MATRIX_IDS) {
      for (const toM of MATRIX_IDS) {
        const pk = `${fromM}->${toM}`;
        if (!pairKeySet.has(pk)) {
          pairKeySet.add(pk);
          pairsToEvaluate.push([fromM, toM]);
        }
      }
    }

    const directedRelations: DirectedRelationExecutionRecord[] = [];
    const relationships: TaskRelationshipSummary[] = [];
    const selectedMatrixSet = new Set<MatrixId>(validTargetMatrices);

    for (const [fromM, toM] of pairsToEvaluate) {
      const resolved = resolveMetamatrixCell(fromM, toM);
      const fromName = formatMatrixHumanName(fromM);
      const toName = formatMatrixHumanName(toM);
      const inSelectedScope = selectedMatrixSet.has(fromM) && selectedMatrixSet.has(toM);

      if (!inSelectedScope) {
        directedRelations.push({
          from: fromM,
          to: toM,
          gridStatus: resolved.gridCell.status,
          executableInCatalog: resolved.gridCell.executable,
          isDiagonal: resolved.gridCell.isDiagonal,
          diagonalIsIdentity: false,
          contractId: resolved.gridCell.contractId,
          route: resolved.gridCell.route,
          operatorType: resolved.gridCell.operatorType,
          reverseExists: resolved.gridCell.reverseExists,
          nonSymmetricConfirmed: resolved.gridCell.nonSymmetricConfirmed,
          executionStatus: 'NOT_EVALUATED',
          compatR: null,
          joinAnalysis: null,
          summary: `Relação entre ${fromName} e ${toName} fora do recorte selecionado nesta análise (não avaliada).`,
          blockers: [],
          reportKey: `K::${fromM}::${toM}`,
          reasonCode: 'NOT_EVALUATED_OUT_OF_SCOPE',
        });
        continue;
      }

      const fromCells = allCells.filter((c) => c.matrix_id === fromM);
      const toCells = allCells.filter((c) => c.matrix_id === toM);

      let crossing: ReturnType<typeof executeDirectedCrossing> | null = null;
      let crossingError: string | null = null;
      try {
        crossing = executeDirectedCrossing({
          fromMatrix: fromM,
          toMatrix: toM,
          leftCells: fromCells,
          rightCells: toCells,
          strictFactualMode: true,
          verifyScopeReceipt: verifyCellScopeReceipt,
          bridgeWeights: params.selection?.bridgeWeights,
          allowPeriodBridge: params.selection?.allowPeriodBridge,
          allowTerritoryBridge: params.selection?.allowTerritoryBridge,
        });
      } catch (err) {
        if (isSystemicSecurityError(err)) throw err;
        crossingError = err instanceof Error ? err.message : 'Erro isolado ao avaliar cruzamento dirigido.';
        structuredGaps.push({
          gapCode: 'OPERATOR_ISOLATED_ERROR',
          targetId: `K::${fromM}::${toM}`,
          matrixId: fromM,
          reasonCode: 'OPERATOR_ISOLATED_ERROR',
          reason: crossingError,
          impact: `Cruzamento dirigido entre ${fromName} e ${toName} isolado sem afetar demais relações.`,
          recommendedAction: `Inspecionar os dados de ${fromName} e ${toName} separadamente.`,
          recommendedDatasetIds: [],
        });
      }

      if (!crossing) {
        directedRelations.push({
          from: fromM,
          to: toM,
          gridStatus: resolved.gridCell.status,
          executableInCatalog: resolved.gridCell.executable,
          isDiagonal: resolved.gridCell.isDiagonal,
          diagonalIsIdentity: false,
          contractId: resolved.gridCell.contractId,
          route: resolved.gridCell.route,
          operatorType: resolved.gridCell.operatorType,
          reverseExists: resolved.gridCell.reverseExists,
          nonSymmetricConfirmed: resolved.gridCell.nonSymmetricConfirmed,
          executionStatus: 'BLOCKED_COMPAT_R',
          compatR: null,
          joinAnalysis: null,
          summary: `Erro isolado ao avaliar relação entre ${fromName} e ${toName}: ${crossingError}`,
          blockers: [crossingError ?? 'Erro isolado no operador relacional.'],
          reportKey: `K::${fromM}::${toM}`,
          reasonCode: 'OPERATOR_ISOLATED_ERROR',
        });
        if (fromM !== toM) {
          relationships.push({
            fromMatrix: fromM,
            toMatrix: toM,
            status: 'BLOQUEADA',
            summary: `Erro isolado ao avaliar relação entre ${fromName} e ${toName}.`,
            reason: crossingError ?? 'Erro isolado no operador relacional.',
            blockers: [crossingError ?? 'Erro isolado no operador relacional.'],
            reasonCode: 'OPERATOR_ISOLATED_ERROR',
          });
        }
        continue;
      }

      let executionStatus: DirectedRelationExecutionRecord['executionStatus'];
      if (!resolved.gridCell.executable) {
        executionStatus =
          resolved.gridCell.status === 'CANDIDATE_NEIGHBORHOOD'
            ? 'BLOCKED_CANDIDATE'
            : 'FORBIDDEN_UNCONTRACTED';
      } else if (crossing.compatR.compatValue === 1) {
        executionStatus = crossing.partialExecution ? 'PARTIALLY_EXECUTED' : 'COMPATIBLE';
      } else if (
        crossing.reasonCode === 'PROVENANCE_GAP' ||
        crossing.reasonCode === 'K02_MISSING_LEFT_DATA' ||
        crossing.reasonCode === 'K02_MISSING_RIGHT_DATA' ||
        crossing.reasonCode === 'K02_MISSING_BOTH_DATA' ||
        ((crossing.operatorDispatched === 'RELATIONAL_JOIN' || crossing.operatorDispatched === 'SELF_TRANSFORM') &&
          (fromCells.length === 0 || toCells.length === 0))
      ) {
        executionStatus = 'INSUFFICIENT_DATA';
      } else {
        executionStatus = 'BLOCKED_COMPAT_R';
      }

      let summaryText: string;
      if (executionStatus === 'COMPATIBLE') {
        if (crossing.operatorDispatched === 'SEMANTIC_DICTIONARY') {
          summaryText = `Dicionário semântico aplicado de ${fromName} sobre ${toName} (operação semântica sem junção relacional).`;
        } else if (crossing.operatorDispatched === 'PROVENANCE_GOVERNANCE') {
          summaryText = `Auditoria de proveniência e rastreabilidade confirmada entre ${fromName} e ${toName}.`;
        } else {
          summaryText = `Relação compatível entre ${fromName} e ${toName} (${crossing.compatR.compatibleJoinPairsJr} par(es) compatíveis no mesmo recorte).`;
        }
      } else if (executionStatus === 'PARTIALLY_EXECUTED') {
        const vp =
          crossing.compatR.partitionReconciliation?.validPartitions.length ??
          crossing.compatR.compatibleJoinPairsJr;
        const qp = crossing.compatR.partitionReconciliation?.quarantinedPartitions.length ?? 0;
        summaryText = `Relação executada parcialmente entre ${fromName} e ${toName}: ${vp} partição(ões) válidas e ${qp} partição(ões) em quarentena preservada.`;
      } else if (executionStatus === 'INSUFFICIENT_DATA') {
        if (crossing.reasonCode === 'PROVENANCE_GAP') {
          const auditedName = fromM === 'MI20' ? toName : fromName;
          summaryText = `Ainda não há registros materializados em ${auditedName} para verificar proveniência neste recorte (lacuna específica sem bloquear demais dimensões).`;
        } else if (crossing.reasonCode === 'K02_MISSING_LEFT_DATA' || (fromCells.length === 0 && toCells.length > 0)) {
          summaryText = `Sem dados na dimensão de origem (${fromName}) para relacionar com ${toName} neste recorte.`;
        } else if (crossing.reasonCode === 'K02_MISSING_RIGHT_DATA' || (fromCells.length > 0 && toCells.length === 0)) {
          summaryText = `Sem dados na dimensão de destino (${toName}) para relacionar a partir de ${fromName} neste recorte.`;
        } else {
          summaryText = `Sem dados suficientes em ambas as dimensões (${fromName} e ${toName}) para calcular esta relação no recorte escolhido.`;
        }
      } else if (executionStatus === 'BLOCKED_CANDIDATE') {
        summaryText = `Não existe contrato direto validado entre ${fromName} e ${toName} (vizinhança apenas catalogada).`;
      } else if (executionStatus === 'FORBIDDEN_UNCONTRACTED') {
        const chain = findContractedChain(fromM, toM, 3);
        summaryText = chain.found
          ? `Não existe contrato direto entre ${fromName} e ${toName}; há cadeia contratada indireta via ${chain.path.map(formatMatrixHumanName).join(' → ')}.`
          : `Não existe regra contratada para relacionar diretamente ${fromName} e ${toName}.`;
      } else {
        summaryText = `Relação bloqueada por incompatibilidade entre ${fromName} e ${toName}: ${crossing.blockers.join(' | ')}`;
      }

      const relRecord: DirectedRelationExecutionRecord = {
        from: fromM,
        to: toM,
        gridStatus: resolved.gridCell.status,
        executableInCatalog: resolved.gridCell.executable,
        isDiagonal: resolved.gridCell.isDiagonal,
        diagonalIsIdentity: false,
        contractId: resolved.gridCell.contractId,
        route: resolved.gridCell.route,
        operatorType: resolved.gridCell.operatorType,
        operatorDispatched: crossing.operatorDispatched,
        reverseExists: resolved.gridCell.reverseExists,
        nonSymmetricConfirmed: resolved.gridCell.nonSymmetricConfirmed,
        executionStatus,
        compatR: crossing.compatR,
        joinAnalysis: crossing.joinAnalysis,
        summary: summaryText,
        blockers: crossing.blockers,
        reportKey: `K::${fromM}::${toM}`,
        reasonCode: crossing.reasonCode ?? undefined,
      };
      directedRelations.push(relRecord);

      if (fromM !== toM) {
        const relStatus: TaskRelationshipSummary['status'] =
          executionStatus === 'COMPATIBLE'
            ? 'COMPATIVEL'
            : executionStatus === 'PARTIALLY_EXECUTED'
              ? 'PARCIALMENTE_EXECUTADA'
              : executionStatus === 'INSUFFICIENT_DATA'
                ? 'SEM_DADOS'
                : executionStatus === 'FORBIDDEN_UNCONTRACTED' || executionStatus === 'BLOCKED_CANDIDATE'
                  ? 'NAO_CONTRATADA'
                  : 'BLOQUEADA';
        relationships.push({
          fromMatrix: fromM,
          toMatrix: toM,
          status: relStatus,
          summary: summaryText,
          reason: summaryText,
          blockers: crossing.blockers,
          reasonCode: crossing.reasonCode ?? undefined,
          operatorDispatched: crossing.operatorDispatched,
        });
      }
    }

    // Exact separated counts over all 400 positions (evaluatedInScope + notEvaluated = 400)
    const inScopeRels = directedRelations.filter((r) => r.executionStatus !== 'NOT_EVALUATED');
    const relationSummaryCounts: RelationSummaryCounts = {
      evaluatedInScope: inScopeRels.length,
      executed: inScopeRels.filter(
        (r) => r.executionStatus === 'COMPATIBLE' || r.executionStatus === 'PARTIALLY_EXECUTED',
      ).length,
      compatible: inScopeRels.filter((r) => r.executionStatus === 'COMPATIBLE').length,
      partiallyExecuted: inScopeRels.filter((r) => r.executionStatus === 'PARTIALLY_EXECUTED').length,
      blockedCompatR: inScopeRels.filter((r) => r.executionStatus === 'BLOCKED_COMPAT_R').length,
      insufficientData: inScopeRels.filter((r) => r.executionStatus === 'INSUFFICIENT_DATA').length,
      uncontracted: inScopeRels.filter((r) => r.executionStatus === 'FORBIDDEN_UNCONTRACTED').length,
      candidateBlocked: inScopeRels.filter((r) => r.executionStatus === 'BLOCKED_CANDIDATE').length,
      notEvaluated: directedRelations.filter((r) => r.executionStatus === 'NOT_EVALUATED').length,
    };

    // Evaluate all 5 simultaneous hyperedges H1–H5 preserving multi-period/multi-territory cells (T18 — never collapse to mCells[0])
    const hyperedgeIdsToEval = Array.from(
      new Set<HyperedgeId>([
        ...(params.selection?.hyperedgeIds ?? []),
        ...HYPEREDGES_H.map((h) => h.id as HyperedgeId),
      ]),
    );
    const hyperedgeEvaluations: HyperedgeEvaluationResult[] = hyperedgeIdsToEval.map((hid) => {
      const spec = HYPEREDGES_H.find((h) => h.id === hid)!;
      const inputsByMatrix: Partial<Record<MatrixId, HyperedgeMatrixInput>> = {};
      for (const mId of spec.matrices.filter(isValidMatrixId)) {
        const mCells = allCells.filter((c) => c.matrix_id === mId);
        if (mCells.length > 0) {
          const keys = Array.from(
            new Set(
              mCells
                .map((c) => extractRelationalKeyFromCell(c, true, verifyCellScopeReceipt))
                .filter(Boolean),
            ),
          );
          inputsByMatrix[mId] = {
            keys,
            cells: mCells,
          };
        }
      }
      return evaluateHyperedge({
        hyperedgeId: hid,
        inputsByMatrix,
        bridgeWeights: params.selection?.bridgeWeights,
        strictFactualMode: true,
        verifyScopeReceipt: verifyCellScopeReceipt,
      });
    });

    // Build per-target AnalyticalEnvelope[] preserving partial valid results alongside honest gaps (§10–§13)
    const envelopes: AnalyticalEnvelope[] = [];
    for (const ms of matrixSummaries) {
      const matCells = allCells.filter((c) => c.matrix_id === ms.matrixId);
      const obsNumeric = matCells.filter((c) => c.data_nature === 'REAL' && typeof c.value === 'number' && Number.isFinite(c.value));
      const synNumeric = matCells.filter((c) => c.data_nature === 'SINTÉTICO' && typeof c.value === 'number' && Number.isFinite(c.value));
      const matGaps = structuredGaps.filter((g) => g.matrixId === ms.matrixId);
      const denominatorKnown = ms.requiredCount > 0;
      const coveragePct = denominatorKnown
        ? Number((((ms.observedCount + ms.syntheticCount) / ms.requiredCount) * 100).toFixed(2))
        : null;

      let outputKind: OutputKind;
      let envelopeValue: number | string | null = null;
      let envelopeUnit: string = matCells[0]?.unit ?? 'unidade';
      let envelopeInterval: AnalyticalEnvelope['interval'] = null;
      let envelopeSummary: string;
      let envelopeEpistemic: EpistemicState;
      let envelopeOpStatus: OperationalStatus;
      let envelopeDataNature: DataNature | 'NONE';
      let envelopeDerivedFromSim = false;

      // Check if homogeneous additive observed values + missing keys warrant an honest lower-bound interval
      const obsUnits = new Set(obsNumeric.map((c) => c.unit.trim()));
      const allNonNegAdditive =
        obsNumeric.length > 0 &&
        obsUnits.size === 1 &&
        obsNumeric.every((c) => typeof c.value === 'number' && c.value >= 0) &&
        !/%|taxa|raz[aã]o|índice|indice|por\s*100/i.test(obsNumeric[0]?.unit ?? '');

      if (ms.observedCount > 0 && ms.syntheticCount === 0 && ms.missingCount === 0) {
        outputKind = 'EXACT_VALUE';
        envelopeValue = obsNumeric.length === 1 ? (obsNumeric[0]!.value as number) : obsNumeric.length;
        envelopeEpistemic = 'OBSERVADO';
        envelopeOpStatus = 'PASS';
        envelopeDataNature = 'REAL';
        envelopeSummary = `${ms.matrixName}: ${ms.observedCount} indicador(es) oficial(is) observado(s) sem lacunas neste recorte.`;
      } else if (ms.observedCount > 0 && ms.syntheticCount === 0 && ms.missingCount > 0) {
        if (allNonNegAdditive) {
          const partialItems = [
            ...obsNumeric.map((c) => ({ id: c.cell_id, value: c.value as number, dataNature: c.data_nature })),
            ...Array.from({ length: ms.missingCount }, (_, i) => ({ id: `MISSING-${i + 1}`, value: null })),
          ];
          const partialEnv = evaluatePartialSumEnvelope({
            targetId: `MATRIX::${ms.matrixId}`,
            label: ms.matrixName,
            items: partialItems,
            unit: obsNumeric[0]?.unit ?? 'unidade',
            nonNegativeDomain: true,
            expectedCount: ms.requiredCount > 0 ? ms.requiredCount : null,
          });
          outputKind = partialEnv.outputKind;
          envelopeValue = partialEnv.observedSubtotal;
          envelopeUnit = obsNumeric[0]?.unit ?? 'unidade';
          envelopeInterval = partialEnv.interval;
          envelopeEpistemic = 'CALCULADO';
          envelopeOpStatus = 'PASS';
          envelopeDataNature = 'REAL';
          envelopeSummary = `${ms.matrixName}: ${ms.observedCount} indicador(es) oficial(is) observado(s) com limite inferior parcial de ${formatValHuman(partialEnv.observedSubtotal)}${envelopeUnit ? ` ${envelopeUnit}` : ''} e ${ms.missingCount} lacuna(s) explícita(s).`;
        } else {
          outputKind = 'PARTIAL_SUBSET_VALUE';
          envelopeValue = obsNumeric.length === 1 ? (obsNumeric[0]!.value as number) : null;
          envelopeEpistemic = 'OBSERVADO';
          envelopeOpStatus = 'PASS';
          envelopeDataNature = 'REAL';
          envelopeSummary = `${ms.matrixName}: ${ms.observedCount} indicador(es) oficial(is) observado(s) e ${ms.missingCount} lacuna(s) preservada(s).`;
        }
      } else if (ms.observedCount > 0 && ms.syntheticCount > 0) {
        outputKind = 'PARTIAL_SUBSET_VALUE';
        envelopeValue = matCells.length;
        envelopeEpistemic = 'ESTIMADO';
        envelopeOpStatus = 'PASS';
        envelopeDataNature = 'HÍBRIDO';
        envelopeDerivedFromSim = true;
        envelopeSummary = `${ms.matrixName}: composição híbrida com ${ms.observedCount} oficial(is), ${ms.syntheticCount} simulado(s) controlado(s) e ${ms.missingCount} lacuna(s).`;
      } else if (ms.observedCount === 0 && ms.syntheticCount > 0) {
        outputKind = 'PARTIAL_SUBSET_VALUE';
        envelopeValue = synNumeric.length === 1 ? (synNumeric[0]!.value as number) : ms.syntheticCount;
        envelopeEpistemic = 'ESTIMADO';
        envelopeOpStatus = 'PASS';
        envelopeDataNature = 'SINTÉTICO';
        envelopeDerivedFromSim = true;
        envelopeSummary = `${ms.matrixName}: ${ms.syntheticCount} estimativa(s) simulada(s) rotulada(s) para fins analíticos e ${ms.missingCount} lacuna(s).`;
      } else {
        outputKind = 'GAP_DECLARATION';
        envelopeValue = null;
        envelopeEpistemic = 'INSUFICIENTE';
        envelopeOpStatus = 'INSUFFICIENT';
        envelopeDataNature = 'NONE';
        envelopeSummary = `${ms.matrixName}: sem registros oficiais ou estimativas admissíveis disponíveis neste recorte (${ms.missingCount} lacuna(s)).`;
      }

      envelopes.push({
        targetId: `MATRIX::${ms.matrixId}`,
        targetKind: 'MATRIX_METRIC',
        matrixId: ms.matrixId,
        label: ms.matrixName,
        outputKind,
        epistemicState: envelopeEpistemic,
        operationalStatus: envelopeOpStatus,
        dataNature: envelopeDataNature,
        derivedFromSimulation: envelopeDerivedFromSim,
        value: envelopeValue,
        unit: envelopeUnit,
        interval: envelopeInterval,
        coverageDenominatorKnown: denominatorKnown,
        coverageObserved: ms.observedCount,
        coverageSimulated: ms.syntheticCount,
        coverageMissing: ms.missingCount,
        coveragePct,
        assumptions: envelopeDerivedFromSim
          ? ['Estimativas simuladas aplicadas somente às lacunas admissíveis sem substituir observações oficiais.']
          : [],
        domainConditions: allNonNegAdditive ? ['Domínio aditivo não negativo verificado.'] : [],
        limitations:
          ms.missingCount > 0
            ? [`${ms.missingCount} lacuna(s) preservada(s) sem imputação silenciosa.`]
            : [],
        gaps: matGaps,
        sourceCellIds: matCells.map((c) => c.cell_id),
        provenanceSummary: envelopeSummary,
      });
    }

    // Add envelopes for evaluated off-diagonal in-scope relations
    for (const rel of relationships) {
      const fromName = formatMatrixHumanName(rel.fromMatrix);
      const toName = formatMatrixHumanName(rel.toMatrix);
      const outputKind: OutputKind =
        rel.status === 'COMPATIVEL'
          ? 'EXACT_VALUE'
          : rel.status === 'PARCIALMENTE_EXECUTADA'
            ? 'PARTIAL_SUBSET_VALUE'
            : rel.status === 'NAO_CONTRATADA'
              ? 'BLOCKED'
              : 'GAP_DECLARATION';
      const relActive = outputKind === 'EXACT_VALUE' || outputKind === 'PARTIAL_SUBSET_VALUE';
      envelopes.push({
        targetId: `REL::${rel.fromMatrix}::${rel.toMatrix}`,
        targetKind: 'DIRECTED_RELATION',
        matrixId: rel.fromMatrix,
        fromMatrix: rel.fromMatrix,
        toMatrix: rel.toMatrix,
        label: `${fromName} → ${toName}`,
        outputKind,
        epistemicState: relActive ? 'CALCULADO' : 'INSUFICIENTE',
        operationalStatus: relActive ? 'PASS' : outputKind === 'BLOCKED' ? 'FAIL' : 'INSUFFICIENT',
        dataNature,
        derivedFromSimulation: dataNature === 'SINTÉTICO' || dataNature === 'HÍBRIDO',
        value: outputKind === 'EXACT_VALUE' ? 1 : null,
        unit: 'compat_r',
        interval: null,
        coverageDenominatorKnown: true,
        coverageObserved: relActive ? 1 : 0,
        coverageSimulated: 0,
        coverageMissing: outputKind === 'GAP_DECLARATION' ? 1 : 0,
        coveragePct: outputKind === 'EXACT_VALUE' ? 100 : outputKind === 'PARTIAL_SUBSET_VALUE' ? 50 : 0,
        assumptions: [],
        domainConditions: [],
        limitations: rel.blockers,
        gaps:
          rel.blockers.length > 0
            ? [
                {
                  gapCode: String(rel.reasonCode ?? rel.status),
                  targetId: `REL::${rel.fromMatrix}::${rel.toMatrix}`,
                  matrixId: rel.fromMatrix,
                  reasonCode: rel.reasonCode ?? rel.status,
                  reason: rel.reason,
                  impact: 'Relação dirigida não concluída de forma plena neste recorte.',
                  recommendedAction: 'Verificar cobertura e critérios de compatibilidade K01–K08 da relação.',
                  recommendedDatasetIds: [],
                },
              ]
            : [],
        sourceCellIds: [],
        provenanceSummary: rel.summary,
      });
    }

    const econSummary = econ
      ? `RCEI calculada de R$ ${econ.rcei?.toFixed(2) ?? 'N/A'}/QALY e benefício monetário líquido (BML) de R$ ${econ.bml.toFixed(2)} para as alternativas comparadas.`
      : 'Avaliação econômica comparativa não executada neste recorte.';
    const econReason = econ
      ? `Comparação entre alternativa B e alternativa A parametrizada explicitamente em custos e efetividade (${econ.rcei !== null ? `RCEI = R$ ${econ.rcei.toFixed(2)}/QALY` : 'RCEI indefinida'}; BML = R$ ${econ.bml.toFixed(2)}).`
      : 'Requer duas alternativas comparativas A e B explicitamente parametrizadas em custo e efetividade (nenhum multiplicador demonstrativo foi fabricado).';
    const oecdSummary = oecdResult
      ? `Índice composto calculado para ${oecdResult.scores.length} unidades territoriais comparativas.`
      : 'Indicador composto multiterritorial não executado neste recorte.';
    const oecdReason = oecdResult
      ? `Ponderação e agregação OCDE/JRC executadas sobre ${oecdResult.scores.length} unidades territoriais reais.`
      : 'Requer matriz comparativa com pelo menos 3 unidades territoriais reais (nenhuma Faixa Alta/Baixa artificial foi fabricada para 1 território).';

    const baseModuleComparisons: TaskComparisonSummary[] = [
      {
        comparisonId: `CMP::${taskId}::MI16::ECONOMIC_EVALUATION`,
        matrixId: 'MI16',
        variableId: 'ECONOMIC_EVALUATION',
        variableName: 'Avaliação Econômica Comparativa (RCEI/BML)',
        label: 'Avaliação Econômica Comparativa (RCEI/BML)',
        kind: 'ECONOMIC_COMPARATIVE',
        purposeKind: 'ECONOMIC_COMPARATIVE',
        available: Boolean(econ),
        baseLabel: econ ? 'Alternativa base (A)' : null,
        comparatorLabel: econ ? 'Alternativa comparada (B)' : null,
        baseValue: econ?.bml ?? null,
        comparatorValue: econ?.rcei ?? null,
        absoluteDiff: econ?.bml ?? null,
        relativeDiffPct: null,
        unit: econ ? 'R$' : null,
        coverageText: econ ? '2 alternativas comparadas' : '0 alternativas parametrizadas',
        status: econ ? 'PASS' : 'INSUFFICIENT',
        interpretation: econ ? econSummary : 'Nenhuma comparação econômica foi gerada sem parametrização explícita de alternativas.',
        reportKey: `COMPARISON::${taskId}::MI16::ECONOMIC_EVALUATION`,
        constraints: econ ? [] : ['Requer alternativas A e B com custo e desfecho explícitos.'],
        summary: econSummary,
        reason: econReason,
        blockReason: econ ? null : econReason,
      },
      {
        comparisonId: `CMP::${taskId}::MI18::OECD_COMPOSITE`,
        matrixId: 'MI18',
        variableId: 'OECD_COMPOSITE',
        variableName: 'Indicador Composto Multiterritorial (OCDE/JRC)',
        label: 'Indicador Composto Multiterritorial (OCDE/JRC)',
        kind: 'COMPOSITE_MULTITERRITORIAL',
        purposeKind: 'COMPOSITE_MULTITERRITORIAL',
        available: Boolean(oecdResult),
        baseLabel: oecdResult ? `${oecdResult.scores.length} unidades territoriais` : null,
        comparatorLabel: null,
        baseValue: oecdResult?.scores?.[0]?.score ?? null,
        comparatorValue: null,
        absoluteDiff: null,
        relativeDiffPct: null,
        unit: oecdResult ? 'escore normalizado' : null,
        coverageText: oecdResult ? `${oecdResult.scores.length} unidade(s) territorial(is)` : 'Menos de 3 unidades territoriais',
        status: oecdResult ? 'PASS' : 'INSUFFICIENT',
        interpretation: oecdResult ? oecdSummary : 'Agrupamento composto suspenso quando há menos de 3 territórios comparáveis.',
        reportKey: `COMPARISON::${taskId}::MI18::OECD_COMPOSITE`,
        constraints: oecdResult ? [] : ['Exige ≥ 3 territórios reais comparáveis.'],
        summary: oecdSummary,
        reason: oecdReason,
        blockReason: oecdResult ? null : oecdReason,
      },
    ];
    const comparisons: TaskComparisonSummary[] = baseModuleComparisons;

    const realCellsList = allCells.filter((c) => c.data_nature === 'REAL');
    const synthCellsList = allCells.filter((c) => c.data_nature === 'SINTÉTICO');
    const territoryMetaLabel = params.territoryRef
      ? `${params.territoryRef.name} (${params.territoryRef.type})`
      : params.territory;
    const denominatorKnownGlobal =
      resolvedCoverageBreakdown !== undefined
        ? resolvedCoverageBreakdown.denominator_known ?? resolvedCoverageBreakdown.total_required_keys > 0
        : allCells.length > 0;
    const covReal = resolvedCoverageBreakdown?.cobertura_real_pct ?? isolationReport.realRatioPct;
    const covSynth = resolvedCoverageBreakdown?.cobertura_sintetica_pct ?? isolationReport.syntheticRatioPct;
    const covGap =
      resolvedCoverageBreakdown?.lacunas_pct ??
      (allCells.length === 0 ? 100 : Math.max(0, Number((100 - covReal - covSynth).toFixed(2))));

    // Build answer-first, non-truncated, natural-language deterministic summary (zero internal codes!)
    const directAnswerParts: string[] = [];
    if (realCellsList.length > 0 && synthCellsList.length === 0) {
      directAnswerParts.push(
        `Para "${params.question}" em ${territoryMetaLabel} (${params.period}), foram apurados ${realCellsList.length} indicador(es) observado(s) em fontes oficiais${dataGaps.length > 0 ? `, com ${dataGaps.length} lacuna(s) preservada(s) sem estimativa inventada` : ''}.`,
      );
    } else if (realCellsList.length > 0 && synthCellsList.length > 0) {
      directAnswerParts.push(
        `Para "${params.question}" em ${territoryMetaLabel} (${params.period}), foram apurados ${realCellsList.length} indicador(es) observado(s) em fontes oficiais e ${synthCellsList.length} estimativa(s) simulada(s) controlada(s) para complementar lacunas admissíveis${dataGaps.length > 0 ? `, restando ${dataGaps.length} lacuna(s) aberta(s)` : ''}.`,
      );
    } else if (synthCellsList.length > 0) {
      directAnswerParts.push(
        `Para "${params.question}" em ${territoryMetaLabel} (${params.period}), não houve registro oficial verificado disponível no recorte; a análise apresenta ${synthCellsList.length} estimativa(s) simulada(s) rotulada(s) exclusivamente para apoio analítico${dataGaps.length > 0 ? ` e ${dataGaps.length} lacuna(s) explícita(s)` : ''}.`,
      );
    } else {
      directAnswerParts.push(
        `Para "${params.question}" em ${territoryMetaLabel} (${params.period}), ainda não há dados oficiais verificados nem estimativas admissíveis disponíveis para as dimensões escolhidas (${dataGaps.length} lacuna(s) registrada(s)).`,
      );
    }

    const partialBoundsEnvs = envelopes.filter(
      (e) => (e.outputKind === 'ONE_SIDED_BOUND' || e.outputKind === 'INTERVAL_BOUND') && e.interval,
    );
    if (partialBoundsEnvs.length > 0) {
      directAnswerParts.push(
        `Limites parciais calculados sem inventar valores ausentes: ${partialBoundsEnvs
          .map(
            (e) =>
              `${e.label} >= ${formatValHuman(e.interval?.lower ?? null)}${e.unit ? ` ${e.unit}` : ''}`,
          )
          .join('; ')}.`,
      );
    }

    const stripCodesProse = (text: string): string =>
      text
        .replace(/\s*\((?:MI\d{2}|MIS-\d{2}|SATYA[^)]*|ED\d{2})\)/gi, '')
        .replace(/\b(?:MI\d{2}|MIS-\d{2}|SATYA\/ED\d{2}|SATYA|ED\d{2}|Q_REAL|Q_SYNTH|Q_BLOCK)\b/gi, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/\s+([.,;:)])/g, '$1')
        .trim();

    const dimensionFindingsParts = matrixSummaries.map((ms) => {
      if (ms.headlineFindings.length > 0) {
        return `${ms.matrixName}: ${ms.headlineFindings.map((hf) => stripCodesProse(hf)).join('; ')}${ms.missingCount > 0 ? ` (${ms.missingCount} lacuna(s) sem dado)` : ''}`;
      }
      return `${ms.matrixName}: sem dado disponível (${ms.missingCount} lacuna(s))`;
    });

    const relEvalParts: string[] = [
      `${relationSummaryCounts.evaluatedInScope} relação(ões) avaliada(s) no recorte`,
      `${relationSummaryCounts.compatible} compatível(is)`,
    ];
    if (relationSummaryCounts.partiallyExecuted > 0) {
      relEvalParts.push(`${relationSummaryCounts.partiallyExecuted} executada(s) parcialmente`);
    }
    if (relationSummaryCounts.insufficientData > 0) {
      relEvalParts.push(`${relationSummaryCounts.insufficientData} sem dados suficientes`);
    }
    if (relationSummaryCounts.uncontracted + relationSummaryCounts.candidateBlocked > 0) {
      relEvalParts.push(
        `${relationSummaryCounts.uncontracted + relationSummaryCounts.candidateBlocked} sem contrato direto`,
      );
    }
    if (relationSummaryCounts.blockedCompatR > 0) {
      relEvalParts.push(`${relationSummaryCounts.blockedCompatR} bloqueada(s) por incompatibilidade`);
    }
    const relationshipsLine = `${relEvalParts.join(', ')} (${relationSummaryCounts.notEvaluated} posições fora do recorte não avaliadas).`;

    const comparisonsLine = oecdResult
      ? `Indicador composto calculado para ${oecdResult.scores.length} unidade(s) comparativa(s).`
      : 'Análise realizada para o recorte territorial e período solicitados, sem fabricação de unidades comparativas ou séries artificiais.';

    const scenariosLine =
      scenarios.length > 0
        ? (() => {
            const admissiblePlans = scenarios.filter((s) => s.admissible).map((s) => `Plano ${s.planId}`);
            const paretoPlans = scenarios.filter((s) => s.paretoEfficient).map((s) => `Plano ${s.planId}`);
            const vetoedPlans = scenarios.filter((s) => !s.admissible).map((s) => `Plano ${s.planId}`);
            return ` Alternativas analisadas: ${admissiblePlans.length > 0 ? `alternativas viáveis (${admissiblePlans.join(', ')})` : 'nenhuma alternativa sem restrições'}; ${paretoPlans.length > 0 ? `melhores combinações de equilíbrio entre resultados (${paretoPlans.join(', ')})` : 'sem combinação dominante destacada'}${vetoedPlans.length > 0 ? `; alternativas com impedimento obrigatório (${vetoedPlans.join(', ')})` : ''}.`;
          })()
        : '';

    const coverageText = denominatorKnownGlobal
      ? `${covReal}% cobertura real oficial, ${covSynth}% cobertura simulada controlada e ${covGap}% lacunas não preenchidas`
      : 'cobertura percentual indeterminada por ausência de chaves requeridas computáveis';

    const gapsLine =
      dataGaps.length > 0
        ? `${dataGaps.length} indicador(es) permaneceram como lacuna explícita (${coverageText}): ${dataGaps
            .map((g) => `${stripCodesProse(g.variableName)} (${formatMatrixHumanName(g.matrixId)})`)
            .join('; ')}.`
        : `Composição do recorte: ${coverageText}.`;

    const summaryLines: string[] = [
      `1. Resposta à pergunta: ${directAnswerParts.join(' ')} Origem predominante: ${originDescriptionByNature[dataNature]}.`,
      `2. Achados por dimensão: ${dimensionFindingsParts.join(' | ')}.`,
      `3. Relações avaliadas no recorte: ${relationshipsLine}`,
      `4. Comparações e cenários: ${comparisonsLine}${scenariosLine}`,
      `5. Lacunas e ações corretivas: ${gapsLine}`,
      `6. Limites e revisão humana: Resultado exclusivo para apoio técnico e analítico, com liberação externa automática bloqueada; exige revisão humana qualificada e validação nas fontes primárias oficiais antes de qualquer deliberação institucional, clínica ou orçamentária.`,
      MANDATORY_SUS_DISCLAIMER,
    ];
    const deterministicSummary = summaryLines.join('\n');

    const groundTruth = extractGroundTruthSnapshot({
      taskId,
      territory: params.territory,
      period: params.period,
      dataNature,
      mode: params.mode,
      satyaReport: preSatyaReport,
      cells: allCells,
      scenarios,
      oecdResult,
      isolationReport,
      executionPlan,
      coverageBreakdown: resolvedCoverageBreakdown ?? params.coverageBreakdown,
      formulas,
      targetMatrices,
      evidencesCount: evidences.length,
      claimsCount: claims.length,
      envelopes,
      relationSummaryCounts,
      matrixSummaries,
      dataGaps,
      dataGapsCount: dataGaps.length,
    });

    const fullFactsForPrompt =
      allCells.length > 0
        ? allCells
            .map(
              (c) =>
                `${formatMatrixHumanName(c.matrix_id)} — ${c.variable_name}: ${formatValHuman(c.value)}${c.unit ? ` ${c.unit}` : ''} (${c.data_nature === 'REAL' ? 'observado oficial' : 'simulado controlado'})`,
            )
            .join('; ')
        : 'nenhum indicador numérico materializado para este recorte';

    const aiSynthesis = await tokenBudgetManager.generateGovernedSynthesis({
      taskId,
      operation: `TASK_SYNTHESIS_${route.id}`,
      prompt: `Responda diretamente em português claro, começando pela resposta à pergunta "${params.question}" em ${territoryMetaLabel} (${params.period}), sem códigos internos. Origem: ${originDescriptionByNature[dataNature]}. Todos os achados apurados: ${fullFactsForPrompt}. Relações no recorte: ${relationshipsLine} Lacunas: ${dataGaps.length}. Use exclusivamente esses dados sem inventar números, recomende revisão humana e inclua o aviso DADOS NÃO OFICIAIS DO SUS.`,
      model: params.model,
      highThinking: params.highThinking,
      forceDemoMode: params.forceDemoMode,
      deterministicFallbackText: deterministicSummary,
      groundTruth,
      bufferedGeneratorOverride: params.bufferedGeneratorOverride,
    });

    // 6b. Finalize SATYA Kernel verification with REAL post-generation synthesis audit & MP22 flags (NC08)
    const satyaReport = satyaKernel.verifyTask({
      taskId,
      cells: allCells,
      evidences,
      claims,
      accessRecords,
      mathChecksPassed,
      logicChecksPassed,
      vetoViolations: [],
      dataNature,
      corpusReceipts,
      taskContract,
      isolationReport,
      synthesisCandidate: {
        publishedSummary: aiSynthesis.summary,
        groundTruth,
        llmAuditReport: aiSynthesis.auditReport,
      },
    });

    const taskEpistemicState: EpistemicState = !hasExecutableData
      ? 'INSUFICIENTE'
      : dataNature === 'REAL'
        ? 'CALCULADO'
        : 'ESTIMADO';

    const anyExternalHttpQueried = accessRecords.some(
      (a) => a.httpStatus !== null || (a.method === 'HTTP_GET' && a.accessLevel !== 'INDIRECT'),
    );
    const taskProvenance =
      allCells.length > 0
        ? provenancePropagator.deriveProvenance({
            id: `PROV-TASK-${taskId}`,
            parents: allCells.map((c) => c.provenance),
            transformationName: `MISUS_ANALYSIS:${route.id}`,
            epistemicState: taskEpistemicState,
            operationalStatus: satyaReport.overallStatus,
          })
        : {
            id: `PROV-TASK-${taskId}`,
            origin: dataNature,
            originLabel: getOriginDisplayLabel(dataNature),
            whyNotReal:
              params.mode === 'REAL'
                ? 'Modo REAL estrito sem microdados primários acessados; nenhum dado sintético foi gerado (fail-closed NC05).'
                : 'Nenhum registro oficial verificado disponível para este recorte e dimensões selecionadas sem síntese admissível.',
            realSourceAttempted: anyExternalHttpQueried
              ? (accessRecords[0]?.sourceName ?? 'Consulta externa oficial')
              : 'Execução Local sem Consulta Externa Automática',
            realAccessStatus: anyExternalHttpQueried
              ? (accessRecords[0]?.accessLevel ?? 'ACCESS_FAILED')
              : 'INDIRECT',
            realAccessTimestamp: anyExternalHttpQueried ? createdAt : 'NÃO_CONSULTADO',
            generationOrImputationMethod: 'Bloqueio fail-closed sem geração sintética',
            methodReference: 'SATYA 2.0 / MISUS-DATA NC05',
            parametersAndSeed: 'N/A (nenhum PRNG executado)',
            modelAssumptions: 'Isolamento estrito entre dados reais e sintéticos.',
            missingnessMechanism: 'UNASSESSED' as const,
            uncertaintyAndInterval: 'Indisponível (sem dados admissíveis)',
            imputationRatioPct: 0,
            syntheticRatioPct: 0,
            sensitivitySummary: 'Não executada por ausência de dados admissíveis.',
            epistemicState: taskEpistemicState,
            operationalStatus: satyaReport.overallStatus,
            versionAndTimestamp: `EMPTY-INSUFFICIENT-1.0 @ ${createdAt}`,
            lineagePath:
              params.mode === 'REAL'
                ? ['REAL_STRICT_ATTEMPT', 'FAIL_CLOSED_NO_FALLBACK']
                : ['HYBRID_AUTO_REAL_FIRST', 'NO_ADMISSIBLE_CELLS'],
            allowedUses: ['Diagnóstico transparente de lacuna de cobertura'],
            prohibitedUses: ['Decisão clínica, orçamentária ou institucional'],
            susDisclaimer: MANDATORY_SUS_DISCLAIMER,
          };

    const dependencyGraph = this.buildTaskDependencyGraph({
      taskId,
      createdAt,
      accessRecords,
      cells: allCells,
      evidences,
      claims,
      targetMatrices,
      executedModules: {
        econ: Boolean(econ),
        scenarios: scenarios.length > 0,
        oecd: Boolean(oecdResult),
      },
    });
    const revocationState: TaskRevocationState = {
      activeRevocationsCount: 0,
      exportBlocked: false,
      exportBlockReason: null,
      revokedNodeIds: [],
      ledger: [],
      revalidationQueue: [],
    };

    const record: AnalysisTaskRecord = {
      taskId,
      title: params.title || `Análise MISUS — ${params.territory} (${params.period})`,
      question: params.question,
      purpose: params.purpose,
      dataAccess: params.dataAccess,
      territory: params.territory,
      period: params.period,
      profileId: params.profileId,
      targetMatrices,
      routeId: route.id,
      mode: params.mode,
      modelUsed: aiSynthesis.model,
      createdAt,
      completedAt: new Date().toISOString(),
      status: satyaReport.overallStatus,
      satyaOperationalStatus: satyaReport.satyaOperationalStatus,
      territoryRef: resolvedTerritoryObj,
      resolvedPeriod: resolvedPeriodObj,
      coverageBreakdown: resolvedCoverageBreakdown,
      requiredCellSpecs: resolvedRequiredCellSpecs,
      engineBindings: params.engineBindings,
      syncReport: params.syncReport,
      geminiDiscovery: params.geminiDiscovery,
      matrixSummaries,
      relationships,
      comparisons,
      dataGaps,
      envelopes,
      structuredGaps,
      relationSummaryCounts,
      selection: params.selection,
      planPreview: params.planPreview,
      partitions: params.partitions,
      directedRelations,
      hyperedgeEvaluations,
      taskContract: {
        ...taskContract,
        satya_operational_status: satyaReport.satyaOperationalStatus,
        workflow_phase: satyaReport.gateF22Passed ? 'AUDITED' : 'BLOCKED',
      },
      profileValidation,
      executionPlan,
      isolationReport,
      syntheticRun,
      epistemicState: taskEpistemicState,
      dataNature,
      cells: allCells,
      scenarios,
      oecdResult,
      claims,
      evidences,
      accessRecords,
      dependencyGraph,
      revocationState,
      satyaReport,
      formulas,
      aiSynthesis: {
        model: aiSynthesis.model,
        mode: aiSynthesis.mode,
        summary: aiSynthesis.summary,
        inputTokens: aiSynthesis.inputTokens,
        outputTokens: aiSynthesis.outputTokens,
        limitations: [
          ...aiSynthesis.limitations,
          ...(realDataObtained ? [] : ['Nenhum dado primário oficial do SUS foi ingerido nesta tarefa.']),
        ],
        fallbackTriggered: aiSynthesis.fallbackTriggered,
        rawCandidateRejected: aiSynthesis.rawCandidateRejected,
        publishedSummarySha256: aiSynthesis.publishedSummarySha256,
        auditReport: aiSynthesis.auditReport,
      },
      provenance: taskProvenance,
    };

    const builtViewsAndReports = this.buildViewsAndCellReportsForTask(record);
    record.matrixViews = builtViewsAndReports.matrixViews;
    record.cellReportsByKey = builtViewsAndReports.cellReportsByKey;
    record.comparisons = this.buildUnifiedTaskComparisons(record, baseModuleComparisons);

    this.tasks.set(taskId, record);
    return record;
  }

  /**
   * Triggers full SATYA F23 cascading DAG revocation across all artifact classes
   * (ACCESS_RECORD, CELL, EVIDENCE, OPERATION, MATRIX, CLAIM, INDICATOR, SYNTHESIS, REPORT)
   * on a stored task, blocking normal report export whenever affected artifacts are revoked.
   */
  public revokeInTask(taskId: string, rootId: string, reason: string) {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error(`Tarefa ${taskId} não encontrada.`);

    const currentGraph =
      task.dependencyGraph ??
      this.buildTaskDependencyGraph({
        taskId: task.taskId,
        createdAt: task.createdAt,
        accessRecords: task.accessRecords,
        cells: task.cells,
        evidences: task.evidences,
        claims: task.claims,
        targetMatrices: task.targetMatrices,
      });

    const { updatedGraph, entry } = satyaKernel.revocationEngine.revokeInGraph({
      graph: currentGraph,
      rootIds: [rootId],
      reason,
    });
    const nodeById = new Map(updatedGraph.nodes.map((n) => [n.id, n]));

    // Synchronize revoked state across cells, evidences, claims, indicator, and synthesis
    task.cells = task.cells.map((cell) => {
      const n = nodeById.get(cell.cell_id);
      if (!n || !n.revoked) return cell;
      return {
        ...cell,
        version: n.version,
        revoked: true,
        revocation_reason: n.revocationReason ?? `Revogada (F23): ${reason}`,
        admissibility_mask: 0 as const,
        operational_status: 'FAIL' as const,
        satya_operational_status: 'PROCESSAMENTO_INCOMPLETO' as const,
        epistemic_state: 'NÃO_VERIFICADO' as const,
      };
    });

    task.evidences = task.evidences.map((ev) => {
      const n = nodeById.get(ev.evidenceId);
      if (!n || !n.revoked) return ev;
      return {
        ...ev,
        version: n.version,
        revoked: true,
        admissible: false,
        admissibilityReason: n.revocationReason ?? `Revogada (F23): ${reason}`,
      };
    });

    task.claims = task.claims.map((cl) => {
      const n = nodeById.get(cl.claimId);
      if (!n || !n.revoked) return cl;
      return {
        ...cl,
        version: n.version,
        revoked: true,
        operationalStatus: 'FAIL' as const,
        satyaOperationalStatus: 'PROCESSAMENTO_INCOMPLETO' as const,
        epistemicState: 'NÃO_VERIFICADO' as const,
        revocationReason: n.revocationReason ?? `Revogado em cascata (F23) a partir de ${rootId}: ${reason}`,
      };
    });

    const indNode = nodeById.get(`IND-${task.taskId}-OCDE`);
    if (task.oecdResult && indNode?.revoked) {
      task.oecdResult = {
        ...task.oecdResult,
        status: 'FAIL',
        epistemicState: 'NÃO_VERIFICADO',
        revoked: true,
        revocationReason: indNode.revocationReason,
      };
    }

    const synNode = nodeById.get(`SYN-${task.taskId}`);
    if (task.aiSynthesis && synNode?.revoked) {
      task.aiSynthesis = {
        ...task.aiSynthesis,
        revoked: true,
        revocationReason: synNode.revocationReason,
      };
    }

    task.dependencyGraph = updatedGraph;

    const priorLedger = task.revocationState?.ledger ?? [];
    const priorQueue = task.revocationState?.revalidationQueue ?? [];
    const allRevokedIds = updatedGraph.nodes.filter((n) => n.revoked).map((n) => n.id);
    const reportNode = nodeById.get(`RPT-${task.taskId}`);
    const exportBlocked = Boolean(entry.exportBlocked || reportNode?.revoked);

    task.revocationState = {
      activeRevocationsCount: priorLedger.length + 1,
      exportBlocked,
      exportBlockReason: exportBlocked
        ? `Relatório/artefatos invalidados por F23 (${entry.revocationId}, raiz=${rootId}): ${reason}`
        : null,
      revokedNodeIds: allRevokedIds,
      ledger: [...priorLedger, entry],
      revalidationQueue: [...priorQueue, ...entry.revalidationQueue],
    };

    if (task.taskContract) {
      task.taskContract = {
        ...task.taskContract,
        workflow_phase: 'BLOCKED',
        satya_operational_status: 'PROCESSAMENTO_INCOMPLETO',
      };
    }

    task.satyaReport = satyaKernel.verifyTask({
      taskId: task.taskId,
      cells: task.cells,
      evidences: task.evidences,
      claims: task.claims,
      accessRecords: task.accessRecords,
      mathChecksPassed: true,
      logicChecksPassed: true,
      vetoViolations:
        allRevokedIds.length > 0
          ? [`Revogação F23 ativa (${entry.revocationId}) sobre ${allRevokedIds.length} nó(s) do DAG`]
          : [],
      dataNature: task.dataNature,
      corpusReceipts: corpusReader.getReceiptBundle(),
      taskContract: task.taskContract ?? null,
      revocationState: task.revocationState,
      isolationReport: task.isolationReport ?? null,
    });
    task.status = task.satyaReport.overallStatus;
    task.satyaOperationalStatus = 'PROCESSAMENTO_INCOMPLETO';

    // Re-evaluate in-scope directed relations & cell reports so F23 revocation is immediately reflected (WV27)
    if (Array.isArray(task.directedRelations)) {
      task.directedRelations = task.directedRelations.map((rel) => {
        if (rel.executionStatus === 'NOT_EVALUATED') return rel;
        const fromCells = task.cells.filter((c) => c.matrix_id === rel.from);
        const toCells = task.cells.filter((c) => c.matrix_id === rel.to);
        const crossing = executeDirectedCrossing({
          fromMatrix: rel.from,
          toMatrix: rel.to,
          leftCells: fromCells,
          rightCells: toCells,
          strictFactualMode: true,
          verifyScopeReceipt: verifyCellScopeReceipt,
          bridgeWeights: task.selection?.bridgeWeights,
          allowPeriodBridge: task.selection?.allowPeriodBridge,
          allowTerritoryBridge: task.selection?.allowTerritoryBridge,
        });
        const executionStatus: DirectedRelationExecutionRecord['executionStatus'] = !rel.executableInCatalog
          ? rel.executionStatus
          : crossing.compatR.compatValue === 1
            ? crossing.partialExecution
              ? 'PARTIALLY_EXECUTED'
              : 'COMPATIBLE'
            : crossing.reasonCode === 'PROVENANCE_GAP' ||
                crossing.reasonCode === 'K02_MISSING_LEFT_DATA' ||
                crossing.reasonCode === 'K02_MISSING_RIGHT_DATA' ||
                crossing.reasonCode === 'K02_MISSING_BOTH_DATA'
              ? 'INSUFFICIENT_DATA'
              : 'BLOCKED_COMPAT_R';
        return {
          ...rel,
          executionStatus,
          compatR: crossing.compatR,
          joinAnalysis: crossing.joinAnalysis,
          blockers: crossing.blockers,
          reasonCode: crossing.reasonCode ?? undefined,
        };
      });
    }
    const refreshed = this.buildViewsAndCellReportsForTask(task);
    task.matrixViews = refreshed.matrixViews;
    task.cellReportsByKey = refreshed.cellReportsByKey;
    task.comparisons = this.buildUnifiedTaskComparisons(
      task,
      (task.comparisons ?? []).filter(
        (c) => c.purposeKind === 'ECONOMIC_COMPARATIVE' || c.purposeKind === 'COMPOSITE_MULTITERRITORIAL',
      ),
    );

    return {
      taskId,
      revocationId: entry.revocationId,
      revokedEvidenceIds: entry.revokedByType.EVIDENCE,
      revokedClaimIds: entry.revokedByType.CLAIM,
      revokedCellIds: entry.revokedByType.CELL,
      revokedOperationIds: entry.revokedByType.OPERATION,
      revokedMatrixIds: entry.revokedByType.MATRIX,
      revokedIndicatorIds: entry.revokedByType.INDICATOR,
      revokedSynthesisIds: entry.revokedByType.SYNTHESIS,
      revokedReportIds: entry.revokedByType.REPORT,
      revokedNodeIds: entry.revokedNodeIds,
      preservedIndependentNodeIds: entry.preservedIndependentNodeIds,
      preservedByAlternativeWayIds: entry.preservedByAlternativeWayIds,
      exportBlocked,
      revalidationQueue: entry.revalidationQueue,
      ledgerEntry: entry,
      updatedSatyaReport: task.satyaReport,
    };
  }

  /**
   * ReportAssembler (ED16): Exports Markdown, CSV, JSON, or print-HTML with NON-REMOVABLE
   * provenance header, data-nature tags, and mandatory SUS disclaimer (MP16).
   * SATYA F23 (§25, NC17): Fails closed (ExportBlockedError) if task report or artifacts are revoked.
   */
  public exportReport(taskId: string, format: 'json' | 'markdown' | 'csv' | 'html'): {
    contentType: string;
    fileName: string;
    body: string;
  } {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Relatório não encontrado para a tarefa ${taskId}.`);
    }
    if (task.revocationState?.exportBlocked) {
      throw new ExportBlockedError(taskId, task.revocationState);
    }

    const originTag = getOriginDisplayLabel(task.dataNature);
    const corpusSnapshotHash = task.satyaReport.corpusReceipts?.corpusSnapshotHash ?? null;
    const viewsDigestInput = (task.matrixViews ?? []).map((v) => ({
      viewId: v.viewId,
      viewKind: v.viewKind,
      status: v.status,
      rowsCount: v.rows.length,
      summary: v.explanation?.shortAnswer ?? v.subtitle,
    }));
    const comparisonsDigestInput = (task.comparisons ?? []).map((c) => ({
      id: c.comparisonId ?? c.label,
      kind: c.purposeKind ?? c.kind,
      available: c.available,
      absDiff: c.absoluteDiff ?? null,
      relDiffPct: c.relativeDiffPct ?? null,
      status: c.status ?? null,
    }));
    const explanationsDigestInput = Object.values(task.cellReportsByKey ?? {})
      .map((r) => `${r.reportKey}:${r.valueAndSemantics.formattedValue}:${r.explanation?.shortAnswer ?? ''}:${r.revocationAndDependencies.revoked}`)
      .sort();

    const reportPayloadDigest = sha256Canonical({
      manifestVersion: 'ED16-1.0',
      taskId: task.taskId,
      dataNature: task.dataNature,
      gateProduct: task.satyaReport.gateProduct,
      overallStatus: task.satyaReport.overallStatus,
      releaseGlobal: false,
      corpusSnapshotHash,
      publishedSummarySha256: task.aiSynthesis?.publishedSummarySha256 ?? null,
      cellsCount: task.cells.length,
      scenariosCount: task.scenarios.length,
      revocationExportBlocked: Boolean(task.revocationState?.exportBlocked),
      revokedNodesCount: task.revocationState?.revokedNodeIds?.length ?? 0,
      cellsDigest: task.cells.map((c) => `${c.cell_id}:${String(c.value ?? '⊥')}:${c.epistemic_state}:${c.data_nature}:${Boolean(c.revoked)}`),
      viewsDigest: viewsDigestInput,
      comparisonsDigest: comparisonsDigestInput,
      directedRelationsCount: task.directedRelations?.length ?? 0,
      hyperedgesDigest: (task.hyperedgeEvaluations ?? []).map((h) => `${h.hyperedgeId}:${h.status}:${h.admissible}`),
      explanationsDigest: sha256Canonical(explanationsDigestInput),
    });

    const getCellExplanationText = (cellId: string): { shortExplanation: string; provSummary: string } => {
      const rep = task.cellReportsByKey?.[`CELL::${cellId}`] ?? task.cellReportsByKey?.[cellId];
      return {
        shortExplanation: rep?.explanation?.shortAnswer ?? rep?.valueAndSemantics.semanticInterpretation ?? '',
        provSummary: rep?.explanation?.provenanceText ?? rep?.originAndProvenance.originLabel ?? '',
      };
    };

    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        fileName: `${taskId}_misus_report.json`,
        body: JSON.stringify(
          {
            governance: {
              manifestVersion: 'ED16-1.0',
              kernel: task.satyaReport.kernelVersion,
              satyaActive: true,
              releaseGlobal: false,
              dataNature: task.dataNature,
              originLabel: originTag,
              corpusSnapshotHash,
              reportSha256: reportPayloadDigest,
              digestScopeNote:
                'Resumo SHA-256 canônico calculado sobre síntese, células, visões, comparações, relações e explicações deste pacote exportado (não constitui assinatura digital criptográfica externa).',
              mandatoryDisclaimer: MANDATORY_SUS_DISCLAIMER,
            },
            task,
          },
          null,
          2,
        ),
      };
    }

    if (format === 'csv') {
      const esc = (v: unknown) => sanitizeCsvValue(v);
      const header = [
        'cell_id',
        'matrix_id',
        'variable_id',
        'variable_name',
        'value',
        'unit',
        'territory',
        'period',
        'epistemic_state',
        'operational_status',
        'data_nature',
        'origin_label',
        'method_reference',
        'missing_or_block_reason',
        'sus_disclaimer',
        'explanation_short',
        'provenance_summary',
      ];
      const cellRows = task.cells.map((c) => {
        const ex = getCellExplanationText(c.cell_id);
        return [
          c.cell_id,
          c.matrix_id,
          c.variable_id,
          c.variable_name,
          c.value === null || c.value === undefined ? '' : c.value,
          c.unit,
          c.territory,
          c.period,
          c.epistemic_state,
          c.operational_status,
          c.data_nature,
          c.provenance.originLabel,
          c.provenance.methodReference,
          c.revocation_reason ?? (c.value === null ? (c.missing_reason ?? c.provenance.whyNotReal) : ''),
          c.provenance.susDisclaimer,
          ex.shortExplanation,
          ex.provSummary || c.provenance.generationOrImputationMethod,
        ]
          .map(esc)
          .join(',');
      });
      const gapRows = (task.dataGaps ?? []).map((g) => {
        const rep = task.cellReportsByKey?.[`SPEC::${g.specKey}`];
        return [
          `GAP-${g.matrixId}-${g.variableId}`,
          g.matrixId,
          g.variableId,
          g.variableName,
          '',
          '',
          task.territory,
          task.period,
          'INSUFICIENTE',
          'INSUFFICIENT',
          task.dataNature,
          originTag,
          'FAIL_CLOSED_GAP',
          g.reason,
          MANDATORY_SUS_DISCLAIMER,
          rep?.explanation?.shortAnswer ?? g.reason,
          rep?.explanation?.provenanceText ?? g.recommendedAction,
        ]
          .map(esc)
          .join(',');
      });
      const rows = [...cellRows, ...gapRows];
      const safeTaskId = task.taskId.replace(/[\r\n]/g, ' ');
      const commentHeader = `# MISUS REPORT ${safeTaskId} | NATUREZA: ${originTag} | SATYA ATIVO | release_global=false | ED16_SHA256=${reportPayloadDigest}\n# AVISO OBRIGATÓRIO: ${MANDATORY_SUS_DISCLAIMER}\n`;
      return {
        contentType: 'text/csv; charset=utf-8',
        fileName: `${safeTaskId}_misus_cells.csv`,
        body: commentHeader + header.join(',') + '\n' + rows.join('\n'),
      };
    }

    const humanEpistemic = (state: EpistemicState): string => {
      switch (state) {
        case 'OBSERVADO':
          return 'Observado em fonte oficial';
        case 'CALCULADO':
          return 'Calculado a partir de dados disponíveis';
        case 'ESTIMADO':
          return 'Estimado por método estatístico';
        case 'CONFLITANTE':
          return 'Divergência entre fontes';
        case 'INSUFICIENTE':
          return 'Informações insuficientes';
        default:
          return 'Não verificado';
      }
    };

    const humanNature = (nature: DataNature): string => {
      switch (nature) {
        case 'REAL':
          return 'Informações reais obtidas de fontes oficiais';
        case 'SINTÉTICO':
          return 'Informações simuladas exclusivamente para fins demonstrativos ou analíticos';
        case 'HÍBRIDO':
          return 'Combinação de informações reais e informações simuladas ou estimadas';
        case 'IMPUTADO':
          return 'Informações estimadas para preencher lacunas nos dados';
        default:
          return originTag;
      }
    };

    const matrixHumanLabel = (id: string): string =>
      MATRICES_MI.find((m) => m.id === id)?.name ?? id;

    if (format === 'html') {
      const escHtml = (s: unknown) => escapeHtmlStrict(s);
      const rowsHtml = task.cells
        .map((c) => {
          const ex = getCellExplanationText(c.cell_id);
          return `<tr><td>${escHtml(matrixHumanLabel(c.matrix_id))}</td><td>${escHtml(c.variable_name)}</td><td>${escHtml(c.value === null ? 'Sem dado disponível' : `${c.value} ${c.unit}`.trim())}</td><td>${escHtml(humanEpistemic(c.epistemic_state))}</td><td><strong>${escHtml(humanNature(c.data_nature))}</strong></td><td>${escHtml(ex.shortExplanation || c.provenance.generationOrImputationMethod)}</td></tr>`;
        })
        .join('');
      const comparisonsHtml = (task.comparisons ?? [])
        .map(
          (cmp) =>
            `<li><strong>${escHtml(cmp.variableName)}</strong> (${escHtml(cmp.purposeKind ?? cmp.kind)}): ${escHtml(cmp.summary)}${cmp.interpretation ? ` — ${escHtml(cmp.interpretation)}` : ''}</li>`,
        )
        .join('');
      const body = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><meta name="misus-report-sha256" content="${escHtml(reportPayloadDigest)}"><title>Relatório MISUS — ${escHtml(task.title)}</title><style>body{font-family:system-ui,-apple-system,sans-serif;color:#1E293B;max-width:1040px;margin:28px auto;padding:20px;line-height:1.55}h1{font-size:22px;margin-bottom:6px}h2{font-size:17px;margin-top:24px;color:#0F172A}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #CBD5E1;padding:10px;text-align:left;font-size:13px}th{background:#F1F5F9;font-weight:600}.banner{background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:14px;margin:16px 0;font-size:13px}.meta{color:#475569;font-size:13px;margin-bottom:16px}</style></head><body><h1>Relatório de Análise do SUS — ${escHtml(task.title)}</h1><p class="meta"><strong>Território:</strong> ${escHtml(task.territory)} &middot; <strong>Período:</strong> ${escHtml(task.period)} &middot; <strong>Uso:</strong> Apoio analítico (exige revisão humana)</p><div class="banner"><strong>Origem das informações:</strong> ${escHtml(humanNature(task.dataNature))} (${escHtml(originTag)})<br/>${escHtml(MANDATORY_SUS_DISCLAIMER)}</div><h2>Síntese dos resultados</h2><p style="white-space:pre-line">${escHtml(task.aiSynthesis?.summary ?? '')}</p><h2>Comparações e análises estruturadas</h2><ul>${comparisonsHtml || '<li>Nenhuma comparação executada.</li>'}</ul><h2>Principais informações utilizadas e explicabilidade</h2><table><thead><tr><th>Dimensão do SUS</th><th>Indicador</th><th>Valor</th><th>Situação da informação</th><th>Origem</th><th>Explicação resumida</th></tr></thead><tbody>${rowsHtml}</tbody></table><p class="meta">Integridade do pacote exportado (SHA-256 do payload, sem assinatura criptográfica externa): <code>${escHtml(reportPayloadDigest)}</code> · <code>release_global=false</code></p></body></html>`;
      return {
        contentType: 'text/html; charset=utf-8',
        fileName: `${taskId}_misus_report.html`,
        body,
      };
    }

    // Markdown default (human-readable Brazilian Portuguese + compact governance traceability line)
    const mdLines = [
      `# Relatório de Análise do SUS — ${sanitizeMarkdownText(task.title)}`,
      '',
      `> **Origem das informações:** ${humanNature(task.dataNature)} (${originTag})`,
      `> **Aviso institucional obrigatório:** ${MANDATORY_SUS_DISCLAIMER}`,
      `> **Condição de uso:** Resultado de apoio analítico; exige revisão humana e não substitui avaliação técnica ou decisão oficial (\`release_global=false\`).`,
      '',
      `## 1. Sobre esta análise`,
      `- **Pergunta investigada:** ${sanitizeMarkdownText(task.question)}`,
      `- **Território analisado:** ${sanitizeMarkdownText(task.territory)}`,
      `- **Período de referência:** ${sanitizeMarkdownText(task.period)}`,
      `- **Dimensões analisadas:** ${task.targetMatrices.map((m) => matrixHumanLabel(m)).join('; ')}`,
      ...(task.isolationReport
        ? [
            `- **Composição das informações:** ${task.isolationReport.realCellsCount} registro(s) de fontes oficiais (${task.isolationReport.realRatioPct}%) e ${task.isolationReport.syntheticCellsCount} registro(s) simulado(s) ou estimado(s) (${task.isolationReport.syntheticRatioPct}%).`,
          ]
        : []),
      ...(task.coverageBreakdown
        ? [
            task.coverageBreakdown.denominator_known === false || task.coverageBreakdown.total_required_keys === 0
              ? `- **Cobertura por Chave Lógica:** Indeterminada (0 chaves requeridas computáveis).`
              : `- **Cobertura por Chave Lógica:** ${task.coverageBreakdown.real_keys_count} de ${task.coverageBreakdown.total_required_keys} itens com informações oficiais (${task.coverageBreakdown.cobertura_real_pct}%), ${task.coverageBreakdown.synthetic_keys_count} com informações simuladas (${task.coverageBreakdown.cobertura_sintetica_pct}%) e ${task.coverageBreakdown.blocked_keys_count} lacunas sem preenchimento (${task.coverageBreakdown.lacunas_pct}%).`,
          ]
        : []),
      ...(task.relationSummaryCounts
        ? [
            `- **Relações avaliadas no recorte:** ${task.relationSummaryCounts.evaluatedInScope} avaliada(s) (${task.relationSummaryCounts.compatible} compatível(is), ${task.relationSummaryCounts.partiallyExecuted} parcialmente executada(s), ${task.relationSummaryCounts.insufficientData} sem dados suficientes, ${task.relationSummaryCounts.uncontracted + task.relationSummaryCounts.candidateBlocked} sem contrato direto, ${task.relationSummaryCounts.blockedCompatR} bloqueada(s)); ${task.relationSummaryCounts.notEvaluated} posições fora do recorte não avaliadas.`,
          ]
        : []),
      '',
      `## 2. Síntese dos resultados`,
      sanitizeMarkdownText(task.aiSynthesis?.summary ?? ''),
      '',
      `## 3. Alternativas analisadas`,
      ...(task.scenarios.length > 0
        ? [
            `| Alternativa | Viabilidade | Destaque de equilíbrio | Saldo orçamentário | Caixa mínimo | Piso assistencial | Restrições ou impedimentos |`,
            `|---|---|---|---|---|---|---|`,
            ...task.scenarios.map(
              (s) =>
                `| Plano ${s.planId} — ${sanitizeMarkdownText(s.name)} | ${s.admissible ? 'Viável' : 'Com impedimento'} | ${s.paretoEfficient ? 'Sim' : 'Não'} | ${s.metrics.budgetBalance} | ${s.metrics.cashFlowMin} | ${s.metrics.careFloorDelta}% | ${sanitizeMarkdownText(s.vetos.join('; ') || 'Nenhum impedimento')} |`,
            ),
          ]
        : ['*Nenhuma comparação de alternativas foi executada para este recorte.*']),
      '',
      `## 4. Principais dados utilizados e explicabilidade`,
      `| Dimensão do SUS | Indicador | Valor | Situação da informação | Origem | Explicação resumida |`,
      `|---|---|---|---|---|---|`,
      ...task.cells.map((c) => {
        const ex = getCellExplanationText(c.cell_id);
        return `| ${sanitizeMarkdownText(matrixHumanLabel(c.matrix_id))} | ${sanitizeMarkdownText(c.variable_name)} | ${c.value === null ? 'Sem dado disponível' : `${c.value} ${sanitizeMarkdownText(c.unit)}`.trim()} | ${humanEpistemic(c.epistemic_state)} | ${humanNature(c.data_nature)} | ${sanitizeMarkdownText(ex.shortExplanation || c.provenance.generationOrImputationMethod)} |`;
      }),
      '',
      `## 5. Comparações analíticas`,
      ...((task.comparisons ?? []).length > 0
        ? (task.comparisons ?? []).map(
            (cmp) =>
              `- **${sanitizeMarkdownText(cmp.variableName)}** (${sanitizeMarkdownText(cmp.purposeKind ?? cmp.kind)}): ${sanitizeMarkdownText(cmp.summary)}${cmp.interpretation ? ` — ${sanitizeMarkdownText(cmp.interpretation)}` : ''}`,
          )
        : ['*Nenhuma comparação registrada para este recorte.*']),
      '',
      `## 6. Verificação de consistência e limitações`,
      ...task.satyaReport.auditAxes.map(
        (ax) =>
          `- **${sanitizeMarkdownText(ax.name)}:** ${ax.status === 'PASS' ? 'Atendido no recorte' : ax.status === 'FAIL' ? 'Ressalva ou impedimento identificado' : 'Não pôde ser verificado'} — ${sanitizeMarkdownText(ax.details)}`,
      ),
      '',
      `---`,
      `*Relatório gerado pela ferramenta MISUS em ${new Date().toISOString()} · Referência de rastreabilidade: ${sanitizeMarkdownText(task.taskId)} · \`release_global=false\` · Integridade do payload (SHA-256 sem assinatura externa): \`${reportPayloadDigest}\`. ${MANDATORY_SUS_DISCLAIMER}*`,
    ];

    return {
      contentType: 'text/markdown; charset=utf-8',
      fileName: `${taskId}_misus_report.md`,
      body: mdLines.join('\n'),
    };
  }

  public getMatrixCatalogWithLatestCells() {
    const latestTask = this.listTasks()[0];
    return MATRICES_MI.map((spec) => {
      const cells = latestTask ? latestTask.cells.filter((c) => c.matrix_id === spec.id) : [];
      const typedContract = getMatrixContract(spec.id);
      const instanceBuild = buildTypedMatrixInstance(spec.id, cells);
      return {
        ...spec,
        typedContract,
        instanceBuild,
        cells,
      };
    });
  }

  /**
   * Unifies comparative analyses across economic/composite modules and temporal/territorial views (EX19).
   */
  public buildUnifiedTaskComparisons(
    task: AnalysisTaskRecord,
    moduleComparisons: TaskComparisonSummary[],
  ): TaskComparisonSummary[] {
    const out: TaskComparisonSummary[] = moduleComparisons.map((mc) => ({
      ...mc,
      status: task.revocationState?.exportBlocked ? 'FAIL' : mc.status,
      constraints: [
        ...(mc.constraints ?? []),
        ...(task.revocationState?.exportBlocked ? ['Tarefa com revogação F23 ativa.'] : []),
      ],
    }));

    const views = task.matrixViews ?? [];
    for (const view of views) {
      if (view.viewKind === 'TEMPORAL_COMPARISON') {
        const periodCols = view.columns.filter((c) => c.role === 'MEASURE');
        if (periodCols.length < 2) continue;
        const firstP = periodCols[0]!;
        const lastP = periodCols[periodCols.length - 1]!;
        for (const row of view.rows) {
          const baseCell = row.cells[firstP.key];
          const compCell = row.cells[lastP.key];
          const absCell = row.cells.ABS_DIFF;
          const relCell = row.cells.REL_DIFF;
          const varLabel = String(row.cells.variable?.value ?? row.rowLabel);
          const available =
            typeof absCell?.value === 'number' &&
            absCell.operationalStatus === 'PASS' &&
            !absCell.revoked;
          const diffStr = absCell?.formattedValue ?? 'Não calculável';
          const relStr =
            typeof relCell?.value === 'number' && relCell.operationalStatus === 'PASS'
              ? ` (${relCell.formattedValue})`
              : '';
          out.push({
            comparisonId: `CMP::${task.taskId}::${view.matrixId}::TEMPORAL::${row.rowKey}`,
            matrixId: view.matrixId,
            variableId: row.rowKey,
            variableName: `${varLabel} — ${view.matrixName}`,
            label: `${varLabel} (${firstP.label} → ${lastP.label})`,
            kind: 'TEMPORAL',
            purposeKind: 'TEMPORAL',
            available,
            baseLabel: firstP.label,
            comparatorLabel: lastP.label,
            baseValue: typeof baseCell?.value === 'number' ? baseCell.value : null,
            comparatorValue: typeof compCell?.value === 'number' ? compCell.value : null,
            absoluteDiff: typeof absCell?.value === 'number' ? absCell.value : null,
            relativeDiffPct: typeof relCell?.value === 'number' ? relCell.value : null,
            unit: absCell?.unit ?? baseCell?.unit ?? null,
            coverageText: `${view.provenanceSummary.realCount} real(is), ${view.provenanceSummary.syntheticCount} simulado(s), ${view.provenanceSummary.blockedCount} lacuna(s)`,
            status: absCell?.operationalStatus ?? view.status,
            interpretation: available
              ? `Variação entre ${firstP.label} (${baseCell?.formattedValue ?? '⊥'}) e ${lastP.label} (${compCell?.formattedValue ?? '⊥'}): ${diffStr}${relStr}.`
              : absCell?.missingOrBlockReason ?? 'Série insuficiente ou bloqueada para diferença temporal.',
            reportKey: absCell?.reportKey ?? compCell?.reportKey ?? baseCell?.reportKey ?? null,
            constraints: [
              ...(absCell?.missingOrBlockReason ? [absCell.missingOrBlockReason] : []),
              ...(relCell?.missingOrBlockReason && relCell.missingOrBlockReason !== absCell?.missingOrBlockReason
                ? [`Variação relativa: ${relCell.missingOrBlockReason}`]
                : []),
            ],
            summary: available
              ? `${firstP.label} → ${lastP.label}: Δ = ${diffStr}${relStr}.`
              : `Comparação temporal indisponível: ${absCell?.missingOrBlockReason ?? 'dados ausentes'}.`,
            reason: available
              ? `Comparação temporal no mesmo território/estrato e definição: base ${baseCell?.formattedValue ?? '⊥'} e comparado ${compCell?.formattedValue ?? '⊥'}.`
              : absCell?.missingOrBlockReason ?? 'Ausência de dois pontos válidos comparáveis no tempo.',
            blockReason: available ? null : absCell?.missingOrBlockReason ?? 'Sem par temporal válido.',
          });
        }
      } else if (view.viewKind === 'TERRITORIAL_COMPARISON') {
        if (view.rows.length < 2) continue;
        const measureCols = view.columns.filter((c) => c.role === 'MEASURE');
        const baseRow = view.rows[0]!;
        const compRow = view.rows[view.rows.length - 1]!;
        for (const mCol of measureCols) {
          const baseCell = baseRow.cells[mCol.key];
          const compCell = compRow.cells[mCol.key];
          const diffPossible =
            typeof baseCell?.value === 'number' &&
            typeof compCell?.value === 'number' &&
            !baseCell.revoked &&
            !compCell.revoked &&
            baseCell.unit === compCell.unit;
          const absDiff = diffPossible ? Number(((compCell!.value as number) - (baseCell!.value as number)).toFixed(4)) : null;
          const unitOut = baseCell?.unit === '%' ? 'p.p.' : baseCell?.unit ?? mCol.unit ?? '';
          const relPct =
            diffPossible && (baseCell!.value as number) > 0
              ? Number((((absDiff! / (baseCell!.value as number)) * 100)).toFixed(2))
              : null;
          out.push({
            comparisonId: `CMP::${task.taskId}::${view.matrixId}::TERRITORIAL::${mCol.key}`,
            matrixId: view.matrixId,
            variableId: mCol.key,
            variableName: `${mCol.label} — ${view.matrixName}`,
            label: `${mCol.label} (${baseRow.rowLabel} vs ${compRow.rowLabel})`,
            kind: 'TERRITORIAL',
            purposeKind: 'TERRITORIAL',
            available: diffPossible,
            baseLabel: baseRow.rowLabel,
            comparatorLabel: compRow.rowLabel,
            baseValue: typeof baseCell?.value === 'number' ? baseCell.value : null,
            comparatorValue: typeof compCell?.value === 'number' ? compCell.value : null,
            absoluteDiff: absDiff,
            relativeDiffPct: relPct,
            unit: unitOut || null,
            coverageText: `${view.rows.length} territórios comparados na visão ${view.title}`,
            status: diffPossible ? 'PASS' : 'INSUFFICIENT',
            interpretation: diffPossible
              ? `Contraste entre ${compRow.rowLabel} (${compCell!.formattedValue}) e ${baseRow.rowLabel} (${baseCell!.formattedValue}): diferença de ${absDiff?.toLocaleString('pt-BR')} ${unitOut}${relPct !== null ? ` (${relPct.toLocaleString('pt-BR')}%)` : ''}.`
              : baseCell?.missingOrBlockReason ?? compCell?.missingOrBlockReason ?? 'Sem par válido no mesmo período/estrato entre territórios.',
            reportKey: compCell?.reportKey ?? baseCell?.reportKey ?? null,
            constraints: diffPossible ? [] : ['Requer observações válidas nos territórios comparados sob mesma competência e estrato.'],
            summary: diffPossible
              ? `${compRow.rowLabel} vs ${baseRow.rowLabel}: Δ = ${absDiff?.toLocaleString('pt-BR')} ${unitOut}.`
              : `Contraste territorial incompleto para ${mCol.label}.`,
            reason: diffPossible
              ? `Contraste entre recortes territoriais homogêneos (${baseRow.rowLabel} = ${baseCell!.formattedValue}; ${compRow.rowLabel} = ${compCell!.formattedValue}).`
              : 'Pelo menos um dos territórios comparados possui lacuna ou divergência de unidade/estrato.',
            blockReason: diffPossible ? null : 'Lacuna territorial ou incompatibilidade de recorte.',
          });
        }
      }
    }

    return out;
  }

  /**
   * Builds all MatrixViewSpec instances (P06) and CellAnalysisReportRecord dictionary (P09) for a task.
   */
  public buildViewsAndCellReportsForTask(task: AnalysisTaskRecord): {
    matrixViews: MatrixViewSpec[];
    cellReportsByKey: Record<string, CellAnalysisReportRecord>;
  } {
    const matrixViews: MatrixViewSpec[] = [];
    const cellReportsByKey: Record<string, CellAnalysisReportRecord> = {};
    const accessById = new Map(task.accessRecords.map((a) => [a.accessId, a]));
    const graphEdges = task.dependencyGraph?.edges ?? [];
    const graphNodesById = new Map((task.dependencyGraph?.nodes ?? []).map((n) => [n.id, n]));

    const getUpstreamIds = (nodeId: string): string[] =>
      Array.from(new Set(graphEdges.filter((e) => e.to === nodeId).map((e) => e.from)));
    const getDownstreamIds = (nodeId: string): string[] =>
      Array.from(new Set(graphEdges.filter((e) => e.from === nodeId).map((e) => e.to)));

    const formatNumber = (val: number | string | null, unit: string): string => {
      if (val === null || val === undefined) return 'Sem dado disponível';
      const numStr = typeof val === 'number' ? String(Number(val.toFixed(4))).replace('.', ',') : String(val);
      return unit ? `${numStr} ${unit}` : numStr;
    };

    const classifyDataCellKind = (c: MISUSDataCell): MatrixViewCell['cellKind'] => {
      if (c.revoked || c.system_to != null) return 'REVOKED';
      if (c.epistemic_state === 'CONFLITANTE') return 'CONFLICT';
      if (c.value === null || c.value === undefined || c.value_defined_mask === 0) return 'GAP';
      if (c.value === 0 && c.value_defined_mask === 1) return 'ZERO_MEASURED';
      if (c.data_nature === 'SINTÉTICO' || c.data_nature === 'HÍBRIDO' || c.data_nature === 'IMPUTADO') {
        return 'SYNTHETIC';
      }
      return 'DATA';
    };

    const shortExplanationForDataCell = (c: MISUSDataCell): string => {
      if (c.revoked) return `Valor invalidado (F23): ${c.revocation_reason ?? 'revogado'}.`;
      if (c.epistemic_state === 'CONFLITANTE') return 'Conflito não resolvido entre fontes ou versões.';
      if (c.value === null || c.value === undefined || c.value_defined_mask === 0) {
        return c.missing_reason ?? 'Lacuna explícita preservada sem substituição por zero.';
      }
      if (c.value === 0) {
        return 'Zero efetivamente medido pela fonte (não é ausência de dado).';
      }
      if (c.data_nature === 'REAL' && c.epistemic_state === 'OBSERVADO') {
        return `Observado em fonte oficial (${c.scopeBinding?.sourceRef ?? 'origem oficial'}).`;
      }
      if (c.data_nature === 'REAL' && c.epistemic_state === 'CALCULADO') {
        return 'Calculado deterministicamente a partir de dados oficiais.';
      }
      return 'Estimado por método analítico/simulação controlada para apoio analítico.';
    };

    const registerDimensionReport = (params: {
      matrixId: MatrixId;
      matrixName: string;
      rowKey: string;
      colKey: string;
      colLabel: string;
      dimValue: string;
      territoryName: string;
      period: string;
      stratum: string;
      description?: string;
    }): string => {
      const reportKey = `DIM::${params.matrixId}::${params.rowKey}::${params.colKey}`;
      if (cellReportsByKey[reportKey]) return reportKey;
      const matNodeRevoked = Boolean(graphNodesById.get(`MAT-${task.taskId}-${params.matrixId}`)?.revoked);
      const baseRep: CellAnalysisReportRecord = {
        reportKey,
        taskId: task.taskId,
        targetKind: 'CATALOG_FIELD',
        identification: {
          matrixId: params.matrixId,
          matrixName: params.matrixName,
          fieldId: params.colKey,
          fieldLabel: `${params.colLabel}: ${params.dimValue}`,
          rowKey: params.rowKey,
          colKey: params.colKey,
          territoryId: params.territoryName,
          territoryName: params.territoryName,
          period: params.period,
          grain: 'DIMENSAO_DE_LINHA',
          stratum: params.stratum,
          version: 1,
        },
        valueAndSemantics: {
          rawValue: params.dimValue,
          formattedValue: params.dimValue,
          unit: 'identificador contextual',
          scale: 'nominal',
          polarity: 0,
          domain: 'DIMENSAO_CHAVE',
          observationMask: 1,
          valueDefinedMask: 1,
          admissibilityMask: 1,
          semanticInterpretation:
            params.description ??
            `Identificador de recorte (${params.colLabel} = '${params.dimValue}') usado para indexar os indicadores desta linha na dimensão ${params.matrixName}. Não representa grandeza numérica medida.`,
        },
        originAndProvenance: {
          dataNature: task.dataNature,
          originLabel: task.provenance.originLabel,
          epistemicState: 'OBSERVADO',
          operationalStatus: 'PASS',
          satyaOperationalStatus: task.satyaOperationalStatus,
          provenance24: {
            ...task.provenance,
            generationOrImputationMethod: 'Eixo estrutural de definição do recorte (dimensão/chave da linha)',
          },
          datasetId: null,
          sourceId: 'ED09_MATRIX_AXIS',
          accessId: null,
          sourceUrl: null,
          sha256: null,
          retrievedAt: task.createdAt,
          scopeReceiptSha256: null,
          lineageIds: [],
        },
        formulaAndCalculation: {
          operationId: null,
          operationLabel: 'Chave identificadora de eixo',
          methodId: 'DIMENSIONAL_KEY',
          symbolicFormula: `${params.colKey} = "${params.dimValue}"`,
          plainLanguageExplanation:
            'Célula de dimensão que identifica território, competência, estrato ou indicador da linha, sem agregação numérica.',
          inputs: [],
          stepByStepSubstitution: `Eixo ${params.colLabel} = ${params.dimValue}`,
          resultFormatted: params.dimValue,
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Eixo estrutural da matriz ${params.matrixId}`,
          relatedContracts: [],
          compatR: null,
          joinCardinality: 'Não aplicável (eixo nominal)',
          hyperedges: HYPEREDGES_H.filter((h) => h.matrices.includes(params.matrixId)).map((h) => h.id as HyperedgeId),
        },
        qualityAndBlocks: {
          missingnessClass: 'EIXO_ESTRUTURAL',
          missingOrBlockReason: null,
          qualityGatesPassed: ['DIMENSIONAL_INDEX_EXPLICIT'],
          blockers: [],
          recommendedAction: null,
          recommendedDatasetIds: [],
        },
        revocationAndDependencies: {
          nodeId: `MAT-${task.taskId}-${params.matrixId}`,
          revoked: matNodeRevoked,
          revocationReason: graphNodesById.get(`MAT-${task.taskId}-${params.matrixId}`)?.revocationReason ?? null,
          upstreamNodeIds: [],
          downstreamNodeIds: [],
          exportBlocked: Boolean(task.revocationState?.exportBlocked),
        },
        governanceAndDisclaimers: {
          releaseGlobal: false,
          humanReviewRequired: true,
          allowedUses: ['Identificação inequívoca de recorte territorial, temporal e conceitual'],
          prohibitedUses: ['Conversão de identificador nominal em medida numérica'],
          susDisclaimer: MANDATORY_SUS_DISCLAIMER,
        },
      };
      baseRep.explanation = buildExplanationContentForReport(baseRep, {
        targetType: 'DIMENSION',
        shortAnswer: `${params.colLabel}: '${params.dimValue}' identifica o recorte desta linha.`,
        whatItAnswers: `Indica qual ${params.colLabel.toLowerCase()} está representado nesta linha da dimensão ${params.matrixName}.`,
        coverageText: 'Chave estrutural obrigatória presente no recorte',
        limitations: ['Célula nominal de identificação; clique em células de medida para inspecionar cálculo e proveniência numérica.'],
      });
      cellReportsByKey[reportKey] = baseRep;
      return reportKey;
    };

    const registerEmptySliceReport = (params: {
      matrixId: MatrixId;
      matrixName: string;
      rowKey: string;
      varId: string;
      varLabel: string;
      unit: string;
      territory: string;
      period: string;
      stratum: string;
      reason: string;
    }): string => {
      const reportKey = `EMPTY::${params.matrixId}::${params.rowKey}::${params.varId}`;
      if (cellReportsByKey[reportKey]) return reportKey;
      const specCandidate = (task.requiredCellSpecs ?? []).find(
        (s) => s.matrix_id === params.matrixId && s.variable_id === params.varId,
      );
      const rep: CellAnalysisReportRecord = {
        reportKey,
        taskId: task.taskId,
        targetKind: 'REQUIRED_SPEC',
        identification: {
          matrixId: params.matrixId,
          matrixName: params.matrixName,
          fieldId: params.varId,
          fieldLabel: params.varLabel,
          rowKey: params.rowKey,
          colKey: params.varId,
          territoryId: params.territory,
          territoryName: params.territory,
          period: params.period,
          grain: specCandidate?.grain ?? 'RECORTE_DA_CELULA',
          stratum: params.stratum,
          version: 1,
        },
        valueAndSemantics: {
          rawValue: null,
          formattedValue: 'Sem dado disponível',
          unit: params.unit,
          scale: 'indefinida (vazia)',
          polarity: 0,
          domain: '⊥ (não materializada)',
          observationMask: 0,
          valueDefinedMask: 0,
          admissibilityMask: 0,
          semanticInterpretation: `A combinação (${params.varLabel}, ${params.territory}, ${params.period}, estrato ${params.stratum}) não possui valor materializado nesta tarefa. A ausência é mantida explicitamente sem preenchimento por zero.`,
        },
        originAndProvenance: {
          dataNature: 'NONE' as DataNature,
          originLabel: 'SEM DADO VERIFICADO',
          epistemicState: 'INSUFICIENTE',
          operationalStatus: 'INSUFFICIENT',
          satyaOperationalStatus: 'ACESSO_INDISPONÍVEL',
          provenance24: {
            ...task.provenance,
            id: `PROV-EMPTY-${params.matrixId}-${params.varId}`,
            origin: 'REAL',
            originLabel: 'REAL — OBSERVADO',
            whyNotReal: params.reason,
            realAccessStatus: 'INDIRECT',
            generationOrImputationMethod: 'Lacuna explícita sem imputação automática',
            epistemicState: 'INSUFICIENTE',
            operationalStatus: 'INSUFFICIENT',
            lineagePath: [],
          },
          datasetId: specCandidate?.dataset_priority?.[0] ?? null,
          sourceId: null,
          accessId: null,
          sourceUrl: null,
          sha256: null,
          retrievedAt: 'Não materializado neste recorte',
          scopeReceiptSha256: null,
          lineageIds: [],
        },
        formulaAndCalculation: {
          operationId: 'RAW_VALUE',
          operationLabel: 'Célula vazia no cruzamento de linha e coluna',
          methodId: null,
          symbolicFormula: 'v(c) = ⊥',
          plainLanguageExplanation: params.reason,
          inputs: [],
          stepByStepSubstitution: `${params.rowKey} × ${params.varId} → ⊥`,
          resultFormatted: 'Sem dado disponível',
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Matriz ${params.matrixId}`,
          relatedContracts: [],
          compatR: null,
          joinCardinality: 'EMPTY',
          hyperedges: HYPEREDGES_H.filter((h) => h.matrices.includes(params.matrixId)).map((h) => h.id as HyperedgeId),
        },
        qualityAndBlocks: {
          missingnessClass: 'EMPTY_SLICE',
          missingOrBlockReason: params.reason,
          qualityGatesPassed: [],
          blockers: [params.reason],
          recommendedAction: specCandidate?.dataset_priority?.length
            ? `Consultar ou sincronizar fontes recomendadas: ${specCandidate.dataset_priority.join(', ')}.`
            : 'Fornecer registro primário correspondente a este território e competência.',
          recommendedDatasetIds: specCandidate?.dataset_priority ?? [],
        },
        revocationAndDependencies: {
          nodeId: `MAT-${task.taskId}-${params.matrixId}`,
          revoked: Boolean(graphNodesById.get(`MAT-${task.taskId}-${params.matrixId}`)?.revoked),
          revocationReason: graphNodesById.get(`MAT-${task.taskId}-${params.matrixId}`)?.revocationReason ?? null,
          upstreamNodeIds: [],
          downstreamNodeIds: [],
          exportBlocked: Boolean(task.revocationState?.exportBlocked),
        },
        governanceAndDisclaimers: {
          releaseGlobal: false,
          humanReviewRequired: true,
          allowedUses: ['Registro transparente de lacuna na matriz'],
          prohibitedUses: ['Assumir valor igual a zero'],
          susDisclaimer: MANDATORY_SUS_DISCLAIMER,
        },
      };
      rep.explanation = buildExplanationContentForReport(rep, {
        targetType: 'GAP',
        shortAnswer: `Sem dado disponível para '${params.varLabel}' em ${params.territory} (${params.period}).`,
        whatItAnswers: `Indica se há valor para '${params.varLabel}' especificamente neste cruzamento de ${params.territory} e ${params.period}.`,
        coverageText: '0 de 1 célula materializada neste cruzamento',
      });
      cellReportsByKey[reportKey] = rep;
      return reportKey;
    };

    // 1. Register CellAnalysisReportRecord for every materialized MISUSDataCell (EX01, EX02, EX06)
    for (const cell of task.cells) {
      const mId = cell.matrix_id as MatrixId;
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const contract = isValidMatrixId(mId) ? getMatrixContract(mId) : null;
      const typedField = contract?.typedFields.find((f) => f.id === cell.variable_id);

      // Strict cell-own provenance lookup (EX01: NEVER fallback to task.accessRecords[0]!)
      const primaryAccess = cell.lineage_ids.map((id) => accessById.get(id)).find(Boolean) ?? null;
      const diagRelation = task.directedRelations?.find((r) => r.from === mId && r.to === mId);
      const relatedCrossings = (task.directedRelations ?? []).filter(
        (r) => (r.from === mId || r.to === mId) && r.from !== r.to,
      );
      const partHyperedges = HYPEREDGES_H.filter((h) => h.matrices.includes(mId)).map((h) => h.id as HyperedgeId);
      const reportKey = `CELL::${cell.cell_id}`;

      const obsMask: 0 | 1 = cell.observation_mask === 1 ? 1 : 0;
      const valDefMask: 0 | 1 = cell.value_defined_mask === 1 ? 1 : 0;
      const admMask: 0 | 1 = cell.admissibility_mask === 1 ? 1 : 0;
      const isZeroMeasured = cell.value === 0 && valDefMask === 1 && !cell.revoked;
      const contentSha256 = primaryAccess?.sha256 ?? cell.provenance.syntheticSpecSha256 ?? null;
      const scopeReceiptSha256 = cell.scopeBinding?.receiptRef ?? null;

      let plainHowObtained: string;
      let semanticNote: string;
      if (cell.revoked) {
        plainHowObtained = `Célula revogada em cascata (F23): ${cell.revocation_reason ?? 'artefato invalidado'}.`;
        semanticNote = `${cell.variable_name} em ${cell.territory} (${cell.period}) foi revogada e não deve ser utilizada em conclusões ou exportações.`;
      } else if (cell.epistemic_state === 'CONFLITANTE') {
        plainHowObtained = 'Divergência identificada entre registros oficiais ou definições para o mesmo recorte.';
        semanticNote = `${cell.variable_name} apresentou valores divergentes em ${cell.territory} (${cell.period}); conflito preservado sem escolha automática.`;
      } else if (cell.value === null || valDefMask === 0) {
        plainHowObtained = cell.missing_reason ?? 'Registro sem valor numérico definido (ausência explícita preservada como ⊥).';
        semanticNote = `${cell.variable_name} na dimensão ${matMeta?.name ?? mId} está sem dado disponível em ${cell.territory} (${cell.period}).`;
      } else if (isZeroMeasured) {
        plainHowObtained =
          cell.data_nature === 'REAL'
            ? 'Valor igual a zero efetivamente medido e registrado pela fonte oficial (não se trata de ausência de dado).'
            : 'Valor igual a zero gerado de forma explícita pelo modelo simulado (não se trata de ausência de dado).';
        semanticNote = `${cell.variable_name} na dimensão ${matMeta?.name ?? mId} registrou valor exato 0 ${cell.unit} em ${cell.territory} (${cell.period}, estrato ${cell.stratum}).`;
      } else if (cell.data_nature === 'REAL' && cell.epistemic_state === 'CALCULADO') {
        plainHowObtained = 'Valor calculado deterministicamente a partir de registros oficiais verificados no mesmo recorte.';
        semanticNote = `${cell.variable_name} na dimensão ${matMeta?.name ?? mId} para ${cell.territory} (${cell.period}, estrato ${cell.stratum}): ${formatNumber(cell.value, cell.unit)} obtido por cálculo sobre base real.`;
      } else if (cell.data_nature === 'REAL') {
        plainHowObtained =
          'Valor primário extraído de fonte oficial verificada para o território, competência e grão contratual.';
        semanticNote = `${cell.variable_name} na dimensão ${matMeta?.name ?? mId} para ${cell.territory} (${cell.period}, estrato ${cell.stratum}): ${formatNumber(cell.value, cell.unit)} observado em base oficial.`;
      } else {
        plainHowObtained =
          cell.provenance.generationOrImputationMethod ||
          'Valor sintético/estimado gerado por simulação paramétrica controlada com semente determinística registrada.';
        semanticNote = `${cell.variable_name} na dimensão ${matMeta?.name ?? mId} para ${cell.territory} (${cell.period}, estrato ${cell.stratum}): ${formatNumber(cell.value, cell.unit)} sob natureza ${cell.data_nature} (apoio analítico).`;
      }

      const unitNorm = cell.unit || '';
      const defVer =
        cell.scopeBinding?.definitionVersion ??
        cell.syntheticSpecMeta?.measure_definition_version ??
        `v${cell.version ?? 1}`;

      const record: CellAnalysisReportRecord = {
        reportKey,
        taskId: task.taskId,
        targetKind: 'DATA_CELL',
        identification: {
          matrixId: mId,
          matrixName: matMeta?.name ?? mId,
          fieldId: cell.variable_id,
          fieldLabel: cell.variable_name,
          rowKey: `${cell.territory} · ${cell.period} · ${cell.stratum}`,
          colKey: cell.variable_id,
          territoryId: cell.scopeBinding?.territoryId ?? cell.territory,
          territoryName: cell.territory,
          period: cell.period,
          grain: cell.scopeBinding?.grain ?? cell.syntheticSpecMeta?.grain ?? (contract ? contract.rowGrainKeys.join('+') : 'TERRITORIO_PERIODO'),
          stratum: cell.stratum || 'GERAL',
          version: cell.version ?? 1,
        },
        valueAndSemantics: {
          rawValue: cell.value,
          formattedValue: isZeroMeasured ? `0 ${unitNorm} (zero medido)`.trim() : formatNumber(cell.value, unitNorm),
          unit: unitNorm,
          scale: unitNorm === '%' ? 'percentual' : 'absoluta',
          polarity: 0,
          domain: typedField?.type ?? 'R',
          observationMask: obsMask,
          valueDefinedMask: valDefMask,
          admissibilityMask: admMask,
          semanticInterpretation: semanticNote,
        },
        originAndProvenance: {
          dataNature: cell.data_nature,
          originLabel: cell.provenance.originLabel,
          epistemicState: cell.epistemic_state,
          operationalStatus: cell.operational_status,
          satyaOperationalStatus: cell.satya_operational_status,
          provenance24: cell.provenance,
          datasetId: cell.scopeBinding?.sourceRef ?? primaryAccess?.sourceId ?? null,
          sourceId: primaryAccess?.sourceId ?? cell.scopeBinding?.sourceRef ?? null,
          accessId: primaryAccess?.accessId ?? null,
          sourceUrl: primaryAccess?.url ?? null,
          sha256: contentSha256,
          retrievedAt: cell.provenance.realAccessTimestamp || (primaryAccess?.timestamp ?? 'Não informado na célula'),
          scopeReceiptSha256,
          lineageIds: cell.lineage_ids,
        },
        formulaAndCalculation: {
          operationId: cell.epistemic_state === 'CALCULADO' ? 'PROPORTION' : 'RAW_VALUE',
          operationLabel:
            cell.epistemic_state === 'CALCULADO'
              ? 'Valor derivado por fórmula explícita'
              : 'Valor observado ou estimado na célula',
          methodId: cell.formula_ref ?? cell.provenance.methodReference,
          symbolicFormula: cell.formula_ref ?? 'x_{i,t,s} = valor(célula)',
          plainLanguageExplanation: plainHowObtained,
          inputs: [
            {
              symbol: 'x',
              label: cell.variable_name,
              value: cell.value,
              unit: unitNorm,
              sourceRef: cell.scopeBinding?.sourceRef ?? primaryAccess?.sourceId ?? cell.cell_id,
            },
          ],
          stepByStepSubstitution: `x(${cell.territory}, ${cell.period}, ${cell.stratum}) = ${formatNumber(cell.value, unitNorm)}`,
          resultFormatted: formatNumber(cell.value, unitNorm),
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Diagonal K(${mId},${mId}) [SELF_TRANSFORM] + ${relatedCrossings.length} relação(ões) dirigida(s) no recorte`,
          relatedContracts: relatedCrossings.map(
            (r) => `${r.from}→${r.to} (${r.contractId ?? r.gridStatus}: ${r.executionStatus})`,
          ),
          compatR: diagRelation?.compatR ?? null,
          joinCardinality: diagRelation?.joinAnalysis?.cardinality ?? 'N/A',
          hyperedges: partHyperedges,
        },
        qualityAndBlocks: {
          missingnessClass: cell.revoked
            ? 'REVOGADA_F23'
            : cell.value === null || valDefMask === 0
              ? 'LACUNA_PRIMARIA'
              : isZeroMeasured
                ? 'ZERO_EFETIVAMENTE_MEDIDO'
                : 'COMPLETO',
          missingOrBlockReason: cell.revocation_reason ?? cell.missing_reason ?? cell.quarantine_reason ?? null,
          qualityGatesPassed:
            admMask === 1 && !cell.revoked
              ? ['G1_PROVENANCE_24', 'G2_SCOPE_BINDING', 'G3_UNIT_CONTRACT', 'G4_SCHEMA_VALID']
              : [],
          blockers: cell.revoked
            ? [cell.revocation_reason ?? 'Célula revogada por F23.']
            : cell.value === null || valDefMask === 0
              ? [cell.missing_reason ?? 'Valor ausente.']
              : cell.quarantine_reason
                ? [cell.quarantine_reason]
                : [],
          recommendedAction: cell.revoked
            ? 'Revalidar a raiz revogada no DAG F23 e emitir nova versão da tarefa.'
            : null,
          recommendedDatasetIds: cell.scopeBinding?.sourceRef ? [cell.scopeBinding.sourceRef] : [],
        },
        revocationAndDependencies: {
          nodeId: cell.cell_id,
          revoked: Boolean(cell.revoked),
          revocationReason: cell.revocation_reason ?? null,
          upstreamNodeIds: getUpstreamIds(cell.cell_id),
          downstreamNodeIds: getDownstreamIds(cell.cell_id),
          exportBlocked: Boolean(task.revocationState?.exportBlocked),
        },
        governanceAndDisclaimers: {
          releaseGlobal: false,
          humanReviewRequired: true,
          allowedUses: cell.provenance.allowedUses,
          prohibitedUses: cell.provenance.prohibitedUses,
          susDisclaimer: MANDATORY_SUS_DISCLAIMER,
        },
      };

      record.explanation = buildExplanationContentForReport(record, {
        shortAnswer: shortExplanationForDataCell(cell),
        sourceOrMethod: plainHowObtained,
        definitionVersion: defVer,
        universe: cell.scopeBinding?.universe ?? `${cell.territory} (${cell.period})`,
        acquisitionStatus: primaryAccess
          ? `${primaryAccess.accessLevel}${primaryAccess.httpStatus ? ` (HTTP ${primaryAccess.httpStatus})` : ''}`
          : (cell.data_nature === 'REAL' ? 'Fonte real registrada' : 'Geração analítica controlada'),
        observedCount: cell.data_nature === 'REAL' && obsMask === 1 ? 1 : 0,
        simulatedCount: cell.data_nature !== 'REAL' && valDefMask === 1 ? 1 : 0,
        missingCount: valDefMask === 0 ? 1 : 0,
        totalCount: 1,
        coveragePct: valDefMask === 1 ? 100 : 0,
      });

      cellReportsByKey[reportKey] = record;
      cellReportsByKey[cell.cell_id] = record;
    }

    // 2. Register CellAnalysisReportRecord for every RequiredCellSpec / Q_BLOCK gap (EX03 & EX06)
    const coverageEntries = task.coverageBreakdown?.entries ?? [];
    for (const entry of coverageEntries) {
      if (entry.bucket !== 'Q_BLOCK') continue;
      const spec = matchRequiredSpecForEntry(task.requiredCellSpecs, entry);
      const mId = entry.matrix_id as MatrixId;
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const dsList = spec?.dataset_priority ?? (entry.dataset_id ? [entry.dataset_id] : []);
      const reportKey = `SPEC::${entry.spec_key}`;
      const outcomeLabel = formatAcquisitionOutcomePtBr(entry.acquisition_outcome);
      const wasExternallyQueried =
        Boolean(entry.external_attempted) && entry.acquisition_outcome !== 'NOT_QUERIED';
      const gapRealAccessStatus: SourceAccessLevel =
        entry.acquisition_outcome === 'ACCESS_FAILED'
          ? 'ACCESS_FAILED'
          : 'INDIRECT';

      const gapProv: Provenance24Fields = {
        ...task.provenance,
        id: `PROV-GAP-${entry.spec_key}`,
        origin: 'REAL',
        originLabel: 'REAL — OBSERVADO',
        whyNotReal: entry.reason || 'Sem registro primário oficial verificado para a chave lógica solicitada.',
        realSourceAttempted:
          dsList.length > 0
            ? dsList.join(', ')
            : entry.acquisition_outcome === 'NOT_QUERIED'
              ? 'Nenhuma fonte externa consultada neste modo de acesso'
              : 'Repositório local/fontes catalogadas',
        realAccessStatus: gapRealAccessStatus,
        realAccessTimestamp: wasExternallyQueried
          ? (entry.external_attempt_timestamp ?? task.createdAt)
          : 'Não consultado externamente',
        generationOrImputationMethod: `Bloqueio fail-closed (${outcomeLabel}) — nenhum valor fabricado`,
        methodReference: entry.acquisition_outcome ?? 'Q_BLOCK',
        epistemicState: 'INSUFICIENTE',
        operationalStatus: 'INSUFFICIENT',
        lineagePath: dsList,
      };

      const gapReport: CellAnalysisReportRecord = {
        reportKey,
        taskId: task.taskId,
        targetKind: 'REQUIRED_SPEC',
        identification: {
          matrixId: mId,
          matrixName: matMeta?.name ?? mId,
          fieldId: entry.variable_id,
          fieldLabel: spec?.variable_name ?? entry.variable_id,
          rowKey: `${spec?.territory_id ?? task.territory} · ${spec?.reference_period ?? task.period} · ${spec?.stratum_id ?? 'GERAL'}`,
          colKey: entry.variable_id,
          territoryId: spec?.territory_id ?? task.territory,
          territoryName: spec?.territory_name ?? task.territory,
          period: spec?.reference_period ?? task.period,
          grain: spec?.grain ?? 'RECORTE_DA_CHAVE_REQUERIDA',
          stratum: spec?.stratum_id ?? 'GERAL',
          version: 1,
        },
        valueAndSemantics: {
          rawValue: null,
          formattedValue: 'Sem dado disponível',
          unit: spec?.unit_id ?? '',
          scale: 'indefinida (lacuna)',
          polarity: 0,
          domain: '⊥ (ausente)',
          observationMask: 0,
          valueDefinedMask: 0,
          admissibilityMask: 0,
          semanticInterpretation: `Indicador requerido '${spec?.variable_name ?? entry.variable_id}' (${matMeta?.name ?? mId}) permaneceu sem preenchimento: ${outcomeLabel}. A lacuna é preservada explicitamente como ausente sem coerção para zero.`,
        },
        originAndProvenance: {
          dataNature: 'NONE' as DataNature,
          originLabel: 'SEM DADO VERIFICADO',
          epistemicState: 'INSUFICIENTE',
          operationalStatus: 'INSUFFICIENT',
          satyaOperationalStatus: 'ACESSO_INDISPONÍVEL',
          provenance24: gapProv,
          datasetId: dsList[0] ?? null,
          sourceId: dsList[0] ?? null,
          accessId: null,
          sourceUrl: null,
          sha256: null,
          retrievedAt: wasExternallyQueried
            ? (entry.external_attempt_timestamp ?? task.createdAt)
            : 'Não consultado externamente',
          scopeReceiptSha256: null,
          lineageIds: [],
        },
        formulaAndCalculation: {
          operationId: 'RAW_VALUE',
          operationLabel: 'Indicador requerido sem registro verificado',
          methodId: spec?.formula_consumers?.[0] ?? null,
          symbolicFormula: 'x_{i,t,s} = ⊥ (lacuna preservada)',
          plainLanguageExplanation: `${outcomeLabel}. ${entry.reason}`,
          inputs: [],
          stepByStepSubstitution: `Chave ${entry.spec_key} → ⊥ (${outcomeLabel}: ${entry.reason})`,
          resultFormatted: '⊥ (Sem dado disponível)',
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Matriz ${mId} em K(${mId},${mId})`,
          relatedContracts: [],
          compatR: null,
          joinCardinality: 'EMPTY',
          hyperedges: HYPEREDGES_H.filter((h) => h.matrices.includes(mId)).map((h) => h.id as HyperedgeId),
        },
        qualityAndBlocks: {
          missingnessClass: entry.acquisition_outcome ?? 'Q_BLOCK_FAIL_CLOSED',
          missingOrBlockReason: entry.reason || outcomeLabel,
          qualityGatesPassed: [],
          blockers: [entry.reason || outcomeLabel],
          recommendedAction:
            dsList.length > 0
              ? `Sincronizar ou fornecer base oficial (${dsList.join(', ')}) para este território e competência.`
              : 'Fornecer base primária oficial verificada para este território e competência.',
          recommendedDatasetIds: dsList,
        },
        revocationAndDependencies: {
          nodeId: `MAT-${task.taskId}-${mId}`,
          revoked: Boolean(graphNodesById.get(`MAT-${task.taskId}-${mId}`)?.revoked),
          revocationReason: graphNodesById.get(`MAT-${task.taskId}-${mId}`)?.revocationReason ?? null,
          upstreamNodeIds: getUpstreamIds(`MAT-${task.taskId}-${mId}`),
          downstreamNodeIds: getDownstreamIds(`MAT-${task.taskId}-${mId}`),
          exportBlocked: Boolean(task.revocationState?.exportBlocked),
        },
        governanceAndDisclaimers: {
          releaseGlobal: false,
          humanReviewRequired: true,
          allowedUses: ['Diagnóstico transparente de lacuna de cobertura'],
          prohibitedUses: ['Substituição por zero', 'Decisão clínica, orçamentária ou institucional'],
          susDisclaimer: MANDATORY_SUS_DISCLAIMER,
        },
      };

      gapReport.explanation = buildExplanationContentForReport(gapReport, {
        targetType: 'GAP',
        shortAnswer: `Lacuna (${outcomeLabel}): '${gapReport.identification.fieldLabel}' sem preenchimento em ${gapReport.identification.territoryName} (${gapReport.identification.period}).`,
        acquisitionStatus: outcomeLabel,
        sourceOrMethod: gapProv.generationOrImputationMethod,
        observedCount: 0,
        simulatedCount: 0,
        missingCount: 1,
        totalCount: 1,
        coveragePct: 0,
        definitionVersion: spec?.measure_definition_version ?? 'v1',
      });

      cellReportsByKey[reportKey] = gapReport;
      cellReportsByKey[`REQ::${entry.spec_key}`] = gapReport;
    }

    // 3. Register CellAnalysisReportRecord for ALL 400 positions in Metamatrix K (including NOT_EVALUATED, PARTIALLY_EXECUTED & non-relational operators — EX07/EX08)
    for (const rel of task.directedRelations ?? []) {
      const kReport = this.buildStaticKPositionReport(task, rel, graphNodesById, getUpstreamIds, getDownstreamIds);
      cellReportsByKey[rel.reportKey] = kReport;
      cellReportsByKey[`K::${rel.from}->${rel.to}`] = kReport;
    }

    // 4. Register CellAnalysisReportRecord for every evaluated Hyperedge H1–H5
    for (const he of task.hyperedgeEvaluations ?? []) {
      const reportKey = `H::${he.hyperedgeId}`;
      const heReport: CellAnalysisReportRecord = {
        reportKey,
        taskId: task.taskId,
        targetKind: 'HYPEREDGE',
        identification: {
          matrixId: he.requiredMatrices[0] ?? null,
          matrixName: `Hiperaresta ${he.hyperedgeId} — ${he.name}`,
          fieldId: he.hyperedgeId,
          fieldLabel: `${he.hyperedgeId}: ${he.name}`,
          rowKey: he.hyperedgeId,
          colKey: he.requiredMatrices.join(' ∩ '),
          territoryId: task.territoryRef?.territory_id ?? task.territory,
          territoryName: task.territory,
          period: task.period,
          grain: 'HIPERARESTA_SIMULTANEA',
          stratum: 'GERAL',
          version: 1,
        },
        valueAndSemantics: {
          rawValue: he.admissible ? 1 : 0,
          formattedValue: he.admissible
            ? `ADMISSÍVEL (${he.sharedKeyCount} chave(s) simultânea(s))`
            : `BLOQUEADA (${he.status})`,
          unit: 'admissibilidade simultânea',
          scale: 'binária não-compensatória',
          polarity: 1,
          domain: '{0, 1}',
          observationMask: he.presentMatrices.length === he.requiredMatrices.length ? 1 : 0,
          valueDefinedMask: 1,
          admissibilityMask: he.admissible ? 1 : 0,
          semanticInterpretation: `Hiperaresta ${he.hyperedgeId} (${he.schemaSpec.method}) exige presença simultânea de [${he.requiredMatrices.join(', ')}]. Presentes: [${he.presentMatrices.join(', ')}]; Ausentes: [${he.missingMatrices.join(', ') || 'nenhuma'}].`,
        },
        originAndProvenance: {
          dataNature: task.dataNature,
          originLabel: task.provenance.originLabel,
          epistemicState: he.admissible ? 'CALCULADO' : 'INSUFICIENTE',
          operationalStatus: he.status,
          satyaOperationalStatus: task.satyaOperationalStatus,
          provenance24: task.provenance,
          datasetId: null,
          sourceId: 'ED10_HYPEREDGE_ENGINE',
          accessId: null,
          sourceUrl: null,
          sha256: null,
          retrievedAt: task.createdAt,
          scopeReceiptSha256: null,
          lineageIds: [],
        },
        formulaAndCalculation: {
          operationId: null,
          operationLabel: he.schemaSpec.method,
          methodId: he.schemaSpec.method,
          symbolicFormula: `Adm(${he.hyperedgeId}) = (M_req ⊆ M_pres) ∧ (|⋂ Keys| > 0) ∧ (⋀ Compat_r = 1) ∧ (Vetos = ∅)`,
          plainLanguageExplanation: he.schemaSpec.conditions.join(' '),
          inputs: he.requiredMatrices.map((m) => ({
            symbol: m,
            label: `Presença de ${m}`,
            value: he.presentMatrices.includes(m) ? 1 : 0,
            unit: 'booleano',
            sourceRef: he.presentMatrices.includes(m) ? 'Presente com chaves' : 'Ausente',
          })),
          stepByStepSubstitution: `Presentes=${he.presentMatrices.length}/${he.requiredMatrices.length}; Chaves compartilhadas=${he.sharedKeyCount}; Vetos=${he.vetos.length}; Bloqueios=${he.blockers.length}`,
          resultFormatted: he.admissible ? 'ADMISSÍVEL (PASS)' : `BLOQUEADA (${he.status})`,
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Acoplamento multi-matriz [${he.requiredMatrices.join(', ')}]`,
          relatedContracts: he.directedCrossingsChecked.map(
            (c) => `${c.from}→${c.to} (Compat_r=${c.compatValue})`,
          ),
          compatR: null,
          joinCardinality: he.sharedKeyCount > 0 ? '1:1' : 'EMPTY',
          hyperedges: [he.hyperedgeId],
        },
        qualityAndBlocks: {
          missingnessClass: he.missingMatrices.length > 0 ? 'MATRIZ_OBRIGATORIA_AUSENTE' : 'COMPLETO',
          missingOrBlockReason: [...he.vetos, ...he.blockers][0] ?? null,
          qualityGatesPassed: he.admissible ? ['H_SIMULTANEOUS_INPUTS', 'H_NON_COMPENSATORY_AX06'] : [],
          blockers: [...he.vetos, ...he.blockers],
          recommendedAction:
            he.missingMatrices.length > 0
              ? `Incluir e resolver dados para as matrizes obrigatórias ausentes: ${he.missingMatrices.join(', ')}.`
              : null,
          recommendedDatasetIds: [],
        },
        revocationAndDependencies: {
          nodeId: `DAG-${task.taskId}`,
          revoked: Boolean(task.revocationState?.exportBlocked),
          revocationReason: task.revocationState?.exportBlockReason ?? null,
          upstreamNodeIds: he.requiredMatrices.map((m) => `MAT-${task.taskId}-${m}`),
          downstreamNodeIds: [`SYN-${task.taskId}`, `RPT-${task.taskId}`],
          exportBlocked: Boolean(task.revocationState?.exportBlocked),
        },
        governanceAndDisclaimers: {
          releaseGlobal: false,
          humanReviewRequired: true,
          allowedUses: task.provenance.allowedUses,
          prohibitedUses: task.provenance.prohibitedUses,
          susDisclaimer: MANDATORY_SUS_DISCLAIMER,
        },
      };
      heReport.explanation = buildExplanationContentForReport(heReport, {
        targetType: 'HYPEREDGE',
        observedCount: he.presentMatrices.length,
        simulatedCount: 0,
        missingCount: he.missingMatrices.length,
        totalCount: he.requiredMatrices.length,
        coveragePct: Number(((he.presentMatrices.length / Math.max(1, he.requiredMatrices.length)) * 100).toFixed(1)),
      });
      cellReportsByKey[reportKey] = heReport;
      cellReportsByKey[`HYPEREDGE::${he.hyperedgeId}`] = heReport;
    }

    // 5. Build MatrixViewSpec instances (EX04, EX05, EX09–EX12): CANONICAL_CONTRACT, PROJECTION_1D, PROJECTION_2D, TEMPORAL_COMPARISON, TERRITORIAL_COMPARISON, BLOCKED_OR_EMPTY
    const distinctTerritories = Array.from(
      new Set([
        ...task.cells.map((c) => c.scopeBinding?.territoryId ?? c.territory),
        ...(task.requiredCellSpecs ?? []).map((s) => s.territory_id),
      ].filter(Boolean)),
    );
    const distinctPeriods = Array.from(
      new Set([
        ...task.cells.map((c) => c.scopeBinding?.period ?? c.period),
        ...(task.requiredCellSpecs ?? []).map((s) => s.reference_period),
      ].filter(Boolean)),
    );

    const pushViewWithExplanation = (v: MatrixViewSpec) => {
      v.explanation = buildMatrixViewExplanation(v, task);
      matrixViews.push(v);
    };

    for (const rawMId of task.targetMatrices) {
      if (!isValidMatrixId(rawMId)) continue;
      const mId = rawMId as MatrixId;
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const matrixHumanName = matMeta?.name ?? mId;
      const contract = getMatrixContract(mId);
      const matCells = task.cells.filter((c) => c.matrix_id === mId);
      const matBlockedEntries = coverageEntries.filter((e) => e.matrix_id === mId && e.bucket === 'Q_BLOCK');

      // Variable columns for this matrix
      const varMap = new Map<string, { id: string; label: string; unit: string }>();
      for (const c of matCells) {
        if (!varMap.has(c.variable_id)) {
          varMap.set(c.variable_id, { id: c.variable_id, label: c.variable_name, unit: c.unit });
        }
      }
      for (const e of matBlockedEntries) {
        if (!varMap.has(e.variable_id)) {
          const spec = matchRequiredSpecForEntry(task.requiredCellSpecs, e);
          varMap.set(e.variable_id, {
            id: e.variable_id,
            label: spec?.variable_name ?? e.variable_id,
            unit: spec?.unit_id ?? '',
          });
        }
      }
      const varCols = Array.from(varMap.values());

      // Collision-safe row grouping by (territory, period, stratum) retaining all matching cells per variable (EX04)
      const rowGroupMap = new Map<
        string,
        {
          territoryId: string;
          territoryLabel: string;
          period: string;
          stratum: string;
          cellsByVar: Map<string, MISUSDataCell[]>;
          blockedByVar: Map<string, (typeof matBlockedEntries)[number]>;
        }
      >();

      for (const c of matCells) {
        const tId = c.scopeBinding?.territoryId ?? c.syntheticSpecMeta?.territory_id ?? c.territory;
        const pKey = c.scopeBinding?.period ?? c.syntheticSpecMeta?.reference_period ?? c.period;
        const sKey = c.scopeBinding?.stratum ?? c.syntheticSpecMeta?.stratum_id ?? c.stratum ?? 'GERAL';
        const rk = `${tId}::${pKey}::${sKey}`;
        const grp = rowGroupMap.get(rk) ?? {
          territoryId: tId,
          territoryLabel: c.territory,
          period: pKey,
          stratum: sKey,
          cellsByVar: new Map(),
          blockedByVar: new Map(),
        };
        const arr = grp.cellsByVar.get(c.variable_id) ?? [];
        // Deduplicate exact identical replicas (same value, unit, nature, entity_id, version, revoked)
        const isExactDuplicate = arr.some(
          (prev: MISUSDataCell) =>
            prev.value === c.value &&
            prev.unit === c.unit &&
            prev.data_nature === c.data_nature &&
            prev.entity_id === c.entity_id &&
            Boolean(prev.revoked) === Boolean(c.revoked),
        );
        if (!isExactDuplicate) {
          arr.push(c);
        }
        grp.cellsByVar.set(c.variable_id, arr);
        rowGroupMap.set(rk, grp);
      }

      for (const e of matBlockedEntries) {
        const spec = matchRequiredSpecForEntry(task.requiredCellSpecs, e);
        const tId = spec?.territory_id ?? task.territory;
        const tLabel = spec?.territory_name ?? tId;
        const pKey = spec?.reference_period ?? task.period;
        const sKey = spec?.stratum_id ?? 'GERAL';
        const rk = `${tId}::${pKey}::${sKey}`;
        const grp = rowGroupMap.get(rk) ?? {
          territoryId: tId,
          territoryLabel: tLabel,
          period: pKey,
          stratum: sKey,
          cellsByVar: new Map(),
          blockedByVar: new Map(),
        };
        if (!grp.cellsByVar.has(e.variable_id)) {
          grp.blockedByVar.set(e.variable_id, e);
        }
        rowGroupMap.set(rk, grp);
      }

      const columns: MatrixViewSpec['columns'] = [
        { key: 'territory', label: 'Território', role: 'DIMENSION' },
        { key: 'period', label: 'Período', role: 'DIMENSION' },
        { key: 'stratum', label: 'Estrato', role: 'DIMENSION' },
        ...varCols.map((v) => ({
          key: v.id,
          label: v.label,
          unit: v.unit,
          role: 'MEASURE' as const,
        })),
      ];

      let hasCollisionConflict = false;
      const rows: MatrixViewSpec['rows'] = Array.from(rowGroupMap.entries()).map(([rk, grp]) => {
        const territoryReportKey = registerDimensionReport({
          matrixId: mId,
          matrixName: matrixHumanName,
          rowKey: rk,
          colKey: 'territory',
          colLabel: 'Território',
          dimValue: grp.territoryLabel,
          territoryName: grp.territoryLabel,
          period: grp.period,
          stratum: grp.stratum,
        });
        const periodReportKey = registerDimensionReport({
          matrixId: mId,
          matrixName: matrixHumanName,
          rowKey: rk,
          colKey: 'period',
          colLabel: 'Período',
          dimValue: grp.period,
          territoryName: grp.territoryLabel,
          period: grp.period,
          stratum: grp.stratum,
        });
        const stratumReportKey = registerDimensionReport({
          matrixId: mId,
          matrixName: matrixHumanName,
          rowKey: rk,
          colKey: 'stratum',
          colLabel: 'Estrato',
          dimValue: grp.stratum,
          territoryName: grp.territoryLabel,
          period: grp.period,
          stratum: grp.stratum,
        });

        const cells: Record<string, MatrixViewCell> = {
          territory: {
            cellKey: `${rk}::territory`,
            rowKey: rk,
            colKey: 'territory',
            value: grp.territoryLabel,
            formattedValue: grp.territoryLabel,
            unit: '',
            dataNature: task.dataNature,
            epistemicState: 'OBSERVADO',
            operationalStatus: 'PASS',
            revoked: false,
            cellKind: 'DIMENSION',
            shortExplanation: `Recorte territorial: ${grp.territoryLabel}.`,
            reportKey: territoryReportKey,
          },
          period: {
            cellKey: `${rk}::period`,
            rowKey: rk,
            colKey: 'period',
            value: grp.period,
            formattedValue: grp.period,
            unit: '',
            dataNature: task.dataNature,
            epistemicState: 'OBSERVADO',
            operationalStatus: 'PASS',
            revoked: false,
            cellKind: 'DIMENSION',
            shortExplanation: `Competência analisada: ${grp.period}.`,
            reportKey: periodReportKey,
          },
          stratum: {
            cellKey: `${rk}::stratum`,
            rowKey: rk,
            colKey: 'stratum',
            value: grp.stratum,
            formattedValue: grp.stratum,
            unit: '',
            dataNature: task.dataNature,
            epistemicState: 'OBSERVADO',
            operationalStatus: 'PASS',
            revoked: false,
            cellKind: 'DIMENSION',
            shortExplanation: `Estrato populacional/analítico: ${grp.stratum}.`,
            reportKey: stratumReportKey,
          },
        };

        for (const v of varCols) {
          const matchedList = grp.cellsByVar.get(v.id) ?? [];
          const blk = grp.blockedByVar.get(v.id);
          if (matchedList.length > 1) {
            // Multiple divergent cells for the same (territory, period, stratum, variable_id): EXPOSE CONFLICT (EX04)!
            hasCollisionConflict = true;
            const conflictKey = `CONFLICT::${mId}::${rk}::${v.id}`;
            const summaryValues = matchedList
              .map((c) => `${formatNumber(c.value, c.unit)} (${c.cell_id}, ${c.data_nature})`)
              .join(' vs ');
            const conflictReason = `Conflito de colisão de chave em (${grp.territoryLabel}, ${grp.period}, ${grp.stratum}): ${matchedList.length} registros divergentes encontrados [${summaryValues}]. Nenhuma sobrescrita silenciosa foi realizada.`;
            const conflictRep: CellAnalysisReportRecord = {
              reportKey: conflictKey,
              taskId: task.taskId,
              targetKind: 'DATA_CELL',
              identification: {
                matrixId: mId,
                matrixName: matrixHumanName,
                fieldId: v.id,
                fieldLabel: `${v.label} (Conflito de Chave)`,
                rowKey: rk,
                colKey: v.id,
                territoryId: grp.territoryId,
                territoryName: grp.territoryLabel,
                period: grp.period,
                grain: 'COLISAO_DETECTADA',
                stratum: grp.stratum,
                version: 1,
              },
              valueAndSemantics: {
                rawValue: null,
                formattedValue: `Conflito (${matchedList.length} valores divergentes)`,
                unit: v.unit,
                scale: 'conflito',
                polarity: 0,
                domain: 'CONFLITANTE',
                observationMask: 0,
                valueDefinedMask: 0,
                admissibilityMask: 0,
                semanticInterpretation: conflictReason,
              },
              originAndProvenance: {
                dataNature: deriveEffectiveDataNature(matchedList, task.dataNature),
                originLabel: getOriginDisplayLabel(deriveEffectiveDataNature(matchedList, task.dataNature)),
                epistemicState: 'CONFLITANTE',
                operationalStatus: 'FAIL',
                satyaOperationalStatus: 'PROCESSAMENTO_INCOMPLETO',
                provenance24: matchedList[0]!.provenance,
                datasetId: null,
                sourceId: null,
                accessId: null,
                sourceUrl: null,
                sha256: null,
                retrievedAt: task.createdAt,
                scopeReceiptSha256: null,
                lineageIds: matchedList.flatMap((c) => c.lineage_ids),
              },
              formulaAndCalculation: {
                operationId: null,
                operationLabel: 'Detecção de colisão / divergência no mesmo grão',
                methodId: 'GRAIN_COLLISION_GUARD',
                symbolicFormula: 'Conflito ⇔ |{v(c) : chave(c) = k}| > 1',
                plainLanguageExplanation: conflictReason,
                inputs: matchedList.map((c, idx) => ({
                  symbol: `c_${idx + 1}`,
                  label: `${c.variable_name} (${c.cell_id})`,
                  value: c.value,
                  unit: c.unit,
                  sourceRef: c.scopeBinding?.sourceRef ?? c.cell_id,
                })),
                stepByStepSubstitution: summaryValues,
                resultFormatted: 'CONFLITANTE (bloqueado sem sobrescrita)',
              },
              metamatrixAndCrossings: {
                matrixPositionInK: `Matriz ${mId}`,
                relatedContracts: [],
                compatR: null,
                joinCardinality: 'N:1 (colisão)',
                hyperedges: partHyperedgesHelper(mId),
              },
              qualityAndBlocks: {
                missingnessClass: 'CONFLITO_CHAVE',
                missingOrBlockReason: conflictReason,
                qualityGatesPassed: [],
                blockers: [conflictReason],
                recommendedAction: 'Desambiguar por entidade, unidade ou versão oficial antes de agregar.',
                recommendedDatasetIds: [],
              },
              revocationAndDependencies: {
                nodeId: matchedList[0]!.cell_id,
                revoked: matchedList.some((c) => Boolean(c.revoked)),
                revocationReason: null,
                upstreamNodeIds: matchedList.map((c) => c.cell_id),
                downstreamNodeIds: [],
                exportBlocked: Boolean(task.revocationState?.exportBlocked),
              },
              governanceAndDisclaimers: {
                releaseGlobal: false,
                humanReviewRequired: true,
                allowedUses: ['Auditoria de divergência entre registros'],
                prohibitedUses: ['Escolha arbitrária de um dos valores conflitantes'],
                susDisclaimer: MANDATORY_SUS_DISCLAIMER,
              },
            };
            conflictRep.explanation = buildExplanationContentForReport(conflictRep, {
              shortAnswer: `Conflito: ${matchedList.length} valores divergentes para '${v.label}' (${summaryValues}).`,
            });
            cellReportsByKey[conflictKey] = conflictRep;

            cells[v.id] = {
              cellKey: conflictKey,
              rowKey: rk,
              colKey: v.id,
              value: null,
              formattedValue: `Conflito (${matchedList.length} registros)`,
              unit: v.unit,
              dataNature: deriveEffectiveDataNature(matchedList, task.dataNature),
              epistemicState: 'CONFLITANTE',
              operationalStatus: 'FAIL',
              revoked: matchedList.some((c) => Boolean(c.revoked)),
              missingOrBlockReason: conflictReason,
              cellKind: 'CONFLICT',
              shortExplanation: `Conflito entre ${matchedList.length} registros: ${summaryValues}.`,
              reportKey: conflictKey,
            };
          } else if (matchedList.length === 1) {
            const matCell = matchedList[0]!;
            const ck = classifyDataCellKind(matCell);
            cells[v.id] = {
              cellKey: matCell.cell_id,
              rowKey: rk,
              colKey: v.id,
              value: matCell.value,
              formattedValue:
                ck === 'ZERO_MEASURED'
                  ? `0 ${matCell.unit}`.trim()
                  : formatNumber(matCell.value, matCell.unit),
              unit: matCell.unit,
              dataNature: matCell.data_nature,
              epistemicState: matCell.epistemic_state,
              operationalStatus: matCell.operational_status,
              revoked: Boolean(matCell.revoked),
              missingOrBlockReason: matCell.revocation_reason ?? matCell.missing_reason ?? null,
              cellKind: ck,
              shortExplanation: shortExplanationForDataCell(matCell),
              reportKey: `CELL::${matCell.cell_id}`,
            };
          } else if (blk) {
            cells[v.id] = {
              cellKey: `GAP::${blk.spec_key}`,
              rowKey: rk,
              colKey: v.id,
              value: null,
              formattedValue: 'Sem dado disponível',
              unit: v.unit,
              dataNature: 'NONE' as DataNature,
              epistemicState: 'INSUFICIENTE',
              operationalStatus: 'INSUFFICIENT',
              revoked: false,
              missingOrBlockReason: blk.reason,
              cellKind: 'GAP',
              acquisitionOutcome: blk.acquisition_outcome,
              shortExplanation: `${formatAcquisitionOutcomePtBr(blk.acquisition_outcome)}: ${blk.reason}`,
              reportKey: `SPEC::${blk.spec_key}`,
            };
          } else {
            const emptyReason = `Indicador '${v.label}' não foi materializado para ${grp.territoryLabel} (${grp.period}, estrato ${grp.stratum}).`;
            const emptyRk = registerEmptySliceReport({
              matrixId: mId,
              matrixName: matrixHumanName,
              rowKey: rk,
              varId: v.id,
              varLabel: v.label,
              unit: v.unit,
              territory: grp.territoryLabel,
              period: grp.period,
              stratum: grp.stratum,
              reason: emptyReason,
            });
            cells[v.id] = {
              cellKey: `${rk}::${v.id}::EMPTY`,
              rowKey: rk,
              colKey: v.id,
              value: null,
              formattedValue: 'Sem dado disponível',
              unit: v.unit,
              dataNature: 'NONE' as DataNature,
              epistemicState: 'INSUFICIENTE',
              operationalStatus: 'INSUFFICIENT',
              revoked: false,
              missingOrBlockReason: emptyReason,
              cellKind: 'EMPTY',
              shortExplanation: 'Não preenchido neste recorte.',
              reportKey: emptyRk,
            };
          }
        }

        return {
          rowKey: rk,
          rowLabel: `${grp.territoryLabel} (${grp.period} · ${grp.stratum})`,
          cells,
        };
      });

      function partHyperedgesHelper(matrixId: MatrixId): HyperedgeId[] {
        return HYPEREDGES_H.filter((h) => h.matrices.includes(matrixId)).map((h) => h.id as HyperedgeId);
      }

      // Totals / Summary row via contract-driven executeElementaryOperation (EX09: never sum stocks across periods; effective dataNature & coverage!)
      const totals: Record<string, MatrixViewCell> = {};
      for (const v of varCols) {
        const varCells = matCells.filter((c) => c.variable_id === v.id);
        const varBlocked = matBlockedEntries.filter((e) => e.variable_id === v.id);
        const distinctVarPeriods = new Set(varCells.map((c) => c.scopeBinding?.period ?? c.period));
        const isStock = isStockMetricCell(mId, v.id, v.label, v.unit);
        const tpl = MATRIX_REQUIRED_VARIABLES.find(
          (t) => t.matrix_id === mId && t.variable_id === v.id,
        );
        const isExtensiveFlow =
          !isStock &&
          (tpl?.variable_kind === 'DISCRETE_COUNT' ||
            tpl?.variable_kind === 'SIGNED_MONETARY_BALANCE' ||
            tpl?.variable_kind === 'CONTINUOUS_POSITIVE' ||
            /^(R\$|atendimentos|internações|consultas|procedimentos|exames)$/i.test(v.unit.trim()));

        const opToRun: ElementaryOperationId =
          isExtensiveFlow && varCells.length > 1 ? 'SUM_ADDITIVE' : 'MEAN';
        const opRes = executeElementaryOperation({
          operation: {
            id: opToRun,
            label:
              ELEMENTARY_OPERATIONS_CATALOG.find((o) => o.id === opToRun)?.label ?? opToRun,
            formulaExpression:
              ELEMENTARY_OPERATIONS_CATALOG.find((o) => o.id === opToRun)?.formulaExpression ?? opToRun,
            inputFieldIds: [],
            groupByFieldIds: [],
            variableKind: tpl?.variable_kind ?? (isStock ? 'STOCK_FLOW_QUEUE' : undefined),
            expectedUniverseCount: varCells.length + varBlocked.length,
          },
          cells: varCells,
        });
        const projReportKey = `PROJ::${mId}::${opToRun}::${v.id}`;
        const effNature =
          opRes.dataNature === 'NONE'
            ? deriveEffectiveDataNature(varCells, task.dataNature)
            : (opRes.dataNature as DataNature);
        const distinctSources = Array.from(
          new Set(
            opRes.inputCellsUsed
              .map((c) => c.scopeBinding?.sourceRef ?? accessById.get(c.lineage_ids[0] ?? '')?.sourceId ?? null)
              .filter((s): s is string => Boolean(s)),
          ),
        );
        const singleSource = distinctSources.length === 1 ? distinctSources[0]! : null;
        const distinctReceipts = Array.from(
          new Set(opRes.inputCellsUsed.map((c) => c.scopeBinding?.receiptRef).filter((r): r is string => Boolean(r))),
        );

        totals[v.id] = {
          cellKey: projReportKey,
          rowKey: 'TOTAL_SUMMARY',
          colKey: v.id,
          value: opRes.value,
          formattedValue:
            opRes.value !== null
              ? `${opToRun === 'SUM_ADDITIVE' ? 'Σ=' : 'μ='}${opRes.formattedValue}`
              : `Bloqueado (${opRes.blockReason ? 'restrição de domínio' : 'sem agregado'})`,
          unit: opRes.unit,
          dataNature: effNature,
          epistemicState: opRes.epistemicState,
          operationalStatus: opRes.status,
          revoked: varCells.some((c) => Boolean(c.revoked)),
          missingOrBlockReason: opRes.blockReason,
          cellKind: opRes.admissible ? 'AGGREGATE' : 'GAP',
          shortExplanation: opRes.admissible
            ? `${opToRun === 'SUM_ADDITIVE' ? 'Soma' : 'Média'} sobre ${opRes.coverageText}.`
            : opRes.blockReason ?? 'Agregação bloqueada.',
          reportKey: projReportKey,
        };

        const opDesc = ELEMENTARY_OPERATIONS_CATALOG.find((o) => o.id === opToRun);
        const stockNote =
          isStock && distinctVarPeriods.size > 1
            ? 'Nota conceitual: trata-se de variável de estoque; a soma temporal é bloqueada para evitar dupla contagem entre competências.'
            : '';
        const projRecord: CellAnalysisReportRecord = {
          reportKey: projReportKey,
          taskId: task.taskId,
          targetKind: 'PROJECTION_CELL',
          identification: {
            matrixId: mId,
            matrixName: matrixHumanName,
            fieldId: v.id,
            fieldLabel: `${v.label} — ${opDesc?.label ?? opToRun}`,
            rowKey: 'TOTAL_SUMMARY',
            colKey: v.id,
            territoryId: distinctTerritories.join(', ') || task.territory,
            territoryName: task.territory,
            period: distinctPeriods.join(', ') || task.period,
            grain: 'PROJECTION_SUMMARY',
            stratum: 'GERAL',
            version: 1,
          },
          valueAndSemantics: {
            rawValue: opRes.value,
            formattedValue: opRes.formattedValue,
            unit: opRes.unit,
            scale: 'agregada',
            polarity: 0,
            domain: 'R',
            observationMask: opRes.inputCellsUsed.some((c) => c.data_nature === 'REAL' && c.observation_mask === 1) ? 1 : 0,
            valueDefinedMask: opRes.value !== null ? 1 : 0,
            admissibilityMask: opRes.status === 'PASS' ? 1 : 0,
            semanticInterpretation: `${opDesc?.label ?? opToRun} sobre '${v.label}' (${matrixHumanName}): ${opRes.admissible ? opRes.formattedValue : opRes.blockReason ?? 'bloqueado'}. Cobertura: ${opRes.coverageText}.${stockNote ? ` ${stockNote}` : ''}`,
          },
          originAndProvenance: {
            dataNature: effNature,
            originLabel: getOriginDisplayLabel(effNature),
            epistemicState: opRes.epistemicState,
            operationalStatus: opRes.status,
            satyaOperationalStatus: task.satyaOperationalStatus,
            provenance24: {
              ...task.provenance,
              origin: effNature,
              originLabel: getOriginDisplayLabel(effNature),
              generationOrImputationMethod: `${opDesc?.label ?? opToRun} determinística (${opRes.coverageText})`,
            },
            datasetId: singleSource ?? (distinctSources.length > 1 ? `Múltiplas fontes (${distinctSources.length})` : null),
            sourceId: singleSource ?? 'ELEMENTARY_OPERATION_ENGINE',
            accessId: null,
            sourceUrl: null,
            sha256: null,
            retrievedAt: task.createdAt,
            scopeReceiptSha256: distinctReceipts.length === 1 ? distinctReceipts[0]! : null,
            lineageIds: opRes.inputCellsUsed.map((c) => c.cell_id),
          },
          formulaAndCalculation: {
            operationId: opToRun,
            operationLabel: opDesc?.label ?? opToRun,
            methodId: opToRun,
            symbolicFormula: opRes.symbolicFormula,
            plainLanguageExplanation:
              opDesc?.description ??
              'Operação analítica elementar executada com verificação estrita de homogeneidade de unidade e domínio.',
            inputs: opRes.inputs,
            stepByStepSubstitution: opRes.stepByStepSubstitution,
            resultFormatted: opRes.formattedValue,
          },
          metamatrixAndCrossings: {
            matrixPositionInK: `Projeção interna sobre ${mId}`,
            relatedContracts: [`K_DIAG_${mId.slice(2)}_${mId.slice(2)}`],
            compatR: task.directedRelations?.find((r) => r.from === mId && r.to === mId)?.compatR ?? null,
            joinCardinality: '1:1',
            hyperedges: partHyperedgesHelper(mId),
          },
          qualityAndBlocks: {
            missingnessClass: opRes.value === null ? 'OPERACAO_BLOQUEADA' : 'COMPLETO',
            missingOrBlockReason: opRes.blockReason,
            qualityGatesPassed: opRes.status === 'PASS' ? ['UNIT_HOMOGENEITY', 'DOMAIN_DEFINED', 'STRICT_MASKS'] : [],
            blockers: opRes.blockReason ? [opRes.blockReason] : [],
            recommendedAction: buildCauseOrientedRecommendedAction(opRes.blockReason),
            recommendedDatasetIds: [],
          },
          revocationAndDependencies: {
            nodeId: `MAT-${task.taskId}-${mId}`,
            revoked: varCells.some((c) => Boolean(c.revoked)),
            revocationReason: varCells.find((c) => c.revoked)?.revocation_reason ?? null,
            upstreamNodeIds: varCells.map((c) => c.cell_id),
            downstreamNodeIds: [`SYN-${task.taskId}`, `RPT-${task.taskId}`],
            exportBlocked: Boolean(task.revocationState?.exportBlocked),
          },
          governanceAndDisclaimers: {
            releaseGlobal: false,
            humanReviewRequired: true,
            allowedUses: task.provenance.allowedUses,
            prohibitedUses: task.provenance.prohibitedUses,
            susDisclaimer: MANDATORY_SUS_DISCLAIMER,
          },
        };
        projRecord.explanation = buildExplanationContentForReport(projRecord, {
          targetType: 'AGGREGATE',
          coverageText: opRes.coverageText,
          stepByStepLines: opRes.stepByStep,
          limitations: opRes.limitations.length > 0 ? opRes.limitations : undefined,
        });
        cellReportsByKey[projReportKey] = projRecord;
      }

      const canonicalStatus: OperationalStatus =
        matCells.some((c) => c.revoked) || hasCollisionConflict
          ? 'FAIL'
          : matCells.length > 0
            ? 'PASS'
            : 'INSUFFICIENT';

      pushViewWithExplanation({
        viewId: `${task.taskId}::VIEW::${mId}::CANONICAL`,
        matrixId: mId,
        matrixName: matrixHumanName,
        viewKind: matCells.length === 0 ? 'BLOCKED_OR_EMPTY' : 'CANONICAL_CONTRACT',
        title: `${mId} — ${matrixHumanName}`,
        subtitle: `Grão contratual: [${contract.rowGrainKeys.join(', ')}] · ${matCells.length} célula(s) materializada(s), ${matBlockedEntries.length} lacuna(s) preservada(s)`,
        rowGrainKeys: contract.rowGrainKeys,
        columns,
        rows,
        totals: Object.keys(totals).length > 0 ? totals : undefined,
        status: canonicalStatus,
        emptyOrBlockReason:
          matCells.length === 0
            ? matBlockedEntries.map((e) => e.reason).join(' | ') ||
              `Nenhuma célula materializada para ${matrixHumanName} neste recorte.`
            : hasCollisionConflict
              ? 'Colisão de valores divergentes detectada na mesma chave lógica; resolva antes de consolidar.'
              : null,
        provenanceSummary: {
          realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
          syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
          blockedCount: matBlockedEntries.length,
        },
      });

      // PROJECTION_1D view: 1D summary projection by indicator (dedicated reportKeys — EX05)
      if (matCells.length > 0 && varCols.length > 0) {
        const proj1DCols: MatrixViewSpec['columns'] = [
          { key: 'variable', label: 'Indicador', role: 'DIMENSION' },
          { key: 'aggregate', label: 'Síntese Elementar Homogênea', role: 'MEASURE' },
        ];
        const proj1DRows: MatrixViewSpec['rows'] = varCols.map((v) => {
          const totCell = totals[v.id];
          const dimKey = registerDimensionReport({
            matrixId: mId,
            matrixName: matrixHumanName,
            rowKey: `PROJ1D::${v.id}`,
            colKey: 'variable',
            colLabel: 'Indicador',
            dimValue: v.label,
            territoryName: task.territory,
            period: task.period,
            stratum: 'GERAL',
          });
          const emptyAggKey = registerEmptySliceReport({
            matrixId: mId,
            matrixName: matrixHumanName,
            rowKey: `PROJ1D::${v.id}`,
            varId: v.id,
            varLabel: v.label,
            unit: v.unit,
            territory: task.territory,
            period: task.period,
            stratum: 'GERAL',
            reason: `Sem agregado calculável para '${v.label}' neste recorte.`,
          });
          return {
            rowKey: v.id,
            rowLabel: `${v.label}${v.unit ? ` (${v.unit})` : ''}`,
            cells: {
              variable: {
                cellKey: `${mId}::PROJ1D::${v.id}::LABEL`,
                rowKey: v.id,
                colKey: 'variable',
                value: v.label,
                formattedValue: `${v.label}${v.unit ? ` (${v.unit})` : ''}`,
                unit: v.unit,
                dataNature: task.dataNature,
                epistemicState: 'OBSERVADO',
                operationalStatus: 'PASS',
                revoked: false,
                cellKind: 'DIMENSION',
                shortExplanation: `Indicador resumido nesta projeção: ${v.label}.`,
                reportKey: dimKey,
              },
              aggregate: totCell ?? {
                cellKey: `${mId}::PROJ1D::${v.id}::EMPTY`,
                rowKey: v.id,
                colKey: 'aggregate',
                value: null,
                formattedValue: 'Sem agregado',
                unit: v.unit,
                dataNature: 'NONE' as DataNature,
                epistemicState: 'INSUFICIENTE',
                operationalStatus: 'INSUFFICIENT',
                revoked: false,
                cellKind: 'EMPTY',
                shortExplanation: 'Sem dados suficientes para agregar este indicador.',
                reportKey: emptyAggKey,
              },
            },
          };
        });
        const anyProj1DPass = proj1DRows.some((r) => r.cells.aggregate?.operationalStatus === 'PASS');
        pushViewWithExplanation({
          viewId: `${task.taskId}::VIEW::${mId}::PROJ1D`,
          matrixId: mId,
          matrixName: matrixHumanName,
          viewKind: 'PROJECTION_1D',
          title: `${mId} — Projeção 1D por Indicador`,
          subtitle: `Agregação elementar estritamente homogênea por unidade canônica`,
          rowGrainKeys: ['variable_id'],
          columns: proj1DCols,
          rows: proj1DRows,
          status: canonicalStatus === 'FAIL' ? 'FAIL' : anyProj1DPass ? 'PASS' : 'INSUFFICIENT',
          emptyOrBlockReason: anyProj1DPass ? null : 'Nenhuma agregação elementar pôde ser concluída neste recorte.',
          provenanceSummary: {
            realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
            syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
            blockedCount: matBlockedEntries.length,
          },
        });
      }

      // PROJECTION_2D views: per-indicator 2D cross-tabulation (Territory × Period) disambiguating strata (EX11)
      const matPeriods = Array.from(new Set(matCells.map((c) => c.scopeBinding?.period ?? c.period))).sort();
      const matTerritories = Array.from(
        new Set(matCells.map((c) => c.scopeBinding?.territoryId ?? c.territory)),
      );
      if (matCells.length > 0 && varCols.length > 0 && (matPeriods.length >= 2 || matTerritories.length >= 2)) {
        for (const [vIdx, targetVar] of varCols.entries()) {
          const varAllCells = matCells.filter((c) => c.variable_id === targetVar.id);
          const distinctStrata = Array.from(new Set(varAllCells.map((c) => c.stratum || 'GERAL')));
          const selectedStratum = distinctStrata[0] ?? 'GERAL';
          const disambiguationNote =
            distinctStrata.length > 1
              ? `Existem ${distinctStrata.length} estratos disponíveis (${distinctStrata.join(', ')}); grade 2D fixada explicitamente no estrato '${selectedStratum}' para evitar mistura de recortes.`
              : null;

          const proj2DCols: MatrixViewSpec['columns'] = [
            { key: 'territory', label: 'Território', role: 'DIMENSION' },
            ...matPeriods.map((p) => ({
              key: p,
              label: `${targetVar.label} (${p})`,
              unit: targetVar.unit,
              role: 'MEASURE' as const,
            })),
          ];
          const proj2DRows: MatrixViewSpec['rows'] = matTerritories.map((tId) => {
            const tCells = varAllCells.filter(
              (c) =>
                (c.scopeBinding?.territoryId ?? c.territory) === tId &&
                (c.stratum || 'GERAL') === selectedStratum,
            );
            const tName = tCells[0]?.territory ?? tId;
            const rowKey = `${tId}::${selectedStratum}`;
            const terrDimKey = registerDimensionReport({
              matrixId: mId,
              matrixName: matrixHumanName,
              rowKey: `PROJ2D::${targetVar.id}::${rowKey}`,
              colKey: 'territory',
              colLabel: 'Território',
              dimValue: tName,
              territoryName: tName,
              period: matPeriods.join(', '),
              stratum: selectedStratum,
            });
            const rowCells: Record<string, MatrixViewCell> = {
              territory: {
                cellKey: `${mId}::PROJ2D::${targetVar.id}::${tId}::LABEL`,
                rowKey,
                colKey: 'territory',
                value: tName,
                formattedValue: tName,
                unit: '',
                dataNature: task.dataNature,
                epistemicState: 'OBSERVADO',
                operationalStatus: 'PASS',
                revoked: false,
                cellKind: 'DIMENSION',
                shortExplanation: `Território da linha: ${tName} (estrato ${selectedStratum}).`,
                reportKey: terrDimKey,
              },
            };
            for (const p of matPeriods) {
              const pMatches = tCells.filter((cell) => (cell.scopeBinding?.period ?? cell.period) === p);
              if (pMatches.length === 1) {
                const c = pMatches[0]!;
                const ck = classifyDataCellKind(c);
                rowCells[p] = {
                  cellKey: c.cell_id,
                  rowKey,
                  colKey: p,
                  value: c.value,
                  formattedValue: ck === 'ZERO_MEASURED' ? `0 ${c.unit}`.trim() : formatNumber(c.value, c.unit),
                  unit: c.unit,
                  dataNature: c.data_nature,
                  epistemicState: c.epistemic_state,
                  operationalStatus: c.operational_status,
                  revoked: Boolean(c.revoked),
                  cellKind: ck,
                  shortExplanation: shortExplanationForDataCell(c),
                  reportKey: `CELL::${c.cell_id}`,
                };
              } else {
                const reason =
                  pMatches.length > 1
                    ? `Múltiplos registros divergentes para (${tName}, ${p}, ${selectedStratum}) neste indicador.`
                    : `Sem registro materializado para ${targetVar.label} em ${tName} (${p}, estrato ${selectedStratum}).`;
                const empKey = registerEmptySliceReport({
                  matrixId: mId,
                  matrixName: matrixHumanName,
                  rowKey: `PROJ2D::${targetVar.id}::${rowKey}`,
                  varId: p,
                  varLabel: `${targetVar.label} (${p})`,
                  unit: targetVar.unit,
                  territory: tName,
                  period: p,
                  stratum: selectedStratum,
                  reason,
                });
                rowCells[p] = {
                  cellKey: `${mId}::PROJ2D::${targetVar.id}::${tId}::${p}::EMPTY`,
                  rowKey,
                  colKey: p,
                  value: null,
                  formattedValue: pMatches.length > 1 ? `Conflito (${pMatches.length})` : 'Sem dado disponível',
                  unit: targetVar.unit,
                  dataNature: 'NONE' as DataNature,
                  epistemicState: pMatches.length > 1 ? 'CONFLITANTE' : 'INSUFICIENTE',
                  operationalStatus: pMatches.length > 1 ? 'FAIL' : 'INSUFFICIENT',
                  revoked: false,
                  missingOrBlockReason: reason,
                  cellKind: pMatches.length > 1 ? 'CONFLICT' : 'EMPTY',
                  shortExplanation: reason,
                  reportKey: empKey,
                };
              }
            }
            return {
              rowKey,
              rowLabel: `${tName} (${selectedStratum})`,
              cells: rowCells,
            };
          });
          pushViewWithExplanation({
            viewId:
              vIdx === 0
                ? `${task.taskId}::VIEW::${mId}::PROJ2D`
                : `${task.taskId}::VIEW::${mId}::PROJ2D::${targetVar.id}`,
            matrixId: mId,
            matrixName: matrixHumanName,
            viewKind: 'PROJECTION_2D',
            title: `${mId} — Projeção 2D (Território × Competência · ${targetVar.label})`,
            subtitle: `Cruzamento bidimensional em unidade homogênea (${targetVar.unit || 'adimensional'}) · estrato ${selectedStratum}`,
            rowGrainKeys: ['territory_id', 'period', 'stratum'],
            columns: proj2DCols,
            rows: proj2DRows,
            selectedIndicatorId: targetVar.id,
            disambiguationNote,
            status: canonicalStatus,
            emptyOrBlockReason: null,
            provenanceSummary: {
              realCount: varAllCells.filter((c) => c.data_nature === 'REAL').length,
              syntheticCount: varAllCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
              blockedCount: matBlockedEntries.filter((e) => e.variable_id === targetVar.id).length,
            },
          });
        }
      }

      // Temporal comparison view when >= 2 periods exist for this matrix: group STRICTLY by (variable_id, territoryId, stratum, unit, defVer) (EX12!)
      if (matPeriods.length >= 2) {
        const tempCols: MatrixViewSpec['columns'] = [
          { key: 'variable', label: 'Indicador (Recorte Fixo)', role: 'DIMENSION' },
          ...matPeriods.map((p) => ({ key: p, label: `Período ${p}`, role: 'MEASURE' as const })),
          { key: 'ABS_DIFF', label: `Δ (${matPeriods[matPeriods.length - 1]} − ${matPeriods[0]})`, role: 'DIFF' },
          { key: 'REL_DIFF', label: `Δ% (${matPeriods[matPeriods.length - 1]} vs ${matPeriods[0]})`, role: 'DIFF' },
        ];

        // Build explicit fixed slices (variable, territory, stratum, unit, version)
        const sliceMap = new Map<
          string,
          {
            variableId: string;
            variableLabel: string;
            unit: string;
            territoryId: string;
            territoryLabel: string;
            stratum: string;
            defVersion: string;
            cellsByPeriod: Map<string, MISUSDataCell>;
          }
        >();

        for (const c of matCells) {
          const tId = c.scopeBinding?.territoryId ?? c.syntheticSpecMeta?.territory_id ?? c.territory;
          const pKey = c.scopeBinding?.period ?? c.syntheticSpecMeta?.reference_period ?? c.period;
          const sKey = c.scopeBinding?.stratum ?? c.syntheticSpecMeta?.stratum_id ?? c.stratum ?? 'GERAL';
          const defVer = c.scopeBinding?.definitionVersion ?? c.syntheticSpecMeta?.measure_definition_version ?? `v${c.version ?? 1}`;
          const sliceKey = `${c.variable_id}::${tId}::${sKey}::${c.unit.trim()}::${defVer}`;
          const slice = sliceMap.get(sliceKey) ?? {
            variableId: c.variable_id,
            variableLabel: c.variable_name,
            unit: c.unit,
            territoryId: tId,
            territoryLabel: c.territory,
            stratum: sKey,
            defVersion: defVer,
            cellsByPeriod: new Map(),
          };
          if (!slice.cellsByPeriod.has(pKey)) {
            slice.cellsByPeriod.set(pKey, c);
          }
          sliceMap.set(sliceKey, slice);
        }

        const multipleTerritoriesOrStrata =
          matTerritories.length > 1 ||
          new Set(Array.from(sliceMap.values()).map((s) => s.stratum)).size > 1;

        const tempRows: MatrixViewSpec['rows'] = Array.from(sliceMap.entries()).map(([sliceKey, slice]) => {
          const rowLabel = multipleTerritoriesOrStrata
            ? `${slice.variableLabel} — ${slice.territoryLabel} (${slice.stratum})`
            : slice.variableLabel;
          const dimKey = registerDimensionReport({
            matrixId: mId,
            matrixName: matrixHumanName,
            rowKey: `TEMP::${sliceKey}`,
            colKey: 'variable',
            colLabel: 'Indicador (Recorte Fixo)',
            dimValue: rowLabel,
            territoryName: slice.territoryLabel,
            period: matPeriods.join(' ↔ '),
            stratum: slice.stratum,
          });
          const rowCells: Record<string, MatrixViewCell> = {
            variable: {
              cellKey: `${mId}::TEMP::${sliceKey}::LABEL`,
              rowKey: sliceKey,
              colKey: 'variable',
              value: rowLabel,
              formattedValue: `${rowLabel}${slice.unit ? ` (${slice.unit})` : ''}`,
              unit: slice.unit,
              dataNature: task.dataNature,
              epistemicState: 'OBSERVADO',
              operationalStatus: 'PASS',
              revoked: false,
              cellKind: 'DIMENSION',
              shortExplanation: `Série temporal fixa em ${slice.territoryLabel}, estrato ${slice.stratum}, definição ${slice.defVersion}.`,
              reportKey: dimKey,
            },
          };

          for (const p of matPeriods) {
            const pCell = slice.cellsByPeriod.get(p);
            if (pCell) {
              const ck = classifyDataCellKind(pCell);
              rowCells[p] = {
                cellKey: pCell.cell_id,
                rowKey: sliceKey,
                colKey: p,
                value: pCell.value,
                formattedValue: ck === 'ZERO_MEASURED' ? `0 ${pCell.unit}`.trim() : formatNumber(pCell.value, pCell.unit),
                unit: pCell.unit,
                dataNature: pCell.data_nature,
                epistemicState: pCell.epistemic_state,
                operationalStatus: pCell.operational_status,
                revoked: Boolean(pCell.revoked),
                missingOrBlockReason: pCell.revocation_reason ?? pCell.missing_reason ?? null,
                cellKind: ck,
                shortExplanation: shortExplanationForDataCell(pCell),
                reportKey: `CELL::${pCell.cell_id}`,
              };
            } else {
              const empReason = `Sem dado para '${slice.variableLabel}' em ${slice.territoryLabel} (${p}, estrato ${slice.stratum}).`;
              const empKey = registerEmptySliceReport({
                matrixId: mId,
                matrixName: matrixHumanName,
                rowKey: `TEMP::${sliceKey}`,
                varId: p,
                varLabel: `${slice.variableLabel} (${p})`,
                unit: slice.unit,
                territory: slice.territoryLabel,
                period: p,
                stratum: slice.stratum,
                reason: empReason,
              });
              rowCells[p] = {
                cellKey: `${mId}::TEMP::${sliceKey}::${p}::EMPTY`,
                rowKey: sliceKey,
                colKey: p,
                value: null,
                formattedValue: 'Sem dado disponível',
                unit: slice.unit,
                dataNature: 'NONE' as DataNature,
                epistemicState: 'INSUFICIENTE',
                operationalStatus: 'INSUFFICIENT',
                revoked: false,
                missingOrBlockReason: empReason,
                cellKind: 'EMPTY',
                shortExplanation: empReason,
                reportKey: empKey,
              };
            }
          }

          const firstCell = slice.cellsByPeriod.get(matPeriods[0]!);
          const lastCell = slice.cellsByPeriod.get(matPeriods[matPeriods.length - 1]!);
          const pairCells = [firstCell, lastCell].filter((c): c is MISUSDataCell => Boolean(c));

          // IMPORTANT (EX12 & EX15): Pass pairCells WITHOUT numeratorValue/denominatorValue bypass!
          const absDiffRes = executeElementaryOperation({
            operation: 'ABS_DIFF',
            cells: pairCells,
            unit: slice.unit,
          });
          const relDiffRes = executeElementaryOperation({
            operation: 'REL_DIFF',
            cells: pairCells,
            unit: slice.unit,
          });

          const sliceNature =
            pairCells.length > 0 ? deriveEffectiveDataNature(pairCells, 'NONE' as DataNature) : ('NONE' as DataNature);
          const sliceRevoked = pairCells.some((c) => Boolean(c.revoked));
          const absKey = `PROJ::${mId}::ABS_DIFF::${sliceKey}`;
          const relKey = `PROJ::${mId}::REL_DIFF::${sliceKey}`;

          rowCells.ABS_DIFF = {
            cellKey: absKey,
            rowKey: sliceKey,
            colKey: 'ABS_DIFF',
            value: absDiffRes.value,
            formattedValue: absDiffRes.formattedValue,
            unit: absDiffRes.unit,
            dataNature: absDiffRes.dataNature === 'NONE' ? sliceNature : (absDiffRes.dataNature as DataNature),
            epistemicState: absDiffRes.epistemicState,
            operationalStatus: absDiffRes.status,
            revoked: sliceRevoked,
            missingOrBlockReason: absDiffRes.blockReason,
            cellKind: absDiffRes.admissible ? 'DIFF' : sliceRevoked ? 'REVOKED' : 'GAP',
            shortExplanation: absDiffRes.admissible
              ? `Variação absoluta entre ${matPeriods[0]} e ${matPeriods[matPeriods.length - 1]}: ${absDiffRes.formattedValue}.`
              : absDiffRes.blockReason ?? 'Diferença absoluta não calculável.',
            reportKey: absKey,
          };

          rowCells.REL_DIFF = {
            cellKey: relKey,
            rowKey: sliceKey,
            colKey: 'REL_DIFF',
            value: relDiffRes.value,
            formattedValue: relDiffRes.formattedValue,
            unit: '%',
            dataNature: relDiffRes.dataNature === 'NONE' ? sliceNature : (relDiffRes.dataNature as DataNature),
            epistemicState: relDiffRes.epistemicState,
            operationalStatus: relDiffRes.status,
            revoked: sliceRevoked,
            missingOrBlockReason: relDiffRes.blockReason,
            cellKind: relDiffRes.admissible ? 'DIFF' : sliceRevoked ? 'REVOKED' : 'GAP',
            shortExplanation: relDiffRes.admissible
              ? `Variação percentual entre ${matPeriods[0]} e ${matPeriods[matPeriods.length - 1]}: ${relDiffRes.formattedValue}.`
              : relDiffRes.blockReason ?? 'Variação relativa bloqueada.',
            reportKey: relKey,
          };

          // Build completely INDEPENDENT CellAnalysisReportRecord objects for ABS_DIFF and REL_DIFF (NEVER spread baseProj!)
          const diffEntries: Array<[string, ReturnType<typeof executeElementaryOperation>, 'ABS_DIFF' | 'REL_DIFF']> = [
            [absKey, absDiffRes, 'ABS_DIFF'],
            [relKey, relDiffRes, 'REL_DIFF'],
          ];
          for (const [k, res, opId] of diffEntries) {
            const diffNature = res.dataNature === 'NONE' ? sliceNature : (res.dataNature as DataNature);
            const diffRep: CellAnalysisReportRecord = {
              reportKey: k,
              taskId: task.taskId,
              targetKind: 'PROJECTION_CELL',
              identification: {
                matrixId: mId,
                matrixName: matrixHumanName,
                fieldId: slice.variableId,
                fieldLabel: `${slice.variableLabel} — ${opId === 'ABS_DIFF' ? 'Variação Absoluta Temporal' : 'Variação Relativa Temporal (%)'}`,
                rowKey: sliceKey,
                colKey: opId,
                territoryId: slice.territoryId,
                territoryName: slice.territoryLabel,
                period: `${matPeriods[0]} → ${matPeriods[matPeriods.length - 1]}`,
                grain: 'COMPARACAO_TEMPORAL_PAREADA',
                stratum: slice.stratum,
                version: 1,
              },
              valueAndSemantics: {
                rawValue: res.value,
                formattedValue: res.formattedValue,
                unit: res.unit,
                scale: opId === 'REL_DIFF' ? 'percentual' : 'diferença absoluta',
                polarity: 0,
                domain: 'R',
                observationMask: pairCells.every((c) => c.observation_mask === 1) && pairCells.length === 2 ? 1 : 0,
                valueDefinedMask: res.value !== null ? 1 : 0,
                admissibilityMask: res.status === 'PASS' ? 1 : 0,
                semanticInterpretation: `Variação temporal (${opId}) de '${slice.variableLabel}' em ${slice.territoryLabel} (estrato ${slice.stratum}) entre ${matPeriods[0]} e ${matPeriods[matPeriods.length - 1]}: ${res.admissible ? res.formattedValue : res.blockReason ?? 'bloqueado'}.`,
              },
              originAndProvenance: {
                dataNature: diffNature,
                originLabel: getOriginDisplayLabel(diffNature),
                epistemicState: res.epistemicState,
                operationalStatus: res.status,
                satyaOperationalStatus: task.satyaOperationalStatus,
                provenance24: {
                  ...task.provenance,
                  origin: diffNature,
                  originLabel: getOriginDisplayLabel(diffNature),
                  generationOrImputationMethod: `${opId} pareada determinística sobre ${slice.territoryLabel} (${matPeriods[0]} → ${matPeriods[matPeriods.length - 1]})`,
                },
                datasetId: pairCells[0]?.scopeBinding?.sourceRef ?? null,
                sourceId: 'ELEMENTARY_OPERATION_ENGINE',
                accessId: null,
                sourceUrl: null,
                sha256: null,
                retrievedAt: task.createdAt,
                scopeReceiptSha256: null,
                lineageIds: pairCells.map((c) => c.cell_id),
              },
              formulaAndCalculation: {
                operationId: opId,
                operationLabel: opId === 'ABS_DIFF' ? 'Diferença absoluta temporal' : 'Variação relativa temporal (%)',
                methodId: opId,
                symbolicFormula: res.symbolicFormula,
                plainLanguageExplanation:
                  opId === 'ABS_DIFF'
                    ? 'Subtração direta entre o período final e o período inicial no mesmo território, estrato, unidade e versão.'
                    : 'Razão percentual da diferença absoluta sobre o valor inicial (exige denominador > 0 ou contrato explícito de base assinada).',
                inputs: res.inputs,
                stepByStepSubstitution: res.stepByStepSubstitution,
                resultFormatted: res.formattedValue,
              },
              metamatrixAndCrossings: {
                matrixPositionInK: `Comparação temporal interna em ${mId}`,
                relatedContracts: [`K_DIAG_${mId.slice(2)}_${mId.slice(2)}`],
                compatR: null,
                joinCardinality: '1:1',
                hyperedges: partHyperedgesHelper(mId),
              },
              qualityAndBlocks: {
                missingnessClass: res.value === null ? 'DIFERENCA_BLOQUEADA' : 'COMPLETO',
                missingOrBlockReason: res.blockReason,
                qualityGatesPassed: res.status === 'PASS' ? ['PAIRED_SCOPE_MATCH', 'UNIT_HOMOGENEITY'] : [],
                blockers: res.blockReason ? [res.blockReason] : [],
                recommendedAction: buildCauseOrientedRecommendedAction(res.blockReason),
                recommendedDatasetIds: [],
              },
              revocationAndDependencies: {
                nodeId: pairCells[0]?.cell_id ?? `MAT-${task.taskId}-${mId}`,
                revoked: sliceRevoked,
                revocationReason: pairCells.find((c) => c.revoked)?.revocation_reason ?? null,
                upstreamNodeIds: pairCells.map((c) => c.cell_id),
                downstreamNodeIds: [`SYN-${task.taskId}`, `RPT-${task.taskId}`],
                exportBlocked: Boolean(task.revocationState?.exportBlocked),
              },
              governanceAndDisclaimers: {
                releaseGlobal: false,
                humanReviewRequired: true,
                allowedUses: task.provenance.allowedUses,
                prohibitedUses: task.provenance.prohibitedUses,
                susDisclaimer: MANDATORY_SUS_DISCLAIMER,
              },
            };
            diffRep.explanation = buildExplanationContentForReport(diffRep, {
              targetType: 'COMPARISON',
              coverageText: res.coverageText,
              stepByStepLines: res.stepByStep,
              definitionVersion: slice.defVersion,
              limitations: res.limitations.length > 0 ? res.limitations : undefined,
            });
            cellReportsByKey[k] = diffRep;
          }

          return {
            rowKey: sliceKey,
            rowLabel,
            cells: rowCells,
          };
        });

        const tempHasRevoked = tempRows.some(
          (r) => r.cells.ABS_DIFF?.revoked || r.cells.REL_DIFF?.revoked,
        );
        const tempAnyPass = tempRows.some((r) => r.cells.ABS_DIFF?.operationalStatus === 'PASS');
        const tempStatus: OperationalStatus = tempHasRevoked
          ? 'FAIL'
          : tempAnyPass
            ? 'PASS'
            : 'INSUFFICIENT';

        pushViewWithExplanation({
          viewId: `${task.taskId}::VIEW::${mId}::TEMPORAL`,
          matrixId: mId,
          matrixName: matrixHumanName,
          viewKind: 'TEMPORAL_COMPARISON',
          title: `${mId} — Comparação Temporal (${matPeriods.join(' ↔ ')})`,
          subtitle: `Evolução pareada por território, estrato e versão com cálculo determinístico de Δ e Δ%`,
          rowGrainKeys: ['variable_id', 'territory_id', 'stratum', 'period'],
          columns: tempCols,
          rows: tempRows,
          disambiguationNote: multipleTerritoriesOrStrata
            ? 'Cada linha fixa exatamente um par (território, estrato, unidade, definição) ao longo do tempo para evitar mistura entre recortes.'
            : null,
          status: tempStatus,
          emptyOrBlockReason: tempAnyPass
            ? null
            : 'Nenhuma série possui dois períodos válidos e compatíveis para cálculo temporal.',
          provenanceSummary: {
            realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
            syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
            blockedCount: matBlockedEntries.length,
          },
        });
      }

      // Territorial comparison view when >= 2 territories exist for this matrix: fix latest period + primary stratum (EX12!)
      if (matTerritories.length >= 2) {
        const refPeriod = matPeriods[matPeriods.length - 1] ?? task.period;
        const distinctStrataTerr = Array.from(new Set(matCells.map((c) => c.stratum || 'GERAL')));
        const refStratum = distinctStrataTerr[0] ?? 'GERAL';
        const terrDisambiguationNote =
          matPeriods.length > 1 || distinctStrataTerr.length > 1
            ? `Contraste territorial fixado na competência '${refPeriod}' e estrato '${refStratum}' para evitar mistura de períodos ou estratos.`
            : null;

        const terrCols: MatrixViewSpec['columns'] = [
          { key: 'territory', label: 'Território', role: 'DIMENSION' },
          ...varCols.map((v) => ({
            key: v.id,
            label: v.label,
            unit: v.unit,
            role: 'MEASURE' as const,
          })),
        ];
        const terrRows: MatrixViewSpec['rows'] = matTerritories.map((tId) => {
          const tCells = matCells.filter(
            (c) =>
              (c.scopeBinding?.territoryId ?? c.territory) === tId &&
              (c.scopeBinding?.period ?? c.period) === refPeriod &&
              (c.stratum || 'GERAL') === refStratum,
          );
          const tName =
            tCells[0]?.territory ??
            matCells.find((c) => (c.scopeBinding?.territoryId ?? c.territory) === tId)?.territory ??
            tId;
          const rk = `${tId}::${refPeriod}::${refStratum}`;
          const terrDimKey = registerDimensionReport({
            matrixId: mId,
            matrixName: matrixHumanName,
            rowKey: `TERR::${rk}`,
            colKey: 'territory',
            colLabel: 'Território',
            dimValue: tName,
            territoryName: tName,
            period: refPeriod,
            stratum: refStratum,
          });
          const rowCells: Record<string, MatrixViewCell> = {
            territory: {
              cellKey: `${mId}::TERR::${tId}::LABEL`,
              rowKey: rk,
              colKey: 'territory',
              value: tName,
              formattedValue: tName,
              unit: '',
              dataNature: task.dataNature,
              epistemicState: 'OBSERVADO',
              operationalStatus: 'PASS',
              revoked: false,
              cellKind: 'DIMENSION',
              shortExplanation: `Território comparado em ${refPeriod} (${refStratum}): ${tName}.`,
              reportKey: terrDimKey,
            },
          };
          for (const v of varCols) {
            const vMatches = tCells.filter((cell) => cell.variable_id === v.id);
            if (vMatches.length === 1) {
              const c = vMatches[0]!;
              const ck = classifyDataCellKind(c);
              rowCells[v.id] = {
                cellKey: c.cell_id,
                rowKey: rk,
                colKey: v.id,
                value: c.value,
                formattedValue: ck === 'ZERO_MEASURED' ? `0 ${c.unit}`.trim() : formatNumber(c.value, c.unit),
                unit: c.unit,
                dataNature: c.data_nature,
                epistemicState: c.epistemic_state,
                operationalStatus: c.operational_status,
                revoked: Boolean(c.revoked),
                missingOrBlockReason: c.revocation_reason ?? c.missing_reason ?? null,
                cellKind: ck,
                shortExplanation: shortExplanationForDataCell(c),
                reportKey: `CELL::${c.cell_id}`,
              };
            } else {
              const empReason = `Sem registro em ${tName} para '${v.label}' na competência ${refPeriod} (estrato ${refStratum}).`;
              const empKey = registerEmptySliceReport({
                matrixId: mId,
                matrixName: matrixHumanName,
                rowKey: `TERR::${rk}`,
                varId: v.id,
                varLabel: v.label,
                unit: v.unit,
                territory: tName,
                period: refPeriod,
                stratum: refStratum,
                reason: empReason,
              });
              rowCells[v.id] = {
                cellKey: `${mId}::TERR::${tId}::${v.id}::EMPTY`,
                rowKey: rk,
                colKey: v.id,
                value: null,
                formattedValue: 'Sem dado disponível',
                unit: v.unit,
                dataNature: 'NONE' as DataNature,
                epistemicState: 'INSUFICIENTE',
                operationalStatus: 'INSUFFICIENT',
                revoked: false,
                missingOrBlockReason: empReason,
                cellKind: 'EMPTY',
                shortExplanation: empReason,
                reportKey: empKey,
              };
            }
          }
          return {
            rowKey: rk,
            rowLabel: `${tName} (${refPeriod} · ${refStratum})`,
            cells: rowCells,
          };
        });

        const terrHasRevoked = terrRows.some((r) => Object.values(r.cells).some((c) => c.revoked));
        const terrHasData = terrRows.some((r) =>
          varCols.some((v) => r.cells[v.id]?.value !== null && r.cells[v.id]?.value !== undefined),
        );
        const terrStatus: OperationalStatus = terrHasRevoked
          ? 'FAIL'
          : terrHasData
            ? 'PASS'
            : 'INSUFFICIENT';

        pushViewWithExplanation({
          viewId: `${task.taskId}::VIEW::${mId}::TERRITORIAL`,
          matrixId: mId,
          matrixName: matrixHumanName,
          viewKind: 'TERRITORIAL_COMPARISON',
          title: `${mId} — Comparação Multiterritorial (${matTerritories.length} territórios)`,
          subtitle: `Contraste territorial na competência ${refPeriod} · estrato ${refStratum} preservando unidades originais`,
          rowGrainKeys: ['territory_id', 'period', 'stratum', 'variable_id'],
          columns: terrCols,
          rows: terrRows,
          disambiguationNote: terrDisambiguationNote,
          status: terrStatus,
          emptyOrBlockReason: terrHasData
            ? null
            : `Sem observações disponíveis nos territórios comparados para ${refPeriod} (${refStratum}).`,
          provenanceSummary: {
            realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
            syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
            blockedCount: matBlockedEntries.length,
          },
        });
      }
    }

    return { matrixViews, cellReportsByKey };
  }

  private buildStaticKPositionReport(
    task: AnalysisTaskRecord,
    rel: DirectedRelationExecutionRecord,
    graphNodesById: Map<string, DependencyNode>,
    getUpstreamIds: (nodeId: string) => string[],
    getDownstreamIds: (nodeId: string) => string[],
  ): CellAnalysisReportRecord {
    const fromMeta = MATRICES_MI.find((m) => m.id === rel.from);
    const toMeta = MATRICES_MI.find((m) => m.id === rel.to);
    const partHyperedges = HYPEREDGES_H.filter(
      (h) => h.matrices.includes(rel.from) && h.matrices.includes(rel.to),
    ).map((h) => h.id as HyperedgeId);

    const isNotEvaluated = rel.executionStatus === 'NOT_EVALUATED';
    const isPartial = rel.executionStatus === 'PARTIALLY_EXECUTED';
    const isCompatible = rel.executionStatus === 'COMPATIBLE';
    const isNonRelationalOp =
      rel.operatorDispatched === 'SEMANTIC_DICTIONARY' ||
      rel.operatorDispatched === 'PROVENANCE_GOVERNANCE';

    const validPartitionsCount =
      rel.compatR?.partitionReconciliation?.validPartitions.length ??
      rel.compatR?.compatibleJoinPairsJr ??
      0;
    const quarantinedPartitionsCount =
      rel.compatR?.partitionReconciliation?.quarantinedPartitions.length ?? 0;

    const rawValue: number | null = isNotEvaluated
      ? null
      : rel.compatR
        ? rel.compatR.compatValue
        : null;

    let formattedValue: string;
    if (isNotEvaluated) {
      formattedValue = 'Não avaliado neste recorte';
    } else if (isCompatible) {
      formattedValue = isNonRelationalOp
        ? `Compatível (${rel.operatorDispatched === 'SEMANTIC_DICTIONARY' ? 'Dicionário semântico' : 'Governança de proveniência'})`
        : `Compat_r = 1 (${rel.compatR?.compatibleJoinPairsJr ?? 0} par(es))`;
    } else if (isPartial) {
      formattedValue = `Parcialmente executada (Compat_r = 1 em ${validPartitionsCount} partição(ões) válida(s); ${quarantinedPartitionsCount} em quarentena)`;
    } else if (rel.executionStatus === 'INSUFFICIENT_DATA') {
      formattedValue = 'Sem dados suficientes no recorte';
    } else if (rel.executionStatus === 'BLOCKED_CANDIDATE') {
      formattedValue = 'Vizinhança catalogada sem contrato ativo';
    } else if (rel.executionStatus === 'FORBIDDEN_UNCONTRACTED') {
      formattedValue = 'Sem contrato direto entre estas dimensões';
    } else {
      formattedValue = `Bloqueada (Compat_r = 0 · ${rel.blockers[0] ?? rel.gridStatus})`;
    }

    const joinCardinality = isNonRelationalOp
      ? 'Não aplicável ao operador'
      : isNotEvaluated
        ? 'Não avaliada (fora do recorte)'
        : rel.joinAnalysis?.cardinality ?? 'N/A';

    const fromNodeRevoked = Boolean(graphNodesById.get(`MAT-${task.taskId}-${rel.from}`)?.revoked);
    const toNodeRevoked = Boolean(graphNodesById.get(`MAT-${task.taskId}-${rel.to}`)?.revoked);
    const isRevoked = fromNodeRevoked || toNodeRevoked;

    const kReport: CellAnalysisReportRecord = {
      reportKey: rel.reportKey,
      taskId: task.taskId,
      targetKind: 'K_POSITION',
      identification: {
        matrixId: rel.from,
        matrixName: `${rel.from} (${fromMeta?.name ?? rel.from}) → ${rel.to} (${toMeta?.name ?? rel.to})`,
        fieldId: rel.contractId ?? `${rel.from}_${rel.to}`,
        fieldLabel: `Cruzamento Dirigido ${rel.from} → ${rel.to}`,
        rowKey: rel.from,
        colKey: rel.to,
        territoryId: task.territoryRef?.territory_id ?? task.territory,
        territoryName: task.territory,
        period: task.period,
        grain: 'METAMATRIZ_K_20X20',
        stratum: 'GERAL',
        version: 1,
      },
      valueAndSemantics: {
        rawValue,
        formattedValue,
        unit: isNotEvaluated ? 'não avaliado' : 'booleano {0,1}',
        scale: isNotEvaluated ? 'fora do recorte' : 'binária conjuntiva',
        polarity: 1,
        domain: '{0, 1}',
        observationMask: rel.compatR ? 1 : 0,
        valueDefinedMask: isNotEvaluated ? 0 : 1,
        admissibilityMask: isCompatible || isPartial ? 1 : 0,
        semanticInterpretation: `${rel.summary} Classificação estrutural na grade 20×20: ${rel.gridStatus} (operador=${rel.operatorType}, rota=${rel.route ?? 'N/A'}, ${rel.isDiagonal ? `diagonal≠Identidade=${!rel.diagonalIsIdentity}` : `direção=${rel.from}→${rel.to}`}).`,
      },
      originAndProvenance: {
        dataNature: task.dataNature,
        originLabel: task.provenance.originLabel,
        epistemicState: isNotEvaluated
          ? 'NÃO_VERIFICADO'
          : isCompatible || isPartial
            ? 'CALCULADO'
            : 'INSUFICIENTE',
        operationalStatus: isNotEvaluated
          ? 'INSUFFICIENT'
          : isCompatible || isPartial
            ? 'PASS'
            : rel.executionStatus === 'INSUFFICIENT_DATA'
              ? 'INSUFFICIENT'
              : 'FAIL',
        satyaOperationalStatus: task.satyaOperationalStatus,
        provenance24: {
          ...task.provenance,
          generationOrImputationMethod: isNotEvaluated
            ? 'Posição fora do subconjunto de dimensões selecionado; preservada no inventário completo 20×20 sem execução.'
            : `Avaliação conjuntiva K01–K08 sob operador ${rel.operatorType}.`,
        },
        datasetId: null,
        sourceId: 'ED10_METAMATRIX_ENGINE',
        accessId: null,
        sourceUrl: null,
        sha256: null,
        retrievedAt: task.createdAt,
        scopeReceiptSha256: null,
        lineageIds: [],
      },
      formulaAndCalculation: {
        operationId: null,
        operationLabel: isNotEvaluated
          ? `Inventário estrutural da posição K(${rel.from}, ${rel.to}) fora do recorte`
          : `Verificação Fatorada Compat_r(${rel.from}, ${rel.to})`,
        methodId: 'COMPAT_R_CONJUNCTION_K01_K08',
        symbolicFormula: isNotEvaluated
          ? 'K(a, b) ∈ fora_do_recorte (não executada)'
          : 'Compat_r(a, b) = ⋀_{k ∈ K01..K08} pass_k(a, b)',
        plainLanguageExplanation: isNotEvaluated
          ? `Esta posição faz parte do mapa completo 20×20 da Metamatriz K, mas as dimensões ${rel.from} e ${rel.to} não integraram simultaneamente o recorte desta análise. Não houve bloqueio nem erro.`
          : 'O cruzamento dirigido entre duas matrizes só é autorizado quando todos os 8 fatores (contrato dirigido K01, chaves explícitas sem fallback cell_id K02, cardinalidade/ponte conservativa K03, período K04, território K05, unidade/moeda/ano-base K06, granularidade K07 e admissibilidade epistêmica/ausência de revogação F23 K08) são simultaneamente satisfeitos.',
        inputs: (rel.compatR?.factors ?? []).map((f) => ({
          symbol: f.factorId,
          label: f.name,
          value: f.pass,
          unit: 'booleano',
          sourceRef: f.witness,
        })),
        stepByStepSubstitution: isNotEvaluated
          ? `Status no catálogo: ${rel.gridStatus} (contrato=${rel.contractId ?? 'nenhum'}); não avaliada neste recorte.`
          : (rel.compatR?.factors ?? [])
              .map((f) => `${f.factorId}=${f.pass} (${f.witness})`)
              .join(' ∧ '),
        resultFormatted: isNotEvaluated
          ? 'Não avaliada neste recorte'
          : isPartial
            ? `Compat_r = 1 em ${validPartitionsCount} partição(ões) válida(s)`
            : `Compat_r(${rel.from}→${rel.to}) = ${rel.compatR?.compatValue ?? 0}`,
      },
      metamatrixAndCrossings: {
        matrixPositionInK: `Célula K[${rel.from}, ${rel.to}] (${rel.gridStatus})`,
        relatedContracts: rel.contractId ? [rel.contractId] : [],
        compatR: rel.compatR,
        joinCardinality,
        hyperedges: partHyperedges,
      },
      qualityAndBlocks: {
        missingnessClass: isNotEvaluated
          ? 'FORA_DO_RECORTE'
          : rel.executionStatus === 'INSUFFICIENT_DATA'
            ? 'SEM_CELULAS_EM_PONTA'
            : isPartial
              ? 'EXECUCAO_PARCIAL_QUARENTENA'
              : 'AVALIADO',
        missingOrBlockReason: isNotEvaluated
          ? null
          : rel.blockers[0] ?? null,
        qualityGatesPassed: isCompatible ? ['K01..K08_ALL_PASS'] : isPartial ? ['PARTIAL_VALID_PARTITIONS'] : [],
        blockers: rel.blockers,
        recommendedAction: isNotEvaluated
          ? 'Para avaliar esta relação, inclua ambas as dimensões na seleção da análise.'
          : rel.blockers.length > 0
            ? buildCauseOrientedRecommendedAction(rel.blockers.join(' '))
            : null,
        recommendedDatasetIds: [],
      },
      revocationAndDependencies: {
        nodeId: `MAT-${task.taskId}-${rel.from}`,
        revoked: isRevoked,
        revocationReason:
          graphNodesById.get(`MAT-${task.taskId}-${rel.from}`)?.revocationReason ??
          graphNodesById.get(`MAT-${task.taskId}-${rel.to}`)?.revocationReason ??
          null,
        upstreamNodeIds: [
          ...getUpstreamIds(`MAT-${task.taskId}-${rel.from}`),
          ...getUpstreamIds(`MAT-${task.taskId}-${rel.to}`),
        ],
        downstreamNodeIds: [
          ...getDownstreamIds(`MAT-${task.taskId}-${rel.from}`),
          ...getDownstreamIds(`MAT-${task.taskId}-${rel.to}`),
        ],
        exportBlocked: Boolean(task.revocationState?.exportBlocked),
      },
      governanceAndDisclaimers: {
        releaseGlobal: false,
        humanReviewRequired: true,
        allowedUses: task.provenance.allowedUses,
        prohibitedUses: task.provenance.prohibitedUses,
        susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      },
    };

    kReport.explanation = buildExplanationContentForReport(kReport, {
      targetType: 'METAMATRIX_CELL',
      shortAnswer: formattedValue,
      whatItAnswers: `Indica se a dimensão '${fromMeta?.name ?? rel.from}' pode cruzar de forma válida em direção à dimensão '${toMeta?.name ?? rel.to}' (relação dirigida não simétrica).`,
      axisRow: `${rel.from} — ${fromMeta?.name ?? rel.from}`,
      axisColumn: `${rel.to} — ${toMeta?.name ?? rel.to}`,
      coverageText: isNotEvaluated
        ? 'Posição fora do recorte executado (0 de 1 avaliada)'
        : isPartial
          ? `${validPartitionsCount} partição(ões) compatível(is) e ${quarantinedPartitionsCount} em quarentena`
          : `8 fatores K01–K08 verificados; pares compatíveis = ${rel.compatR?.compatibleJoinPairsJr ?? 0}`,
      compatRFactors: (rel.compatR?.factors ?? []).map((f) => ({
        factorId: f.factorId,
        status: f.pass === 1 ? 'ATENDIDO' : 'BLOQUEADO',
        witness: f.witness,
      })),
    });

    return kReport;
  }

  /**
   * Returns all MatrixViewSpec instances for a given task and matrixId (or synthesizes an explicit BLOCKED_OR_EMPTY view).
   */
  public getTaskMatrixView(taskId: string, matrixId: string): {
    taskId: string;
    matrixId: MatrixId;
    views: MatrixViewSpec[];
    summary: TaskMatrixSummary | null;
  } {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Tarefa '${taskId}' não encontrada.`);
    }
    if (!isValidMatrixId(matrixId)) {
      throw new Error(`Matriz '${matrixId}' inválida: o catálogo MISUS define exatamente MI01–MI20.`);
    }
    const mId = matrixId as MatrixId;
    const views = (task.matrixViews ?? []).filter((v) => v.matrixId === mId);
    const summary = task.matrixSummaries?.find((s) => s.matrixId === mId) ?? null;

    if (views.length === 0) {
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const contract = getMatrixContract(mId);
      const emptyView: MatrixViewSpec = {
        viewId: `${task.taskId}::VIEW::${mId}::OUT_OF_SCOPE`,
        matrixId: mId,
        matrixName: matMeta?.name ?? mId,
        viewKind: 'BLOCKED_OR_EMPTY',
        title: `${mId} — ${matMeta?.name ?? mId} (Fora do Escopo Selecionado)`,
        subtitle: `A matriz ${mId} não fez parte de targetMatrices=[${task.targetMatrices.join(', ')}] nesta execução.`,
        rowGrainKeys: contract.rowGrainKeys,
        columns: contract.typedFields.map((f) => ({ key: f.id, label: f.id, role: 'MEASURE' as const })),
        rows: [],
        status: 'INSUFFICIENT',
        emptyOrBlockReason: `Matriz ${mId} não selecionada no plano seletivo da tarefa ${task.taskId}.`,
        provenanceSummary: { realCount: 0, syntheticCount: 0, blockedCount: 0 },
      };
      emptyView.explanation = buildMatrixViewExplanation(emptyView, task);
      views.push(emptyView);
    }

    return {
      taskId: task.taskId,
      matrixId: mId,
      views,
      summary,
    };
  }

  /**
   * Returns the complete 20×20 Metamatrix K, evaluated directed relations, and hyperedge evaluations for a task.
   */
  public getTaskMetamatrix(taskId: string): {
    taskId: string;
    grid20x20: ReturnType<typeof buildMetamatrixGrid20x20>;
    directedRelations: DirectedRelationExecutionRecord[];
    hyperedgeEvaluations: HyperedgeEvaluationResult[];
    targetMatrices: string[];
  } {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Tarefa '${taskId}' não encontrada.`);
    }
    return {
      taskId: task.taskId,
      grid20x20: buildMetamatrixGrid20x20(),
      directedRelations: task.directedRelations ?? [],
      hyperedgeEvaluations: task.hyperedgeEvaluations ?? [],
      targetMatrices: task.targetMatrices,
    };
  }

  /**
   * Resolves a CellAnalysisReportRecord by reportKey strictly passively (EX08/E34: NEVER executes crossings or network/LLM calls).
   */
  public getCellAnalysisReport(taskId: string, reportKey: string): CellAnalysisReportRecord {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Tarefa '${taskId}' não encontrada.`);
    }
    const decodedKey = reportKey.trim();
    const graphEdges = task.dependencyGraph?.edges ?? [];
    const graphNodesById = new Map((task.dependencyGraph?.nodes ?? []).map((n) => [n.id, n]));
    const getUpstreamIds = (nodeId: string): string[] =>
      Array.from(new Set(graphEdges.filter((e) => e.to === nodeId).map((e) => e.from)));
    const getDownstreamIds = (nodeId: string): string[] =>
      Array.from(new Set(graphEdges.filter((e) => e.from === nodeId).map((e) => e.to)));

    const applyLiveRevocationView = (rep: CellAnalysisReportRecord): CellAnalysisReportRecord => {
      const nodeRevoked = Boolean(graphNodesById.get(rep.revocationAndDependencies.nodeId)?.revoked);
      const exportBlocked = Boolean(task.revocationState?.exportBlocked);
      if (!nodeRevoked && rep.revocationAndDependencies.exportBlocked === exportBlocked) {
        return rep;
      }
      const revReason =
        graphNodesById.get(rep.revocationAndDependencies.nodeId)?.revocationReason ??
        rep.revocationAndDependencies.revocationReason ??
        task.revocationState?.exportBlockReason ??
        'Item revogado em cascata (F23).';
      return {
        ...rep,
        revocationAndDependencies: {
          ...rep.revocationAndDependencies,
          revoked: rep.revocationAndDependencies.revoked || nodeRevoked,
          revocationReason: nodeRevoked ? revReason : rep.revocationAndDependencies.revocationReason,
          exportBlocked,
        },
        originAndProvenance: nodeRevoked
          ? {
              ...rep.originAndProvenance,
              epistemicState: 'NÃO_VERIFICADO',
              operationalStatus: 'FAIL',
            }
          : rep.originAndProvenance,
      };
    };

    const existing = task.cellReportsByKey?.[decodedKey];
    if (existing) {
      return applyLiveRevocationView(existing);
    }

    // Passive lookup for any of the 400 positions K::MIxx::MIyy (reads stored directedRelations + static catalog only)
    if (decodedKey.startsWith('K::')) {
      const normalizedK = decodedKey.replace('->', '::');
      const parts = normalizedK.split('::');
      const fromM = parts[1] ?? '';
      const toM = parts[2] ?? '';
      if (isValidMatrixId(fromM) && isValidMatrixId(toM)) {
        const storedRel = task.directedRelations?.find((r) => r.from === fromM && r.to === toM);
        const gridResolved = resolveMetamatrixCell(fromM, toM).gridCell;
        const passiveRel: DirectedRelationExecutionRecord = storedRel ?? {
          from: fromM,
          to: toM,
          gridStatus: gridResolved.status,
          executableInCatalog: gridResolved.executable,
          isDiagonal: gridResolved.isDiagonal,
          diagonalIsIdentity: false,
          contractId: gridResolved.contractId,
          route: gridResolved.route,
          operatorType: gridResolved.operatorType,
          reverseExists: gridResolved.reverseExists,
          nonSymmetricConfirmed: gridResolved.nonSymmetricConfirmed,
          executionStatus: 'NOT_EVALUATED',
          compatR: null,
          joinAnalysis: null,
          summary: `Relação entre ${formatMatrixHumanName(fromM)} e ${formatMatrixHumanName(toM)} fora do recorte selecionado nesta análise (não avaliada).`,
          blockers: [],
          reportKey: `K::${fromM}::${toM}`,
          reasonCode: 'NOT_EVALUATED_OUT_OF_SCOPE',
        };
        const passiveReport = this.buildStaticKPositionReport(
          task,
          passiveRel,
          graphNodesById,
          getUpstreamIds,
          getDownstreamIds,
        );
        if (task.cellReportsByKey) {
          task.cellReportsByKey[decodedKey] = passiveReport;
        }
        return applyLiveRevocationView(passiveReport);
      }
    }

    // Passive on-demand resolution for comparison summary cards (COMPARISON::...)
    if (decodedKey.startsWith('COMPARISON::')) {
      const targetCmp = (task.comparisons ?? []).find(
        (c) => c.reportKey === decodedKey || c.comparisonId === decodedKey.replace(/^COMPARISON::/, 'CMP::'),
      );
      if (targetCmp) {
        const isEcon = targetCmp.kind === 'ECONOMIC_COMPARATIVE';
        const isComposite = targetCmp.kind === 'COMPOSITE_MULTITERRITORIAL';
        const mId: MatrixId = targetCmp.matrixId ?? (isEcon ? 'MI16' : 'MI18');
        const mName = formatMatrixHumanName(mId);
        const cmpId = targetCmp.comparisonId ?? decodedKey;
        const varId = targetCmp.variableId ?? (isEcon ? 'ECONOMIC_EVALUATION' : 'OECD_COMPOSITE');
        const matRevoked = Boolean(graphNodesById.get(`MAT-${task.taskId}-${mId}`)?.revoked);
        const rawVal = targetCmp.available
          ? targetCmp.absoluteDiff ?? targetCmp.baseValue ?? 'PASS'
          : 'SUSPENSO / INSUFICIENTE';
        const formattedVal = targetCmp.available
          ? targetCmp.summary
          : 'Não calculado (pré-condição ausente no recorte)';
        const formulaStr = isEcon
          ? 'RCEI = (C_B − C_A) / (E_B − E_A); BML = λ·(E_B − E_A) − (C_B − C_A)'
          : isComposite
            ? 'Índice_OCDE(t) = Agregação não compensatória sob ≥ 3 territórios comparáveis'
            : 'Δ_comp = X_comparador − X_base';
        const inputsList =
          isEcon &&
          typeof targetCmp.baseValue === 'number' &&
          typeof targetCmp.comparatorValue === 'number'
            ? [
                {
                  symbol: 'BML',
                  label: 'Benefício Monetário Líquido (BML)',
                  value: targetCmp.baseValue,
                  unit: 'R$',
                  sourceRef: 'Avaliação Econômica RCEI/BML',
                },
                {
                  symbol: 'RCEI',
                  label: 'Razão Custo-Efetividade Incremental',
                  value: targetCmp.comparatorValue,
                  unit: 'R$/desfecho',
                  sourceRef: 'Avaliação Econômica RCEI/BML',
                },
              ]
            : [];
        const cmpReport: CellAnalysisReportRecord = {
          reportKey: decodedKey,
          taskId: task.taskId,
          targetKind: 'PROJECTION_CELL',
          identification: {
            matrixId: mId,
            matrixName: mName,
            fieldId: varId,
            fieldLabel: targetCmp.label,
            rowKey: cmpId,
            colKey: targetCmp.kind,
            territoryId: task.territoryRef?.territory_id ?? task.territory,
            territoryName: task.territory,
            period: task.period,
            grain: isEcon ? 'ALTERNATIVA_A_VS_B' : isComposite ? 'MULTITERRITORIAL_OCDE' : 'COMPARACAO_ANALITICA',
            stratum: 'GERAL',
            version: 1,
          },
          valueAndSemantics: {
            rawValue: rawVal,
            formattedValue: formattedVal,
            unit: targetCmp.unit ?? (targetCmp.available ? 'unidade comparada' : 'não calculado'),
            scale: isEcon ? 'econômica incremental' : isComposite ? 'composta multiterritorial' : 'comparativa',
            polarity: 0,
            domain: targetCmp.kind,
            observationMask: targetCmp.available ? 1 : 0,
            valueDefinedMask: targetCmp.available ? 1 : 0,
            admissibilityMask: targetCmp.available && !matRevoked ? 1 : 0,
            semanticInterpretation: `${targetCmp.interpretation ?? targetCmp.summary} (${targetCmp.reason})`,
          },
          originAndProvenance: {
            dataNature: task.dataNature,
            originLabel: task.provenance.originLabel,
            epistemicState: targetCmp.available ? 'CALCULADO' : 'INSUFICIENTE',
            operationalStatus: targetCmp.status ?? (targetCmp.available ? 'PASS' : 'INSUFFICIENT'),
            satyaOperationalStatus: task.satyaOperationalStatus,
            provenance24: {
              ...task.provenance,
              generationOrImputationMethod: isEcon
                ? 'Avaliação Econômica Comparativa explícita (RCEI/BML — ED12)'
                : isComposite
                  ? 'Síntese Multiterritorial Não Compensatória (OCDE/JRC — ED11)'
                  : 'Comparação analítica sobre recortes homogêneos',
            },
            datasetId: null,
            sourceId: isEcon ? 'ED12_ECONOMIC_EVALUATION' : isComposite ? 'ED11_OECD_COMPOSITE' : 'MISUS_COMPARATOR',
            accessId: null,
            sourceUrl: null,
            sha256: null,
            retrievedAt: task.createdAt,
            scopeReceiptSha256: null,
            lineageIds: [],
          },
          formulaAndCalculation: {
            operationId: null,
            operationLabel: targetCmp.label,
            methodId: varId,
            symbolicFormula: formulaStr,
            plainLanguageExplanation: targetCmp.interpretation ?? targetCmp.summary,
            inputs: inputsList,
            stepByStepSubstitution: targetCmp.available
              ? targetCmp.summary
              : `Cálculo suspenso: ${targetCmp.blockReason ?? targetCmp.reason}`,
            resultFormatted: formattedVal,
          },
          metamatrixAndCrossings: {
            matrixPositionInK: `Módulo comparativo vinculado à dimensão ${mId} (${mName})`,
            relatedContracts: [],
            compatR: null,
            joinCardinality: isComposite ? 'N:1 (>=3 territórios)' : '2 alternativas',
            hyperedges: HYPEREDGES_H.filter((h) => h.matrices.includes(mId)).map((h) => h.id as HyperedgeId),
          },
          qualityAndBlocks: {
            missingnessClass: targetCmp.available ? 'AVALIADO' : 'PRECONDICAO_AUSENTE',
            missingOrBlockReason: targetCmp.blockReason ?? null,
            qualityGatesPassed: targetCmp.available ? ['COMPARISON_PRECONDITIONS_MET'] : [],
            blockers: [
              ...(targetCmp.blockReason ? [targetCmp.blockReason] : []),
              ...(targetCmp.constraints ?? []),
            ],
            recommendedAction:
              targetCmp.constraints?.[0] ??
              (targetCmp.available ? null : 'Forneça os parâmetros comparativos exigidos para habilitar este cálculo.'),
            recommendedDatasetIds: [],
          },
          revocationAndDependencies: {
            nodeId: `MAT-${task.taskId}-${mId}`,
            revoked: matRevoked,
            revocationReason: graphNodesById.get(`MAT-${task.taskId}-${mId}`)?.revocationReason ?? null,
            upstreamNodeIds: getUpstreamIds(`MAT-${task.taskId}-${mId}`),
            downstreamNodeIds: getDownstreamIds(`MAT-${task.taskId}-${mId}`),
            exportBlocked: Boolean(task.revocationState?.exportBlocked),
          },
          governanceAndDisclaimers: {
            releaseGlobal: false,
            humanReviewRequired: true,
            allowedUses: task.provenance.allowedUses,
            prohibitedUses: task.provenance.prohibitedUses,
            susDisclaimer: MANDATORY_SUS_DISCLAIMER,
          },
        };
        cmpReport.explanation = buildExplanationContentForReport(cmpReport, {
          targetType: 'COMPARISON',
          shortAnswer: targetCmp.available ? targetCmp.summary : (targetCmp.interpretation ?? targetCmp.summary),
          whatItAnswers: isEcon
            ? 'Avalia relação custo-efetividade incremental (RCEI) e benefício monetário líquido (BML) entre duas alternativas explicitamente parametrizadas.'
            : isComposite
              ? 'Consolida indicador composto multiterritorial não compensatório (OCDE/JRC) somente quando há pelo menos 3 territórios comparáveis.'
              : `Compara ${targetCmp.label} no recorte selecionado sem fabricar valores ausentes.`,
          coverageText: targetCmp.coverageText ?? (targetCmp.available ? 'Pré-condições atendidas' : 'Pré-condições não atendidas'),
          limitations: [
            ...(targetCmp.blockReason ? [targetCmp.blockReason] : []),
            ...(targetCmp.constraints ?? []),
          ],
        });
        if (task.cellReportsByKey) {
          task.cellReportsByKey[decodedKey] = cmpReport;
        }
        return applyLiveRevocationView(cmpReport);
      }
    }

    // Passive on-demand resolution for catalog fields (FIELD::...)
    if (decodedKey.startsWith('FIELD::')) {
      const canonicalFieldKey = decodedKey.slice('FIELD::'.length);
      const fieldDesc = buildAnalysisFieldCatalog().find(
        (f) => f.canonicalKey === canonicalFieldKey || `${f.matrixId}::${f.fieldId}` === canonicalFieldKey,
      );
      if (fieldDesc) {
        const matRevoked = Boolean(graphNodesById.get(`MAT-${task.taskId}-${fieldDesc.matrixId}`)?.revoked);
        const fieldReport: CellAnalysisReportRecord = {
          reportKey: decodedKey,
          taskId: task.taskId,
          targetKind: 'CATALOG_FIELD',
          identification: {
            matrixId: fieldDesc.matrixId,
            matrixName: fieldDesc.matrixName,
            fieldId: fieldDesc.fieldId,
            fieldLabel: fieldDesc.label,
            rowKey: fieldDesc.matrixId,
            colKey: fieldDesc.fieldId,
            territoryId: task.territory,
            territoryName: task.territory,
            period: task.period,
            grain: fieldDesc.grain,
            stratum: 'GERAL',
            version: 1,
          },
          valueAndSemantics: {
            rawValue: fieldDesc.bindingState,
            formattedValue:
              fieldDesc.bindingState === 'EXECUTABLE'
                ? 'Executável com conector primário ativo'
                : 'Campo contratual catalogado (aguarda binding primário)',
            unit: fieldDesc.unit ?? '',
            scale: fieldDesc.valueType,
            polarity: 0,
            domain: fieldDesc.domain,
            observationMask: fieldDesc.bindingState === 'EXECUTABLE' ? 1 : 0,
            valueDefinedMask: 1,
            admissibilityMask: fieldDesc.bindingState === 'EXECUTABLE' ? 1 : 0,
            semanticInterpretation: `${fieldDesc.description} Papel: ${fieldDesc.role}, Tipo: ${fieldDesc.valueType}, Fontes: [${fieldDesc.datasetPriority.join(', ') || 'Catálogo Contratual'}].`,
          },
          originAndProvenance: {
            dataNature: task.dataNature,
            originLabel: task.provenance.originLabel,
            epistemicState: fieldDesc.bindingState === 'EXECUTABLE' ? 'OBSERVADO' : 'INSUFICIENTE',
            operationalStatus: fieldDesc.bindingState === 'EXECUTABLE' ? 'PASS' : 'INSUFFICIENT',
            satyaOperationalStatus: task.satyaOperationalStatus,
            provenance24: task.provenance,
            datasetId: fieldDesc.datasetPriority[0] ?? null,
            sourceId: 'MATRIX_TYPED_CONTRACTS',
            accessId: null,
            sourceUrl: null,
            sha256: null,
            retrievedAt: task.createdAt,
            scopeReceiptSha256: null,
            lineageIds: [],
          },
          formulaAndCalculation: {
            operationId: null,
            operationLabel: 'Especificação Contratual de Campo',
            methodId: fieldDesc.consumedByMethods[0] ?? null,
            symbolicFormula: `${fieldDesc.matrixId}.${fieldDesc.fieldId} ∈ ${fieldDesc.domain}`,
            plainLanguageExplanation: fieldDesc.description,
            inputs: [],
            stepByStepSubstitution: `Chave canônica: ${fieldDesc.canonicalKey}`,
            resultFormatted: fieldDesc.bindingState,
          },
          metamatrixAndCrossings: {
            matrixPositionInK: `Campo da matriz ${fieldDesc.matrixId}`,
            relatedContracts: [],
            compatR: null,
            joinCardinality: '1:1',
            hyperedges: HYPEREDGES_H.filter((h) => h.matrices.includes(fieldDesc.matrixId)).map(
              (h) => h.id as HyperedgeId,
            ),
          },
          qualityAndBlocks: {
            missingnessClass: fieldDesc.bindingState,
            missingOrBlockReason: fieldDesc.catalogOnlyReason ?? null,
            qualityGatesPassed: fieldDesc.bindingState === 'EXECUTABLE' ? ['BINDING_ACTIVE'] : [],
            blockers: fieldDesc.catalogOnlyReason ? [fieldDesc.catalogOnlyReason] : [],
            recommendedAction: fieldDesc.catalogOnlyReason,
            recommendedDatasetIds: fieldDesc.datasetPriority,
          },
          revocationAndDependencies: {
            nodeId: `MAT-${task.taskId}-${fieldDesc.matrixId}`,
            revoked: matRevoked,
            revocationReason: graphNodesById.get(`MAT-${task.taskId}-${fieldDesc.matrixId}`)?.revocationReason ?? null,
            upstreamNodeIds: [],
            downstreamNodeIds: [],
            exportBlocked: Boolean(task.revocationState?.exportBlocked),
          },
          governanceAndDisclaimers: {
            releaseGlobal: false,
            humanReviewRequired: true,
            allowedUses: task.provenance.allowedUses,
            prohibitedUses: task.provenance.prohibitedUses,
            susDisclaimer: MANDATORY_SUS_DISCLAIMER,
          },
        };
        fieldReport.explanation = buildExplanationContentForReport(fieldReport, {
          targetType: 'CATALOG_FIELD',
          coverageText: `Campo de catálogo (${fieldDesc.bindingState})`,
        });
        return applyLiveRevocationView(fieldReport);
      }
    }

    throw new Error(
      `Relatório de análise por célula não encontrado para a chave '${decodedKey}' na tarefa '${taskId}'.`,
    );
  }
}

export const metaMatrixOrchestrator = new MetaMatrixOrchestrator();
