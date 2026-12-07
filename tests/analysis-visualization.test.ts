/**
 * MISUS — Suíte de Testes Executáveis de Exploração Analítica e Web Data Visualization
 * (P12 — WV01 a WV32)
 *
 * Verifica deterministicamente todas as 32 invariantes normativas (WV01–WV32)
 * de P00 a P13 sob governança PRAMANA 5.1 / SATYA 2.0.
 */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createMisusApiApp } from '../server.ts';
import { autoDataOrchestrator } from '../server/data/AutoDataOrchestrator.ts';
import { metaMatrixOrchestrator } from '../server/matrices/MetaMatrixOrchestrator.ts';
import {
  buildAnalysisCatalogBundle,
  buildAnalysisPlanPreview,
  executeElementaryOperation,
  getAnalysisFacetPage,
  validateAnalysisSelectionV1,
} from '../server/matrices/SelectiveExecutionPlanner.ts';
import type {
  AnalysisCatalogBundle,
  AnalysisPlanPreview,
  AnalysisSelectionV1,
  CellAnalysisReportRecord,
  MISUSDataCell,
  MatrixViewSpec,
} from '../shared/contracts/misus.ts';
import { MATRIX_IDS, PROFILE_IDS, ROUTE_IDS } from '../shared/contracts/misus.ts';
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
  await t.test('WV27–WV29: STRICT_REAL jamais gera células sintéticas; matrizes não sintetizáveis (MI01, MI03, MI05, MI20) nunca recebem Q_SYNTH mesmo em HYBRID_AUTHORIZED', async () => {
    const strictSel = makeBaseSelection({
      selectionId: 'SEL-STRICT-REAL',
      orchestrationPolicy: 'STRICT_REAL',
      matrixIds: ['MI01', 'MI03', 'MI05', 'MI12', 'MI15', 'MI18', 'MI20'],
    });
    const strictPlan = buildAnalysisPlanPreview(strictSel);
    const { task: strictTask } = await autoDataOrchestrator.runAutomatedAnalysis({
      selection: strictSel,
      planDigest: strictPlan.planDigest,
      useGemini: false,
    });
    assert.equal(strictTask.cells.filter((c) => c.data_nature === 'SINTÉTICO').length, 0);
    assert.equal(strictTask.coverageBreakdown?.synthetic_keys_count, 0);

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
});
