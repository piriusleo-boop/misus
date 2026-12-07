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
  formatCompatFactorHuman,
  formatDataNatureHuman,
  formatEpistemicStateHuman,
  formatLimitationHuman,
  formatMatrixBlockHuman,
  formatNumberPtBr,
  formatPeriodHuman,
  formatRecommendedActionHuman,
  formatVerificationStatusHuman,
  MANDATORY_HYBRID_POLICY_LABEL,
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

test('MISUS_HYBRID_PATCH_H17_H18_H20: Tradução determinística de bloqueios e fatores K01-K08 sem jargão interno nem confusão de N/A com aprovado', () => {
  assert.equal(
    MANDATORY_HYBRID_POLICY_LABEL,
    'Modo híbrido automático — informações oficiais priorizadas; informações simuladas complementam somente as lacunas admissíveis.',
  );

  // H17: Exact legacy messages replaced cleanly
  const msgMean = formatMatrixBlockHuman('n = 0 células numéricas observadas.');
  assert.equal(msgMean, 'Não há valores numéricos válidos para calcular este resultado no recorte escolhido.');
  assert.doesNotMatch(msgMean, /n\s*=\s*0|K02_KEYS_EXPLICIT|NC07\/P07|fail-closed/);

  const msgK02 = formatMatrixBlockHuman(
    'K02_KEYS_EXPLICIT — Chaves relacionais explícitas ausentes (NC07/P07 fail-closed, zero default demo keys)',
  );
  assert.equal(msgK02, 'Não há informações suficientes para relacionar estas duas dimensões no mesmo recorte.');
  assert.doesNotMatch(msgK02, /K02_KEYS_EXPLICIT|NC07\/P07|fail-closed/);

  const msgAction = formatRecommendedActionHuman(
    'Verifique a homogeneidade dimensional das entradas antes de recalcular ou forneça chaves explícitas.',
  );
  assert.doesNotMatch(msgAction, /homogeneidade dimensional|chaves explícitas/i);

  // H17: K02 pass vs fail vs N/A distinguished strictly
  const k02Pass = formatCompatFactorHuman({
    factorId: 'K02',
    name: 'K02_KEYS_EXPLICIT',
    pass: 1,
    applicable: true,
    witness: 'Chaves explícitas presentes: 1×1',
  });
  assert.equal(k02Pass.statusLabel, 'Atendido');
  assert.equal(k02Pass.explanation, 'Foram identificadas informações que podem ser relacionadas no recorte selecionado.');
  assert.doesNotMatch(`${k02Pass.title} ${k02Pass.explanation}`, /K02_KEYS_EXPLICIT|0|1|fail-closed/);

  const k02Fail = formatCompatFactorHuman({
    factorId: 'K02',
    name: 'K02_KEYS_EXPLICIT',
    pass: 0,
    applicable: true,
    witness: 'Chaves relacionais explícitas ausentes (NC07/P07)',
  });
  assert.equal(k02Fail.statusLabel, 'Impedimento');
  assert.equal(k02Fail.explanation, 'Não há informações suficientes para relacionar estas duas dimensões no mesmo recorte.');

  const k06Na = formatCompatFactorHuman({
    factorId: 'K06',
    name: 'K06_UNIT_COMPAT',
    pass: 1,
    applicable: false,
    witness: 'N/A',
  });
  assert.equal(k06Na.statusLabel, 'Não aplicável');
  assert.equal(k06Na.explanation, 'Este critério não se aplica a esta relação.');
  assert.notEqual(k06Na.statusLabel, 'Atendido');
});

test('E28–E31: Identificadores com zeros à esquerda, p.p. vs %, status honestos e formatLimitationHuman sem inversão otimista', () => {
  // E28: Preserva códigos com zero à esquerda literalmente
  assert.equal(formatNumberPtBr('00123'), '00123');
  assert.equal(formatNumberPtBr('0102030', 'CNES'), '0102030');

  // E29: Separa pontos percentuais (p.p.) de porcentagem (%)
  assert.equal(formatNumberPtBr(1.5, 'p.p.'), '1,5 p.p.');
  assert.doesNotMatch(formatNumberPtBr(1.5, 'p.p.'), /1,5%/);
  assert.equal(formatNumberPtBr(78.4, '%'), '78,4%');

  // E30: Evita conflação com "Confirmado" em status de elegibilidade/aprovação/estimativa
  assert.equal(formatVerificationStatusHuman('PASS').label, 'Critérios atendidos no recorte');
  assert.equal(formatVerificationStatusHuman('ELEGIVEL').label, 'Elegível no recorte');
  assert.equal(formatVerificationStatusHuman('ESTIMADO').label, 'Estimado por método analítico ou estatístico');
  assert.equal(formatVerificationStatusHuman('PARCIAL').label, 'Atendido parcialmente (com ressalvas)');
  for (const status of ['PASS', 'ELEGIVEL', 'ESTIMADO', 'PARCIAL']) {
    assert.doesNotMatch(formatVerificationStatusHuman(status).label, /\bConfirmad[oa]\b/i);
  }

  // E31: formatLimitationHuman jamais transforma falha de checkpoint/auditoria/orçamento em confirmação positiva
  const dangerousWarnings = [
    'Checkpoint SHA-256 inválido na retomada da tarefa.',
    'Falha na auditoria pós-geração da síntese.',
    'Probabilidade baseada em logits indisponível e estouro do orçamento de tokens.',
  ];
  for (const raw of dangerousWarnings) {
    const out = formatLimitationHuman(raw);
    assert.doesNotMatch(out, /Checkpoint.*verificado|auditoria aprovada|dentro do orçamento/i);
    assert.ok(out.length > 0);
  }
});


