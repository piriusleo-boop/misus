/**
 * MISUS — Full-Stack Express + Vite Server (Port 3000)
 * Governed by SATYA IA / SATYA 2.0 Sovereign Kernel.
 * STRICT RULE: Zero automatic analyses, external fetches, or Gemini calls on startup or GET requests.
 */
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  AXIOMS_AX,
  CANDIDATE_INSTITUTIONS,
  CANDIDATE_SUS_SOURCES,
  DATA_COMPONENTS_ED,
  DEFAULT_SCENARIO_PLANS,
  HYPEREDGES_H,
  INTERFACE_CONTRACTS_K,
  LVCRETIVS_CONTROLS,
  MAPP_RUBRIC_ITEMS,
  MATRICES_MI,
  NAYA_PRINCIPLES,
  NAYA_PROTOCOL_NOTE,
  OCDE_AGGREGATION_CATALOG,
  OCDE_CAVEATS_D,
  OCDE_IMPUTATION_CATALOG,
  OCDE_STEPS,
  OCDE_WEIGHTING_CATALOG,
  PROFILES_MIS,
  ROUTES_METAMATRIX,
  SECTOR_METHODS_SUMMARY,
  SELF_INSTRUCTIONAL_GLOSSARY,
  TRANSFORMATION_ROUTINES_TR,
} from './shared/registry/catalogs.ts';
import type { AnalysisPurpose, AnalysisSelectionV1, MISUSDataCell, OECDCompositeInput, TernaryValue } from './shared/contracts/misus.ts';
import {
  normalizeAnalysisMode,
  normalizeAnalysisPolicy,
  validateMISUSDataCell,
} from './shared/contracts/misus.ts';
import {
  auditGeneratedSynthesis,
  buildGroundTruthFromTask,
} from './server/ai/SynthesisAuditor.ts';
import { tokenBudgetManager, type AllowedGeminiModel } from './server/ai/TokenBudgetManager.ts';
import { geminiAutomationAgent } from './server/ai/GeminiAutomationAgent.ts';
import { corpusReader } from './server/corpus/CorpusReader.ts';
import { autoDataOrchestrator } from './server/data/AutoDataOrchestrator.ts';
import {
  ED_ARCHITECTURE_BINDINGS,
  evaluateScenarioPortfolio,
  evaluateScenariosPlans,
  freshnessPolicy,
  getIsolatedDemoScenarioFixture,
  misusDataStore,
  ScenarioFixtureIsolationError,
  sourceResolver,
  syntheticDataEngine,
  transformationEngine,
} from './server/data/MISUSDataEngine.ts';
import { officialDatasetConnectors } from './server/data/OfficialDatasetConnectors.ts';
import { serverScopeReceiptVerifier } from './server/data/RequirementPlanner.ts';
import { territoryCatalog } from './server/data/TerritoryCatalogEngine.ts';
import { computeOECDComposite } from './server/indicators/OECDCompositeEngine.ts';
import { ExportBlockedError, metaMatrixOrchestrator } from './server/matrices/MetaMatrixOrchestrator.ts';
import {
  auditCatalogIntegrity,
  buildTypedMatrixInstance,
  getAllMatrixContracts,
  getAllProfileContracts,
  validateProfileContract,
} from './server/matrices/MatrixContractEngine.ts';
import {
  buildMetamatrixGrid20x20,
  evaluateHyperedge,
} from './server/matrices/MetaMatrixEngine.ts';
import {
  buildAnalysisCatalogBundle,
  buildAnalysisPlanPreview,
  getAnalysisFacetPage,
  planSelectiveExecution,
} from './server/matrices/SelectiveExecutionPlanner.ts';
import {
  analyzeLinearSystemConsistency,
  analyzeRelationalJoin,
  combinationsExact,
  composeMatricesBoolean,
  evaluateBayesPosterior,
  evaluateDescriptiveStats,
  evaluateDomainSafeScalar,
  evaluateEconomicSUS,
  evaluateGeometricSeries,
  evaluateInformationMetrics,
  evaluateIntervalMinimax,
  evaluateMarkovReachability,
  evaluateSelectiveFailureControl,
  evaluateTernaryBounds,
  evaluateZeroErrorUpperBoundF19,
  F01_F23_MATHEMATICAL_CATALOG,
  intervalOp,
  multiplyMatricesArithmetic,
  numericalCalculusSuite,
  reconcileDeterminant,
  verifyFarkasInfeasibilityCertificate,
} from './server/methods/MathematicalKernel.ts';
import {
  executeScientificMethod,
  getScientificMethodCatalog,
  routeScientificMethods,
} from './server/methods/ScientificMethodsEngine.ts';
import { satyaKernel } from './server/satya/SATYAKernel.ts';
import {
  antiReplayRegistry,
  blockedGovernanceBypassCount,
  parseOptionalStrictBoolean,
  parseOptionalStrictFiniteNumber,
  parseOptionalStrictSafeInteger,
  parseStrictQueryNonNegativeInt,
  parseStrictSafeInteger,
  REPORT_HTML_CSP,
  satyaUniversalHttpGate,
} from './server/security/SecurityHardening.ts';
import { acceptanceClosureEngine } from './server/audit/AcceptanceClosureEngine.ts';
import { crossAuditEngine } from './server/audit/CrossAuditEngine.ts';
import { runFullVerificationSuite } from './server/tests/TestSuiteRunner.ts';

export function createMisusApiApp(): express.Express {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  // Universal SATYA HTTP Gate across ALL routes (NC18, §32–§33):
  // locks release_global=false, rejects prototype pollution/bypass keys (403), enforces anti-replay nonces (409).
  app.use(satyaUniversalHttpGate);

  // Security & governance hardening status (read-only)
  app.get('/api/security/status', (_req, res) => {
    res.json({
      nc18Implemented: true,
      universalHttpGateActive: true,
      satyaActive: true as const,
      releaseGlobal: false as const,
      csvFormulaInjectionGuarded: true,
      xssHtmlEscapingGuarded: true,
      ssrfAllowlistHardened: true,
      antiCoercionEnabled: true,
      antiReplayActive: true,
      replayNoncesTracked: antiReplayRegistry.getTrackedCount(),
      blockedBypassAttemptsCount: blockedGovernanceBypassCount,
      blockedReplayAttemptsCount: antiReplayRegistry.blockedReplayCount,
    });
  });

  // 1. Read-only system health & governance status (NO auto-execution!)
  app.get('/api/health', (_req, res) => {
    const usage = tokenBudgetManager.getState();
    const corpus = corpusReader.getCachedReport();
    const receipts = corpusReader.getReceiptBundle();
    res.json({
      app: 'MISUS — Matriz Institucional do SUS',
      status: 'READY_AWAITING_USER_COMMAND',
      autoExecutionDisabled: true,
      satyaActive: satyaKernel.policy.satyaActive,
      releaseGlobal: satyaKernel.policy.releaseGlobal,
      kernelVersion: satyaKernel.policy.kernelVersion,
      corpusImported: Boolean(corpus),
      corpusFilesCount: corpus?.totalFiles ?? 0,
      corpusSnapshotHash: receipts.ingestionReceipt?.corpusSnapshotHash ?? null,
      corpusReceiptsVerified: receipts.verifiedForGovernance,
      tasksExecutedCount: metaMatrixOrchestrator.listTasks().length,
      demoModeActive: usage.demoModeActive,
      geminiConfigured: usage.geminiConfigured,
      freshnessMaxAgeDays: freshnessPolicy.maxAgeDays,
    });
  });

  // Static authoritative registries (read-only metadata, zero computation/fetch)
  app.get('/api/catalogs', (_req, res) => {
    res.json({
      axioms: AXIOMS_AX,
      matrices: MATRICES_MI,
      profiles: PROFILES_MIS,
      routes: ROUTES_METAMATRIX,
      contractsK: INTERFACE_CONTRACTS_K,
      hyperedgesH: HYPEREDGES_H,
      dataComponentsED: DATA_COMPONENTS_ED,
      transformationRoutinesTR: TRANSFORMATION_ROUTINES_TR,
      lvcretivs: LVCRETIVS_CONTROLS,
      naya: { principles: NAYA_PRINCIPLES, note: NAYA_PROTOCOL_NOTE },
      ocde: {
        steps: OCDE_STEPS,
        imputation: OCDE_IMPUTATION_CATALOG,
        weighting: OCDE_WEIGHTING_CATALOG,
        aggregation: OCDE_AGGREGATION_CATALOG,
        caveats: OCDE_CAVEATS_D,
      },
      mapp: MAPP_RUBRIC_ITEMS,
      sectorMethods: SECTOR_METHODS_SUMMARY,
      candidateInstitutions: CANDIDATE_INSTITUTIONS,
      candidateSources: CANDIDATE_SUS_SOURCES,
      defaultScenarioPlans: DEFAULT_SCENARIO_PLANS,
      glossary: SELF_INSTRUCTIONAL_GLOSSARY,
    });
  });

  // 2. Protocols & Two-Phase CorpusReader routes (§06, NC01, NC02)
  app.post('/api/protocols/import', (_req, res) => {
    try {
      const report = corpusReader.readAuthorizedCorpus();
      satyaKernel.bindCorpusReceipts(corpusReader.getReceiptBundle());
      res.json(report);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao importar corpus.' });
    }
  });

  app.post('/api/protocols/process', (_req, res) => {
    try {
      const report = corpusReader.reconcileCorpusPhase2();
      satyaKernel.bindCorpusReceipts(corpusReader.getReceiptBundle());
      res.json(report);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao processar protocolos.' });
    }
  });

  app.get('/api/protocols/status', (_req, res) => {
    const cached = corpusReader.getCachedReport();
    const receipts = corpusReader.getReceiptBundle();
    if (!cached) {
      res.json({ imported: false, receipts, report: null });
      return;
    }
    res.json({ imported: true, receipts, report: cached });
  });

  app.get('/api/protocols/rules', (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const docId = typeof req.query.docId === 'string' ? req.query.docId : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const offset = parseStrictQueryNonNegativeInt(req.query.offset, 'offset', 0);
      const limit = Math.max(10, parseStrictQueryNonNegativeInt(req.query.limit, 'limit', 200, 500));
      const queryResult = corpusReader.registry.query({ category, docId, search, offset, limit });
      res.json({
        total: corpusReader.registry.getAll().length,
        totalMatched: queryResult.totalMatched,
        offset: queryResult.offset,
        limit: queryResult.limit,
        rules: queryResult.rules,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Parâmetros de paginação inválidos.' });
    }
  });

  // 3. Sources & Real-Priority Resolver
  app.post('/api/sources/resolve', async (req, res) => {
    try {
      const sourceId = typeof req.body?.sourceId === 'string' ? req.body.sourceId : '';
      if (!sourceId) {
        res.status(400).json({ error: 'sourceId obrigatório.' });
        return;
      }
      const result = await sourceResolver.resolveSource(sourceId);
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao resolver fonte.' });
    }
  });

  app.get('/api/sources/records', (_req, res) => {
    res.json({ records: sourceResolver.getAccessRecords() });
  });

  // 4. MISUS-DATA 6-layer, bitemporal, TR01–TR13 & synthetic routes (§12, NC11)
  app.get('/api/data/architecture', (_req, res) => {
    res.json({
      components: ED_ARCHITECTURE_BINDINGS,
      countsByLayer: misusDataStore.getCountsByLayer(),
      totalStoredCells: misusDataStore.getTotalStoredCells(),
      totalHistoryVersions: misusDataStore.getVersionHistory().length,
      quarantineCount: misusDataStore.getQuarantine().length,
      snapshotsCount: misusDataStore.getSnapshots().length,
      truncated: false,
    });
  });

  app.get('/api/data/cells', (req, res) => {
    const validAt = typeof req.query.validAt === 'string' ? req.query.validAt : undefined;
    const systemAt = typeof req.query.systemAt === 'string' ? req.query.systemAt : undefined;
    const layerParam = typeof req.query.layer === 'string' ? req.query.layer : undefined;
    if (validAt && systemAt) {
      const bitemporal = misusDataStore.queryBitemporal({
        validAt,
        systemAt,
        layer: layerParam as undefined,
      });
      res.json({
        mode: 'BITEMPORAL_AS_OF',
        validAt,
        systemAt,
        count: bitemporal.length,
        truncated: false,
        cells: bitemporal,
      });
      return;
    }
    res.json({
      layers: misusDataStore.getAllByLayer(),
      countsByLayer: misusDataStore.getCountsByLayer(),
      totalStoredCells: misusDataStore.getTotalStoredCells(),
      totalHistoryVersions: misusDataStore.getVersionHistory().length,
      truncated: false,
      quarantine: misusDataStore.getQuarantine(),
    });
  });

  app.post('/api/data/ingest', (req, res) => {
    try {
      if (!Array.isArray(req.body?.cells)) {
        res.status(400).json({ error: "COERÇÃO BLOQUEADA (NC18): 'cells' deve ser um array explícito." });
        return;
      }
      const supersedeExisting = parseOptionalStrictBoolean(req.body?.supersedeExisting, 'supersedeExisting') ?? false;
      const cells = req.body.cells as MISUSDataCell[];
      const result = misusDataStore.ingestCells(cells, { supersedeExisting });
      res.json({
        ...result,
        countsByLayer: misusDataStore.getCountsByLayer(),
        totalStoredCells: misusDataStore.getTotalStoredCells(),
        totalHistoryVersions: misusDataStore.getVersionHistory().length,
        truncated: false,
        layers: misusDataStore.getAllByLayer(),
        quarantine: misusDataStore.getQuarantine(),
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na ingestão de células.' });
    }
  });

  app.post('/api/data/validate', (req, res) => {
    const cell = req.body?.cell;
    res.json(validateMISUSDataCell(cell));
  });

  app.post('/api/data/harmonize', (req, res) => {
    const leftKeys = Array.isArray(req.body?.leftKeys) ? req.body.leftKeys.map(String) : [];
    const rightKeys = Array.isArray(req.body?.rightKeys) ? req.body.rightKeys.map(String) : [];
    res.json(analyzeRelationalJoin(leftKeys, rightKeys));
  });

  app.post('/api/data/transform', (req, res) => {
    try {
      const routineId = typeof req.body?.routineId === 'string' ? req.body.routineId.toUpperCase() : '';
      if (routineId) {
        const cells = Array.isArray(req.body?.cells) ? (req.body.cells as MISUSDataCell[]) : [];
        if (routineId === 'TR01') { res.json(transformationEngine.runTR01(cells)); return; }
        if (routineId === 'TR02') { res.json(transformationEngine.runTR02(cells)); return; }
        if (routineId === 'TR03') { res.json(transformationEngine.runTR03(cells)); return; }
        if (routineId === 'TR04') { res.json(transformationEngine.runTR04(cells)); return; }
        if (routineId === 'TR05') { res.json(transformationEngine.runTR05({ cells, targetUnit: String(req.body?.targetUnit ?? 'proporção') })); return; }
        if (routineId === 'TR06') { res.json(transformationEngine.runTR06({ cells, bridgeTable: Array.isArray(req.body?.bridgeTable) ? req.body.bridgeTable : [] })); return; }
        if (routineId === 'TR07') { res.json(transformationEngine.runTR07({ left: Array.isArray(req.body?.left) ? req.body.left : cells, right: Array.isArray(req.body?.right) ? req.body.right : [] })); return; }
        if (routineId === 'TR08') { res.json(transformationEngine.runTR08({ cells, targetTerritory: String(req.body?.targetTerritory ?? 'Região') })); return; }
        if (routineId === 'TR09') {
          const numeratorCell = (req.body?.numeratorCell ?? cells[0]) as MISUSDataCell | undefined;
          if (!numeratorCell) {
            res.status(400).json({ error: 'TR09 requer numeratorCell ou cells[0].' });
            return;
          }
          const denominatorCell = (req.body?.denominatorCell ?? cells[1]) as MISUSDataCell | undefined;
          const opRaw = String(req.body?.operation ?? 'RATIO').toUpperCase();
          const operation = opRaw === 'DIFFERENCE' || opRaw === 'SCALE' ? opRaw : 'RATIO';
          res.json(transformationEngine.runTR09({
            numeratorCell,
            denominatorCell,
            operation,
            scaleFactor: typeof req.body?.scaleFactor === 'number' ? req.body.scaleFactor : undefined,
            outputVariableId: String(req.body?.outputVariableId ?? 'DERIVED_TR09'),
            outputUnit: String(req.body?.outputUnit ?? 'razão'),
          }));
          return;
        }
        if (routineId === 'TR10') { res.json(transformationEngine.runTR10({ cells, mechanism: req.body?.mechanism ?? 'UNASSESSED', method: req.body?.method === 'MEDIAN' ? 'MEDIAN' : 'MEAN' })); return; }
        if (routineId === 'TR11') { res.json(transformationEngine.runTR11(cells)); return; }
        if (routineId === 'TR12') { res.json(transformationEngine.runTR12({ taskId: String(req.body?.taskId ?? 'TASK-TR12'), policyVersion: satyaKernel.policy.kernelVersion, cells, periodFilter: req.body?.periodFilter, territoryFilter: req.body?.territoryFilter })); return; }
        if (routineId === 'TR13') { res.json(transformationEngine.runTR13({ baseline: Array.isArray(req.body?.baseline) ? req.body.baseline : [], target: Array.isArray(req.body?.target) ? req.body.target : cells })); return; }
        res.status(400).json({ error: `Rotina de transformação desconhecida ou parâmetros incompletos: ${routineId}` });
        return;
      }
      const values: TernaryValue[] = Array.isArray(req.body?.ternaryValues)
        ? (req.body.ternaryValues as TernaryValue[])
        : ([1, 0, '⊥'] as TernaryValue[]);
      res.json(evaluateTernaryBounds(values));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na rotina de transformação.' });
    }
  });

  app.post('/api/data/generate-synthetic', (req, res) => {
    try {
      const territory = typeof req.body?.territory === 'string' && req.body.territory.trim() ? req.body.territory.trim() : 'Região de Saúde Simulada';
      const period = typeof req.body?.period === 'string' && req.body.period.trim() ? req.body.period.trim() : '2026-Q1';
      const seed = parseOptionalStrictSafeInteger(req.body?.seed, 'seed') ?? 20260401;
      const methodRaw = String(req.body?.method ?? 'PARAMETRIC_MONTE_CARLO');
      const method =
        methodRaw === 'CONSTRAINED_FIXTURE' || methodRaw === 'DISTRIBUTIONAL_SAMPLING'
          ? methodRaw
          : 'PARAMETRIC_MONTE_CARLO';
      const perturbationSeeds = Array.isArray(req.body?.sensitivityPerturbationSeeds)
        ? req.body.sensitivityPerturbationSeeds.map((s: unknown, i: number) =>
            parseStrictSafeInteger(s, `sensitivityPerturbationSeeds[${i}]`),
          )
        : undefined;
      const generated = syntheticDataEngine.generateSyntheticCells({
        territory,
        period,
        seed,
        method,
        whyNotReal:
          typeof req.body?.whyNotReal === 'string' && req.body.whyNotReal.trim()
            ? req.body.whyNotReal.trim()
            : 'Geração sintética explicitamente solicitada pelo usuário (UNECE/ONS).',
        realSourceAttempted:
          typeof req.body?.realSourceAttempted === 'string' && req.body.realSourceAttempted.trim()
            ? req.body.realSourceAttempted.trim()
            : 'CNES / SIOPS / DATASUS (não pactuadas)',
        realAccessStatus: 'INDIRECT',
        targetMatrices: Array.isArray(req.body?.targetMatrices) ? req.body.targetMatrices.map(String) : undefined,
        variables: Array.isArray(req.body?.variables) ? req.body.variables : undefined,
        sensitivityPerturbationSeeds: perturbationSeeds,
      });
      misusDataStore.ingestCells(generated.cells);
      res.json(generated);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na geração sintética.' });
    }
  });

  app.get('/api/data/synthetic-runs', (_req, res) => {
    const runs = syntheticDataEngine.getRuns();
    res.json({ count: runs.length, runs });
  });

  // 5. Matrices & Metamatrix routes
  app.get('/api/matrices/contracts', (_req, res) => {
    const contracts = getAllMatrixContracts();
    res.json({
      count: contracts.length,
      contracts,
      integrity: auditCatalogIntegrity(),
    });
  });

  app.get('/api/profiles/contracts', (_req, res) => {
    const contracts = getAllProfileContracts();
    res.json({
      count: contracts.length,
      contracts,
      integrity: auditCatalogIntegrity(),
    });
  });

  app.post('/api/matrices/validate', (req, res) => {
    try {
      const matrixId = typeof req.body?.matrixId === 'string' ? req.body.matrixId : '';
      const cells = Array.isArray(req.body?.cells) ? (req.body.cells as MISUSDataCell[]) : [];
      const checkDeclaredFields = Boolean(req.body?.checkDeclaredFields);
      const result = buildTypedMatrixInstance(matrixId, cells, { checkDeclaredFields });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na validação do contrato de matriz.' });
    }
  });

  app.post('/api/profiles/validate', (req, res) => {
    const profileId = typeof req.body?.profileId === 'string' ? req.body.profileId : '';
    const routeId = typeof req.body?.routeId === 'string' ? req.body.routeId : undefined;
    const targetMatrices = Array.isArray(req.body?.targetMatrices) ? req.body.targetMatrices.map(String) : undefined;
    const fusedWithProfileIds = Array.isArray(req.body?.fusedWithProfileIds)
      ? req.body.fusedWithProfileIds.map(String)
      : undefined;
    const result = validateProfileContract({ profileId, routeId, targetMatrices, fusedWithProfileIds });
    if (!result.valid) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/matrices/build', (_req, res) => {
    res.json({ matrices: metaMatrixOrchestrator.getMatrixCatalogWithLatestCells() });
  });

  app.get('/api/metamatrix/grid', (_req, res) => {
    res.json(buildMetamatrixGrid20x20());
  });

  app.post('/api/metamatrix/execute', (req, res) => {
    const b = req.body ?? {};
    const fromMatrix = typeof b.fromMatrix === 'string' ? b.fromMatrix : '';
    const toMatrix = typeof b.toMatrix === 'string' ? b.toMatrix : '';
    const taskId = typeof b.taskId === 'string' && b.taskId.trim() ? b.taskId.trim() : undefined;
    const hasCellIdArrays = Array.isArray(b.fromCellIds) || Array.isArray(b.toCellIds);

    if (taskId || hasCellIdArrays) {
      if (
        b.leftCells !== undefined ||
        b.rightCells !== undefined ||
        b.leftKeys !== undefined ||
        b.rightKeys !== undefined ||
        b.allowTerritoryBridge !== undefined ||
        b.allowPeriodBridge !== undefined
      ) {
        res.status(400).json({
          error:
            'CRUZAMENTO FACTUAL BLOQUEADO (D14): Em cruzamento de tarefa factual (taskId), células brutas (leftCells/rightCells), chaves arbitrárias (leftKeys/rightKeys) e flags booleanas de ponte (allowTerritoryBridge/allowPeriodBridge) enviadas pelo cliente são rejeitadas.',
        });
        return;
      }
      if (!taskId) {
        res.status(400).json({
          error: 'CRUZAMENTO FACTUAL BLOQUEADO (D14): taskId é obrigatório ao informar fromCellIds/toCellIds.',
        });
        return;
      }
      const task = metaMatrixOrchestrator.getTask(taskId);
      if (!task) {
        res.status(404).json({ error: `Tarefa '${taskId}' não encontrada no servidor.` });
        return;
      }

      const taskCellById = new Map(task.cells.map((c) => [c.cell_id, c]));
      const fromIds: string[] = Array.isArray(b.fromCellIds)
        ? b.fromCellIds.map(String)
        : task.cells.filter((c) => c.matrix_id === fromMatrix && !c.revoked).map((c) => c.cell_id);
      const toIds: string[] = Array.isArray(b.toCellIds)
        ? b.toCellIds.map(String)
        : task.cells.filter((c) => c.matrix_id === toMatrix && !c.revoked).map((c) => c.cell_id);

      const leftCells: MISUSDataCell[] = [];
      for (const id of fromIds) {
        const cell = taskCellById.get(id);
        if (!cell) {
          res.status(400).json({ error: `Célula de origem '${id}' não pertence à tarefa '${taskId}' (D14).` });
          return;
        }
        if (cell.matrix_id !== fromMatrix) {
          res.status(400).json({
            error: `Célula de origem '${id}' pertence à matriz '${cell.matrix_id}', divergente de fromMatrix='${fromMatrix}' (D14).`,
          });
          return;
        }
        if (cell.data_nature === 'REAL' && cell.scopeBinding && !serverScopeReceiptVerifier(cell.scopeBinding, cell)) {
          res.status(400).json({
            error: `Célula de origem '${id}' possui scopeBinding inválido ou não emitido pelo servidor (D14).`,
          });
          return;
        }
        leftCells.push(cell);
      }

      const rightCells: MISUSDataCell[] = [];
      for (const id of toIds) {
        const cell = taskCellById.get(id);
        if (!cell) {
          res.status(400).json({ error: `Célula de destino '${id}' não pertence à tarefa '${taskId}' (D14).` });
          return;
        }
        if (cell.matrix_id !== toMatrix) {
          res.status(400).json({
            error: `Célula de destino '${id}' pertence à matriz '${cell.matrix_id}', divergente de toMatrix='${toMatrix}' (D14).`,
          });
          return;
        }
        if (cell.data_nature === 'REAL' && cell.scopeBinding && !serverScopeReceiptVerifier(cell.scopeBinding, cell)) {
          res.status(400).json({
            error: `Célula de destino '${id}' possui scopeBinding inválido ou não emitido pelo servidor (D14).`,
          });
          return;
        }
        rightCells.push(cell);
      }

      const result = metaMatrixOrchestrator.executeMetamatrixCrossing({
        fromMatrix,
        toMatrix,
        leftCells,
        rightCells,
        bridgeWeights: Array.isArray(b.bridgeWeights) ? b.bridgeWeights : undefined,
        strictFactualMode: true,
        verifyScopeReceipt: (cell) =>
          Boolean(cell.scopeBinding && serverScopeReceiptVerifier(cell.scopeBinding, cell)),
      });
      res.json(result);
      return;
    }

    const leftKeys = Array.isArray(b.leftKeys) ? b.leftKeys.map(String) : undefined;
    const rightKeys = Array.isArray(b.rightKeys) ? b.rightKeys.map(String) : undefined;
    const result = metaMatrixOrchestrator.executeMetamatrixCrossing({
      fromMatrix,
      toMatrix,
      leftKeys,
      rightKeys,
      leftCells: Array.isArray(b.leftCells) ? (b.leftCells as MISUSDataCell[]) : undefined,
      rightCells: Array.isArray(b.rightCells) ? (b.rightCells as MISUSDataCell[]) : undefined,
      periodFrom: typeof b.periodFrom === 'string' ? b.periodFrom : undefined,
      periodTo: typeof b.periodTo === 'string' ? b.periodTo : undefined,
      territoryFrom: typeof b.territoryFrom === 'string' ? b.territoryFrom : undefined,
      territoryTo: typeof b.territoryTo === 'string' ? b.territoryTo : undefined,
      unitFrom: typeof b.unitFrom === 'string' ? b.unitFrom : undefined,
      unitTo: typeof b.unitTo === 'string' ? b.unitTo : undefined,
      currencyFrom: typeof b.currencyFrom === 'string' ? b.currencyFrom : undefined,
      currencyTo: typeof b.currencyTo === 'string' ? b.currencyTo : undefined,
      priceBaseYearFrom: typeof b.priceBaseYearFrom === 'number' ? b.priceBaseYearFrom : undefined,
      priceBaseYearTo: typeof b.priceBaseYearTo === 'number' ? b.priceBaseYearTo : undefined,
      universeFrom: typeof b.universeFrom === 'string' ? b.universeFrom : undefined,
      universeTo: typeof b.universeTo === 'string' ? b.universeTo : undefined,
      bridgeWeights: Array.isArray(b.bridgeWeights) ? b.bridgeWeights : undefined,
      allowPeriodBridge: Boolean(b.allowPeriodBridge),
      allowTerritoryBridge: Boolean(b.allowTerritoryBridge),
      strictFactualMode: Boolean(b.strictFactualMode),
    });
    res.json(result);
  });

  app.post('/api/metamatrix/hyperedge', (req, res) => {
    try {
      const hyperedgeId = typeof req.body?.hyperedgeId === 'string' ? req.body.hyperedgeId : '';
      const inputsByMatrix =
        req.body?.inputsByMatrix && typeof req.body.inputsByMatrix === 'object'
          ? req.body.inputsByMatrix
          : {};
      const bridgeWeights = Array.isArray(req.body?.bridgeWeights) ? req.body.bridgeWeights : undefined;
      const result = evaluateHyperedge({ hyperedgeId, inputsByMatrix, bridgeWeights });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na avaliação de hiperaresta.' });
    }
  });

  // 6. OECD/JRC Composite Indicators
  app.post('/api/indicators/compute', (req, res) => {
    try {
      const input = req.body as OECDCompositeInput;
      const result = computeOECDComposite(input);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro no cálculo OCDE/JRC.' });
    }
  });

  // 7. Scenario Optimizer ED13 (AX01–AX12 non-compensatory vetos & NC06 isolated Plans A–G fixture)
  app.get('/api/scenarios/fixture', (_req, res) => {
    res.json(getIsolatedDemoScenarioFixture());
  });

  app.post('/api/scenarios/evaluate', (req, res) => {
    try {
      const dataNature =
        req.body?.dataNature === 'REAL'
          ? 'REAL'
          : req.body?.dataNature === 'HÍBRIDO'
            ? 'HÍBRIDO'
            : 'SINTÉTICO';
      const lambdaThreshold =
        parseOptionalStrictFiniteNumber(req.body?.lambdaThreshold, 'lambdaThreshold') ?? 40000;
      const seed = parseOptionalStrictSafeInteger(req.body?.seed, 'seed') ?? 20260401;
      const omega0Only = parseOptionalStrictBoolean(req.body?.omega0Only, 'omega0Only') ?? false;
      const useIsolatedDemoFixture = parseOptionalStrictBoolean(
        req.body?.useIsolatedDemoFixture,
        'useIsolatedDemoFixture',
      );
      const enforceGovernanceContract =
        parseOptionalStrictBoolean(req.body?.enforceGovernanceContract, 'enforceGovernanceContract') ?? true;

      const result = evaluateScenariosPlans({
        plans: Array.isArray(req.body?.plans) ? req.body.plans : undefined,
        lambdaThreshold,
        omega0Only,
        dataNature,
        seed,
        useIsolatedDemoFixture,
        enforceGovernanceContract,
      });
      res.json({ plans: result });
    } catch (err: unknown) {
      if (err instanceof ScenarioFixtureIsolationError) {
        res.status(422).json({ code: err.code, error: err.message });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na avaliação de cenários.' });
    }
  });

  app.post('/api/scenarios/portfolio', (req, res) => {
    try {
      const dataNature =
        req.body?.dataNature === 'REAL'
          ? 'REAL'
          : req.body?.dataNature === 'HÍBRIDO'
            ? 'HÍBRIDO'
            : 'SINTÉTICO';
      const lambdaThreshold =
        parseOptionalStrictFiniteNumber(req.body?.lambdaThreshold, 'lambdaThreshold') ?? 40000;
      const seed = parseOptionalStrictSafeInteger(req.body?.seed, 'seed') ?? 20260401;
      const omega0Only = parseOptionalStrictBoolean(req.body?.omega0Only, 'omega0Only') ?? false;
      const useIsolatedDemoFixture = parseOptionalStrictBoolean(
        req.body?.useIsolatedDemoFixture,
        'useIsolatedDemoFixture',
      );
      const enforceGovernanceContract =
        parseOptionalStrictBoolean(req.body?.enforceGovernanceContract, 'enforceGovernanceContract') ?? true;

      const portfolio = evaluateScenarioPortfolio({
        plans: Array.isArray(req.body?.plans) ? req.body.plans : undefined,
        lambdaThreshold,
        omega0Only,
        dataNature,
        seed,
        useIsolatedDemoFixture,
        enforceGovernanceContract,
      });
      res.json(portfolio);
    } catch (err: unknown) {
      if (err instanceof ScenarioFixtureIsolationError) {
        res.status(422).json({ code: err.code, error: err.message });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na avaliação de carteira ED13.' });
    }
  });

  // 8. MathematicalKernel interactive workbench endpoint (F01–F23 hardened, P11 / NC13)
  app.get('/api/math/catalog', (_req, res) => {
    res.json({ count: F01_F23_MATHEMATICAL_CATALOG.length, families: F01_F23_MATHEMATICAL_CATALOG });
  });

  app.post('/api/math/evaluate', (req, res) => {
    try {
      const op = String(req.body?.operation ?? '');
      if (op === 'DETERMINANT') {
        res.json(reconcileDeterminant(req.body.matrix));
        return;
      }
      if (op === 'LINEAR_SYSTEM') {
        res.json(analyzeLinearSystemConsistency(req.body.A, req.body.b, req.body.tolerance));
        return;
      }
      if (op === 'COMBINATORICS') {
        res.json(
          combinationsExact(
            parseStrictSafeInteger(req.body.n, 'n'),
            parseStrictSafeInteger(req.body.k, 'k'),
          ),
        );
        return;
      }
      if (op === 'TERNARY') {
        res.json(evaluateTernaryBounds(req.body.values));
        return;
      }
      if (op === 'CALCULUS') {
        res.json(numericalCalculusSuite(req.body));
        return;
      }
      if (op === 'ECONOMIC_SUS') {
        res.json(evaluateEconomicSUS(req.body));
        return;
      }
      if (op === 'MATRIX_OPS') {
        res.json({
          arithmetic: multiplyMatricesArithmetic(req.body.A, req.body.B),
          booleanComposition: composeMatricesBoolean(req.body.A, req.body.B),
        });
        return;
      }
      if (op === 'INTERVAL') {
        res.json({ result: intervalOp(req.body.a, req.body.b, req.body.op) });
        return;
      }
      if (op === 'INTERVAL_MINIMAX') {
        res.json(evaluateIntervalMinimax(req.body.interval, req.body.epsilon));
        return;
      }
      if (op === 'SCALAR_DOMAIN') {
        res.json(evaluateDomainSafeScalar(req.body));
        return;
      }
      if (op === 'GEOMETRIC_SERIES') {
        res.json(evaluateGeometricSeries(req.body.a, req.body.r, req.body.N));
        return;
      }
      if (op === 'STATS') {
        res.json(evaluateDescriptiveStats(req.body.values));
        return;
      }
      if (op === 'BAYES') {
        res.json({ posterior: evaluateBayesPosterior(req.body.pEGivenH, req.body.pH, req.body.pE) });
        return;
      }
      if (op === 'INFORMATION') {
        res.json(evaluateInformationMetrics(req.body.p, req.body.q));
        return;
      }
      if (op === 'SELECTIVE_RISK') {
        res.json(evaluateSelectiveFailureControl(req.body));
        return;
      }
      if (op === 'ZERO_ERROR_BOUND') {
        res.json(evaluateZeroErrorUpperBoundF19(req.body.mReleased, req.body.delta));
        return;
      }
      if (op === 'MARKOV') {
        res.json(evaluateMarkovReachability(req.body.P, req.body.failureStates, req.body.horizonH));
        return;
      }
      if (op === 'FARKAS') {
        res.json(verifyFarkasInfeasibilityCertificate(req.body.A, req.body.b, req.body.y));
        return;
      }
      res.status(400).json({ error: `Operação matemática desconhecida: ${op}` });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro de domínio matemático.' });
    }
  });

  // 8b. ED12 ScientificRouter & Institutional Methods (P12 / NC19, §22)
  app.get('/api/methods/catalog', (_req, res) => {
    res.json(getScientificMethodCatalog());
  });

  app.post('/api/methods/route', (req, res) => {
    try {
      const b = req.body ?? {};
      const result = routeScientificMethods({
        question: typeof b.question === 'string' ? b.question : '',
        purpose: b.purpose,
        targetMatrices: Array.isArray(b.targetMatrices) ? b.targetMatrices : undefined,
        estimand: typeof b.estimand === 'string' ? b.estimand : undefined,
        designType: b.designType,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro no roteamento metodológico ED12.' });
    }
  });

  app.post('/api/methods/execute', (req, res) => {
    const methodId = typeof req.body?.methodId === 'string' ? req.body.methodId : '';
    const payload =
      req.body?.payload && typeof req.body.payload === 'object' ? (req.body.payload as Record<string, unknown>) : {};
    const result = executeScientificMethod(methodId, payload);
    if (!result.executed) {
      res.status(422).json(result);
      return;
    }
    res.json(result);
  });

  // 9. Analysis Tasks (Explicit user trigger only! P06: NC05 isolation + NC20 selective planning)
  app.post('/api/tasks/plan', (req, res) => {
    try {
      const b = req.body ?? {};
      const plan = planSelectiveExecution({
        question: typeof b.question === 'string' ? b.question : '',
        routeId: typeof b.routeId === 'string' ? b.routeId : 'R-E',
        profileId: typeof b.profileId === 'string' ? b.profileId : 'MIS-12',
        mode: normalizeAnalysisMode(b.mode),
        explicitModules: Array.isArray(b.explicitModules) ? b.explicitModules : undefined,
        explicitMatrices: Array.isArray(b.explicitMatrices) ? b.explicitMatrices : undefined,
        realCells: Array.isArray(b.realCells) ? b.realCells : undefined,
        scenarioPlans: Array.isArray(b.scenarioPlans) ? b.scenarioPlans : undefined,
        oecdInput: b.oecdInput,
        economicInput: b.economicInput,
        mathMatrixInput: Array.isArray(b.mathMatrixInput) ? b.mathMatrixInput : undefined,
        ternaryInput: Array.isArray(b.ternaryInput) ? b.ternaryInput : undefined,
      });
      res.json(plan);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao planejar execução seletiva.' });
    }
  });

  app.post('/api/tasks', async (req, res) => {
    try {
      const b = req.body ?? {};
      const seed = parseOptionalStrictSafeInteger(b.seed, 'seed') ?? 20260401;
      const omega0Only = parseOptionalStrictBoolean(b.omega0Only, 'omega0Only') ?? false;
      const tryLiveOfficialSource =
        parseOptionalStrictBoolean(b.tryLiveOfficialSource, 'tryLiveOfficialSource') ?? false;
      const highThinking = parseOptionalStrictBoolean(b.highThinking, 'highThinking') ?? false;
      const forceDemoMode = parseOptionalStrictBoolean(b.forceDemoMode, 'forceDemoMode') ?? false;
      const task = await metaMatrixOrchestrator.runAnalysisTask({
        title: typeof b.title === 'string' ? b.title : '',
        question: typeof b.question === 'string' ? b.question : '',
        territory: typeof b.territory === 'string' ? b.territory : '',
        period: typeof b.period === 'string' ? b.period : '',
        profileId: typeof b.profileId === 'string' ? b.profileId : 'MIS-12',
        routeId: typeof b.routeId === 'string' ? b.routeId : 'R-E',
        mode: normalizeAnalysisMode(b.mode),
        seed,
        omega0Only,
        tryLiveOfficialSource,
        model: b.model as AllowedGeminiModel | undefined,
        highThinking,
        forceDemoMode,
        explicitModules: Array.isArray(b.explicitModules) ? b.explicitModules : undefined,
        explicitMatrices: Array.isArray(b.explicitMatrices) ? b.explicitMatrices : undefined,
        realCells: Array.isArray(b.realCells) ? b.realCells : undefined,
        scenarioPlans: Array.isArray(b.scenarioPlans) ? b.scenarioPlans : undefined,
        oecdInput: b.oecdInput,
        economicInput: b.economicInput,
        mathMatrixInput: Array.isArray(b.mathMatrixInput) ? b.mathMatrixInput : undefined,
        ternaryInput: Array.isArray(b.ternaryInput) ? b.ternaryInput : undefined,
        hybridAuthorizationReason:
          typeof b.hybridAuthorizationReason === 'string' ? b.hybridAuthorizationReason : undefined,
      });
      res.json(task);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao executar análise MISUS.' });
    }
  });

  app.get('/api/tasks', (_req, res) => {
    res.json({ tasks: metaMatrixOrchestrator.listTasks() });
  });

  app.get('/api/tasks/:id', (req, res) => {
    const task = metaMatrixOrchestrator.getTask(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Tarefa não encontrada.' });
      return;
    }
    res.json(task);
  });

  // 10. F23 Revocation & Audit
  app.post('/api/results/:id/revoke', (req, res) => {
    try {
      const rootId = typeof req.body?.rootId === 'string' ? req.body.rootId : '';
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Revogação manual de auditoria';
      if (!rootId) {
        res.status(400).json({ error: 'rootId obrigatório para revogação F23.' });
        return;
      }
      res.json(metaMatrixOrchestrator.revokeInTask(req.params.id, rootId, reason));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na revogação F23.' });
    }
  });

  app.get('/api/results/:id/audit', (req, res) => {
    const task = metaMatrixOrchestrator.getTask(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Tarefa não encontrada.' });
      return;
    }
    res.json(task.satyaReport);
  });

  app.get('/api/results/:id/graph', (req, res) => {
    const task = metaMatrixOrchestrator.getTask(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Tarefa não encontrada.' });
      return;
    }
    res.json({
      taskId: task.taskId,
      dependencyGraph: task.dependencyGraph ?? null,
      revocationState: task.revocationState ?? null,
    });
  });

  // 11. Reports Export (Markdown, CSV, JSON, print-HTML) — F23 fail-closed block (HTTP 409)
  app.get('/api/reports/:id', (req, res) => {
    try {
      const fmtRaw = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'markdown';
      const format =
        fmtRaw === 'json' || fmtRaw === 'csv' || fmtRaw === 'html' ? fmtRaw : 'markdown';
      const exported = metaMatrixOrchestrator.exportReport(req.params.id, format);
      res.setHeader('Content-Type', exported.contentType);
      res.setHeader('Content-Disposition', `inline; filename="${exported.fileName}"`);
      if (format === 'html') {
        res.setHeader('Content-Security-Policy', REPORT_HTML_CSP);
      }
      res.send(exported.body);
    } catch (err: unknown) {
      if (err instanceof ExportBlockedError) {
        res.status(409).json({
          error: err.message,
          code: err.code,
          taskId: err.taskId,
          revocationState: err.revocationState,
        });
        return;
      }
      res.status(404).json({ error: err instanceof Error ? err.message : 'Relatório não encontrado.' });
    }
  });

  // 12. Token Budget & Artifact-Hashed Checkpoints (P14 / NC16, §11 + P16 / NC18 checkpoint export)
  app.get('/api/usage', (_req, res) => {
    res.json(tokenBudgetManager.getState());
  });

  app.post('/api/usage/policy', (req, res) => {
    try {
      const b = req.body ?? {};
      const demoMode = parseOptionalStrictBoolean(b.demoModeActive, 'demoModeActive');
      if (demoMode !== undefined) {
        tokenBudgetManager.setDemoMode(demoMode);
      }
      const freshnessDays = parseOptionalStrictSafeInteger(b.freshnessMaxAgeDays, 'freshnessMaxAgeDays');
      if (freshnessDays !== undefined) {
        if (freshnessDays < 1 || freshnessDays > 365) {
          throw new Error('freshnessMaxAgeDays deve estar entre 1 e 365.');
        }
        freshnessPolicy.maxAgeDays = freshnessDays;
      }
      if (b.vendorLimits !== undefined) {
        if (!b.vendorLimits || typeof b.vendorLimits !== 'object' || Array.isArray(b.vendorLimits)) {
          throw new Error("COERÇÃO BLOQUEADA (NC18): 'vendorLimits' deve ser objeto válido.");
        }
        tokenBudgetManager.setVerifiedVendorLimits(b.vendorLimits);
      } else if (parseOptionalStrictBoolean(b.clearVendorLimits, 'clearVendorLimits') === true) {
        tokenBudgetManager.clearVerifiedVendorLimits();
      }
      tokenBudgetManager.updatePolicy({
        model: b.model,
        Cmax: parseOptionalStrictSafeInteger(b.Cmax, 'Cmax'),
        Imax: parseOptionalStrictSafeInteger(b.Imax, 'Imax'),
        Omax: parseOptionalStrictSafeInteger(b.Omax, 'Omax'),
        Uin: parseOptionalStrictSafeInteger(b.Uin, 'Uin'),
        Uout: parseOptionalStrictSafeInteger(b.Uout, 'Uout'),
        reserveR: parseOptionalStrictSafeInteger(b.reserveR, 'reserveR'),
        overheadH: parseOptionalStrictSafeInteger(b.overheadH, 'overheadH'),
        rpmLimit: parseOptionalStrictSafeInteger(b.rpmLimit, 'rpmLimit'),
        tpmLimit: parseOptionalStrictSafeInteger(b.tpmLimit, 'tpmLimit'),
        rpdLimit: parseOptionalStrictSafeInteger(b.rpdLimit, 'rpdLimit'),
        maxConcurrent: parseOptionalStrictSafeInteger(b.maxConcurrent, 'maxConcurrent'),
      });
      res.json({
        usage: tokenBudgetManager.getState(),
        freshnessMaxAgeDays: freshnessPolicy.maxAgeDays,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar política de tokens.' });
    }
  });

  app.get('/api/usage/checkpoints', (_req, res) => {
    const checkpoints = tokenBudgetManager.getCheckpoints();
    res.json({
      total: checkpoints.length,
      truncated: false,
      checkpoints,
    });
  });

  app.post('/api/usage/checkpoints', (req, res) => {
    try {
      const b = req.body ?? {};
      const taskId = typeof b.taskId === 'string' && b.taskId.trim() ? b.taskId.trim() : 'MANUAL_TASK';
      const inputText = typeof b.inputText === 'string' ? b.inputText : '';
      const outputArtifactText = typeof b.outputArtifactText === 'string' ? b.outputArtifactText : null;
      const checkpoint = tokenBudgetManager.createCheckpoint({
        taskId,
        operation: typeof b.operation === 'string' && b.operation.trim() ? b.operation.trim() : 'MANUAL_CHECKPOINT',
        reason: 'MANUAL_PAUSE',
        message: typeof b.message === 'string' && b.message.trim() ? b.message.trim() : 'Checkpoint manual com hash SHA-256 de artefatos.',
        inputText,
        outputArtifactText,
        inputTokensObserved: tokenBudgetManager.estimateTokensLocally(inputText),
        outputTokensRequested: typeof b.outputTokensRequested === 'number' ? b.outputTokensRequested : 0,
        completedChunks: typeof b.completedChunks === 'number' ? b.completedChunks : 0,
      });
      res.json(checkpoint);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar checkpoint.' });
    }
  });

  app.get('/api/usage/checkpoints/:id/verify', (req, res) => {
    const report = tokenBudgetManager.verifyCheckpoint(req.params.id);
    if (!report) {
      res.status(404).json({ error: `Checkpoint '${req.params.id}' não encontrado.` });
      return;
    }
    res.json(report);
  });

  app.get('/api/usage/checkpoints/:id/export', (req, res) => {
    const fmt = typeof req.query.format === 'string' && req.query.format.toLowerCase() === 'markdown'
      ? 'markdown'
      : 'json';
    const exported = tokenBudgetManager.exportCheckpoint(req.params.id, fmt);
    if (!exported) {
      res.status(404).json({ error: `Checkpoint '${req.params.id}' não encontrado.` });
      return;
    }
    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${exported.fileName}"`);
    res.setHeader('X-Checkpoint-SHA256', exported.bundle.checkpoint.checkpointSha256);
    res.setHeader('X-Export-SHA256', exported.bundle.exportSha256);
    res.send(exported.body);
  });

  app.post('/api/usage/checkpoints/verify-export', (req, res) => {
    try {
      const bundle = req.body?.bundle ?? req.body;
      const result = tokenBudgetManager.verifyCheckpointExportBundle(bundle);
      if (result.replayRejected) {
        res.status(409).json(result);
        return;
      }
      if (!result.valid) {
        res.status(422).json(result);
        return;
      }
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao verificar exportação de checkpoint.' });
    }
  });

  app.post('/api/synthesis/audit', (req, res) => {
    try {
      const b = req.body ?? {};
      const candidateText = typeof b.candidateText === 'string' ? b.candidateText : '';
      let groundTruth = b.groundTruth;
      if (!groundTruth && typeof b.taskId === 'string') {
        const task = metaMatrixOrchestrator.getTask(b.taskId);
        if (!task) {
          res.status(404).json({ error: `Tarefa '${b.taskId}' não encontrada para extração de groundTruth.` });
          return;
        }
        groundTruth = buildGroundTruthFromTask(task);
      }
      if (!groundTruth || typeof groundTruth !== 'object') {
        res.status(400).json({ error: 'groundTruth ou taskId válido é obrigatório para auditoria pós-geração NC08.' });
        return;
      }
      const report = auditGeneratedSynthesis(candidateText, groundTruth, {
        sourceMode: b.sourceMode === 'GEMINI' ? 'GEMINI' : 'DETERMINISTIC_DEMO',
        rawCandidateTextForHash: candidateText,
      });
      res.status(report.passed ? 200 : 422).json(report);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na auditoria pós-geração NC08.' });
    }
  });

  // 13. Live Executable Test Suite (MP01–MP22 + SATYA + RC01–RC40 + Verifiers)
  app.post('/api/tests/run', async (_req, res) => {
    try {
      const suite = await runFullVerificationSuite();
      res.json(suite);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao executar suíte de testes.' });
    }
  });

  // 14. P19 Cross-System Normative Traceability, ED16 Integrity & Semantic Gap Inventory (read-only GET, explicit POST)
  app.get('/api/audit/cross', (_req, res) => {
    const cached = crossAuditEngine.getCachedReport();
    if (!cached) {
      res.json({ executed: false, report: null });
      return;
    }
    res.json({ executed: true, report: cached });
  });

  app.post('/api/audit/cross/run', (_req, res) => {
    try {
      const report = crossAuditEngine.runCrossAudit();
      res.json(report);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao executar auditoria cruzada P19.' });
    }
  });

  app.get('/api/audit/cross/export', (req, res) => {
    const cached = crossAuditEngine.getCachedReport();
    if (!cached) {
      res.status(404).json({ error: 'Auditoria cruzada P19 ainda não executada nesta sessão. Execute POST /api/audit/cross/run primeiro.' });
      return;
    }
    const fmtRaw = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'markdown';
    const format = fmtRaw === 'json' ? 'json' : 'markdown';
    const exported = crossAuditEngine.exportCrossAuditDossier(cached, format);
    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${exported.fileName}"`);
    res.setHeader('X-Cross-Audit-SHA256', cached.dossierSha256);
    res.send(exported.body);
  });

  // 15. P20 Final End-to-End Acceptance & Release-Gate Closure (P00–P20, release_global=false)
  app.get('/api/audit/closure', (_req, res) => {
    const cached = acceptanceClosureEngine.getCachedReport();
    if (!cached) {
      res.json({ executed: false, report: null });
      return;
    }
    res.json({ executed: true, report: cached });
  });

  app.post('/api/audit/closure/run', async (_req, res) => {
    try {
      const report = await acceptanceClosureEngine.runAcceptanceClosure();
      res.json(report);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao executar aceitação final P20.' });
    }
  });

  app.get('/api/audit/closure/export', (req, res) => {
    const cached = acceptanceClosureEngine.getCachedReport();
    if (!cached) {
      res.status(404).json({ error: 'Aceitação final P20 ainda não executada nesta sessão. Execute POST /api/audit/closure/run primeiro.' });
      return;
    }
    const fmtRaw = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'markdown';
    const format = fmtRaw === 'json' ? 'json' : 'markdown';
    const exported = acceptanceClosureEngine.exportClosureReport(cached, format);
    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${exported.fileName}"`);
    res.setHeader('X-Closure-SHA256', cached.closureSha256);
    res.send(exported.body);
  });

  // 16. MISUS-AUTO-DATA-1.0 — Versioned Territorial Catalog, Dataset-Level Sync, Automated Analysis & Gemini Proposals
  app.get('/api/territories', (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const type = typeof req.query.type === 'string' ? (req.query.type as never) : undefined;
      const ufCode = typeof req.query.ufCode === 'string' ? req.query.ufCode : undefined;
      const parentId = typeof req.query.parentId === 'string' ? req.query.parentId : undefined;
      const competenceDate = typeof req.query.competenceDate === 'string' ? req.query.competenceDate : undefined;
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor.trim() ? req.query.cursor.trim() : null;
      const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 80;
      const limit = Number.isInteger(limitRaw) ? Math.min(200, Math.max(1, limitRaw)) : 80;
      const page = territoryCatalog.searchPaginated({
        q,
        type,
        ufCode,
        parentId,
        competenceDate,
        cursor,
        limit,
      });
      res.json({
        stats: territoryCatalog.getStats(),
        territories: page.items,
        page,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Parâmetros ou cursor de paginação territorial inválidos.' });
    }
  });

  app.post('/api/territories/sync', async (req, res) => {
    try {
      const b = req.body ?? {};
      const territoryId = typeof b.territoryId === 'string' && b.territoryId.trim() ? b.territoryId.trim() : 'BR';
      const period = typeof b.period === 'string' && b.period.trim() ? b.period.trim() : '2024';
      const forceRefresh = parseOptionalStrictBoolean(b.forceRefresh, 'forceRefresh') ?? true;
      const syncRes = await autoDataOrchestrator.runSyncOnlyJob({
        territoryId,
        period,
        datasetIds: ['DS-IBGE-LOCALIDADES-MUN', 'DS-DEMAS-MACRORREGIOES-SAUDE'],
        forceRefresh,
      });
      res.json({
        stats: territoryCatalog.getStats(),
        syncReport: syncRes.report,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao sincronizar catálogo territorial.' });
    }
  });

  app.get('/api/datasets', (_req, res) => {
    res.json({
      datasets: officialDatasetConnectors.listCatalog(),
      cache: officialDatasetConnectors.getCacheSummary(),
      accessLedger: officialDatasetConnectors.getAccessLedger().slice(0, 60),
      syncHistory: autoDataOrchestrator.getSyncHistory().slice(0, 20),
    });
  });

  app.post('/api/data/sync', async (req, res) => {
    try {
      const b = req.body ?? {};
      const forceRefresh = parseOptionalStrictBoolean(b.forceRefresh, 'forceRefresh') ?? false;
      const reopenedCompetence = parseOptionalStrictBoolean(b.reopenedCompetence, 'reopenedCompetence') ?? false;
      const result = await autoDataOrchestrator.runSyncOnlyJob({
        selection: b.selection && typeof b.selection === 'object' ? (b.selection as AnalysisSelectionV1) : undefined,
        territoryId: typeof b.territoryId === 'string' ? b.territoryId : undefined,
        territoryQuery: typeof b.territoryQuery === 'string' ? b.territoryQuery : undefined,
        period: typeof b.period === 'string' ? b.period : undefined,
        profileId: typeof b.profileId === 'string' ? b.profileId : undefined,
        explicitMatrices: Array.isArray(b.explicitMatrices) ? b.explicitMatrices.map(String) : undefined,
        datasetIds: Array.isArray(b.datasetIds) ? b.datasetIds.map(String) : undefined,
        forceRefresh,
        reopenedCompetence,
        jobKey: typeof b.jobKey === 'string' ? b.jobKey : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar dados oficiais.' });
    }
  });

  app.post('/api/automation/analyze', async (req, res) => {
    try {
      const b = req.body ?? {};
      const policy = normalizeAnalysisPolicy(b.orchestrationPolicy);
      if (b.mode !== undefined) {
        normalizeAnalysisMode(b.mode);
      }
      const dataAccess =
        b.dataAccess === 'LOCAL_SNAPSHOT' || b.dataAccess === 'AUTHORIZED_REFRESH'
          ? b.dataAccess
          : undefined;
      const purpose = typeof b.purpose === 'string' ? (b.purpose as AnalysisPurpose) : undefined;
      const omega0Only = parseOptionalStrictBoolean(b.omega0Only, 'omega0Only') ?? false;
      const useGemini = parseOptionalStrictBoolean(b.useGemini, 'useGemini');
      const enableSearchGrounding = parseOptionalStrictBoolean(b.enableSearchGrounding, 'enableSearchGrounding') ?? false;
      const forceRefresh = parseOptionalStrictBoolean(b.forceRefresh, 'forceRefresh') ?? false;
      const seed = parseOptionalStrictSafeInteger(b.seed, 'seed') ?? 20260401;
      const receipts = corpusReader.getReceiptBundle();

      const result = await autoDataOrchestrator.runAutomatedAnalysis({
        selection: b.selection && typeof b.selection === 'object' ? (b.selection as AnalysisSelectionV1) : undefined,
        planDigest: typeof b.planDigest === 'string' ? b.planDigest : undefined,
        corpusSnapshotHash: receipts.ingestionReceipt?.corpusSnapshotHash ?? null,
        purpose,
        dataAccess,
        profileId: typeof b.profileId === 'string' ? b.profileId : undefined,
        routeId: typeof b.routeId === 'string' ? b.routeId : undefined,
        territoryId: typeof b.territoryId === 'string' ? b.territoryId : undefined,
        territoryQuery: typeof b.territoryQuery === 'string' ? b.territoryQuery : undefined,
        period: typeof b.period === 'string' ? b.period : undefined,
        question: typeof b.question === 'string' ? b.question : undefined,
        title: typeof b.title === 'string' ? b.title : undefined,
        orchestrationPolicy: policy,
        omega0Only,
        seed,
        useGemini,
        enableSearchGrounding,
        model: b.model as AllowedGeminiModel | undefined,
        forceRefresh,
        jobKey: typeof b.jobKey === 'string' ? b.jobKey : undefined,
        explicitMatrices: Array.isArray(b.explicitMatrices) ? b.explicitMatrices : undefined,
        userRealCells: Array.isArray(b.userRealCells) ? (b.userRealCells as MISUSDataCell[]) : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao executar análise automatizada MISUS.' });
    }
  });

  app.get('/api/automation/jobs', (_req, res) => {
    res.json({ jobs: autoDataOrchestrator.listJobs() });
  });

  app.get('/api/automation/jobs/:jobId', (req, res) => {
    const job = autoDataOrchestrator.getJob(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: `Job '${req.params.jobId}' não encontrado.` });
      return;
    }
    res.json(job);
  });

  app.post('/api/automation/jobs/:jobId/cancel', (req, res) => {
    const cancelled = autoDataOrchestrator.cancelJob(req.params.jobId);
    res.status(cancelled.progress ? 200 : 404).json(cancelled);
  });

  app.post('/api/ai/propose', async (req, res) => {
    try {
      const b = req.body ?? {};
      const enableSearchGrounding = parseOptionalStrictBoolean(b.enableSearchGrounding, 'enableSearchGrounding') ?? false;
      const forceDeterministic = parseOptionalStrictBoolean(b.forceDeterministic, 'forceDeterministic') ?? false;
      const proposal = await geminiAutomationAgent.generateStructuredProposal({
        question: typeof b.question === 'string' ? b.question : '',
        profileId: typeof b.profileId === 'string' ? b.profileId : undefined,
        territoryQuery: typeof b.territoryQuery === 'string' ? b.territoryQuery : undefined,
        periodHint: typeof b.periodHint === 'string' ? b.periodHint : undefined,
        enableSearchGrounding,
        forceDeterministic,
      });
      res.json(proposal);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao gerar proposta estruturada.' });
    }
  });

  // 17. P04–P10 Analytical Exploration & Web Data Visualization Passive Catalog, Facet Pagination, Plan Preview & Cell Reports
  app.get('/api/analysis/catalog', (_req, res) => {
    const receipts = corpusReader.getReceiptBundle();
    res.json(
      buildAnalysisCatalogBundle({
        corpusSnapshotHash: receipts.ingestionReceipt?.corpusSnapshotHash ?? null,
      }),
    );
  });

  app.get('/api/analysis/facets', (req, res) => {
    try {
      const facetKey =
        typeof req.query.facetKey === 'string' && req.query.facetKey.trim()
          ? req.query.facetKey.trim()
          : typeof req.query.facet === 'string'
            ? req.query.facet.trim()
            : '';
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const matrixId = typeof req.query.matrixId === 'string' ? req.query.matrixId : undefined;
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor.trim() ? req.query.cursor.trim() : null;
      const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 80;
      const limit = Number.isInteger(limitRaw) ? Math.min(200, Math.max(1, limitRaw)) : 80;
      const page = getAnalysisFacetPage({
        facetKey,
        matrixId,
        q,
        cursor,
        limit,
      });
      res.json(page);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao paginar faceta analítica.' });
    }
  });

  app.post('/api/analysis/plan', (req, res) => {
    try {
      const rawSelection = (req.body?.selection ?? req.body) as AnalysisSelectionV1;
      const receipts = corpusReader.getReceiptBundle();
      const preview = buildAnalysisPlanPreview(rawSelection, {
        corpusSnapshotHash: receipts.ingestionReceipt?.corpusSnapshotHash ?? null,
      });
      res.status(preview.canExecute ? 200 : 422).json(preview);
    } catch (err: unknown) {
      res.status(422).json({
        canExecute: false,
        blockers: [err instanceof Error ? err.message : 'Erro ao compilar plano de análise.'],
        error: err instanceof Error ? err.message : 'Erro ao compilar plano de análise.',
      });
    }
  });

  app.get('/api/analysis/tasks/:taskId/matrices/:matrixId', (req, res) => {
    try {
      const view = metaMatrixOrchestrator.getTaskMatrixView(req.params.taskId, req.params.matrixId);
      res.json(view);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao obter visão da matriz.';
      res.status(msg.includes('não encontrada') ? 404 : 400).json({ error: msg });
    }
  });

  app.get('/api/analysis/tasks/:taskId/metamatrix', (req, res) => {
    try {
      const payload = metaMatrixOrchestrator.getTaskMetamatrix(req.params.taskId);
      res.json(payload);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao obter metamatriz da tarefa.';
      res.status(msg.includes('não encontrada') ? 404 : 400).json({ error: msg });
    }
  });

  app.get('/api/analysis/tasks/:taskId/cells/:reportKey', (req, res) => {
    try {
      const reportKey = req.params.reportKey;
      if (!reportKey || !reportKey.trim()) {
        res.status(400).json({ error: 'Chave de relatório obrigatória.' });
        return;
      }
      const report = metaMatrixOrchestrator.getCellAnalysisReport(req.params.taskId, reportKey);
      res.json(report);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao obter relatório de célula.';
      res.status(msg.includes('não encontrad') ? 404 : 400).json({ error: msg });
    }
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (
      err instanceof URIError ||
      (err && typeof err === 'object' && 'status' in err && (err as { status?: unknown }).status === 400)
    ) {
      res.status(400).json({
        error:
          err instanceof URIError
            ? 'Chave ou parâmetro de URL malformado.'
            : err instanceof Error
              ? err.message
              : 'Requisição malformada.',
      });
      return;
    }
    next(err);
  });

  return app;
}

export async function startServer() {
  const PORT = 3000;
  const app = createMisusApiApp();

  // Vite dev middleware vs static production dist
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MISUS Prototype server listening on http://localhost:${PORT} (SATYA active, release_global=false, auto-exec disabled)`);
  });
}

const isEntryPoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint && process.env.MISUS_NO_LISTEN !== '1') {
  startServer();
}

