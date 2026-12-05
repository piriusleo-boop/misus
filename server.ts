/**
 * MISUS — Full-Stack Express + Vite Server (Port 3000)
 * Governed by SATYA IA / SATYA 2.0 Sovereign Kernel.
 * STRICT RULE: Zero automatic analyses, external fetches, or Gemini calls on startup or GET requests.
 */
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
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
import type { MISUSDataCell, OECDCompositeInput, TernaryValue } from './shared/contracts/misus.ts';
import { validateMISUSDataCell } from './shared/contracts/misus.ts';
import { tokenBudgetManager, type AllowedGeminiModel } from './server/ai/TokenBudgetManager.ts';
import { corpusReader } from './server/corpus/CorpusReader.ts';
import {
  ED_ARCHITECTURE_BINDINGS,
  evaluateScenariosPlans,
  freshnessPolicy,
  misusDataStore,
  sourceResolver,
  syntheticDataEngine,
  transformationEngine,
} from './server/data/MISUSDataEngine.ts';
import { computeOECDComposite } from './server/indicators/OECDCompositeEngine.ts';
import { ExportBlockedError, metaMatrixOrchestrator } from './server/matrices/MetaMatrixOrchestrator.ts';
import {
  auditCatalogIntegrity,
  buildTypedMatrixInstance,
  getAllMatrixContracts,
  getAllProfileContracts,
  validateProfileContract,
} from './server/matrices/MatrixContractEngine.ts';
import { planSelectiveExecution } from './server/matrices/SelectiveExecutionPlanner.ts';
import {
  analyzeRelationalJoin,
  combinationsExact,
  composeMatricesBoolean,
  evaluateEconomicSUS,
  evaluateTernaryBounds,
  intervalOp,
  multiplyMatricesArithmetic,
  numericalCalculusSuite,
  reconcileDeterminant,
} from './server/methods/MathematicalKernel.ts';
import { satyaKernel } from './server/satya/SATYAKernel.ts';
import { runFullVerificationSuite } from './server/tests/TestSuiteRunner.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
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
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const docId = typeof req.query.docId === 'string' ? req.query.docId : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const offset = typeof req.query.offset === 'string' ? Math.max(0, Number(req.query.offset) || 0) : 0;
    const limit = typeof req.query.limit === 'string' ? Math.min(500, Math.max(10, Number(req.query.limit) || 200)) : 200;
    const queryResult = corpusReader.registry.query({ category, docId, search, offset, limit });
    res.json({
      total: corpusReader.registry.getAll().length,
      totalMatched: queryResult.totalMatched,
      offset: queryResult.offset,
      limit: queryResult.limit,
      rules: queryResult.rules,
    });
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
    const cells = Array.isArray(req.body?.cells) ? (req.body.cells as MISUSDataCell[]) : [];
    const supersedeExisting = Boolean(req.body?.supersedeExisting);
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
      const seed = Number.isInteger(Number(req.body?.seed)) ? Number(req.body.seed) : 20260401;
      const methodRaw = String(req.body?.method ?? 'PARAMETRIC_MONTE_CARLO');
      const method =
        methodRaw === 'CONSTRAINED_FIXTURE' || methodRaw === 'DISTRIBUTIONAL_SAMPLING'
          ? methodRaw
          : 'PARAMETRIC_MONTE_CARLO';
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
        sensitivityPerturbationSeeds: Array.isArray(req.body?.sensitivityPerturbationSeeds)
          ? req.body.sensitivityPerturbationSeeds.map(Number)
          : undefined,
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

  app.post('/api/metamatrix/execute', (req, res) => {
    const fromMatrix = typeof req.body?.fromMatrix === 'string' ? req.body.fromMatrix : 'MI14';
    const toMatrix = typeof req.body?.toMatrix === 'string' ? req.body.toMatrix : 'MI15';
    const leftKeys = Array.isArray(req.body?.leftKeys) ? req.body.leftKeys.map(String) : undefined;
    const rightKeys = Array.isArray(req.body?.rightKeys) ? req.body.rightKeys.map(String) : undefined;
    res.json(metaMatrixOrchestrator.executeMetamatrixCrossing({ fromMatrix, toMatrix, leftKeys, rightKeys }));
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

  // 7. Scenario Optimizer (Plans A–G)
  app.post('/api/scenarios/evaluate', (req, res) => {
    try {
      const result = evaluateScenariosPlans({
        plans: Array.isArray(req.body?.plans) ? req.body.plans : undefined,
        lambdaThreshold: typeof req.body?.lambdaThreshold === 'number' ? req.body.lambdaThreshold : 40000,
        omega0Only: Boolean(req.body?.omega0Only),
        dataNature: req.body?.dataNature === 'REAL' ? 'REAL' : req.body?.dataNature === 'HÍBRIDO' ? 'HÍBRIDO' : 'SINTÉTICO',
        seed: typeof req.body?.seed === 'number' ? req.body.seed : 20260401,
      });
      res.json({ plans: result });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na avaliação de cenários.' });
    }
  });

  // 8. MathematicalKernel interactive workbench endpoint
  app.post('/api/math/evaluate', (req, res) => {
    try {
      const op = String(req.body?.operation ?? '');
      if (op === 'DETERMINANT') {
        res.json(reconcileDeterminant(req.body.matrix));
        return;
      }
      if (op === 'COMBINATORICS') {
        res.json(combinationsExact(Number(req.body.n), Number(req.body.k)));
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
      res.status(400).json({ error: `Operação matemática desconhecida: ${op}` });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro de domínio matemático.' });
    }
  });

  // 9. Analysis Tasks (Explicit user trigger only! P06: NC05 isolation + NC20 selective planning)
  app.post('/api/tasks/plan', (req, res) => {
    try {
      const b = req.body ?? {};
      const plan = planSelectiveExecution({
        question: typeof b.question === 'string' ? b.question : '',
        routeId: typeof b.routeId === 'string' ? b.routeId : 'R-E',
        profileId: typeof b.profileId === 'string' ? b.profileId : 'MIS-12',
        mode: b.mode === 'REAL' || b.mode === 'HÍBRIDO' ? b.mode : 'SINTÉTICO',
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
      const task = await metaMatrixOrchestrator.runAnalysisTask({
        title: typeof b.title === 'string' ? b.title : '',
        question: typeof b.question === 'string' ? b.question : '',
        territory: typeof b.territory === 'string' ? b.territory : '',
        period: typeof b.period === 'string' ? b.period : '',
        profileId: typeof b.profileId === 'string' ? b.profileId : 'MIS-12',
        routeId: typeof b.routeId === 'string' ? b.routeId : 'R-E',
        mode: b.mode === 'REAL' || b.mode === 'HÍBRIDO' ? b.mode : 'SINTÉTICO',
        seed: typeof b.seed === 'number' ? b.seed : 20260401,
        omega0Only: Boolean(b.omega0Only),
        tryLiveOfficialSource: Boolean(b.tryLiveOfficialSource),
        model: b.model as AllowedGeminiModel | undefined,
        highThinking: Boolean(b.highThinking),
        forceDemoMode: Boolean(b.forceDemoMode),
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

  // 12. Token Budget & Settings
  app.get('/api/usage', (_req, res) => {
    res.json(tokenBudgetManager.getState());
  });

  app.post('/api/usage/policy', (req, res) => {
    const b = req.body ?? {};
    if (typeof b.demoModeActive === 'boolean') {
      tokenBudgetManager.setDemoMode(b.demoModeActive);
    }
    if (typeof b.freshnessMaxAgeDays === 'number' && b.freshnessMaxAgeDays >= 1 && b.freshnessMaxAgeDays <= 365) {
      freshnessPolicy.maxAgeDays = Math.floor(b.freshnessMaxAgeDays);
    }
    tokenBudgetManager.updatePolicy({
      model: b.model,
      Uin: typeof b.Uin === 'number' ? b.Uin : undefined,
      Uout: typeof b.Uout === 'number' ? b.Uout : undefined,
      rpmLimit: typeof b.rpmLimit === 'number' ? b.rpmLimit : undefined,
      tpmLimit: typeof b.tpmLimit === 'number' ? b.tpmLimit : undefined,
    });
    res.json({
      usage: tokenBudgetManager.getState(),
      freshnessMaxAgeDays: freshnessPolicy.maxAgeDays,
    });
  });

  // 13. Live Executable Test Suite (MP01–MP22 + SATYA)
  app.post('/api/tests/run', async (_req, res) => {
    try {
      const suite = await runFullVerificationSuite();
      res.json(suite);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao executar suíte de testes.' });
    }
  });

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

startServer();
