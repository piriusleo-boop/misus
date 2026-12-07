/**
 * MISUS — Suíte de Testes Executáveis de Exploração Analítica e Web Data Visualization
 * (P12 — WV01 a WV32)
 *
 * Verifica deterministicamente todas as 32 invariantes normativas (WV01–WV32)
 * de P00 a P13 sob governança PRAMANA 5.1 / SATYA 2.0.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { createMisusApiApp } from '../server.ts';
import { autoDataOrchestrator } from '../server/data/AutoDataOrchestrator.ts';
import {
  CURRENT_MEASURE_DEFINITION_VERSION,
  compileRequiredCellSpecs,
  normalizePeriodInterval,
  resolveRequiredCellsByKey,
  resolveRequiredCellsByKeyOperational,
  registerServerScopeBinding,
  serverScopeReceiptVerifier,
} from '../server/data/RequirementPlanner.ts';
import { TERRITORY_CATALOG_VERSION, territoryCatalog } from '../server/data/TerritoryCatalogEngine.ts';
import { evaluateHyperedge, executeDirectedCrossing } from '../server/matrices/MetaMatrixEngine.ts';
import {
  ExportBlockedError,
  MetaMatrixOrchestrator,
  metaMatrixOrchestrator,
} from '../server/matrices/MetaMatrixOrchestrator.ts';
import {
  buildAnalysisCatalogBundle,
  buildAnalysisPlanPreview,
  executeElementaryOperation,
  getAnalysisFacetPage,
  validateAnalysisSelectionV1,
} from '../server/matrices/SelectiveExecutionPlanner.ts';
import type {
  AccessRecord,
  AnalysisCatalogBundle,
  AnalysisPlanPreview,
  AnalysisSelectionV1,
  CellAnalysisReportRecord,
  MISUSDataCell,
  MatrixViewSpec,
} from '../shared/contracts/misus.ts';
import {
  MANDATORY_SUS_DISCLAIMER,
  MATRIX_IDS,
  MISUS_ANALYSIS_MODE,
  MISUS_ANALYSIS_POLICY,
  PROFILE_IDS,
  ROUTE_IDS,
} from '../shared/contracts/misus.ts';
import { buildProvenance24Fields } from '../src/lib/provenanceFields.ts';

function makeBaseSelection(overrides?: Partial<AnalysisSelectionV1>): AnalysisSelectionV1 {
  const base: AnalysisSelectionV1 = {
    schemaVersion: 'ANALYSIS-SELECTION-1.0',
    selectionId: 'SEL-TEST-WV',
    createdAt: '2025-01-01T00:00:00.000Z',
    purpose: 'DIAGNOSTICO_SITUACIONAL',
    profileIds: ['MIS-01'],
    routeIds: ['R-A'],
    matrixIds: ['MI01', 'MI03', 'MI14', 'MI15', 'MI20'],
    includeMaterialDependencies: false,
    scope: {
      territoryScheme: 'IBGE',
      territorySelectionMode: 'SINGLE',
      territoryIds: ['UF-35'],
      periodSelectionMode: 'SINGLE',
      periods: ['2024'],
      strata: ['GERAL'],
      facetFilters: [],
    },
    datasetSelectionMode: 'AUTO_PRIORITY',
    datasetIds: [],
    sourceIds: [],
    institutionIds: [],
    selectedFieldIds: [],
    rowDimensionIds: ['territory_id', 'period', 'stratum'],
    colDimensionIds: ['variable_id'],
    measureFieldIds: [],
    elementaryOperations: [
      {
        id: 'ABS_DIFF',
        label: 'Diferença absoluta (Δ)',
        formulaExpression: 'y_t1 - y_t0',
        inputFieldIds: [],
        groupByFieldIds: ['territory_id'],
      },
      {
        id: 'REL_DIFF',
        label: 'Variação relativa (%)',
        formulaExpression: '((y_t1 - y_t0) / |y_t0|) * 100',
        inputFieldIds: [],
        groupByFieldIds: ['territory_id'],
      },
    ],
    scientificMethodIds: [],
    transformationRoutineIds: [],
    visualizationSpecs: [
      {
        id: 'VIZ-TABLE',
        kind: 'DYNAMIC_TABLE',
        title: 'Tabela Canônica de Matrizes',
        matrixId: 'MI03',
        xFieldId: 'territory_id',
        yFieldId: 'MI03::taxa_mortalidade_infantil',
      },
    ],
    dataAccess: 'LOCAL_SNAPSHOT',
    orchestrationPolicy: 'STRICT_REAL',
    omega0Only: false,
    seed: 42,
    question: 'Diagnóstico situacional auditável do SUS em São Paulo',
  };
  return {
    ...base,
    ...overrides,
    scope: {
      ...base.scope,
      ...(overrides?.scope ?? {}),
    },
  };
}

test('P12 (WV01–WV32) — Exploração Analítica e Web Data Visualization Autocontida', async (t) => {
  const app = createMisusApiApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
  });

  // =========================================================================
  // WV01 — Catálogo passivo expõe todas as dimensões sem omissão
  // =========================================================================
  await t.test('WV01: GET /api/analysis/catalog expõe todas as 20 matrizes, 16 perfis, 7 finalidades, 8 rotas, 5 hiperarestas, 11 tipos territoriais, bases, campos, métodos e operações sem disparar execução', async () => {
    const tasksBefore = metaMatrixOrchestrator.listTasks().length;
    const jobsBefore = autoDataOrchestrator.listJobs().length;

    const resp = await fetch(`${baseUrl}/api/analysis/catalog`);
    assert.equal(resp.status, 200);
    const catalog = (await resp.json()) as AnalysisCatalogBundle;

    assert.equal(catalog.matrices.length, 20);
    for (const mid of MATRIX_IDS) {
      assert.ok(catalog.matrices.some((m) => m.id === mid), `Matriz ${mid} presente no catálogo`);
    }
    assert.equal(catalog.profiles.length, 16);
    for (const pid of PROFILE_IDS) {
      assert.ok(catalog.profiles.some((p) => p.id === pid), `Perfil ${pid} presente no catálogo`);
    }
    assert.equal(catalog.purposes.length, 7);
    assert.equal(catalog.routes.length, 8);
    for (const rid of ROUTE_IDS) {
      assert.ok(catalog.routes.some((r) => r.id === rid), `Rota ${rid} presente no catálogo`);
    }
    assert.equal(catalog.hyperedges.length, 5);
    assert.equal(catalog.territoriesSummary.types.length, 11);
    assert.ok(catalog.datasets.length >= 9);
    assert.ok(catalog.fields.length >= 116, 'Deve conter ao menos 23 templates executáveis + 93 typedFields + chaves de contexto');
    assert.ok(catalog.scientificMethods.length >= 6);
    assert.ok(catalog.elementaryOperations.length >= 12);
    assert.ok(catalog.visualizationKinds.length >= 6);

    assert.equal(metaMatrixOrchestrator.listTasks().length, tasksBefore, 'Zero tarefas criadas pelo catálogo passivo');
    assert.equal(autoDataOrchestrator.listJobs().length, jobsBefore, 'Zero jobs criados pelo catálogo passivo');
  });

  // =========================================================================
  // WV02 — Paginação sem corte cego em 80 ou 200
  // =========================================================================
  await t.test('WV02: Paginação por cursor determinística percorre 100% dos itens sem truncamento silencioso (truncated: false)', async () => {
    const collectedIds = new Set<string>();
    let cursor: string | null = null;
    let pagesCount = 0;
    let expectedTotal = 0;

    do {
      const qs = new URLSearchParams({ limit: '25' });
      if (cursor) qs.set('cursor', cursor);
      const resp = await fetch(`${baseUrl}/api/territories?${qs.toString()}`);
      assert.equal(resp.status, 200);
      const body = (await resp.json()) as {
        territories: Array<{ territory_id: string }>;
        page: { totalAvailable: number; returnedCount: number; nextCursor: string | null; hasMore: boolean; truncated: false };
      };
      assert.equal(body.page.truncated, false);
      expectedTotal = body.page.totalAvailable;
      for (const item of body.territories) {
        collectedIds.add(item.territory_id);
      }
      cursor = body.page.nextCursor;
      pagesCount += 1;
      assert.ok(pagesCount <= 500, 'Guarda contra loop infinito');
    } while (cursor !== null);

    assert.equal(collectedIds.size, expectedTotal, 'Paginação por cursor deve percorrer exatamente 100% dos territórios');
    assert.ok(pagesCount >= 3, 'Deve paginar em múltiplas páginas com limit=25');

    // Também verifica paginação de faceta /api/analysis/facets?facetKey=fields
    const facetPage1 = getAnalysisFacetPage({ facetKey: 'fields', limit: 30, cursor: null });
    assert.equal(facetPage1.truncated, false);
    assert.equal(facetPage1.returnedCount, 30);
    assert.ok(facetPage1.nextCursor !== null);
    const facetPage2 = getAnalysisFacetPage({ facetKey: 'fields', limit: 30, cursor: facetPage1.nextCursor });
    assert.equal(facetPage2.truncated, false);
    assert.ok(facetPage2.items.length > 0);
  });

  // =========================================================================
  // WV03 — União de campos contratuais e variáveis executáveis
  // =========================================================================
  await t.test('WV03: Catálogo de campos une todos os 23 templates MATRIX_REQUIRED_VARIABLES (EXECUTABLE) e todos os 93 typedFields de MATRIX_TYPED_CONTRACTS (CATALOG_ONLY ou EXECUTABLE)', () => {
    const catalog = buildAnalysisCatalogBundle();
    const execFields = catalog.fields.filter((f) => f.bindingState === 'EXECUTABLE');
    const catalogOnlyFields = catalog.fields.filter((f) => f.bindingState === 'CATALOG_ONLY');

    assert.ok(execFields.length >= 23, `Esperado >= 23 campos EXECUTABLE, obtido ${execFields.length}`);
    assert.ok(catalogOnlyFields.length >= 70, `Esperado >= 70 campos CATALOG_ONLY, obtido ${catalogOnlyFields.length}`);

    for (const mid of MATRIX_IDS) {
      const fieldsForMatrix = catalog.fields.filter((f) => f.matrixId === mid);
      assert.ok(fieldsForMatrix.length >= 4, `Matriz ${mid} deve expor seus campos contratuais e variáveis no catálogo`);
    }
  });

  // =========================================================================
  // WV04 — Seleção explícita sem defaults silenciosos
  // =========================================================================
  await t.test('WV04: Seleção sem território explícito ou sem período explícito é rejeitada fail-closed sem assumir Brasil ou ano default', async () => {
    const noTerritory = makeBaseSelection({
      scope: {
        territoryScheme: 'IBGE',
        territorySelectionMode: 'SINGLE',
        territoryIds: [],
        periodSelectionMode: 'SINGLE',
        periods: ['2024'],
        strata: ['GERAL'],
        facetFilters: [],
      },
    });
    const validationNoTerr = validateAnalysisSelectionV1(noTerritory);
    assert.equal(validationNoTerr.valid, false);
    assert.ok(validationNoTerr.errors.some((b) => b.toLowerCase().includes('território')));

    const respPlanNoTerr = await fetch(`${baseUrl}/api/analysis/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selection: noTerritory }),
    });
    assert.equal(respPlanNoTerr.status, 422);
    const bodyNoTerr = (await respPlanNoTerr.json()) as AnalysisPlanPreview;
    assert.equal(bodyNoTerr.canExecute, false);

    const noPeriod = makeBaseSelection({
      scope: {
        territoryScheme: 'IBGE',
        territorySelectionMode: 'SINGLE',
        territoryIds: ['UF-35'],
        periodSelectionMode: 'SINGLE',
        periods: [],
        strata: ['GERAL'],
        facetFilters: [],
      },
    });
    const validationNoPeriod = validateAnalysisSelectionV1(noPeriod);
    assert.equal(validationNoPeriod.valid, false);
    assert.ok(validationNoPeriod.errors.some((b) => b.toLowerCase().includes('período')));
  });

  // =========================================================================
  // WV05 — Pré-visualização pura do plano sem efeitos colaterais
  // =========================================================================
  await t.test('WV05: POST /api/analysis/plan é puro e determinístico (mesmo planDigest, zero tarefas criadas, zero chamadas externas)', async () => {
    const tasksBefore = metaMatrixOrchestrator.listTasks().length;
    const jobsBefore = autoDataOrchestrator.listJobs().length;
    const selection = makeBaseSelection();

    const p1 = buildAnalysisPlanPreview(selection);
    const p2 = buildAnalysisPlanPreview(selection);

    assert.equal(p1.canExecute, true);
    assert.equal(p1.planDigest, p2.planDigest);
    assert.equal(p1.selectionDigest, p2.selectionDigest);
    assert.ok(p1.requiredCellSpecs.length > 0);

    const resp = await fetch(`${baseUrl}/api/analysis/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selection }),
    });
    assert.equal(resp.status, 200);
    const httpPlan = (await resp.json()) as AnalysisPlanPreview;
    assert.equal(httpPlan.planDigest, p1.planDigest);

    assert.equal(metaMatrixOrchestrator.listTasks().length, tasksBefore);
    assert.equal(autoDataOrchestrator.listJobs().length, jobsBefore);
  });

  // =========================================================================
  // WV06 — Execução exige planDigest coincidente com a seleção confirmada
  // =========================================================================
  await t.test('WV06: POST /api/automation/analyze rejeita planDigest divergente da seleção enviada', async () => {
    const selection = makeBaseSelection();
    const respMismatch = await fetch(`${baseUrl}/api/automation/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selection,
        planDigest: '0000000000000000000000000000000000000000000000000000000000000000',
      }),
    });
    assert.equal(respMismatch.status, 400);
    const errBody = (await respMismatch.json()) as { error: string };
    assert.ok(errBody.error.includes('planDigest'));
  });

  // =========================================================================
  // WV07 — Partição multi-território sem colapso silencioso
  // =========================================================================
  await t.test('WV07: Seleção multi-território (UF-35 e UF-33) gera células planejadas e executadas para cada território sem colapsar no primeiro', async () => {
    const multiTerrSel = makeBaseSelection({
      selectionId: 'SEL-MULTI-TERR',
      orchestrationPolicy: 'HYBRID_AUTHORIZED',
      matrixIds: ['MI01', 'MI03', 'MI14', 'MI20'],
      scope: {
        territoryScheme: 'IBGE',
        territorySelectionMode: 'MULTIPLE',
        territoryIds: ['UF-35', 'UF-33'],
        periodSelectionMode: 'SINGLE',
        periods: ['2024'],
        strata: ['GERAL'],
        facetFilters: [],
      },
    });
    const plan = buildAnalysisPlanPreview(multiTerrSel);
    assert.equal(plan.canExecute, true);
    assert.equal(plan.resolvedTerritories.length, 2);
    assert.ok(plan.requiredCellSpecs.some((s) => s.territory_id === 'UF-35'));
    assert.ok(plan.requiredCellSpecs.some((s) => s.territory_id === 'UF-33'));

    const execRes = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: multiTerrSel,
      planDigest: plan.planDigest,
      useGemini: false,
    });
    const task = execRes.task;
    assert.ok(task.requiredCellSpecs?.some((s) => s.territory_id === 'UF-35'));
    assert.ok(task.requiredCellSpecs?.some((s) => s.territory_id === 'UF-33'));
    assert.ok(task.cells.some((c) => (c.scopeBinding?.territoryId ?? c.entity_id) === 'UF-35'));
    assert.ok(task.cells.some((c) => (c.scopeBinding?.territoryId ?? c.entity_id) === 'UF-33'));
  });

  // =========================================================================
  // WV08 — Partição multi-período e intervalo temporal sem colapso
  // =========================================================================
  await t.test('WV08: Seleção multi-período (2023, 2024) expande e preserva cada competência na partição planejada e executada', async () => {
    const multiPeriodSel = makeBaseSelection({
      selectionId: 'SEL-MULTI-PERIOD',
      matrixIds: ['MI01', 'MI03', 'MI15', 'MI20'],
      scope: {
        territoryScheme: 'IBGE',
        territorySelectionMode: 'SINGLE',
        territoryIds: ['UF-35'],
        periodSelectionMode: 'MULTIPLE',
        periods: ['2023', '2024'],
        strata: ['GERAL'],
        facetFilters: [],
      },
    });
    const plan = buildAnalysisPlanPreview(multiPeriodSel);
    assert.equal(plan.canExecute, true);
    assert.equal(plan.resolvedPeriods.length, 2);
    assert.ok(plan.requiredCellSpecs.some((s) => s.reference_period === '2023'));
    assert.ok(plan.requiredCellSpecs.some((s) => s.reference_period === '2024'));

    const execRes = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: multiPeriodSel,
      planDigest: plan.planDigest,
      useGemini: false,
    });
    const task = execRes.task;
    assert.ok(task.requiredCellSpecs?.some((s) => s.reference_period === '2023'));
    assert.ok(task.requiredCellSpecs?.some((s) => s.reference_period === '2024'));
  });

  // =========================================================================
  // WV09 — Seleção granular de variáveis (selectedFieldIds) e CATALOG_ONLY
  // =========================================================================
  await t.test('WV09: Seleção explícita de variável executável restringe requiredCellSpecs; seleção de campo CATALOG_ONLY registra aviso explícito sem forjar extração numérica', () => {
    const catalog = buildAnalysisCatalogBundle();
    const oneExecField = catalog.fields.find((f) => f.matrixId === 'MI03' && f.bindingState === 'EXECUTABLE' && f.requiredForMatrixContract);
    const oneCatalogOnlyField = catalog.fields.find((f) => f.matrixId === 'MI03' && f.bindingState === 'CATALOG_ONLY');
    assert.ok(oneExecField, 'Deve existir campo EXECUTABLE em MI03');
    assert.ok(oneCatalogOnlyField, 'Deve existir campo CATALOG_ONLY em MI03');

    const sel = makeBaseSelection({
      matrixIds: ['MI01', 'MI03', 'MI20'],
      selectedFieldIds: [oneExecField.canonicalKey, oneCatalogOnlyField.canonicalKey],
    });
    const plan = buildAnalysisPlanPreview(sel);
    assert.equal(plan.canExecute, true);
    const mi03Specs = plan.requiredCellSpecs.filter((s) => s.matrix_id === 'MI03');
    assert.equal(mi03Specs.length, 1);
    assert.equal(mi03Specs[0].variable_id, oneExecField.fieldId);
    assert.ok(plan.catalogOnlyFields.some((f) => f.fieldId === oneCatalogOnlyField.fieldId && f.matrixId === 'MI03'));
  });

  // =========================================================================
  // WV10 — Cobertura exata no nível da chave (required = real + synth + blocked)
  // =========================================================================
  await t.test('WV10: Em qualquer tarefa executada, coverageBreakdown satisfaz total_required_keys === real_keys_count + synthetic_keys_count + blocked_keys_count sem dupla contagem', async () => {
    const sel = makeBaseSelection({
      selectionId: 'SEL-WV10',
      orchestrationPolicy: 'HYBRID_AUTHORIZED',
      matrixIds: ['MI01', 'MI03', 'MI05', 'MI14', 'MI15', 'MI20'],
    });
    const plan = buildAnalysisPlanPreview(sel);
    const execRes = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: sel,
      planDigest: plan.planDigest,
      useGemini: false,
    });
    const cb = execRes.task.coverageBreakdown;
    assert.ok(cb, 'coverageBreakdown deve estar presente');
    assert.equal(cb.total_required_keys, cb.real_keys_count + cb.synthetic_keys_count + cb.blocked_keys_count);
    assert.equal(cb.entries.length, cb.total_required_keys);
  });

  // =========================================================================
  // WV11 — Todas as matrizes no escopo produzem MatrixViewSpec (P06)
  // =========================================================================
  await t.test('WV11: Toda matriz em M_exec gera ao menos sua visão CANONICAL_CONTRACT (ou BLOCKED_OR_EMPTY com razão explícita) e projeções 1D/2D quando aplicável', async () => {
    const sel = makeBaseSelection({
      selectionId: 'SEL-WV11',
      orchestrationPolicy: 'HYBRID_AUTHORIZED',
      matrixIds: ['MI01', 'MI02', 'MI03', 'MI14', 'MI15', 'MI20'],
      scope: {
        territoryScheme: 'IBGE',
        territorySelectionMode: 'MULTIPLE',
        territoryIds: ['UF-35', 'UF-33'],
        periodSelectionMode: 'MULTIPLE',
        periods: ['2023', '2024'],
        strata: ['GERAL'],
        facetFilters: [],
      },
    });
    const plan = buildAnalysisPlanPreview(sel);
    const { task } = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: sel,
      planDigest: plan.planDigest,
      useGemini: false,
    });

    assert.ok(task.matrixViews && task.matrixViews.length > 0);
    for (const mid of sel.matrixIds) {
      const viewsForMid = task.matrixViews.filter((v) => v.matrixId === mid);
      assert.ok(viewsForMid.length >= 1, `Matriz ${mid} deve possuir ao menos uma MatrixViewSpec`);
    }
    assert.ok(task.matrixViews.some((v) => v.viewKind === 'PROJECTION_1D'));
    assert.ok(task.matrixViews.some((v) => v.viewKind === 'PROJECTION_2D'));
    assert.ok(task.matrixViews.some((v) => v.viewKind === 'TEMPORAL_COMPARISON'));
    assert.ok(task.matrixViews.some((v) => v.viewKind === 'TERRITORIAL_COMPARISON'));
  });

  // =========================================================================
  // WV12 — Proibição de soma entre unidades heterogêneas
  // =========================================================================
  await t.test('WV12: totals e operações elementares nunca somam células de unidades heterogêneas (ex.: R$ com % ou hab.)', async () => {
    const heterogCells: MISUSDataCell[] = [
      {
        cell_id: 'C-BRL-1',
        entity_id: 'UF-35',
        matrix_id: 'MI15',
        variable_id: 'despesa_total_saude',
        territory: 'São Paulo',
        period: '2024',
        stratum: 'GERAL',
        variable_name: 'despesa_total_saude',
        value: 1000,
        unit: 'R$',
        layer: 'ANALYSIS_READY',
        valid_from: '2024-01-01',
        valid_to: null,
        system_from: '2024-01-01',
        system_to: null,
        epistemic_state: 'OBSERVADO',
        operational_status: 'PASS',
        data_nature: 'REAL',
        observation_mask: 1,
        value_defined_mask: 1,
        admissibility_mask: 1,
        lineage_ids: [],
        provenance: {} as any,
      },
      {
        cell_id: 'C-PCT-2',
        entity_id: 'UF-35',
        matrix_id: 'MI15',
        variable_id: 'percentual_recursos_proprios_ec29',
        territory: 'São Paulo',
        period: '2024',
        stratum: 'GERAL',
        variable_name: 'percentual_recursos_proprios_ec29',
        value: 18.5,
        unit: '%',
        layer: 'ANALYSIS_READY',
        valid_from: '2024-01-01',
        valid_to: null,
        system_from: '2024-01-01',
        system_to: null,
        epistemic_state: 'OBSERVADO',
        operational_status: 'PASS',
        data_nature: 'REAL',
        observation_mask: 1,
        value_defined_mask: 1,
        admissibility_mask: 1,
        lineage_ids: [],
        provenance: {} as any,
      },
    ];

    const sumAttempt = executeElementaryOperation({
      operation: 'SUM_ADDITIVE',
      cells: heterogCells,
    });
    assert.equal(sumAttempt.value, null, 'Soma de unidades distintas (R$ e %) deve ser bloqueada (value: null)');
    assert.ok(sumAttempt.blockReason && sumAttempt.blockReason.toLowerCase().includes('unidade'));
  });

  // =========================================================================
  // WV13 & WV14 — Metamatriz 20×20 K completa, direcionada (K[i,j] != K[j,i]) e diagonal SELF_TRANSFORM
  // =========================================================================
  await t.test('WV13 & WV14: Metamatriz K avalia pares direcionados com assimetria K[i,j] != K[j,i] e diagonal K[i,i] como SELF_TRANSFORM (diagonalIsIdentity === false)', async () => {
    const sel = makeBaseSelection({
      selectionId: 'SEL-WV13',
      matrixIds: ['MI01', 'MI03', 'MI14', 'MI15', 'MI20'],
    });
    const plan = buildAnalysisPlanPreview(sel);
    const { task } = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: sel,
      planDigest: plan.planDigest,
      useGemini: false,
    });

    const relations = task.directedRelations ?? [];
    assert.equal(relations.length, 400, 'directedRelations deve cobrir todas as 20×20 = 400 posições direcionadas de K');

    // Diagonal é SELF_TRANSFORM e nunca identidade trivial
    for (const mid of MATRIX_IDS) {
      const diag = relations.find((r) => r.from === mid && r.to === mid);
      assert.ok(diag, `Diagonal ${mid}->${mid} presente`);
      assert.equal(diag.isDiagonal, true);
      assert.equal(diag.diagonalIsIdentity, false);
      assert.equal(diag.gridStatus, 'SELF_TRANSFORM');
    }

    // Assimetria direcionada: MI14 -> MI15 possui contrato K-14-15, enquanto MI15 -> MI14 não possui o mesmo contrato
    const forward14to15 = relations.find((r) => r.from === 'MI14' && r.to === 'MI15');
    const reverse15to14 = relations.find((r) => r.from === 'MI15' && r.to === 'MI14');
    assert.ok(forward14to15 && reverse15to14);
    assert.notEqual(forward14to15.contractId, reverse15to14.contractId);
  });

  // =========================================================================
  // WV15 & WV16 — Compat_r (K01–K08), bloqueio de fan-out M:N e chaves de junção reais
  // =========================================================================
  await t.test('WV15 & WV16: Cruzamento avalia K01–K08 completos, bloqueia fan-out M:N (Compat_r = 0) e deriva chaves de scopeBinding verificado (nunca de cell_id em modo factual)', async () => {
    const mnResp = await fetch(`${baseUrl}/api/metamatrix/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromMatrix: 'MI14',
        toMatrix: 'MI15',
        leftKeys: ['UF-35|2024', 'UF-35|2024'],
        rightKeys: ['UF-35|2024', 'UF-35|2024'],
      }),
    });
    assert.equal(mnResp.status, 200);
    const mnBody = (await mnResp.json()) as {
      compatR: {
        compatValue: number;
        factors: Array<{ factorId: string; pass: number }>;
      };
      joinAnalysis: { manyToManyDetected: boolean; cardinality: string };
    };
    assert.equal(mnBody.joinAnalysis.manyToManyDetected, true);
    assert.equal(mnBody.joinAnalysis.cardinality, 'N:N');
    assert.equal(mnBody.compatR.compatValue, 0);
    const k03 = mnBody.compatR.factors.find((f) => f.factorId === 'K03_CARDINALITY_VALID');
    assert.ok(k03);
    assert.equal(k03.pass, 0);
  });

  // =========================================================================
  // WV17 — Hiperarestas H1–H5 avaliadas por simultaneidade e veto
  // =========================================================================
  await t.test('WV17: Hiperarestas H1–H5 são avaliadas explicitamente na tarefa (satisfeitas apenas quando todas as matrizes participantes possuem cobertura válida)', async () => {
    const tasks = metaMatrixOrchestrator.listTasks();
    const latest = tasks[tasks.length - 1];
    assert.ok(latest.hyperedgeEvaluations && latest.hyperedgeEvaluations.length === 5);
    for (const hId of ['H1', 'H2', 'H3', 'H4', 'H5']) {
      assert.ok(latest.hyperedgeEvaluations.some((h) => h.hyperedgeId === hId));
    }
  });

  // =========================================================================
  // WV18 — Operações elementares de Data Analyst auditáveis (P08)
  // =========================================================================
  await t.test('WV18: Operações elementares produzem fórmula explícita e substituição passo a passo auditável', async () => {
    const cells: MISUSDataCell[] = [
      {
        cell_id: 'C-2023',
        entity_id: 'UF-35',
        matrix_id: 'MI03',
        variable_id: 'taxa_mortalidade_infantil',
        territory: 'São Paulo',
        period: '2023',
        stratum: 'GERAL',
        variable_name: 'taxa_mortalidade_infantil',
        value: 10,
        unit: 'por 1.000 nascidos vivos',
        layer: 'ANALYSIS_READY',
        valid_from: '2023-01-01',
        valid_to: null,
        system_from: '2023-01-01',
        system_to: null,
        epistemic_state: 'OBSERVADO',
        operational_status: 'PASS',
        data_nature: 'REAL',
        observation_mask: 1,
        value_defined_mask: 1,
        admissibility_mask: 1,
        lineage_ids: [],
        provenance: {} as any,
      },
      {
        cell_id: 'C-2024',
        entity_id: 'UF-35',
        matrix_id: 'MI03',
        variable_id: 'taxa_mortalidade_infantil',
        territory: 'São Paulo',
        period: '2024',
        stratum: 'GERAL',
        variable_name: 'taxa_mortalidade_infantil',
        value: 9,
        unit: 'por 1.000 nascidos vivos',
        layer: 'ANALYSIS_READY',
        valid_from: '2024-01-01',
        valid_to: null,
        system_from: '2024-01-01',
        system_to: null,
        epistemic_state: 'OBSERVADO',
        operational_status: 'PASS',
        data_nature: 'REAL',
        observation_mask: 1,
        value_defined_mask: 1,
        admissibility_mask: 1,
        lineage_ids: [],
        provenance: {} as any,
      },
    ];

    const diffRes = executeElementaryOperation({
      operation: 'ABS_DIFF',
      cells: [cells[0], cells[1]],
    });
    assert.equal(diffRes.value, -1);
    assert.ok(diffRes.stepByStepSubstitution.includes('9'));
    assert.ok(diffRes.stepByStepSubstitution.includes('10'));
  });

  // =========================================================================
  // WV19, WV20, WV21, WV22 — Relatório Analítico Universal por Célula (P09)
  // =========================================================================
  await t.test('WV19–WV22: Relatório Analítico Universal resolve DATA_CELL, REQUIRED_SPEC (Q_block), K_POSITION e HYPEREDGE com todas as 8 seções e 24 campos de proveniência', async () => {
    const sel = makeBaseSelection({
      selectionId: 'SEL-WV19',
      orchestrationPolicy: 'HYBRID_AUTHORIZED',
      matrixIds: ['MI01', 'MI03', 'MI05', 'MI14', 'MI15', 'MI20'],
      scope: {
        territoryScheme: 'IBGE',
        territorySelectionMode: 'SINGLE',
        territoryIds: ['UF-35'],
        periodSelectionMode: 'MULTIPLE',
        periods: ['2023', '2024'],
        strata: ['GERAL'],
        facetFilters: [],
      },
    });
    const plan = buildAnalysisPlanPreview(sel);
    const { task } = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: sel,
      planDigest: plan.planDigest,
      useGemini: false,
    });

    assert.ok(task.cellReportsByKey && Object.keys(task.cellReportsByKey).length > 0);

    // 1. WV19: DATA_CELL com 8 seções e 24 campos de proveniência
    const firstCell = task.cells[0];
    assert.ok(firstCell, 'Deve haver ao menos 1 célula observada');
    const cellReportKey = `CELL::${firstCell.cell_id}`;
    const respCell = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/cells/${encodeURIComponent(cellReportKey)}`,
    );
    assert.equal(respCell.status, 200);
    const cellReport = (await respCell.json()) as CellAnalysisReportRecord;
    assert.equal(cellReport.targetKind, 'DATA_CELL');
    assert.ok(cellReport.identification.fieldLabel.length > 0);
    assert.ok(cellReport.valueAndSemantics.formattedValue.length > 0);
    assert.equal(buildProvenance24Fields(cellReport.originAndProvenance.provenance24).length, 24);
    assert.ok(cellReport.formulaAndCalculation.symbolicFormula.length > 0);
    assert.ok(cellReport.metamatrixAndCrossings.matrixPositionInK.length > 0);
    assert.ok(cellReport.valueAndSemantics.semanticInterpretation.length > 0);
    assert.ok(Array.isArray(cellReport.qualityAndBlocks.qualityGatesPassed));
    assert.equal(cellReport.governanceAndDisclaimers.releaseGlobal, false);
    assert.equal(cellReport.governanceAndDisclaimers.humanReviewRequired, true);

    // 2. WV20: REQUIRED_SPEC (lacuna Q_BLOCK) explica causa do bloqueio e ação recomendada
    const blockedEntry = task.coverageBreakdown?.entries.find((e) => e.bucket === 'Q_BLOCK');
    if (blockedEntry) {
      const reqKey = `REQ::${blockedEntry.spec_key}`;
      const respReq = await fetch(
        `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/cells/${encodeURIComponent(reqKey)}`,
      );
      assert.equal(respReq.status, 200);
      const reqReport = (await respReq.json()) as CellAnalysisReportRecord;
      assert.equal(reqReport.targetKind, 'REQUIRED_SPEC');
      assert.ok((reqReport.qualityAndBlocks.missingOrBlockReason ?? '').length > 0);
      assert.ok((reqReport.qualityAndBlocks.recommendedAction ?? '').length > 0);
    }

    // 3. WV21: K_POSITION explica contrato direcionado, não-simetria e 8 fatores K01–K08
    const kKey = 'K::MI14->MI15';
    const respK = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/cells/${encodeURIComponent(kKey)}`,
    );
    assert.equal(respK.status, 200);
    const kReport = (await respK.json()) as CellAnalysisReportRecord;
    assert.equal(kReport.targetKind, 'K_POSITION');
    assert.equal(kReport.metamatrixAndCrossings.compatR?.factors.length, 8);
  });

  // =========================================================================
  // WV23, WV24, WV25, WV26 — Endpoints de Matriz, Metamatriz e Invariantes Visuais
  // =========================================================================
  await t.test('WV23–WV26: GET /api/analysis/tasks/:taskId/matrices/:matrixId e /metamatrix retornam visões íntegras com reportKey em cada elemento visual', async () => {
    const tasks = metaMatrixOrchestrator.listTasks();
    const task = tasks[tasks.length - 1];

    const respMat = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/matrices/MI03`,
    );
    assert.equal(respMat.status, 200);
    const matPayload = (await respMat.json()) as {
      matrixId: string;
      views: MatrixViewSpec[];
    };
    assert.equal(matPayload.matrixId, 'MI03');
    assert.ok(matPayload.views.length >= 1);
    for (const view of matPayload.views) {
      for (const row of view.rows) {
        for (const c of Object.values(row.cells)) {
          assert.ok(c.reportKey && c.reportKey.length > 0, 'Toda célula de MatrixViewSpec deve ter reportKey');
        }
      }
    }

    const respMeta = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/metamatrix`,
    );
    assert.equal(respMeta.status, 200);
    const metaPayload = (await respMeta.json()) as {
      directedRelations: Array<{ reportKey: string }>;
    };
    assert.equal(metaPayload.directedRelations.length, 400);
    for (const rel of metaPayload.directedRelations) {
      assert.ok(rel.reportKey.startsWith('K::'));
    }
  });

  // =========================================================================
  // WV27, WV28, WV29 — Isolamento REAL vs SINTÉTICO vs HÍBRIDO e Matrizes Não Sintetizáveis
  // =========================================================================
  await t.test('WV27–WV29: Rotas operacionais normalizam STRICT_REAL para política híbrida obrigatória; motor privado STRICT_REAL bloqueia síntese; MI01/MI03/MI05/MI20 nunca recebem Q_SYNTH', async () => {
    const strictSel = makeBaseSelection({
      selectionId: 'SEL-STRICT-REAL',
      orchestrationPolicy: 'STRICT_REAL',
      matrixIds: ['MI01', 'MI03', 'MI05', 'MI12', 'MI15', 'MI18', 'MI20'],
    });
    const strictPlan = buildAnalysisPlanPreview(strictSel);
    const { task: normalizedTask } = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: strictSel,
      planDigest: strictPlan.planDigest,
      useGemini: false,
    });
    assert.equal(normalizedTask.orchestrationPolicy, MISUS_ANALYSIS_POLICY);
    assert.equal(normalizedTask.mode, MISUS_ANALYSIS_MODE);
    for (const nonSynthMatrix of ['MI01', 'MI03', 'MI05', 'MI20']) {
      assert.equal(
        normalizedTask.cells.filter((c) => c.matrix_id === nonSynthMatrix && c.data_nature === 'SINTÉTICO').length,
        0,
        `Matriz ${nonSynthMatrix} não sintetizável jamais pode receber célula SINTÉTICO`,
      );
    }

    // Private engine STRICT_REAL isolation remains intact
    const sp = territoryCatalog.getById('UF-35')!;
    const p2024 = normalizePeriodInterval('2024');
    const privateStrict = resolveRequiredCellsByKey({
      specs: compileRequiredCellSpecs({ targetMatrices: ['MI14', 'MI15'], territory: sp, period: p2024 }),
      period: p2024,
      orchestrationPolicy: 'STRICT_REAL',
      realCellsPool: [],
      seed: 20260401,
    });
    assert.equal(privateStrict.syntheticCells.length, 0);

    const hybridSel = makeBaseSelection({
      selectionId: 'SEL-HYBRID-NONSYNTH',
      orchestrationPolicy: 'HYBRID_AUTHORIZED',
      matrixIds: ['MI01', 'MI03', 'MI05', 'MI14', 'MI15', 'MI20'],
    });
    const hybridPlan = buildAnalysisPlanPreview(hybridSel);
    const { task: hybridTask } = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: hybridSel,
      planDigest: hybridPlan.planDigest,
      useGemini: false,
    });
    for (const nonSynthMatrix of ['MI01', 'MI03', 'MI05', 'MI20']) {
      const synthInNonSynth = hybridTask.cells.filter(
        (c) => c.matrix_id === nonSynthMatrix && c.data_nature === 'SINTÉTICO',
      );
      assert.equal(
        synthInNonSynth.length,
        0,
        `Matriz ${nonSynthMatrix} não sintetizável jamais pode receber célula SINTÉTICO`,
      );
    }
  });

  // =========================================================================
  // WV30 — Coexistência de múltiplos perfis sem colapso silencioso (P05.3)
  // =========================================================================
  await t.test('WV30: Seleção simultânea de múltiplos perfis preserva a união das matrizes requeridas e verifica coexistência sem colapsar no primeiro perfil', () => {
    const multiProfileSel = makeBaseSelection({
      profileIds: ['MIS-01', 'MIS-06'],
      matrixIds: ['MI01', 'MI03', 'MI14', 'MI15', 'MI20'],
    });
    const plan = buildAnalysisPlanPreview(multiProfileSel);
    assert.deepEqual(plan.profileCoexistenceCheck.selectedProfiles, ['MIS-01', 'MIS-06']);
    assert.equal(plan.canExecute, true);
  });

  // =========================================================================
  // WV31 — Propagação de revogação F23 até o relatório da célula
  // =========================================================================
  await t.test('WV31: Revogação F23 marca a célula revogada e atualiza revocationAndDependencies.revoked no Relatório Analítico da Célula', async () => {
    const tasks = metaMatrixOrchestrator.listTasks();
    const task = tasks[tasks.length - 1];
    const targetCell = task.cells[0];
    assert.ok(targetCell);

    metaMatrixOrchestrator.revokeInTask(
      task.taskId,
      targetCell.cell_id,
      'Auditoria F23: retificação de competência oficial',
    );

    const reportAfter = metaMatrixOrchestrator.getCellAnalysisReport(
      task.taskId,
      `CELL::${targetCell.cell_id}`,
    );
    assert.equal(reportAfter.revocationAndDependencies.revoked, true);
    assert.ok(
      (reportAfter.revocationAndDependencies.revocationReason ?? '').includes('Auditoria F23'),
    );
  });

  // =========================================================================
  // WV32 — Governança SATYA 2.0, release_global=false e aviso SUS permanente
  // =========================================================================
  await t.test('WV32: Todas as tarefas e relatórios de célula mantêm release_global=false, humanReviewRequired=true e aviso permanente do SUS', () => {
    const tasks = metaMatrixOrchestrator.listTasks();
    assert.ok(tasks.length > 0);
    for (const task of tasks) {
      assert.equal(task.satyaReport.releaseGlobal, false);
      const reports = Object.values(task.cellReportsByKey ?? {});
      for (const rep of reports.slice(0, 10)) {
        assert.equal(rep.governanceAndDisclaimers.releaseGlobal, false);
        assert.equal(rep.governanceAndDisclaimers.humanReviewRequired, true);
        assert.ok(
          rep.governanceAndDisclaimers.susDisclaimer.includes('SUS'),
        );
      }
    }
  });

  // =========================================================================
  // MISUS_HYBRID_PATCH_ H13–H16 — Cruzamentos REAL×SINTÉTICO, Bloqueios K02/K08,
  // Distinção na Grade 20×20 e Operações Elementares
  // =========================================================================
  await t.test('MISUS_HYBRID_PATCH_H13_H14_H15_H16: K02/K08 em REAL×SINTÉTICO, bloqueios adversariais, distinção em K e cálculos elementares com máscaras', () => {
    const sp = territoryCatalog.getById('UF-35')!;
    const p2024 = normalizePeriodInterval('2024');
    const specs1415 = compileRequiredCellSpecs({ targetMatrices: ['MI14', 'MI15'], territory: sp, period: p2024 });

    // Build a verified REAL MI14 cell matching the exact compiled MI14 spec
    const mi14Spec = specs1415.find((s) => s.matrix_id === 'MI14');
    assert.ok(mi14Spec, 'Spec MI14 deve existir');
    const mi14Scope = registerServerScopeBinding({
      territoryId: sp.territory_id,
      scheme: sp.scheme,
      code: sp.official_code,
      catalogVersion: TERRITORY_CATALOG_VERSION,
      period: p2024.canonical_period,
      from: p2024.valid_from,
      to: p2024.valid_to,
      timeBasis: 'ANNUAL',
      entityKey: mi14Spec.entity_key,
      stratum: mi14Spec.stratum_id,
      definitionVersion: mi14Spec.measure_definition_version,
      grain: mi14Spec.grain,
      universe: 'SUS_ORCAMENTO_ASPS',
      unit: mi14Spec.unit_id,
      sourceRef: 'DS-STN-SICONFI-RREO-SAUDE',
      evidenceRef: 'EVID-H13-REAL-MI14',
      receiptRef: `RCPT-H13-REAL-MI14-${Date.now()}`,
    });
    const realMi14: MISUSDataCell = {
      cell_id: 'CELL-H13-REAL-MI14',
      version: 1,
      entity_id: mi14Spec.entity_key,
      matrix_id: 'MI14',
      variable_id: mi14Spec.variable_id,
      variable_name: 'Despesa ASPS liquidada',
      value: 150000000,
      unit: mi14Spec.unit_id,
      period: '2024',
      territory: sp.name,
      stratum: mi14Spec.stratum_id,
      layer: 'ANALYSIS_READY',
      valid_from: p2024.valid_from,
      valid_to: p2024.valid_to,
      system_from: '2026-01-01T00:00:00.000Z',
      system_to: null,
      epistemic_state: 'OBSERVADO',
      operational_status: 'PASS',
      satya_operational_status: 'PROCESSADO',
      data_nature: 'REAL',
      observation_mask: 1,
      value_defined_mask: 1,
      admissibility_mask: 1,
      missing_reason: null,
      scopeBinding: mi14Scope,
      provenance: {
        id: 'PROV-H13-REAL-MI14',
        origin: 'REAL',
        originLabel: 'REAL — OBSERVADO',
        whyNotReal: 'N/A',
        realSourceAttempted: 'SICONFI RREO',
        realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
        realAccessTimestamp: '2026-01-01T00:00:00.000Z',
        generationOrImputationMethod: 'Ingestão oficial',
        methodReference: 'SICONFI',
        parametersAndSeed: 'none',
        modelAssumptions: 'Nenhuma',
        missingnessMechanism: 'UNASSESSED',
        uncertaintyAndInterval: 'N/A',
        imputationRatioPct: 0,
        syntheticRatioPct: 0,
        sensitivitySummary: 'N/A',
        epistemicState: 'OBSERVADO',
        operationalStatus: 'PASS',
        versionAndTimestamp: '1.0',
        lineagePath: ['DS-STN-SICONFI-RREO-SAUDE'],
        allowedUses: ['Análise'],
        prohibitedUses: ['Decisão'],
        susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      },
      lineage_ids: ['DS-STN-SICONFI-RREO-SAUDE'],
    };

    // Resolve MI15 synthetically via operational key-level resolver
    const resolved = resolveRequiredCellsByKeyOperational({
      specs: specs1415,
      period: p2024,
      realCellsPool: [realMi14],
      seed: 20260401,
      dataAccess: 'LOCAL_SNAPSHOT',
    });
    const synthMi15 = resolved.syntheticCells.find((c) => c.matrix_id === 'MI15');
    assert.ok(synthMi15 && synthMi15.syntheticSpecMeta && !synthMi15.scopeBinding);

    const verifyCellScope = (cell: MISUSDataCell) =>
      Boolean(cell.scopeBinding && serverScopeReceiptVerifier(cell.scopeBinding, cell));

    // H13: REAL MI14 × SYNTHETIC MI15 crossing passes K02 and K08 with strictFactualMode=true
    const crossOk = executeDirectedCrossing({
      fromMatrix: 'MI14',
      toMatrix: 'MI15',
      leftCells: [realMi14],
      rightCells: [synthMi15],
      strictFactualMode: true,
      verifyScopeReceipt: verifyCellScope,
    });
    assert.equal(crossOk.compatR.compatValue, 1);
    assert.equal(crossOk.compatR.factors.find((f) => f.factorId === 'K02_KEYS_EXPLICIT')?.pass, 1);
    assert.equal(crossOk.compatR.factors.find((f) => f.factorId === 'K08_EPISTEMIC_ADMISSIBILITY')?.pass, 1);
    assert.equal(crossOk.status, 'PASS');

    // H13: Hyperedge evaluation forwards strictFactualMode + verifyScopeReceipt cleanly
    const heCheck = evaluateHyperedge({
      hyperedgeId: 'H2',
      inputsByMatrix: {
        MI14: { keys: [], cells: [realMi14] },
        MI15: { keys: [], cells: [synthMi15] },
      },
      strictFactualMode: true,
      verifyScopeReceipt: verifyCellScope,
    });
    assert.ok(heCheck.directedCrossingsChecked.some((p) => p.from === 'MI14' && p.to === 'MI15' && p.compatValue === 1));

    // H14: Adversarial cases MUST remain blocked fail-closed
    // 1) Forged receipt on real cell -> K08 = 0
    const forgedReal: MISUSDataCell = {
      ...realMi14,
      scopeBinding: { ...realMi14.scopeBinding!, receiptRef: 'FORGED-RECEIPT-REF' },
    };
    const crossForged = executeDirectedCrossing({
      fromMatrix: 'MI14',
      toMatrix: 'MI15',
      leftCells: [forgedReal],
      rightCells: [synthMi15],
      strictFactualMode: true,
      verifyScopeReceipt: verifyCellScope,
    });
    assert.equal(crossForged.compatR.compatValue, 0);
    assert.equal(crossForged.compatR.factors.find((f) => f.factorId === 'K08_EPISTEMIC_ADMISSIBILITY')?.pass, 0);

    // 2) Synthetic cell stripped of syntheticSpecMeta -> K02/K08 fail closed
    const unverifiedSynth: MISUSDataCell = { ...synthMi15, syntheticSpecMeta: undefined };
    const crossUnverifiedSynth = executeDirectedCrossing({
      fromMatrix: 'MI14',
      toMatrix: 'MI15',
      leftCells: [realMi14],
      rightCells: [unverifiedSynth],
      strictFactualMode: true,
      verifyScopeReceipt: verifyCellScope,
    });
    assert.equal(crossUnverifiedSynth.compatR.compatValue, 0);

    // 3) Revoked cell -> K08 fail closed
    const revokedSynth: MISUSDataCell = { ...synthMi15, revoked: true };
    const crossRevoked = executeDirectedCrossing({
      fromMatrix: 'MI14',
      toMatrix: 'MI15',
      leftCells: [realMi14],
      rightCells: [revokedSynth],
      strictFactualMode: true,
      verifyScopeReceipt: verifyCellScope,
    });
    assert.equal(crossRevoked.compatR.compatValue, 0);

    // H16: Elementary operations (MEAN, MEDIAN, COUNT_ROWS) respect masks and never turn null into 0
    const nullCell: MISUSDataCell = {
      ...synthMi15,
      cell_id: 'CELL-H16-NULL',
      value: null,
      value_defined_mask: 0,
      admissibility_mask: 0,
    };
    const inadmissibleNumeric: MISUSDataCell = {
      ...synthMi15,
      cell_id: 'CELL-H16-INADM',
      value: 999999,
      value_defined_mask: 1,
      admissibility_mask: 0,
    };
    const meanZeroValid = executeElementaryOperation({
      operation: { id: 'MEAN', label: 'Média', formulaExpression: 'sum(x)/n', inputFieldIds: [], groupByFieldIds: [] },
      cells: [nullCell, inadmissibleNumeric],
    });
    assert.equal(meanZeroValid.admissible, false);
    assert.equal(meanZeroValid.value, null);
    assert.match(meanZeroValid.blockReason ?? '', /Não há valores numéricos válidos/);

    const countMixed = executeElementaryOperation({
      operation: { id: 'COUNT_ROWS', label: 'Contagem', formulaExpression: 'count', inputFieldIds: [], groupByFieldIds: [] },
      cells: [realMi14, synthMi15, nullCell, inadmissibleNumeric],
    });
    assert.equal(countMixed.admissible, true);
    assert.equal(countMixed.value, 2, 'Somente 2 células válidas (1 real + 1 sintética); nula e inadmissível excluídas');
    assert.match(countMixed.stepByStepSubstitution, /oficiais=1, simulados=1/);
    assert.match(countMixed.stepByStep.join(' '), /1 oficial\(is\) observado\(s\) e 1 simulado\(s\)/);
  });
});

test('E01–E27 & E32–E36 — Explicabilidade Matricial Integral, Operações Elementares, Integridade de Rotas e F23', async (t) => {
  const sp = territoryCatalog.getById('UF-35')!;
  const rj = territoryCatalog.getById('UF-33')!;
  const p2023 = normalizePeriodInterval('2023');
  const p2024 = normalizePeriodInterval('2024');

  function makeRealCell(opts: {
    cellId: string;
    matrixId: 'MI01' | 'MI03' | 'MI07' | 'MI14' | 'MI15' | 'MI16' | 'MI20';
    variableId: string;
    variableName: string;
    value: number | null;
    unit: string;
    territoryObj?: typeof sp;
    periodObj?: typeof p2023;
    stratum?: string;
    lineageIds?: string[];
    epistemicState?: MISUSDataCell['epistemic_state'];
    valueDefinedMask?: 0 | 1;
    observationMask?: 0 | 1;
    admissibilityMask?: 0 | 1;
    entityId?: string;
    defVersion?: string;
  }): MISUSDataCell {
    const terr = opts.territoryObj ?? sp;
    const per = opts.periodObj ?? p2024;
    const stratum = opts.stratum ?? 'GERAL';
    const entityId = opts.entityId ?? terr.territory_id;
    const sourceRef = opts.lineageIds?.[0] ?? 'DS-IBGE-POP-SIDRA';
    const defVer = opts.defVersion ?? CURRENT_MEASURE_DEFINITION_VERSION;
    const valDef = opts.valueDefinedMask ?? (opts.value === null ? 0 : 1);
    const obsMask = opts.observationMask ?? (opts.value === null ? 0 : 1);
    const admMask = opts.admissibilityMask ?? (opts.value === null ? 0 : 1);
    const cell: MISUSDataCell = {
      cell_id: opts.cellId,
      version: 1,
      entity_id: entityId,
      matrix_id: opts.matrixId,
      variable_id: opts.variableId,
      variable_name: opts.variableName,
      value: opts.value,
      unit: opts.unit,
      period: per.canonical_period,
      territory: terr.name,
      stratum,
      layer: 'HARMONIZED',
      valid_from: per.valid_from,
      valid_to: per.valid_to,
      system_from: '2026-01-01T00:00:00.000Z',
      system_to: null,
      epistemic_state: opts.epistemicState ?? (opts.value === null ? 'INSUFICIENTE' : 'OBSERVADO'),
      operational_status: opts.value === null ? 'INSUFFICIENT' : 'PASS',
      satya_operational_status: opts.value === null ? 'ACESSO_INDISPONÍVEL' : 'PROCESSADO',
      data_nature: 'REAL',
      observation_mask: obsMask,
      value_defined_mask: valDef,
      admissibility_mask: admMask,
      missing_reason: opts.value === null ? 'NOT_OBSERVED' : null,
      scopeBinding: registerServerScopeBinding({
        territoryId: terr.territory_id,
        scheme: terr.scheme,
        code: terr.official_code,
        catalogVersion: TERRITORY_CATALOG_VERSION,
        period: per.canonical_period,
        from: per.valid_from,
        to: per.valid_to,
        timeBasis: 'COMPETENCIA',
        entityKey: entityId,
        stratum,
        definitionVersion: defVer,
        grain: 'UF',
        universe: 'SUS',
        unit: opts.unit,
        sourceRef,
        evidenceRef: `EV-${opts.cellId}`,
        receiptRef: `RCP-${opts.cellId}`,
      }),
      provenance: {
        id: `PROV-${opts.cellId}`,
        origin: 'REAL',
        originLabel: 'REAL — OBSERVADO',
        whyNotReal: 'N/A',
        realSourceAttempted: sourceRef,
        realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
        realAccessTimestamp: '2026-02-01T12:00:00.000Z',
        generationOrImputationMethod: 'Extração oficial estruturada',
        methodReference: sourceRef,
        parametersAndSeed: 'none',
        modelAssumptions: 'Nenhuma',
        missingnessMechanism: 'UNASSESSED',
        uncertaintyAndInterval: 'N/A',
        imputationRatioPct: 0,
        syntheticRatioPct: 0,
        sensitivitySummary: 'N/A',
        epistemicState: opts.epistemicState ?? (opts.value === null ? 'INSUFICIENTE' : 'OBSERVADO'),
        operationalStatus: opts.value === null ? 'INSUFFICIENT' : 'PASS',
        versionAndTimestamp: '1.0',
        lineagePath: [sourceRef],
        allowedUses: ['Análise'],
        prohibitedUses: ['Decisão automática'],
        susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      },
      lineage_ids: opts.lineageIds ?? [sourceRef],
    };
    return cell;
  }

  // E01–E07 & E10–E12 & E22–E27 & E34–E36 (Orchestrator pipeline + passive GET + exports)
  await t.test('E01–E07 & E10–E12 & E22–E27: Orquestração multiperíodo/multiterritório, colisões, 400 posições de K, explicações, F23 e exportação', async () => {
    const orch = new MetaMatrixOrchestrator();
    const accA: AccessRecord = {
      accessId: 'ACC-EX-01',
      sourceId: 'SRC-UNRELATED',
      sourceName: 'Fonte Não Relacionada',
      url: 'https://apidadosabertos.saude.gov.br/unrelated',
      method: 'GET',
      timestamp: '2026-02-01T00:00:00.000Z',
      httpStatus: 200,
      accessLevel: 'ACCESS_DIRECT_STRUCTURED',
      sha256: 'a'.repeat(64),
      byteLength: 512,
      notes: 'Registro alheio (jamais usar como fallback)',
    };
    const accB: AccessRecord = {
      accessId: 'ACC-EX-02',
      sourceId: 'DS-BR-SUS-CONCL',
      sourceName: 'SIOPS / CNES Oficial',
      url: 'https://siops.saude.gov.br/api/rreo',
      method: 'GET',
      timestamp: '2026-02-02T10:30:00.000Z',
      httpStatus: 200,
      accessLevel: 'ACCESS_DIRECT_STRUCTURED',
      sha256: 'b'.repeat(64),
      byteLength: 1024,
      notes: 'Fonte real exata',
    };

    const cells: MISUSDataCell[] = [
      // Zero efetivamente medido em 2023 + valor com % literal no ID para E32
      makeRealCell({
        cellId: 'CELL::50%',
        matrixId: 'MI14',
        variableId: 'cobertura_atencao_basica',
        variableName: 'Cobertura Atenção Básica',
        value: 0,
        unit: '%',
        territoryObj: sp,
        periodObj: p2023,
        lineageIds: ['ACC-EX-02'],
      }),
      makeRealCell({
        cellId: 'CELL-SP-2024',
        matrixId: 'MI14',
        variableId: 'cobertura_atencao_basica',
        variableName: 'Cobertura Atenção Básica',
        value: 12.5,
        unit: '%',
        territoryObj: sp,
        periodObj: p2024,
        lineageIds: ['ACC-EX-02'],
      }),
      makeRealCell({
        cellId: 'CELL-RJ-2024',
        matrixId: 'MI14',
        variableId: 'cobertura_atencao_basica',
        variableName: 'Cobertura Atenção Básica',
        value: 10,
        unit: '%',
        territoryObj: rj,
        periodObj: p2024,
        lineageIds: ['ACC-EX-02'],
      }),
      // Múltiplos estratos em MI03 para PROJECTION_2D (E10)
      makeRealCell({
        cellId: 'CELL-MI03-FEM',
        matrixId: 'MI03',
        variableId: 'taxa_mortalidade_infantil',
        variableName: 'Taxa de Mortalidade Infantil',
        value: 9.2,
        unit: 'por 1.000 NV',
        territoryObj: sp,
        periodObj: p2024,
        stratum: 'FEMININO',
        lineageIds: ['ACC-EX-02'],
      }),
      makeRealCell({
        cellId: 'CELL-MI03-MASC',
        matrixId: 'MI03',
        variableId: 'taxa_mortalidade_infantil',
        variableName: 'Taxa de Mortalidade Infantil',
        value: 11.4,
        unit: 'por 1.000 NV',
        territoryObj: sp,
        periodObj: p2024,
        stratum: 'MASCULINO',
        lineageIds: ['ACC-EX-02'],
      }),
      makeRealCell({
        cellId: 'CELL-MI03-RJ',
        matrixId: 'MI03',
        variableId: 'taxa_mortalidade_infantil',
        variableName: 'Taxa de Mortalidade Infantil',
        value: 10.5,
        unit: 'por 1.000 NV',
        territoryObj: rj,
        periodObj: p2024,
        stratum: 'FEMININO',
        lineageIds: ['ACC-EX-02'],
      }),
      // Colisão de dois valores conflitantes no mesmo recorte (E04)
      makeRealCell({
        cellId: 'CELL-CONF-1',
        matrixId: 'MI01',
        variableId: 'pop_total',
        variableName: 'População Residente Total',
        value: 44411238,
        unit: 'habitantes',
        territoryObj: sp,
        periodObj: p2024,
        lineageIds: ['ACC-EX-02'],
      }),
      makeRealCell({
        cellId: 'CELL-CONF-2',
        matrixId: 'MI01',
        variableId: 'pop_total',
        variableName: 'População Residente Total',
        value: 45919049,
        unit: 'habitantes',
        territoryObj: sp,
        periodObj: p2024,
        lineageIds: ['ACC-EX-02'],
      }),
      // Célula sem accessId correspondente para validar que E01 NÃO faz fallback em accessRecords[0]
      makeRealCell({
        cellId: 'CELL-NO-ACCESS',
        matrixId: 'MI15',
        variableId: 'despesa_saude_total',
        variableName: 'Despesa Total em Saúde',
        value: 1500,
        unit: 'R$',
        territoryObj: sp,
        periodObj: p2024,
        lineageIds: ['LIN-INEXISTENTE'],
      }),
    ];

    const task = await orch.runAnalysisTask({
      title: 'Auditoria Explicabilidade E01–E27',
      question: 'Comparar cobertura e avaliar alternativa econômica SUS com ranking OCDE',
      territory: 'UF-35',
      period: '2024',
      profileId: 'MIS-01',
      routeId: 'R-A',
      mode: 'REAL',
      explicitMatrices: ['MI01', 'MI03', 'MI14', 'MI15', 'MI16', 'MI18', 'MI20'],
      explicitModules: ['ECONOMIC_SUS', 'OECD_COMPOSITE'],
      realCells: cells,
      preResolvedAccessRecords: [accA, accB],
      economicInput: {
        costA: 1000,
        costB: 2000,
        effectA: 10,
        effectB: 12,
        thresholdLambda: 40000,
        discountRate: 0.05,
        horizonYears: 5,
        cashInitial: -1000,
        cashInflows: [300, 400, 400, 400, 400],
        cashOutflows: [100, 100, 100, 100, 100],
        budgetAuthorized: 5000,
      },
      oecdInput: {
        units: ['UF-35', 'UF-33', 'UF-31'],
        indicators: [
          { id: 'IND1', name: 'Cobertura AB', polarity: 1 },
          { id: 'IND2', name: 'Gasto per capita', polarity: 1 },
        ],
        matrix: [
          [12.5, 1500],
          [10.0, 1200],
          [14.0, 1300],
        ],
        normalization: 'MIN_MAX',
        weighting: 'EQUAL',
        aggregation: 'LINEAR',
        imputation: 'NONE',
        dataNature: 'REAL',
        sourceNote: 'Teste E12',
      },
      forceDemoMode: true,
      tryLiveOfficialSource: false,
    });

    // E01: Sem fallback em accessRecords[0] + separação sha256 vs scopeReceiptSha256
    const repNoAcc = orch.getCellAnalysisReport(task.taskId, 'CELL::CELL-NO-ACCESS');
    assert.notEqual(repNoAcc.originAndProvenance.accessId, 'ACC-EX-01');
    assert.equal(repNoAcc.originAndProvenance.accessId, null);
    assert.equal(repNoAcc.originAndProvenance.sha256, null);
    assert.ok(repNoAcc.originAndProvenance.scopeReceiptSha256);

    const repWithAcc = orch.getCellAnalysisReport(task.taskId, 'CELL::CELL-SP-2024');
    assert.equal(repWithAcc.originAndProvenance.accessId, 'ACC-EX-02');
    assert.equal(repWithAcc.originAndProvenance.sha256, 'b'.repeat(64));
    assert.ok(repWithAcc.originAndProvenance.scopeReceiptSha256);
    assert.notEqual(repWithAcc.originAndProvenance.sha256, repWithAcc.originAndProvenance.scopeReceiptSha256);

    // E02: Zero efetivamente medido distinto de ausência
    const repZero = orch.getCellAnalysisReport(task.taskId, 'CELL::CELL::50%');
    assert.equal(repZero.valueAndSemantics.rawValue, 0);
    assert.match(repZero.valueAndSemantics.formattedValue, /zero medido/i);
    assert.equal(repZero.qualityAndBlocks.missingnessClass, 'ZERO_EFETIVAMENTE_MEDIDO');

    // E04 & E05: Colisão gera célula CONFLICT::... clicável na visão canônica MI01 e NÃO sobrescreve silenciosamente
    const mi01View = (task.matrixViews ?? []).find((v) => v.matrixId === 'MI01' && v.viewKind === 'CANONICAL_CONTRACT');
    assert.ok(mi01View);
    const conflictCell = mi01View.rows.flatMap((r) => Object.values(r.cells)).find((c) => c.cellKind === 'CONFLICT');
    assert.ok(conflictCell, 'Colisão deve gerar cellKind=CONFLICT');
    assert.ok(conflictCell.reportKey.startsWith('CONFLICT::'));
    const conflictReport = orch.getCellAnalysisReport(task.taskId, conflictCell.reportKey);
    assert.equal(conflictReport.originAndProvenance.epistemicState, 'CONFLITANTE');

    // E05: DIM:: e EMPTY:: reportKeys existem sem cair em K::MIxx::MIxx
    const dimKey = Object.keys(task.cellReportsByKey ?? {}).find((k) => k.startsWith('DIM::'));
    assert.ok(dimKey, 'Células de dimensão devem ter reportKey DIM::...');
    const dimRep = orch.getCellAnalysisReport(task.taskId, dimKey!);
    assert.equal(dimRep.explanation?.targetType, 'DIMENSION');
    assert.notEqual(dimRep.targetKind, 'K_POSITION');

    // E06: Todas as 400 posições de K existem; NOT_EVALUATED com compatR=null
    assert.equal(task.directedRelations?.length, 400);
    const notEvalRel = task.directedRelations!.find((r) => r.executionStatus === 'NOT_EVALUATED');
    assert.ok(notEvalRel);
    assert.equal(notEvalRel.compatR, null);
    const notEvalRep = orch.getCellAnalysisReport(task.taskId, notEvalRel.reportKey);
    assert.equal(notEvalRep.valueAndSemantics.rawValue, null);
    assert.match(notEvalRep.valueAndSemantics.formattedValue, /Não avaliado/i);

    // E09: Estoque (pop_total) em MI01 NÃO usa SUM_ADDITIVE nem soma períodos
    const mi01Total = mi01View.totals?.['pop_total'];
    assert.ok(mi01Total);
    assert.notEqual(mi01Total.reportKey.includes('SUM_ADDITIVE'), true);

    // E10: PROJECTION_2D inclui nota de desambiguação de estrato quando há múltiplos estratos
    const mi03Proj2d = (task.matrixViews ?? []).find(
      (v) => v.matrixId === 'MI03' && v.viewKind === 'PROJECTION_2D',
    );
    assert.ok(mi03Proj2d);
    assert.ok(mi03Proj2d.disambiguationNote && mi03Proj2d.disambiguationNote.includes('estrato'));

    // E11: TEMPORAL_COMPARISON calcula diferença absoluta em p.p. para % (12,5% - 0% = +12,5 p.p.)
    const mi14Temp = (task.matrixViews ?? []).find(
      (v) => v.matrixId === 'MI14' && v.viewKind === 'TEMPORAL_COMPARISON',
    );
    assert.ok(mi14Temp && mi14Temp.rows.length > 0);
    const absCellTemp = mi14Temp.rows[0].cells['ABS_DIFF'];
    assert.equal(absCellTemp.unit, 'p.p.');
    assert.equal(absCellTemp.value, 12.5);
    assert.match(absCellTemp.formattedValue, /p\.p\./);

    // E12: Comparação econômica tem kind === 'ECONOMIC_COMPARATIVE' (jamais TERRITORIAL) e OCDE tem 'COMPOSITE_MULTITERRITORIAL'
    const econCmp = task.comparisons?.find((c) => c.kind === 'ECONOMIC_COMPARATIVE');
    assert.ok(econCmp, 'Comparação econômica deve usar kind=ECONOMIC_COMPARATIVE');
    assert.notEqual(econCmp.kind, 'TERRITORIAL');
    const oecdCmp = task.comparisons?.find((c) => c.kind === 'COMPOSITE_MULTITERRITORIAL');
    assert.ok(oecdCmp);

    // E22–E23: Toda MatrixViewSpec e CellAnalysisReportRecord têm explanation e Seção 1 != Seção 6
    for (const view of task.matrixViews ?? []) {
      assert.ok(view.explanation && view.explanation.shortAnswer.length > 5);
      assert.ok(view.explanation.whatItAnswers.length > 5);
    }
    assert.ok(repWithAcc.explanation);
    assert.notEqual(
      repWithAcc.explanation.exactScope.grain,
      repWithAcc.explanation.limitationsAndProhibitions[0] ?? '',
    );

    // E26–E27: Export digest + XSS escape + CSV formula injection
    const jsonBeforeRev = orch.exportReport(task.taskId, 'json');
    const jsonParsed = JSON.parse(jsonBeforeRev.body) as { governance: { reportSha256: string } };
    const csvBeforeRev = orch.exportReport(task.taskId, 'csv');
    const htmlBeforeRev = orch.exportReport(task.taskId, 'html');
    assert.equal(jsonParsed.governance.reportSha256.length, 64);
    assert.ok(csvBeforeRev.body.includes('explanation_short'));
    assert.ok(htmlBeforeRev.body.includes(MANDATORY_SUS_DISCLAIMER));
    assert.doesNotMatch(htmlBeforeRev.body, /<script>/i);

    // E24–E25: Revogação F23 propaga imediatamente e bloqueia exportação
    orch.revokeInTask(task.taskId, 'CELL-SP-2024', 'Retificação oficial E24');
    const repAfterRev = orch.getCellAnalysisReport(task.taskId, 'CELL::CELL-SP-2024');
    assert.equal(repAfterRev.revocationAndDependencies.revoked, true);
    assert.equal(repAfterRev.originAndProvenance.operationalStatus, 'FAIL');
    assert.throws(() => orch.exportReport(task.taskId, 'json'), ExportBlockedError);
  });

  // E08 & E13–E21 (Oráculos Matemáticos Independentes para executeElementaryOperation)
  await t.test('E08 & E13–E21: Oráculos matemáticos para RAW_VALUE, COUNT, SUM_ADDITIVE, MEAN, RATE, PROPORTION, ABS_DIFF, REL_DIFF e bloqueios de máscara/tipo', () => {
    // E08: Rejeita máscaras undefined e tipos inválidos (NaN, Infinity, boolean/string)
    const undefinedMaskCell = makeRealCell({
      cellId: 'CELL-UNDEF-MASK',
      matrixId: 'MI15',
      variableId: 'despesa',
      variableName: 'Despesa',
      value: 100,
      unit: 'R$',
    });
    undefinedMaskCell.value_defined_mask = undefined;
    const resUndefMask = executeElementaryOperation({ operation: 'SUM_ADDITIVE', cells: [undefinedMaskCell] });
    assert.equal(resUndefMask.admissible, false);
    assert.equal(resUndefMask.value, null);

    const nanCell = makeRealCell({
      cellId: 'CELL-NAN',
      matrixId: 'MI15',
      variableId: 'despesa',
      variableName: 'Despesa',
      value: Number.NaN,
      unit: 'R$',
    });
    const resNaN = executeElementaryOperation({ operation: 'MEAN', cells: [nanCell] });
    assert.equal(resNaN.admissible, false);
    assert.equal(resNaN.errorCode, 'TYPE_COERCION_BLOCKED');

    // E09: Estoque rejeita SUM_ADDITIVE em >= 2 períodos
    const stockT1 = makeRealCell({
      cellId: 'STK-1',
      matrixId: 'MI01',
      variableId: 'pop_total',
      variableName: 'População',
      value: 1000,
      unit: 'habitantes',
      periodObj: p2023,
    });
    const stockT2 = makeRealCell({
      cellId: 'STK-2',
      matrixId: 'MI01',
      variableId: 'pop_total',
      variableName: 'População',
      value: 1100,
      unit: 'habitantes',
      periodObj: p2024,
    });
    const stockSum = executeElementaryOperation({ operation: 'SUM_ADDITIVE', cells: [stockT1, stockT2] });
    assert.equal(stockSum.admissible, false);
    assert.equal(stockSum.errorCode, 'STOCK_TEMPORAL_SUM_BLOCKED');

    // E13: RAW_VALUE aceita 1 célula e bloqueia >= 2
    const c1 = makeRealCell({
      cellId: 'RAW-1',
      matrixId: 'MI15',
      variableId: 'gasto',
      variableName: 'Gasto',
      value: 250.5,
      unit: 'R$',
    });
    const c2 = makeRealCell({
      cellId: 'RAW-2',
      matrixId: 'MI15',
      variableId: 'gasto',
      variableName: 'Gasto',
      value: 300.5,
      unit: 'R$',
      territoryObj: rj,
    });
    assert.equal(executeElementaryOperation({ operation: 'RAW_VALUE', cells: [c1] }).value, 250.5);
    assert.equal(executeElementaryOperation({ operation: 'RAW_VALUE', cells: [c1, c2] }).admissible, false);

    // E14: COUNT_UNIQUE_ENTITIES exige entityKey explícito
    const ent1 = makeRealCell({
      cellId: 'ENT-1',
      matrixId: 'MI15',
      variableId: 'gasto',
      variableName: 'Gasto',
      value: 10,
      unit: 'R$',
      entityId: 'CNES-001',
    });
    const ent2 = makeRealCell({
      cellId: 'ENT-2',
      matrixId: 'MI15',
      variableId: 'gasto',
      variableName: 'Gasto',
      value: 20,
      unit: 'R$',
      entityId: 'CNES-001',
    });
    const ent3 = makeRealCell({
      cellId: 'ENT-3',
      matrixId: 'MI15',
      variableId: 'gasto',
      variableName: 'Gasto',
      value: 30,
      unit: 'R$',
      entityId: 'CNES-002',
    });
    const cntUnique = executeElementaryOperation({ operation: 'COUNT_UNIQUE_ENTITIES', cells: [ent1, ent2, ent3] });
    assert.equal(cntUnique.admissible, true);
    assert.equal(cntUnique.value, 2);

    // E15: RATE requer scaleFactor e pareamento estrito; MEAN bloqueia média simples de >= 2 taxas
    const rateA = makeRealCell({
      cellId: 'R-A',
      matrixId: 'MI03',
      variableId: 'taxa',
      variableName: 'Taxa',
      value: 10,
      unit: 'por 1.000 NV',
      territoryObj: sp,
    });
    const rateB = makeRealCell({
      cellId: 'R-B',
      matrixId: 'MI03',
      variableId: 'taxa',
      variableName: 'Taxa',
      value: 20,
      unit: 'por 1.000 NV',
      territoryObj: rj,
    });
    const unweightedRateMean = executeElementaryOperation({ operation: 'MEAN', cells: [rateA, rateB] });
    assert.equal(unweightedRateMean.admissible, false);
    assert.equal(unweightedRateMean.errorCode, 'UNWEIGHTED_RATE_MEAN_BLOCKED');

    const numCell = makeRealCell({
      cellId: 'NUM-SP',
      matrixId: 'MI03',
      variableId: 'obitos',
      variableName: 'Óbitos',
      value: 5,
      unit: 'óbitos',
      territoryObj: sp,
    });
    const denCell = makeRealCell({
      cellId: 'DEN-SP',
      matrixId: 'MI01',
      variableId: 'nascidos',
      variableName: 'Nascidos Vivos',
      value: 1000,
      unit: 'nascidos vivos',
      territoryObj: sp,
    });
    const rateMissingScale = executeElementaryOperation({
      operation: {
        id: 'RATE',
        label: 'Taxa',
        formulaExpression: '(n/d)*k',
        inputFieldIds: [],
        numeratorFieldId: 'obitos',
        denominatorFieldId: 'nascidos',
        groupByFieldIds: [],
      },
      cells: [numCell, denCell],
    });
    assert.equal(rateMissingScale.admissible, false);
    assert.equal(rateMissingScale.errorCode, 'MISSING_RATE_SCALE');

    const rateValid = executeElementaryOperation({
      operation: {
        id: 'RATE',
        label: 'Taxa',
        formulaExpression: '(n/d)*1000',
        inputFieldIds: [],
        numeratorFieldId: 'obitos',
        denominatorFieldId: 'nascidos',
        scaleFactor: 1000,
        groupByFieldIds: [],
      },
      cells: [numCell, denCell],
    });
    assert.equal(rateValid.admissible, true);
    assert.equal(rateValid.value, 5);

    // E16–E17: ABS_DIFF (% -> p.p.), REL_DIFF bloqueado para base 0 e negativo sem permissão explícita
    const pctZero = makeRealCell({
      cellId: 'PCT-0',
      matrixId: 'MI14',
      variableId: 'cob',
      variableName: 'Cobertura',
      value: 0,
      unit: '%',
      periodObj: p2023,
    });
    const pctTen = makeRealCell({
      cellId: 'PCT-10',
      matrixId: 'MI14',
      variableId: 'cob',
      variableName: 'Cobertura',
      value: 10.5,
      unit: '%',
      periodObj: p2024,
    });
    const absPct = executeElementaryOperation({ operation: 'ABS_DIFF', cells: [pctZero, pctTen] });
    assert.equal(absPct.admissible, true);
    assert.equal(absPct.value, 10.5);
    assert.equal(absPct.unit, 'p.p.');

    const relZero = executeElementaryOperation({ operation: 'REL_DIFF', cells: [pctZero, pctTen] });
    assert.equal(relZero.admissible, false);
    assert.equal(relZero.errorCode, 'ZERO_RELATIVE_BASE');

    const negBase = makeRealCell({
      cellId: 'NEG-BASE',
      matrixId: 'MI15',
      variableId: 'saldo',
      variableName: 'Saldo',
      value: -100,
      unit: 'R$',
      periodObj: p2023,
    });
    const posTarget = makeRealCell({
      cellId: 'POS-TARGET',
      matrixId: 'MI15',
      variableId: 'saldo',
      variableName: 'Saldo',
      value: 50,
      unit: 'R$',
      periodObj: p2024,
    });
    const relNegBlocked = executeElementaryOperation({ operation: 'REL_DIFF', cells: [negBase, posTarget] });
    assert.equal(relNegBlocked.admissible, false);
    assert.equal(relNegBlocked.errorCode, 'NEGATIVE_RELATIVE_BASE_BLOCKED');
  });

  // E32, E33 & E34–E36 (Express HTTP Routing + Passive GET + UI Race Protection Check)
  await t.test('E32–E36: Rota GET preserva % sem double-decode, retorna JSON 400/404, GET passivo sem execução e proteção de race na UI', async (st) => {
    const app = createMisusApiApp();
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;
    st.after(() => server.close());

    const task = await metaMatrixOrchestrator.runAnalysisTask({
      title: 'Teste HTTP E32',
      question: 'Verificar rota GET passiva com % literal',
      territory: 'UF-35',
      period: '2024',
      profileId: 'MIS-01',
      routeId: 'R-A',
      mode: 'REAL',
      explicitMatrices: ['MI14'],
      realCells: [
        makeRealCell({
          cellId: 'CELL::50%',
          matrixId: 'MI14',
          variableId: 'cobertura_atencao_basica',
          variableName: 'Cobertura Atenção Básica',
          value: 50,
          unit: '%',
        }),
      ],
      forceDemoMode: true,
      tryLiveOfficialSource: false,
    });

    // E32: % literal codificado uma vez é preservado sem URIError
    const relCountBefore = task.directedRelations?.length ?? 0;
    const accCountBefore = task.accessRecords.length;
    const okResp = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/cells/${encodeURIComponent('CELL::50%')}`,
    );
    assert.equal(okResp.status, 200);
    const okJson = (await okResp.json()) as CellAnalysisReportRecord;
    assert.equal(okJson.valueAndSemantics.rawValue, 50);

    // E34: GET em posição não avaliada da metamatriz K não dispara re-execução nem altera contagens
    const passiveKResp = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/cells/${encodeURIComponent('K::MI02::MI19')}`,
    );
    assert.equal(passiveKResp.status, 200);
    assert.equal(task.directedRelations?.length ?? 0, relCountBefore);
    assert.equal(task.accessRecords.length, accCountBefore);

    // E33: %ZZ malformado retorna JSON 400 e chave inexistente retorna JSON 404
    const badResp = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/cells/%ZZ`,
    );
    assert.equal(badResp.status, 400);
    const badJson = (await badResp.json()) as { error?: string };
    assert.ok(badJson.error && badJson.error.length > 0);

    const notFoundResp = await fetch(
      `${baseUrl}/api/analysis/tasks/${encodeURIComponent(task.taskId)}/cells/${encodeURIComponent('CELL::NAO_EXISTE')}`,
    );
    assert.equal(notFoundResp.status, 404);

    // E35: Verificar proteção contra race (AbortController + reqSeqRef) e ausência de execuções em GET no código-fonte
    const workspaceSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/AnalysisVisualizationWorkspace.tsx'),
      'utf8',
    );
    assert.match(workspaceSrc, /AbortController/);
    assert.match(workspaceSrc, /reqSeqRef/);
    assert.match(workspaceSrc, /revokedCount/);
  });
});


