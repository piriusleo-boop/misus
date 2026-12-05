/**
 * MISUS — Node.js Unit Test Suite (node:test)
 * Executes all MP01–MP22 and core SATYA / SATYA-IA runtime verification checks.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { CorpusReader } from '../server/corpus/CorpusReader.ts';
import { computeMAE, computeRMSE } from '../server/indicators/OECDCompositeEngine.ts';
import { ExactRational } from '../server/methods/MathematicalKernel.ts';
import { SATYAKernel } from '../server/satya/SATYAKernel.ts';
import { runFullVerificationSuite } from '../server/tests/TestSuiteRunner.ts';
import {
  ANALYSIS_INTENT_STATES,
  CLAIM_CATEGORIES,
  COMPARABILITY_STATES,
  CONSISTENCY_STATES,
  CORROBORATION_STATES,
  COVERAGE_STATES,
  EPISTEMIC_STATES,
  FALSIFIABILITY_STATES,
  INFORMATION_ORIGINS,
  MANDATORY_SUS_DISCLAIMER,
  MATHEMATICAL_STATES,
  RISK_LEVELS,
  SATYA_OPERATIONAL_STATUSES,
  SATYA_SOURCE_ACCESS_STATES,
  SEMANTIC_STATES,
  validateMISUSDataCell,
  validateSATYAAxesProfile,
  validateSATYATaskContract,
  VERIFICATION_OUTCOMES,
  type AccessRecord,
  type ClaimRecord,
  type EvidenceRecord,
  type MISUSDataCell,
  type ObligationRecord,
  type SATYAAxesProfile,
} from '../shared/contracts/misus.ts';

test('P01 / NC01: Two-phase CorpusReader — SHA-256 §02 match, zero truncation, separated coverage & SATYA 2.0 ↔ Livro B reconciliation', () => {
  const reader = new CorpusReader();
  const report = reader.readAuthorizedCorpus();

  assert.equal(report.phase1Status, 'PASS');
  assert.equal(report.phase2Status, 'PASS');
  assert.equal(report.status, 'PASS');
  assert.equal(report.totalFiles, 5);
  assert.equal(report.ingestionReceipt.allExpectedFilesPresent, true);
  assert.equal(report.ingestionReceipt.allExpectedHashesMatched, true);
  assert.equal(report.ingestionReceipt.allUtf8Valid, true);
  assert.equal(report.ingestionReceipt.anyTruncatedOrCorrupted, false);

  // Zero silent truncation & fenced-code-aware heading segmentation:
  // MISUS_DATA has 100 real headings (excluding 967 Python '#' comments inside 54 code blocks)
  // MISUS_GERAL has 659 real headings (> old 250 cap) and 127 formulas (> old 120 cap)
  const misusData = report.documents.find((d) => d.documentId === 'CORPUS_MISUS_DATA')!;
  const misusGeral = report.documents.find((d) => d.documentId === 'CORPUS_MISUS_GERAL')!;
  assert.equal(misusData.sections.length, 100);
  assert.equal(misusData.sections.length, misusData.sectionsCount);
  assert.equal(misusData.sectionsTruncated, false);
  assert.equal(misusData.bytesIndexed, misusData.byteLength);
  assert.equal(misusGeral.sections.length, 659);
  assert.equal(misusGeral.sections.length, misusGeral.sectionsCount);
  assert.equal(misusGeral.sectionsTruncated, false);
  assert.equal(misusGeral.formulas.length, 127);
  assert.equal(misusGeral.formulas.length, misusGeral.formulasCount);
  assert.equal(misusGeral.formulasTruncated, false);
  assert.equal(misusGeral.bytesIndexed, misusGeral.byteLength);
  assert.ok(report.rules.every((r) => r.truncated === false), 'Nenhuma regra deve sofrer truncamento silencioso.');

  // Separated honest coverage metrics: bytes & index = 100%, semantic < 100% (never conflated!)
  assert.equal(report.coverage.coverage_bytes.pct, 100);
  assert.equal(report.coverage.coverage_index.pct, 100);
  assert.ok(report.coverage.coverage_semantic.pct > 0 && report.coverage.coverage_semantic.pct < 100);
  assert.equal(report.reconciliationReceipt.semanticReviewComplete, false);
  assert.equal(report.reconciliationReceipt.anchorsMissing.length, 0);
  assert.equal(report.coverage.coverage_implementation.numerator, 6);
  assert.equal(report.coverage.coverage_implementation.denominator, 20);
  assert.equal(report.coverage.coverage_test.numerator, 0);

  // Cryptographic cross-doc reconciliation SATYA 2.0 standalone vs SATYA IA Livro B
  const xdoc001 = report.reconciliationReceipt.crossDocReconciliations.find((x) => x.id === 'XDOC-001');
  assert.ok(xdoc001);
  assert.equal(xdoc001.relation, 'EXACT_EMBED');
  assert.equal(xdoc001.sha256A, xdoc001.sha256B);
});

test('P01 / NC02: SATYAKernel fails closed (OBL-00 & Gate F22=0) when corpus receipts are missing or tampered', () => {
  const kernel = new SATYAKernel();
  const baseParams = {
    taskId: 'TASK-NC02-NEG',
    cells: [],
    accessRecords: [
      {
        accessId: 'ACC-1',
        sourceId: 'SRC-LOCAL-TEST',
        sourceName: 'Computação Determinística Local',
        url: 'local://test/nc02',
        method: 'LOCAL_COMPUTATION',
        timestamp: '2026-04-01T12:00:00.000Z',
        httpStatus: null,
        accessLevel: 'ACCESS_DIRECT_STRUCTURED' as const,
        sha256: null,
        byteLength: 128,
        notes: 'Acesso estruturado local verificado em teste unitário.',
      },
    ],
    evidences: [
      {
        evidenceId: 'EV-1',
        sourceId: 'SRC-LOCAL-TEST',
        accessId: 'ACC-1',
        locator: 'local://test/nc02#metric-1',
        excerpt: 'Valor computado deterministicamente em ambiente hermeticamente isolado.',
        role: 'COMPUTATIONAL_ARTIFACT' as const,
        scope: 'MI01 / Município-Teste',
        period: '2026-Q1',
        context: 'Teste unitário local controlado sob SATYA IA.',
        claimIds: ['CLM-1'],
        admissible: true,
        admissibilityReason: 'ok',
        epistemicState: 'CALCULADO' as const,
        version: 1,
        revoked: false,
      },
    ],
    claims: [
      {
        claimId: 'CLM-1',
        statement: 'Teste NC02',
        matrixId: 'MI01',
        period: '2026-Q1',
        epistemicState: 'CALCULADO' as const,
        operationalStatus: 'PASS' as const,
        dataNature: 'SINTÉTICO' as const,
        evidenceIds: ['EV-1'],
        dependsOnClaimIds: [],
        version: 1,
        revoked: false,
      },
    ],
    mathChecksPassed: true,
    logicChecksPassed: true,
    vetoViolations: [],
    dataNature: 'SINTÉTICO' as const,
  };

  // 1. Fresh kernel with NO corpus receipts -> MUST block (INSUFFICIENT, Gate F22 = 0)
  const reportMissing = kernel.verifyTask(baseParams);
  assert.equal(reportMissing.gateF22Passed, false);
  assert.equal(reportMissing.gateProduct, 0);
  assert.equal(reportMissing.corpusReceipts.verified, false);
  const obl00Missing = reportMissing.obligations.find((o) => o.id === 'OBL-00');
  assert.equal(obl00Missing?.status, 'INSUFFICIENT');

  // 2. Tampered hash in Phase 1 receipt -> MUST FAIL (Gate F22 = 0, OBL-00 = FAIL)
  const reader = new CorpusReader();
  reader.readAuthorizedCorpus();
  const validBundle = reader.getReceiptBundle();
  const tamperedBundle = {
    ...validBundle,
    verifiedForGovernance: false,
    blockingReasons: ['Hash adulterado simulado'],
    ingestionReceipt: {
      ...validBundle.ingestionReceipt!,
      allExpectedHashesMatched: false,
    },
  };
  const reportTampered = kernel.verifyTask({ ...baseParams, corpusReceipts: tamperedBundle });
  assert.equal(reportTampered.gateF22Passed, false);
  assert.equal(reportTampered.gateProduct, 0);
  assert.equal(reportTampered.obligations.find((o) => o.id === 'OBL-00')?.status, 'FAIL');

  // 3. Valid synchronized Phase 1 + Phase 2 receipts -> OBL-00 PASS and Gate F22 = 1
  const reportValid = kernel.verifyTask({ ...baseParams, corpusReceipts: validBundle });
  assert.equal(reportValid.obligations.find((o) => o.id === 'OBL-00')?.status, 'PASS');
  assert.equal(reportValid.corpusReceipts.verified, true);
  assert.equal(reportValid.corpusReceipts.ingestionReceiptId, validBundle.ingestionReceipt?.receiptId);
  assert.equal(reportValid.corpusReceipts.reconciliationReceiptId, validBundle.reconciliationReceipt?.receiptId);
  assert.equal(reportValid.gateF22Passed, true);
  assert.equal(reportValid.gateProduct, 1);
  assert.equal(reportValid.satyaOperationalStatus, 'PROCESSADO');
});

test('P02 / NC09: All 14 closed SATYA §03 taxonomies, cross-axis invariants, task contract & 3-mask cell validation', () => {
  // 1. Verify exact canonical sizes & non-conflation of operational status vs gate outcomes
  assert.equal(EPISTEMIC_STATES.length, 6);
  assert.deepEqual([...SATYA_OPERATIONAL_STATUSES], [
    'PROCESSADO',
    'NÃO_PROCESSADO',
    'PROCESSAMENTO_INCOMPLETO',
    'ACESSO_INDISPONÍVEL',
  ]);
  assert.ok(VERIFICATION_OUTCOMES.includes('NOT_RUN') && VERIFICATION_OUTCOMES.includes('NA_JUSTIFIED'));
  assert.equal(SATYA_SOURCE_ACCESS_STATES.length, 6);
  assert.equal(FALSIFIABILITY_STATES.length, 5);
  assert.equal(CORROBORATION_STATES.length, 4);
  assert.equal(COVERAGE_STATES.length, 3);
  assert.equal(CONSISTENCY_STATES.length, 3);
  assert.equal(COMPARABILITY_STATES.length, 2);
  assert.equal(SEMANTIC_STATES.length, 3);
  assert.equal(MATHEMATICAL_STATES.length, 3);
  assert.equal(ANALYSIS_INTENT_STATES.length, 4);
  assert.equal(RISK_LEVELS.length, 4);
  assert.equal(INFORMATION_ORIGINS.length, 6);
  assert.equal(CLAIM_CATEGORIES.length, 6);

  // 2. Valid SATYAAxesProfile passes; invalid cross-axis combinations fail closed
  const validProfile: SATYAAxesProfile = {
    epistemic_state: 'CALCULADO',
    operational_status: 'PROCESSADO',
    source_access: 'ABERTA_INTEGRAL',
    falsifiability: 'TESTE_EXECUTADO_SOBREVIVEU',
    corroboration: 'FONTE_ÚNICA',
    coverage: 'COBERTURA_PARCIAL',
    consistency: 'CONSISTENTE',
    comparability: 'COMPARÁVEL',
    semantics: 'SEMANTICAMENTE_VALIDADO',
    mathematics: 'MATEMATICAMENTE_VALIDADO',
    analysis_intent: 'PRESPECIFIED',
    risk: 'HIGH',
    origin: 'INFORMAÇÃO_CALCULADA_PELO_SISTEMA',
    claim_category: 'ANALÍTICO',
  };
  assert.equal(validateSATYAAxesProfile(validProfile).valid, true);

  // Parametric memory as OBSERVADO -> MUST reject
  assert.equal(
    validateSATYAAxesProfile({
      ...validProfile,
      origin: 'INFORMAÇÃO_RECUPERADA_DA_MEMÓRIA_PARAMÉTRICA',
      epistemic_state: 'OBSERVADO',
    }).valid,
    false,
  );
  // NÃO_PROCESSADO as CALCULADO -> MUST reject
  assert.equal(
    validateSATYAAxesProfile({
      ...validProfile,
      operational_status: 'NÃO_PROCESSADO',
      epistemic_state: 'CALCULADO',
    }).valid,
    false,
  );
  // Refuted test kept as OBSERVADO -> MUST reject
  assert.equal(
    validateSATYAAxesProfile({
      ...validProfile,
      falsifiability: 'TESTE_EXECUTADO_REFUTADO',
      epistemic_state: 'OBSERVADO',
    }).valid,
    false,
  );
  // Ad-hoc operational status 'PASS' inside SATYA operational_status axis -> MUST reject
  assert.equal(
    validateSATYAAxesProfile({
      ...validProfile,
      operational_status: 'PASS' as unknown as SATYAAxesProfile['operational_status'],
    }).valid,
    false,
  );

  // 3. Universal Task Contract T=(Q,D,C,Γ,E,M,O,V,P,A,σ) & §02 proportionality
  const kernel = new SATYAKernel();
  const built = kernel.taskController.buildAndValidateTaskContract({
    taskId: 'TASK-P02-TEST',
    question: 'Avaliar integridade contratual da tarefa MISUS',
    territory: 'Município-Teste',
    period: '2026-Q1',
    profileId: 'MIS-01',
    routeId: 'R-A',
    targetMatrices: ['MI01', 'MI20'],
    policyVersion: kernel.policy.kernelVersion,
    corpusSnapshotHash: null,
    risk: 'CRITICAL',
  });
  assert.equal(built.valid, true);
  assert.equal(built.contract.mode, 'CRÍTICO');
  assert.equal(built.contract.review_required, true);
  assert.equal(built.contract.population, null);

  // CRITICAL risk with LEVE mode -> MUST reject proportionality violation
  assert.equal(validateSATYATaskContract({ ...built.contract, mode: 'LEVE' }).valid, false);
  // Unjustified executor-added premise -> MUST reject
  assert.equal(
    validateSATYATaskContract({
      ...built.contract,
      premises_gamma: [{ id: 'G-BAD', text: 'Premissa sem razão', addedByExecutor: true, justification: '' }],
    }).valid,
    false,
  );

  // 4. MISUS-DATA §3.3 three-mask cell coherence
  const baseCell: MISUSDataCell = {
    cell_id: 'CELL-P02-1',
    version: 1,
    entity_id: 'ENT-1',
    matrix_id: 'MI02',
    variable_id: 'VAR-1',
    variable_name: 'Variável teste',
    value: 42,
    unit: 'casos',
    period: '2026-Q1',
    territory: 'Município-Teste',
    stratum: 'Geral',
    layer: 'ANALYSIS_READY',
    valid_from: '2026-01-01',
    valid_to: null,
    system_from: new Date().toISOString(),
    system_to: null,
    epistemic_state: 'ESTIMADO',
    operational_status: 'PASS',
    satya_operational_status: 'PROCESSADO',
    data_nature: 'SINTÉTICO',
    observation_mask: 0,
    value_defined_mask: 1,
    admissibility_mask: 1,
    provenance: {
      id: 'P1',
      origin: 'SINTÉTICO',
      originLabel: 'SINTÉTICO — SIMULAÇÃO',
      whyNotReal: 'Teste',
      realSourceAttempted: 'N/A',
      realAccessStatus: 'ACCESS_FAILED',
      realAccessTimestamp: new Date().toISOString(),
      generationOrImputationMethod: 'TEST',
      methodReference: 'TEST',
      parametersAndSeed: 'seed=1',
      modelAssumptions: 'Teste',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: 'N/A',
      imputationRatioPct: 0,
      syntheticRatioPct: 100,
      sensitivitySummary: 'N/A',
      epistemicState: 'ESTIMADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: '1.0',
      lineagePath: ['TEST'],
      allowedUses: ['Teste'],
      prohibitedUses: ['Decisão real'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    },
    lineage_ids: ['L1'],
  };
  assert.equal(validateMISUSDataCell(baseCell).valid, true);
  // Synthetic cell with observation_mask=1 -> MUST reject
  assert.equal(validateMISUSDataCell({ ...baseCell, observation_mask: 1 }).valid, false);
  // value_defined_mask=0 when value is 42 -> MUST reject
  assert.equal(validateMISUSDataCell({ ...baseCell, value_defined_mask: 0 }).valid, false);
  // admissibility_mask=1 when operational_status=FAIL -> MUST reject
  assert.equal(validateMISUSDataCell({ ...baseCell, operational_status: 'FAIL', admissibility_mask: 1 }).valid, false);
  // HYBRID labeled as OBSERVADO -> MUST reject
  assert.equal(validateMISUSDataCell({ ...baseCell, data_nature: 'HÍBRIDO', epistemic_state: 'OBSERVADO' }).valid, false);
});

test('P03 / NC03: Gate F22 algebra — a_r, v_r, V_r(w_r), J_r(j_r), non-compensation, duplicate IDs & monotonicity', () => {
  const kernel = new SATYAKernel();
  const now = '2026-04-01T12:00:00.000Z';

  const makeValidApplicable = (id: string): ObligationRecord => ({
    id,
    version: 1,
    domain: 'MATH',
    description: `Obrigação ${id}`,
    status: 'PASS',
    applicability: 1,
    resultValue: 1,
    witness: 'ok',
    witnessRecord: {
      witnessId: `WIT-${id}-v1`,
      targetId: id,
      version: 1,
      artifactRef: `Artifact:${id}`,
      contentSummary: 'Prova computacional estruturada.',
      scope: 'test_scope',
      verifiedAt: now,
      isStale: false,
    },
    refutationAttempted: true,
    refutationResult: 'ok',
    epistemicState: 'CALCULADO',
  });

  const makeValidNA = (id: string): ObligationRecord => ({
    id,
    version: 1,
    domain: 'SAFETY',
    description: `Obrigação N/A ${id}`,
    status: 'PASS',
    applicability: 0,
    resultValue: '⊥',
    witness: 'N/A justificado',
    naJustification: {
      targetId: id,
      version: 1,
      reason: 'Nenhuma célula sintética presente no escopo desta avaliação.',
      ruleBasis: 'SATYA §15 / F22',
      verifierRef: 'ObligationCompiler:test',
    },
    refutationAttempted: true,
    refutationResult: 'N/A confirmado',
    epistemicState: 'CALCULADO',
  });

  // 1. Applicable with valid witness + N/A with valid justification -> Gate = 1
  const passRes = kernel.verificationGate.evaluateF22([makeValidApplicable('O1'), makeValidNA('O2')]);
  assert.equal(passRes.gateProduct, 1);
  assert.equal(passRes.passed, true);
  assert.equal(passRes.overallStatus, 'PASS');
  assert.equal(passRes.evaluatedObligations[0].passFactor, 1);
  assert.equal(passRes.evaluatedObligations[1].passFactor, 1);

  // 2. a_r = '⊥' -> Gate = 0 (INSUFFICIENT)
  const unknownApp = kernel.verificationGate.evaluateF22([{ ...makeValidApplicable('O1'), applicability: '⊥' }]);
  assert.equal(unknownApp.gateProduct, 0);
  assert.equal(unknownApp.passed, false);

  // 3. v_r = '⊥' with a_r = 1 -> Gate = 0
  const unknownVal = kernel.verificationGate.evaluateF22([{ ...makeValidApplicable('O1'), status: 'INSUFFICIENT', resultValue: '⊥' }]);
  assert.equal(unknownVal.gateProduct, 0);

  // 4. Missing witnessRecord (bare string only) -> V_r = 0 -> Gate = 0
  const noWitness = kernel.verificationGate.evaluateF22([{ ...makeValidApplicable('O1'), witnessRecord: undefined }]);
  assert.equal(noWitness.gateProduct, 0);
  assert.equal(noWitness.evaluatedObligations[0].witnessVerified, 0);

  // 5. Stale witness -> V_r = 0 -> Gate = 0
  const o1 = makeValidApplicable('O1');
  const staleWitness = kernel.verificationGate.evaluateF22([
    { ...o1, witnessRecord: { ...o1.witnessRecord!, isStale: true } },
  ]);
  assert.equal(staleWitness.gateProduct, 0);
  assert.equal(staleWitness.evaluatedObligations[0].witnessVerified, 0);

  // 6. Wrong version in witness -> V_r = 0 -> Gate = 0
  const wrongVer = kernel.verificationGate.evaluateF22([
    { ...o1, version: 2, witnessRecord: { ...o1.witnessRecord!, version: 1 } },
  ]);
  assert.equal(wrongVer.gateProduct, 0);

  // 7. Failed obligation attempting N/A self-exemption (a_r=0, v_r=0) -> J_r = 0 -> Gate = 0
  const selfExempt = kernel.verificationGate.evaluateF22([
    { ...makeValidNA('O2'), status: 'FAIL', resultValue: 0 },
  ]);
  assert.equal(selfExempt.gateProduct, 0);
  assert.equal(selfExempt.evaluatedObligations[0].naJustificationVerified, 0);

  // 8. Duplicate obligation IDs -> Gate = 0
  const dupRes = kernel.verificationGate.evaluateF22([makeValidApplicable('O1'), makeValidApplicable('O1')]);
  assert.equal(dupRes.gateProduct, 0);
  assert.deepEqual(dupRes.duplicateIds, ['O1']);

  // 9. Empty obligation set |Req|=0 -> Gate = 0
  const emptyRes = kernel.verificationGate.evaluateF22([]);
  assert.equal(emptyRes.gateProduct, 0);

  // 10. Registry incomplete or unauthorized -> Gate = 0
  const regInc = kernel.verificationGate.evaluateF22([makeValidApplicable('O1')], { registryComplete: false });
  assert.equal(regInc.gateProduct, 0);
});

test('P03 / NC04: All 8 factors of Adm(e,c) evaluated individually + Support(E_c,c) strict grounding', () => {
  const kernel = new SATYAKernel();

  const validAccess: AccessRecord = {
    accessId: 'ACC-REAL-1',
    sourceId: 'SRC-DATASUS-SIH',
    sourceName: 'SIH/SUS Oficial',
    url: 'https://datasus.saude.gov.br/sih',
    method: 'GET',
    timestamp: '2026-04-01T12:00:00.000Z',
    httpStatus: 200,
    accessLevel: 'ACCESS_DIRECT_VERIFIED',
    sha256: 'abc123',
    byteLength: 1024,
    notes: 'HTTP 200',
  };

  const validClaim: ClaimRecord = {
    claimId: 'CLM-REAL-1',
    statement: 'Internações observadas em MI02 no período 2026-Q1.',
    matrixId: 'MI02',
    period: '2026-Q1',
    epistemicState: 'OBSERVADO',
    operationalStatus: 'PASS',
    dataNature: 'REAL',
    evidenceIds: ['EV-REAL-1'],
    dependsOnClaimIds: [],
    version: 1,
    revoked: false,
  };

  const validEvidence: EvidenceRecord = {
    evidenceId: 'EV-REAL-1',
    sourceId: 'SRC-DATASUS-SIH',
    accessId: 'ACC-REAL-1',
    locator: 'SIH/SUS tabela RD2601 linha 42',
    excerpt: 'Total de 1.240 AIHs aprovadas na competência 2026-Q1.',
    role: 'PRIMARY_OBSERVATION',
    scope: 'MI02 / Município-Teste',
    period: '2026-Q1',
    context: 'Extração oficial tabular sem imputação.',
    claimIds: ['CLM-REAL-1'],
    admissible: true,
    admissibilityReason: '',
    epistemicState: 'OBSERVADO',
    version: 1,
    revoked: false,
  };

  // Baseline: all 8 factors PASS -> Adm = 1 and Support = true
  const baseEval = kernel.evidenceValidator.evaluateAdmissibility(validEvidence, validAccess, validClaim);
  assert.equal(baseEval.admProduct, 1);
  assert.equal(baseEval.admissible, true);
  assert.equal(baseEval.failedFactors.length, 0);

  const baseSupport = kernel.evidenceValidator.evaluateSupport(validClaim, [validEvidence], [validAccess]);
  assert.equal(baseSupport.supported, true);
  assert.deepEqual(baseSupport.admissibleEvidenceIds, ['EV-REAL-1']);

  // Single-factor mutations: each of the 8 factors MUST individually zero Adm(e,c)
  const cases: Array<{ factor: keyof typeof baseEval.factors; ev?: Partial<EvidenceRecord>; acc?: AccessRecord | undefined; cl?: Partial<ClaimRecord> }> = [
    { factor: 'ID', ev: { revoked: true } },
    { factor: 'Access', acc: { ...validAccess, accessLevel: 'ACCESS_FAILED' } },
    { factor: 'Anchor', ev: { locator: 'N/A' } },
    { factor: 'Role', ev: { role: 'DISCOVERY' } },
    { factor: 'Scope', ev: { scope: 'MI14 / Outro escopo' } },
    { factor: 'Time', ev: { period: '2024-Q1' } },
    { factor: 'Context', ev: { context: '' } },
    { factor: 'Binding', ev: { claimIds: [] } },
  ];

  for (const tc of cases) {
    const res = kernel.evidenceValidator.evaluateAdmissibility(
      { ...validEvidence, ...tc.ev },
      'acc' in tc ? tc.acc : validAccess,
      { ...validClaim, ...tc.cl },
    );
    assert.equal(res.admProduct, 0, `Fator ${tc.factor} deveria zerar Adm(e,c).`);
    assert.ok(res.failedFactors.includes(tc.factor), `Fator ${tc.factor} ausente em failedFactors: ${res.failedFactors.join(',')}`);
  }

  // Support(E_c, c): OBSERVADO claim with only ESTIMADO evidence MUST fail Support
  const estEvidence: EvidenceRecord = { ...validEvidence, epistemicState: 'ESTIMADO' };
  const supFail = kernel.evidenceValidator.evaluateSupport(validClaim, [estEvidence], [validAccess]);
  assert.equal(supFail.supported, false);
});

test('P03 / NC14: Canonical SATYA 2.0 §19 Auditoria A–L titles, real witness pointers & AUDIT_THEATRE_RISK anti-theatre check', () => {
  const kernel = new SATYAKernel();
  const reader = new CorpusReader();
  reader.readAuthorizedCorpus();
  const receipts = reader.getReceiptBundle();

  const report = kernel.verifyTask({
    taskId: 'TASK-NC14',
    corpusReceipts: receipts,
    cells: [],
    accessRecords: [
      {
        accessId: 'ACC-NC14',
        sourceId: 'SRC-NC14',
        sourceName: 'Local Test',
        url: 'local://nc14',
        method: 'LOCAL_COMPUTATION',
        timestamp: '2026-04-01T12:00:00.000Z',
        httpStatus: null,
        accessLevel: 'ACCESS_DIRECT_STRUCTURED',
        sha256: null,
        byteLength: 128,
        notes: 'ok',
      },
    ],
    evidences: [
      {
        evidenceId: 'EV-NC14',
        sourceId: 'SRC-NC14',
        accessId: 'ACC-NC14',
        locator: 'local://nc14#1',
        excerpt: 'Evidência determinística verificada.',
        role: 'COMPUTATIONAL_ARTIFACT',
        scope: 'MI01 / Teste',
        period: '2026-Q1',
        context: 'Teste unitário NC14.',
        claimIds: ['CLM-NC14'],
        admissible: true,
        admissibilityReason: 'ok',
        epistemicState: 'CALCULADO',
        version: 1,
        revoked: false,
      },
    ],
    claims: [
      {
        claimId: 'CLM-NC14',
        statement: 'Claim teste NC14',
        matrixId: 'MI01',
        period: '2026-Q1',
        epistemicState: 'CALCULADO',
        operationalStatus: 'PASS',
        dataNature: 'SINTÉTICO',
        evidenceIds: ['EV-NC14'],
        dependsOnClaimIds: [],
        version: 1,
        revoked: false,
      },
    ],
    mathChecksPassed: true,
    logicChecksPassed: true,
    vetoViolations: [],
    dataNature: 'SINTÉTICO',
  });

  const expectedTitles: Array<[string, string]> = [
    ['A', 'Identidade e escopo'],
    ['B', 'Fonte, acesso e entailment'],
    ['C', 'Tempo e versão'],
    ['D', 'Dados, ausência e cobertura'],
    ['E', 'Método e identificação'],
    ['F', 'Computação, erro e prova'],
    ['G', 'Confronto e independência'],
    ['H', 'Falseabilidade, detectabilidade e ataque'],
    ['I', 'Interpretação, causalidade e decisão'],
    ['J', 'Composição, texto, artefato e efeito'],
    ['K', 'Erros do próprio verificador e regressão'],
    ['L', 'Segurança, competência, permissões, revisão e autorização'],
  ];

  assert.equal(report.auditAxes.length, 12);
  assert.equal(report.auditIntegrityPassed, true);
  for (let i = 0; i < expectedTitles.length; i++) {
    const [axis, name] = expectedTitles[i];
    assert.equal(report.auditAxes[i].axis, axis);
    assert.equal(report.auditAxes[i].name, name);
    if (report.auditAxes[i].auditVerdict === 'OK') {
      assert.ok(report.auditAxes[i].witnessPointers.length > 0, `Eixo ${axis} marcado OK sem ponteiros.`);
    }
  }

  // Anti-theatre check: pointerless OK and reasonless N/A MUST downgrade to FALHA + AUDIT_THEATRE_RISK
  const theatreCheck = kernel.auditEngine.enforceAuditIntegrity([
    {
      axis: 'A',
      name: 'Identidade e escopo',
      status: 'PASS',
      auditVerdict: 'OK',
      witnessPointers: [],
      diagnosticCode: null,
      details: 'OK vazio teatral',
      obligationsChecked: 1,
    },
    {
      axis: 'B',
      name: 'Fonte, acesso e entailment',
      status: 'INSUFFICIENT',
      auditVerdict: 'N/A',
      witnessPointers: [],
      naReason: '',
      diagnosticCode: null,
      details: 'N/A sem justificativa',
      obligationsChecked: 0,
    },
  ]);
  assert.equal(theatreCheck.integrityPassed, false);
  assert.equal(theatreCheck.axes[0].auditVerdict, 'FALHA');
  assert.equal(theatreCheck.axes[0].diagnosticCode, 'AUDIT_THEATRE_RISK');
  assert.equal(theatreCheck.axes[1].auditVerdict, 'FALHA');
  assert.equal(theatreCheck.axes[1].diagnosticCode, 'AUDIT_THEATRE_RISK');
});

test('MISUS full verification suite (MP01–MP22 + SATYA + SATYA-IA)', async () => {
  const suite = await runFullVerificationSuite();
  assert.ok(suite.total >= 24, `Esperado >= 24 casos executados, obtido ${suite.total}`);
  const failures = suite.results.filter((r) => r.status !== 'PASS');
  assert.equal(
    failures.length,
    0,
    `Falhas detectadas: ${failures.map((f) => `${f.id}: ${f.assertionSummary}`).join(' | ')}`,
  );
  assert.equal(suite.failed, 0);
  assert.equal(suite.passed, suite.total);
});

test('ExactRational exact fraction arithmetic & zero-division guard', () => {
  const a = new ExactRational(1, 3);
  const b = new ExactRational(1, 6);
  const sum = a.add(b);
  assert.equal(sum.toString(), '1/2');
  const prod = a.mul(new ExactRational(9, 2));
  assert.equal(prod.toString(), '3/2');
  assert.throws(() => new ExactRational(5, 0), /Divisão por zero/);
});

test('OCDE/JRC MAE and RMSE metrics', () => {
  const obs = [10, 20, 30, 40];
  const pred = [12, 18, 33, 37];
  assert.equal(computeMAE(obs, pred), 2.5);
  assert.equal(Number(computeRMSE(obs, pred).toFixed(6)), Number(Math.sqrt(6.5).toFixed(6)));
});
