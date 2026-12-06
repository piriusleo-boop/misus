/**
 * MISUS — MatrixBuilder (ED09), MetaMatrixEngine (ED10), Task Orchestrator, & ReportAssembler (ED16)
 * Orchestrates explicit user-triggered analyses across MI01–MI20, 20x20 directed Metamatrix K,
 * hyperedges H, SATYA verification, and static exports (Markdown, CSV, JSON, print-HTML)
 * preserving non-removable provenance badges and mandatory SUS disclaimers.
 */
import type {
  AccessRecord,
  AnalysisPurpose,
  AnalysisTaskRecord,
  AnalyticalModuleId,
  ClaimRecord,
  CoverageBreakdown,
  DataAccessMode,
  DataNature,
  DependencyEdge,
  DependencyGraph,
  DependencyNode,
  EngineInputBinding,
  EpistemicState,
  EvidenceRecord,
  ExecutionMode,
  FormulaExplanation,
  GeminiProposalBundle,
  MISUSDataCell,
  MatrixId,
  OECDCompositeInput,
  OECDCompositeResult,
  PeriodNormalization,
  RequiredCellSpec,
  ScenarioEvaluationResult,
  ScenarioPlanSpec,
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
  validateMISUSDataCell,
} from '../../shared/contracts/misus.ts';
import {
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
import { normalizePeriodInterval } from '../data/RequirementPlanner.ts';
import { territoryCatalog } from '../data/TerritoryCatalogEngine.ts';
import { sha256Canonical } from '../data/TransformationEngine.ts';
import { computeOECDComposite } from '../indicators/OECDCompositeEngine.ts';
import {
  evaluateEconomicSUS,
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
  executeDirectedCrossing,
  type DirectedCrossingInput,
} from './MetaMatrixEngine.ts';
import { evaluateModeIsolation, planSelectiveExecution } from './SelectiveExecutionPlanner.ts';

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
      const cellParents = cell.lineage_ids.filter((id) => accessIds.has(id));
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

    // Generate synthetic cells ONLY in SINTÉTICO or HÍBRIDO mode (NEVER in REAL mode!)
    let syntheticCells: MISUSDataCell[] = [];
    let syntheticRun: SyntheticRun | undefined;
    let syntheticFallbackBlocked = false;

    if (params.mode === 'REAL') {
      if (realCells.length === 0 || executionPlan.blockedModuleIds.length > 0) {
        syntheticFallbackBlocked = true;
      }
    } else if (Array.isArray(params.preResolvedSyntheticCells)) {
      // Key-level resolved synthetic cells provided by AutoDataOrchestrator (never overwriting real keys)
      syntheticCells = params.preResolvedSyntheticCells.filter((c) => c.data_nature === 'SINTÉTICO');
    } else {
      // Legacy caller fallback: scope synthetic generation strictly to matrices not already covered by realCells
      const realCoveredMatrices = new Set(realCells.map((c) => c.matrix_id));
      const matricesNeedingSynthetic =
        params.mode === 'SINTÉTICO'
          ? targetMatrices
          : targetMatrices.filter((m) => !realCoveredMatrices.has(m));

      if (matricesNeedingSynthetic.length > 0) {
        const synResult = syntheticDataEngine.generateSyntheticCells({
          territory: params.territory,
          period: params.period,
          seed,
          method: 'PARAMETRIC_MONTE_CARLO',
          whyNotReal:
            params.mode === 'SINTÉTICO'
              ? 'Modo SINTÉTICO selecionado expressamente pelo usuário para simulação controlada.'
              : params.hybridAuthorizationReason ||
                'Modo HÍBRIDO explicitamente autorizado pelo usuário para complementar matrizes sem microdados primários do SUS.',
          realSourceAttempted: accessRecords[0]?.sourceName ?? 'Execução Local sem Consulta Externa Automática',
          realAccessStatus: accessRecords[0]?.accessLevel ?? 'INDIRECT',
          targetMatrices: matricesNeedingSynthetic,
        });
        syntheticCells = synResult.cells;
        syntheticRun = synResult.run;
      }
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

    // 3. Selective execution of ONLY in-scope modules (NC20, D13 — demo fixtures restricted to allowDemoFixture)
    const formulas: FormulaExplanation[] = [];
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
        scenarios = evaluateScenariosPlans({
          plans: params.scenarioPlans,
          omega0Only: Boolean(params.omega0Only),
          dataNature,
          seed,
          useIsolatedDemoFixture: !hasUserPlans && allowDemoFixture,
          parentProvenances: allCellProvenances.length > 0 ? allCellProvenances : undefined,
        });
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
        econ = evaluateEconomicSUS(econArgs);
        formulas.push(...econ.formulas);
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
        detCheck = reconcileDeterminant(mat);
        formulas.push(detCheck.explanation);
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
        ternaryCheck = evaluateTernaryBounds(vec);
        formulas.push(ternaryCheck.explanation);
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
        oecdResult = computeOECDComposite(oecdInput);
        formulas.push(...oecdResult.formulas);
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
        : `Nenhuma célula disponível em modo REAL estrito (${taskId}); fallback sintético bloqueado por NC05.`,
    };
    accessRecords.push(localArtifactAccess);

    // 5. Build ONLY claims corresponding to executed modules (or explicit REAL insufficiency claim)
    const claims: ClaimRecord[] = [];
    const draftEvidences: EvidenceRecord[] = [];
    const primaryAccessForEv1 =
      dataNature === 'REAL' && accessRecords[0].accessLevel !== 'ACCESS_FAILED'
        ? accessRecords[0]
        : localArtifactAccess;

    if (!hasExecutableData && params.mode === 'REAL') {
      claims.push({
        claimId: `CLM-${taskId}-01`,
        statement: `Recorte ${params.territory} (${params.period}) em modo REAL estrito sem dados primários verificados; execução fail-closed sem fallback sintético (NC05).`,
        category: 'DECLARATIVO',
        matrixId: 'MI01',
        period: params.period,
        epistemicState: 'INSUFICIENTE',
        operationalStatus: 'INSUFFICIENT',
        satyaOperationalStatus: 'ACESSO_INDISPONÍVEL',
        dataNature: 'REAL',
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
        scope: `METAMATRIZ:${params.territory}:MI01`,
        period: params.period,
        context: `Modo REAL estrito bloqueou fallback sintético para ${taskId}.`,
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

    // Build decision-oriented structural summaries (§11.2, §11.3)
    const coverageEntries = params.coverageBreakdown?.entries ?? [];
    const matrixSummaries: TaskMatrixSummary[] = targetMatrices.map((mId) => {
      const matMeta = MATRICES_MI.find((m) => m.id === mId);
      const matCells = allCells.filter((c) => c.matrix_id === mId);
      const matSpecs = (params.requiredCellSpecs ?? []).filter((s) => s.matrix_id === mId);
      const matEntries = coverageEntries.filter((e) => e.matrix_id === mId);
      const obsCells = matCells.filter((c) => c.data_nature === 'REAL');
      const synCells = matCells.filter((c) => c.data_nature === 'SINTÉTICO');
      const blockedEntries = matEntries.filter((e) => e.bucket === 'Q_BLOCK');
      const requiredCount = Math.max(matSpecs.length, matEntries.length, matCells.length);

      let status: TaskMatrixSummary['status'] = 'NOT_EVALUATED';
      if (obsCells.length > 0 && blockedEntries.length === 0 && synCells.length === 0) {
        status = 'OBSERVED';
      } else if (obsCells.length > 0 || synCells.length > 0) {
        status = blockedEntries.length > 0 ? 'PARTIAL' : synCells.length > 0 && obsCells.length === 0 ? 'SYNTHETIC' : 'PARTIAL';
      } else if (blockedEntries.length > 0 || params.mode === 'REAL') {
        status = 'INSUFFICIENT';
      }

      const headlineFindings = matCells.map(
        (c) =>
          `${c.variable_name}: ${c.value ?? 'sem dado'}${c.unit ? ` ${c.unit}` : ''} (${c.data_nature === 'REAL' ? 'observado oficial' : 'estimado sintético'})`,
      );
      const blockReasons = blockedEntries
        .map((e) => e.reason)
        .filter((r): r is string => Boolean(r));

      return {
        matrixId: mId as MatrixId,
        matrixName: matMeta?.name ?? mId,
        status,
        observedCount: obsCells.length,
        syntheticCount: synCells.length,
        blockedCount: blockedEntries.length,
        missingCount: blockedEntries.length,
        requiredCount,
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
        const spec = (params.requiredCellSpecs ?? []).find(
          (s) => s.matrix_id === e.matrix_id && s.variable_id === e.variable_id,
        );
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

    const relationships: TaskRelationshipSummary[] = [];
    for (let i = 0; i < targetMatrices.length - 1; i++) {
      const fromM = targetMatrices[i] as MatrixId;
      const toM = targetMatrices[i + 1] as MatrixId;
      const fromCells = allCells.filter((c) => c.matrix_id === fromM && !c.revoked);
      const toCells = allCells.filter((c) => c.matrix_id === toM && !c.revoked);
      if (fromCells.length > 0 && toCells.length > 0) {
        const sameScope = fromCells.some((fc) =>
          toCells.some((tc) => fc.territory === tc.territory && fc.period === tc.period),
        );
        const summaryText = sameScope
          ? `Indicadores verificados compartilham mesmo território (${params.territory}) e competência (${params.period}).`
          : 'Divergência de território ou competência entre as dimensões.';
        relationships.push({
          fromMatrix: fromM,
          toMatrix: toM,
          status: sameScope ? 'COMPATIVEL' : 'BLOQUEADA',
          summary: summaryText,
          reason: summaryText,
          blockers: sameScope ? [] : ['Incompatibilidade de escopo territorial ou temporal entre as matrizes.'],
        });
      } else {
        const summaryText =
          'A relação entre as dimensões aguarda dados completos em ambas as dimensões para verificação no recorte.';
        relationships.push({
          fromMatrix: fromM,
          toMatrix: toM,
          status: 'SEM_DADOS',
          summary: summaryText,
          reason: summaryText,
          blockers: ['Ausência de células resolvidas em uma ou ambas as dimensões no recorte.'],
        });
      }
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
    const covReal = params.coverageBreakdown?.cobertura_real_pct ?? isolationReport.realRatioPct;
    const covSynth = params.coverageBreakdown?.cobertura_sintetica_pct ?? isolationReport.syntheticRatioPct;
    const covGap =
      params.coverageBreakdown?.lacunas_pct ??
      (allCells.length === 0 ? 100 : Math.max(0, Number((100 - covReal - covSynth).toFixed(2))));

    const formatValHuman = (v: number | string | null): string =>
      typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? 'sem dado');

    const observedFindingsLine =
      realCellsList.length > 0
        ? `Indicadores observados em fontes oficiais (${realCellsList.length}): ${realCellsList
            .map((c) => `${c.variable_name} = ${formatValHuman(c.value)} ${c.unit}`)
            .join('; ')}.`
        : 'Nenhum indicador primário observado em fonte oficial foi obtido para as chaves deste recorte.';

    const syntheticFindingsLine =
      synthCellsList.length > 0
        ? `Estimativas simuladas rotuladas e segregadas de dados observados (${synthCellsList.length}): ${synthCellsList
            .map((c) => `${c.variable_name} = ${formatValHuman(c.value)} ${c.unit}`)
            .join('; ')}.`
        : isolationReport.syntheticFallbackBlocked
          ? 'Estimativas simuladas bloqueadas pela política de uso exclusivo de dados reais (nenhuma simulação foi gerada para preencher lacunas).'
          : 'Nenhuma estimativa simulada gerada neste recorte.';

    const hasCompatibleRel = relationships.some((r) => r.status === 'COMPATIVEL');
    const hasPendingRel = relationships.some((r) => r.status !== 'COMPATIVEL');
    const relationshipsLine =
      relationships.length > 0
        ? hasCompatibleRel && !hasPendingRel
          ? 'Todas as conexões avaliadas entre as dimensões em escopo são compatíveis no mesmo território e competência.'
          : hasCompatibleRel && hasPendingRel
            ? 'Conexões entre dimensões com dados preenchidos são compatíveis no mesmo território e competência; as demais conexões aguardam dados completos no recorte.'
            : 'As conexões entre as dimensões em escopo aguardam preenchimento de dados em ambas as pontas para verificação.'
        : 'Nenhuma relação adicional entre dimensões avaliada neste recorte.';

    const comparisonsLine = oecdResult
      ? `Indicador composto calculado para ${oecdResult.scores.length} unidade(s) comparativa(s).`
      : 'Análise realizada para um único recorte territorial e período, sem fabricação de unidades comparativas ou séries artificiais.';

    const gapsLine =
      dataGaps.length > 0
        ? `${dataGaps.length} indicador(es) planejado(s) permaneceram como lacuna explícita sem preenchimento (${covGap}% das chaves requeridas): ${dataGaps
            .slice(0, 5)
            .map((g) => `${g.variableName}`)
            .join(', ')}.`
        : `Coleta concluída com ${covReal}% de cobertura real oficial, ${covSynth}% de cobertura simulada controlada e ${covGap}% de lacunas.`;

    const scenariosLine =
      scenarios.length > 0
        ? (() => {
            const admissiblePlans = scenarios.filter((s) => s.admissible).map((s) => `Plano ${s.planId}`);
            const paretoPlans = scenarios.filter((s) => s.paretoEfficient).map((s) => `Plano ${s.planId}`);
            const vetoedPlans = scenarios.filter((s) => !s.admissible).map((s) => `Plano ${s.planId}`);
            return ` Alternativas analisadas: ${admissiblePlans.length > 0 ? `alternativas viáveis (${admissiblePlans.join(', ')})` : 'nenhuma alternativa sem restrições'}; ${paretoPlans.length > 0 ? `melhores combinações de equilíbrio entre resultados (${paretoPlans.join(', ')})` : 'sem combinação dominante destacada'}${vetoedPlans.length > 0 ? `; alternativas com impedimento obrigatório (${vetoedPlans.join(', ')})` : ''}.`;
          })()
        : '';

    const summaryLines: string[] = [
      `1. Recorte analisado: ${territoryMetaLabel} no período ${params.period}, com base em ${originDescriptionByNature[dataNature]} (${covReal}% cobertura real oficial, ${covSynth}% cobertura simulada controlada e ${covGap}% lacunas não preenchidas).`,
      `2. Achados factuais por dimensão: ${observedFindingsLine} ${syntheticFindingsLine}`,
      `3. Relações verificadas entre dimensões: ${relationshipsLine}`,
      `4. Comparações temporais e territoriais: ${comparisonsLine}${scenariosLine}`,
      `5. Lacunas e bloqueios epistêmicos: ${gapsLine}`,
      '6. Implicações para decisão e revisão humana: resultado exclusivo para apoio técnico e analítico, com liberação externa automática bloqueada; exige revisão humana qualificada e validação nas fontes primárias oficiais antes de qualquer deliberação institucional, clínica ou orçamentária.',
      MANDATORY_SUS_DISCLAIMER,
    ];
    const deterministicSummary = summaryLines.join('\n');

    // Add relationship counts to ground truth via formulas/counts or extractGroundTruthSnapshot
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
      coverageBreakdown: params.coverageBreakdown,
      formulas,
      targetMatrices,
      evidencesCount: evidences.length,
      claimsCount: claims.length,
    });

    const compactFacts =
      allCells.length > 0
        ? allCells
            .slice(0, 4)
            .map((c) => `${c.variable_name}: ${c.value ?? 'sem dado'}${c.unit ? ` ${c.unit}` : ''}`)
            .join('; ')
        : 'nenhum indicador numérico calculado para este recorte';

    const aiSynthesis = await tokenBudgetManager.generateGovernedSynthesis({
      taskId,
      operation: `TASK_SYNTHESIS_${route.id}`,
      prompt: `Resuma em português claro (até 5 frases), sem códigos internos, a análise "${params.question}" em ${params.territory} (${params.period}). Origem: ${originDescriptionByNature[dataNature]}. Indicadores apurados: ${compactFacts}. Use só esses dados, recomende revisão humana e inclua o aviso DADOS NÃO OFICIAIS DO SUS.`,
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

    const taskEpistemicState: EpistemicState =
      !hasExecutableData && params.mode === 'REAL'
        ? 'INSUFICIENTE'
        : dataNature === 'REAL'
          ? 'CALCULADO'
          : 'ESTIMADO';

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
              'Modo REAL estrito sem microdados primários acessados; nenhum dado sintético foi gerado (fail-closed NC05).',
            realSourceAttempted: accessRecords[0]?.sourceName ?? 'Execução Local sem Consulta Externa Automática',
            realAccessStatus: accessRecords[0]?.accessLevel ?? 'ACCESS_FAILED',
            realAccessTimestamp: createdAt,
            generationOrImputationMethod: 'Bloqueio fail-closed sem geração sintética',
            methodReference: 'SATYA 2.0 / MISUS-DATA NC05',
            parametersAndSeed: 'N/A (nenhum PRNG executado)',
            modelAssumptions: 'Isolamento estrito entre dados reais e sintéticos.',
            missingnessMechanism: 'UNASSESSED' as const,
            uncertaintyAndInterval: 'Indisponível (acesso real ausente)',
            imputationRatioPct: 0,
            syntheticRatioPct: 0,
            sensitivitySummary: 'Não executada por ausência de dados reais primários.',
            epistemicState: taskEpistemicState,
            operationalStatus: satyaReport.overallStatus,
            versionAndTimestamp: `REAL-BLOCKED-1.0 @ ${createdAt}`,
            lineagePath: ['REAL_STRICT_ATTEMPT', 'FAIL_CLOSED_NO_FALLBACK'],
            allowedUses: ['Diagnóstico de lacuna de acesso a fontes reais'],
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
      territoryRef: params.territoryRef,
      resolvedPeriod: params.resolvedPeriod,
      coverageBreakdown: params.coverageBreakdown,
      requiredCellSpecs: params.requiredCellSpecs,
      engineBindings: params.engineBindings,
      syncReport: params.syncReport,
      geminiDiscovery: params.geminiDiscovery,
      matrixSummaries,
      relationships,
      comparisons,
      dataGaps,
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
            `- **Cobertura por Chave Lógica:** ${task.coverageBreakdown.real_keys_count} de ${task.coverageBreakdown.total_required_keys} itens com informações oficiais (${task.coverageBreakdown.cobertura_real_pct}%), ${task.coverageBreakdown.synthetic_keys_count} com informações simuladas (${task.coverageBreakdown.cobertura_sintetica_pct}%) e ${task.coverageBreakdown.blocked_keys_count} lacunas sem preenchimento (${task.coverageBreakdown.lacunas_pct}%).`,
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
}

export const metaMatrixOrchestrator = new MetaMatrixOrchestrator();
