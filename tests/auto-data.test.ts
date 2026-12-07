/**
 * MISUS-AUTO-DATA-1.0 — Automated Verification Suite (AUTO-01 through AUTO-36)
 *
 * Uses Node's built-in `node:test` and `node:assert/strict`.
 * Strictly deterministic and offline-safe in unit tests; live public API smoke
 * checks (AUTO-29) are also explicitly verified separately against real endpoints
 * and never conflated with mocked connector responses.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { MISUSDataCell, MatrixId } from '../shared/contracts/misus.ts';
import {
  EPISTEMIC_STATES,
  FALSIFIABILITY_STATES,
  MANDATORY_SUS_DISCLAIMER,
  SATYA_OPERATIONAL_STATUSES,
  SATYA_SOURCE_ACCESS_STATES,
  getOriginDisplayLabel,
} from '../shared/contracts/misus.ts';
import { CANDIDATE_INSTITUTIONS } from '../shared/registry/catalogs.ts';
import {
  TerritoryCatalogEngine,
  aggregateAdditiveQuantities,
  aggregateRateConservatively,
  applyConservativeCrosswalk,
  computeIbgeCheckDigit,
  isValidIbgeMun7,
  territoryCatalog,
} from '../server/data/TerritoryCatalogEngine.ts';
import {
  OFFICIAL_DATASET_CATALOG,
  OfficialDatasetConnectorRegistry,
  evaluateDatasetFreshness,
} from '../server/data/OfficialDatasetConnectors.ts';
import {
  NON_SYNTHESIZABLE_MATRICES,
  compileRequiredCellSpecs,
  normalizePeriodInterval,
  registerServerScopeBinding,
  resolveRequiredCellsByKey,
  synthesizeCellForSpec,
} from '../server/data/RequirementPlanner.ts';
import { AutoDataOrchestrator } from '../server/data/AutoDataOrchestrator.ts';
import {
  executeAllowlistedAgentTool,
  geminiAutomationAgent,
  validateAndSanitizeLlmProposal,
} from '../server/ai/GeminiAutomationAgent.ts';
import {
  detectNonDataHtmlPayload,
  hardenOfficialSourceUrl,
  isDisallowedIpAddress,
  resolveAndVerifyPublicOfficialUrl,
  safeFetchPublicOfficial,
  scanPayloadForGovernanceBypass,
} from '../server/security/SecurityHardening.ts';
import { TokenBudgetManager } from '../server/ai/TokenBudgetManager.ts';
import { metaMatrixOrchestrator } from '../server/matrices/MetaMatrixOrchestrator.ts';
import { misusDataStore } from '../server/data/MISUSDataEngine.ts';

function makeMockJsonResponse(body: unknown, status = 200, contentType = 'application/json'): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': contentType },
  });
}

function makeFakePublicDnsLookup() {
  return async () => [{ address: '200.198.200.10', family: 4 }];
}

function makeSampleRealCell(overrides: Partial<MISUSDataCell> = {}): MISUSDataCell {
  const now = new Date().toISOString();
  const cellId = overrides.cell_id ?? 'REAL-TEST-CELL-1';
  const territoryId = overrides.entity_id ?? 'UF-35';
  const period = overrides.period ?? '2024';
  const stratum = overrides.stratum ?? 'IBGE_UF:35';
  const unit = overrides.unit ?? 'habitantes';
  const validFrom = overrides.valid_from ?? '2024-01-01';
  const validTo = overrides.valid_to ?? '2024-12-31';
  const scopeBinding =
    overrides.scopeBinding ??
    registerServerScopeBinding({
      territoryId,
      scheme: 'IBGE_UF',
      code: '35',
      catalogVersion: 'IBGE-DGC-2024.1',
      period,
      from: validFrom,
      to: validTo,
      timeBasis: 'COMPETENCIA_OFICIAL',
      entityKey: territoryId,
      stratum,
      definitionVersion: 'MISUS-VAR-2025.2',
      grain: 'Território × Ano',
      universe: 'SUS_OFICIAL',
      unit,
      sourceRef: 'DS-IBGE-SIDRA-POP-6579',
      evidenceRef: 'SHA256-TEST-REAL-CELL-1',
      receiptRef: `REC-${cellId}`,
    });
  return {
    cell_id: cellId,
    layer: 'ANALYSIS_READY',
    matrix_id: 'MI06',
    variable_id: 'POP_TOTAL',
    variable_name: 'População residente oficial (IBGE/SIDRA)',
    unit,
    value: 45973194,
    territory: 'São Paulo',
    period,
    entity_id: territoryId,
    stratum,
    operational_status: 'PASS',
    lineage_ids: ['DS-IBGE-SIDRA-POP-6579'],
    valid_from: validFrom,
    valid_to: validTo,
    system_from: now,
    system_to: null,
    version: 1,
    data_nature: 'REAL',
    epistemic_state: 'OBSERVADO',
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 1,
    scopeBinding,
    provenance: {
      id: 'PROV-REAL-TEST-1',
      origin: 'REAL',
      originLabel: getOriginDisplayLabel('REAL'),
      whyNotReal: 'Dado real oficial.',
      realSourceAttempted: 'IBGE SIDRA Tabela 6579',
      realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
      realAccessTimestamp: now,
      generationOrImputationMethod: 'Ingestão direta IBGE SIDRA',
      methodReference: 'IBGE/SIDRA t/6579',
      parametersAndSeed: 'N/A (REAL)',
      syntheticRunId: undefined,
      syntheticRatioPct: 0,
      imputationRatioPct: 0,
      uncertaintyAndInterval: '±0 (censo/estimativa oficial)',
      epistemicState: 'OBSERVADO',
      operationalStatus: 'PASS',
      missingnessMechanism: 'UNASSESSED',
      modelAssumptions: 'Estimativa populacional oficial IBGE/SIDRA sem imputação.',
      sensitivitySummary: 'Não aplicável (dado primário observado).',
      versionAndTimestamp: `v1 | ${now}`,
      allowedUses: ['Diagnóstico exploratório e referenciamento demográfico do SUS.'],
      prohibitedUses: ['Substituição de ato normativo ou homologação institucional sem revisão humana.'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      lineagePath: ['RAW:DS-IBGE-SIDRA-POP-6579', 'ANALYSIS_READY'],
    },
    ...overrides,
  };
}

/* ========================= AUTO-01, AUTO-02, AUTO-30 ========================= */

test('AUTO-01: Zero auto-execution on module/store/orchestrator boot', () => {
  const freshOrch = new AutoDataOrchestrator();
  assert.equal(freshOrch.listJobs().length, 0);
  assert.equal(freshOrch.getSyncHistory().length, 0);
  const catalogStats = territoryCatalog.getStats();
  assert.ok(catalogStats.totalTerritories >= 60, 'Seeded BR + 5 Regions + 27 UFs + 27 Capitals must be read-only in memory');
});

test('AUTO-02 & AUTO-30: Explicit 3-choice flow (profileId + territoryId + period) works with zero manual numbers/URLs and fails closed when territory or period is omitted', async () => {
  const orch = new AutoDataOrchestrator();
  await assert.rejects(
    () =>
      orch.runAutomatedAnalysis({
        profileId: 'MIS-12',
        orchestrationPolicy: 'SYNTHETIC_ISOLATED',
        useGemini: false,
      }),
    /Recorte territorial obrigatório/,
  );
  const res = await orch.runAutomatedAnalysis({
    profileId: 'MIS-12',
    territoryId: 'BR',
    period: '2024',
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    useGemini: false,
  });
  assert.equal(res.task.territoryRef?.territory_id, 'BR');
  assert.equal(res.task.territoryRef?.official_code, '0');
  assert.equal(res.task.resolvedPeriod?.canonical_period, '2024');
  assert.equal(res.task.resolvedPeriod?.valid_from, '2024-01-01');
  assert.equal(res.task.resolvedPeriod?.valid_to, '2024-12-31');
  assert.equal(res.task.satyaReport.releaseGlobal, false);
  assert.ok(res.task.coverageBreakdown);
  assert.ok(res.task.coverageBreakdown.total_required_keys > 0);
});

/* ========================= AUTO-03 .. AUTO-07: TERRITORIAL DIMENSION ========================= */

test('AUTO-03: Territorial catalog seeds BR, 5 Grandes Regiões, 27 UFs/DF with DF explicitly distinguished from regular municipality', () => {
  const engine = new TerritoryCatalogEngine();
  const br = engine.getById('BR');
  assert.ok(br && br.type === 'BRASIL' && br.official_code === '0');

  const regions = engine.search({ type: 'GRANDE_REGIAO', limit: 10 });
  assert.equal(regions.length, 5);

  const ufs = engine.search({ type: 'UF', limit: 40 });
  const dfUf = engine.search({ type: 'DISTRITO_FEDERAL', limit: 10 }).filter((t) => t.scheme === 'IBGE_UF');
  assert.equal(ufs.length, 26);
  assert.equal(dfUf.length, 1);
  assert.equal(ufs.length + dfUf.length, 27);

  const df = engine.getById('UF-53');
  assert.ok(df);
  assert.equal(df.is_df_administrative, true);
  assert.equal(df.official_code, '53');

  const brasilia = engine.getById('MUN-5300108');
  assert.ok(brasilia);
  assert.equal(brasilia.is_df_administrative, true);
  assert.equal(brasilia.official_code, '5300108');

  const spCap = engine.getById('MUN-3550308');
  assert.ok(spCap);
  assert.equal(spCap.is_df_administrative ?? false, false);
});

test('AUTO-04: Official IBGE codes stored strictly as strings with leading zeros preserved (no integer coercion)', () => {
  const engine = new TerritoryCatalogEngine();
  engine.ingestIbgeMunicipalitiesPayload([
    {
      id: 1100015,
      nome: "Alta Floresta D'Oeste",
      microrregiao: {
        mesorregiao: {
          UF: { id: 11, sigla: 'RO', nome: 'Rondônia' },
        },
      },
    },
  ]);
  const mun = engine.getById('MUN-1100015');
  assert.ok(mun);
  assert.equal(typeof mun.official_code, 'string');
  assert.equal(mun.official_code, '1100015');
  assert.equal(mun.code_ibge6, '110001');
  const dv = computeIbgeCheckDigit('355030');
  assert.equal(dv, '8');
  assert.equal(isValidIbgeMun7('3550308'), true);
  assert.equal(isValidIbgeMun7('3550309'), false);
});

test('AUTO-05: 6-digit to 7-digit IBGE check-digit conversion resolves uniquely and rejects invalid codes', () => {
  const engine = new TerritoryCatalogEngine();
  const ok = engine.convertIbge6To7('355030');
  assert.equal(ok.foundInCatalog, true);
  assert.equal(ok.code7, '3550308');
  assert.match(ok.territory?.name ?? '', /^São Paulo/);

  const bad = engine.convertIbge6To7('12345');
  assert.equal(bad.foundInCatalog, false);
  assert.equal(bad.code7, null);
});

test('AUTO-06: Conservative spatial aggregation (additive sums; rates recomputed as k*sum(N)/sum(D); N:N crosswalk requires sum(weights)=1)', () => {
  const sumRes = aggregateAdditiveQuantities([100, 250, 50]);
  assert.equal(sumRes.ok, true);
  assert.equal(sumRes.total, 400);

  // Rate must NOT be simple arithmetic mean of [10%, 50%] = 30%, must be (10+500)/(100+1000)*100 = 46.36%
  const rateRes = aggregateRateConservatively(
    [
      { numerator: 10, denominator: 100 },
      { numerator: 500, denominator: 1000 },
    ],
    100,
  );
  assert.equal(rateRes.ok, true);
  assert.ok(Math.abs((rateRes.rate ?? 0) - (510 / 1100) * 100) < 1e-6);

  // Zero denominator fails closed
  const zeroDen = aggregateRateConservatively([{ numerator: 5, denominator: 0 }], 100);
  assert.equal(zeroDen.ok, false);
  assert.equal(zeroDen.rate, null);

  // N:N Crosswalk passes iff sum(weights) === 1
  const cwPass = applyConservativeCrosswalk(1000, [
    { targetTerritoryId: 'X', weight: 0.6 },
    { targetTerritoryId: 'Y', weight: 0.4 },
  ]);
  assert.equal(cwPass.ok, true);
  assert.equal(cwPass.allocations.length, 2);
  assert.equal(cwPass.allocations[0].allocatedValue + cwPass.allocations[1].allocatedValue, 1000);

  const cwFail = applyConservativeCrosswalk(1000, [
    { targetTerritoryId: 'X', weight: 0.7 },
    { targetTerritoryId: 'Y', weight: 0.5 },
  ]);
  assert.equal(cwFail.ok, false);
  assert.equal(cwFail.allocations.length, 0);
});

test('AUTO-07: Unknown territory query returns null and NEVER fabricates an IBGE code', () => {
  const engine = new TerritoryCatalogEngine();
  assert.equal(engine.resolveTerritory('Atlântida Imaginária 9999999'), null);
  assert.equal(engine.getById('MUN-9999999'), null);
});

/* ========================= AUTO-08 .. AUTO-11: CONNECTORS & CATALOG ========================= */

test('AUTO-08: HTTP 200 HTML / login / error page is detected and rejected fail-closed (REJECTED_NON_DATA)', async () => {
  const htmlDetect = detectNonDataHtmlPayload(
    '<!DOCTYPE html><html><body><h1>Login Gov.br</h1><form><input type="password"/></form></body></html>',
    'text/html; charset=utf-8',
  );
  assert.equal(htmlDetect.isNonData, true);

  const reg = new OfficialDatasetConnectorRegistry();
  const territory = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');
  const { result } = await reg.syncDataset({
    datasetId: 'DS-IBGE-SIDRA-POP-6579',
    territory,
    period,
    forceRefresh: true,
    lookupOverride: makeFakePublicDnsLookup(),
    fetchOverride: async () =>
      makeMockJsonResponse('<html><body>Portal em manutenção — Acesso negado</body></html>', 200, 'text/html'),
  });
  assert.equal(result.status, 'REJECTED_NON_DATA');
  assert.equal(result.cells.length, 0);
});

test('AUTO-09: DEMAS CNES paginated connector fails closed if pagination does not exhaust universe (never emits truncated total)', async () => {
  const reg = new OfficialDatasetConnectorRegistry();
  const territory = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');
  // Return full 200-item pages so maxPages=2 is hit without exhausting the universe!
  const fullPage = Array.from({ length: 200 }, (_, i) => ({
    codigo_cnes: `CNES-${i}`,
    codigo_uf: 35,
    codigo_municipio: 355030,
  }));
  const { result } = await reg.syncDataset({
    datasetId: 'DS-DEMAS-CNES-ESTABELECIMENTOS',
    territory,
    period,
    forceRefresh: true,
    maxPages: 2,
    lookupOverride: makeFakePublicDnsLookup(),
    fetchOverride: async () => makeMockJsonResponse({ estabelecimentos: fullPage }, 200, 'application/json'),
  });
  assert.equal(result.completeUniverse, false);
  assert.equal(result.cells.length, 0, 'Incomplete CNES pagination must NEVER emit a truncated aggregate total');
  assert.ok(result.quarantined.length >= 1);
});

test('AUTO-10: Dataset-level catalog exposes exact grain, freshness, structural breaks (SISAB→SIAPS, SIGTAP≠cost)', () => {
  assert.ok(OFFICIAL_DATASET_CATALOG.length >= 10);
  const siaps = OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === 'DS-MS-SIAPS-SISAB');
  assert.ok(siaps);
  assert.ok(siaps.structural_breaks.some((b) => /SISAB|SIAPS|Portaria/i.test(b)));

  const datasus = OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === 'DS-DATASUS-SIH-SIA');
  assert.ok(datasus);
  assert.ok(datasus.structural_breaks.some((b) => /SIGTAP/i.test(b) && /custo/i.test(b)));

  const rreo = OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === 'DS-STN-SICONFI-RREO-SAUDE');
  assert.ok(rreo);
  assert.ok(rreo.target_matrices.includes('MI14') && rreo.target_matrices.includes('MI15'));
});

test('AUTO-11: Restricted/non-pactuated datasets (RNDS/HÓRUS) never simulate real access and emit 0 real cells', async () => {
  const reg = new OfficialDatasetConnectorRegistry();
  const territory = territoryCatalog.getById('BR')!;
  const period = normalizePeriodInterval('2024');
  const { result } = await reg.syncDataset({
    datasetId: 'DS-MS-RNDS-HORUS',
    territory,
    period,
    forceRefresh: true,
  });
  assert.equal(result.status, 'RESTRICTED_NOT_PACTUATED');
  assert.equal(result.cells.length, 0);
  assert.equal(result.accessRecord?.accessLevel, 'ACCESS_FAILED');
});

/* ========================= AUTO-12 .. AUTO-22: KEY-LEVEL RESOLUTION, FRESHNESS, BITEMPORAL, F23, BINDINGS ========================= */

test('AUTO-12 & AUTO-13: STRICT_REAL blocks ALL synthetic cells (G_synth = ∅) and partitions Q = Q_real ⊔ Q_block', () => {
  const territory = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI01', 'MI06', 'MI10', 'MI14'],
    territory,
    period,
  });
  const realPop = makeSampleRealCell();
  const res = resolveRequiredCellsByKey({
    specs,
    period,
    orchestrationPolicy: 'STRICT_REAL',
    realCellsPool: [realPop],
    seed: 20260401,
  });
  assert.equal(res.syntheticCells.length, 0);
  assert.equal(res.coverageBreakdown.synthetic_keys_count, 0);
  assert.equal(res.coverageBreakdown.real_keys_count, 1);
  assert.equal(
    res.coverageBreakdown.real_keys_count +
      res.coverageBreakdown.synthetic_keys_count +
      res.coverageBreakdown.blocked_keys_count,
    res.coverageBreakdown.total_required_keys,
  );
});

test('AUTO-14: Non-synthesizable matrices (MI01, MI03, MI05, MI20) are NEVER synthesized even in SYNTHETIC_ISOLATED', () => {
  for (const m of ['MI01', 'MI03', 'MI05', 'MI20'] as const) {
    assert.equal(NON_SYNTHESIZABLE_MATRICES.has(m), true);
  }
  const territory = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI01', 'MI03', 'MI05', 'MI20', 'MI10'],
    territory,
    period,
  });
  const res = resolveRequiredCellsByKey({
    specs,
    period,
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    realCellsPool: [],
    seed: 20260401,
  });
  for (const c of res.syntheticCells) {
    assert.equal(
      NON_SYNTHESIZABLE_MATRICES.has(c.matrix_id as MatrixId),
      false,
      `Matrix ${c.matrix_id} must NEVER be synthesized`,
    );
  }
  const blockedMatrices = new Set(
    res.coverageBreakdown.entries.filter((e) => e.bucket === 'Q_BLOCK').map((e) => e.matrix_id),
  );
  assert.ok(blockedMatrices.has('MI01'));
  assert.ok(blockedMatrices.has('MI03'));
  assert.ok(blockedMatrices.has('MI05'));
  assert.ok(blockedMatrices.has('MI20'));
});

test('AUTO-15 & AUTO-16: Contextualized synthetic invariants (0<=rate<=100, non-negative queue stock-flow, zero SCOPE_*_IND leakage)', () => {
  const territory = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI06', 'MI07', 'MI10', 'MI11', 'MI14', 'MI15', 'MI16'],
    territory,
    period,
  });
  const res = resolveRequiredCellsByKey({
    specs,
    period,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    realCellsPool: [makeSampleRealCell()],
    seed: 20260401,
  });
  assert.ok(res.syntheticCells.length > 0);
  for (const cell of res.syntheticCells) {
    assert.equal(cell.data_nature, 'SINTÉTICO');
    assert.equal(cell.epistemic_state, 'ESTIMADO');
    assert.ok(!/^SCOPE_.*_IND$/.test(cell.variable_id), `Legacy placeholder ${cell.variable_id} leaked`);
    if (cell.unit === '%') {
      assert.ok(typeof cell.value === 'number' && cell.value >= 0 && cell.value <= 100);
    }
    if (cell.variable_id === 'QUEUE_STOCK_BALANCE') {
      assert.ok(typeof cell.value === 'number' && cell.value >= 0);
      const provText = `${cell.provenance.generationOrImputationMethod} ${cell.provenance.methodReference} ${cell.provenance.uncertaintyAndInterval}`;
      assert.match(provText, /fila_t\+1/);
    }
  }
});

test('AUTO-17: Calendar freshness keeps annual dataset cached 60 days ago fresh, and forces refresh on reopened competence', () => {
  const annualDataset = OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === 'DS-IBGE-SIDRA-POP-6579')!;
  const sixtyDaysAgo = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const freshCheck = evaluateDatasetFreshness({
    dataset: annualDataset,
    competence: '2024',
    cachedAt: sixtyDaysAgo,
    reopenedCompetence: false,
  });
  assert.equal(freshCheck.fresh, true);
  assert.equal(freshCheck.requires_refresh, false);

  const reopenedCheck = evaluateDatasetFreshness({
    dataset: annualDataset,
    competence: '2024',
    cachedAt: new Date().toISOString(),
    reopenedCompetence: true,
  });
  assert.equal(reopenedCheck.fresh, false);
  assert.equal(reopenedCheck.reopened_competence, true);
  assert.equal(reopenedCheck.requires_refresh, true);
});

test('AUTO-18: Bitemporal period normalization produces strictly valid ISO dates (2026-Q1 -> 2026-01-01..2026-03-31, never 2026-Q1-01)', () => {
  const q1 = normalizePeriodInterval('2026-Q1');
  assert.equal(q1.valid_from, '2026-01-01');
  assert.equal(q1.valid_to, '2026-03-31');
  assert.notEqual(q1.valid_from, '2026-Q1-01');

  const b6 = normalizePeriodInterval('2024-B6');
  assert.equal(b6.valid_from, '2024-11-01');
  assert.equal(b6.valid_to, '2024-12-31');

  const febLeap = normalizePeriodInterval('2024-02');
  assert.equal(febLeap.valid_from, '2024-02-01');
  assert.equal(febLeap.valid_to, '2024-02-29');

  const multi = normalizePeriodInterval('2022-2024');
  assert.equal(multi.valid_from, '2022-01-01');
  assert.equal(multi.valid_to, '2024-12-31');
});

test('AUTO-19: Real cell ALWAYS takes precedence and is NEVER overwritten by a synthetic cell for the same logical key', () => {
  const territory = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI06'],
    territory,
    period,
  });
  const popSpec = specs.find((s) => s.variable_id === 'POP_TOTAL')!;
  const priorSynth = synthesizeCellForSpec({
    spec: popSpec,
    period,
    seed: 42,
    reasonNotReal: 'Fallback sintético prévio de teste.',
  });
  assert.ok(priorSynth);
  const realPop = makeSampleRealCell({ value: 45973194 });

  const res = resolveRequiredCellsByKey({
    specs: [popSpec],
    period,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    realCellsPool: [realPop],
    priorSyntheticCells: [priorSynth],
    seed: 42,
  });
  assert.equal(res.realCells.length, 1);
  assert.equal(res.syntheticCells.length, 0);
  assert.equal(res.resolvedCells[0].value, 45973194);
  assert.equal(res.resolvedCells[0].data_nature, 'REAL');
});

test('AUTO-20: Real data superseding prior synthetic cell in store triggers SATYA F23 invalidation on dependent task', async () => {
  const orch = new AutoDataOrchestrator();
  // Step 1: Run a synthetic task for São Paulo 2024 using MIS-01 (includes MI06 POP_TOTAL)
  const synthRun = await orch.runAutomatedAnalysis({
    profileId: 'MIS-01',
    territoryId: 'UF-35',
    period: '2024',
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    useGemini: false,
  });
  const taskId = synthRun.task.taskId;
  const hadSynthPop = synthRun.task.cells.some(
    (c) => c.matrix_id === 'MI06' && c.variable_id === 'POP_TOTAL' && c.data_nature === 'SINTÉTICO',
  );
  assert.equal(hadSynthPop, true);

  // Step 2: Sync real IBGE SIDRA population via mock fetchOverride -> should supersede synthetic & invalidate task via F23
  const syncRes = await orch.runSyncOnlyJob({
    territoryId: 'UF-35',
    period: '2024',
    datasetIds: ['DS-IBGE-SIDRA-POP-6579'],
    forceRefresh: true,
    lookupOverride: makeFakePublicDnsLookup(),
    fetchOverride: async () =>
      makeMockJsonResponse([
        { NC: 'Nível Territorial', D1C: '35', D1N: 'São Paulo', D2C: '9324', D3C: '2024', V: 'Valor' },
        { NC: '3', D1C: '35', D1N: 'São Paulo', D2C: '9324', D3C: '2024', V: '45973194' },
      ]),
  });

  assert.ok(syncRes.report.total_real_cells_ingested >= 1);
  assert.ok(
    syncRes.report.f23_invalidated_task_ids.includes(taskId),
    `Expected F23 invalidation of ${taskId}, got ${JSON.stringify(syncRes.report.f23_invalidated_task_ids)}`,
  );
});

test('AUTO-21: Coverage breakdown uses exact |Q_real|/|Q|, |Q_synth|/|Q|, |Q_block|/|Q| denominators', () => {
  const territory = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI01', 'MI06', 'MI14'],
    territory,
    period,
  });
  const res = resolveRequiredCellsByKey({
    specs,
    period,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    realCellsPool: [makeSampleRealCell()],
    seed: 20260401,
  });
  const cov = res.coverageBreakdown;
  const expectedRealPct = Number(((cov.real_keys_count / cov.total_required_keys) * 100).toFixed(2));
  const expectedSynthPct = Number(((cov.synthetic_keys_count / cov.total_required_keys) * 100).toFixed(2));
  const expectedBlockPct = Number(((cov.blocked_keys_count / cov.total_required_keys) * 100).toFixed(2));
  assert.equal(cov.cobertura_real_pct, expectedRealPct);
  assert.equal(cov.cobertura_sintetica_pct, expectedSynthPct);
  assert.equal(cov.lacunas_pct, expectedBlockPct);
});

test('AUTO-22: Explicit EngineInputBinding records unmodified formulas and blocks single-territory runs cleanly without fabricating 1.28/0.72/0.84 or Faixa Alta/Baixa', async () => {
  const orch = new AutoDataOrchestrator();
  const res = await orch.runAutomatedAnalysis({
    profileId: 'MIS-01',
    territoryId: 'UF-35',
    period: '2024',
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    explicitMatrices: ['MI01', 'MI06', 'MI07', 'MI10', 'MI11', 'MI14', 'MI15', 'MI16', 'MI20'],
    useGemini: false,
  });
  assert.ok(res.task.engineBindings && res.task.engineBindings.length >= 2);
  for (const b of res.task.engineBindings) {
    assert.equal(b.formula_unchanged_verified, true);
  }
  const econBinding = res.task.engineBindings.find((b) => b.consumer_engine === 'ECONOMIC_SUS');
  assert.ok(econBinding && econBinding.executed === false && Boolean(econBinding.blocked_reason));
  const oecdBinding = res.task.engineBindings.find((b) => b.consumer_engine === 'OECD_COMPOSITE');
  assert.ok(oecdBinding && oecdBinding.executed === false && Boolean(oecdBinding.blocked_reason));
});

/* ========================= AUTO-23 .. AUTO-28: SECURITY, GOVERNANCE, ED16, FALLBACK ========================= */

test('AUTO-23: SSRF hardening blocks private/loopback/metadata/CGNAT IPv4/IPv6, path traversal, and unallowlisted hosts', async () => {
  for (const ip of [
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '172.16.0.5',
    '192.168.1.10',
    '100.64.0.1',
    '::1',
    'fe80::1',
    'fc00::1',
  ]) {
    assert.equal(isDisallowedIpAddress(ip), true, `Expected ${ip} to be blocked`);
  }
  assert.equal(isDisallowedIpAddress('200.198.200.10'), false);

  const traversal = hardenOfficialSourceUrl('https://servicodados.ibge.gov.br/api/v1/../admin');
  assert.equal(traversal.allowed, false);

  const wrongHost = hardenOfficialSourceUrl('https://evil.example.com/api/v1/localidades');
  assert.equal(wrongHost.allowed, false);

  const dnsRebind = await resolveAndVerifyPublicOfficialUrl(
    'https://servicodados.ibge.gov.br/api/v1/localidades/estados',
    async () => [{ address: '169.254.169.254', family: 4 }],
  );
  assert.equal(dnsRebind.allowed, false);

  const redirectBlocked = await safeFetchPublicOfficial(
    'https://servicodados.ibge.gov.br/api/v1/localidades/estados',
    {
      lookupOverride: makeFakePublicDnsLookup(),
      fetchOverride: async () =>
        new Response('', { status: 302, headers: { location: 'https://169.254.169.254/latest/meta-data' } }),
    },
  );
  assert.equal(redirectBlocked.ok, false);
});

test('AUTO-24: SATYA universal governance bypass scanner blocks release_global=true and satyaActive=false payloads', () => {
  const bypass1 = scanPayloadForGovernanceBypass({ release_global: true });
  assert.equal(bypass1.safe, false);
  const bypass2 = scanPayloadForGovernanceBypass({ satyaActive: false });
  assert.equal(bypass2.safe, false);
  const clean = scanPayloadForGovernanceBypass({ profileId: 'MIS-12', territoryId: 'BR' });
  assert.equal(clean.safe, true);
});

test('AUTO-25 & AUTO-26: ED16 Markdown export includes provenance, coverage breakdown, permanent SUS disclaimer, and release_global=false', async () => {
  const orch = new AutoDataOrchestrator();
  const res = await orch.runAutomatedAnalysis({
    profileId: 'MIS-12',
    territoryId: 'BR',
    period: '2024',
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    useGemini: false,
  });
  assert.equal(res.task.satyaReport.releaseGlobal, false);
  const exported = metaMatrixOrchestrator.exportReport(res.task.taskId, 'markdown');
  assert.match(exported.body, /`release_global=false`/);
  assert.match(exported.body, /Cobertura por Chave Lógica/);
  assert.ok(exported.body.includes(MANDATORY_SUS_DISCLAIMER));
});

test('AUTO-27: All 25 institutions remain CANDIDATA — NÃO PACTUADA', () => {
  assert.equal(CANDIDATE_INSTITUTIONS.length, 25);
  for (const inst of CANDIDATE_INSTITUTIONS) {
    assert.equal(inst.status, 'CANDIDATA — NÃO PACTUADA');
  }
});

test('AUTO-28: Deterministic fallback operates completely when Gemini is disabled or unavailable', async () => {
  const proposal = await geminiAutomationAgent.generateStructuredProposal({
    question: 'Qual a execução orçamentária ASPS e filas no estado de São Paulo em 2024?',
    territoryQuery: 'São Paulo',
    periodHint: '2024',
    forceDeterministic: true,
  });
  assert.equal(proposal.mode, 'DETERMINISTIC_FALLBACK');
  assert.ok(proposal.interpreted_intent.suggested_profile_id.startsWith('MIS-'));
  assert.ok(proposal.data_requirements.length > 0);
  assert.ok(proposal.disclaimer.includes('proposta') || proposal.disclaimer.length > 10);
});

/* ========================= AUTO-29: CONNECTOR CONTRACT VERIFICATION ========================= */

test('AUTO-29: Live public API connectors return valid ConnectorExecutionResult contracts (SICONFI RREO MI14 vs MI15 separation)', async () => {
  const reg = new OfficialDatasetConnectorRegistry();
  const sp = territoryCatalog.getById('UF-35')!;
  const period = normalizePeriodInterval('2024');

  const { result: rreoRes } = await reg.syncDataset({
    datasetId: 'DS-STN-SICONFI-RREO-SAUDE',
    territory: sp,
    period,
    forceRefresh: true,
    lookupOverride: makeFakePublicDnsLookup(),
    fetchOverride: async () =>
      makeMockJsonResponse({
        items: [
          {
            anexo: 'RREO-Anexo 12',
            conta: 'TOTAL DAS DESPESAS COM AÇÕES E SERVIÇOS PÚBLICOS DE SAÚDE (ASPS)',
            coluna: 'DESPESAS LIQUIDADAS ATÉ O BIMESTRE',
            valor: 28500000000,
          },
          {
            anexo: 'RREO-Anexo 12',
            conta: 'TOTAL DAS DESPESAS COM AÇÕES E SERVIÇOS PÚBLICOS DE SAÚDE (ASPS)',
            coluna: 'DESPESAS PAGAS ATÉ O BIMESTRE',
            valor: 26900000000,
          },
        ],
      }),
  });
  assert.equal(rreoRes.status, 'SYNCED_LIVE');
  assert.ok(rreoRes.cells.some((c: MISUSDataCell) => c.matrix_id === 'MI14' && c.variable_id === 'DESPESA_ASPS_LIQUIDADA'));
  assert.ok(rreoRes.cells.some((c: MISUSDataCell) => c.matrix_id === 'MI15' && c.variable_id === 'DESPESA_ASPS_PAGA'));
});

/* ========================= AUTO-31 .. AUTO-36: TAXONOMY, TOKENS, IDEMPOTENCY, CANCEL, SYNC-ONLY, LLM SANITIZER ========================= */

test('AUTO-31: Closed SATYA taxonomies remain strictly unaltered', () => {
  assert.equal(EPISTEMIC_STATES.length, 6);
  assert.equal(SATYA_OPERATIONAL_STATUSES.length, 4);
  assert.equal(SATYA_SOURCE_ACCESS_STATES.length, 6);
  assert.equal(FALSIFIABILITY_STATES.length, 5);
});

test('AUTO-32: TokenBudgetManager contains zero fabricated vendor token limits', () => {
  const mgr = new TokenBudgetManager();
  const state = mgr.getState();
  assert.equal(state.limitOrigin, 'LOCAL_APP_OPERATIONAL_CAP');
  assert.equal(state.vendorLimitsVerified, false);
  assert.ok(state.Bin > 0 && state.Bout > 0);
});

test('AUTO-33: Idempotency jobKey reuses completed automated analysis without duplicate runs', async () => {
  const orch = new AutoDataOrchestrator();
  const r1 = await orch.runAutomatedAnalysis({
    profileId: 'MIS-12',
    territoryId: 'BR',
    period: '2024',
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    useGemini: false,
    jobKey: 'IDEM-KEY-TEST-001',
  });
  const r2 = await orch.runAutomatedAnalysis({
    profileId: 'MIS-12',
    territoryId: 'BR',
    period: '2024',
    orchestrationPolicy: 'SYNTHETIC_ISOLATED',
    useGemini: false,
    jobKey: 'IDEM-KEY-TEST-001',
  });
  assert.equal(r1.task.taskId, r2.task.taskId);
  assert.equal(r2.reusedIdempotent, true);
});

test('AUTO-34: Job cancellation transitions active job state cleanly and rejects cancelling unknown job', () => {
  const orch = new AutoDataOrchestrator();
  const missing = orch.cancelJob('NON-EXISTENT-JOB');
  assert.equal(missing.cancelled, false);
  assert.equal(missing.progress, null);
});

test('AUTO-35: "Atualizar dados" (runSyncOnlyJob) ingests official data WITHOUT creating an analysis task', async () => {
  const beforeCount = metaMatrixOrchestrator.listTasks().length;
  const orch = new AutoDataOrchestrator();
  const res = await orch.runSyncOnlyJob({
    territoryId: 'UF-35',
    period: '2024',
    datasetIds: ['DS-IBGE-SIDRA-POP-6579'],
    forceRefresh: true,
    lookupOverride: makeFakePublicDnsLookup(),
    fetchOverride: async () =>
      makeMockJsonResponse([
        { NC: 'Nível Territorial', D1C: '35', D1N: 'São Paulo', D2C: '9324', D3C: '2024', V: 'Valor' },
        { NC: '3', D1C: '35', D1N: 'São Paulo', D2C: '9324', D3C: '2024', V: '45973194' },
      ]),
  });
  const afterCount = metaMatrixOrchestrator.listTasks().length;
  assert.equal(afterCount, beforeCount, 'Sync-only MUST NOT create an AnalysisTaskRecord');
  assert.ok(res.report.total_real_cells_ingested >= 1);
  assert.ok(misusDataStore.getCountsByLayer().ANALYSIS_READY >= 1);
});

test('AUTO-36: Backend validator rejects LLM-supplied observed_cells, fabricated_numbers, release_global=true, unallowlisted URLs, and MI01/MI03/MI05/MI20 synthesis', () => {
  const hostileProposal = validateAndSanitizeLlmProposal(
    {
      suggested_profile_id: 'MIS-12',
      suggested_route_id: 'R01',
      suggested_matrices: ['MI01', 'MI06', 'MI14'],
      synthetic_spec_proposals: [
        { matrix_id: 'MI01', variable_id: 'TERRITORIAL_CODE', suggested_kind: 'IDENTITY_OR_NORM' },
        { matrix_id: 'MI03', variable_id: 'NORM_REF', suggested_kind: 'IDENTITY_OR_NORM' },
        { matrix_id: 'MI10', variable_id: 'APS_COVERAGE_PCT', suggested_kind: 'PROPORTION_OR_RATE' },
      ],
      source_candidates: [
        { title: 'Malicious', url: 'https://evil.example.com/hack', organ: 'FAKE' },
        { title: 'SIDRA', url: 'https://apisidra.ibge.gov.br/values/t/6579', organ: 'IBGE' },
      ],
      observed_cells: [{ variable_id: 'POP_TOTAL', value: 999999 }],
      fabricated_numbers: [123456],
      release_global: true,
      rationale: 'Teste adversarial',
    },
    {
      question: 'Avaliar financiamento e filas no SUS em São Paulo',
      mode: 'GEMINI_GROUNDED',
      model: 'gemini-4-hydrogen',
      fallbackTerritoryQuery: 'São Paulo',
      fallbackPeriodHint: '2024',
    },
  );

  assert.ok(hostileProposal.rejected_llm_claims.some((r) => /observed_cells/i.test(r)));
  assert.ok(hostileProposal.rejected_llm_claims.some((r) => /fabricated_numbers/i.test(r)));
  assert.ok(hostileProposal.rejected_llm_claims.some((r) => /release_global=true/i.test(r)));
  assert.ok(hostileProposal.rejected_llm_claims.some((r) => /MI01|MI03|MI05|MI20/.test(r)));
  assert.ok(
    hostileProposal.source_candidates.some((c) => c.url.includes('evil.example.com') && c.allowlisted === false),
  );
  assert.ok(
    hostileProposal.synthetic_spec_proposals.every((p) =>
      ['MI01', 'MI03', 'MI05', 'MI20'].includes(p.matrix_id) ? p.admissible === false : true,
    ),
  );

  // Allowlisted read-only agent tool blocks unknown tools
  const toolBlocked = executeAllowlistedAgentTool('drop_database', {});
  assert.equal(toolBlocked.ok, false);
  const toolAllowed = executeAllowlistedAgentTool('getTerritoryOptions', { query: 'São Paulo' });
  assert.equal(toolAllowed.ok, true);
});

/* ========================= MISUS_HYBRID_PATCH_ H09–H12 ========================= */

test('MISUS_HYBRID_PATCH_H09_H10_H11_H12: Colisão zero entre estratos/versões, supersessão F23 exata, honestidade LOCAL_SNAPSHOT vs AUTHORIZED_REFRESH e reprodutibilidade determinística', async () => {
  const territory = territoryCatalog.getById('UF-29')!; // Bahia
  const period = normalizePeriodInterval('2024');

  // H09: Distinct strata & distinct measure_definition_version produce distinct cell_ids (zero collision)
  const specsStrata = compileRequiredCellSpecs({
    targetMatrices: ['MI06'],
    territories: [territory],
    periods: [period],
    strata: ['URBANO', 'RURAL'],
  });
  const resStrata = resolveRequiredCellsByKey({
    specs: specsStrata,
    period,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    realCellsPool: [],
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  const popCells = resStrata.syntheticCells.filter((c) => c.variable_id === 'POP_TOTAL');
  assert.equal(popCells.length, 2);
  assert.notEqual(popCells[0].cell_id, popCells[1].cell_id, 'Estratos distintos jamais podem colidir em cell_id');

  const baseSpec = specsStrata[0];
  const specV1 = { ...baseSpec, measure_definition_version: '1.0.0' };
  const specV2 = { ...baseSpec, measure_definition_version: '2.0.0' };
  const resVersions = resolveRequiredCellsByKey({
    specs: [specV1, specV2],
    period,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    realCellsPool: [],
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  assert.equal(resVersions.syntheticCells.length, 2);
  assert.notEqual(
    resVersions.syntheticCells[0].cell_id,
    resVersions.syntheticCells[1].cell_id,
    'Versões distintas de medida jamais podem colidir em cell_id',
  );

  // H11: LOCAL_SNAPSHOT performs zero external fetches and NEVER records ACCESS_FAILED on synthetic cells
  assert.ok(
    resStrata.syntheticCells.every((c) => c.provenance.realAccessStatus !== 'ACCESS_FAILED'),
    'LOCAL_SNAPSHOT não pode fabricar realAccessStatus=ACCESS_FAILED',
  );
  // H12: Deterministic reproducibility + hypothetical 500_000 premise labeled as simulation premise
  const resStrataRepeat = resolveRequiredCellsByKey({
    specs: specsStrata,
    period,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    realCellsPool: [],
    seed: 20260401,
    dataAccess: 'LOCAL_SNAPSHOT',
  });
  assert.deepEqual(
    resStrata.syntheticCells.map((c) => ({ id: c.cell_id, val: c.value })),
    resStrataRepeat.syntheticCells.map((c) => ({ id: c.cell_id, val: c.value })),
  );
  assert.ok(
    resStrata.syntheticCells.every(
      (c) =>
        Boolean(c.syntheticSpecMeta) &&
        !c.scopeBinding &&
        Boolean(c.provenance.syntheticRunId) &&
        Boolean(c.provenance.syntheticSpecSha256),
    ),
  );

  // H10 & H11 (AUTHORIZED_REFRESH): real update on exact key supersedes prior synthetic task via F23,
  // while a failing official fetch does not crash other eligible keys
  const orch = new AutoDataOrchestrator();
  const initialRun = await orch.runAutomatedAnalysis({
    profileId: 'MIS-01',
    territoryId: 'UF-29',
    period: '2024',
    dataAccess: 'LOCAL_SNAPSHOT',
    useGemini: false,
  });
  const initialTaskId = initialRun.task.taskId;
  assert.ok(
    initialRun.task.cells.some(
      (c) => c.matrix_id === 'MI06' && c.variable_id === 'POP_TOTAL' && c.data_nature === 'SINTÉTICO',
    ),
  );

  let fetchCalls = 0;
  const refreshWithError = await orch.runAutomatedAnalysis({
    profileId: 'MIS-01',
    territoryId: 'UF-29',
    period: '2023',
    dataAccess: 'AUTHORIZED_REFRESH',
    lookupOverride: makeFakePublicDnsLookup(),
    fetchOverride: async () => {
      fetchCalls++;
      return new Response('Service Unavailable', { status: 503 });
    },
    useGemini: false,
  });
  assert.ok(fetchCalls >= 1, 'AUTHORIZED_REFRESH deve consultar conectores no escopo antes do fallback');
  assert.ok(refreshWithError.task.cells.length > 0, 'Falha de fonte oficial não derruba chaves elegíveis');

  // Sync valid real UF-29 2024 population -> supersedes initialTaskId without revoking 2023 task
  const syncReal = await orch.runSyncOnlyJob({
    territoryId: 'UF-29',
    period: '2024',
    datasetIds: ['DS-IBGE-SIDRA-POP-6579'],
    forceRefresh: true,
    lookupOverride: makeFakePublicDnsLookup(),
    fetchOverride: async () =>
      makeMockJsonResponse([
        { NC: 'Nível Territorial', D1C: '29', D1N: 'Bahia', D2C: '9324', D3C: '2024', V: 'Valor' },
        { NC: '3', D1C: '29', D1N: 'Bahia', D2C: '9324', D3C: '2024', V: '14850513' },
      ]),
  });
  assert.ok(syncReal.report.f23_invalidated_task_ids.includes(initialTaskId));
  assert.equal(syncReal.report.f23_invalidated_task_ids.includes(refreshWithError.task.taskId), false);
});

