/**
 * MISUS — Node.js Unit Test Suite (node:test)
 * Executes all MP01–MP22 and core SATYA / SATYA-IA runtime verification checks.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { CorpusReader } from '../server/corpus/CorpusReader.ts';
import {
  buildSyntheticSpec,
  computeProvenanceAncestryStats,
  determineTaskExecutionNature,
  ED_ARCHITECTURE_BINDINGS,
  executeSyntheticRun,
  MISUSDataStore,
  ProvenancePropagator,
  SyntheticDataEngine,
} from '../server/data/MISUSDataEngine.ts';
import { TransformationEngine } from '../server/data/TransformationEngine.ts';
import { computeMAE, computeOECDComposite, computeRMSE } from '../server/indicators/OECDCompositeEngine.ts';
import { ExportBlockedError, MetaMatrixOrchestrator } from '../server/matrices/MetaMatrixOrchestrator.ts';
import {
  auditCatalogIntegrity,
  buildTypedMatrixInstance,
  getAllMatrixContracts,
  getAllProfileContracts,
  getMatrixContract,
  getProfileContract,
  validateProfileContract,
} from '../server/matrices/MatrixContractEngine.ts';
import { evaluateModeIsolation, planSelectiveExecution } from '../server/matrices/SelectiveExecutionPlanner.ts';
import { ExactRational } from '../server/methods/MathematicalKernel.ts';
import { SATYAKernel, satyaKernel } from '../server/satya/SATYAKernel.ts';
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
  MATRIX_IDS,
  MATHEMATICAL_STATES,
  MISSING_REASONS,
  PROFILE_IDS,
  REQUIRED_MATRIX_CONTEXT_KEYS,
  RISK_LEVELS,
  SATYA_OPERATIONAL_STATUSES,
  SATYA_SOURCE_ACCESS_STATES,
  SEMANTIC_STATES,
  TRANSVERSAL_MATRIX_COLUMNS,
  validateMISUSDataCell,
  validateSATYAAxesProfile,
  validateSATYATaskContract,
  VERIFICATION_OUTCOMES,
  type AccessRecord,
  type ClaimRecord,
  type DependencyGraph,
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
  assert.equal(report.coverage.coverage_implementation.numerator, 12);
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

test('P04 / NC17: F23 full typed DAG revocation, AND/OR pathways, cycle blocking, independent branch preservation & export block', async () => {
  const kernel = new SATYAKernel();
  const now = '2026-04-01T12:00:00.000Z';

  // 1. Typed DAG with AND/OR support ways, an independent branch, and a justification cycle
  const graph: DependencyGraph = {
    graphId: 'DAG-TEST-P04',
    version: 1,
    createdAt: now,
    nodes: [
      { id: 'ACC-1', type: 'ACCESS_RECORD', version: 1, label: 'Fonte A', valid: true, revoked: false, supportWays: [] },
      { id: 'ACC-2', type: 'ACCESS_RECORD', version: 1, label: 'Fonte B alternativa', valid: true, revoked: false, supportWays: [] },
      { id: 'ACC-IND', type: 'ACCESS_RECORD', version: 1, label: 'Fonte Independente', valid: true, revoked: false, supportWays: [] },
      { id: 'CELL-1', type: 'CELL', version: 1, label: 'Célula A', valid: true, revoked: false, supportWays: [['ACC-1']] },
      { id: 'CELL-IND', type: 'CELL', version: 1, label: 'Célula Independente', valid: true, revoked: false, supportWays: [['ACC-IND']] },
      { id: 'EV-A', type: 'EVIDENCE', version: 1, label: 'Evidência A', valid: true, revoked: false, supportWays: [['ACC-1']] },
      { id: 'EV-B', type: 'EVIDENCE', version: 1, label: 'Evidência B', valid: true, revoked: false, supportWays: [['ACC-2']] },
      { id: 'MAT-1', type: 'MATRIX', version: 1, label: 'MI02', valid: true, revoked: false, supportWays: [['CELL-1']] },
      { id: 'OP-1', type: 'OPERATION', version: 1, label: 'Cálculo OCDE', valid: true, revoked: false, supportWays: [['CELL-1']] },
      { id: 'IND-1', type: 'INDICATOR', version: 1, label: 'Índice Composto', valid: true, revoked: false, supportWays: [['OP-1']] },
      { id: 'CLM-A', type: 'CLAIM', version: 1, label: 'Claim via A', valid: true, revoked: false, supportWays: [['EV-A', 'MAT-1']] },
      // OR-supported claim: valid via EV-A OR via EV-B
      { id: 'CLM-OR', type: 'CLAIM', version: 1, label: 'Claim com via alternativa', valid: true, revoked: false, supportWays: [['EV-A'], ['EV-B']] },
      { id: 'SYN-1', type: 'SYNTHESIS', version: 1, label: 'Síntese', valid: true, revoked: false, supportWays: [['CLM-A', 'IND-1']] },
      { id: 'RPT-1', type: 'REPORT', version: 1, label: 'Relatório', valid: true, revoked: false, supportWays: [['SYN-1']] },
      // Ungrounded justification cycle without valid base
      { id: 'CYC-1', type: 'CLAIM', version: 1, label: 'Ciclo 1', valid: true, revoked: false, supportWays: [['CYC-2']] },
      { id: 'CYC-2', type: 'CLAIM', version: 1, label: 'Ciclo 2', valid: true, revoked: false, supportWays: [['CYC-1']] },
    ],
    edges: [],
  };

  // Fail-closed on unknown rootId
  assert.throws(
    () => kernel.revocationEngine.revokeInGraph({ graph, rootIds: ['NO_SUCH_NODE'], reason: 'Teste negativo' }),
    /não encontrado/,
  );

  // Revoking ACC-1 cascades through CELL-1, EV-A, MAT-1, OP-1, IND-1, CLM-A, SYN-1, RPT-1
  // while preserving independent branch (ACC-IND, CELL-IND) AND OR-supported CLM-OR (via ACC-2 -> EV-B)
  // AND blocking ungrounded cycle (CYC-1, CYC-2).
  const { updatedGraph, entry } = kernel.revocationEngine.revokeInGraph({
    graph,
    rootIds: ['ACC-1'],
    reason: 'Fonte A retificada pelo Ministério da Saúde',
  });
  assert.equal(entry.booleanClosureChecked, true);
  assert.equal(entry.exportBlocked, true);
  assert.deepEqual(entry.revokedByType.ACCESS_RECORD, ['ACC-1']);
  assert.deepEqual(entry.revokedByType.CELL, ['CELL-1']);
  assert.deepEqual(entry.revokedByType.EVIDENCE, ['EV-A']);
  assert.deepEqual(entry.revokedByType.MATRIX, ['MAT-1']);
  assert.deepEqual(entry.revokedByType.OPERATION, ['OP-1']);
  assert.deepEqual(entry.revokedByType.INDICATOR, ['IND-1']);
  assert.deepEqual(entry.revokedByType.SYNTHESIS, ['SYN-1']);
  assert.deepEqual(entry.revokedByType.REPORT, ['RPT-1']);
  assert.ok(entry.revokedByType.CLAIM.includes('CLM-A'));
  assert.ok(entry.preservedByAlternativeWayIds.includes('CLM-OR'), 'CLM-OR deveria ser preservada pela via alternativa EV-B.');
  assert.ok(entry.preservedIndependentNodeIds.includes('CELL-IND'), 'Ramo independente CELL-IND não deveria ser revogado.');
  assert.ok(entry.cycleBlockedNodeIds.includes('CYC-1') && entry.cycleBlockedNodeIds.includes('CYC-2'), 'Ciclo justificativo sem base deve ser bloqueado.');
  assert.equal(updatedGraph.version, 2);

  // Revoking second OR pathway (ACC-2) now revokes CLM-OR as well
  const step2 = kernel.revocationEngine.revokeInGraph({
    graph: updatedGraph,
    rootIds: ['ACC-2'],
    reason: 'Fonte B também invalidada',
  });
  assert.ok(step2.entry.revokedByType.CLAIM.includes('CLM-OR'));
  assert.equal(step2.updatedGraph.version, 3);

  // 2. End-to-end orchestrator task F23 cascade + fail-closed export block across all 4 formats
  const reader = new CorpusReader();
  reader.readAuthorizedCorpus();
  satyaKernel.bindCorpusReceipts(reader.getReceiptBundle());

  const orchestrator = new MetaMatrixOrchestrator();
  const task = await orchestrator.runAnalysisTask({
    title: 'Teste P04 Revogação F23',
    question: 'Avaliar propagação F23 e bloqueio de exportação no protótipo MISUS',
    territory: 'Município-Teste',
    period: '2026-Q1',
    profileId: 'MIS-12',
    routeId: 'R-E',
    mode: 'SINTÉTICO',
    seed: 20260401,
    forceDemoMode: true,
    explicitModules: ['SCENARIO_OPTIMIZER', 'ECONOMIC_SUS', 'OECD_COMPOSITE'],
  });

  assert.ok(task.dependencyGraph, 'Tarefa deve construir grafo DAG F23.');
  const nodeTypes = new Set(task.dependencyGraph.nodes.map((n) => n.type));
  for (const requiredType of ['ACCESS_RECORD', 'CELL', 'EVIDENCE', 'OPERATION', 'MATRIX', 'CLAIM', 'INDICATOR', 'SYNTHESIS', 'REPORT'] as const) {
    assert.ok(nodeTypes.has(requiredType), `Tipo de nó ${requiredType} ausente no DAG da tarefa.`);
  }

  // Export succeeds before revocation
  const beforeExport = orchestrator.exportReport(task.taskId, 'markdown');
  assert.ok(beforeExport.body.includes(task.taskId));

  // Revoke a root CELL -> cascades to MATRIX, OPERATION, INDICATOR, SYNTHESIS, REPORT and blocks export
  const targetCellId = task.cells[0].cell_id;
  const revRes = orchestrator.revokeInTask(task.taskId, targetCellId, 'Célula primária invalidada em revisão');
  assert.ok(revRes.revokedCellIds.includes(targetCellId));
  assert.ok(revRes.revokedOperationIds.length >= 1, 'Operações dependentes devem ser revogadas.');
  assert.ok(revRes.revokedMatrixIds.length >= 1, 'Matrizes dependentes devem ser revogadas.');
  assert.ok(revRes.revokedIndicatorIds.length >= 1, 'Indicador OCDE/JRC dependente deve ser revogado.');
  assert.ok(revRes.revokedSynthesisIds.length >= 1, 'Síntese dependente deve ser revogada.');
  assert.ok(revRes.revokedReportIds.length >= 1, 'Relatório dependente deve ser revogado.');
  assert.equal(revRes.exportBlocked, true);
  assert.equal(revRes.updatedSatyaReport.gateProduct, 0);
  assert.equal(revRes.updatedSatyaReport.gateF22Passed, false);

  const updatedTask = orchestrator.getTask(task.taskId)!;
  const updatedCell = updatedTask.cells.find((c) => c.cell_id === targetCellId)!;
  assert.equal(updatedCell.revoked, true);
  assert.equal(updatedCell.admissibility_mask, 0);
  assert.equal(updatedCell.operational_status, 'FAIL');
  assert.equal(updatedTask.oecdResult?.revoked, true);
  assert.equal(updatedTask.aiSynthesis?.revoked, true);
  assert.equal(updatedTask.revocationState?.ledger.length, 1);
  assert.ok((updatedTask.revocationState?.revalidationQueue.length ?? 0) >= 5);

  // All 4 export formats MUST fail closed with ExportBlockedError
  for (const fmt of ['markdown', 'csv', 'json', 'html'] as const) {
    assert.throws(
      () => orchestrator.exportReport(task.taskId, fmt),
      (err: unknown) => err instanceof ExportBlockedError && err.code === 'EXPORT_BLOCKED_F23',
      `Exportação ${fmt} deveria estar bloqueada após revogação F23.`,
    );
  }
});

test('P05 / NC11: MISUS-DATA zero >300 truncation, bitemporal versioned history, 3 masks, ED01–ED16 & TR01–TR13', () => {
  const makeCell = (overrides: Partial<MISUSDataCell> = {}): MISUSDataCell => ({
    cell_id: overrides.cell_id ?? `CELL-P05-${Math.random().toString(36).slice(2, 8)}`,
    version: 1,
    entity_id: 'MUN-3550308:MI02',
    matrix_id: 'MI02',
    variable_id: 'INTERNACOES',
    variable_name: 'Internações hospitalares',
    value: 100,
    unit: 'unidades',
    period: '2026-Q1',
    territory: '3550308',
    stratum: 'Geral',
    layer: 'RAW',
    valid_from: '2026-01-01',
    valid_to: '2026-04-01',
    system_from: '2026-04-01T10:00:00.000Z',
    system_to: null,
    epistemic_state: 'OBSERVADO',
    operational_status: 'PASS',
    satya_operational_status: 'PROCESSADO',
    data_nature: 'REAL',
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 1,
    missing_reason: null,
    provenance: {
      id: 'PROV-P05',
      origin: 'REAL',
      originLabel: 'REAL — OBSERVADO',
      whyNotReal: 'Registro primário em teste controlado.',
      realSourceAttempted: 'SIH/SUS',
      realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
      realAccessTimestamp: '2026-04-01T10:00:00.000Z',
      generationOrImputationMethod: 'Captura direta',
      methodReference: 'MISUS-DATA',
      parametersAndSeed: 'N/A',
      modelAssumptions: 'Nenhuma',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: 'N/A',
      imputationRatioPct: 0,
      syntheticRatioPct: 0,
      sensitivitySummary: 'N/A',
      epistemicState: 'OBSERVADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: '1.0',
      lineagePath: ['RAW'],
      allowedUses: ['Teste P05'],
      prohibitedUses: ['Uso oficial'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    },
    lineage_ids: ['ACC-RAW-1'],
    ...overrides,
  });

  // 1. ED01–ED16 architecture bindings completeness (all 16 IDs bound honestly)
  assert.equal(ED_ARCHITECTURE_BINDINGS.length, 16);
  assert.equal(ED_ARCHITECTURE_BINDINGS[0].id, 'ED01');
  assert.equal(ED_ARCHITECTURE_BINDINGS[15].id, 'ED16');
  assert.equal(MISSING_REASONS.length, 11);

  // 2. Zero silent truncation above 300 records + exact partition + non-destructive pagination
  const store = new MISUSDataStore();
  const batch350 = Array.from({ length: 350 }, (_, i) =>
    makeCell({
      cell_id: `CELL-BULK-${i + 1}`,
      entity_id: `MUN-${String(i + 1).padStart(4, '0')}:MI02`,
      value: i + 10,
    }),
  );
  const bulkRes = store.ingestCells(batch350);
  assert.equal(bulkRes.accepted, 350);
  assert.equal(bulkRes.quarantined, 0);
  assert.equal(bulkRes.partition.partitionExact, true);
  assert.equal(store.getTotalStoredCells(), 350, 'Truncamento silencioso >300 detectado!');
  const page2 = store.getLayerPage('RAW', 300, 100);
  assert.equal(page2.total, 350);
  assert.equal(page2.cells.length, 50);
  assert.equal(page2.truncated, false);

  // 3. Bitemporal versioned history, overlap conflict quarantine, as-of query & canonical snapshot
  const biStore = new MISUSDataStore();
  const v1 = makeCell({
    cell_id: 'CELL-BI-1',
    value: 500,
    valid_from: '2026-01-01',
    valid_to: '2026-07-01',
    system_from: '2026-04-01T10:00:00.000Z',
  });
  biStore.ingestCells([v1], { recordedAt: '2026-04-01T10:00:00.000Z' });

  // Unrectified overlapping validity window -> MUST quarantine (BITEMPORAL_OVERLAP)
  const overlapConflict = makeCell({
    cell_id: 'CELL-BI-CONFLICT',
    value: 520,
    valid_from: '2026-03-01',
    valid_to: '2026-09-01',
    system_from: '2026-04-02T10:00:00.000Z',
  });
  const conflictRes = biStore.ingestCells([overlapConflict], { recordedAt: '2026-04-02T10:00:00.000Z' });
  assert.equal(conflictRes.quarantined, 1);
  assert.ok(biStore.getQuarantine()[0].reason.includes('BITEMPORAL_OVERLAP'));

  // Explicit rectification (supersedeExisting=true) -> closes v1.system_to, preserves history, activates v2
  const v2 = makeCell({
    cell_id: 'CELL-BI-2',
    value: 540,
    valid_from: '2026-01-01',
    valid_to: '2026-07-01',
    system_from: '2026-04-05T10:00:00.000Z',
  });
  const supRes = biStore.ingestCells([v2], { supersedeExisting: true, recordedAt: '2026-04-05T10:00:00.000Z' });
  assert.equal(supRes.accepted, 1);
  assert.equal(supRes.supersededCount, 1);
  assert.equal(biStore.getVersionHistory().length, 1);
  assert.equal(biStore.getVersionHistory()[0].system_to, '2026-04-05T10:00:00.000Z');

  // Bitemporal As-Of query at T1 (2026-04-02) returns v1 (500); at T2 (2026-04-06) returns v2 (540)
  const asOfT1 = biStore.queryBitemporal({ validAt: '2026-02-15', systemAt: '2026-04-02T12:00:00.000Z' });
  const asOfT2 = biStore.queryBitemporal({ validAt: '2026-02-15', systemAt: '2026-04-06T12:00:00.000Z' });
  assert.equal(asOfT1.length, 1);
  assert.equal(asOfT1[0].value, 500);
  assert.equal(asOfT2.length, 1);
  assert.equal(asOfT2[0].value, 540);
  assert.equal(asOfT2[0].version, 2);

  // Canonical SHA-256 snapshot is deterministic
  const snapA = biStore.createSnapshot({ taskId: 'T-SNAP', policyVersion: 'v1', validAt: '2026-02-15', systemAt: '2026-04-06T12:00:00.000Z' });
  const snapB = biStore.createSnapshot({ taskId: 'T-SNAP', policyVersion: 'v1', validAt: '2026-02-15', systemAt: '2026-04-06T12:00:00.000Z' });
  assert.equal(snapA.canonical_sha256, snapB.canonical_sha256);

  // §5.3 SUPPRESSED as 0 MUST fail validation
  assert.equal(validateMISUSDataCell(makeCell({ value: 0, missing_reason: 'SUPPRESSED' })).valid, false);

  // 4. All 13 transformation routines TR01–TR13
  const engine = new TransformationEngine();

  // TR01 Parse
  const r01 = engine.runTR01([makeCell({ value: '125,5' }), makeCell({ value: Number.NaN })]);
  assert.equal(r01.outputCells[0].value, 125.5);
  assert.equal(r01.quarantined.length, 1);
  assert.equal(r01.partitionCounts.partitionExact, true);

  // TR02 Keys
  const r02 = engine.runTR02([makeCell({ matrix_id: 'MI02' }), makeCell({ matrix_id: 'MI99' })]);
  assert.equal(r02.outputCells.length, 1);
  assert.equal(r02.quarantined.length, 1);

  // TR03 Duplicates (resend vs rectification vs conflict)
  const r03 = engine.runTR03([
    makeCell({ cell_id: 'D1', entity_id: 'E1', value: 10, version: 1 }),
    makeCell({ cell_id: 'D2', entity_id: 'E1', value: 10, version: 1 }), // identical resend
    makeCell({ cell_id: 'C1', entity_id: 'E2', value: 10, version: 1 }),
    makeCell({ cell_id: 'C2', entity_id: 'E2', value: 99, version: 1 }), // conflict
  ]);
  assert.equal(r03.partitionCounts.duplicatesOfRepresentation, 1);
  assert.equal(r03.quarantined.length, 2);
  assert.equal(r03.partitionCounts.partitionExact, true);

  // TR04 Missingness (sentinel -999 -> null, 0 -> ZERO_MEASURED)
  const r04 = engine.runTR04([
    makeCell({ cell_id: 'M1', value: -999 }),
    makeCell({ cell_id: 'M2', value: 0 }),
  ]);
  assert.equal(r04.outputCells[0].value, null);
  assert.equal(r04.outputCells[0].value_defined_mask, 0);
  assert.equal(r04.outputCells[0].missing_reason, 'MISSING_NOT_REPORTED');
  assert.equal(r04.outputCells[1].value, 0);
  assert.equal(r04.outputCells[1].missing_reason, 'ZERO_MEASURED');

  // TR05 Unit Conversion (% -> proporção OK; habitantes -> R$ blocked)
  const r05 = engine.runTR05({
    cells: [makeCell({ value: 80, unit: '%' }), makeCell({ value: 1000, unit: 'habitantes' })],
    targetUnit: 'proporção',
  });
  assert.equal(r05.outputCells[0].value, 0.8);
  assert.equal(r05.outputCells[0].observation_mask, 0);
  assert.equal(r05.quarantined.length, 1);

  // TR06 Harmonization bridge table + orphan tracking
  const r06 = engine.runTR06({
    cells: [makeCell({ territory: 'OLD-1' }), makeCell({ territory: 'ORPHAN-9' })],
    bridgeTable: [{ fromCode: 'OLD-1', toCode: 'IBGE-3550308', validFrom: '2025-01-01', validTo: null, bridgeVersion: 'BR-v1' }],
  });
  assert.equal(r06.outputCells[0].territory, 'IBGE-3550308');
  assert.equal(r06.quarantined.length, 1);

  // TR07 Fellegi–Sunter Linkage (never auto-merges)
  const r07 = engine.runTR07({
    left: [makeCell({ cell_id: 'L1', entity_id: 'E1' })],
    right: [makeCell({ cell_id: 'R1', entity_id: 'E1' })],
  });
  assert.equal(r07.diagnostics.autoMerged, false);
  assert.equal(r07.diagnostics.requiresHumanReview, true);
  assert.ok(Array.isArray(r07.diagnostics.candidates) && r07.diagnostics.candidates.length === 1);

  // TR08 Aggregation (blocks non-additive %, reconciles additive counts)
  const r08Bad = engine.runTR08({ cells: [makeCell({ unit: '%', value: 50 }), makeCell({ unit: '%', value: 60 })], targetTerritory: 'UF' });
  assert.equal(r08Bad.status, 'FAIL');
  const r08Ok = engine.runTR08({ cells: [makeCell({ unit: 'unidades', value: 40 }), makeCell({ unit: 'unidades', value: 60 })], targetTerritory: 'UF' });
  assert.equal(r08Ok.status, 'PASS');
  assert.equal(r08Ok.outputCells[0].value, 100);
  assert.equal(r08Ok.diagnostics.reconciliationResidual, 0);

  // TR09 Derivation (ratio + division-by-zero block + observation_mask=0)
  const r09Zero = engine.runTR09({
    numeratorCell: makeCell({ value: 50 }),
    denominatorCell: makeCell({ value: 0 }),
    operation: 'RATIO',
    outputVariableId: 'TAXA',
    outputUnit: 'razão',
  });
  assert.equal(r09Zero.status, 'FAIL');
  const r09Ok = engine.runTR09({
    numeratorCell: makeCell({ value: 50 }),
    denominatorCell: makeCell({ value: 200 }),
    operation: 'RATIO',
    scaleFactor: 100,
    outputVariableId: 'TAXA',
    outputUnit: '%',
  });
  assert.equal(r09Ok.outputCells[0].value, 25);
  assert.equal(r09Ok.outputCells[0].observation_mask, 0);
  assert.equal(r09Ok.outputCells[0].value_defined_mask, 1);

  // TR10 Imputation (RAW untouched, separate TRANSFORMED cell with IMPUTADO/ESTIMADO/observation_mask=0)
  const rawMissing = makeCell({ cell_id: 'RAW-MISS', value: null, epistemic_state: 'NÃO_VERIFICADO', observation_mask: 0, value_defined_mask: 0 });
  const r10 = engine.runTR10({ cells: [makeCell({ value: 10 }), makeCell({ value: 30 }), rawMissing], mechanism: 'MAR', method: 'MEAN' });
  const imputedCell = r10.outputCells.find((c) => c.cell_id.includes('IMP_TR10'))!;
  assert.equal(imputedCell.value, 20);
  assert.equal(imputedCell.data_nature, 'IMPUTADO');
  assert.equal(imputedCell.epistemic_state, 'ESTIMADO');
  assert.equal(imputedCell.observation_mask, 0);
  assert.equal(rawMissing.value, null, 'TR10 não pode alterar a célula RAW original.');

  // TR11 Outliers (flags without deleting)
  const r11 = engine.runTR11([
    makeCell({ cell_id: 'O1', value: 10 }),
    makeCell({ cell_id: 'O2', value: 11 }),
    makeCell({ cell_id: 'O3', value: 12 }),
    makeCell({ cell_id: 'O4', value: 13 }),
    makeCell({ cell_id: 'O5', value: 500 }),
  ]);
  assert.equal(r11.outputCells.length, 5);
  assert.ok((r11.diagnostics.outlierCellIds as string[]).includes('O5'));

  // TR12 Freeze ANALYSIS_READY dataset with canonical snapshot
  const r12 = engine.runTR12({
    taskId: 'T-P05',
    policyVersion: 'v1',
    cells: [makeCell({ period: '2026-Q1' }), makeCell({ period: '2025-Q4' })],
    periodFilter: '2026-Q1',
  });
  assert.equal(r12.outputCells.length, 1);
  assert.equal(r12.partitionCounts.excludedJustified, 1);
  assert.equal(r12.partitionCounts.partitionExact, true);
  assert.ok(r12.snapshot.canonical_sha256.length === 64);

  // TR13 Drift detection (unit + distribution shift)
  const r13 = engine.runTR13({
    baseline: [makeCell({ variable_id: 'V1', value: 100, unit: 'unidades' })],
    target: [makeCell({ variable_id: 'V1', value: 250, unit: 'milhares' })],
  });
  assert.equal(r13.diagnostics.driftDetected, true);
  assert.equal(r13.diagnostics.revalidationRequired, true);
});

test('P06 / NC05 + NC20: Strict REAL/SINTÉTICO/HÍBRIDO isolation & question-driven selective execution', async () => {
  const reader = new CorpusReader();
  reader.readAuthorizedCorpus();
  satyaKernel.bindCorpusReceipts(reader.getReceiptBundle());
  const orchestrator = new MetaMatrixOrchestrator();

  const makeRealCell = (overrides: Partial<MISUSDataCell> = {}): MISUSDataCell => ({
    cell_id: overrides.cell_id ?? 'CELL-REAL-P06-MI02',
    version: 1,
    entity_id: 'MUN-3550308:MI02',
    matrix_id: overrides.matrix_id ?? 'MI02',
    variable_id: overrides.variable_id ?? 'INCIDENCIA_OBSERVADA',
    variable_name: 'Taxa de incidência observada primária',
    value: overrides.value !== undefined ? overrides.value : 118.4,
    unit: 'casos/100k hab',
    period: '2026-Q1',
    territory: '3550308',
    stratum: 'População geral',
    layer: 'RAW',
    valid_from: '2026-01-01',
    valid_to: null,
    system_from: '2026-04-01T12:00:00.000Z',
    system_to: null,
    epistemic_state: 'OBSERVADO',
    operational_status: 'PASS',
    satya_operational_status: 'PROCESSADO',
    data_nature: 'REAL',
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 1,
    missing_reason: null,
    provenance: {
      id: 'PROV-REAL-P06',
      origin: 'REAL',
      originLabel: 'REAL — OBSERVADO',
      whyNotReal: 'Registro primário oficial fornecido para teste P06.',
      realSourceAttempted: 'SINAN/DATASUS (fornecido localmente)',
      realAccessStatus: 'ACCESS_DIRECT_VERIFIED',
      realAccessTimestamp: '2026-04-01T12:00:00.000Z',
      generationOrImputationMethod: 'Ingestão direta sem alteração',
      methodReference: 'MISUS-DATA §2.1',
      parametersAndSeed: 'N/A',
      modelAssumptions: 'Registro administrativo oficial',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: 'N/A',
      imputationRatioPct: 0,
      syntheticRatioPct: 0,
      sensitivitySummary: 'N/A',
      epistemicState: 'OBSERVADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: 'v1',
      lineagePath: ['REAL_PRIMARY'],
      allowedUses: ['Teste P06'],
      prohibitedUses: ['Uso oficial'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    },
    lineage_ids: ['SRC-PRIMARY-P06'],
    ...overrides,
  });

  // 1. determineTaskExecutionNature never degrades REAL to HÍBRIDO
  assert.equal(determineTaskExecutionNature('REAL', false), 'REAL');
  assert.equal(determineTaskExecutionNature('REAL', true), 'REAL');
  assert.equal(determineTaskExecutionNature('SINTÉTICO', true), 'SINTÉTICO');
  assert.equal(determineTaskExecutionNature('HÍBRIDO', true), 'HÍBRIDO');
  assert.equal(determineTaskExecutionNature('HÍBRIDO', false), 'SINTÉTICO');

  // 2. NC05: Strict REAL mode WITHOUT real data -> fail-closed, ZERO synthetic fallback
  const realBlockedTask = await orchestrator.runAnalysisTask({
    title: 'Teste P06 REAL sem dados',
    question: 'Quais planos da carteira A–G são admissíveis e qual o indicador composto OCDE?',
    territory: 'Município-Teste',
    period: '2026-Q1',
    profileId: 'MIS-12',
    routeId: 'R-E',
    mode: 'REAL',
    tryLiveOfficialSource: false,
    forceDemoMode: true,
  });
  assert.equal(realBlockedTask.dataNature, 'REAL');
  assert.equal(realBlockedTask.cells.length, 0, 'Modo REAL sem dados jamais pode gerar células sintéticas.');
  assert.equal(realBlockedTask.scenarios.length, 0, 'Modo REAL jamais pode rodar fixtures A–G demonstrativos.');
  assert.equal(realBlockedTask.oecdResult, undefined, 'Modo REAL jamais pode rodar matriz OCDE demonstrativa.');
  assert.equal(realBlockedTask.epistemicState, 'INSUFICIENTE');
  assert.equal(realBlockedTask.satyaOperationalStatus, 'ACESSO_INDISPONÍVEL');
  assert.equal(realBlockedTask.satyaReport.gateProduct, 0);
  assert.equal(realBlockedTask.satyaReport.gateF22Passed, false);
  assert.equal(realBlockedTask.isolationReport?.syntheticFallbackBlocked, true);
  assert.equal(realBlockedTask.isolationReport?.realCellsCount, 0);
  assert.equal(realBlockedTask.isolationReport?.syntheticCellsCount, 0);
  assert.ok(realBlockedTask.executionPlan?.blockedModuleIds.includes('SCENARIO_OPTIMIZER'));
  assert.ok(realBlockedTask.executionPlan?.blockedModuleIds.includes('OECD_COMPOSITE'));
  assert.ok(realBlockedTask.satyaReport.obligations.some((o) => o.id === 'OBL-07' && o.status === 'INSUFFICIENT'));

  // 3. NC05 + NC20: Strict REAL mode WITH user-supplied real cell on R-A epidemiological question
  const realEpiTask = await orchestrator.runAnalysisTask({
    title: 'Teste P06 REAL com célula primária',
    question: 'Qual a taxa de incidência epidemiológica e necessidade assistencial no recorte?',
    territory: '3550308',
    period: '2026-Q1',
    profileId: 'MIS-01',
    routeId: 'R-A',
    mode: 'REAL',
    realCells: [makeRealCell()],
    forceDemoMode: true,
  });
  assert.equal(realEpiTask.dataNature, 'REAL');
  assert.equal(realEpiTask.cells.length, 1);
  assert.equal(realEpiTask.isolationReport?.isolationPassed, true);
  assert.equal(realEpiTask.isolationReport?.syntheticFallbackBlocked, false);
  assert.equal(realEpiTask.isolationReport?.realRatioPct, 100);
  assert.equal(realEpiTask.isolationReport?.syntheticRatioPct, 0);
  assert.equal(realEpiTask.scenarios.length, 0);
  assert.equal(realEpiTask.oecdResult, undefined);
  assert.equal(realEpiTask.satyaReport.gateProduct, 1);
  assert.equal(realEpiTask.satyaReport.satyaOperationalStatus, 'PROCESSADO');
  // Selective NC20: MI18 / MI16 / MI19 omitted; zero phantom OPERATION/INDICATOR nodes in DAG
  assert.ok(!realEpiTask.targetMatrices.includes('MI18'));
  assert.ok(!realEpiTask.targetMatrices.includes('MI16'));
  assert.ok(!realEpiTask.targetMatrices.includes('MI19'));
  assert.ok(realEpiTask.executionPlan?.skippedModuleIds.includes('SCENARIO_OPTIMIZER'));
  assert.ok(realEpiTask.executionPlan?.skippedModuleIds.includes('ECONOMIC_SUS'));
  assert.ok(realEpiTask.executionPlan?.skippedModuleIds.includes('OECD_COMPOSITE'));
  assert.ok(realEpiTask.executionPlan?.skippedModuleIds.includes('MATH_DETERMINANT_CHECK'));
  assert.equal(
    realEpiTask.dependencyGraph?.nodes.some((n) => n.type === 'INDICATOR' || n.type === 'OPERATION'),
    false,
    'DAG seletivo não deve criar nós fantasmas de operações não executadas.',
  );

  // 4. NC05: SINTÉTICO mode blocks live external fetch AND rejects mixing realCells
  await assert.rejects(
    () =>
      orchestrator.runAnalysisTask({
        title: 'Mistura ilegal',
        question: 'Avaliar demanda',
        territory: '3550308',
        period: '2026-Q1',
        profileId: 'MIS-01',
        routeId: 'R-A',
        mode: 'SINTÉTICO',
        realCells: [makeRealCell()],
        forceDemoMode: true,
      }),
    /Isolamento NC05/,
  );

  const synSelectiveTask = await orchestrator.runAnalysisTask({
    title: 'Teste P06 SINTÉTICO seletivo R-A',
    question: 'Qual a fila de espera e capacidade da atenção especializada no recorte?',
    territory: 'Município-Teste',
    period: '2026-Q1',
    profileId: 'MIS-03',
    routeId: 'R-A',
    mode: 'SINTÉTICO',
    tryLiveOfficialSource: true, // MUST be blocked by SINTÉTICO isolation
    forceDemoMode: true,
  });
  assert.equal(synSelectiveTask.isolationReport?.externalFetchAttempted, false);
  assert.equal(synSelectiveTask.isolationReport?.externalFetchBlockedBySyntheticMode, true);
  assert.equal(synSelectiveTask.isolationReport?.isolationPassed, true);
  assert.equal(synSelectiveTask.isolationReport?.realCellsCount, 0);
  assert.ok(synSelectiveTask.cells.every((c) => synSelectiveTask.targetMatrices.includes(c.matrix_id)));
  assert.equal(synSelectiveTask.scenarios.length, 0);
  assert.equal(synSelectiveTask.oecdResult, undefined);
  assert.ok(synSelectiveTask.executionPlan?.skippedModuleIds.includes('SCENARIO_OPTIMIZER'));
  assert.ok(synSelectiveTask.executionPlan?.skippedModuleIds.includes('OECD_COMPOSITE'));

  // 5. NC05: HÍBRIDO mode segregates real vs synthetic cells and reports exact ratios
  const hybridTask = await orchestrator.runAnalysisTask({
    title: 'Teste P06 HÍBRIDO segregado',
    question: 'Analisar incidência real (MI02) com complemento sintético de demanda e oferta (R-A)',
    territory: '3550308',
    period: '2026-Q1',
    profileId: 'MIS-01',
    routeId: 'R-A',
    mode: 'HÍBRIDO',
    realCells: [makeRealCell({ matrix_id: 'MI02' })],
    hybridAuthorizationReason: 'Complemento sintético autorizado para MI06/MI07/MI10 em teste P06.',
    forceDemoMode: true,
  });
  assert.equal(hybridTask.dataNature, 'HÍBRIDO');
  assert.equal(hybridTask.isolationReport?.isolationPassed, true);
  assert.equal(hybridTask.isolationReport?.realCellsCount, 1);
  assert.equal(hybridTask.isolationReport?.syntheticCellsCount, 3); // MI06, MI07, MI10 (MI02 already real!)
  assert.equal(hybridTask.isolationReport?.realRatioPct, 25);
  assert.equal(hybridTask.isolationReport?.syntheticRatioPct, 75);
  assert.equal(hybridTask.cells.find((c) => c.cell_id === 'CELL-REAL-P06-MI02')?.observation_mask, 1);
  assert.ok(hybridTask.cells.filter((c) => c.data_nature === 'SINTÉTICO').every((c) => c.observation_mask === 0));

  // Pure planner check: determinant + ternary + OECD triggered ONLY when asked
  const planMath = planSelectiveExecution({
    question: 'Calcular determinante Bareiss, indicador composto OCDE e limites ternários de ausência',
    routeId: 'R-T',
    profileId: 'MIS-16',
    mode: 'SINTÉTICO',
  });
  assert.ok(planMath.executedModuleIds.includes('MATH_DETERMINANT_CHECK'));
  assert.ok(planMath.executedModuleIds.includes('OECD_COMPOSITE'));
  assert.ok(planMath.executedModuleIds.includes('TERNARY_MISSINGNESS_BOUNDS'));
  assert.ok(planMath.skippedModuleIds.includes('SCENARIO_OPTIMIZER'));
  assert.ok(planMath.skippedModuleIds.includes('ECONOMIC_SUS'));

  // Pure isolation violation detector rejects synthetic cell injected into REAL report
  const badIso = evaluateModeIsolation({
    requestedMode: 'REAL',
    cells: [{ ...makeRealCell(), data_nature: 'SINTÉTICO', epistemic_state: 'ESTIMADO', observation_mask: 0 }],
    externalFetchAttempted: false,
    externalFetchBlockedBySyntheticMode: false,
    syntheticFallbackBlocked: false,
    blockedModuleIds: [],
    hybridExplicitlyAuthorized: false,
  });
  assert.equal(badIso.isolationPassed, false);
  assert.ok(badIso.violations.length >= 1);
});

test('P07 / NC10: Formal SyntheticSpec/SyntheticRun/SyntheticValidation & ancestry-derived provenance (no hardcoded 50%/±8%/±10%)', async () => {
  const engine = new SyntheticDataEngine();

  // 1. Formal SyntheticSpec -> SyntheticRun -> SyntheticValidation with real multi-seed sensitivity & reproducibility
  const spec = buildSyntheticSpec({
    territory: 'Região-P07',
    period: '2026-Q2',
    seed: 20260701,
    method: 'PARAMETRIC_MONTE_CARLO',
    whyNotReal: 'Ensaio controlado P07 sem acesso a microdados reais do SUS.',
    realSourceAttempted: 'SINAN / CNES / SIOPS',
    realAccessStatus: 'INDIRECT',
    targetMatrices: ['MI02', 'MI10', 'MI15'],
    sensitivityPerturbationSeeds: [20260701, 20260711, 20260721, 20260731],
  });
  assert.equal(spec.specVersion, 'SYN-SPEC-2.0');
  assert.equal(spec.specSha256.length, 64);
  assert.equal(spec.privacyGuarantee.realIndividualRecordsUsed, 0);
  assert.equal(spec.variables.length, 3);

  const run1 = executeSyntheticRun(spec);
  const run2 = executeSyntheticRun(spec);
  assert.equal(run1.outputSha256, run2.outputSha256, 'Mesma SyntheticSpec + seed deve ser 100% reprodutível bit-a-bit.');
  assert.equal(run1.validation.passed, true);
  assert.equal(run1.validation.reproducibilityVerified, true);
  assert.equal(run1.validation.utilityFidelity.measuredAgainstRealMicrodata, false);
  assert.equal(run1.validation.privacyAssessment.realMicrodataRecordsExposed, 0);
  assert.equal(run1.validation.sensitivityAnalysis.executed, true);
  assert.equal(run1.validation.sensitivityAnalysis.seedsEvaluated.length, 4);

  // Observed uncertainty intervals come from ACTUAL multi-seed range (NOT val*0.9..val*1.1!)
  const fixedCaixa = run1.cells.find((c) => c.variable_id === 'CAIXA_PROJ')!;
  assert.equal(fixedCaixa.value, -14);
  assert.equal(fixedCaixa.uncertainty_low, -14, 'Variável FIXED não deve fabricar intervalo ±10%.');
  assert.equal(fixedCaixa.uncertainty_high, -14, 'Variável FIXED não deve fabricar intervalo ±10%.');
  assert.ok(!fixedCaixa.provenance.sensitivitySummary.includes('±10%'));
  assert.equal(fixedCaixa.provenance.syntheticRunId, run1.runId);
  assert.equal(fixedCaixa.provenance.syntheticSpecSha256, spec.specSha256);

  const pctCell = run1.cells.find((c) => c.variable_id === 'COBERTURA_PISO')!;
  assert.ok(typeof pctCell.value === 'number' && pctCell.value >= 0 && pctCell.value <= 100);
  assert.ok((pctCell.uncertainty_low ?? 0) >= 0 && (pctCell.uncertainty_high ?? 101) <= 100);

  // Fixture mode produces 0% observed dispersion honestly
  const fixtureRes = engine.generateSyntheticCells({
    territory: 'Região-Fixture',
    period: '2026-Q2',
    seed: 99,
    method: 'CONSTRAINED_FIXTURE',
    whyNotReal: 'Fixture determinística P07.',
    realSourceAttempted: 'DATASUS',
    realAccessStatus: 'INDIRECT',
    targetMatrices: ['MI02', 'MI06'],
  });
  assert.equal(fixtureRes.validation.passed, true);
  assert.equal(fixtureRes.validation.sensitivityAnalysis.maxRelativeSpanPct, 0);
  assert.equal(fixtureRes.cells[0].uncertainty_low, fixtureRes.cells[0].value);
  assert.equal(fixtureRes.cells[0].uncertainty_high, fixtureRes.cells[0].value);
  assert.ok(engine.getRuns().length >= 1);

  // Invalid SyntheticSpec rejected fail-closed (e.g., negative spread or percentage > 100)
  assert.throws(
    () =>
      buildSyntheticSpec({
        territory: 'Região-Inválida',
        period: '2026-Q2',
        seed: 1,
        method: 'PARAMETRIC_MONTE_CARLO',
        whyNotReal: 'Teste negativo',
        realSourceAttempted: 'DATASUS',
        realAccessStatus: 'INDIRECT',
        variables: [
          {
            matrix_id: 'MI10',
            variable_id: 'PCT_BAD',
            variable_name: 'Percentual inválido',
            unit: '%',
            stratum: 'Geral',
            layer: 'ANALYSIS_READY',
            distribution: 'BOUNDED_UNIFORM',
            center: 90,
            spread: 5,
            minAllowed: 0,
            maxAllowed: 120,
            nonNegative: true,
            sourceJustification: 'Inválido',
          },
        ],
      }),
    /SyntheticSpec inválida/,
  );

  // 2. Ancestry-derived ProvenancePropagator preserves multi-level leaf mass (10 REAL + 1 SINTÉTICO = 90.91% / 9.09%, NOT 50%!)
  const propagator = new ProvenancePropagator();
  const realProv = (idx: number) => ({
    ...fixtureRes.cells[0].provenance,
    id: `PROV-REAL-${idx}`,
    origin: 'REAL' as const,
    originLabel: 'REAL — OBSERVADO' as const,
    realSourceAttempted: `SINAN-${idx}`,
    realAccessStatus: 'ACCESS_DIRECT_VERIFIED' as const,
    imputationRatioPct: 0,
    syntheticRatioPct: 0,
    epistemicState: 'OBSERVADO' as const,
    lineagePath: [`SRC-REAL-${idx}`],
    ancestryStats: {
      totalAncestors: 1,
      realCount: 1,
      syntheticCount: 0,
      imputedCount: 0,
      hybridCount: 0,
      realRatioPct: 100,
      syntheticRatioPct: 0,
      imputationRatioPct: 0,
      originBreakdownMethod: 'DIRECT_CELL_ANCESTRY' as const,
    },
  });

  const groupReal10 = propagator.deriveProvenance({
    id: 'PROV-GRP-10-REAL',
    parents: Array.from({ length: 10 }, (_, i) => realProv(i + 1)),
    transformationName: 'AGREGACAO_REAL_10',
    epistemicState: 'CALCULADO',
    operationalStatus: 'PASS',
  });
  assert.equal(groupReal10.origin, 'REAL');
  assert.equal(groupReal10.ancestryStats?.totalAncestors, 10);
  assert.equal(groupReal10.syntheticRatioPct, 0);

  const combined11 = propagator.deriveProvenance({
    id: 'PROV-HYBRID-10R-1S',
    parents: [groupReal10, fixtureRes.cells[0].provenance],
    transformationName: 'JUNCAO_HIBRIDA_10R_1S',
    epistemicState: 'ESTIMADO',
    operationalStatus: 'PASS',
  });
  assert.equal(combined11.origin, 'HÍBRIDO');
  assert.equal(combined11.ancestryStats?.totalAncestors, 11);
  assert.equal(combined11.ancestryStats?.realCount, 10);
  assert.equal(combined11.ancestryStats?.syntheticCount, 1);
  assert.equal(combined11.syntheticRatioPct, 9.09, '10 reais + 1 sintética deve dar 9.09% sintético, jamais 50%.');
  assert.equal(combined11.ancestryStats?.realRatioPct, 90.91);
  assert.equal(combined11.realAccessStatus, 'INDIRECT', 'Acesso combinado deve ser conservador (pior nível).');
  assert.ok(combined11.lineagePath.includes('SRC-REAL-1') && combined11.lineagePath.includes('JUNCAO_HIBRIDA_10R_1S'));

  // 3. OECDCompositeEngine derives exact syntheticRatioPct from cellNatures/parentProvenances & rejects unanchored HÍBRIDO (no 50%!)
  const oecdExact = computeOECDComposite({
    units: ['U1', 'U2', 'U3'],
    indicators: [
      { id: 'I1', name: 'I1', polarity: 1 },
      { id: 'I2', name: 'I2', polarity: 1 },
    ],
    matrix: [
      [80, 90],
      [70, 60],
      [50, 40],
    ],
    cellNatures: [
      ['REAL', 'REAL'],
      ['REAL', 'REAL'],
      ['REAL', 'SINTÉTICO'],
    ],
    normalization: 'MIN_MAX',
    weighting: 'EQUAL',
    aggregation: 'LINEAR',
    imputation: 'NONE',
    seed: 12,
    dataNature: 'HÍBRIDO',
    sourceNote: 'Matriz 5 reais + 1 sintética (16.67%)',
  });
  assert.equal(oecdExact.provenance.syntheticRatioPct, 16.67, 'OCDE HÍBRIDO deve calcular 1/6 = 16.67%, jamais 50%.');
  assert.equal(oecdExact.provenance.ancestryStats?.realCount, 5);
  assert.equal(oecdExact.provenance.ancestryStats?.syntheticCount, 1);

  assert.throws(
    () =>
      computeOECDComposite({
        units: ['U1', 'U2'],
        indicators: [
          { id: 'I1', name: 'I1', polarity: 1 },
          { id: 'I2', name: 'I2', polarity: 1 },
        ],
        matrix: [
          [10, 20],
          [30, 40],
        ],
        normalization: 'MIN_MAX',
        weighting: 'EQUAL',
        aggregation: 'LINEAR',
        imputation: 'NONE',
        seed: 12,
        dataNature: 'HÍBRIDO',
        sourceNote: 'Híbrido sem ancestralidade declarada',
      }),
    /NC10/,
  );

  // 4. End-to-end task in HÍBRIDO mode attaches SyntheticRun and propagates exact 25% real / 75% synthetic into OCDE & Scenarios
  const reader = new CorpusReader();
  reader.readAuthorizedCorpus();
  satyaKernel.bindCorpusReceipts(reader.getReceiptBundle());
  const orchestrator = new MetaMatrixOrchestrator();

  const hybridCell: MISUSDataCell = {
    cell_id: 'CELL-REAL-P07-1',
    version: 1,
    entity_id: 'MUN-3550308:MI02',
    matrix_id: 'MI02',
    variable_id: 'INCIDENCIA_REAL',
    variable_name: 'Incidência real',
    value: 95.4,
    unit: 'casos/100k hab',
    period: '2026-Q2',
    territory: '3550308',
    stratum: 'População geral',
    layer: 'RAW',
    valid_from: '2026-04-01',
    valid_to: null,
    system_from: '2026-04-02T10:00:00.000Z',
    system_to: null,
    epistemic_state: 'OBSERVADO',
    operational_status: 'PASS',
    satya_operational_status: 'PROCESSADO',
    data_nature: 'REAL',
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 1,
    missing_reason: null,
    provenance: realProv(99),
    lineage_ids: ['SRC-REAL-P07'],
  };

  const hybridTask = await orchestrator.runAnalysisTask({
    title: 'Teste P07 HÍBRIDO com OCDE e Planos',
    question: 'Avaliar carteira de planos A–G e indicador composto OCDE em modo híbrido',
    territory: '3550308',
    period: '2026-Q2',
    profileId: 'MIS-12',
    routeId: 'R-A',
    mode: 'HÍBRIDO',
    realCells: [hybridCell],
    hybridAuthorizationReason: 'Teste P07 de propagação de ancestralidade real.',
    forceDemoMode: true,
  });

  assert.ok(hybridTask.syntheticRun, 'Tarefa híbrida com geração sintética deve anexar SyntheticRun formal.');
  assert.equal(hybridTask.syntheticRun?.validation.passed, true);
  assert.equal(hybridTask.oecdResult?.provenance.syntheticRatioPct, 75, 'OCDE deve herdar exatamente 75% sintético (3/4), não 50%.');
  assert.equal(hybridTask.scenarios[0]?.provenance.syntheticRatioPct, 75, 'Cenários devem herdar exatamente 75% sintético (3/4), não 100%.');
  assert.equal(computeProvenanceAncestryStats(hybridTask.cells.map((c) => c.provenance)).realRatioPct, 25);
});

test('P08 / NC12: OCDE/JRC S01–S10 — Rubin MI over M separate complete analyses, zero-range/SD blocks, UNASSESSED & strict weights', () => {
  // 1. True Rubin MI over M=7 separate complete-data analyses (scores & variances pooled, NOT collapsed raw mean)
  const miResult = computeOECDComposite({
    units: ['U1', 'U2', 'U3', 'U4'],
    indicators: [
      { id: 'I1', name: 'Cobertura', polarity: 1 },
      { id: 'I2', name: 'Tempo de Espera', polarity: -1 },
      { id: 'I3', name: 'Capacidade', polarity: 1 },
    ],
    matrix: [
      [80, 12, 90],
      [60, null, 70],
      [95, 8, 85],
      [50, 25, null],
    ],
    normalization: 'MIN_MAX',
    weighting: 'EQUAL',
    aggregation: 'LINEAR',
    imputation: 'MULTIPLE_IMPUTATION',
    imputationM: 7,
    seed: 20260801,
    dataNature: 'REAL',
    sourceNote: 'Teste P08 Rubin MI',
  });
  assert.equal(miResult.status, 'PASS');
  assert.equal(miResult.dataNature, 'HÍBRIDO');
  assert.equal(miResult.missingnessMechanismUsed, 'UNASSESSED', 'Mecanismo ausente não declarado deve permanecer UNASSESSED (nunca MAR automático).');
  assert.equal(miResult.provenance.missingnessMechanism, 'UNASSESSED');
  assert.ok(miResult.caveatsTriggered.some((c) => c.includes('UNASSESSED')));

  assert.ok(miResult.rubinSummary);
  assert.equal(miResult.rubinSummary.m, 7);
  assert.equal(miResult.rubinSummary.completedDatasetsCount, 7);
  assert.equal(miResult.rubinSummary.analysisMode, 'M_SEPARATE_COMPLETE_ANALYSES');
  assert.equal(miResult.rubinSummary.perUnitPooling?.length, 4);
  // Check exact Rubin total variance identity T = U + (1 + 1/m) * B
  const expectedT = miResult.rubinSummary.withinVarianceU + (1 + 1 / 7) * miResult.rubinSummary.betweenVarianceB;
  assert.ok(Math.abs(miResult.rubinSummary.totalVarianceT - expectedT) < 1e-4);
  // Check rank distribution sum across M=7 analyses for every unit
  for (const unitPool of miResult.rubinSummary.perUnitPooling ?? []) {
    const countRanks = Object.values(unitPool.rankDistribution).reduce((a, b) => a + b, 0);
    assert.equal(countRanks, 7, `Unidade ${unitPool.unit} deve possuir 7 ranques (1 por análise completa).`);
  }

  // Explicit MNAR declaration preserved with caveat
  const mnarRes = computeOECDComposite({
    units: ['U1', 'U2', 'U3'],
    indicators: [
      { id: 'I1', name: 'I1', polarity: 1 },
      { id: 'I2', name: 'I2', polarity: 1 },
    ],
    matrix: [
      [10, 20],
      [30, null],
      [50, 40],
    ],
    normalization: 'MIN_MAX',
    weighting: 'EQUAL',
    aggregation: 'LINEAR',
    imputation: 'MEAN',
    missingnessMechanism: 'MNAR',
    dataNature: 'REAL',
    sourceNote: 'Teste MNAR explícito',
  });
  assert.equal(mnarRes.missingnessMechanismUsed, 'MNAR');
  assert.equal(mnarRes.provenance.missingnessMechanism, 'MNAR');
  assert.ok(mnarRes.caveatsTriggered.some((c) => c.includes('MNAR')));

  // 2. Zero-range Min-Max (N03) BLOCKS constant indicator (NEVER substitutes 0.5!)
  const zeroRangeRes = computeOECDComposite({
    units: ['U1', 'U2', 'U3'],
    indicators: [
      { id: 'CONST', name: 'Indicador Constante', polarity: 1 },
      { id: 'VAR', name: 'Indicador Variável', polarity: 1 },
    ],
    matrix: [
      [42, 10],
      [42, 20],
      [42, 30],
    ],
    normalization: 'MIN_MAX',
    weighting: 'EQUAL',
    aggregation: 'LINEAR',
    imputation: 'NONE',
    dataNature: 'REAL',
    sourceNote: 'Teste amplitude nula N03',
  });
  assert.equal(zeroRangeRes.status, 'INSUFFICIENT');
  assert.equal(zeroRangeRes.epistemicState, 'INSUFICIENTE');
  assert.equal(zeroRangeRes.cronbachAlpha, null);
  assert.ok(zeroRangeRes.normalizationBlockedIndicators?.some((b) => b.indicatorId === 'CONST' && b.reason === 'ZERO_RANGE'));
  assert.ok(zeroRangeRes.normalizedMatrix.every((row) => row[0] === null), 'Coluna constante Min-Max deve ser null (jamais 0.5).');
  assert.ok(zeroRangeRes.scores.every((s) => s.linearScore === null));

  // 3. Zero-SD Z-Score (N02) BLOCKS constant indicator (NEVER substitutes 0!) and blocks PCA without silent fallback
  const zeroStdPcaRes = computeOECDComposite({
    units: ['U1', 'U2', 'U3'],
    indicators: [
      { id: 'CONST', name: 'Indicador Constante', polarity: 1 },
      { id: 'VAR', name: 'Indicador Variável', polarity: 1 },
    ],
    matrix: [
      [100, 5],
      [100, 15],
      [100, 25],
    ],
    normalization: 'Z_SCORE',
    weighting: 'PCA',
    aggregation: 'LINEAR',
    imputation: 'NONE',
    dataNature: 'REAL',
    sourceNote: 'Teste desvio-padrão nulo N02 + PCA',
  });
  assert.equal(zeroStdPcaRes.status, 'INSUFFICIENT');
  assert.ok(zeroStdPcaRes.normalizationBlockedIndicators?.some((b) => b.indicatorId === 'CONST' && b.reason === 'ZERO_STD'));
  assert.ok(zeroStdPcaRes.normalizedMatrix.every((row) => row[0] === null), 'Coluna constante Z-score deve ser null (jamais 0).');
  assert.equal(zeroStdPcaRes.weightsValidation?.valid, false, 'PCA não deve fazer fallback silencioso para pesos iguais.');
  assert.equal(zeroStdPcaRes.weightsUsed.length, 0);

  // 4. Strict CUSTOM weight validation (rejects negative, missing, NaN, and sum <= 0; rescales valid positive weights cleanly)
  const baseValidArgs = {
    units: ['U1', 'U2', 'U3'],
    matrix: [
      [10, 20],
      [20, 30],
      [30, 40],
    ] as Array<Array<number | null>>,
    normalization: 'MIN_MAX' as const,
    weighting: 'CUSTOM' as const,
    aggregation: 'LINEAR' as const,
    imputation: 'NONE' as const,
    dataNature: 'REAL' as const,
    sourceNote: 'Teste pesos CUSTOM',
  };

  assert.throws(
    () =>
      computeOECDComposite({
        ...baseValidArgs,
        indicators: [
          { id: 'I1', name: 'I1', polarity: 1, weight: -0.2 },
          { id: 'I2', name: 'I2', polarity: 1, weight: 1.2 },
        ],
      }),
    /peso negativo proibido/,
  );

  assert.throws(
    () =>
      computeOECDComposite({
        ...baseValidArgs,
        indicators: [
          { id: 'I1', name: 'I1', polarity: 1 },
          { id: 'I2', name: 'I2', polarity: 1, weight: 0.5 },
        ],
      }),
    /peso obrigatório/,
  );

  assert.throws(
    () =>
      computeOECDComposite({
        ...baseValidArgs,
        indicators: [
          { id: 'I1', name: 'I1', polarity: 1, weight: 0 },
          { id: 'I2', name: 'I2', polarity: 1, weight: 0 },
        ],
      }),
    /estritamente positiva/,
  );

  const rescaledCustom = computeOECDComposite({
    ...baseValidArgs,
    indicators: [
      { id: 'I1', name: 'I1', polarity: 1, weight: 3 },
      { id: 'I2', name: 'I2', polarity: 1, weight: 1 },
    ],
  });
  assert.equal(rescaledCustom.status, 'PASS');
  assert.equal(rescaledCustom.weightsValidation?.valid, true);
  assert.equal(rescaledCustom.weightsValidation?.rescaled, true);
  assert.deepEqual(rescaledCustom.weightsUsed, [0.75, 0.25]);
  assert.equal(rescaledCustom.weightsValidation?.normalizedSum, 1);

  // 5. Rejects imputationM < 2 and 100%-missing column under Rubin MI
  assert.throws(
    () =>
      computeOECDComposite({
        ...baseValidArgs,
        weighting: 'EQUAL',
        imputation: 'MULTIPLE_IMPUTATION',
        imputationM: 1,
        matrix: [
          [10, null],
          [20, 30],
          [30, 40],
        ],
        indicators: [
          { id: 'I1', name: 'I1', polarity: 1 },
          { id: 'I2', name: 'I2', polarity: 1 },
        ],
      }),
    /imputationM deve ser inteiro ≥ 2/,
  );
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

test('P09 (§17, §18): Typed contracts for 20 matrices (MI01–MI20), 16 institutional profiles (MIS-01–MIS-16), and ED09 MatrixBuilder fail-closed enforcement', async () => {
  // 1. Exact cardinality (20 matrices, 16 profiles) & catalog integrity audit
  const allMatrices = getAllMatrixContracts();
  const allProfiles = getAllProfileContracts();
  assert.equal(MATRIX_IDS.length, 20);
  assert.equal(allMatrices.length, 20);
  assert.equal(PROFILE_IDS.length, 16);
  assert.equal(allProfiles.length, 16);

  const integrity = auditCatalogIntegrity();
  assert.equal(integrity.valid, true, `Falhas de integridade: ${integrity.issues.join(' | ')}`);
  assert.equal(integrity.bijectionMatricesOk, true);
  assert.equal(integrity.bijectionProfilesOk, true);
  assert.equal(integrity.transversalOnlyMI01MI20, true);
  assert.equal(integrity.allProfileMatricesValid, true);
  assert.equal(integrity.allMatrixProfilesValid, true);
  assert.equal(integrity.allNeighborhoodsValid, true);
  assert.equal(integrity.nonFusionRulesPresent, true);

  for (const m of allMatrices) {
    assert.ok(m.rowGrainKeys.length >= 3, `${m.id} deve declarar rowGrainKeys`);
    assert.ok(m.primaryKey.length >= 3, `${m.id} deve declarar primaryKey`);
    assert.ok(m.typedFields.length >= 4, `${m.id} deve declarar typedFields`);
    assert.equal(m.transversalColumns.length, TRANSVERSAL_MATRIX_COLUMNS.length);
    assert.equal(m.requiredContext.length, REQUIRED_MATRIX_CONTEXT_KEYS.length);
    assert.ok(m.outputArtifact.length > 0);
  }

  // Rejects 21st matrix (MI21) and unknown profile (MIS-17) fail-closed
  assert.throws(() => getMatrixContract('MI21'), /exatamente 20 matrizes fechadas/);
  assert.throws(() => getProfileContract('MIS-17'), /exatamente 16 perfis fechados/);

  // 2. Typed matrix cell validation: valid MI10, out-of-range %, negative unsigned MI08, signed cash MI15, silent imputation block
  const makeCell = (overrides: Partial<MISUSDataCell>): MISUSDataCell => ({
    cell_id: 'CELL-P09-1',
    version: 1,
    entity_id: 'REG-P09:MI10',
    matrix_id: 'MI10',
    variable_id: 'continuity_rate_pct',
    variable_name: 'Continuidade assistencial',
    value: 94.5,
    unit: '%',
    period: '2026-Q1',
    territory: 'Região P09',
    stratum: 'Geral',
    layer: 'HARMONIZED',
    valid_from: '2026-01-01',
    valid_to: null,
    system_from: '2026-04-01T00:00:00.000Z',
    system_to: null,
    epistemic_state: 'OBSERVADO',
    operational_status: 'PASS',
    satya_operational_status: 'PROCESSADO',
    data_nature: 'REAL',
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 1,
    missing_reason: null,
    provenance: {
      id: 'PROV-P09-1',
      origin: 'REAL',
      originLabel: 'REAL — OBSERVADO',
      whyNotReal: 'Dado primário fornecido em teste.',
      realSourceAttempted: 'LOCAL_TEST',
      realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
      realAccessTimestamp: '2026-04-01T00:00:00.000Z',
      generationOrImputationMethod: 'Registro primário',
      methodReference: 'MISUS_DATA §9',
      parametersAndSeed: 'N/A',
      modelAssumptions: 'Nenhuma',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: '±0.5%',
      imputationRatioPct: 0,
      syntheticRatioPct: 0,
      sensitivitySummary: 'N/A',
      epistemicState: 'OBSERVADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: '1.0 @ 2026-04-01T00:00:00.000Z',
      lineagePath: ['TEST_RAW'],
      allowedUses: ['Teste P09'],
      prohibitedUses: ['Decisão real'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    },
    lineage_ids: ['ACC-P09-1'],
    ...overrides,
  });

  const validMI10 = buildTypedMatrixInstance('MI10', [makeCell({})]);
  assert.equal(validMI10.valid, true);
  assert.equal(validMI10.operationalStatus, 'PASS');
  assert.equal(validMI10.outputArtifact, 'ContinuityVector');
  assert.equal(validMI10.transversalCompletenessPct, 100);
  assert.equal(validMI10.activeCells, 1);

  const outOfRangeMI10 = buildTypedMatrixInstance('MI10', [makeCell({ value: 118 })]);
  assert.equal(outOfRangeMI10.valid, false);
  assert.ok(outOfRangeMI10.issues.some((i) => i.code === 'VALUE_OUT_OF_RANGE'));

  const negativeMI08 = buildTypedMatrixInstance('MI08', [
    makeCell({
      cell_id: 'CELL-P09-NEG-MI08',
      matrix_id: 'MI08',
      variable_id: 'safe_capacity',
      value: -20,
      unit: 'horas',
    }),
  ]);
  assert.equal(negativeMI08.valid, false);
  assert.ok(negativeMI08.issues.some((i) => i.code === 'NEGATIVE_VALUE_FORBIDDEN'));

  // MI15 allows negative closing cash balance so AX09/AX06 veto can be evaluated explicitly
  const signedCashMI15 = buildTypedMatrixInstance('MI15', [
    makeCell({
      cell_id: 'CELL-P09-CASH-MI15',
      matrix_id: 'MI15',
      variable_id: 'closing_cash_balance',
      value: -1.45,
      unit: 'R$ milhões',
    }),
  ]);
  assert.equal(signedCashMI15.valid, true);
  assert.equal(signedCashMI15.outputArtifact, 'CashflowLedger');

  // Silent imputation on indispensable field is forbidden (§9.2)
  const imputedIndispensable = buildTypedMatrixInstance('MI08', [
    makeCell({
      cell_id: 'CELL-P09-IMP-MI08',
      matrix_id: 'MI08',
      variable_id: 'safe_capacity',
      value: 400,
      unit: 'horas',
      data_nature: 'IMPUTADO',
      epistemic_state: 'ESTIMADO',
      observation_mask: 0,
    }),
  ]);
  assert.equal(imputedIndispensable.valid, false);
  assert.ok(imputedIndispensable.issues.some((i) => i.code === 'SILENT_IMPUTATION_ON_INDISPENSABLE'));

  // Missing indispensable field blocks dependent operations (§9.2)
  const missingIndispensable = buildTypedMatrixInstance('MI08', [
    makeCell({
      cell_id: 'CELL-P09-NULL-MI08',
      matrix_id: 'MI08',
      variable_id: 'safe_capacity',
      value: null,
      unit: 'horas',
      epistemic_state: 'INSUFICIENTE',
      observation_mask: 0,
      value_defined_mask: 0,
      admissibility_mask: 0,
      missing_reason: 'UNREPORTED',
    }),
  ]);
  assert.equal(missingIndispensable.valid, false);
  assert.equal(missingIndispensable.operationalStatus, 'INSUFFICIENT');
  assert.ok(missingIndispensable.missingIndispensableFields.includes('safe_capacity'));

  // 3. Institutional profile validation & non-fusion enforcement (MIS-11 vs MIS-12, §9.1 / AX09)
  const fusionViolation = validateProfileContract({
    profileId: 'MIS-11',
    routeId: 'R-F',
    targetMatrices: ['MI01', 'MI16', 'MI13', 'MI14', 'MI15', 'MI20'],
    fusedWithProfileIds: ['MIS-12'],
  });
  assert.equal(fusionViolation.valid, false);
  assert.ok(fusionViolation.blockers.some((b) => /não pode ser fundido/i.test(b)));

  const mis11WithFiscalWarn = validateProfileContract({
    profileId: 'MIS-11',
    routeId: 'R-F',
    targetMatrices: ['MI01', 'MI16', 'MI13', 'MI14', 'MI20'],
  });
  assert.equal(mis11WithFiscalWarn.valid, true);
  assert.ok(mis11WithFiscalWarn.separationWarnings.some((w) => /AX09/.test(w)));

  const mis12Valid = validateProfileContract({
    profileId: 'MIS-12',
    routeId: 'R-E',
    targetMatrices: ['MI01', 'MI14', 'MI15', 'MI20'],
  });
  assert.equal(mis12Valid.valid, true);
  assert.equal(mis12Valid.missingPrimaryMatrices.length, 0);

  const invalidProfile = validateProfileContract({ profileId: 'MIS-17' });
  assert.equal(invalidProfile.valid, false);

  const invalidMatrixTarget = validateProfileContract({
    profileId: 'MIS-01',
    targetMatrices: ['MI06', 'MI21'],
  });
  assert.equal(invalidMatrixTarget.valid, false);

  // 4. ED09 binding upgraded to IMPLEMENTADO & Orchestrator fail-closed checks
  const ed09 = ED_ARCHITECTURE_BINDINGS.find((b) => b.id === 'ED09');
  assert.ok(ed09);
  assert.equal(ed09.maturity, 'IMPLEMENTADO');
  assert.equal(ed09.modulePath, 'server/matrices/MatrixContractEngine.ts');

  const reader = new CorpusReader();
  reader.readAuthorizedCorpus();
  satyaKernel.bindCorpusReceipts(reader.getReceiptBundle());
  const orchestrator = new MetaMatrixOrchestrator();

  await assert.rejects(
    () =>
      orchestrator.runAnalysisTask({
        title: 'Perfil inválido',
        question: 'Teste fail-closed MIS-17',
        territory: 'Região P09',
        period: '2026-Q1',
        profileId: 'MIS-17',
        routeId: 'R-E',
        mode: 'SINTÉTICO',
        forceDemoMode: true,
      }),
    /Perfil institucional 'MIS-17' inválido/,
  );

  await assert.rejects(
    () =>
      orchestrator.runAnalysisTask({
        title: 'Matriz inválida',
        question: 'Teste fail-closed MI21',
        territory: 'Região P09',
        period: '2026-Q1',
        profileId: 'MIS-12',
        routeId: 'R-E',
        explicitMatrices: ['MI14', 'MI21'],
        mode: 'SINTÉTICO',
        forceDemoMode: true,
      }),
    /MI21/,
  );

  const validTask = await orchestrator.runAnalysisTask({
    title: 'Análise fiscal P09',
    question: 'Avaliar orçamento (MI14) e fluxo de caixa (MI15) sob o perfil MIS-12',
    territory: 'Região P09',
    period: '2026-Q1',
    profileId: 'MIS-12',
    routeId: 'R-E',
    mode: 'SINTÉTICO',
    forceDemoMode: true,
  });
  assert.ok(validTask.profileValidation);
  assert.equal(validTask.profileValidation.valid, true);
  assert.equal(validTask.profileValidation.profileId, 'MIS-12');

  const catalogBuilt = orchestrator.getMatrixCatalogWithLatestCells();
  assert.equal(catalogBuilt.length, 20);
  for (const entry of catalogBuilt) {
    assert.ok(entry.typedContract);
    assert.ok(entry.instanceBuild);
    assert.equal(entry.instanceBuild.matrixId, entry.id);
  }
});

