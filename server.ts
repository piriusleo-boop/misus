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
  evaluateScenariosPlans,
  freshnessPolicy,
  misusDataStore,
  sourceResolver,
  syntheticDataEngine,
} from './server/data/MISUSDataEngine.ts';
import { computeOECDComposite } from './server/indicators/OECDCompositeEngine.ts';
import { metaMatrixOrchestrator } from './server/matrices/MetaMatrixOrchestrator.ts';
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

  // 4. MISUS-DATA 6-layer & synthetic routes
  app.get('/api/data/cells', (_req, res) => {
    res.json({
      layers: misusDataStore.getAllByLayer(),
      quarantine: misusDataStore.getQuarantine(),
    });
  });

  app.post('/api/data/ingest', (req, res) => {
    const cells = Array.isArray(req.body?.cells) ? (req.body.cells as MISUSDataCell[]) : [];
    const result = misusDataStore.ingestCells(cells);
    res.json({ ...result, layers: misusDataStore.getAllByLayer(), quarantine: misusDataStore.getQuarantine() });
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
    const values: TernaryValue[] = Array.isArray(req.body?.ternaryValues)
      ? (req.body.ternaryValues as TernaryValue[])
      : ([1, 0, '⊥'] as TernaryValue[]);
    res.json(evaluateTernaryBounds(values));
  });

  app.post('/api/data/generate-synthetic', (req, res) => {
    try {
      const territory = typeof req.body?.territory === 'string' && req.body.territory.trim() ? req.body.territory.trim() : 'Região de Saúde Simulada';
      const period = typeof req.body?.period === 'string' && req.body.period.trim() ? req.body.period.trim() : '2026-Q1';
      const seed = Number.isInteger(Number(req.body?.seed)) ? Number(req.body.seed) : 20260401;
      const method = req.body?.method === 'CONSTRAINED_FIXTURE' ? 'CONSTRAINED_FIXTURE' : 'PARAMETRIC_MONTE_CARLO';
      const generated = syntheticDataEngine.generateSyntheticCells({
        territory,
        period,
        seed,
        method,
        whyNotReal: 'Geração sintética explicitamente solicitada pelo usuário (UNECE/ONS).',
        realSourceAttempted: 'CNES / SIOPS / DATASUS (não pactuadas)',
        realAccessStatus: 'INDIRECT',
      });
      misusDataStore.ingestCells(generated.cells);
      res.json(generated);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na geração sintética.' });
    }
  });

  // 5. Matrices & Metamatrix routes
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

  // 9. Analysis Tasks (Explicit user trigger only!)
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

  // 11. Reports Export (Markdown, CSV, JSON, print-HTML)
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
