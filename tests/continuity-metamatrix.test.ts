/**
 * MISUS — Suíte Executável de Continuidade Analítica, Metamatriz K e Recuperação Matemática
 *
 * Cobre T01–T40 + 6 regressões obrigatórias (§17 da Ordem de Manutenção v2.0.1):
 * - Fixtures estritamente locais e sintéticas (rotuladas FIXTURE_TESTE_LOCAL), sem rede e sem dados oficiais fictícios.
 * - Nenhuma asserção de segurança ou adversarial enfraquecida.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
  normalizeAnalysisMode,
  normalizeAnalysisPolicy,
  type AnalysisTaskRecord,
  type MISUSDataCell,
  type MatrixId,
} from '../shared/contracts/misus.ts';
import { logicalKey } from '../shared/contracts/territorialScope.ts';
import { MATRICES_MI, PROFILES_MIS } from '../shared/registry/catalogs.ts';
import {
  evaluateConstraintMargin,
  evaluateLinearIdentifiability,
  evaluateMatchedPairRate,
  evaluatePartialSumEnvelope,
  evaluateQueueBalanceEquation,
  evaluateSafeComparison,
  evaluateSubsetAndWeightedMean,
  isStrictlyFiniteNumber,
} from '../server/methods/MathematicalKernel.ts';
import { executeScientificMethod } from '../server/methods/ScientificMethodsEngine.ts';
import {
  evaluateHyperedge,
  evaluateUnitCompatibility,
  executeDirectedCrossing,
  findContractedChain,
  resolveMetamatrixCell,
  validateConservativeBridgeWeights,
} from '../server/matrices/MetaMatrixEngine.ts';
import {
  compileRequiredCellSpecs,
  NON_SYNTHESIZABLE_MATRICES,
  normalizePeriodInterval,
  registerServerScopeBinding,
  resolveRequiredCellsByKey,
  serverScopeReceiptVerifier,
  specToScopeKey,
  verifySyntheticCellExecution,
} from '../server/data/RequirementPlanner.ts';
import { territoryCatalog, TERRITORY_CATALOG_VERSION } from '../server/data/TerritoryCatalogEngine.ts';
import { AutoDataOrchestrator } from '../server/data/AutoDataOrchestrator.ts';
import { MetaMatrixOrchestrator } from '../server/matrices/MetaMatrixOrchestrator.ts';
import {
  auditGeneratedSynthesis,
  buildGroundTruthFromTask,
  extractGroundTruthSnapshot,
} from '../server/ai/SynthesisAuditor.ts';
import { satyaKernel } from '../server/satya/SATYAKernel.ts';
import { CorpusReader } from '../server/corpus/CorpusReader.ts';
import {
  formatCompatFactorHuman,
  formatMatrixBlockHuman,
  formatMatrixNameHuman,
  formatProfileNameHuman,
} from '../src/lib/naturalLanguage.ts';

const FORBIDDEN_USER_JARGON_RE =
  /\b(?:MI\d{2}|MIS-\d{2}|SATYA|ED16|OBL-\d{2}|F22|F23|Q_REAL|Q_SYNTH|Q_BLOCK|fail-closed|gateProduct)\b/;

// Ensure SATYA corpus receipts are bound deterministically for tests
const _corpusReader = new CorpusReader();
_corpusReader.readAuthorizedCorpus();
satyaKernel.bindCorpusReceipts(_corpusReader.getReceiptBundle());

const NOW_ISO = '2026-12-07T12:00:00.000Z';
const TERR_SP = territoryCatalog.getById('MUN-3550308')!;
const TERR_RJ = territoryCatalog.getById('MUN-3304557')!;
const PER_2026Q1 = normalizePeriodInterval('2026-Q1');

const verifyScope = (c: MISUSDataCell): boolean =>
  Boolean(c.scopeBinding && serverScopeReceiptVerifier(c.scopeBinding, c));

function makeFixtureCell(overrides: Partial<MISUSDataCell> & { grain?: string; scheme?: string } = {}): MISUSDataCell {
  const matrixId: MatrixId = (overrides.matrix_id as MatrixId | undefined) ?? 'MI07';
  const variableId = overrides.variable_id ?? 'WAIT_QUEUE_AVG_DAYS';
  const territory = overrides.territory ?? 'MUN-3550308';
  const period = overrides.period ?? '2026-Q1';
  const scheme = overrides.scheme ?? 'IBGE_MUN7';
  const stratum = overrides.stratum ?? `${scheme}:${territory.replace(/^MUN-/, '')}`;
  const grain = overrides.grain ?? 'MUNICIPIO';
  const dataNature = overrides.data_nature ?? 'REAL';
  const value = overrides.value !== undefined ? overrides.value : 42;
  const isValNum = typeof value === 'number' && Number.isFinite(value);

  const cell: MISUSDataCell = {
    cell_id: overrides.cell_id ?? `FIXTURE_TESTE_LOCAL::${matrixId}::${variableId}::${territory}::${period}`,
    version: overrides.version ?? 1,
    entity_id: overrides.entity_id ?? territory,
    matrix_id: matrixId,
    variable_id: variableId,
    variable_name: overrides.variable_name ?? `Variável de teste local (${variableId})`,
    value,
    unit: overrides.unit ?? 'dias',
    period,
    territory,
    stratum,
    layer: overrides.layer ?? 'ANALYSIS_READY',
    valid_from: normalizePeriodInterval(period).valid_from,
    valid_to: normalizePeriodInterval(period).valid_to,
    system_from: NOW_ISO,
    system_to: null,
    epistemic_state:
      overrides.epistemic_state ??
      (dataNature === 'REAL' ? (isValNum ? 'OBSERVADO' : 'INSUFICIENTE') : 'ESTIMADO'),
    operational_status: overrides.operational_status ?? (isValNum ? 'PASS' : 'INSUFFICIENT'),
    satya_operational_status: overrides.satya_operational_status ?? 'PROCESSADO',
    data_nature: dataNature,
    observation_mask: overrides.observation_mask ?? (dataNature === 'REAL' && isValNum ? 1 : 0),
    value_defined_mask: overrides.value_defined_mask ?? (isValNum ? 1 : 0),
    admissibility_mask: overrides.admissibility_mask ?? (isValNum ? 1 : 0),
    missing_reason: overrides.missing_reason ?? (isValNum ? null : 'FIXTURE_MISSING_VALUE'),
    lineage_ids: overrides.lineage_ids ?? ['FIXTURE_TESTE_LOCAL'],
    provenance: overrides.provenance ?? {
      id: `PROV-FIXTURE-${matrixId}-${variableId}`,
      origin: dataNature,
      originLabel: getOriginDisplayLabel(dataNature),
      whyNotReal:
        dataNature === 'REAL'
          ? 'Fixture local controlada para validação formal (não constitui dado oficial do SUS).'
          : 'Fixture sintética local controlada.',
      realSourceAttempted: 'FIXTURE_TESTE_LOCAL',
      realAccessStatus: dataNature === 'REAL' ? 'ACCESS_DIRECT_VERIFIED' : 'INDIRECT',
      realAccessTimestamp: dataNature === 'REAL' ? NOW_ISO : 'NÃO_CONSULTADO',
      generationOrImputationMethod: 'Fixture local para teste unitário determinístico',
      methodReference: 'TEST_SUITE_CONTINUITY',
      parametersAndSeed: 'seed=fixture',
      modelAssumptions: 'Isolada de resultados operacionais.',
      missingnessMechanism: 'MAR',
      uncertaintyAndInterval: 'N/A',
      imputationRatioPct: 0,
      syntheticRatioPct: dataNature === 'REAL' ? 0 : 100,
      sensitivitySummary: 'Fixture de teste.',
      epistemicState: dataNature === 'REAL' ? 'OBSERVADO' : 'ESTIMADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: `1.0 @ ${NOW_ISO}`,
      lineagePath: ['FIXTURE_TESTE_LOCAL'],
      allowedUses: ['Validação formal de regressão'],
      prohibitedUses: ['Decisão clínica, orçamentária ou institucional real'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    },
    ...(overrides.scopeBinding ? { scopeBinding: overrides.scopeBinding } : {}),
    ...(overrides.syntheticSpecMeta ? { syntheticSpecMeta: overrides.syntheticSpecMeta } : {}),
  };

  if (dataNature === 'REAL' && !overrides.scopeBinding) {
    const pNorm = normalizePeriodInterval(period);
    const territoryCode = territory.replace(/^MUN-/, '');
    cell.scopeBinding = registerServerScopeBinding({
      territoryId: territory,
      scheme,
      code: territoryCode,
      catalogVersion: TERRITORY_CATALOG_VERSION,
      period: pNorm.canonical_period,
      from: pNorm.valid_from,
      to: pNorm.valid_to,
      timeBasis: 'COMPETENCIA',
      entityKey: cell.entity_id,
      stratum: cell.stratum,
      definitionVersion: 'MISUS-VAR-2025.2',
      grain,
      universe: 'POPULACAO_SUS_LOCAL',
      unit: cell.unit,
      sourceRef: 'FIXTURE_TESTE_LOCAL_DS',
      evidenceRef: `EV-FIXTURE-${cell.cell_id}`,
      receiptRef: `RCPT-FIXTURE-${cell.cell_id}`,
    });
  }

  return cell;
}

/* ============================================================================
 * T01–T08: RECUPERAÇÃO MATEMÁTICA, ENVELOPES, COTAS, RAZÕES E MARGENS
 * ============================================================================ */

test('T01: Todos os campos desconhecidos e universo não comprovado -> GAP_DECLARATION com valor/subtotal/cobertura null', () => {
  const res = evaluatePartialSumEnvelope({
    items: [
      { id: 'u1', value: null },
      { id: 'u2', value: undefined },
    ],
    unit: 'leitos',
    expectedCount: null,
  });
  assert.equal(res.outputKind, 'GAP_DECLARATION');
  assert.equal(res.value, null);
  assert.equal(res.observedSubtotal, null);
  assert.equal(res.coverageDenominatorKnown, false);
  assert.equal(res.coveragePct, null);
  assert.equal(res.epistemicState, 'INSUFICIENTE');
});

test('T02: [5, null, 0] com limite [2, 7] para ausente -> subtotal 5, faixa total [7, 12], zero medido preservado', () => {
  const res = evaluatePartialSumEnvelope({
    items: [
      { id: 'a', value: 5 },
      { id: 'b', value: null, lowerBound: 2, upperBound: 7 },
      { id: 'c', value: 0 },
    ],
    unit: 'estabelecimentos',
    nonNegativeDomain: true,
    expectedCount: 3,
  });
  assert.equal(res.outputKind, 'INTERVAL_BOUND');
  assert.equal(res.observedSubtotal, 5);
  assert.deepEqual([res.interval?.lower, res.interval?.upper], [7, 12]);
  assert.equal(res.coverageObserved, 2);
  assert.equal(res.coverageMissing, 1);
});

test('T03: [null, null] sem limites, universo completo não vazio -> subtotal null, lacunas 2, cobertura 0 com denominador válido', () => {
  const res = evaluatePartialSumEnvelope({
    items: [
      { id: 'a', value: null },
      { id: 'b', value: null },
    ],
    unit: 'leitos',
    expectedCount: 2,
  });
  assert.equal(res.outputKind, 'GAP_DECLARATION');
  assert.equal(res.value, null);
  assert.equal(res.observedSubtotal, null);
  assert.equal(res.coverageMissing, 2);
  assert.equal(res.coverageDenominatorKnown, true);
  assert.equal(res.coveragePct, 0);
});

test('T04: Domínio elegível comprovadamente vazio -> média/taxa/cobertura null (não confunde com zero)', () => {
  const meanRes = evaluateSubsetAndWeightedMean({ items: [], unit: 'dias' });
  const rateRes = evaluateMatchedPairRate({ pairs: [], unit: '%' });
  assert.equal(meanRes.value, null);
  assert.equal(meanRes.coveragePct, null);
  assert.equal(meanRes.coverageDenominatorKnown, false);
  assert.equal(rateRes.value, null);
  assert.equal(rateRes.coveragePct, null);
  assert.equal(rateRes.coverageDenominatorKnown, false);
});

test('T05: Numeradores [1, null, 9] e denominadores [2, 10, 30] -> razão do subconjunto pareado 10/32 = 5/16', () => {
  const res = evaluateMatchedPairRate({
    pairs: [
      { id: 'p1', numerator: 1, denominator: 2 },
      { id: 'p2', numerator: null, denominator: 10 },
      { id: 'p3', numerator: 9, denominator: 30 },
    ],
    scale: 1,
    unit: 'proporção',
  });
  assert.equal(res.outputKind, 'PARTIAL_SUBSET_VALUE');
  assert.equal(res.matchedPairsCount, 2);
  assert.deepEqual(res.excludedUnmatchedIds, ['p2']);
  assert.equal(res.value, 10 / 32);
});

test('T06: Denominador 0 com n=0 e denominador 0 com n>0 -> nenhum resultado de taxa zero fabricado', () => {
  const r00 = evaluateMatchedPairRate({
    pairs: [{ id: 'p1', numerator: 0, denominator: 0 }],
    unit: 'taxa',
  });
  const rPos0 = evaluateMatchedPairRate({
    pairs: [{ id: 'p2', numerator: 5, denominator: 0 }],
    unit: 'taxa',
  });
  assert.equal(r00.value, null);
  assert.equal(r00.outputKind, 'GAP_DECLARATION');
  assert.equal(rPos0.value, null);
  assert.equal(rPos0.outputKind, 'GAP_DECLARATION');
  assert.ok(rPos0.gaps.some((g) => g.gapCode === 'INVALID_RATIO_DOMAIN'));
});

test('T07: Intervalo de razão N=[1,4], D=[2,5] -> [1/5, 2]; D=[0,5] -> bloqueado sem divisão por zero', () => {
  const okIv = evaluateMatchedPairRate({
    pairs: [{ id: 'iv1', numerator: null, denominator: null, numLower: 1, numUpper: 4, denLower: 2, denUpper: 5 }],
    scale: 1,
    unit: 'razão',
  });
  assert.equal(okIv.outputKind, 'INTERVAL_BOUND');
  assert.equal(okIv.interval?.lower, 0.2);
  assert.equal(okIv.interval?.upper, 2);

  const badIv = evaluateMatchedPairRate({
    pairs: [{ id: 'iv2', numerator: null, denominator: null, numLower: 1, numUpper: 4, denLower: 0, denUpper: 5 }],
    scale: 1,
    unit: 'razão',
  });
  assert.equal(badIv.outputKind, 'BLOCKED');
  assert.equal(badIv.interval, null);
  assert.equal(badIv.errorCode, 'ZERO_IN_DENOMINATOR_INTERVAL');
});

test('T08: Margem de restrição [0,2], [-3,-1], [-1,2] para m>=0 -> passa, violação demonstrada e indeterminado', () => {
  const passM = evaluateConstraintMargin({ capacity: { lo: 10, hi: 12 }, demand: 10, unit: 'horas' });
  const failM = evaluateConstraintMargin({ capacity: { lo: 7, hi: 9 }, demand: 10, unit: 'horas' });
  const indetM = evaluateConstraintMargin({ capacity: { lo: 9, hi: 12 }, demand: 10, unit: 'horas' });

  assert.equal(passM.feasible, true);
  assert.equal(passM.deficitConfirmed, false);
  assert.deepEqual([passM.interval?.lower, passM.interval?.upper], [0, 2]);

  assert.equal(failM.feasible, false);
  assert.equal(failM.deficitConfirmed, true);
  assert.deepEqual([failM.interval?.lower, failM.interval?.upper], [-3, -1]);

  assert.equal(indetM.feasible, null);
  assert.equal(indetM.deficitConfirmed, false);
  assert.deepEqual([indetM.interval?.lower, indetM.interval?.upper], [-1, 2]);
});

/* ============================================================================
 * T09–T18: MÁSCARAS, CRUZAMENTOS K01–K08, PARTIÇÕES, PONTES, GRÃOS E UNIDADES
 * ============================================================================ */

test('T09: Zero observado, null e sintético preservam máscaras/origens independentes', () => {
  const zeroReal = makeFixtureCell({ cell_id: 'C-ZERO', value: 0, data_nature: 'REAL' });
  const nullReal = makeFixtureCell({ cell_id: 'C-NULL', value: null, data_nature: 'REAL' });
  const synth = makeFixtureCell({ cell_id: 'C-SYNTH', value: 15, data_nature: 'SINTÉTICO' });

  assert.equal(zeroReal.observation_mask, 1);
  assert.equal(zeroReal.value_defined_mask, 1);
  assert.equal(zeroReal.value, 0);

  assert.equal(nullReal.observation_mask, 0);
  assert.equal(nullReal.value_defined_mask, 0);
  assert.equal(nullReal.value, null);

  assert.equal(synth.observation_mask, 0);
  assert.equal(synth.value_defined_mask, 1);
});

test('T10: Duas partições com contrato 1:1 (uma válida e outra duplicada) -> execução parcial + quarentena + reconciliação J', () => {
  const left = [
    makeFixtureCell({ cell_id: 'L-OK', matrix_id: 'MI07', unit: 'procedimentos', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL', value: 25 }),
    makeFixtureCell({ cell_id: 'L-DUP1', matrix_id: 'MI07', unit: 'procedimentos', territory: 'MUN-3304557', period: '2026-Q1', stratum: 'GERAL', value: 30 }),
    makeFixtureCell({ cell_id: 'L-DUP2', matrix_id: 'MI07', unit: 'procedimentos', territory: 'MUN-3304557', period: '2026-Q1', stratum: 'GERAL', value: 35 }),
  ];
  const right = [
    makeFixtureCell({ cell_id: 'R-OK', matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL', value: 80 }),
    makeFixtureCell({ cell_id: 'R-DUP1', matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', territory: 'MUN-3304557', period: '2026-Q1', stratum: 'GERAL', value: 90 }),
    makeFixtureCell({ cell_id: 'R-DUP2', matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', territory: 'MUN-3304557', period: '2026-Q1', stratum: 'GERAL', value: 95 }),
  ];

  const crossing = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI08',
    leftCells: left,
    rightCells: right,
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });

  assert.equal(crossing.partialExecution, true);
  const rec = crossing.compatR.partitionReconciliation;
  assert.ok(rec);
  assert.equal(rec.reconciled, true);
  assert.equal(rec.validPartitions.length, 1);
  assert.equal(rec.quarantinedPartitions.length, 1);
  assert.equal(rec.validPairsJValid, 1);
  assert.equal(rec.cardinalityBlockedPairsJCard, 4);
  assert.equal(rec.totalPairsJ, 5);
});

test('T11: N:N sem ponte bloqueado; N:N com ponte conservativa comprovada valida Σ W = 1', () => {
  const noBridge = validateConservativeBridgeWeights(
    [
      { fromKey: 'K1', toKey: 'T1', weight: 0.6 },
      { fromKey: 'K1', toKey: 'T2', weight: 0.7 },
    ],
    ['K1'],
  );
  assert.equal(noBridge.valid, false);

  const validBridge = validateConservativeBridgeWeights(
    [
      { fromKey: 'K1', toKey: 'T1', weight: 0.4 },
      { fromKey: 'K1', toKey: 'T2', weight: 0.6 },
      { fromKey: 'K2', toKey: 'T1', weight: 1.0 },
    ],
    ['K1', 'K2'],
  );
  assert.equal(validBridge.valid, true);

  const left = [
    makeFixtureCell({ cell_id: 'L1', matrix_id: 'MI07', unit: 'procedimentos', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL', value: 10 }),
    makeFixtureCell({ cell_id: 'L2', matrix_id: 'MI07', unit: 'procedimentos', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL', value: 20 }),
  ];
  const right = [
    makeFixtureCell({ cell_id: 'R1', matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL', value: 70 }),
    makeFixtureCell({ cell_id: 'R2', matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL', value: 85 }),
  ];
  const blockedNN = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI08',
    leftCells: left,
    rightCells: right,
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  assert.equal(blockedNN.compatR.compatValue, 0);
  const k03 = blockedNN.compatR.factors.find((f) => f.factorId === 'K03_CARDINALITY_VALID');
  assert.equal(k03?.pass, 0);
});

test('T12: Grãos diferentes sem ponte bloqueia K07; com agregação documentada passa K07', () => {
  const left = [
    makeFixtureCell({ cell_id: 'L-G', matrix_id: 'MI07', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL' }),
  ];
  const right = [
    makeFixtureCell({ cell_id: 'R-G', matrix_id: 'MI08', variable_id: 'OCCUPANCY_PCT', unit: '%', territory: 'MUN-3550308', period: '2026-Q1', stratum: 'GERAL' }),
  ];
  const withoutBridge = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI08',
    leftCells: left,
    rightCells: right,
    universeFrom: 'ESTABELECIMENTO',
    universeTo: 'MUNICIPIO',
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  const k07Fail = withoutBridge.compatR.factors.find((f) => f.factorId === 'K07_UNIVERSE_GRANULARITY');
  assert.equal(k07Fail?.pass, 0);

  const withBridge = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI08',
    leftCells: left,
    rightCells: right,
    universeFrom: 'ESTABELECIMENTO',
    universeTo: 'MUNICIPIO',
    allowGrainAggregation: true,
    grainBridgeDocumented: 'BRIDGE-ESTAB-MUN-IBGE',
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  const k07Pass = withBridge.compatR.factors.find((f) => f.factorId === 'K07_UNIVERSE_GRANULARITY');
  assert.equal(k07Pass?.pass, 1);
});

test('T13: Quantidade × custo unitário compatível em ARITHMETIC_COMPOSE; dias com R$ em CONSERVATION_CHECK rejeitado', () => {
  const mulOk = evaluateUnitCompatibility({
    uFrom: 'unidades',
    uTo: 'R$/unidade',
    operatorType: 'ARITHMETIC_COMPOSE',
    fromMatrix: 'MI11',
    toMatrix: 'MI13',
    hasMaterialQuantitativeCells: true,
    strictFactual: true,
  });
  assert.equal(mulOk.pass, 1);

  const addBad = evaluateUnitCompatibility({
    uFrom: 'dias',
    uTo: 'R$',
    operatorType: 'CONSERVATION_CHECK',
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    hasMaterialQuantitativeCells: true,
    strictFactual: true,
  });
  assert.equal(addBad.pass, 0);
});

test('T14: MI01 → MI07 opera como auditoria semântica sem exigir join territorial quantitativo', () => {
  const right = [
    makeFixtureCell({ cell_id: 'R-MI07', matrix_id: 'MI07', variable_id: 'WAIT_QUEUE_AVG_DAYS', value: 31 }),
  ];
  const crossing = executeDirectedCrossing({
    fromMatrix: 'MI01',
    toMatrix: 'MI07',
    leftCells: [],
    rightCells: right,
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  assert.equal(crossing.operatorDispatched, 'SEMANTIC_DICTIONARY');
  assert.equal(crossing.joinAnalysis, null);
  assert.equal(crossing.compatR.compatValue, 1);
  const k03 = crossing.compatR.factors.find((f) => f.factorId === 'K03_CARDINALITY_VALID');
  assert.equal(k03?.evaluationState, 'NA_VERIFIED');
});

test('T15: MI07 → MI20 vincula recibos reais sem join genérico; sem recibo verificado gera bloqueio específico', () => {
  const leftWithReceipt = [makeFixtureCell({ cell_id: 'L-REC', matrix_id: 'MI07', value: 22 })];
  const okProv = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI20',
    leftCells: leftWithReceipt,
    rightCells: [],
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  assert.equal(okProv.operatorDispatched, 'PROVENANCE_GOVERNANCE');
  assert.equal(okProv.joinAnalysis, null);
  assert.equal(okProv.compatR.compatValue, 1);

  const cellWithoutReceipt = makeFixtureCell({ cell_id: 'L-NOREC', matrix_id: 'MI07', value: 22 });
  cellWithoutReceipt.scopeBinding = undefined;
  const missingProv = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI20',
    leftCells: [cellWithoutReceipt],
    rightCells: [],
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  assert.equal(missingProv.operatorDispatched, 'PROVENANCE_GOVERNANCE');
  assert.equal(missingProv.joinAnalysis, null);
  assert.equal(missingProv.compatR.compatValue, 0);
});

test('T16: Par sem contrato direto não aprova par direto e K04 fica NA_VERIFIED (não incompatibilidade temporal)', () => {
  const cell = resolveMetamatrixCell('MI07', 'MI15');
  assert.equal(cell.gridCell.status, 'FORBIDDEN_UNCONTRACTED');
  const chain = findContractedChain('MI07', 'MI15', 4);
  assert.equal(chain.createsDirectContract, false);
  if (chain.found) {
    assert.ok(chain.path.length >= 3);
    for (let i = 0; i < chain.path.length - 1; i++) {
      const step = resolveMetamatrixCell(chain.path[i], chain.path[i + 1]);
      assert.equal(step.gridCell.executable, true);
    }
  }
  const direct = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI15',
    leftCells: [makeFixtureCell({ matrix_id: 'MI07' })],
    rightCells: [makeFixtureCell({ matrix_id: 'MI15', variable_id: 'CAIXA_LIQUIDO', unit: 'R$' })],
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  assert.equal(direct.compatR.compatValue, 0);
  const k01 = direct.compatR.factors.find((f) => f.factorId === 'K01_DIRECTED_CONTRACT');
  const k04 = direct.compatR.factors.find((f) => f.factorId === 'K04_PERIOD_ALIGNED');
  assert.equal(k01?.pass, 0);
  assert.equal(k04?.evaluationState, 'NA_VERIFIED');
});

test('T17: Posições fora do escopo ficam NOT_EVALUATED (compatR=null, joinAnalysis=null) preservando 400 posições na grade', async () => {
  const orch = new MetaMatrixOrchestrator();
  const task = await orch.runAnalysisTask({
    title: 'Teste T17 seletividade de K',
    question: 'Avaliar demanda e capacidade no recorte',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    profileId: 'MIS-03',
    routeId: 'R-A',
    mode: 'REAL',
    realCells: [
      makeFixtureCell({ matrix_id: 'MI07', unit: 'procedimentos', value: 18 }),
      makeFixtureCell({ matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', value: 78 }),
    ],
    explicitMatrices: ['MI07', 'MI08'],
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });
  assert.equal(task.directedRelations?.length, 400);
  const outOfScope = task.directedRelations?.find((r) => r.from === 'MI14' && r.to === 'MI15');
  assert.equal(outOfScope?.executionStatus, 'NOT_EVALUATED');
  assert.equal(outOfScope?.compatR, null);
  assert.equal(outOfScope?.joinAnalysis, null);
  assert.equal(
    (task.relationSummaryCounts?.evaluatedInScope ?? 0) + (task.relationSummaryCounts?.notEvaluated ?? 0),
    400,
  );
});

test('T18: MI07→MI08 com múltiplas competências e estratos avalia todas as partições sem colapsar na primeira célula', () => {
  const left = [
    makeFixtureCell({ cell_id: 'L-Q1', matrix_id: 'MI07', unit: 'procedimentos', period: '2026-Q1', stratum: 'EST_A', value: 10 }),
    makeFixtureCell({ cell_id: 'L-Q2', matrix_id: 'MI07', unit: 'procedimentos', period: '2026-Q2', stratum: 'EST_B', value: 20 }),
  ];
  const right = [
    makeFixtureCell({ cell_id: 'R-Q1', matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', period: '2026-Q1', stratum: 'EST_A', value: 75 }),
    makeFixtureCell({ cell_id: 'R-Q2', matrix_id: 'MI08', variable_id: 'CAPACIDADE_PROC', unit: 'procedimentos', period: '2026-Q2', stratum: 'EST_B', value: 82 }),
  ];
  const crossing = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI08',
    leftCells: left,
    rightCells: right,
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  assert.equal(crossing.compatR.compatValue, 1);
  assert.equal(crossing.compatR.pureJoinPairsJ, 2);
  assert.equal(crossing.compatR.compatibleJoinPairsJr, 2);
});

/* ============================================================================
 * T19–T27: ESCOPO 5 DIMENSÕES, MI20 AUSENTE, AQUISIÇÃO, CHAVES E ORIGEM
 * ============================================================================ */

test('T19 & T20: 5 dimensões (MI01, MI07, MI08, MI10, MI20) sem MI20 preserva variáveis independentes e separa contagens de K', async () => {
  const orch = new MetaMatrixOrchestrator();
  const task = await orch.runAnalysisTask({
    title: 'Teste T19/T20 cinco dimensões',
    question: 'Qual a fila média e a taxa de ocupação no recorte?',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    profileId: 'MIS-03',
    routeId: 'R-A',
    mode: 'REAL',
    explicitMatrices: ['MI01', 'MI07', 'MI08', 'MI10', 'MI20'],
    realCells: [
      makeFixtureCell({ matrix_id: 'MI07', variable_id: 'WAIT_QUEUE_AVG_DAYS', variable_name: 'Tempo médio em fila', value: 28, unit: 'dias' }),
      makeFixtureCell({ matrix_id: 'MI08', variable_id: 'OCCUPANCY_PCT', variable_name: 'Taxa de ocupação de leitos', value: 84.5, unit: '%' }),
    ],
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });

  const expectedInScope = task.targetMatrices.length * task.targetMatrices.length;
  assert.equal(task.directedRelations?.length, 400);
  assert.equal(task.relationSummaryCounts?.evaluatedInScope, expectedInScope);
  assert.equal(task.relationSummaryCounts?.notEvaluated, 400 - expectedInScope);

  assert.equal(task.cells.length, 2);
  assert.ok(task.aiSynthesis?.summary.includes('1. Resposta à pergunta:'));
  assert.ok(task.aiSynthesis?.summary.includes('28'));
  assert.ok(task.aiSynthesis?.summary.includes('84,5'));
  assert.ok(!task.aiSynthesis?.summary.includes('Relações verificadas entre dimensões'));
  assert.ok(task.aiSynthesis?.summary.includes('Relações avaliadas no recorte'));
});

test('T21 & T22: syncOutcomes ausente não inventa consulta externa; chave divergente retornada não é aceita nem chamada de inexistência', () => {
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI07'],
    territory: TERR_SP,
    period: PER_2026Q1,
  });
  const spec = specs[0];
  assert.ok(spec);

  // T21: no syncOutcomes -> LOCAL_NO_MATCH (LOCAL_SNAPSHOT) or NOT_QUERIED (AUTHORIZED_REFRESH), realAccessTimestamp = 'NÃO_CONSULTADO'
  const resNoSync = resolveRequiredCellsByKey({
    specs: [spec],
    realCellsPool: [],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 12345,
  });
  assert.equal(resNoSync.coverageBreakdown.entries[0].acquisition_outcome, 'LOCAL_NO_MATCH');
  assert.equal(resNoSync.resolvedCells[0]?.provenance.realAccessTimestamp, 'NÃO_CONSULTADO');

  const resNotQueried = resolveRequiredCellsByKey({
    specs: [spec],
    realCellsPool: [],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'AUTHORIZED_REFRESH',
    seed: 12345,
  });
  assert.equal(resNotQueried.coverageBreakdown.entries[0].acquisition_outcome, 'NOT_QUERIED');
  assert.equal(resNotQueried.resolvedCells[0]?.provenance.realAccessTimestamp, 'NÃO_CONSULTADO');

  // T22: candidate cell returned for DIFFERENT territory (MUN-3304557 instead of MUN-3550308)
  const wrongTerritoryCell = makeFixtureCell({
    matrix_id: spec.matrix_id,
    variable_id: spec.variable_id,
    unit: spec.unit_id,
    grain: spec.grain,
    territory: TERR_RJ.territory_id,
    period: spec.reference_period,
    stratum: spec.stratum_id,
    value: 99,
  });
  const resMismatch = resolveRequiredCellsByKey({
    specs: [spec],
    realCellsPool: [wrongTerritoryCell],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 12345,
  });
  assert.equal(resMismatch.coverageBreakdown.real_keys_count, 0);
  assert.equal(resMismatch.coverageBreakdown.entries[0].acquisition_outcome, 'REJECTED_SCOPE_MISMATCH');
});

test('T23 & T24 & T25: Real tem prioridade sobre sintético; lacuna admissível gera simulação verificada; MI01/MI03/MI05/MI20 nunca são sintetizadas', () => {
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI01', 'MI03', 'MI05', 'MI07', 'MI20'],
    territory: TERR_SP,
    period: PER_2026Q1,
  });
  const mi07Spec = specs.find((s) => s.matrix_id === 'MI07')!;
  assert.ok(mi07Spec);

  const realMi07 = makeFixtureCell({
    matrix_id: 'MI07',
    variable_id: mi07Spec.variable_id,
    unit: mi07Spec.unit_id,
    grain: mi07Spec.grain,
    territory: mi07Spec.territory_id,
    period: mi07Spec.reference_period,
    stratum: mi07Spec.stratum_id,
    value: 19.5,
  });

  const resolved = resolveRequiredCellsByKey({
    specs,
    realCellsPool: [realMi07],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 999,
  });

  // T23: Real wins over synthetic for the same key (no duplicate)
  const mi07Cells = resolved.resolvedCells.filter(
    (c) => c.matrix_id === 'MI07' && c.variable_id === mi07Spec.variable_id,
  );
  assert.equal(mi07Cells.length, 1);
  assert.equal(mi07Cells[0].data_nature, 'REAL');
  assert.equal(mi07Cells[0].value, 19.5);

  // T25: MI01, MI03, MI05, MI20 are NEVER synthesized
  for (const forbiddenM of ['MI01', 'MI03', 'MI05', 'MI20'] as MatrixId[]) {
    assert.ok(NON_SYNTHESIZABLE_MATRICES.has(forbiddenM));
    const synForForbidden = resolved.resolvedCells.filter(
      (c) => c.matrix_id === forbiddenM && c.data_nature === 'SINTÉTICO',
    );
    assert.equal(synForForbidden.length, 0, `${forbiddenM} jamais pode gerar célula sintética.`);
  }

  // T24: Admissible gap in MI07 (another variable) generates verified server-registered synthetic cell
  const otherMi07Syn = resolved.resolvedCells.find(
    (c) => c.matrix_id === 'MI07' && c.data_nature === 'SINTÉTICO',
  );
  assert.ok(otherMi07Syn, 'Lacuna admissível em MI07 deve gerar simulação controlada rotulada.');
  assert.equal(verifySyntheticCellExecution(otherMi07Syn), true);
  assert.equal(otherMi07Syn.observation_mask, 0);
});

test('T26: Recibo forjado e metadado sintético autodeclarado são reprovados pelo servidor', () => {
  const forgedReal = makeFixtureCell({
    cell_id: 'FORGED-RECEIPT-CELL',
    matrix_id: 'MI07',
    value: 50,
    scopeBinding: {
      territoryId: 'MUN-3550308',
      scheme: 'IBGE_MUNICIPIO',
      code: '3550308',
      catalogVersion: TERRITORY_CATALOG_VERSION,
      period: '2026-Q1',
      from: '2026-01-01',
      to: '2026-03-31',
      timeBasis: 'COMPETENCIA',
      entityKey: 'MUN-3550308',
      stratum: 'IBGE_MUNICIPIO:3550308',
      definitionVersion: 'MISUS-VAR-2025.2',
      grain: 'MUNICIPIO',
      universe: 'POPULACAO_SUS_LOCAL',
      unit: 'dias',
      sourceRef: 'FAKE_DS',
      evidenceRef: 'EV-FORGED',
      receiptRef: 'RCPT-UNREGISTERED-FORGED',
    },
  });
  const forgedSynth = makeFixtureCell({
    cell_id: 'FORGED-SYNTH-CELL',
    matrix_id: 'MI08',
    variable_id: 'OCCUPANCY_PCT',
    unit: '%',
    data_nature: 'SINTÉTICO',
    value: 72,
    syntheticSpecMeta: {
      spec_key: 'FAKE::KEY',
      territory_id: 'MUN-3550308',
      reference_period: '2026-Q1',
      grain: 'MUNICIPIO',
      stratum_id: 'IBGE_MUNICIPIO:3550308',
      measure_definition_version: 'MISUS-VAR-2025.2',
      seed: 1,
    } as unknown as MISUSDataCell['syntheticSpecMeta'],
  });
  assert.equal(verifySyntheticCellExecution(forgedSynth), false);

  const crossing = executeDirectedCrossing({
    fromMatrix: 'MI07',
    toMatrix: 'MI08',
    leftCells: [forgedReal],
    rightCells: [forgedSynth],
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
    verifySyntheticCell: verifySyntheticCellExecution,
  });
  assert.equal(crossing.compatR.compatValue, 0);
  const k08 = crossing.compatR.factors.find((f) => f.factorId === 'K08_EPISTEMIC_ADMISSIBILITY');
  assert.equal(k08?.pass, 0);
});

test('T27: Origem efetiva distingue REAL, HÍBRIDO, SINTÉTICO e SEM_BASE_ADMISSIVEL', () => {
  const specs = compileRequiredCellSpecs({
    targetMatrices: ['MI07'],
    territory: TERR_SP,
    period: PER_2026Q1,
  });
  assert.ok(specs.length >= 2);

  const allReal = resolveRequiredCellsByKey({
    specs,
    realCellsPool: specs.map((s, idx) =>
      makeFixtureCell({
        cell_id: `R-${idx}`,
        matrix_id: s.matrix_id,
        variable_id: s.variable_id,
        unit: s.unit_id,
        grain: s.grain,
        territory: s.territory_id,
        period: s.reference_period,
        stratum: s.stratum_id,
        value: 10 + idx,
      }),
    ),
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 10,
  });
  assert.equal(allReal.coverageBreakdown.effective_origin_status, 'REAL');

  const mixed = resolveRequiredCellsByKey({
    specs,
    realCellsPool: [
      makeFixtureCell({
        cell_id: 'R-ONLY-ONE',
        matrix_id: specs[0].matrix_id,
        variable_id: specs[0].variable_id,
        unit: specs[0].unit_id,
        grain: specs[0].grain,
        territory: specs[0].territory_id,
        period: specs[0].reference_period,
        stratum: specs[0].stratum_id,
        value: 12,
      }),
    ],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 10,
  });
  assert.equal(mixed.coverageBreakdown.effective_origin_status, 'HÍBRIDO');

  const allSyn = resolveRequiredCellsByKey({
    specs,
    realCellsPool: [],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 10,
  });
  assert.equal(allSyn.coverageBreakdown.effective_origin_status, 'SINTÉTICO');

  const mi20Specs = compileRequiredCellSpecs({
    targetMatrices: ['MI20'],
    territory: TERR_SP,
    period: PER_2026Q1,
  });
  const noneRes = resolveRequiredCellsByKey({
    specs: mi20Specs,
    realCellsPool: [],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 10,
  });
  assert.equal(noneRes.coverageBreakdown.effective_origin_status, 'SEM_BASE_ADMISSIVEL');
});

/* ============================================================================
 * T28–T30: FALLBACK DETERMINÍSTICO, TRADUÇÕES K01–K08 E NOMES CANÔNICOS
 * ============================================================================ */

test('T28: Gemini indisponível, saída vazia ou número inventado -> fallback determinístico integral e auditado', async () => {
  const orch = new MetaMatrixOrchestrator();
  const baseParams = {
    title: 'Teste T28 síntese auditada',
    question: 'Qual a fila de espera no recorte?',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    profileId: 'MIS-03' as const,
    routeId: 'R-A' as const,
    mode: 'REAL' as const,
    explicitMatrices: ['MI07'] as MatrixId[],
    realCells: [makeFixtureCell({ matrix_id: 'MI07', value: 33 })],
    tryLiveOfficialSource: false,
  };

  const tUnavailable = await orch.runAnalysisTask({ ...baseParams, forceDemoMode: true });
  assert.equal(tUnavailable.aiSynthesis?.auditReport?.passed, true);
  assert.ok(tUnavailable.aiSynthesis?.summary.includes('33'));

  const tEmpty = await orch.runAnalysisTask({
    ...baseParams,
    forceDemoMode: false,
    bufferedGeneratorOverride: async () => ({ text: '   ', model: 'mock-empty', inputTokens: 10, outputTokens: 0 }),
  });
  assert.ok(tEmpty.aiSynthesis?.summary.includes('33'));

  const tHallucinated = await orch.runAnalysisTask({
    ...baseParams,
    forceDemoMode: false,
    bufferedGeneratorOverride: async () => ({
      text: `A fila caiu 97,6% com dados oficiais aprovados. ${MANDATORY_SUS_DISCLAIMER}`,
      model: 'mock-hallucinated',
      inputTokens: 10,
      outputTokens: 20,
    }),
  });
  assert.equal(tHallucinated.aiSynthesis?.auditReport?.outcome, 'REJECTED_FALLBACK_DETERMINISTIC');
  assert.ok(!tHallucinated.aiSynthesis?.summary.includes('97,6%'));
  assert.ok(tHallucinated.aiSynthesis?.summary.includes('33'));
});

test('T29: Traduções de FORBIDDEN_UNCONTRACTED e K04–K08 são distintas e nunca usam orientação territorial genérica para falta de contrato', () => {
  const uncontracted = formatMatrixBlockHuman('FORBIDDEN_UNCONTRACTED: par sem contrato direto');
  assert.ok(/contrato|relação direta/i.test(uncontracted));
  assert.ok(!uncontracted.toLowerCase().includes('territórios diferentes'));

  const ids = [
    'K04_PERIOD_ALIGNED',
    'K05_TERRITORY_ALIGNED',
    'K06_UNIT_COMPATIBLE',
    'K07_UNIVERSE_GRANULARITY',
    'K08_EPISTEMIC_ADMISSIBILITY',
  ];
  const titles = new Set<string>();
  const explanations = new Set<string>();
  for (const id of ids) {
    const h = formatCompatFactorHuman({
      factorId: id,
      name: id,
      applicable: true,
      pass: 0,
      evaluationState: 'FALSE',
      witness: `Falha simulada em ${id}`,
    });
    assert.notEqual(h.title, 'Critério de compatibilidade', `${id} não deve cair no fallback genérico.`);
    titles.add(h.title);
    explanations.add(h.explanation);
  }
  assert.equal(titles.size, 5);
  assert.equal(explanations.size, 5);
});

test('T30: Nomes canônicos MI01–MI20 e perfis MIS-01–MIS-16 idênticos entre catálogo e naturalLanguage', () => {
  for (const m of MATRICES_MI) {
    assert.equal(formatMatrixNameHuman(m.id), m.name);
  }
  for (const p of PROFILES_MIS) {
    assert.equal(formatProfileNameHuman(p.id), p.name);
  }
  assert.equal(formatMatrixNameHuman('MI20'), 'Proveniência e rastreabilidade');
  assert.equal(formatMatrixNameHuman('MI07'), 'Demanda e filas');
  assert.equal(formatMatrixNameHuman('MI10'), 'Oferta e continuidade');
});

/* ============================================================================
 * T31–T40: HIPERARESTAS, REVOGAÇÃO, VETOS, POLÍTICAS, SCHEMA LEGADO E CONSISTÊNCIA
 * ============================================================================ */

test('T31: Hiperaresta com insumo ausente bloqueia conclusão conjunta e preserva componentes independentes', () => {
  const evalH = evaluateHyperedge({
    hyperedgeId: 'H1',
    inputsByMatrix: {
      MI07: { keys: ['MUN-3550308::2026-Q1::MUNICIPIO::IBGE_MUN7:3550308'], cells: [makeFixtureCell({ matrix_id: 'MI07', value: 25 })] },
      MI08: { keys: ['MUN-3550308::2026-Q1::MUNICIPIO::IBGE_MUN7:3550308'], cells: [makeFixtureCell({ matrix_id: 'MI08', variable_id: 'OCCUPANCY_PCT', unit: '%', value: 82 })] },
    },
    strictFactualMode: true,
    verifyScopeReceipt: verifyScope,
  });
  assert.equal(evalH.admissible, false);
  assert.ok(evalH.missingMatrices.length > 0);
  assert.ok(evalH.presentMatrices.includes('MI07') || evalH.presentMatrices.includes('MI08'));
});

test('T32 & T39: Revogação em cascata invalida apenas descendentes, preserva independentes e impede exportação afetada', async () => {
  const orch = new MetaMatrixOrchestrator();
  const task = await orch.runAnalysisTask({
    title: 'Teste T32/T39 revogação',
    question: 'Avaliar demanda e capacidade',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    profileId: 'MIS-03',
    routeId: 'R-A',
    mode: 'REAL',
    explicitMatrices: ['MI07', 'MI08'],
    realCells: [
      makeFixtureCell({ cell_id: 'CELL-T32-A', matrix_id: 'MI07', value: 20 }),
      makeFixtureCell({ cell_id: 'CELL-T32-B', matrix_id: 'MI08', variable_id: 'OCCUPANCY_PCT', unit: '%', value: 75 }),
    ],
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });

  const targetNode = task.dependencyGraph?.nodes.find((n) => n.id.includes('CELL-T32-A'));
  assert.ok(targetNode);
  const revoked = orch.revokeInTask(task.taskId, targetNode.id, 'Evidência substituída em auditoria T32');
  assert.ok(revoked.revokedNodeIds.includes(targetNode.id));
  assert.equal(revoked.exportBlocked, true);
  assert.throws(() => orch.exportReport(task.taskId, 'markdown'));
  const indepNode = task.dependencyGraph?.nodes.find((n) => n.id.includes('CELL-T32-B'));
  assert.ok(indepNode && !revoked.revokedNodeIds.includes(indepNode.id));
});

test('T33: Cenário com déficit de capacidade/caixa não é compensado por média; ausência de solução demonstrada ≠ inviabilidade universal', () => {
  const deficit = evaluateConstraintMargin({
    capacity: 100,
    reserve: 20,
    demand: 110,
    unit: 'horas',
  });
  assert.equal(deficit.deficitConfirmed, true);
  assert.equal(deficit.feasible, false);

  const uncertain = evaluateConstraintMargin({
    capacity: { lo: 90, hi: 130 },
    reserve: 10,
    demand: 100,
    unit: 'horas',
  });
  assert.equal(uncertain.deficitConfirmed, false);
  assert.equal(uncertain.feasible, null);
});

test('T34: Nenhum gatilho automático de análise/rede ao montar tela e LOCAL_SNAPSHOT não consulta rede', async () => {
  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(!/useEffect\([^)]*runAutomatedAnalysis|useEffect\([^)]*runAnalysisTask/.test(appSource));

  const autoOrch = new AutoDataOrchestrator();
  const run = await autoOrch.runAutomatedAnalysis({
    profileId: 'MIS-03',
    purpose: 'DIAGNOSTICO_SITUACIONAL',
    dataAccess: 'LOCAL_SNAPSHOT',
    territoryId: 'MUN-3550308',
    period: '2026-Q1',
    useGemini: false,
  });
  assert.equal(run.task.dataAccess, 'LOCAL_SNAPSHOT');
  assert.equal(run.task.orchestrationPolicy, 'AUTO_REAL_FIRST');
  assert.equal(run.task.mode, 'HÍBRIDO');
});

test('T35: Normalização de políticas legadas e rejeição de valores desconhecidos', () => {
  assert.equal(normalizeAnalysisPolicy('STRICT_REAL'), 'AUTO_REAL_FIRST');
  assert.equal(normalizeAnalysisPolicy('SYNTHETIC_ISOLATED'), 'AUTO_REAL_FIRST');
  assert.throws(() => normalizeAnalysisPolicy('MODO_INVENTADO'));

  assert.equal(normalizeAnalysisMode('REAL'), 'HÍBRIDO');
  assert.equal(normalizeAnalysisMode('SINTÉTICO'), 'HÍBRIDO');
  assert.throws(() => normalizeAnalysisMode('MODO_ILEGAL'));
});

test('T36: Leitura compatível de tarefa legada sem envelopes ou relationSummaryCounts sem fabricar valores', () => {
  const legacyTask = {
    taskId: 'LEGACY-TASK-001',
    territory: 'MUN-3550308',
    period: '2024',
    dataNature: 'SINTÉTICO' as const,
    mode: 'SINTÉTICO' as const,
    satyaReport: { gateF22Passed: true, gateProduct: 1 as const },
    cells: [],
    scenarios: [],
    evidences: [],
    claims: [],
    targetMatrices: ['MI07'],
  } as unknown as AnalysisTaskRecord;

  const gt = buildGroundTruthFromTask(legacyTask);
  assert.equal(gt.taskId, 'LEGACY-TASK-001');
  assert.equal(gt.releaseGlobal, false);
  assert.equal(gt.allowedNumbers.includes('99.5'), false);
});

test('T37: Entrada NaN/Infinity/bool/null, divisão por zero e unidade desconhecida rejeitadas sem coerção', () => {
  assert.equal(isStrictlyFiniteNumber(NaN), false);
  assert.equal(isStrictlyFiniteNumber(Infinity), false);
  assert.equal(isStrictlyFiniteNumber(true as unknown), false);
  assert.equal(isStrictlyFiniteNumber(null), false);

  const typeErr = evaluatePartialSumEnvelope({
    items: [
      { id: 'ok', value: 10 },
      { id: 'bad-bool', value: true },
      { id: 'bad-nan', value: Number.NaN },
    ],
    unit: 'leitos',
  });
  assert.equal(typeErr.outputKind, 'BLOCKED');
  assert.equal(typeErr.errorCode, 'TYPE_COERCION_BLOCKED');
  assert.equal(typeErr.typeErrors.length, 2);

  const unknownUnit = evaluateUnitCompatibility({
    uFrom: 'unidade_desconhecida_xyz',
    uTo: 'outra_desconhecida_abc',
    operatorType: 'CONSERVATION_CHECK',
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    hasMaterialQuantitativeCells: true,
    strictFactual: true,
  });
  assert.equal(unknownUnit.pass, 0);

  const safeCmpNull = evaluateSafeComparison({ current: 10, baseline: null, unit: 'dias' });
  assert.equal(safeCmpNull.outputKind, 'GAP_DECLARATION');
  assert.equal(safeCmpNull.absoluteDiff, null);

  const safeCmpZeroBase = evaluateSafeComparison({ current: 10, baseline: 0, unit: 'dias' });
  assert.equal(safeCmpZeroBase.absoluteDiff, 10);
  assert.equal(safeCmpZeroBase.relativeDiffPct, null);
});

test('T38: Consistência entre resumo, células, relatório da célula e exportação Markdown/CSV/JSON', async () => {
  const orch = new MetaMatrixOrchestrator();
  const task = await orch.runAnalysisTask({
    title: 'Teste T38 consistência ponta a ponta',
    question: 'Qual o tempo médio de fila no recorte?',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    profileId: 'MIS-03',
    routeId: 'R-A',
    mode: 'REAL',
    explicitMatrices: ['MI07', 'MI20'],
    realCells: [makeFixtureCell({ cell_id: 'CELL-T38', matrix_id: 'MI07', value: 41.5, unit: 'dias' })],
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });

  const md = orch.exportReport(task.taskId, 'markdown').body;
  const csv = orch.exportReport(task.taskId, 'csv').body;
  const jsonPayload = JSON.parse(orch.exportReport(task.taskId, 'json').body) as {
    governance: { releaseGlobal: boolean };
    task: AnalysisTaskRecord;
  };
  const cellReport = orch.getCellAnalysisReport(task.taskId, 'CELL-T38');

  assert.ok(md.includes('41.5') || md.includes('41,5'));
  assert.ok(csv.includes('41.5'));
  assert.equal(jsonPayload.task.cells[0].value, 41.5);
  assert.equal(cellReport?.valueAndSemantics.rawValue, 41.5);
  assert.equal(cellReport?.originAndProvenance.dataNature, 'REAL');
  assert.equal(jsonPayload.governance.releaseGlobal, false);
});

test('T40: Uma variável válida + várias ausentes + todas relações diretas bloqueadas -> resposta útil sem relação inventada', async () => {
  const orch = new MetaMatrixOrchestrator();
  const task = await orch.runAnalysisTask({
    title: 'Teste T40 resposta útil com lacunas',
    question: 'Qual a situação da fila de espera frente à continuidade assistencial?',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    profileId: 'MIS-03',
    routeId: 'R-A',
    mode: 'REAL',
    explicitMatrices: ['MI07', 'MI10'],
    realCells: [makeFixtureCell({ cell_id: 'CELL-T40', matrix_id: 'MI07', variable_name: 'Tempo médio em fila', value: 52, unit: 'dias' })],
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });

  assert.equal(task.cells.length, 1);
  assert.ok(task.aiSynthesis?.summary.includes('1. Resposta à pergunta:'));
  assert.ok(task.aiSynthesis?.summary.includes('52'));
  assert.doesNotMatch(task.aiSynthesis?.summary ?? '', FORBIDDEN_USER_JARGON_RE);
  const directMi07Mi10 = task.directedRelations?.find((r) => r.from === 'MI07' && r.to === 'MI10');
  assert.ok(
    directMi07Mi10?.executionStatus === 'FORBIDDEN_UNCONTRACTED' ||
      directMi07Mi10?.executionStatus === 'BLOCKED_CANDIDATE',
  );
});

/* ============================================================================
 * 6 REGRESSÕES OBRIGATÓRIAS (§17)
 * ============================================================================ */

test('REG-01: NAYA B1–B7 não converte desconhecido em B4 e exige condições disjuntas demonstradas em B3', () => {
  const unsupportedRes = executeScientificMethod('NAYA:B1_B7_HEPTAVALENT', {
    targetId: 'CLAIM-REG01-UNSUP',
    perspectives: [
      { perspective: 'P1', mark: 'A', condition: 'sem prova', disjointFromOthers: true, hasSupport: false },
    ],
  });
  const unsupOut = unsupportedRes.output as { nayaCode: string | null; unsupportedBlocked: boolean };
  assert.equal(unsupOut.nayaCode, null);
  assert.equal(unsupOut.unsupportedBlocked, true);

  const unknownERes = executeScientificMethod('NAYA:B1_B7_HEPTAVALENT', {
    targetId: 'CLAIM-REG01-UNK',
    perspectives: [
      { perspective: 'P1', mark: 'E', condition: 'dado ausente', disjointFromOthers: true, hasSupport: true, fromUnknownData: true },
    ],
  });
  const unkOut = unknownERes.output as { nayaCode: string | null; unknownToB4Blocked: boolean };
  assert.equal(unkOut.nayaCode, null);
  assert.equal(unkOut.unknownToB4Blocked, true);

  const b3ConflictRes = executeScientificMethod('NAYA:B1_B7_HEPTAVALENT', {
    targetId: 'CLAIM-REG01-B3',
    perspectives: [
      { perspective: 'P1', mark: 'A', condition: 'turno diurno', disjointFromOthers: false, hasSupport: true },
      { perspective: 'P2', mark: 'N', condition: 'turno diurno', disjointFromOthers: false, hasSupport: true },
    ],
  });
  const b3Out = b3ConflictRes.output as { b3ConflictDetected: boolean; epistemicState: string };
  assert.equal(b3Out.b3ConflictDetected, true);
  assert.equal(b3Out.epistemicState, 'CONFLITANTE');
});

test('REG-02: Subtotal com valor negativo ou domínio assinado nunca produz cota inferior unilateral T >= S_obs', () => {
  const signedPartial = evaluatePartialSumEnvelope({
    items: [
      { id: 'saldo_a', value: -120 },
      { id: 'saldo_b', value: 50 },
      { id: 'saldo_c', value: null },
    ],
    unit: 'R$',
    nonNegativeDomain: false,
    expectedCount: 3,
  });
  assert.equal(signedPartial.outputKind, 'PARTIAL_SUBSET_VALUE');
  assert.equal(signedPartial.observedSubtotal, -70);
  assert.equal(signedPartial.interval, null);

  const contradiction = evaluatePartialSumEnvelope({
    items: [
      { id: 'x1', value: -5 },
      { id: 'x2', value: null },
    ],
    unit: 'R$',
    nonNegativeDomain: true,
    expectedCount: 2,
  });
  assert.equal(contradiction.outputKind, 'BLOCKED');
  assert.equal(contradiction.errorCode, 'DOMAIN_NON_NEGATIVE_VIOLATION');
});

test('REG-03: Máscaras de simulação e origem derivada impedem classificar resultado derivado de simulação como OBSERVED_RESULT', () => {
  const mixedEnv = evaluatePartialSumEnvelope({
    items: [
      { id: 'r1', value: 100, dataNature: 'REAL' },
      { id: 's1', value: 40, dataNature: 'SINTÉTICO' },
    ],
    unit: 'leitos',
    nonNegativeDomain: true,
    expectedCount: 2,
  });
  assert.equal(mixedEnv.derivedFromSimulation, true);
  assert.equal(mixedEnv.dataNature, 'HÍBRIDO');
  assert.equal(mixedEnv.epistemicState, 'ESTIMADO');

  const queueEq = evaluateQueueBalanceEquation({ qStart: 100, entries: 40, served: 30, exits: 5, qEnd: null });
  assert.equal(queueEq.solvedVariable, 'qEnd');
  assert.equal(queueEq.solvedValue, 105);

  const unident = evaluateLinearIdentifiability([[1, 1]], [10], [1, 0]);
  assert.equal(unident.identifiable, false);
  const ident = evaluateLinearIdentifiability([[1, 1]], [10], [2, 2]);
  assert.equal(ident.identifiable, true);
  assert.equal(ident.value, 20);
});

test('REG-04: Chave completa isola a mesma variável em dois territórios distintos sem vazamento', () => {
  const specA = compileRequiredCellSpecs({
    targetMatrices: ['MI07'],
    territory: TERR_SP,
    period: PER_2026Q1,
  })[0];
  const specB = compileRequiredCellSpecs({
    targetMatrices: ['MI07'],
    territory: TERR_RJ,
    period: PER_2026Q1,
  })[0];

  assert.notEqual(logicalKey(specToScopeKey(specA)), logicalKey(specToScopeKey(specB)));

  const cellOnlyA = makeFixtureCell({
    matrix_id: specA.matrix_id,
    variable_id: specA.variable_id,
    unit: specA.unit_id,
    grain: specA.grain,
    territory: specA.territory_id,
    period: specA.reference_period,
    stratum: specA.stratum_id,
    value: 14,
  });

  const resolved = resolveRequiredCellsByKey({
    specs: [specA, specB],
    realCellsPool: [cellOnlyA],
    period: PER_2026Q1,
    orchestrationPolicy: 'AUTO_REAL_FIRST',
    dataAccess: 'LOCAL_SNAPSHOT',
    seed: 77,
  });
  assert.equal(resolved.coverageBreakdown.real_keys_count, 1);
  assert.equal(resolved.coverageBreakdown.synthetic_keys_count, 1);
  const entryA = resolved.coverageBreakdown.entries.find((e) => e.spec_key === logicalKey(specToScopeKey(specA)));
  const entryB = resolved.coverageBreakdown.entries.find((e) => e.spec_key === logicalKey(specToScopeKey(specB)));
  assert.equal(entryA?.bucket, 'Q_REAL');
  assert.equal(entryB?.bucket, 'Q_SYNTH');
});

test('REG-05: Erro de operador isolado registra OPERATOR_ISOLATED_ERROR sem apagar células nem síntese independentes', async () => {
  const orch = new MetaMatrixOrchestrator();
  const task = await orch.runAnalysisTask({
    title: 'Teste REG-05 erro de operador isolado',
    question: 'Avaliar tempo de fila e determinante da matriz de risco',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    profileId: 'MIS-03',
    routeId: 'R-A',
    mode: 'REAL',
    explicitMatrices: ['MI07'],
    explicitModules: ['MATH_DETERMINANT_CHECK'],
    realCells: [makeFixtureCell({ cell_id: 'CELL-REG05', matrix_id: 'MI07', value: 29 })],
    mathMatrixInput: [[1, 2], [3]],
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });
  assert.equal(task.cells.length, 1);
  assert.equal(task.cells[0].value, 29);
  assert.ok(task.structuredGaps?.some((g) => g.reasonCode === 'OPERATOR_ISOLATED_ERROR'));
  assert.ok(task.aiSynthesis?.summary.includes('29'));
});

test('REG-06: Segurança sistêmica preservada (release_global=false, bloqueio de mistura NC05 e auditoria de alucinação)', async () => {
  const orch = new MetaMatrixOrchestrator();
  await assert.rejects(
    () =>
      orch.runAnalysisTask({
        title: 'Mistura proibida REG-06',
        question: 'Avaliar fila',
        territory: 'MUN-3550308',
        period: '2026-Q1',
        profileId: 'MIS-03',
        routeId: 'R-A',
        mode: 'SINTÉTICO',
        realCells: [makeFixtureCell({ matrix_id: 'MI07', value: 20 })],
        forceDemoMode: true,
      }),
    /Isolamento NC05/,
  );

  const gt = extractGroundTruthSnapshot({
    taskId: 'SEC-REG06',
    territory: 'MUN-3550308',
    period: '2026-Q1',
    dataNature: 'SINTÉTICO',
    mode: 'HÍBRIDO',
    satyaReport: { gateF22Passed: true, gateProduct: 1 },
    cells: [makeFixtureCell({ matrix_id: 'MI07', data_nature: 'SINTÉTICO', value: 20 })],
  });
  assert.equal(gt.releaseGlobal, false);
  const badAudit = auditGeneratedSynthesis(
    'Os dados oficiais do SUS comprovam queda de 88,3% com release_global=true.',
    gt,
    { sourceMode: 'GEMINI', rawCandidateTextForHash: 'reg06-bad' },
  );
  assert.equal(badAudit.passed, false);
  assert.ok(badAudit.findings.some((f) => f.code === 'UNSUPPORTED_NUMERIC_CLAIM'));
  assert.ok(badAudit.findings.some((f) => f.code === 'RELEASE_GLOBAL_OR_APPROVAL_CONTRADICTION'));
});
