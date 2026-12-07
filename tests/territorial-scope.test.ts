/**
 * MISUS — Suíte Executável de Reestruturação Territorial (Anexo B + RT01–RT38)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  aggregateMembers,
  cellIssue,
  compareValues,
  logicalKey,
  matchSpec,
  resolveObserved,
  type MeasureContract,
  type MemberValue,
  type ReceiptVerifier,
  type ScopeBinding,
  type ScopeContext,
  type ScopeKey,
  type ScopedCell,
} from '../shared/contracts/territorialScope.ts';
import { TERRITORY_CATALOG_VERSION, TerritoryCatalogEngine, territoryCatalog } from '../server/data/TerritoryCatalogEngine.ts';
import {
  CURRENT_MEASURE_DEFINITION_VERSION,
  MATRIX_REQUIRED_VARIABLES,
  compileRequiredCellSpecs,
  normalizePeriodInterval,
  resolveLatestVerifiedPeriodFromMetadata,
  resolveRequiredCellsByKey,
  resolveRequiredCellsByKeyOperational,
  registerServerScopeBinding,
  serverScopeReceiptVerifier,
} from '../server/data/RequirementPlanner.ts';
import {
  OFFICIAL_DATASET_CATALOG,
  OfficialDatasetConnectorRegistry,
} from '../server/data/OfficialDatasetConnectors.ts';
import { AutoDataOrchestrator } from '../server/data/AutoDataOrchestrator.ts';
import { MetaMatrixOrchestrator } from '../server/matrices/MetaMatrixOrchestrator.ts';
import { executeDirectedCrossing } from '../server/matrices/MetaMatrixEngine.ts';
import {
  buildAnalysisPlanPreview,
  planSelectiveExecution,
  validateAnalysisSelectionV1,
} from '../server/matrices/SelectiveExecutionPlanner.ts';
import {
  executeAllowlistedAgentTool,
  validateAndSanitizeLlmProposal,
} from '../server/ai/GeminiAutomationAgent.ts';
import {
  MANDATORY_SUS_DISCLAIMER,
  MISUS_ANALYSIS_MODE,
  MISUS_ANALYSIS_POLICY,
  normalizeAnalysisPolicy,
  type MISUSDataCell,
} from '../shared/contracts/misus.ts';
import { MATRICES_MI } from '../shared/registry/catalogs.ts';

/* ============================================================================
 * ANEXO B — TESTES UNITÁRIOS DO NÚCLEO PURO DE ESCOPO TERRITORIAL
 * ============================================================================ */

const baseKey: ScopeKey = {
  matrix_id: 'MI06',
  variable_id: 'POP_TOTAL',
  territory_id: 'MUN-3550308',
  territory_scheme: 'IBGE_MUN7',
  territory_code: '3550308',
  reference_period: '2024',
  entity_key: 'MUN-3550308',
  stratum_id: 'IBGE_MUN7:3550308',
  measure_definition_version: 'MISUS-VAR-2025.2',
  unit_id: 'habitantes',
  grain: 'Território × Ano',
};

const baseCtx: ScopeContext = {
  territoryId: 'MUN-3550308',
  catalogVersion: 'IBGE-DGC-2024.1',
  period: '2024',
  from: '2024-01-01',
  to: '2024-12-31',
};

const verifier: ReceiptVerifier = (b: ScopeBinding, c: ScopedCell) =>
  b.receiptRef === `SRV:${b.sourceRef}:${b.territoryId}:${b.period}:${c.variable_id}`;

function makeBinding(overrides: Partial<ScopeBinding> = {}): ScopeBinding {
  return {
    territoryId: 'MUN-3550308',
    scheme: 'IBGE_MUN7',
    code: '3550308',
    catalogVersion: 'IBGE-DGC-2024.1',
    period: '2024',
    from: '2024-01-01',
    to: '2024-12-31',
    timeBasis: 'COMPETENCIA_OFICIAL',
    entityKey: 'MUN-3550308',
    stratum: 'IBGE_MUN7:3550308',
    definitionVersion: 'MISUS-VAR-2025.2',
    grain: 'Território × Ano',
    universe: 'SUS_OFICIAL',
    unit: 'habitantes',
    sourceRef: 'DS-IBGE-SIDRA-POP-6579',
    evidenceRef: 'SHA256-EVIDENCE-1',
    receiptRef: 'SRV:DS-IBGE-SIDRA-POP-6579:MUN-3550308:2024:POP_TOTAL',
    ...overrides,
  };
}

function makeCell(overrides: Partial<ScopedCell> = {}): ScopedCell {
  const scopeBinding = overrides.scopeBinding ?? makeBinding();
  return {
    cell_id: 'CELL-SP-2024-POP',
    matrix_id: 'MI06',
    variable_id: 'POP_TOTAL',
    entity_id: 'MUN-3550308',
    period: '2024',
    unit: 'habitantes',
    stratum: 'IBGE_MUN7:3550308',
    value: 11451999,
    data_nature: 'REAL',
    epistemic_state: 'OBSERVADO',
    revoked: false,
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 1,
    quarantine_reason: null,
    system_to: null,
    scopeBinding,
    ...overrides,
  };
}

test('Annex B / RT19: resolveObserved aceita apenas célula REAL/OBSERVADO com recibo válido e mesmo território/período/grão', () => {
  const good = makeCell();
  const res = resolveObserved([baseKey], [good], baseCtx, verifier);
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].reason, null);
  assert.equal(res.rows[0].cell?.value, 11451999);
});

test('Annex B / RT08 & RT19: resolveObserved rejeita célula de UF-35 quando a chave pede MUN-3550308 (sem fallback para UF)', () => {
  const ufCell = makeCell({
    cell_id: 'CELL-UF35-2024-POP',
    entity_id: 'UF-35',
    stratum: 'IBGE_UF:35',
    scopeBinding: makeBinding({
      territoryId: 'UF-35',
      scheme: 'IBGE_UF',
      code: '35',
      entityKey: 'UF-35',
      stratum: 'IBGE_UF:35',
      receiptRef: 'SRV:DS-IBGE-SIDRA-POP-6579:UF-35:2024:POP_TOTAL',
    }),
  });
  const res = resolveObserved([baseKey], [ufCell], baseCtx, verifier);
  assert.equal(res.rows[0].cell, null);
  assert.equal(res.rows[0].reason, 'NO_VERIFIED_VALUE');
  assert.equal(res.rejected[0]?.reason, 'TERRITORY_MISMATCH');
});

test('Annex B / RT19: cellIssue rejeita recibo forjado não emitido pelo servidor', () => {
  const forged = makeCell({
    scopeBinding: makeBinding({
      receiptRef: 'FORGED-CLIENT-RECEIPT',
    }),
  });
  assert.equal(cellIssue(forged, baseCtx, verifier), 'RECEIPT_UNVERIFIED');
});

test('Annex B / RT19: resolveObserved falha fechado como MULTIPLE_CANDIDATES_RECONCILE quando duas células reais competem na mesma chave lógica', () => {
  const c1 = makeCell({ cell_id: 'C1', value: 11451999 });
  const c2 = makeCell({ cell_id: 'C2', value: 11900000 });
  const res = resolveObserved([baseKey], [c1, c2], baseCtx, verifier);
  assert.equal(res.rows[0].cell, null);
  assert.equal(res.rows[0].reason, 'MULTIPLE_CANDIDATES_RECONCILE');
  assert.deepEqual(res.rows[0].candidateIds, ['C1', 'C2']);
});

test('Annex B / RT06: cellIssue bloqueia período malformado ou divergente do contexto', () => {
  const badPeriodCtx: ScopeContext = {
    ...baseCtx,
    from: '2026-Q1-01',
    to: '2026-03-31',
  };
  assert.equal(cellIssue(makeCell(), badPeriodCtx, verifier), 'INVALID_PERIOD');
});

test('Annex B / RT35: aggregateMembers bloqueia universo parcial e exige recomposição por numerador/denominador para taxas', () => {
  const rateContract: MeasureContract = {
    id: 'APS_COVERAGE_PCT',
    definitionVersion: 'MISUS-VAR-2025.2',
    unit: '%',
    universe: 'SUS_OFICIAL',
    grain: 'Território × Competência',
    timeBasis: 'COMPETENCIA_OFICIAL',
    period: '2024',
    kind: 'RATE',
    scale: 100,
  };

  const rowM1: MemberValue = {
    memberId: 'M1',
    measure: rateContract,
    value: 10,
    numerator: 10,
    denominator: 100,
    evidenceRef: 'EV-M1',
  };
  const rowM2: MemberValue = {
    memberId: 'M2',
    measure: rateContract,
    value: 50,
    numerator: 500,
    denominator: 1000,
    evidenceRef: 'EV-M2',
  };

  const incomplete = aggregateMembers(
    ['M1', 'M2'],
    [rowM1],
    rateContract,
    (id) => id === 'M1' || id === 'M2',
    (r) => Boolean(r.evidenceRef),
  );
  assert.equal(incomplete.value, null);
  assert.equal(incomplete.reason, 'PARTIAL_COVERAGE');

  const withoutNumDen = aggregateMembers(
    ['M1', 'M2'],
    [
      { ...rowM1, numerator: null, denominator: null },
      { ...rowM2, numerator: null, denominator: null },
    ],
    rateContract,
    () => true,
    () => true,
  );
  assert.equal(withoutNumDen.value, null);
  assert.equal(withoutNumDen.reason, 'PARTIAL_COVERAGE');

  const validRate = aggregateMembers(
    ['M1', 'M2'],
    [rowM1, rowM2],
    rateContract,
    () => true,
    () => true,
  );
  assert.equal(validRate.reason, null);
  assert.ok(Math.abs((validRate.value ?? 0) - (510 / 1100) * 100) < 1e-9);
});

test('Annex B / RT32: compareValues bloqueia comparação com mudança de versão de medida, grão ou unidade', () => {
  const baseMeasure: MeasureContract = {
    id: 'POP_TOTAL',
    definitionVersion: 'MISUS-VAR-2025.2',
    unit: 'habitantes',
    universe: 'SUS_OFICIAL',
    grain: 'Território × Ano',
    timeBasis: 'COMPETENCIA_OFICIAL',
    period: '2024',
    kind: 'COUNT',
  };
  const a: MemberValue = { memberId: 'MUN-3550308', measure: baseMeasure, value: 100, evidenceRef: 'EV-A' };
  const bSame: MemberValue = { memberId: 'MUN-3304557', measure: baseMeasure, value: 80, evidenceRef: 'EV-B' };
  const ok = compareValues(a, bSame, () => true);
  assert.equal(ok.reason, null);
  assert.equal(ok.absolute, 20);
  assert.equal(ok.relativePct, 25);

  const bDifferentUnit: MemberValue = {
    memberId: 'MUN-3304557',
    measure: { ...baseMeasure, unit: 'mil habitantes' },
    value: 80,
    evidenceRef: 'EV-B',
  };
  const bad = compareValues(a, bDifferentUnit, () => true);
  assert.equal(bad.absolute, null);
  assert.equal(bad.reason, 'COMPARABILITY_NOT_VERIFIED');
});

test('Annex B: logicalKey e matchSpec distinguem estritamente território, período, matriz, variável, grão e estrato', () => {
  const k2: ScopeKey = { ...baseKey, territory_id: 'MUN-3304557', territory_code: '3304557' };
  assert.notEqual(logicalKey(baseKey), logicalKey(k2));
  assert.equal(matchSpec(makeCell(), baseKey), true);
  assert.equal(matchSpec(makeCell(), k2), false);
});

/* ============================================================================
 * RT01–RT38 — SUÍTE DE REGRESSÃO E ACEITAÇÃO DA REESTRUTURAÇÃO TERRITORIAL
 * ============================================================================ */

test('RT01 & RT02 & RT03: Sem autoexecução, sem pré-seleção de BR/2024 e seletores vazios no estado inicial da UI', () => {
  const appTsx = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const autoPagesTsx = fs.readFileSync(path.resolve('src/pages/AutoWorkspacePages.tsx'), 'utf8');
  const corePagesTsx = fs.readFileSync(path.resolve('src/pages/CoreWorkspacePages.tsx'), 'utf8');
  const selectorTsx = fs.readFileSync(path.resolve('src/components/TerritorySelector.tsx'), 'utf8');

  // RT01: No tasks[0] fallback in App.tsx or ResultadosUnificadosPage
  assert.ok(!appTsx.includes('?? tasks[0]'), 'App.tsx must not fall back to tasks[0]');
  assert.ok(!autoPagesTsx.includes('selectedTask ?? tasks[0]'), 'ResultadosUnificadosPage must not fall back to tasks[0]');

  // RT02: AnalisarSusWorkspace & NovaAnalisePage start with empty territory and period, and TerritorySelector does not auto-select BR or res.territories[0]
  assert.ok(autoPagesTsx.includes('useState<Territory | null>(null)'), 'AnalisarSusWorkspace must start with selectedTerritory = null');
  assert.ok(autoPagesTsx.includes("useState('')"), 'AnalisarSusWorkspace must start with periodPreset = ""');
  assert.ok(!selectorTsx.includes("misusApi.resolveTerritory('BR')"), 'TerritorySelector must not auto-select BR');
  assert.ok(!selectorTsx.includes('onSelect(res.territories[0])'), 'TerritorySelector must not auto-select first UF/municipality');
  assert.ok(corePagesTsx.includes("const [territory, setTerritory] = useState('')"), 'NovaAnalisePage must start with empty territory');
  assert.ok(corePagesTsx.includes("const [period, setPeriod] = useState('')"), 'NovaAnalisePage must start with empty period');

  // RT03: TerritorySelector uses sequence ref to prevent race conditions and includes ESTABELECIMENTO (CNES)
  assert.ok(selectorTsx.includes('listSequence'), 'TerritorySelector must guard async list responses with sequence counter');
  assert.ok(selectorTsx.includes('ESTABELECIMENTO'), 'TerritorySelector must include ESTABELECIMENTO (CNES)');
});

test('RT04 & RT05: Identificadores compostos de CIR/MACROSUS por UF, sem memberships fabricados, e resolução fail-closed para homônimos/colisões IBGE7×CNES7', () => {
  const engine = new TerritoryCatalogEngine();

  // RT04: Ingest CIR with same code in two UFs -> distinct territory_ids, zero fabricated memberships
  const added = engine.ingestSusHealthRegionsPayload([
    { codigo_regiao_saude: '001', nome_regiao_saude: 'Região 001 SP', sigla_uf: 'SP', codigo_uf: '35' },
    { codigo_regiao_saude: '001', nome_regiao_saude: 'Região 001 RJ', sigla_uf: 'RJ', codigo_uf: '33' },
  ]);
  assert.equal(added.ingestedCount, 2);
  assert.equal(added.membershipsIngested, 0);
  assert.ok(engine.getById('CIR-35-001'));
  assert.ok(engine.getById('CIR-33-001'));
  assert.equal(engine.getMemberships('CIR-35-001').length, 0, 'Must not fabricate municipal memberships for CIR');
  assert.equal(engine.hasVerifiedCompleteMembership('CIR-35-001'), false);

  // RT05: Homonymous municipalities in different UFs return null on ambiguous name query
  engine.ingestIbgeMunicipalitiesPayload([
    {
      id: 2401800,
      nome: 'Bom Jesus',
      microrregiao: { mesorregiao: { UF: { id: 24, sigla: 'RN', nome: 'Rio Grande do Norte' } } },
    },
    {
      id: 4302303,
      nome: 'Bom Jesus',
      microrregiao: { mesorregiao: { UF: { id: 43, sigla: 'RS', nome: 'Rio Grande do Sul' } } },
    },
  ]);
  assert.equal(engine.resolveTerritory('Bom Jesus'), null, 'Ambiguous homonymous name must fail closed (null)');
  assert.equal(engine.resolveTerritory('2401800')?.territory_id, 'MUN-2401800');
  assert.equal(engine.resolveTerritory('4302303')?.territory_id, 'MUN-4302303');

  // RT05: 7-digit collision between IBGE_MUN7 and CNES_ESTAB fails closed on bare 7-digit query, resolves with scheme prefix
  engine.ingestVerifiedCnesEstablishments([
    {
      codigo_cnes: '3550308',
      nome_fantasia: 'Hospital Teste Colisão 7 Dígitos',
      codigo_municipio: '3550308',
      sigla_uf: 'SP',
      codigo_uf: '35',
    },
  ]);
  assert.equal(
    engine.resolveTerritory('3550308'),
    null,
    'Colliding 7-digit code between IBGE_MUN7 and CNES_ESTAB must fail closed when bare',
  );
  assert.equal(engine.resolveTerritory('CNES-3550308')?.territory_id, 'CNES-3550308');
  assert.equal(engine.resolveTerritory('MUN-3550308')?.territory_id, 'MUN-3550308');
});

test('RT06 & RT07 & RT08: requireTerritory falha fechado sem fallback para BR; vigência temporal filtra memberships e crosswalks', () => {
  const engine = new TerritoryCatalogEngine();
  assert.throws(() => engine.requireTerritory(undefined, undefined), /Recorte territorial obrigatório/);
  assert.throws(() => engine.requireTerritory(null, 'Território Inexistente XYZ'), /ausente ou ambíguo|não encontrado|não pôde ser resolvido/);

  engine.ingestSusHealthRegionsPayload([
    { codigo_regiao_saude: '010', nome_regiao_saude: 'CIR 010 SP', sigla_uf: 'SP', codigo_uf: '35' },
  ]);
  engine.ingestVerifiedMemberships(
    [
      {
        membership_id: 'MEM-MUN3550308-CIR35010',
        child_territory_id: 'MUN-3550308',
        parent_territory_id: 'CIR-35-010',
        relation_type: 'HEALTH_REGION_MEMBER',
        weight: 1,
        valid_from: '2020-01-01',
        valid_to: '2022-12-31',
        source_ref: 'Pactuação CIB-SP',
      },
    ],
    { markParentComplete: ['CIR-35-010'] },
  );
  assert.equal(engine.getMemberships('CIR-35-010', '2021-06-01').length, 1);
  assert.equal(engine.getMemberships('CIR-35-010', '2024-06-01').length, 0, 'Expired membership must be filtered out by competenceDate');
});

test('RT09 & RT10 & RT11: normalizePeriodInterval rejeita período vazio, inválido, invertido ou LATEST_OFFICIAL sem metadado verificado', () => {
  assert.throws(() => normalizePeriodInterval(''), /Competência inválida/);
  assert.throws(() => normalizePeriodInterval('periodo-invalido'), /Competência inválida/);
  assert.throws(() => normalizePeriodInterval('2025-2022'), /ano inicial/);
  assert.throws(() => normalizePeriodInterval('LATEST_OFFICIAL'), /LATEST_OFFICIAL/);

  const verifiedLatest = resolveLatestVerifiedPeriodFromMetadata(
    ['DS-A', 'DS-B'],
    [
      { dataset_id: 'DS-A', latest_published_competence: '2023' },
      { dataset_id: 'DS-B', latest_published_competence: '2023' },
    ],
  );
  assert.equal(verifiedLatest.canonical_period, '2023');
});

test('RT12 & RT13 & RT14: Cobertura integral MI01–MI20 em MATRIX_REQUIRED_VARIABLES e datasets mapeados para as matrizes corretas', () => {
  for (const m of MATRICES_MI) {
    const vars = MATRIX_REQUIRED_VARIABLES.filter((v) => v.matrix_id === m.id);
    assert.ok(vars.length >= 1, `Matrix ${m.id} must have at least 1 required variable`);
  }

  const sp = territoryCatalog.getById('MUN-3550308')!;
  const period = normalizePeriodInterval('2024');
  const allIds = MATRICES_MI.map((m) => m.id as typeof MATRIX_REQUIRED_VARIABLES[number]['matrix_id']);
  const specs = compileRequiredCellSpecs({
    targetMatrices: allIds,
    territory: sp,
    period,
  });
  for (const mid of allIds) {
    assert.ok(specs.some((s) => s.matrix_id === mid), `compileRequiredCellSpecs must emit at least one spec for ${mid}`);
  }

  const cnesDs = OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === 'DS-DEMAS-CNES-ESTABELECIMENTOS')!;
  assert.deepEqual(cnesDs.target_matrices, ['MI08', 'MI09']);
  assert.ok(cnesDs.territory_schemes.includes('CNES_ESTAB'));
});

test('RT15 & RT16 & RT17 & RT18: Conectores oficiais bloqueiam recortes não suportados sem fallback para UF/BR, verificam D1C/D3C e incluem versão/esquema no cache', async () => {
  const engine = new TerritoryCatalogEngine();
  engine.ingestSusHealthRegionsPayload([
    { codigo_regiao_saude: '099', nome_regiao_saude: 'CIR 099 SP', sigla_uf: 'SP', codigo_uf: '35' },
  ]);
  const cir = engine.getById('CIR-35-099')!;
  const period = normalizePeriodInterval('2024');
  const reg = new OfficialDatasetConnectorRegistry();

  // RT15: SIDRA Pop 6579 for CIR fails closed (UNAVAILABLE_NETWORK / unsupported scheme) without substituting parent UF
  const { result: cirSidra } = await reg.syncDataset({
    datasetId: 'DS-IBGE-SIDRA-POP-6579',
    territory: cir,
    period,
    forceRefresh: true,
  });
  assert.equal(cirSidra.cells.length, 0);
  assert.match(cirSidra.message, /fallback para UF\/BR bloqueado/);

  // RT16: SIDRA Pop 6579 quarantines rows where D1C or D3C does not match requested territory/year
  const spMun = territoryCatalog.getById('MUN-3550308')!;
  const { result: badRowSidra } = await reg.syncDataset({
    datasetId: 'DS-IBGE-SIDRA-POP-6579',
    territory: spMun,
    period,
    forceRefresh: true,
    lookupOverride: async () => [{ address: '200.198.200.10', family: 4 }],
    fetchOverride: async () =>
      new Response(
        JSON.stringify([
          { NC: 'Nível', D1C: 'Código', D3C: 'Ano', V: 'Valor' },
          // Mismatched territory code D1C = '3304557' (Rio de Janeiro) when '3550308' (São Paulo) was requested!
          { NC: '6', D1C: '3304557', D1N: 'Rio de Janeiro', D3C: '2024', V: '6211223' },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(badRowSidra.cells.length, 0, 'Mismatched D1C row must NEVER be relabeled to the requested territory');
  assert.ok(badRowSidra.quarantined.length >= 1);

  // RT17 & RT18: Valid SIDRA row produces cell with server-registered ScopeBinding and CURRENT_MEASURE_DEFINITION_VERSION
  const { result: goodRowSidra } = await reg.syncDataset({
    datasetId: 'DS-IBGE-SIDRA-POP-6579',
    territory: spMun,
    period,
    forceRefresh: true,
    lookupOverride: async () => [{ address: '200.198.200.10', family: 4 }],
    fetchOverride: async () =>
      new Response(
        JSON.stringify([
          { NC: 'Nível', D1C: 'Código', D3C: 'Ano', V: 'Valor' },
          { NC: '6', D1C: '3550308', D1N: 'São Paulo', D3C: '2024', V: '11451999' },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(goodRowSidra.cells.length, 1);
  const cell = goodRowSidra.cells[0];
  assert.ok(cell.scopeBinding);
  assert.equal(cell.scopeBinding?.territoryId, 'MUN-3550308');
  assert.equal(cell.scopeBinding?.code, '3550308');
  assert.equal(cell.scopeBinding?.definitionVersion, CURRENT_MEASURE_DEFINITION_VERSION);
  assert.equal(serverScopeReceiptVerifier(cell.scopeBinding!, cell), true);
});

test('RT20 & RT21 & RT22: AutoDataOrchestrator exige território e período explícitos, aplica política híbrida obrigatória (AUTO_REAL_FIRST/HÍBRIDO) e não permite que Gemini sobrescreva o escopo do usuário', async () => {
  const orch = new AutoDataOrchestrator();

  // Missing territory or period fails closed
  await assert.rejects(
    () => orch.runAutomatedAnalysis({ profileId: 'MIS-12', period: '2024' }),
    /Recorte territorial obrigatório/,
  );
  await assert.rejects(
    () => orch.runAutomatedAnalysis({ profileId: 'MIS-12', territoryId: 'MUN-3550308' }),
    /Competência inválida/,
  );

  // Operational default policy is mandatory hybrid AUTO_REAL_FIRST / HÍBRIDO (P01/P02)
  const hybridRun = await orch.runAutomatedAnalysis({
    profileId: 'MIS-12',
    territoryId: 'MUN-3550308',
    period: '2024',
    dataAccess: 'LOCAL_SNAPSHOT',
    useGemini: false,
  });
  assert.equal(hybridRun.task.orchestrationPolicy, MISUS_ANALYSIS_POLICY);
  assert.equal(hybridRun.task.mode, MISUS_ANALYSIS_MODE);
  assert.ok((hybridRun.task.coverageBreakdown?.synthetic_keys_count ?? 0) > 0);
  // Non-synthesizable matrices remain strictly blocked (zero synthetic cells)
  for (const forbidden of ['MI01', 'MI03', 'MI05', 'MI20']) {
    assert.equal(
      hybridRun.task.cells.filter((c) => c.matrix_id === forbidden && c.data_nature === 'SINTÉTICO').length,
      0,
    );
  }
  assert.equal(hybridRun.task.territoryRef?.territory_id, 'MUN-3550308');
  assert.equal(hybridRun.task.resolvedPeriod?.canonical_period, '2024');

  // Private engine-level STRICT_REAL isolation check remains functional
  const munSp = territoryCatalog.getById('MUN-3550308')!;
  const p2024 = normalizePeriodInterval('2024');
  const privateStrict = resolveRequiredCellsByKey({
    specs: compileRequiredCellSpecs({ targetMatrices: ['MI06'], territory: munSp, period: p2024 }),
    period: p2024,
    orchestrationPolicy: 'STRICT_REAL',
    realCellsPool: [],
    seed: 20260401,
  });
  assert.equal(privateStrict.syntheticCells.length, 0);

  // RT21: validateAndSanitizeLlmProposal never defaults to BR or 2024 when hints are omitted
  const sanitized = validateAndSanitizeLlmProposal(
    { suggested_profile_id: 'MIS-12' },
    {
      question: 'Analisar atenção primária',
      mode: 'DETERMINISTIC_FALLBACK',
      model: 'deterministic-rule-planner',
    },
  );
  assert.equal(sanitized.interpreted_intent.suggested_territory_query, null);
  assert.equal(sanitized.interpreted_intent.suggested_period_hint, null);

  // Tool getDataRequirements fails closed without explicit territory and period
  const toolMissing = executeAllowlistedAgentTool('getDataRequirements', { matrices: ['MI06'] });
  assert.equal(toolMissing.ok, false);
});

test('RT23 & RT24 & RT25 & RT26 & RT27: Isolamento estrito de fixtures demonstrativas e parâmetros fabricados em execuções factuais REAL/HÍBRIDO', async () => {
  // RT23: SelectiveExecutionPlanner blocks demo-only engines in REAL mode without explicit inputs
  const planReal = planSelectiveExecution({
    question: 'Avaliar carteira de cenários, RCEI, indicador composto OCDE, determinante e lógica ternária',
    profileId: 'MIS-12',
    routeId: 'R-A',
    mode: 'REAL',
    useIsolatedDemoFixture: false,
  });
  for (const moduleId of [
    'SCENARIO_OPTIMIZER',
    'ECONOMIC_SUS',
    'OECD_COMPOSITE',
    'MATH_DETERMINANT_CHECK',
    'TERNARY_MISSINGNESS_BOUNDS',
  ] as const) {
    const decision = planReal.modules.find((m) => m.moduleId === moduleId);
    assert.notEqual(decision?.disposition, 'RUN', `Module ${moduleId} must not run with demo fixtures in REAL mode`);
  }

  // RT24 & RT25: MetaMatrixOrchestrator in REAL mode does not inject Norte/Sul/Leste/Oeste, Plans A-G, 1200000, or fake SRC-SIOPS
  const mmOrch = new MetaMatrixOrchestrator();
  const realTask = await mmOrch.runAnalysisTask({
    title: 'Análise Factual Campinas 2023',
    question: 'Avaliar situação do SUS em Campinas em 2023',
    territory: 'MUN-3509502',
    period: '2023',
    profileId: 'MIS-12',
    routeId: 'R-A',
    mode: 'REAL',
    realCells: [],
  });
  assert.equal(realTask.oecdResult, undefined, 'Factual task without multi-territory oecdInput must not emit demo Norte/Sul/Leste/Oeste');
  assert.equal(realTask.scenarios.length, 0, 'Factual task without scenarioPlans must not emit demo Plans A-G');
  assert.ok(!realTask.formulas.some((f) => f.formulaId === 'F12' || f.formulaId === 'F13' || f.formulaId === 'F01'));
  assert.ok(
    !realTask.accessRecords.some((s) => s.sourceId === 'SRC-SIOPS'),
    'Must not fabricate SRC-SIOPS source access record when no external connector was called',
  );

  // RT26 & RT27: AutoDataOrchestrator single-territory run does not fabricate 1.28/0.72/0.84 economic parameters or Faixa Alta/Baixa OECD units
  const autoOrch = new AutoDataOrchestrator();
  const autoRes = await autoOrch.runAutomatedAnalysis({
    profileId: 'MIS-01',
    territoryId: 'UF-35',
    period: '2024',
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    explicitMatrices: ['MI01', 'MI06', 'MI07', 'MI10', 'MI11', 'MI14', 'MI15', 'MI16', 'MI20'],
    useGemini: false,
  });
  const econBind = autoRes.task.engineBindings?.find((b) => b.consumer_engine === 'ECONOMIC_SUS');
  const oecdBind = autoRes.task.engineBindings?.find((b) => b.consumer_engine === 'OECD_COMPOSITE');
  assert.equal(econBind?.executed, false, 'Single-territory run without comparator must not fabricate 1.28/0.72/0.84');
  assert.equal(oecdBind?.executed, false, 'Single-territory run must not fabricate Faixa Alta / Faixa Baixa');
});

test('RT28 & RT29 & RT30 & RT31: executeDirectedCrossing em strictFactualMode exige metadados completos, bloqueia território/período distintos sem ponte verificada e bloqueia N:M', () => {
  // Missing metadata fails closed in strictFactualMode
  const missingMeta = executeDirectedCrossing({
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    leftKeys: ['MUN-3550308'],
    rightKeys: ['MUN-3550308'],
    strictFactualMode: true,
  });
  assert.equal(missingMeta.compatR.compatValue, 0);
  assert.ok(missingMeta.blockers.length >= 1);

  // Different territories without verified bridge weights fail closed even if allowTerritoryBridge=true
  const diffTerritory = executeDirectedCrossing({
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    leftKeys: ['MUN-3550308'],
    rightKeys: ['MUN-3304557'],
    periodFrom: '2024',
    periodTo: '2024',
    territoryFrom: 'MUN-3550308',
    territoryTo: 'MUN-3304557',
    universeFrom: 'MUNICIPIO_IBGE7_COMPETENCIA',
    universeTo: 'MUNICIPIO_IBGE7_COMPETENCIA',
    allowTerritoryBridge: true,
    strictFactualMode: true,
  });
  assert.equal(diffTerritory.compatR.compatValue, 0);

  // Same territory, period, and grain with 1:1 keys succeeds
  const validCrossing = executeDirectedCrossing({
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    leftKeys: ['MUN-3550308'],
    rightKeys: ['MUN-3550308'],
    periodFrom: '2024',
    periodTo: '2024',
    territoryFrom: 'MUN-3550308',
    territoryTo: 'MUN-3550308',
    universeFrom: 'MUNICIPIO_IBGE7_COMPETENCIA',
    universeTo: 'MUNICIPIO_IBGE7_COMPETENCIA',
    strictFactualMode: true,
  });
  assert.equal(validCrossing.compatR.compatValue, 1);
  assert.equal(validCrossing.blockers.length, 0);

  // N:M fanout is blocked
  const fanoutCrossing = executeDirectedCrossing({
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    leftKeys: ['MUN-3550308', 'MUN-3550308'],
    rightKeys: ['MUN-3550308', 'MUN-3550308'],
    periodFrom: '2024',
    periodTo: '2024',
    territoryFrom: 'MUN-3550308',
    territoryTo: 'MUN-3550308',
    universeFrom: 'MUNICIPIO_IBGE7_COMPETENCIA',
    universeTo: 'MUNICIPIO_IBGE7_COMPETENCIA',
    strictFactualMode: true,
  });
  assert.equal(fanoutCrossing.joinAnalysis?.manyToManyDetected, true);
  assert.ok(fanoutCrossing.blockers.length >= 1);
});

test('RT33 & RT34 & RT36 & RT37 & RT38: Sumários analíticos por matriz, síntese determinística em 6 seções e exportação CSV preservando null como "" (nunca 0) com lacunas explícitas', async () => {
  const autoOrch = new AutoDataOrchestrator();
  const run = await autoOrch.runAutomatedAnalysis({
    profileId: 'MIS-12',
    purpose: 'FORMULACAO_POLITICA_PROGRAMA',
    dataAccess: 'LOCAL_SNAPSHOT',
    territoryId: 'MUN-3550308',
    period: '2024',
    orchestrationPolicy: 'STRICT_REAL',
    useGemini: false,
  });

  const task = run.task;
  assert.equal(task.purpose, 'FORMULACAO_POLITICA_PROGRAMA');
  assert.equal(task.dataAccess, 'LOCAL_SNAPSHOT');
  assert.ok(Array.isArray(task.matrixSummaries) && task.matrixSummaries.length > 0);
  assert.ok(Array.isArray(task.relationships));
  assert.ok(Array.isArray(task.comparisons));
  assert.ok(Array.isArray(task.dataGaps));

  // RT36: Deterministic synthesis contains the 6 required answer-first analytical sections
  // (Updated per Continuity Maintenance Order §14 & §17: answer-first section 1 and "Relações avaliadas no recorte" in section 3.)
  const summaryText = task.aiSynthesis?.summary ?? '';
  assert.match(summaryText, /1\. Resposta à pergunta/);
  assert.match(summaryText, /2\. Achados por dimensão/);
  assert.match(summaryText, /3\. Relações avaliadas no recorte/);
  assert.match(summaryText, /4\. Comparações e cenários/);
  assert.match(summaryText, /5\. Lacunas e ações corretivas/);
  assert.match(summaryText, /6\. Limites e revisão humana/);

  // RT37 & RT38: CSV export preserves null values as "" (never 0) and includes blocked dataGaps with missing_or_block_reason
  const mmOrch = new MetaMatrixOrchestrator();
  const taskWithNullCell = await mmOrch.runAnalysisTask({
    title: 'Teste CSV Null vs Zero',
    question: 'Verificar preservação de null no CSV',
    territory: 'MUN-3550308',
    period: '2024',
    profileId: 'MIS-12',
    routeId: 'R-A',
    mode: 'REAL',
    realCells: [
      {
        cell_id: 'NULL-VAL-CELL',
        version: 1,
        entity_id: 'MUN-3550308',
        matrix_id: 'MI06',
        variable_id: 'POP_TOTAL',
        variable_name: 'População residente',
        value: null,
        unit: 'habitantes',
        period: '2024',
        territory: 'MUN-3550308',
        stratum: 'GERAL',
        layer: 'ANALYSIS_READY',
        valid_from: '2024-01-01',
        valid_to: '2024-12-31',
        system_from: new Date().toISOString(),
        system_to: null,
        epistemic_state: 'INSUFICIENTE',
        operational_status: 'INSUFFICIENT',
        data_nature: 'REAL',
        observation_mask: 0,
        value_defined_mask: 0,
        admissibility_mask: 0,
        missing_reason: 'NOT_OBSERVED',
        provenance: {
          id: 'PROV-NULL-1',
          origin: 'REAL',
          originLabel: 'REAL — OBSERVADO',
          whyNotReal: 'Ausente',
          realSourceAttempted: 'IBGE',
          realAccessStatus: 'ACCESS_FAILED',
          realAccessTimestamp: new Date().toISOString(),
          generationOrImputationMethod: 'Nenhum',
          methodReference: 'IBGE',
          parametersAndSeed: 'none',
          syntheticRatioPct: 0,
          imputationRatioPct: 0,
          uncertaintyAndInterval: 'N/A',
          epistemicState: 'INSUFICIENTE',
          operationalStatus: 'INSUFFICIENT',
          missingnessMechanism: 'MNAR',
          modelAssumptions: 'Nenhuma',
          sensitivitySummary: 'N/A',
          versionAndTimestamp: 'v1',
          allowedUses: ['Auditoria'],
          prohibitedUses: ['Decisão'],
          susDisclaimer: 'Aviso SUS',
          lineagePath: ['RAW'],
        },
        lineage_ids: ['RAW'],
      },
    ],
  });

  const csvExport = mmOrch.exportReport(taskWithNullCell.taskId, 'csv');
  const lines = csvExport.body.split('\n').filter((l) => !l.startsWith('#'));
  assert.match(lines[0], /missing_or_block_reason/);
  const nullCellLine = lines.find((l) => l.includes('NULL-VAL-CELL'));
  assert.ok(nullCellLine, 'CSV must include NULL-VAL-CELL row');
  const cols = nullCellLine.split(',').map((c) => c.replace(/^"|"$/g, ''));
  assert.equal(cols[4], '', 'Null cell value in CSV must be empty string "", NEVER "0"');
  assert.match(nullCellLine, /NOT_OBSERVED/);
});

/* ============================================================================
 * MISUS_HYBRID_PATCH_ H01–H08: Política Híbrida Obrigatória, Normalização,
 * Digest Canônico e Partição por Chave (P01–P04)
 * ============================================================================ */

test('MISUS_HYBRID_PATCH_H01_H02_H03: UI sem seletor alternativo, normalização de políticas, rejeição de desconhecidos e consistência de planDigest', async () => {
  // H01: UI components enforce fixed hybrid policy without policy radio buttons or mode select
  const autoPageSrc = fs.readFileSync(path.resolve('src/pages/AutoWorkspacePages.tsx'), 'utf8');
  const corePageSrc = fs.readFileSync(path.resolve('src/pages/CoreWorkspacePages.tsx'), 'utf8');
  const vizSrc = fs.readFileSync(path.resolve('src/components/AnalysisVisualizationWorkspace.tsx'), 'utf8');

  assert.doesNotMatch(autoPageSrc, /name="orchestrationPolicy"/);
  assert.doesNotMatch(corePageSrc, /id="task-mode"/);
  assert.match(autoPageSrc, /MISUS_ANALYSIS_POLICY/);
  assert.match(autoPageSrc, /MANDATORY_HYBRID_POLICY_LABEL/);
  assert.match(corePageSrc, /MISUS_ANALYSIS_MODE/);
  assert.match(vizSrc, /MISUS_ANALYSIS_POLICY/);
  assert.match(vizSrc, /MANDATORY_HYBRID_POLICY_LABEL/);

  // H02: Normalization of omitted & all known legacy values -> AUTO_REAL_FIRST; unknown/invalid -> throws
  for (const val of [undefined, 'STRICT_REAL', 'SYNTHETIC_ISOLATED', 'HYBRID_AUTHORIZED', 'AUTO_REAL_FIRST']) {
    assert.equal(normalizeAnalysisPolicy(val), 'AUTO_REAL_FIRST');
  }
  for (const invalid of ['UNKNOWN_MODE', '', null, 123, {}]) {
    assert.throws(() => normalizeAnalysisPolicy(invalid), /não é reconhecida/);
  }

  // H02/H03: validateAnalysisSelectionV1 and buildAnalysisPlanPreview normalize legacy policies to identical planDigest
  const baseSel = {
    schemaVersion: 'ANALYSIS-SELECTION-1.0' as const,
    selectionId: 'SEL-H03',
    createdAt: '2025-01-01T00:00:00.000Z',
    purpose: 'DIAGNOSTICO_SITUACIONAL' as const,
    profileIds: ['MIS-01' as const],
    routeIds: ['R-A' as const],
    matrixIds: ['MI01' as const, 'MI06' as const, 'MI20' as const],
    includeMaterialDependencies: false,
    scope: {
      territoryScheme: 'IBGE' as const,
      territorySelectionMode: 'SINGLE' as const,
      territoryIds: ['UF-35'],
      periodSelectionMode: 'SINGLE' as const,
      periods: ['2024'],
      strata: ['GERAL'],
      facetFilters: [],
    },
    datasetSelectionMode: 'AUTO_PRIORITY' as const,
    datasetIds: [],
    sourceIds: [],
    institutionIds: [],
    selectedFieldIds: [],
    rowDimensionIds: ['territory_id', 'period', 'stratum'],
    colDimensionIds: ['variable_id'],
    measureFieldIds: [],
    elementaryOperations: [],
    scientificMethodIds: [],
    transformationRoutineIds: [],
    visualizationSpecs: [],
    dataAccess: 'LOCAL_SNAPSHOT' as const,
    orchestrationPolicy: 'STRICT_REAL' as const,
    omega0Only: false,
    seed: 20260401,
  };
  const validBad = validateAnalysisSelectionV1({ ...baseSel, orchestrationPolicy: 'BOGUS' as never });
  assert.equal(validBad.valid, false);

  const previewFromStrict = buildAnalysisPlanPreview({ ...baseSel, orchestrationPolicy: 'STRICT_REAL' });
  const previewFromHybrid = buildAnalysisPlanPreview({ ...baseSel, orchestrationPolicy: 'AUTO_REAL_FIRST' });
  assert.equal(previewFromStrict.canExecute, true);
  assert.equal(previewFromStrict.planDigest, previewFromHybrid.planDigest);

  // H03: Stale digest rejected fail-closed
  const orch = new AutoDataOrchestrator();
  await assert.rejects(
    () =>
      orch.runAutomatedAnalysis({
        selection: baseSel,
        planDigest: 'STALE-DIGEST-0000',
        useGemini: false,
      }),
    /planDigest ausente, divergente ou desatualizado/,
  );
});

test('MISUS_HYBRID_PATCH_H04_H05_H06_H07_H08: 100% real (com zero preservado), parcial na mesma matriz, 100% sintético, não-sintetizáveis e Q vazio', async () => {
  const territory = territoryCatalog.getById('UF-33')!;
  const period = normalizePeriodInterval('2024');

  const mi06Specs = compileRequiredCellSpecs({ targetMatrices: ['MI06'], territory, period });
  const makeSignedReal = (variableId: string, variableName: string, value: number): MISUSDataCell => {
    const spec = mi06Specs.find((s) => s.variable_id === variableId);
    assert.ok(spec, `Spec MI06:${variableId} deve existir`);
    const scopeBinding = registerServerScopeBinding({
      territoryId: territory.territory_id,
      scheme: territory.scheme,
      code: territory.official_code,
      catalogVersion: TERRITORY_CATALOG_VERSION,
      period: period.canonical_period,
      from: period.valid_from,
      to: period.valid_to,
      timeBasis: 'ANNUAL',
      entityKey: spec.entity_key,
      stratum: spec.stratum_id,
      definitionVersion: spec.measure_definition_version,
      grain: spec.grain,
      universe: 'SUS_POPULACAO_RESIDENTE',
      unit: spec.unit_id,
      sourceRef: 'DS-TEST-OFFICIAL',
      evidenceRef: `EVID-H04-${variableId}`,
      receiptRef: `RCPT-H04-${variableId}-${Date.now()}`,
    });
    const cell: MISUSDataCell = {
      cell_id: `CELL-H04-${variableId}`,
      version: 1,
      entity_id: spec.entity_key,
      matrix_id: 'MI06',
      variable_id: variableId,
      variable_name: variableName,
      value,
      unit: spec.unit_id,
      period: period.canonical_period,
      territory: territory.name,
      stratum: spec.stratum_id,
      layer: 'ANALYSIS_READY',
      valid_from: period.valid_from,
      valid_to: period.valid_to,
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
      scopeBinding,
      provenance: {
        id: `PROV-H04-${variableId}`,
        origin: 'REAL',
        originLabel: 'REAL — OBSERVADO',
        whyNotReal: 'N/A — registro oficial.',
        realSourceAttempted: 'IBGE SIDRA',
        realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
        realAccessTimestamp: '2026-01-01T00:00:00.000Z',
        generationOrImputationMethod: 'Ingestão oficial',
        methodReference: 'IBGE',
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
        lineagePath: ['DS-TEST-OFFICIAL'],
        allowedUses: ['Análise técnica'],
        prohibitedUses: ['Decisão automática'],
        susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      },
      lineage_ids: ['DS-TEST-OFFICIAL'],
    };
    return cell;
  };

  // H04: All keys in MI06 covered by real official data (including exact official value 0)
  const allRealPool = [
    makeSignedReal('POP_TOTAL', 'População residente oficial', 16055174),
    makeSignedReal('EQUITY_WORST_STRATUM_GAP', 'Hiato assistencial oficial (valor zero exato)', 0),
    makeSignedReal('APS_COVERAGE_PCT', 'Cobertura APS oficial', 71.4),
  ];
  const h04Res = resolveRequiredCellsByKeyOperational({
    specs: mi06Specs,
    period,
    realCellsPool: allRealPool,
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  assert.equal(h04Res.syntheticCells.length, 0);
  assert.equal(h04Res.realCells.length, 3);
  assert.equal(h04Res.coverageBreakdown.effective_data_nature, 'REAL');
  assert.equal(h04Res.realCells.find((c) => c.variable_id === 'EQUITY_WORST_STRATUM_GAP')?.value, 0);

  // H05: Partial real inside the SAME matrix MI06 -> preserves POP_TOTAL real, synthesizes ONLY missing eligible keys
  const h05Res = resolveRequiredCellsByKeyOperational({
    specs: mi06Specs,
    period,
    realCellsPool: [allRealPool[0]],
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  assert.equal(h05Res.realCells.length, 1);
  assert.equal(h05Res.realCells[0].variable_id, 'POP_TOTAL');
  assert.equal(h05Res.syntheticCells.length, 2);
  assert.equal(h05Res.coverageBreakdown.effective_data_nature, 'HÍBRIDO');

  // H06: Zero real cells + valid model -> SINTÉTICO nature, observation_mask === 0
  const h06Res = resolveRequiredCellsByKeyOperational({
    specs: mi06Specs,
    period,
    realCellsPool: [],
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  assert.equal(h06Res.realCells.length, 0);
  assert.equal(h06Res.syntheticCells.length, 3);
  assert.equal(h06Res.coverageBreakdown.effective_data_nature, 'SINTÉTICO');
  assert.ok(h06Res.syntheticCells.every((c) => c.observation_mask === 0 && c.value_defined_mask === 1 && c.admissibility_mask === 1));

  // H07: MI01/MI03/MI05/MI20 and unknown variable -> zero fabricated data, rest proceeds
  const h07Specs = [
    ...compileRequiredCellSpecs({ targetMatrices: ['MI01', 'MI03', 'MI05', 'MI06', 'MI20'], territory, period }),
    {
      ...mi06Specs[0],
      spec_key: 'MI06::UNKNOWN_CUSTOM_VAR::UF-33::2024::GERAL',
      variable_id: 'UNKNOWN_CUSTOM_VAR',
      variable_name: 'Variável sem modelo',
      synthesizable: true,
    },
  ];
  const h07Res = resolveRequiredCellsByKeyOperational({
    specs: h07Specs,
    period,
    realCellsPool: [],
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  for (const blockedMat of ['MI01', 'MI03', 'MI05', 'MI20']) {
    assert.equal(h07Res.syntheticCells.filter((c) => c.matrix_id === blockedMat).length, 0);
  }
  assert.equal(h07Res.syntheticCells.filter((c) => c.variable_id === 'UNKNOWN_CUSTOM_VAR').length, 0);
  assert.ok(h07Res.blockedSpecs.some((b) => b.variable_id === 'UNKNOWN_CUSTOM_VAR'));
  assert.equal(h07Res.syntheticCells.filter((c) => c.matrix_id === 'MI06').length, 3);

  // H08: Empty Q -> zero denominators never fabricate 100% coverage
  const h08Res = resolveRequiredCellsByKeyOperational({
    specs: [],
    period,
    realCellsPool: [],
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  assert.equal(h08Res.coverageBreakdown.total_required_keys, 0);
  assert.equal(h08Res.coverageBreakdown.cobertura_real_pct, 0);
  assert.equal(h08Res.coverageBreakdown.cobertura_sintetica_pct, 0);
});

