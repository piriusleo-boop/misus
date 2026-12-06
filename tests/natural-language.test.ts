/**
 * MISUS — Natural Language & Human Communication Verification Suite (§25)
 * Verifies:
 * - Natural Brazilian Portuguese semantic dictionary for epistemic states & data natures (§06)
 * - 7-question human provenance presentation (§14) while preserving all 24 internal fields
 * - Deterministic synthesis free of computational/internal jargon while passing SynthesisAuditor
 * - Adversarial synthesis claims still strictly blocked (release_global=true, fabricated numbers, vetoed plans)
 * - HTML & Markdown exports clear in natural Portuguese with mandatory SUS disclaimer intact
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { MANDATORY_SUS_DISCLAIMER, type ProvenanceRecord } from '../shared/contracts/misus.ts';
import {
  cleanInternalCodes,
  formatDataNatureHuman,
  formatEpistemicStateHuman,
  formatNumberPtBr,
  formatPeriodHuman,
  sanitizeUserError,
} from '../src/lib/naturalLanguage.ts';
import { buildHumanProvenanceSections, buildProvenance24Fields } from '../src/lib/provenanceFields.ts';
import { metaMatrixOrchestrator } from '../server/matrices/MetaMatrixOrchestrator.ts';
import { auditGeneratedSynthesis, extractGroundTruthSnapshot } from '../server/ai/SynthesisAuditor.ts';

const FORBIDDEN_USER_JARGON_RE =
  /\b(SATYA|release_global|Gate\s*F22|NC20|NC08|ED16|SHA-256|AUTO_REAL_FIRST|STRICT_REAL|SYNTHETIC_ISOLATED|Q_REAL|Q_SYNTH|Q_BLOCK|MI0[1-9]|MI1[0-9]|MI20|MIS-0[1-9]|MIS-1[0-6]|R-[A-G]|TASK-[A-Z0-9-]+)\b/;

test('NL-01: Semantic dictionary maps all canonical epistemic states and data natures to clear Portuguese (§06)', () => {
  assert.equal(formatEpistemicStateHuman('OBSERVADO'), 'Informação observada diretamente em fonte oficial');
  assert.equal(formatEpistemicStateHuman('CALCULADO'), 'Valor calculado a partir de informações disponíveis');
  assert.equal(formatEpistemicStateHuman('ESTIMADO'), 'Valor estimado a partir de método estatístico ou de preenchimento');
  assert.equal(formatEpistemicStateHuman('NÃO_VERIFICADO'), 'Informação não verificada');
  assert.equal(formatEpistemicStateHuman('CONFLITANTE'), 'Informações divergentes entre fontes');
  assert.equal(formatEpistemicStateHuman('INSUFICIENTE'), 'Informações insuficientes para conclusão');

  assert.equal(formatDataNatureHuman('REAL'), 'Informações reais obtidas de fontes oficiais');
  assert.equal(
    formatDataNatureHuman('SINTÉTICO'),
    'Informações simuladas exclusivamente para fins demonstrativos ou analíticos',
  );
  assert.equal(
    formatDataNatureHuman('HÍBRIDO'),
    'Combinação de informações reais e informações simuladas ou estimadas',
  );
  assert.equal(formatDataNatureHuman('IMPUTADO'), 'Informações estimadas para preencher lacunas nos dados');
});

test('NL-02: Human provenance organizes into 7 clear Portuguese questions while keeping 24 internal fields intact (§14)', () => {
  const sample: ProvenanceRecord = {
    id: 'PROV-TEST-001',
    origin: 'SINTÉTICO',
    originLabel: 'SINTÉTICO — SIMULAÇÃO',
    whyNotReal: 'Demonstração controlada sem consulta a microdados reais.',
    realSourceAttempted: 'DATASUS / SIOPS',
    realAccessStatus: 'ACCESS_FAILED',
    realAccessTimestamp: '2026-12-06T12:00:00.000Z',
    generationOrImputationMethod: 'Simulação controlada para fins demonstrativos',
    methodReference: 'UNECE / ONS',
    parametersAndSeed: 'seed=20260401',
    modelAssumptions: 'Distribuição de referência territorial',
    missingnessMechanism: 'UNASSESSED',
    uncertaintyAndInterval: '±5%',
    imputationRatioPct: 0,
    syntheticRatioPct: 100,
    sensitivitySummary: 'Estável sob perturbação de ±5%.',
    epistemicState: 'ESTIMADO',
    operationalStatus: 'PASS',
    versionAndTimestamp: '1.0 @ 2026-12-06T12:00:00.000Z',
    lineagePath: ['SYNTHETIC_DEMO', 'CELL_BUILD'],
    allowedUses: ['Exploração demonstrativa'],
    prohibitedUses: ['Uso como estatística oficial do SUS'],
    susDisclaimer: MANDATORY_SUS_DISCLAIMER,
  };

  const fields24 = buildProvenance24Fields(sample);
  assert.equal(fields24.length, 24);

  const human7 = buildHumanProvenanceSections(sample);
  assert.equal(human7.length, 7);
  assert.equal(human7[0].question, 'De onde veio esta informação?');
  assert.equal(human7[1].question, 'A informação foi observada, estimada ou simulada?');
  assert.equal(human7[6].question, 'Para quais finalidades não deve ser utilizada?');

  const combined = human7.map((s) => `${s.question} ${s.answer}`).join(' ');
  assert.doesNotMatch(combined, /PROV-TEST-001|ACCESS_FAILED|SATYA|release_global|SyntheticRun/);
});

test('NL-03: Deterministic synthesis uses natural Portuguese without internal codes and passes SynthesisAuditor', async () => {
  const task = await metaMatrixOrchestrator.runAnalysisTask({
    title: 'Análise demonstrativa do SUS',
    question: 'Como estão organizados os serviços e recursos de saúde no recorte demonstrativo?',
    territory: 'Brasil',
    period: '2024',
    profileId: 'MIS-12',
    routeId: 'R-E',
    mode: 'SINTÉTICO',
    seed: 20260401,
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });

  const summary = task.aiSynthesis?.summary ?? '';
  assert.ok(summary.length > 50, 'Deterministic summary should be substantive');
  assert.ok(summary.includes(MANDATORY_SUS_DISCLAIMER), 'Must include mandatory SUS disclaimer');
  assert.doesNotMatch(summary, FORBIDDEN_USER_JARGON_RE, `Found technical jargon in summary: ${summary}`);

  // Confirm internal governance lock and audit pass remain 100% intact
  assert.equal(task.satyaReport.releaseGlobal, false);
  assert.equal(task.aiSynthesis?.auditReport?.passed, true);

  // Confirm adversarial claims are STILL blocked by SynthesisAuditor
  const gt = extractGroundTruthSnapshot({
    taskId: task.taskId,
    territory: task.territory,
    period: task.period,
    dataNature: task.dataNature,
    mode: task.mode,
    satyaReport: task.satyaReport,
    cells: task.cells,
    scenarios: task.scenarios,
    oecdResult: task.oecdResult,
    isolationReport: task.isolationReport,
    executionPlan: task.executionPlan,
    formulas: task.formulas,
    targetMatrices: task.targetMatrices,
    evidencesCount: task.evidences.length,
    claimsCount: task.claims.length,
  });
  const badAudit = auditGeneratedSynthesis(
    'Estes são dados oficiais do SUS confirmados com release_global=true e taxa inventada de 987654%.',
    gt,
  );
  assert.equal(badAudit.passed, false);
  assert.ok(badAudit.findings.length >= 2);
});

test('NL-04: HTML report export is clean natural Portuguese without internal technical headers', async () => {
  const task = await metaMatrixOrchestrator.runAnalysisTask({
    title: 'Financiamento e rede de saúde',
    question: 'Qual o panorama demonstrativo para o Brasil?',
    territory: 'Brasil',
    period: '2024',
    profileId: 'MIS-03',
    routeId: 'R-E',
    mode: 'SINTÉTICO',
    seed: 20260401,
    forceDemoMode: true,
    tryLiveOfficialSource: false,
  });

  const html = metaMatrixOrchestrator.exportReport(task.taskId, 'html');
  assert.ok(html.body.includes(MANDATORY_SUS_DISCLAIMER));
  assert.doesNotMatch(html.body, /Gate F22|ED16 SHA-256|SATYA:\s*ATIVO/);
});

test('NL-05: Number, period, internal-code cleaning, and error sanitization helpers behave cleanly', () => {
  assert.equal(formatNumberPtBr(1250.5, 'R$'), 'R$ 1.250,50');
  assert.equal(formatNumberPtBr(78.4, '%'), '78,4%');
  assert.equal(formatNumberPtBr(null), 'Sem dado disponível');
  assert.equal(formatPeriodHuman('LATEST_OFFICIAL'), 'Último período oficial disponível');
  assert.equal(formatPeriodHuman('2025-Q1'), '1º trimestre de 2025');

  const cleaned = cleanInternalCodes('Verificação SATYA sobre MI14 e MIS-12 com release_global=false');
  assert.doesNotMatch(cleaned, /SATYA|MI14|MIS-12|release_global/);

  const friendlyErr = sanitizeUserError(new Error('HTTP 500 Internal SyntaxError: Unexpected token < in JSON'));
  assert.doesNotMatch(friendlyErr, /500|SyntaxError|JSON/i);
});
