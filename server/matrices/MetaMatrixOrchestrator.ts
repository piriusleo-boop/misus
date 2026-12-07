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
  return specs.find((s) => s.matrix_id === entry.matrix_id && s.variable_id === entry.variable_id);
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

    const econReason = econ
      ? `RCEI = R$ ${econ.rcei?.toFixed(2) ?? 'N/A'}/QALY; BML = R$ ${econ.bml.toFixed(2)}.`
      : 'Não executada: requer alternativas comparativas A e B explicitamente parametrizadas (nenhum multiplicador demonstrativo foi fabricado).';
    const oecdReason = oecdResult
      ? `Calculado para ${oecdResult.scores.length} unidades comparativas.`
      : 'Não executado: requer matriz comparativa com pelo menos 3 unidades territoriais reais (nenhuma Faixa Alta/Baixa artificial foi fabricada para 1 território).';

    const comparisons: TaskComparisonSummary[] = [
      {
        matrixId: 'MI16',
        variableId: 'ECONOMIC_EVALUATION',
        variableName: 'Avaliação Econômica Comparativa (RCEI/BML)',
        label: 'Avaliação Econômica Comparativa (RCEI/BML)',
        kind: 'TERRITORIAL',
        available: Boolean(econ),
        summary: econReason,
        reason: econReason,
        blockReason: econ ? null : econReason,
      },
      {
        matrixId: 'MI18',
        variableId: 'OECD_COMPOSITE',
        variableName: 'Indicador Composto Multiterritorial (OCDE/JRC)',
        label: 'Indicador Composto Multiterritorial (OCDE/JRC)',
        kind: 'TERRITORIAL',
        available: Boolean(oecdResult),
        summary: oecdReason,
        reason: oecdReason,
        blockReason: oecdResult ? null : oecdReason,
      },
    ];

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
      cellsDigest: task.cells.map((c) => `${c.cell_id}:${String(c.value ?? '⊥')}:${c.epistemic_state}:${c.data_nature}`),
    });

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
      ];
      const cellRows = task.cells.map((c) =>
        [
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
        ]
          .map(esc)
          .join(','),
      );
      const gapRows = (task.dataGaps ?? []).map((g) =>
        [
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
        ]
          .map(esc)
          .join(','),
      );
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
        .map(
          (c) =>
            `<tr><td>${escHtml(matrixHumanLabel(c.matrix_id))}</td><td>${escHtml(c.variable_name)}</td><td>${escHtml(c.value === null ? 'Sem dado disponível' : `${c.value} ${c.unit}`.trim())}</td><td>${escHtml(humanEpistemic(c.epistemic_state))}</td><td><strong>${escHtml(humanNature(c.data_nature))}</strong></td></tr>`,
        )
        .join('');
      const body = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><meta name="misus-report-sha256" content="${escHtml(reportPayloadDigest)}"><title>Relatório MISUS — ${escHtml(task.title)}</title><style>body{font-family:system-ui,-apple-system,sans-serif;color:#1E293B;max-width:960px;margin:28px auto;padding:20px;line-height:1.55}h1{font-size:22px;margin-bottom:6px}h2{font-size:17px;margin-top:24px;color:#0F172A}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #CBD5E1;padding:10px;text-align:left;font-size:13px}th{background:#F1F5F9;font-weight:600}.banner{background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:14px;margin:16px 0;font-size:13px}.meta{color:#475569;font-size:13px;margin-bottom:16px}</style></head><body><h1>Relatório de Análise do SUS — ${escHtml(task.title)}</h1><p class="meta"><strong>Território:</strong> ${escHtml(task.territory)} &middot; <strong>Período:</strong> ${escHtml(task.period)} &middot; <strong>Uso:</strong> Apoio analítico (exige revisão humana)</p><div class="banner"><strong>Origem das informações:</strong> ${escHtml(humanNature(task.dataNature))} (${escHtml(originTag)})<br/>${escHtml(MANDATORY_SUS_DISCLAIMER)}</div><h2>Síntese dos resultados</h2><p style="white-space:pre-line">${escHtml(task.aiSynthesis?.summary ?? '')}</p><h2>Principais informações utilizadas</h2><table><thead><tr><th>Dimensão do SUS</th><th>Indicador</th><th>Valor</th><th>Situação da informação</th><th>Origem</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;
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
      `## 4. Principais dados utilizados e origem`,
      `| Dimensão do SUS | Indicador | Valor | Situação da informação | Origem |`,
      `|---|---|---|---|---|`,
      ...task.cells.map(
        (c) =>
          `| ${sanitizeMarkdownText(matrixHumanLabel(c.matrix_id))} | ${sanitizeMarkdownText(c.variable_name)} | ${c.value === null ? 'Sem dado disponível' : `${c.value} ${sanitizeMarkdownText(c.unit)}`.trim()} | ${humanEpistemic(c.epistemic_state)} | ${humanNature(c.data_nature)} |`,
      ),
      '',
      `## 5. Verificação de consistência e limitações`,
      ...task.satyaReport.auditAxes.map(
        (ax) =>
          `- **${sanitizeMarkdownText(ax.name)}:** ${ax.status === 'PASS' ? 'Confirmado' : ax.status === 'FAIL' ? 'Ressalva ou impedimento identificado' : 'Não pôde ser verificado'} — ${sanitizeMarkdownText(ax.details)}`,
      ),
      '',
      `---`,
      `*Relatório gerado pela ferramenta MISUS em ${new Date().toISOString()} · Referência de rastreabilidade: ${sanitizeMarkdownText(task.taskId)} · \`release_global=false\` · Integridade: \`${reportPayloadDigest}\`. ${MANDATORY_SUS_DISCLAIMER}*`,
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
      if (val === null || val === undefined) return 'Sem dado';
      const numStr = typeof val === 'number' ? String(Number(val.toFixed(4))).replace('.', ',') : String(val);
      return unit ? `${numStr} ${unit}` : numStr;
    };

    // 1. Register CellAnalysisReportRecord for every materialized MISUSDataCell
    for (const cell of task.cells) {
      const mId = cell.matrix_id as MatrixId;
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const contract = isValidMatrixId(mId) ? getMatrixContract(mId) : null;
      const typedField = contract?.typedFields.find((f) => f.id === cell.variable_id);
      const primaryAccess =
        cell.lineage_ids.map((id) => accessById.get(id)).find(Boolean) ?? task.accessRecords[0];
      const diagRelation = task.directedRelations?.find((r) => r.from === mId && r.to === mId);
      const relatedCrossings = (task.directedRelations ?? []).filter(
        (r) => (r.from === mId || r.to === mId) && r.from !== r.to,
      );
      const partHyperedges = HYPEREDGES_H.filter((h) => h.matrices.includes(mId)).map((h) => h.id as HyperedgeId);
      const reportKey = `CELL::${cell.cell_id}`;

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
          grain: cell.scopeBinding?.grain ?? (contract ? contract.rowGrainKeys.join('+') : 'TERRITORIO_PERIODO'),
          stratum: cell.stratum || 'GERAL',
          version: cell.version ?? 1,
        },
        valueAndSemantics: {
          rawValue: cell.value,
          formattedValue: formatNumber(cell.value, cell.unit),
          unit: cell.unit,
          scale: typedField?.unit === '%' ? 'percentual' : 'absoluta',
          polarity: 0,
          domain: typedField?.type ?? 'R',
          observationMask: cell.observation_mask ?? 1,
          valueDefinedMask: cell.value_defined_mask ?? 1,
          admissibilityMask: cell.admissibility_mask ?? 1,
          semanticInterpretation: `${cell.variable_name} na dimensão ${mId} (${matMeta?.name ?? mId}) para ${cell.territory} (${cell.period}, estrato ${cell.stratum}): ${formatNumber(cell.value, cell.unit)} sob natureza ${cell.data_nature}.`,
        },
        originAndProvenance: {
          dataNature: cell.data_nature,
          originLabel: cell.provenance.originLabel,
          epistemicState: cell.epistemic_state,
          operationalStatus: cell.operational_status,
          satyaOperationalStatus: cell.satya_operational_status,
          provenance24: cell.provenance,
          datasetId: cell.scopeBinding?.sourceRef ?? primaryAccess?.sourceId ?? null,
          sourceId: primaryAccess?.sourceId ?? null,
          accessId: primaryAccess?.accessId ?? null,
          sourceUrl: primaryAccess?.url ?? null,
          sha256: cell.scopeBinding?.receiptRef ?? primaryAccess?.sha256 ?? null,
          retrievedAt: cell.provenance.realAccessTimestamp,
          scopeReceiptSha256: cell.scopeBinding?.receiptRef ?? null,
          lineageIds: cell.lineage_ids,
        },
        formulaAndCalculation: {
          operationId: 'RAW_VALUE',
          operationLabel: 'Valor observado ou estimado na célula',
          methodId: cell.provenance.methodReference,
          symbolicFormula: 'x_{i,t,s} = valor(célula)',
          plainLanguageExplanation:
            cell.data_nature === 'REAL'
              ? 'Valor primário extraído de fonte oficial verificada para o território, competência e grão contratual.'
              : 'Valor sintético gerado por simulação paramétrica controlada com semente determinística registrada.',
          inputs: [
            {
              symbol: 'x',
              label: cell.variable_name,
              value: cell.value,
              unit: cell.unit,
              sourceRef: cell.scopeBinding?.sourceRef ?? primaryAccess?.sourceId ?? cell.cell_id,
            },
          ],
          stepByStepSubstitution: `x(${cell.territory}, ${cell.period}, ${cell.stratum}) = ${formatNumber(cell.value, cell.unit)}`,
          resultFormatted: formatNumber(cell.value, cell.unit),
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Diagonal K(${mId},${mId}) [SELF_TRANSFORM] + ${relatedCrossings.length} relação(ões) dirigida(s) avaliada(s)`,
          relatedContracts: relatedCrossings.map(
            (r) => `${r.from}→${r.to} (${r.contractId ?? r.gridStatus}: ${r.executionStatus})`,
          ),
          compatR: diagRelation?.compatR ?? null,
          joinCardinality: diagRelation?.joinAnalysis?.cardinality ?? 'N/A',
          hyperedges: partHyperedges,
        },
        qualityAndBlocks: {
          missingnessClass: cell.value === null ? 'LACUNA_PRIMARIA' : 'COMPLETO',
          missingOrBlockReason: cell.revocation_reason ?? cell.missing_reason ?? null,
          qualityGatesPassed:
            cell.admissibility_mask === 1 && !cell.revoked
              ? ['G1_PROVENANCE_24', 'G2_SCOPE_BINDING', 'G3_UNIT_CONTRACT', 'G4_SCHEMA_VALID']
              : [],
          blockers: cell.revoked
            ? [cell.revocation_reason ?? 'Célula revogada por F23.']
            : cell.value === null
              ? [cell.missing_reason ?? 'Valor ausente.']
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

      cellReportsByKey[reportKey] = record;
      cellReportsByKey[cell.cell_id] = record;
    }

    // 2. Register CellAnalysisReportRecord for every RequiredCellSpec / Q_BLOCK gap (WV25)
    const coverageEntries = task.coverageBreakdown?.entries ?? [];
    for (const entry of coverageEntries) {
      if (entry.bucket !== 'Q_BLOCK') continue;
      const spec = matchRequiredSpecForEntry(task.requiredCellSpecs, entry);
      const mId = entry.matrix_id as MatrixId;
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const dsList = spec?.dataset_priority ?? [];
      const reportKey = `SPEC::${entry.spec_key}`;
      const gapProv: Provenance24Fields = {
        ...task.provenance,
        id: `PROV-GAP-${entry.spec_key}`,
        origin: 'REAL',
        originLabel: task.provenance.originLabel,
        whyNotReal: entry.reason || 'Sem registro primário oficial verificado para a chave lógica solicitada.',
        realSourceAttempted: dsList.length > 0 ? dsList.join(', ') : task.provenance.realSourceAttempted,
        realAccessStatus: entry.acquisition_outcome === 'ACCESS_FAILED' ? 'ACCESS_FAILED' : 'INDIRECT',
        generationOrImputationMethod: 'Bloqueio fail-closed (NC05) — nenhum valor fabricado',
        epistemicState: 'INSUFICIENTE',
        operationalStatus: 'INSUFFICIENT',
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
          territoryName: task.territory,
          period: spec?.reference_period ?? task.period,
          grain: spec?.grain ?? 'MUNICIPIO_IBGE7_COMPETENCIA',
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
          semanticInterpretation: `Indicador requerido '${spec?.variable_name ?? entry.variable_id}' (${matMeta?.name ?? mId}) permaneceu sem preenchimento oficial verificado; a lacuna é preservada explicitamente como ausente sem coerção para zero.`,
        },
        originAndProvenance: {
          dataNature: task.dataNature,
          originLabel: gapProv.originLabel,
          epistemicState: 'INSUFICIENTE',
          operationalStatus: 'INSUFFICIENT',
          satyaOperationalStatus: 'ACESSO_INDISPONÍVEL',
          provenance24: gapProv,
          datasetId: dsList[0] ?? null,
          sourceId: dsList[0] ?? null,
          accessId: task.accessRecords[0]?.accessId ?? null,
          sourceUrl: null,
          sha256: null,
          retrievedAt: entry.acquisition_outcome === 'NOT_QUERIED' ? 'NÃO_CONSULTADO' : task.createdAt,
          scopeReceiptSha256: null,
          lineageIds: [],
        },
        formulaAndCalculation: {
          operationId: 'RAW_VALUE',
          operationLabel: 'Indicador requerido sem registro oficial verificado',
          methodId: spec?.formula_consumers?.[0] ?? null,
          symbolicFormula: 'x_{i,t,s} = ⊥ (lacuna preservada)',
          plainLanguageExplanation:
            'Nenhum valor numérico foi calculado ou inventado porque a fonte primária exigida para esta chave não estava sincronizada ou não possui cobertura para o território e período solicitados.',
          inputs: [],
          stepByStepSubstitution: `Chave ${entry.spec_key} → sem dado verificado (${entry.reason})`,
          resultFormatted: '⊥ (Sem dado)',
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Matriz ${mId} em K(${mId},${mId})`,
          relatedContracts: [],
          compatR: null,
          joinCardinality: 'EMPTY',
          hyperedges: HYPEREDGES_H.filter((h) => h.matrices.includes(mId)).map((h) => h.id as HyperedgeId),
        },
        qualityAndBlocks: {
          missingnessClass: 'Q_BLOCK_FAIL_CLOSED',
          missingOrBlockReason: entry.reason || 'Sem registro oficial verificado no repositório local para este recorte.',
          qualityGatesPassed: [],
          blockers: [entry.reason || 'Sem registro primário verificado para a chave lógica solicitada.'],
          recommendedAction:
            dsList.length > 0
              ? `Sincronizar fonte oficial (${dsList.join(', ')}) no modo AUTHORIZED_REFRESH ou carregar pacote primário verificado.`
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

      cellReportsByKey[reportKey] = gapReport;
      cellReportsByKey[`REQ::${entry.spec_key}`] = gapReport;
    }

    // 3. Register CellAnalysisReportRecord for every evaluated in-scope directed relation K(from -> to) (WV26; out-of-scope positions resolve on-demand in getCellAnalysisReport)
    for (const rel of task.directedRelations ?? []) {
      if (!task.targetMatrices.includes(rel.from) || !task.targetMatrices.includes(rel.to)) {
        continue;
      }
      const reportKey = rel.reportKey;
      const fromMeta = MATRICES_MI.find((m) => m.id === rel.from);
      const toMeta = MATRICES_MI.find((m) => m.id === rel.to);
      const partHyperedges = HYPEREDGES_H.filter(
        (h) => h.matrices.includes(rel.from) && h.matrices.includes(rel.to),
      ).map((h) => h.id as HyperedgeId);

      const kReport: CellAnalysisReportRecord = {
        reportKey,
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
          rawValue: rel.compatR ? rel.compatR.compatValue : null,
          formattedValue:
            rel.executionStatus === 'COMPATIBLE'
              ? `Compat_r = 1 (${rel.compatR?.compatibleJoinPairsJr ?? 0} par(es))`
              : `${rel.executionStatus} (Compat_r = 0)`,
          unit: 'booleano {0,1}',
          scale: 'binária conjuntiva',
          polarity: 1,
          domain: '{0, 1}',
          observationMask: rel.compatR ? 1 : 0,
          valueDefinedMask: 1,
          admissibilityMask: rel.executionStatus === 'COMPATIBLE' ? 1 : 0,
          semanticInterpretation: `${rel.summary} Status na grade 20×20: ${rel.gridStatus} (operador=${rel.operatorType}, rota=${rel.route ?? 'N/A'}, diagonal≠I=${!rel.diagonalIsIdentity}).`,
        },
        originAndProvenance: {
          dataNature: task.dataNature,
          originLabel: task.provenance.originLabel,
          epistemicState: rel.executionStatus === 'COMPATIBLE' ? 'CALCULADO' : 'INSUFICIENTE',
          operationalStatus:
            rel.executionStatus === 'COMPATIBLE'
              ? 'PASS'
              : rel.executionStatus === 'INSUFFICIENT_DATA'
                ? 'INSUFFICIENT'
                : 'FAIL',
          satyaOperationalStatus: task.satyaOperationalStatus,
          provenance24: task.provenance,
          datasetId: null,
          sourceId: 'ED10_METAMATRIX_ENGINE',
          accessId: task.accessRecords[0]?.accessId ?? null,
          sourceUrl: null,
          sha256: null,
          retrievedAt: task.createdAt,
          scopeReceiptSha256: null,
          lineageIds: [],
        },
        formulaAndCalculation: {
          operationId: null,
          operationLabel: `Verificação Fatorada Compat_r(${rel.from}, ${rel.to})`,
          methodId: 'COMPAT_R_CONJUNCTION_K01_K08',
          symbolicFormula: 'Compat_r(a, b) = ⋀_{k ∈ K01..K08} pass_k(a, b)',
          plainLanguageExplanation:
            'O cruzamento dirigido entre duas matrizes só é autorizado quando todos os 8 fatores (contrato dirigido K01, chaves explícitas sem fallback cell_id K02, cardinalidade/ponte conservativa K03, período K04, território K05, unidade/moeda/ano-base K06, granularidade K07 e admissibilidade epistêmica/ausência de revogação F23 K08) são simultaneamente satisfeitos.',
          inputs: (rel.compatR?.factors ?? []).map((f) => ({
            symbol: f.factorId,
            label: f.name,
            value: f.pass,
            unit: 'booleano',
            sourceRef: f.witness,
          })),
          stepByStepSubstitution: (rel.compatR?.factors ?? [])
            .map((f) => `${f.factorId}=${f.pass} (${f.witness})`)
            .join(' ∧ '),
          resultFormatted: `Compat_r(${rel.from}→${rel.to}) = ${rel.compatR?.compatValue ?? 0}`,
        },
        metamatrixAndCrossings: {
          matrixPositionInK: `Célula K[${rel.from}, ${rel.to}] (${rel.gridStatus})`,
          relatedContracts: rel.contractId ? [rel.contractId] : [],
          compatR: rel.compatR,
          joinCardinality: rel.joinAnalysis?.cardinality ?? 'N/A',
          hyperedges: partHyperedges,
        },
        qualityAndBlocks: {
          missingnessClass: rel.executionStatus === 'INSUFFICIENT_DATA' ? 'SEM_CELULAS_EM_PONTA' : 'AVALIADO',
          missingOrBlockReason: rel.blockers[0] ?? null,
          qualityGatesPassed: rel.executionStatus === 'COMPATIBLE' ? ['K01..K08_ALL_PASS'] : [],
          blockers: rel.blockers,
          recommendedAction:
            rel.blockers.length > 0
              ? 'Resolver os fatores K01–K08 bloqueados antes de utilizar o cruzamento dirigido.'
              : null,
          recommendedDatasetIds: [],
        },
        revocationAndDependencies: {
          nodeId: `MAT-${task.taskId}-${rel.from}`,
          revoked: Boolean(
            graphNodesById.get(`MAT-${task.taskId}-${rel.from}`)?.revoked ||
              graphNodesById.get(`MAT-${task.taskId}-${rel.to}`)?.revoked,
          ),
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

      cellReportsByKey[reportKey] = kReport;
      cellReportsByKey[`K::${rel.from}->${rel.to}`] = kReport;
    }

    // 4. Register CellAnalysisReportRecord for every evaluated Hyperedge H1–H5
    for (const he of task.hyperedgeEvaluations ?? []) {
      const reportKey = `H::${he.hyperedgeId}`;
      cellReportsByKey[reportKey] = {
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
          accessId: task.accessRecords[0]?.accessId ?? null,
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
      cellReportsByKey[`HYPEREDGE::${he.hyperedgeId}`] = cellReportsByKey[reportKey];
    }

    // 5. Build MatrixViewSpec instances (P06): CANONICAL_CONTRACT, PROJECTION_1D, TEMPORAL_COMPARISON, TERRITORIAL_COMPARISON, BLOCKED_OR_EMPTY
    const allScopesInTask = new Set<string>();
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

    for (const rawMId of task.targetMatrices) {
      if (!isValidMatrixId(rawMId)) continue;
      const mId = rawMId as MatrixId;
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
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
          const spec = (task.requiredCellSpecs ?? []).find(
            (s) => s.matrix_id === mId && s.variable_id === e.variable_id,
          );
          varMap.set(e.variable_id, {
            id: e.variable_id,
            label: spec?.variable_name ?? e.variable_id,
            unit: spec?.unit_id ?? '',
          });
        }
      }
      const varCols = Array.from(varMap.values());

      // Group rows by (territory, period, stratum)
      const rowGroupMap = new Map<
        string,
        {
          territory: string;
          period: string;
          stratum: string;
          cellsByVar: Map<string, MISUSDataCell>;
          blockedByVar: Map<string, (typeof matBlockedEntries)[number]>;
        }
      >();

      for (const c of matCells) {
        const tKey = c.scopeBinding?.territoryId ?? c.territory;
        const pKey = c.scopeBinding?.period ?? c.period;
        const sKey = c.stratum || 'GERAL';
        const rk = `${tKey}::${pKey}::${sKey}`;
        allScopesInTask.add(rk);
        const grp = rowGroupMap.get(rk) ?? {
          territory: c.territory,
          period: pKey,
          stratum: sKey,
          cellsByVar: new Map(),
          blockedByVar: new Map(),
        };
        grp.cellsByVar.set(c.variable_id, c);
        rowGroupMap.set(rk, grp);
      }

      for (const e of matBlockedEntries) {
        const spec = (task.requiredCellSpecs ?? []).find(
          (s) => s.matrix_id === mId && s.variable_id === e.variable_id && e.spec_key.includes(s.territory_id),
        ) ??
          (task.requiredCellSpecs ?? []).find(
            (s) => s.matrix_id === mId && s.variable_id === e.variable_id,
          );
        const tKey = spec?.territory_id ?? task.territory;
        const pKey = spec?.reference_period ?? task.period;
        const sKey = spec?.stratum_id ?? 'GERAL';
        const rk = `${tKey}::${pKey}::${sKey}`;
        const grp = rowGroupMap.get(rk) ?? {
          territory: tKey,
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

      const rows: MatrixViewSpec['rows'] = Array.from(rowGroupMap.entries()).map(([rk, grp]) => {
        const cells: Record<string, MatrixViewCell> = {
          territory: {
            cellKey: `${rk}::territory`,
            rowKey: rk,
            colKey: 'territory',
            value: grp.territory,
            formattedValue: grp.territory,
            unit: '',
            dataNature: task.dataNature,
            epistemicState: 'OBSERVADO',
            operationalStatus: 'PASS',
            revoked: false,
            reportKey:
              Array.from(grp.cellsByVar.values())[0]
                ? `CELL::${Array.from(grp.cellsByVar.values())[0]!.cell_id}`
                : Array.from(grp.blockedByVar.values())[0]
                  ? `SPEC::${Array.from(grp.blockedByVar.values())[0]!.spec_key}`
                  : `K::${mId}::${mId}`,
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
            reportKey:
              Array.from(grp.cellsByVar.values())[0]
                ? `CELL::${Array.from(grp.cellsByVar.values())[0]!.cell_id}`
                : Array.from(grp.blockedByVar.values())[0]
                  ? `SPEC::${Array.from(grp.blockedByVar.values())[0]!.spec_key}`
                  : `K::${mId}::${mId}`,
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
            reportKey:
              Array.from(grp.cellsByVar.values())[0]
                ? `CELL::${Array.from(grp.cellsByVar.values())[0]!.cell_id}`
                : Array.from(grp.blockedByVar.values())[0]
                  ? `SPEC::${Array.from(grp.blockedByVar.values())[0]!.spec_key}`
                  : `K::${mId}::${mId}`,
          },
        };

        for (const v of varCols) {
          const matCell = grp.cellsByVar.get(v.id);
          const blk = grp.blockedByVar.get(v.id);
          if (matCell) {
            cells[v.id] = {
              cellKey: matCell.cell_id,
              rowKey: rk,
              colKey: v.id,
              value: matCell.value,
              formattedValue: formatNumber(matCell.value, matCell.unit),
              unit: matCell.unit,
              dataNature: matCell.data_nature,
              epistemicState: matCell.epistemic_state,
              operationalStatus: matCell.operational_status,
              revoked: Boolean(matCell.revoked),
              missingOrBlockReason: matCell.revocation_reason ?? matCell.missing_reason ?? null,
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
              dataNature: task.dataNature,
              epistemicState: 'INSUFICIENTE',
              operationalStatus: 'INSUFFICIENT',
              revoked: false,
              missingOrBlockReason: blk.reason,
              reportKey: `SPEC::${blk.spec_key}`,
            };
          } else {
            cells[v.id] = {
              cellKey: `${rk}::${v.id}::EMPTY`,
              rowKey: rk,
              colKey: v.id,
              value: null,
              formattedValue: 'Sem dado',
              unit: v.unit,
              dataNature: task.dataNature,
              epistemicState: 'INSUFICIENTE',
              operationalStatus: 'INSUFFICIENT',
              revoked: false,
              missingOrBlockReason: 'Chave não materializada neste recorte.',
              reportKey: `K::${mId}::${mId}`,
            };
          }
        }

        return {
          rowKey: rk,
          rowLabel: `${grp.territory} (${grp.period} · ${grp.stratum})`,
          cells,
        };
      });

      // Totals / Summary row via executeElementaryOperation (never summing heterogeneous or intensive units!)
      const totals: Record<string, MatrixViewCell> = {};
      for (const v of varCols) {
        const varCells = matCells.filter((c) => c.variable_id === v.id);
        const isAdditiveUnit =
          v.unit === 'R$' ||
          v.unit === 'habitantes' ||
          v.unit === 'leitos' ||
          v.unit === 'unidades' ||
          v.unit === 'atendimentos' ||
          v.unit === 'internações';
        const opToRun: ElementaryOperationId = isAdditiveUnit && varCells.length > 1 ? 'SUM_ADDITIVE' : 'MEAN';
        const opRes = executeElementaryOperation({
          operation: opToRun,
          cells: varCells,
        });
        const projReportKey = `PROJ::${mId}::${opToRun}::${v.id}`;

        totals[v.id] = {
          cellKey: projReportKey,
          rowKey: 'TOTAL_SUMMARY',
          colKey: v.id,
          value: opRes.value,
          formattedValue: opRes.value !== null ? `${opToRun === 'SUM_ADDITIVE' ? 'Σ=' : 'μ='}${opRes.formattedValue}` : 'Sem agregado',
          unit: opRes.unit,
          dataNature: task.dataNature,
          epistemicState: opRes.epistemicState,
          operationalStatus: opRes.status,
          revoked: varCells.some((c) => Boolean(c.revoked)),
          missingOrBlockReason: opRes.blockReason,
          reportKey: projReportKey,
        };

        const opDesc = ELEMENTARY_OPERATIONS_CATALOG.find((o) => o.id === opToRun);
        cellReportsByKey[projReportKey] = {
          reportKey: projReportKey,
          taskId: task.taskId,
          targetKind: 'PROJECTION_CELL',
          identification: {
            matrixId: mId,
            matrixName: matMeta?.name ?? mId,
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
            observationMask: varCells.length > 0 ? 1 : 0,
            valueDefinedMask: opRes.value !== null ? 1 : 0,
            admissibilityMask: opRes.status === 'PASS' ? 1 : 0,
            semanticInterpretation: `${opDesc?.label ?? opToRun} calculada sobre ${varCells.length} célula(s) de '${v.label}' (${mId}): ${opRes.formattedValue}.`,
          },
          originAndProvenance: {
            dataNature: task.dataNature,
            originLabel: task.provenance.originLabel,
            epistemicState: opRes.epistemicState,
            operationalStatus: opRes.status,
            satyaOperationalStatus: task.satyaOperationalStatus,
            provenance24: task.provenance,
            datasetId: varCells[0]?.scopeBinding?.sourceRef ?? null,
            sourceId: 'ELEMENTARY_OPERATION_ENGINE',
            accessId: task.accessRecords[0]?.accessId ?? null,
            sourceUrl: null,
            sha256: null,
            retrievedAt: task.createdAt,
            scopeReceiptSha256: varCells[0]?.scopeBinding?.receiptRef ?? null,
            lineageIds: varCells.map((c) => c.cell_id),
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
            hyperedges: HYPEREDGES_H.filter((h) => h.matrices.includes(mId)).map((h) => h.id as HyperedgeId),
          },
          qualityAndBlocks: {
            missingnessClass: opRes.value === null ? 'OPERACAO_BLOQUEADA' : 'COMPLETO',
            missingOrBlockReason: opRes.blockReason,
            qualityGatesPassed: opRes.status === 'PASS' ? ['UNIT_HOMOGENEITY', 'DOMAIN_DEFINED'] : [],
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
      }

      const canonicalStatus =
        matCells.some((c) => c.revoked)
          ? 'FAIL'
          : matCells.length > 0
            ? 'PASS'
            : 'INSUFFICIENT';

      matrixViews.push({
        viewId: `${task.taskId}::VIEW::${mId}::CANONICAL`,
        matrixId: mId,
        matrixName: matMeta?.name ?? mId,
        viewKind: matCells.length === 0 ? 'BLOCKED_OR_EMPTY' : 'CANONICAL_CONTRACT',
        title: `${mId} — ${matMeta?.name ?? mId}`,
        subtitle: `Grão contratual: [${contract.rowGrainKeys.join(', ')}] · ${matCells.length} célula(s) materializada(s), ${matBlockedEntries.length} lacuna(s) preservada(s)`,
        rowGrainKeys: contract.rowGrainKeys,
        columns,
        rows,
        totals: Object.keys(totals).length > 0 ? totals : undefined,
        status: canonicalStatus,
        emptyOrBlockReason:
          matCells.length === 0
            ? matBlockedEntries.map((e) => e.reason).join(' | ') ||
              `Nenhuma célula materializada para ${mId} neste recorte.`
            : null,
        provenanceSummary: {
          realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
          syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
          blockedCount: matBlockedEntries.length,
        },
      });

      // PROJECTION_1D view: 1D summary projection by indicator
      if (matCells.length > 0 && varCols.length > 0) {
        const proj1DCols: MatrixViewSpec['columns'] = [
          { key: 'variable', label: 'Indicador', role: 'DIMENSION' },
          { key: 'aggregate', label: 'Síntese Elementar Homogênea', role: 'MEASURE' },
        ];
        const proj1DRows: MatrixViewSpec['rows'] = varCols.map((v) => {
          const totCell = totals[v.id];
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
                reportKey: totCell?.reportKey ?? `K::${mId}::${mId}`,
              },
              aggregate: totCell ?? {
                cellKey: `${mId}::PROJ1D::${v.id}::EMPTY`,
                rowKey: v.id,
                colKey: 'aggregate',
                value: null,
                formattedValue: 'Sem agregado',
                unit: v.unit,
                dataNature: task.dataNature,
                epistemicState: 'INSUFICIENTE',
                operationalStatus: 'INSUFFICIENT',
                revoked: false,
                reportKey: `K::${mId}::${mId}`,
              },
            },
          };
        });
        matrixViews.push({
          viewId: `${task.taskId}::VIEW::${mId}::PROJ1D`,
          matrixId: mId,
          matrixName: matMeta?.name ?? mId,
          viewKind: 'PROJECTION_1D',
          title: `${mId} — Projeção 1D por Indicador`,
          subtitle: `Agregação elementar estritamente homogênea por unidade canônica`,
          rowGrainKeys: ['variable_id'],
          columns: proj1DCols,
          rows: proj1DRows,
          status: canonicalStatus,
          emptyOrBlockReason: null,
          provenanceSummary: {
            realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
            syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
            blockedCount: matBlockedEntries.length,
          },
        });
      }

      // PROJECTION_2D view: 2D cross-tabulation (Territory × Period) for primary indicator of this matrix
      const matPeriods = Array.from(new Set(matCells.map((c) => c.scopeBinding?.period ?? c.period))).sort();
      const matTerritories = Array.from(
        new Set(matCells.map((c) => c.scopeBinding?.territoryId ?? c.territory)),
      );
      if (matCells.length > 0 && varCols.length > 0 && (matPeriods.length >= 2 || matTerritories.length >= 2)) {
        const primaryVar = varCols[0]!;
        const proj2DCols: MatrixViewSpec['columns'] = [
          { key: 'territory', label: 'Território', role: 'DIMENSION' },
          ...matPeriods.map((p) => ({
            key: p,
            label: `${primaryVar.label} (${p})`,
            unit: primaryVar.unit,
            role: 'MEASURE' as const,
          })),
        ];
        const proj2DRows: MatrixViewSpec['rows'] = matTerritories.map((tId) => {
          const tCells = matCells.filter(
            (c) => (c.scopeBinding?.territoryId ?? c.territory) === tId && c.variable_id === primaryVar.id,
          );
          const tName = tCells[0]?.territory ?? tId;
          const rowCells: Record<string, MatrixViewCell> = {
            territory: {
              cellKey: `${mId}::PROJ2D::${tId}::LABEL`,
              rowKey: tId,
              colKey: 'territory',
              value: tName,
              formattedValue: tName,
              unit: '',
              dataNature: task.dataNature,
              epistemicState: 'OBSERVADO',
              operationalStatus: 'PASS',
              revoked: false,
              reportKey: tCells[0] ? `CELL::${tCells[0].cell_id}` : `K::${mId}::${mId}`,
            },
          };
          for (const p of matPeriods) {
            const c = tCells.find((cell) => (cell.scopeBinding?.period ?? cell.period) === p);
            rowCells[p] = c
              ? {
                  cellKey: c.cell_id,
                  rowKey: tId,
                  colKey: p,
                  value: c.value,
                  formattedValue: formatNumber(c.value, c.unit),
                  unit: c.unit,
                  dataNature: c.data_nature,
                  epistemicState: c.epistemic_state,
                  operationalStatus: c.operational_status,
                  revoked: Boolean(c.revoked),
                  reportKey: `CELL::${c.cell_id}`,
                }
              : {
                  cellKey: `${mId}::PROJ2D::${tId}::${p}::EMPTY`,
                  rowKey: tId,
                  colKey: p,
                  value: null,
                  formattedValue: 'Sem dado',
                  unit: primaryVar.unit,
                  dataNature: task.dataNature,
                  epistemicState: 'INSUFICIENTE',
                  operationalStatus: 'INSUFFICIENT',
                  revoked: false,
                  reportKey: `K::${mId}::${mId}`,
                };
          }
          return {
            rowKey: tId,
            rowLabel: tName,
            cells: rowCells,
          };
        });
        matrixViews.push({
          viewId: `${task.taskId}::VIEW::${mId}::PROJ2D`,
          matrixId: mId,
          matrixName: matMeta?.name ?? mId,
          viewKind: 'PROJECTION_2D',
          title: `${mId} — Projeção 2D (Território × Competência · ${primaryVar.label})`,
          subtitle: `Cruzamento bidimensional em unidade homogênea (${primaryVar.unit || 'adimensional'})`,
          rowGrainKeys: ['territory_id', 'period'],
          columns: proj2DCols,
          rows: proj2DRows,
          status: canonicalStatus,
          emptyOrBlockReason: null,
          provenanceSummary: {
            realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
            syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
            blockedCount: matBlockedEntries.length,
          },
        });
      }

      // Temporal comparison view when >= 2 periods exist for this matrix
      if (matPeriods.length >= 2) {
        const tempCols: MatrixViewSpec['columns'] = [
          { key: 'variable', label: 'Indicador', role: 'DIMENSION' },
          ...matPeriods.map((p) => ({ key: p, label: `Período ${p}`, role: 'MEASURE' as const })),
          { key: 'ABS_DIFF', label: `Δ (${matPeriods[matPeriods.length - 1]} − ${matPeriods[0]})`, role: 'DIFF' },
          { key: 'REL_DIFF', label: `Δ% (${matPeriods[matPeriods.length - 1]} vs ${matPeriods[0]})`, role: 'DIFF' },
        ];
        const tempRows: MatrixViewSpec['rows'] = varCols.map((v) => {
          const rowCells: Record<string, MatrixViewCell> = {};
          const firstCell = matCells.find(
            (c) => c.variable_id === v.id && (c.scopeBinding?.period ?? c.period) === matPeriods[0],
          );
          const lastCell = matCells.find(
            (c) =>
              c.variable_id === v.id &&
              (c.scopeBinding?.period ?? c.period) === matPeriods[matPeriods.length - 1],
          );
          rowCells.variable = {
            cellKey: `${mId}::TEMP::${v.id}::LABEL`,
            rowKey: v.id,
            colKey: 'variable',
            value: v.label,
            formattedValue: `${v.label}${v.unit ? ` (${v.unit})` : ''}`,
            unit: v.unit,
            dataNature: task.dataNature,
            epistemicState: 'OBSERVADO',
            operationalStatus: 'PASS',
            revoked: false,
            reportKey: firstCell ? `CELL::${firstCell.cell_id}` : `K::${mId}::${mId}`,
          };
          for (const p of matPeriods) {
            const pCell = matCells.find(
              (c) => c.variable_id === v.id && (c.scopeBinding?.period ?? c.period) === p,
            );
            rowCells[p] = pCell
              ? {
                  cellKey: pCell.cell_id,
                  rowKey: v.id,
                  colKey: p,
                  value: pCell.value,
                  formattedValue: formatNumber(pCell.value, pCell.unit),
                  unit: pCell.unit,
                  dataNature: pCell.data_nature,
                  epistemicState: pCell.epistemic_state,
                  operationalStatus: pCell.operational_status,
                  revoked: Boolean(pCell.revoked),
                  reportKey: `CELL::${pCell.cell_id}`,
                }
              : {
                  cellKey: `${mId}::TEMP::${v.id}::${p}::EMPTY`,
                  rowKey: v.id,
                  colKey: p,
                  value: null,
                  formattedValue: 'Sem dado',
                  unit: v.unit,
                  dataNature: task.dataNature,
                  epistemicState: 'INSUFICIENTE',
                  operationalStatus: 'INSUFFICIENT',
                  revoked: false,
                  reportKey: `K::${mId}::${mId}`,
                };
          }
          const absDiffRes = executeElementaryOperation({
            operation: 'ABS_DIFF',
            cells: [lastCell, firstCell].filter((c): c is MISUSDataCell => Boolean(c)),
            numeratorValue: typeof lastCell?.value === 'number' ? lastCell.value : undefined,
            denominatorValue: typeof firstCell?.value === 'number' ? firstCell.value : undefined,
            unit: v.unit,
          });
          const absKey = `PROJ::${mId}::ABS_DIFF::${v.id}`;
          rowCells.ABS_DIFF = {
            cellKey: absKey,
            rowKey: v.id,
            colKey: 'ABS_DIFF',
            value: absDiffRes.value,
            formattedValue: absDiffRes.formattedValue,
            unit: absDiffRes.unit,
            dataNature: task.dataNature,
            epistemicState: absDiffRes.epistemicState,
            operationalStatus: absDiffRes.status,
            revoked: false,
            missingOrBlockReason: absDiffRes.blockReason,
            reportKey: absKey,
          };

          const relDiffRes = executeElementaryOperation({
            operation: 'REL_DIFF',
            cells: [lastCell, firstCell].filter((c): c is MISUSDataCell => Boolean(c)),
            numeratorValue: typeof lastCell?.value === 'number' ? lastCell.value : undefined,
            denominatorValue: typeof firstCell?.value === 'number' ? firstCell.value : undefined,
            unit: v.unit,
          });
          const relKey = `PROJ::${mId}::REL_DIFF::${v.id}`;
          rowCells.REL_DIFF = {
            cellKey: relKey,
            rowKey: v.id,
            colKey: 'REL_DIFF',
            value: relDiffRes.value,
            formattedValue: relDiffRes.formattedValue,
            unit: '%',
            dataNature: task.dataNature,
            epistemicState: relDiffRes.epistemicState,
            operationalStatus: relDiffRes.status,
            revoked: false,
            missingOrBlockReason: relDiffRes.blockReason,
            reportKey: relKey,
          };

          const diffEntries: Array<[string, ReturnType<typeof executeElementaryOperation>, 'ABS_DIFF' | 'REL_DIFF']> = [
            [absKey, absDiffRes, 'ABS_DIFF'],
            [relKey, relDiffRes, 'REL_DIFF'],
          ];
          for (const [k, res, opId] of diffEntries) {
            const baseProj =
              cellReportsByKey[`PROJ::${mId}::MEAN::${v.id}`] ??
              cellReportsByKey[`PROJ::${mId}::SUM_ADDITIVE::${v.id}`];
            if (baseProj) {
              cellReportsByKey[k] = {
                ...baseProj,
                reportKey: k,
                valueAndSemantics: {
                  rawValue: res.value,
                  formattedValue: res.formattedValue,
                  unit: res.unit,
                  scale: opId === 'REL_DIFF' ? 'percentual' : 'diferença absoluta',
                  polarity: 0,
                  domain: 'R',
                  observationMask: 1,
                  valueDefinedMask: res.value !== null ? 1 : 0,
                  admissibilityMask: res.status === 'PASS' ? 1 : 0,
                  semanticInterpretation: `Variação temporal (${opId}) de ${v.label} entre ${matPeriods[0]} e ${matPeriods[matPeriods.length - 1]}: ${res.formattedValue}.`,
                },
                formulaAndCalculation: {
                  operationId: opId,
                  operationLabel: opId === 'ABS_DIFF' ? 'Diferença absoluta temporal' : 'Variação relativa temporal (%)',
                  methodId: opId,
                  symbolicFormula: res.symbolicFormula,
                  plainLanguageExplanation:
                    opId === 'ABS_DIFF'
                      ? 'Subtração direta entre o período final e o período inicial na mesma unidade.'
                      : 'Razão percentual da diferença absoluta sobre o valor do período inicial (exige denominador > 0).',
                  inputs: res.inputs,
                  stepByStepSubstitution: res.stepByStepSubstitution,
                  resultFormatted: res.formattedValue,
                },
              };
            }
          }

          return {
            rowKey: v.id,
            rowLabel: v.label,
            cells: rowCells,
          };
        });

        matrixViews.push({
          viewId: `${task.taskId}::VIEW::${mId}::TEMPORAL`,
          matrixId: mId,
          matrixName: matMeta?.name ?? mId,
          viewKind: 'TEMPORAL_COMPARISON',
          title: `${mId} — Comparação Temporal (${matPeriods.join(' ↔ ')})`,
          subtitle: `Evolução por competência com cálculo determinístico de Δ e Δ%`,
          rowGrainKeys: ['variable_id', 'period'],
          columns: tempCols,
          rows: tempRows,
          status: 'PASS',
          emptyOrBlockReason: null,
          provenanceSummary: {
            realCount: matCells.filter((c) => c.data_nature === 'REAL').length,
            syntheticCount: matCells.filter((c) => c.data_nature === 'SINTÉTICO').length,
            blockedCount: matBlockedEntries.length,
          },
        });
      }

      // Territorial comparison view when >= 2 territories exist for this matrix
      if (matTerritories.length >= 2) {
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
          const tCells = matCells.filter((c) => (c.scopeBinding?.territoryId ?? c.territory) === tId);
          const tName = tCells[0]?.territory ?? tId;
          const rowCells: Record<string, MatrixViewCell> = {
            territory: {
              cellKey: `${mId}::TERR::${tId}::LABEL`,
              rowKey: tId,
              colKey: 'territory',
              value: tName,
              formattedValue: tName,
              unit: '',
              dataNature: task.dataNature,
              epistemicState: 'OBSERVADO',
              operationalStatus: 'PASS',
              revoked: false,
              reportKey: tCells[0] ? `CELL::${tCells[0].cell_id}` : `K::${mId}::${mId}`,
            },
          };
          for (const v of varCols) {
            const c = tCells.find((cell) => cell.variable_id === v.id);
            rowCells[v.id] = c
              ? {
                  cellKey: c.cell_id,
                  rowKey: tId,
                  colKey: v.id,
                  value: c.value,
                  formattedValue: formatNumber(c.value, c.unit),
                  unit: c.unit,
                  dataNature: c.data_nature,
                  epistemicState: c.epistemic_state,
                  operationalStatus: c.operational_status,
                  revoked: Boolean(c.revoked),
                  reportKey: `CELL::${c.cell_id}`,
                }
              : {
                  cellKey: `${mId}::TERR::${tId}::${v.id}::EMPTY`,
                  rowKey: tId,
                  colKey: v.id,
                  value: null,
                  formattedValue: 'Sem dado',
                  unit: v.unit,
                  dataNature: task.dataNature,
                  epistemicState: 'INSUFICIENTE',
                  operationalStatus: 'INSUFFICIENT',
                  revoked: false,
                  reportKey: `K::${mId}::${mId}`,
                };
          }
          return {
            rowKey: tId,
            rowLabel: tName,
            cells: rowCells,
          };
        });

        matrixViews.push({
          viewId: `${task.taskId}::VIEW::${mId}::TERRITORIAL`,
          matrixId: mId,
          matrixName: matMeta?.name ?? mId,
          viewKind: 'TERRITORIAL_COMPARISON',
          title: `${mId} — Comparação Multiterritorial (${matTerritories.length} territórios)`,
          subtitle: `Matriz comparativa por território preservando grão e unidades originais`,
          rowGrainKeys: ['territory_id', 'variable_id'],
          columns: terrCols,
          rows: terrRows,
          status: 'PASS',
          emptyOrBlockReason: null,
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
      views.push({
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
      });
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
   * Resolves a CellAnalysisReportRecord by reportKey for a given task (including on-demand K::MIxx::MIyy or FIELD::... lookup).
   */
  public getCellAnalysisReport(taskId: string, reportKey: string): CellAnalysisReportRecord {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Tarefa '${taskId}' não encontrada.`);
    }
    const decodedKey = decodeURIComponent(reportKey).trim();
    const existing = task.cellReportsByKey?.[decodedKey];
    if (existing) {
      return existing;
    }

    // On-demand resolution for any of the 400 positions K::MIxx::MIyy (or K::MIxx->MIyy) in the 20×20 Metamatrix K
    if (decodedKey.startsWith('K::')) {
      const normalizedK = decodedKey.replace('->', '::');
      const parts = normalizedK.split('::');
      const fromM = parts[1] ?? '';
      const toM = parts[2] ?? '';
      if (isValidMatrixId(fromM) && isValidMatrixId(toM)) {
        const resolved = resolveMetamatrixCell(fromM, toM);
        const fromCells = task.cells.filter((c) => c.matrix_id === fromM);
        const toCells = task.cells.filter((c) => c.matrix_id === toM);
        const crossing = executeDirectedCrossing({
          fromMatrix: fromM,
          toMatrix: toM,
          leftCells: fromCells,
          rightCells: toCells,
          strictFactualMode: true,
          verifyScopeReceipt: verifyCellScopeReceipt,
          bridgeWeights: task.selection?.bridgeWeights,
          allowPeriodBridge: task.selection?.allowPeriodBridge,
          allowTerritoryBridge: task.selection?.allowTerritoryBridge,
        });
        const fromMeta = MATRICES_MI.find((m) => m.id === fromM);
        const toMeta = MATRICES_MI.find((m) => m.id === toM);
        const onDemandK: CellAnalysisReportRecord = {
          reportKey: decodedKey,
          taskId: task.taskId,
          targetKind: 'K_POSITION',
          identification: {
            matrixId: fromM,
            matrixName: `${fromM} (${fromMeta?.name ?? fromM}) → ${toM} (${toMeta?.name ?? toM})`,
            fieldId: resolved.gridCell.contractId ?? `${fromM}_${toM}`,
            fieldLabel: `Posição K[${fromM}, ${toM}] (${resolved.gridCell.status})`,
            rowKey: fromM,
            colKey: toM,
            territoryId: task.territoryRef?.territory_id ?? task.territory,
            territoryName: task.territory,
            period: task.period,
            grain: 'METAMATRIZ_K_20X20',
            stratum: 'GERAL',
            version: 1,
          },
          valueAndSemantics: {
            rawValue: crossing.compatR.compatValue,
            formattedValue:
              crossing.compatR.compatValue === 1
                ? `Compat_r = 1 (${crossing.compatR.compatibleJoinPairsJr} par(es))`
                : `Bloqueado (Compat_r = 0 · ${resolved.gridCell.status})`,
            unit: 'booleano {0,1}',
            scale: 'binária conjuntiva',
            polarity: 1,
            domain: '{0, 1}',
            observationMask: 1,
            valueDefinedMask: 1,
            admissibilityMask: crossing.compatR.compatValue,
            semanticInterpretation: `${resolved.gridCell.description} Status: ${resolved.gridCell.status} (executável=${resolved.gridCell.executable}, diagonal≠I=${!resolved.gridCell.diagonalIsIdentity}).`,
          },
          originAndProvenance: {
            dataNature: task.dataNature,
            originLabel: task.provenance.originLabel,
            epistemicState: crossing.compatR.compatValue === 1 ? 'CALCULADO' : 'INSUFICIENTE',
            operationalStatus: crossing.status,
            satyaOperationalStatus: task.satyaOperationalStatus,
            provenance24: task.provenance,
            datasetId: null,
            sourceId: 'ED10_METAMATRIX_ENGINE',
            accessId: task.accessRecords[0]?.accessId ?? null,
            sourceUrl: null,
            sha256: null,
            retrievedAt: task.createdAt,
            scopeReceiptSha256: null,
            lineageIds: [],
          },
          formulaAndCalculation: {
            operationId: null,
            operationLabel: `Verificação Fatorada Compat_r(${fromM}, ${toM})`,
            methodId: 'COMPAT_R_CONJUNCTION_K01_K08',
            symbolicFormula: 'Compat_r(a, b) = ⋀_{k ∈ K01..K08} pass_k(a, b)',
            plainLanguageExplanation:
              'Avaliação conjuntiva dos 8 fatores de compatibilidade relacional dirigida K01–K08.',
            inputs: crossing.compatR.factors.map((f) => ({
              symbol: f.factorId,
              label: f.name,
              value: f.pass,
              unit: 'booleano',
              sourceRef: f.witness,
            })),
            stepByStepSubstitution: crossing.compatR.factors
              .map((f) => `${f.factorId}=${f.pass} (${f.witness})`)
              .join(' ∧ '),
            resultFormatted: `Compat_r(${fromM}→${toM}) = ${crossing.compatR.compatValue}`,
          },
          metamatrixAndCrossings: {
            matrixPositionInK: `Célula K[${fromM}, ${toM}] (${resolved.gridCell.status})`,
            relatedContracts: resolved.gridCell.contractId ? [resolved.gridCell.contractId] : [],
            compatR: crossing.compatR,
            joinCardinality: crossing.joinAnalysis?.cardinality ?? 'N/A',
            hyperedges: crossing.hyperedges.map((h) => h.id as HyperedgeId),
          },
          qualityAndBlocks: {
            missingnessClass: fromCells.length === 0 || toCells.length === 0 ? 'SEM_CELULAS_EM_PONTA' : 'AVALIADO',
            missingOrBlockReason: crossing.blockers[0] ?? null,
            qualityGatesPassed: crossing.compatR.compatValue === 1 ? ['K01..K08_ALL_PASS'] : [],
            blockers: crossing.blockers,
            recommendedAction:
              crossing.blockers.length > 0
                ? 'Verifique a presença de contrato dirigido K01, chaves relacionais K02 e metadados K04–K08.'
                : null,
            recommendedDatasetIds: [],
          },
          revocationAndDependencies: {
            nodeId: `MAT-${task.taskId}-${fromM}`,
            revoked: false,
            revocationReason: null,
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
        if (task.cellReportsByKey) {
          task.cellReportsByKey[decodedKey] = onDemandK;
        }
        return onDemandK;
      }
    }

    // On-demand resolution for catalog fields (FIELD::...)
    if (decodedKey.startsWith('FIELD::')) {
      const canonicalFieldKey = decodedKey.slice('FIELD::'.length);
      const fieldDesc = buildAnalysisFieldCatalog().find(
        (f) => f.canonicalKey === canonicalFieldKey || `${f.matrixId}::${f.fieldId}` === canonicalFieldKey,
      );
      if (fieldDesc) {
        return {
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
            revoked: false,
            revocationReason: null,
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
      }
    }

    throw new Error(
      `Relatório de análise por célula não encontrado para a chave '${decodedKey}' na tarefa '${taskId}'.`,
    );
  }
}

export const metaMatrixOrchestrator = new MetaMatrixOrchestrator();
