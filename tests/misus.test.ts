/**
 * MISUS — Node.js Unit Test Suite (node:test)
 * Executes all MP01–MP22 and core SATYA / SATYA-IA runtime verification checks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { createMisusApiApp } from '../server.ts';
import {
  auditGeneratedSynthesis,
  buildGroundTruthFromTask,
  extractGroundTruthSnapshot,
} from '../server/ai/SynthesisAuditor.ts';
import {
  segmentAndHashArtifact,
  TokenBudgetManager,
  verifyCheckpointIntegrity,
} from '../server/ai/TokenBudgetManager.ts';
import { acceptanceClosureEngine } from '../server/audit/AcceptanceClosureEngine.ts';
import { crossAuditEngine } from '../server/audit/CrossAuditEngine.ts';
import { CorpusReader, corpusReader } from '../server/corpus/CorpusReader.ts';
import {
  buildSyntheticSpec,
  computeProvenanceAncestryStats,
  determineTaskExecutionNature,
  ED_ARCHITECTURE_BINDINGS,
  evaluateScenarioPortfolio,
  evaluateScenariosPlans,
  executeSyntheticRun,
  getIsolatedDemoScenarioFixture,
  MISUSDataStore,
  ProvenancePropagator,
  ScenarioFixtureIsolationError,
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
import {
  buildMetamatrixGrid20x20,
  evaluateHyperedge,
  executeDirectedCrossing,
  resolveMetamatrixCell,
} from '../server/matrices/MetaMatrixEngine.ts';
import { evaluateModeIsolation, planSelectiveExecution } from '../server/matrices/SelectiveExecutionPlanner.ts';
import {
  analyzeLinearSystemConsistency,
  composeMatricesTernary,
  determinantBareiss,
  determinantLeibniz,
  evaluateBayesPosterior,
  evaluateDescriptiveStats,
  evaluateDomainSafeScalar,
  evaluateEconomicSUS,
  evaluateGeometricSeries,
  evaluateInformationMetrics,
  evaluateIntervalMinimax,
  evaluateMarkovReachability,
  evaluateSelectiveFailureControl,
  evaluateTernaryBounds,
  evaluateZeroErrorUpperBoundF19,
  ExactRational,
  F01_F23_MATHEMATICAL_CATALOG,
  intervalOp,
  multiplyMatricesArithmetic,
  numericalCalculusSuite,
  verifyFarkasInfeasibilityCertificate,
} from '../server/methods/MathematicalKernel.ts';
import {
  executeScientificMethod,
  getScientificMethodCatalog,
  routeScientificMethods,
  SCIENTIFIC_METHOD_CATALOG,
} from '../server/methods/ScientificMethodsEngine.ts';
import { SATYAKernel, satyaKernel } from '../server/satya/SATYAKernel.ts';
import {
  AntiReplayRegistry,
  escapeHtmlStrict,
  hardenOfficialSourceUrl,
  sanitizeCsvValue,
  sanitizeMarkdownText,
} from '../server/security/SecurityHardening.ts';
import { runFullVerificationSuite } from '../server/tests/TestSuiteRunner.ts';
import { buildProvenance24Fields } from '../src/lib/provenanceFields.ts';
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
  type ScenarioPlanSpec,
  type MISUSDataCell,
  type ObligationRecord,
  type ProvenanceRecord,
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
  assert.equal(report.coverage.coverage_implementation.numerator, 20);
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
  assert.equal(hybridTask.isolationReport?.syntheticCellsCount, 7); // Key-level resolution across MI06, MI07, MI10 (MI02 real preserved)
  assert.equal(hybridTask.isolationReport?.realRatioPct, 12.5);
  assert.equal(hybridTask.isolationReport?.syntheticRatioPct, 87.5);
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
    useIsolatedDemoFixture: true,
  });

  assert.ok(hybridTask.syntheticRun, 'Tarefa híbrida com geração sintética deve anexar SyntheticRun formal.');
  assert.equal(hybridTask.syntheticRun?.validation.passed, true);
  assert.equal(hybridTask.oecdResult?.provenance.syntheticRatioPct, 87.5, 'OCDE deve herdar exatamente 87.5% sintético (7/8), não 50%.');
  assert.equal(hybridTask.scenarios[0]?.provenance.syntheticRatioPct, 87.5, 'Cenários devem herdar exatamente 87.5% sintético (7/8), não 100%.');
  assert.equal(computeProvenanceAncestryStats(hybridTask.cells.map((c) => c.provenance)).realRatioPct, 12.5);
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

test('P10 / NC07 (§19): 20×20 directed Metamatrix K, full factorized Compat_r(a,b), zero default demo keys, conservative N:N bridges & Hyperedges H1–H5', () => {
  // 1. Full 20×20 Metamatrix K (400 cells, diagonal ≠ identity, directed non-symmetry)
  const grid = buildMetamatrixGrid20x20();
  assert.equal(grid.dimension, 20);
  assert.equal(grid.totalCells, 400);
  assert.equal(grid.cells.length, 400);
  assert.equal(grid.diagonalCount, 20);
  assert.equal(grid.diagonalIsIdentity, false);
  assert.ok(grid.asymmetricContractedPairsCount >= 18);

  const diagCells = grid.cells.filter((c) => c.isDiagonal);
  assert.equal(diagCells.length, 20);
  for (const d of diagCells) {
    assert.equal(d.status, 'SELF_TRANSFORM');
    assert.equal(d.diagonalIsIdentity, false);
    assert.equal(d.executable, true);
  }

  const mi14To15 = resolveMetamatrixCell('MI14', 'MI15');
  assert.equal(mi14To15.gridCell.status, 'CONTRACTED');
  assert.equal(mi14To15.gridCell.executable, true);
  assert.equal(mi14To15.gridCell.reverseExists, false);
  assert.equal(mi14To15.gridCell.nonSymmetricConfirmed, true);

  // Reverse MI15 -> MI14 is only a §10.1 candidate neighbor, NOT auto-executable (§10.3)
  const mi15To14 = resolveMetamatrixCell('MI15', 'MI14');
  assert.equal(mi15To14.gridCell.status, 'CANDIDATE_NEIGHBORHOOD');
  assert.equal(mi15To14.gridCell.executable, false);

  // Transversal governance MI01 -> MI14 and provenance MI14 -> MI20 are executable
  assert.equal(resolveMetamatrixCell('MI01', 'MI14').gridCell.status, 'TRANSVERSAL_CONTRACTED');
  assert.equal(resolveMetamatrixCell('MI14', 'MI20').gridCell.status, 'TRANSVERSAL_CONTRACTED');

  // Uncontracted non-neighbor MI02 -> MI15 is FORBIDDEN_UNCONTRACTED
  assert.equal(resolveMetamatrixCell('MI02', 'MI15').gridCell.status, 'FORBIDDEN_UNCONTRACTED');
  assert.equal(resolveMetamatrixCell('MI02', 'MI15').gridCell.executable, false);

  // 2. NC07: Zero default demo keys — omitting keys or passing [] fails closed
  const missingKeys = executeDirectedCrossing({ fromMatrix: 'MI14', toMatrix: 'MI15' });
  assert.equal(missingKeys.compatR.compatValue, 0);
  assert.equal(missingKeys.status, 'INSUFFICIENT');
  assert.ok(missingKeys.compatR.failedFactors.includes('K02_KEYS_EXPLICIT'));
  assert.equal(missingKeys.joinAnalysis?.cardinality, 'EMPTY');
  assert.equal(missingKeys.joinAnalysis?.outputRowCount, 0);

  const emptyKeys = executeDirectedCrossing({ fromMatrix: 'MI14', toMatrix: 'MI15', leftKeys: [], rightKeys: [] });
  assert.equal(emptyKeys.compatR.compatValue, 0);
  assert.ok(emptyKeys.compatR.failedFactors.includes('K02_KEYS_EXPLICIT'));

  // 3. Full factorized Compat_r(a,b) checks (K01–K08)
  const validCrossing = executeDirectedCrossing({
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    leftKeys: ['ENTE-1:FNS', 'ENTE-2:FNS'],
    rightKeys: ['ENTE-1:FNS', 'ENTE-2:FNS'],
    periodFrom: '2026-Q1',
    periodTo: '2026-Q1',
    territoryFrom: 'RS-NORTE',
    territoryTo: 'RS-NORTE',
    unitFrom: 'R$',
    unitTo: 'R$',
    universeFrom: 'SUS_PUBLICO',
    universeTo: 'SUS_PUBLICO',
  });
  assert.equal(validCrossing.compatR.compatValue, 1);
  assert.equal(validCrossing.status, 'PASS');
  assert.equal(validCrossing.compatR.compatibleJoinPairsJr, 2);

  // Period mismatch blocks Compat_r (K04)
  const periodMismatch = executeDirectedCrossing({
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    leftKeys: ['ENTE-1'],
    rightKeys: ['ENTE-1'],
    periodFrom: '2025-Q4',
    periodTo: '2026-Q1',
  });
  assert.equal(periodMismatch.compatR.compatValue, 0);
  assert.ok(periodMismatch.compatR.failedFactors.includes('K04_PERIOD_ALIGNED'));

  // Territory mismatch blocks Compat_r (K05)
  const territoryMismatch = executeDirectedCrossing({
    fromMatrix: 'MI02',
    toMatrix: 'MI06',
    leftKeys: ['ESTRATO-1'],
    rightKeys: ['ESTRATO-1'],
    territoryFrom: 'IBGE-2020',
    territoryTo: 'IBGE-2024',
  });
  assert.equal(territoryMismatch.compatR.compatValue, 0);
  assert.ok(territoryMismatch.compatR.failedFactors.includes('K05_TERRITORY_ALIGNED'));

  // Price base-year mismatch blocks Compat_r (K06)
  const baseYearMismatch = executeDirectedCrossing({
    fromMatrix: 'MI13',
    toMatrix: 'MI14',
    leftKeys: ['RUB-01'],
    rightKeys: ['RUB-01'],
    priceBaseYearFrom: 2023,
    priceBaseYearTo: 2026,
  });
  assert.equal(baseYearMismatch.compatR.compatValue, 0);
  assert.ok(baseYearMismatch.compatR.failedFactors.includes('K06_UNIT_COMPATIBLE'));

  // Universe mismatch blocks Compat_r (K07)
  const universeMismatch = executeDirectedCrossing({
    fromMatrix: 'MI06',
    toMatrix: 'MI07',
    leftKeys: ['TER-01'],
    rightKeys: ['TER-01'],
    universeFrom: 'POP_TOTAL_IBGE',
    universeTo: 'CADASTRO_APS_PARCIAL',
  });
  assert.equal(universeMismatch.compatR.compatValue, 0);
  assert.ok(universeMismatch.compatR.failedFactors.includes('K07_UNIVERSE_GRANULARITY'));

  // Revoked cell blocks Compat_r (K08)
  const revokedCell: MISUSDataCell = {
    cell_id: 'CELL-P10-REV',
    version: 2,
    entity_id: 'ENTE-1',
    matrix_id: 'MI14',
    variable_id: 'authorized_budget',
    variable_name: 'Dotação',
    value: 5.0,
    unit: 'R$',
    period: '2026-Q1',
    territory: 'RS-NORTE',
    stratum: 'Geral',
    layer: 'HARMONIZED',
    valid_from: '2026-01-01',
    valid_to: null,
    system_from: '2026-04-01T00:00:00.000Z',
    system_to: null,
    epistemic_state: 'NÃO_VERIFICADO',
    operational_status: 'FAIL',
    satya_operational_status: 'PROCESSAMENTO_INCOMPLETO',
    data_nature: 'REAL',
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 0,
    missing_reason: null,
    revoked: true,
    provenance: {
      id: 'PROV-P10-REV',
      origin: 'REAL',
      originLabel: 'REAL — OBSERVADO',
      whyNotReal: 'Teste',
      realSourceAttempted: 'LOCAL',
      realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
      realAccessTimestamp: '2026-04-01T00:00:00.000Z',
      generationOrImputationMethod: 'Primário',
      methodReference: 'P10',
      parametersAndSeed: 'N/A',
      modelAssumptions: 'Nenhuma',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: '±0',
      imputationRatioPct: 0,
      syntheticRatioPct: 0,
      sensitivitySummary: 'N/A',
      epistemicState: 'NÃO_VERIFICADO',
      operationalStatus: 'FAIL',
      versionAndTimestamp: '2 @ 2026-04-01T00:00:00.000Z',
      lineagePath: ['TEST'],
      allowedUses: ['Teste'],
      prohibitedUses: ['Uso real'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    },
    lineage_ids: ['ACC-1'],
  };
  const revokedCrossing = executeDirectedCrossing({
    fromMatrix: 'MI14',
    toMatrix: 'MI15',
    leftKeys: ['ENTE-1'],
    rightKeys: ['ENTE-1'],
    leftCells: [revokedCell],
  });
  assert.equal(revokedCrossing.compatR.compatValue, 0);
  assert.ok(revokedCrossing.compatR.failedFactors.includes('K08_EPISTEMIC_ADMISSIBILITY'));

  // N:N join blocked without conservative bridge, rejected with non-conservative bridge, allowed with Σ W_ji = 1
  const nnBlocked = executeDirectedCrossing({
    fromMatrix: 'MI02',
    toMatrix: 'MI06',
    leftKeys: ['MUN-1', 'MUN-1'],
    rightKeys: ['MUN-1', 'MUN-1'],
  });
  assert.equal(nnBlocked.compatR.compatValue, 0);
  assert.ok(nnBlocked.compatR.failedFactors.includes('K03_CARDINALITY_VALID'));

  const nnBadBridge = executeDirectedCrossing({
    fromMatrix: 'MI02',
    toMatrix: 'MI06',
    leftKeys: ['MUN-1', 'MUN-1'],
    rightKeys: ['MUN-1', 'MUN-1'],
    bridgeWeights: [
      { fromKey: 'MUN-1', toKey: 'S1', weight: 0.7 },
      { fromKey: 'MUN-1', toKey: 'S2', weight: 0.5 },
    ],
  });
  assert.equal(nnBadBridge.compatR.compatValue, 0);

  const nnGoodBridge = executeDirectedCrossing({
    fromMatrix: 'MI02',
    toMatrix: 'MI06',
    leftKeys: ['MUN-1', 'MUN-1'],
    rightKeys: ['MUN-1', 'MUN-1'],
    bridgeWeights: [
      { fromKey: 'MUN-1', toKey: 'S1', weight: 0.6 },
      { fromKey: 'MUN-1', toKey: 'S2', weight: 0.4 },
    ],
  });
  assert.equal(nnGoodBridge.compatR.compatValue, 1);
  assert.equal(nnGoodBridge.compatR.bridgeTableValidated, true);

  // 4. Hyperedges H1–H5 simultaneous mandatory-input and non-compensatory veto evaluation
  const h1MissingMI11 = evaluateHyperedge({
    hyperedgeId: 'H1',
    inputsByMatrix: {
      MI08: { keys: ['UNID-A:2026-Q1'], period: '2026-Q1' },
      MI09: { keys: ['UNID-A:2026-Q1'], period: '2026-Q1' },
      MI10: { keys: ['UNID-A:2026-Q1'], period: '2026-Q1' },
      // MI11 omitted!
    },
  });
  assert.equal(h1MissingMI11.admissible, false);
  assert.equal(h1MissingMI11.status, 'INSUFFICIENT');
  assert.deepEqual(h1MissingMI11.missingMatrices, ['MI11']);

  const h2Valid = evaluateHyperedge({
    hyperedgeId: 'H2',
    inputsByMatrix: {
      MI08: { keys: ['ENTE-1', 'ENTE-2'], period: '2026-Q1', territory: 'RS-1' },
      MI13: { keys: ['ENTE-1', 'ENTE-2'], period: '2026-Q1', territory: 'RS-1', unit: 'R$' },
      MI14: { keys: ['ENTE-1', 'ENTE-2'], period: '2026-Q1', territory: 'RS-1', unit: 'R$' },
      MI15: { keys: ['ENTE-1', 'ENTE-2'], period: '2026-Q1', territory: 'RS-1', unit: 'R$' },
    },
  });
  assert.equal(h2Valid.admissible, true);
  assert.equal(h2Valid.status, 'PASS');
  assert.equal(h2Valid.sharedKeyCount, 2);
  assert.equal(h2Valid.directedCrossingsChecked.length, 3);
  assert.ok(h2Valid.directedCrossingsChecked.every((c) => c.compatValue === 1));

  // H2 non-compensatory cash liquidity veto (MI15 negative balance vetoes even with positive MI14 budget!)
  const negCashCell: MISUSDataCell = {
    ...revokedCell,
    cell_id: 'CELL-P10-CASH-NEG',
    matrix_id: 'MI15',
    variable_id: 'closing_cash_balance',
    value: -0.95,
    revoked: false,
    admissibility_mask: 1,
    operational_status: 'PASS',
    epistemic_state: 'CALCULADO',
  };
  const h2CashVeto = evaluateHyperedge({
    hyperedgeId: 'H2',
    inputsByMatrix: {
      MI08: { keys: ['ENTE-1'], period: '2026-Q1' },
      MI13: { keys: ['ENTE-1'], period: '2026-Q1', unit: 'R$' },
      MI14: { keys: ['ENTE-1'], period: '2026-Q1', unit: 'R$' },
      MI15: { keys: ['ENTE-1'], period: '2026-Q1', unit: 'R$', cells: [negCashCell] },
    },
  });
  assert.equal(h2CashVeto.admissible, false);
  assert.equal(h2CashVeto.status, 'FAIL');
  assert.ok(h2CashVeto.vetos.some((v) => /liquidez em MI15/i.test(v)));

  assert.throws(() => evaluateHyperedge({ hyperedgeId: 'H9', inputsByMatrix: {} }), /exatamente H1–H5/);

  // 5. ED10 binding & NC07 ledger status
  const ed10 = ED_ARCHITECTURE_BINDINGS.find((b) => b.id === 'ED10');
  assert.ok(ed10);
  assert.equal(ed10.maturity, 'IMPLEMENTADO');
  assert.equal(ed10.modulePath, 'server/matrices/MetaMatrixEngine.ts');

  const reader = new CorpusReader();
  const report = reader.readAuthorizedCorpus();
  assert.equal(report.coverage.coverage_implementation.numerator, 20);
});

test('P11 / NC13 (§20, §21): MathematicalKernel F01–F23 domain hardening — zero silent coercion, F08 odd-n/a=b/a>b, F13 quadrant & F04/F09/F11/F14/F15/F18/F19/F20/F21 guards', () => {
  // 1. Complete F01–F23 catalog coverage (23 families)
  assert.equal(F01_F23_MATHEMATICAL_CATALOG.length, 23);
  assert.equal(F01_F23_MATHEMATICAL_CATALOG[0].id, 'F01');
  assert.equal(F01_F23_MATHEMATICAL_CATALOG[22].id, 'F23');

  // 2. F04 ExactRational: rejects floating-point coercion (1.7, NaN, Infinity), supports exact decimal strings
  assert.throws(() => new ExactRational(1.7, 1), /inteiro seguro exato/);
  assert.throws(() => new ExactRational(Number.NaN, 1), /inteiro seguro exato/);
  assert.throws(() => new ExactRational(1, Number.POSITIVE_INFINITY), /inteiro seguro exato/);
  const r01 = ExactRational.fromDecimalString('0.1');
  const r02 = ExactRational.fromDecimalString('0.2');
  const r03 = ExactRational.fromDecimalString('0.3');
  assert.equal(r01.add(r02).equals(r03), true, '0.1 + 0.2 deve ser exatamente igual a 0.3 em ExactRational.');
  assert.throws(() => ExactRational.fromDecimalString('1.2.3'), /Literal decimal inválido/);

  // 3. F02/F03 Linear algebra: Bareiss & Leibniz reject non-integers (no silent Math.round), ragged/NaN matrices rejected, Ax=b rank check
  assert.throws(() => determinantLeibniz([[1.9, 0], [0, 1]]), /inteiro seguro exato/);
  assert.throws(() => determinantBareiss([[1, 2], [3]]), /irregular/);
  assert.throws(() => multiplyMatricesArithmetic([[1, Number.NaN]], [[1], [2]]), /número finito real/);

  const consistentSys = analyzeLinearSystemConsistency(
    [[2, 1], [1, 3]],
    [5, 5],
  );
  assert.equal(consistentSys.consistent, true);
  assert.equal(consistentSys.uniqueSolution, true);
  assert.ok(consistentSys.solution && Math.abs(consistentSys.solution[0] - 2) < 1e-9 && Math.abs(consistentSys.solution[1] - 1) < 1e-9);

  const inconsistentSys = analyzeLinearSystemConsistency(
    [[1, 1], [1, 1]],
    [2, 5],
  );
  assert.equal(inconsistentSys.consistent, false);
  assert.equal(inconsistentSys.uniqueSolution, false);

  // Ternary matrix composition & strict domain validation
  const tc = composeMatricesTernary(
    [[1, '⊥'], [0, '⊥']],
    [[1, 0], [0, 1]],
  );
  assert.deepEqual(tc, [[1, '⊥'], [0, '⊥']]);
  assert.throws(() => evaluateTernaryBounds([1, 2 as unknown as 1]), /Valor ternário inválido/);

  // 4. F05 Interval arithmetic: NaN/Infinity blocked + minimax precision guarantee
  assert.throws(() => intervalOp({ lo: Number.NaN, hi: 2 }, { lo: 1, hi: 2 }, 'ADD'), /número finito real/);
  assert.throws(() => intervalOp({ lo: 1, hi: 2 }, { lo: -0.5, hi: 0.5 }, 'DIV'), /contendo zero/);
  const mmOk = evaluateIntervalMinimax({ lo: 10, hi: 12 }, 1);
  assert.equal(mmOk.precisionAchievable, true);
  assert.equal(mmOk.minimaxPoint, 11);
  assert.equal(mmOk.maxAbsError, 1);
  assert.equal(evaluateIntervalMinimax({ lo: 10, hi: 13 }, 1).precisionAchievable, false);

  // 5. F06/F08 Calculus: a === b -> 0; a > b -> negative sign; odd n -> Simpson blocked (NO coercion!)
  const calcZero = numericalCalculusSuite({ fnName: 'QUADRATIC', x0: 1, h: 1e-4, a: 2, b: 2, n: 4 });
  assert.equal(calcZero.degenerateZeroWidth, true);
  assert.equal(calcZero.midpoint, 0);
  assert.equal(calcZero.trapezoid, 0);
  assert.equal(calcZero.simpson, 0);

  const calcForward = numericalCalculusSuite({ fnName: 'QUADRATIC', x0: 1, h: 1e-4, a: 0, b: 2, n: 8 });
  const calcReverse = numericalCalculusSuite({ fnName: 'QUADRATIC', x0: 1, h: 1e-4, a: 2, b: 0, n: 8 });
  assert.equal(calcReverse.orientationFlipped, true);
  assert.ok(calcForward.simpson !== null && calcReverse.simpson !== null);
  assert.ok(Math.abs(calcForward.simpson + calcReverse.simpson) < 1e-12);

  const calcOdd = numericalCalculusSuite({ fnName: 'QUADRATIC', x0: 1, h: 1e-4, a: 0, b: 2, n: 7 });
  assert.equal(calcOdd.simpson, null);
  assert.ok(calcOdd.simpsonBlockedReason && /n par positivo/.test(calcOdd.simpsonBlockedReason));

  // 6. F13 Economic SUS: rejects non-integer/zero horizon, negative cash flows, classifies dominance quadrant BEFORE RCEI
  assert.throws(
    () =>
      evaluateEconomicSUS({
        costA: 100, costB: 120, effectA: 10, effectB: 12, thresholdLambda: 40000,
        discountRate: 0.05, horizonYears: 0, cashInitial: 10, cashInflows: [5], cashOutflows: [3], budgetAuthorized: 50,
      }),
    /Horizonte temporal/,
  );
  assert.throws(
    () =>
      evaluateEconomicSUS({
        costA: 100, costB: 120, effectA: 10, effectB: 12, thresholdLambda: 40000,
        discountRate: 0.05, horizonYears: 5, cashInitial: 10, cashInflows: [-1], cashOutflows: [3], budgetAuthorized: 50,
      }),
    /Entrada de caixa/,
  );
  const dominantEcon = evaluateEconomicSUS({
    costA: 200, costB: 150, effectA: 10, effectB: 14, thresholdLambda: 40000,
    discountRate: 0.05, horizonYears: 5, cashInitial: 10, cashInflows: [5], cashOutflows: [3], budgetAuthorized: 50,
  });
  assert.equal(dominantEcon.dominanceQuadrant, 'DOMINANTE_SE');

  // 7. F04, F09, F11, F14, F15, F18, F19, F20, F21 domain guards
  assert.throws(() => evaluateDomainSafeScalar({ op: 'LN', x: 0 }), /x > 0/);
  assert.throws(() => evaluateDomainSafeScalar({ op: 'SQRT', x: -1 }), /x >= 0/);
  assert.throws(() => evaluateDomainSafeScalar({ op: 'DIV', x: 5, y: 0 }), /Divisão por zero/);
  assert.throws(() => evaluateDomainSafeScalar({ op: 'LN', x: '2' }), /número finito real/);

  assert.throws(() => evaluateGeometricSeries(1, 1, 10), /\|r\| < 1/);
  const gs = evaluateGeometricSeries(1, 0.5, 4);
  assert.equal(gs.infiniteSum, 2);
  assert.equal(gs.partialSum, 1.875);

  assert.throws(() => evaluateDescriptiveStats([42]), /n ≥ 2/);
  const st = evaluateDescriptiveStats([2, 4, 6]);
  assert.equal(st.mean, 4);
  assert.equal(st.sampleVariance, 4);

  assert.throws(() => evaluateBayesPosterior(0.8, 0.5, 0), /P\(E\) ∈ \(0,1\]/);
  assert.equal(Number(evaluateBayesPosterior(0.8, 0.25, 0.5).toFixed(6)), 0.4);

  // F15: k=1 -> H=0 without division by ln(1)=0; KL = +Infinity when p_i>0 & q_i=0
  const infoK1 = evaluateInformationMetrics([1]);
  assert.equal(infoK1.entropyH, 0);
  assert.equal(infoK1.normalizedEntropy, null);
  const infoKLInf = evaluateInformationMetrics([0.5, 0.5], [1, 0]);
  assert.equal(infoKLInf.klDivergence, Number.POSITIVE_INFINITY);
  assert.throws(() => evaluateInformationMetrics([0.6, 0.6]), /não normalizada/);

  // F18 & F19: C=0 blocked (never 0!), a<b improves risk; m=0 blocked
  assert.throws(() => evaluateSelectiveFailureControl({ pErrorBase: 0.2, aPassGivenError: 0, bPassGivenClean: 0 }), /Cobertura C = 0/);
  const sel = evaluateSelectiveFailureControl({ pErrorBase: 0.2, aPassGivenError: 0.1, bPassGivenClean: 0.8 });
  assert.equal(sel.improvesOverBaseRate, true);
  assert.ok(sel.selectiveRiskRsel < 0.2);

  assert.throws(() => evaluateZeroErrorUpperBoundF19(0, 0.05), /m = 0/);
  const f19 = evaluateZeroErrorUpperBoundF19(59, 0.05);
  assert.ok(f19.upperBoundU > 0.049 && f19.upperBoundU < 0.051);

  // F20 Markov stochastic guard & reachability
  assert.throws(() => evaluateMarkovReachability([[0.5, 0.6], [0, 1]], [1], 3), /não é estocástica/);
  const mk = evaluateMarkovReachability([[0.5, 0.5], [0, 1]], [1], 2);
  assert.equal(mk.reachabilityVector[0], 0.75);
  assert.equal(mk.reachabilityVector[1], 1);

  // F21 Farkas certificate for infeasible system x <= -1 and -x <= 0 (y = [1, 1] => A^T y = 0, b^T y = -1 < 0)
  const fk = verifyFarkasInfeasibilityCertificate([[1], [-1]], [-1, 0], [1, 1]);
  assert.equal(fk.certificateValid, true);
  assert.equal(fk.bDotY, -1);
});

test('P12 / NC19 (§22): ED12 ScientificRouter — strict CATALOGADO vs TESTADO/IMPLEMENTADO vs BLOQUEADO_LACUNA_CORPUS separation & fail-closed method execution', () => {
  // 1. Catalog honesty: strict separation, unique namespaced IDs, zero inflation of CATALOGADO into executable
  const catalog = getScientificMethodCatalog();
  assert.equal(catalog.totalMethods, SCIENTIFIC_METHOD_CATALOG.length);
  assert.equal(new Set(catalog.methods.map((m) => m.methodId)).size, catalog.totalMethods, 'IDs namespaced devem ser únicos.');
  assert.equal(catalog.byMaturity.TESTADO, 14);
  assert.equal(catalog.byMaturity.CATALOGADO, 12);
  assert.equal(catalog.byMaturity.BLOQUEADO_LACUNA_CORPUS, 3);
  assert.equal(catalog.executableCount, 14);
  assert.equal(catalog.catalogOnlyCount, 12);
  assert.equal(catalog.blockedByCorpusGapCount, 3);
  assert.ok(catalog.executableRatioPct < 50, 'Razão executável não pode inflar itens CATALOGADO.');
  assert.ok(catalog.methods.filter((m) => m.maturity === 'CATALOGADO').every((m) => !m.executable && m.testIds.length === 0));
  assert.ok(catalog.methods.filter((m) => m.maturity === 'BLOQUEADO_LACUNA_CORPUS').every((m) => !m.executable));

  // 2. Fail-closed blocking of CATALOGADO & BLOQUEADO_LACUNA_CORPUS & unknown methods
  for (const catId of ['CAUSAL:F58_DEA_CRS', 'EPI:HSROC_BIVARIATE', 'CONITEC:GRADE_AMSTAR2', 'CIPI:P01_P17_M01_M32', 'OCDE:CATALOG_UNIMPLEMENTED_METHODS']) {
    const blocked = executeScientificMethod(catId, {});
    assert.equal(blocked.executed, false);
    assert.equal(blocked.status, 'BLOCKED_CATALOG_ONLY');
    assert.equal(blocked.epistemicState, 'NÃO_VERIFICADO');
    assert.equal(blocked.output, null);
  }
  for (const gapId of ['MAPP:EVALUABILITY_RUBRIC', 'NAYA:NY01_NY22_LENSES', 'LVCRETIVS:N00_N19_L01_L20']) {
    const blocked = executeScientificMethod(gapId, {});
    assert.equal(blocked.executed, false);
    assert.equal(blocked.status, 'BLOCKED_CORPUS_GAP');
    assert.equal(blocked.epistemicState, 'NÃO_VERIFICADO');
    assert.equal(blocked.output, null);
  }
  const unknown = executeScientificMethod('FAKE:METHOD_99', {});
  assert.equal(unknown.executed, false);
  assert.equal(unknown.status, 'BLOCKED_DOMAIN_ERROR');

  // 3. EPI:EFFECT_MEASURES — exact RR, DR, OR (OR != RR), NNT, and DR=0 guard
  const eff = executeScientificMethod('EPI:EFFECT_MEASURES', { p1: 0.2, p0: 0.4 });
  assert.equal(eff.executed, true);
  assert.equal(eff.status, 'PASS');
  assert.equal(Number((eff.output?.riskRatioRR as number).toFixed(6)), 0.5);
  assert.equal(Number((eff.output?.riskDifferenceDR as number).toFixed(6)), -0.2);
  assert.equal(Number((eff.output?.oddsRatioOR as number).toFixed(6)), 0.375);
  assert.notEqual(eff.output?.riskRatioRR, eff.output?.oddsRatioOR);
  assert.equal(Number((eff.output?.nntOrNnh as number).toFixed(6)), 5);
  const effZeroDr = executeScientificMethod('EPI:EFFECT_MEASURES', { p1: 0.3, p0: 0.3 });
  assert.equal(effZeroDr.output?.nntOrNnh, null);

  // 4. EPI:DIAGNOSTIC_ACCURACY — 2x2 Se, Sp, Bayes VPP(pi), zero-denominator null guard
  const diag = executeScientificMethod('EPI:DIAGNOSTIC_ACCURACY', { vp: 80, fp: 20, fn: 20, vn: 80, prevalence: 0.1 });
  assert.equal(diag.executed, true);
  assert.equal(diag.output?.sensitivity, 0.8);
  assert.equal(diag.output?.specificity, 0.8);
  // Bayes VPP(0.1) = 0.08 / (0.08 + 0.18) = 8/26 = 0.307692
  assert.ok(Math.abs((diag.output?.bayesVpp as number) - 8 / 26) < 1e-6);
  const diagZero = executeScientificMethod('EPI:DIAGNOSTIC_ACCURACY', { vp: 0, fp: 0, fn: 0, vn: 10 });
  assert.equal(diagZero.executed, true);
  assert.equal(diagZero.output?.sensitivity, null);

  // 5. EPI:COVERAGE_TARGETING & EPI:EQUITY_CONTRAST (F61/F62)
  const cov = executeScientificMethod('EPI:COVERAGE_TARGETING', {
    eligibleCount: 1000,
    attendedCount: 800,
    eligibleAndAttendedCount: 700,
  });
  assert.equal(cov.executed, true);
  assert.equal(cov.output?.coverage, 0.7);
  assert.equal(cov.output?.exclusionRate, 0.3);
  assert.equal(cov.output?.undueInclusionRate, 0.125);
  const covBad = executeScientificMethod('EPI:COVERAGE_TARGETING', {
    eligibleCount: 100,
    attendedCount: 50,
    eligibleAndAttendedCount: 60,
  });
  assert.equal(covBad.executed, false);
  assert.equal(covBad.status, 'BLOCKED_DOMAIN_ERROR');

  const eqRatio = executeScientificMethod('EPI:EQUITY_CONTRAST', { groupValue: 40, referenceValue: 20, scale: 'RATIO' });
  assert.equal(eqRatio.output?.differenceF61, 20);
  assert.equal(eqRatio.output?.ratioF62, 2);
  const eqInterval = executeScientificMethod('EPI:EQUITY_CONTRAST', { groupValue: 40, referenceValue: 20, scale: 'INTERVAL' });
  assert.equal(eqInterval.output?.ratioF62, null);

  // 6. EPI:INVERSE_VARIANCE_META (Fixed + DerSimonian-Laird)
  const meta = executeScientificMethod('EPI:INVERSE_VARIANCE_META', {
    studies: [
      { id: 'S1', effect: -0.2, variance: 0.04 },
      { id: 'S2', effect: -0.6, variance: 0.04 },
    ],
  });
  assert.equal(meta.executed, true);
  const fe = meta.output?.fixedEffect as { estimate: number };
  assert.ok(Math.abs(fe.estimate - -0.4) < 1e-9);

  // 7. CAUSAL F52, F53 (blocks staggered adoption & missing parallel trends), F56 (blocks zero first stage)
  const f52Blocked = executeScientificMethod('CAUSAL:F52_RCT_DIFF_MEANS', {
    randomized: false,
    estimand: 'ATE',
    treatedValues: [10, 12],
    controlValues: [8, 9],
  });
  assert.equal(f52Blocked.executed, false);
  assert.equal(f52Blocked.status, 'BLOCKED_PREREQUISITE');

  const f52Pass = executeScientificMethod('CAUSAL:F52_RCT_DIFF_MEANS', {
    randomized: true,
    estimand: 'ITT',
    treatedValues: [10, 12, 14],
    controlValues: [6, 8, 10],
  });
  assert.equal(f52Pass.executed, true);
  assert.equal(f52Pass.output?.tauHat, 4);

  const f53Staggered = executeScientificMethod('CAUSAL:F53_DID_2X2', {
    treatedPreMean: 10, treatedPostMean: 16, controlPreMean: 10, controlPostMean: 12,
    parallelTrendsDeclared: true, noAnticipationDeclared: true, staggeredAdoption: true,
  });
  assert.equal(f53Staggered.executed, false);
  assert.equal(f53Staggered.status, 'BLOCKED_PREREQUISITE');

  const f53Pass = executeScientificMethod('CAUSAL:F53_DID_2X2', {
    treatedPreMean: 10, treatedPostMean: 16, controlPreMean: 10, controlPostMean: 12,
    parallelTrendsDeclared: true, noAnticipationDeclared: true, staggeredAdoption: false,
  });
  assert.equal(f53Pass.executed, true);
  assert.equal(f53Pass.output?.tauDid, 4);

  const f56Zero = executeScientificMethod('CAUSAL:F56_WALD_IV', {
    yZ1Mean: 10, yZ0Mean: 8, dZ1Mean: 0.5, dZ0Mean: 0.5,
    relevanceDeclared: true, exclusionDeclared: true, monotonicityDeclared: true,
  });
  assert.equal(f56Zero.executed, false);
  assert.equal(f56Zero.status, 'BLOCKED_DOMAIN_ERROR');

  const f56Pass = executeScientificMethod('CAUSAL:F56_WALD_IV', {
    yZ1Mean: 10, yZ0Mean: 8, dZ1Mean: 0.7, dZ0Mean: 0.3,
    relevanceDeclared: true, exclusionDeclared: true, monotonicityDeclared: true,
  });
  assert.equal(f56Pass.executed, true);
  assert.ok(Math.abs((f56Pass.output?.tauIvLate as number) - 5) < 1e-9);

  // 8. CONITEC: MICROCOSTING, AIO, QALY (blocks double-counting mortality!)
  const micro = executeScientificMethod('CONITEC:MICROCOSTING_EPISODE', {
    items: [
      { name: 'Hora médica', quantity: 2, unitCost: 150 },
      { name: 'Insumo', quantity: 5, unitCost: 20 },
    ],
    tdabc: { resourceCost: 10000, productiveCapacity: 100, timeConsumed: 3 },
    poolAllocation: { poolCost: 500, drivers: [1, 3] },
    assetCapitalization: { v0: 100000, vr: 10000, lifeYears: 5, discountRate: 0, method: 'EAC' },
  });
  assert.equal(micro.executed, true);
  assert.equal(micro.output?.episodeCost, 400);
  assert.equal((micro.output?.poolAllocation as { conservationPassed: boolean }).conservationPassed, true);
  assert.equal((micro.output?.assetCapitalization as { eacAlternative: number }).eacAlternative, 18000);

  const aio = executeScientificMethod('CONITEC:AIO_BUDGET_IMPACT', {
    years: [
      { year: 1, eligiblePopulation: 1000, diffusionNew: 0.2, unitCostNew: 500, unitCostRef: 300 },
      { year: 2, eligiblePopulation: 1000, diffusionNew: 0.5, unitCostNew: 500, unitCostRef: 300 },
    ],
  });
  assert.equal(aio.executed, true);
  assert.equal(aio.output?.discounted, false);
  assert.equal(aio.output?.totalIncrementalAio, 140000);

  const qalyDoubleCount = executeScientificMethod('CONITEC:QALY_DISCRETE', {
    cycleLengthYears: 1,
    utilityAlreadyEmbedsMortality: true,
    applySurvivalWeighting: true,
    cycles: [{ cycle: 1, occupancy: 1, utility: 0.8, survivalProb: 0.9 }],
  });
  assert.equal(qalyDoubleCount.executed, false);
  assert.equal(qalyDoubleCount.status, 'BLOCKED_DOMAIN_ERROR');

  const qalyPass = executeScientificMethod('CONITEC:QALY_DISCRETE', {
    cycleLengthYears: 1,
    utilityAlreadyEmbedsMortality: false,
    applySurvivalWeighting: true,
    constantHazardRate: 0.1,
    cycles: [
      { cycle: 1, occupancy: 1, utility: 0.8, survivalProb: 1.0 },
      { cycle: 2, occupancy: 1, utility: 0.8, survivalProb: 0.5 },
    ],
  });
  assert.equal(qalyPass.executed, true);
  assert.ok(Math.abs((qalyPass.output?.totalQaly as number) - 1.2) < 1e-9);

  // 9. NAYA B1–B7 (no B0, B3 conflict detection when conditions are not disjoint) & LVCRETIVS M01–M15
  const nayaEmpty = executeScientificMethod('NAYA:B1_B7_HEPTAVALENT', { targetId: 'T1', perspectives: [] });
  assert.equal(nayaEmpty.executed, false);
  const nayaConflict = executeScientificMethod('NAYA:B1_B7_HEPTAVALENT', {
    targetId: 'T1',
    perspectives: [
      { perspective: 'Fiscal', mark: 'A', condition: '2026', disjointFromOthers: false, hasSupport: true },
      { perspective: 'Clínica', mark: 'N', condition: '2026', disjointFromOthers: false, hasSupport: true },
    ],
  });
  assert.equal(nayaConflict.executed, true);
  assert.equal(nayaConflict.output?.b3ConflictDetected, true);
  assert.equal(nayaConflict.output?.nayaCode, 'CONFLITO_REAL_B3');

  const nayaPlural = executeScientificMethod('NAYA:B1_B7_HEPTAVALENT', {
    targetId: 'T1',
    perspectives: [
      { perspective: 'Curto prazo', mark: 'A', condition: 'Regime emergencial', disjointFromOthers: true, hasSupport: true },
      { perspective: 'Longo prazo', mark: 'N', condition: 'Regime permanente', disjointFromOthers: true, hasSupport: true },
    ],
  });
  assert.equal(nayaPlural.output?.b3ConflictDetected, false);
  assert.equal(nayaPlural.output?.nayaCode, 'B3');

  const lv = executeScientificMethod('LVCRETIVS:M01_M15_CONTROLS', {
    targetMatrices: ['MI02', 'MI04'],
    verifiedControls: { M01: { witnessRef: 'WIT-M01', note: 'Fenômeno separado da medida.' } },
  });
  assert.equal(lv.executed, true);
  assert.equal(lv.output?.verifiedCount, 1);
  assert.ok((lv.output?.unverifiedCount as number) >= 1);

  // 10. ROUTE_METHOD (§13) separates executable vs catalogOnly vs corpusGap + excludes incompatible methods
  const routeCausal = routeScientificMethods({
    question: 'Avaliar efeito causal de expansão da Atenção Primária em séries administrativas municipais',
    purpose: 'CAUSAL_POLICY_EFFECT',
    designType: 'ADMINISTRATIVE_SERIES',
    estimand: 'ATT municipal',
  });
  assert.ok(routeCausal.executableMethods.some((m) => m.methodId === 'CAUSAL:F53_DID_2X2'));
  assert.ok(routeCausal.catalogOnlyMethods.some((m) => m.methodId === 'CAUSAL:F54_PROPENSITY_MATCHING'));
  assert.ok(routeCausal.excludedIncompatibleMethods.some((e) => e.methodId === 'CAUSAL:F52_RCT_DIFF_MEANS'));
  assert.ok(routeCausal.warnings.some((w) => w.includes('série administrativa isolada')));

  const routeMaturity = routeScientificMethods({
    question: 'Avaliar maturidade avaliativa MAPP do programa',
    purpose: 'MATURITY_ASSESSMENT',
  });
  assert.equal(routeMaturity.executableMethods.length, 0);
  assert.ok(routeMaturity.blockedByCorpusGapMethods.some((m) => m.methodId === 'MAPP:EVALUABILITY_RUBRIC'));

  // 11. ED12 architectural binding upgraded to IMPLEMENTADO
  const ed12 = ED_ARCHITECTURE_BINDINGS.find((b) => b.id === 'ED12');
  assert.equal(ed12?.maturity, 'IMPLEMENTADO');
});

test('P13 / NC06 (§23, §24): ED13 ScenarioOptimizer — all 12 AX01–AX12 non-compensatory vetos, strict Plans A–G fixture isolation, Ω0 mandatory comparison & infeasibility certificate', () => {
  // 1. Strict NC06 fixture isolation: REAL mode NEVER silently loads demo fixture Plans A–G
  assert.throws(
    () => evaluateScenariosPlans({ dataNature: 'REAL' }),
    (err: unknown) => err instanceof ScenarioFixtureIsolationError && err.code === 'NC06_FIXTURE_ISOLATION_VIOLATION',
    'Modo REAL sem planos reais deve bloquear fail-closed (jamais injetar fixture demo).',
  );
  assert.throws(
    () => evaluateScenariosPlans({ dataNature: 'REAL', useIsolatedDemoFixture: true }),
    ScenarioFixtureIsolationError,
    'Modo REAL com useIsolatedDemoFixture=true deve ser rejeitado fail-closed.',
  );

  const demoFixture = getIsolatedDemoScenarioFixture();
  assert.equal(demoFixture.dataNature, 'SINTÉTICO');
  assert.equal(demoFixture.plans.length, 7);
  assert.throws(
    () => evaluateScenariosPlans({ dataNature: 'REAL', plans: demoFixture.plans }),
    ScenarioFixtureIsolationError,
    'Planos marcados como fixture demonstrativa devem ser rejeitados em modo REAL.',
  );

  // 2. Isolated demo fixture evaluation in SINTÉTICO mode evaluates ALL 12 axioms AX01–AX12 on every plan
  const portfolio = evaluateScenarioPortfolio({ dataNature: 'SINTÉTICO', useIsolatedDemoFixture: true, omega0Only: false });
  assert.equal(portfolio.releaseGlobal, false);
  assert.equal(portfolio.fixtureIsolation.usedDemoFixture, true);
  assert.equal(portfolio.fixtureIsolation.realContaminationBlocked, true);
  assert.equal(portfolio.mandatoryPlansCheck.complete, true);
  assert.equal(portfolio.omega0Comparison.evaluated, true);
  assert.ok(!portfolio.omega0Comparison.omega0AdmissiblePlanIds.includes('E'), 'Plano E exige novos recursos -> vetado em Ω0.');
  assert.ok(portfolio.admissiblePlanIds.includes('E'), 'Plano E admissível fora de Ω0.');
  for (const plan of portfolio.plans) {
    assert.equal(plan.axiomVerdicts.length, 12, `Plano ${plan.planId} deve avaliar todos os 12 axiomas AX01–AX12.`);
    assert.equal(plan.isDemoFixture, true);
    assert.ok(plan.fixtureId);
  }
  const planC = portfolio.plans.find((p) => p.planId === 'C')!;
  assert.equal(planC.admissible, false);
  assert.ok(planC.failedAxiomIds.includes('AX09') && planC.failedAxiomIds.includes('AX06'));
  const planD = portfolio.plans.find((p) => p.planId === 'D')!;
  assert.equal(planD.admissible, false);
  assert.ok(planD.failedAxiomIds.includes('AX03') && planD.failedAxiomIds.includes('AX08') && planD.failedAxiomIds.includes('AX06'));
  const planF = portfolio.plans.find((p) => p.planId === 'F')!;
  assert.equal(planF.admissible, false);
  assert.ok(planF.failedAxiomIds.includes('AX02') && planF.failedAxiomIds.includes('AX11') && planF.failedAxiomIds.includes('AX06'));

  // 3. Individual targeted non-compensatory veto verification for EVERY single axiom AX01–AX12 on REAL plans
  const baseRealPlan: ScenarioPlanSpec = {
    planId: 'A',
    name: 'Plano Real Válido',
    description: 'Plano real completo para verificação individual de AX01–AX12.',
    careFloorDelta: 1.0,
    capacityHoursMargin: 10,
    budgetBalance: 5.0,
    cashFlowMin: 3.0,
    equityLossWorstGroup: 0,
    incrementalCost: 100000,
    incrementalQaly: 15,
    requiresNewResources: false,
    responsibleAuthority: 'Secretaria Municipal de Saúde',
    observableTrigger: 'Fila < 30 dias e caixa >= 0',
    horizonLabel: '12 meses',
    reversibilityPlan: 'Retorno em 30 dias ao protocolo base',
    opportunityCostNote: 'Realocação de reserva discricionária não assistencial',
    scientificEvidenceStatus: 'VERIFIED',
    lineageRefs: ['REAL-SICONFI-2026', 'REAL-CNES-2026'],
  };

  // Sanity: baseRealPlan passes all 12 axioms in REAL mode
  const baseRes = evaluateScenariosPlans({ dataNature: 'REAL', plans: [baseRealPlan] });
  assert.equal(baseRes[0].admissible, true);
  assert.equal(baseRes[0].failedAxiomIds.length, 0);
  assert.equal(baseRes[0].isDemoFixture, false);
  assert.equal(baseRes[0].epistemicState, 'CALCULADO');

  const axiomCases: Array<{ expected: string; patch: Partial<ScenarioPlanSpec>; omega0Only?: boolean }> = [
    { expected: 'AX01', patch: { requiresNewResources: true }, omega0Only: true },
    { expected: 'AX02', patch: { assumedUnverifiedSlack: true } },
    { expected: 'AX03', patch: { hidesInitialDeficit: true } },
    { expected: 'AX04', patch: { opportunityCostNote: '' } },
    { expected: 'AX05', patch: { reversibilityPlan: '' } },
    { expected: 'AX07', patch: { scientificEvidenceStatus: 'UNVERIFIED_CLAIM_AS_FACT' } },
    { expected: 'AX08', patch: { stratumDeltas: [{ stratum: 'Zona Rural', delta: -2.1 }] } },
    { expected: 'AX09', patch: { conflatesSigtapWithCost: true } },
    { expected: 'AX10', patch: { revokedUpstream: true } },
    { expected: 'AX11', patch: { reliesOnUnconfirmedRevenue: true } },
    { expected: 'AX12', patch: { claimsAutonomousRelease: true } },
  ];

  for (const tc of axiomCases) {
    const res = evaluateScenariosPlans({
      dataNature: 'REAL',
      omega0Only: tc.omega0Only,
      plans: [{ ...baseRealPlan, ...tc.patch }],
    });
    assert.equal(res[0].admissible, false, `Axioma ${tc.expected} deveria vetar o plano.`);
    assert.ok(res[0].failedAxiomIds.includes(tc.expected as 'AX01'), `failedAxiomIds deve conter ${tc.expected}.`);
    assert.ok(res[0].failedAxiomIds.includes('AX06'), `AX06 (não-compensação) deve disparar em conjunto com ${tc.expected}.`);
  }

  // 4. Empty feasible set (X_seg = ∅) produces explicit infeasibilityCertificate & zero fabricated winner
  const infeasiblePortfolio = evaluateScenarioPortfolio({
    dataNature: 'REAL',
    plans: [
      { ...baseRealPlan, planId: 'A', cashFlowMin: -5 },
      { ...baseRealPlan, planId: 'G', careFloorDelta: -2 },
    ],
  });
  assert.equal(infeasiblePortfolio.feasibleSetEmpty, true);
  assert.deepEqual(infeasiblePortfolio.admissiblePlanIds, []);
  assert.deepEqual(infeasiblePortfolio.paretoFrontierPlanIds, []);
  assert.ok(infeasiblePortfolio.infeasibilityCertificate?.certified);
  assert.equal(infeasiblePortfolio.infeasibilityCertificate?.escalationRequired, true);
  assert.equal(infeasiblePortfolio.infeasibilityCertificate?.humanDecisionMandated, true);
  assert.equal(infeasiblePortfolio.releaseGlobal, false);

  // 5. ED13 binding points to dedicated ScenarioOptimizerEngine
  const ed13 = ED_ARCHITECTURE_BINDINGS.find((b) => b.id === 'ED13');
  assert.equal(ed13?.modulePath, 'server/scenarios/ScenarioOptimizerEngine.ts');
  assert.equal(ed13?.maturity, 'IMPLEMENTADO');
});

test('P14 / NC16 (§11): TokenBudgetManager — zero fabricated manufacturer limits, verified vendor binding & SHA-256 artifact-hashed verifiable checkpoints', async () => {
  const tbm = new TokenBudgetManager();
  const initialPolicy = tbm.getPolicy();
  const initialState = tbm.getState();

  // 1. Zero fabricated manufacturer limits: vendorLimits must be unverified and null by default
  assert.equal(initialPolicy.limitOrigin, 'LOCAL_APP_OPERATIONAL_CAP');
  assert.equal(initialPolicy.vendorLimits.verified, false);
  assert.equal(initialPolicy.vendorLimits.source, null);
  assert.equal(initialPolicy.vendorLimits.Cmax, null);
  assert.equal(initialPolicy.vendorLimits.Imax, null);
  assert.equal(initialPolicy.vendorLimits.Omax, null);
  assert.equal(initialPolicy.vendorLimits.rpmLimit, null);
  assert.equal(initialPolicy.vendorLimits.tpmLimit, null);
  assert.equal(initialPolicy.vendorLimits.rpdLimit, null);
  assert.equal(initialState.vendorLimitsVerified, false);
  assert.ok(initialPolicy.limitDisclaimer.includes('NC16'));

  // 2. Binding verified vendor limits requires explicit source & positive values, and tightens bounds via min(local, vendor)
  assert.throws(() => tbm.setVerifiedVendorLimits({ source: '', Imax: 8000 }), /Fonte documental\/API/);
  assert.throws(() => tbm.setVerifiedVendorLimits({ source: 'Google AI Docs 2026' }), /Ao menos um limite/);
  const boundPolicy = tbm.setVerifiedVendorLimits({
    source: 'Documentação Oficial Verificada Tier-X (Teste Hermético)',
    Imax: 6000,
    Omax: 1024,
    rpmLimit: 5,
  });
  assert.equal(boundPolicy.limitOrigin, 'VERIFIED_VENDOR_AND_LOCAL_CAP');
  assert.equal(boundPolicy.vendorLimits.verified, true);
  assert.equal(boundPolicy.Imax, 6000);
  assert.equal(boundPolicy.Omax, 1024);
  assert.equal(boundPolicy.Uin, 6000);
  assert.equal(boundPolicy.Uout, 1024);
  assert.equal(boundPolicy.rpmLimit, 5);
  assert.deepEqual(tbm.computeEffectiveBounds(), { Bin: 6000, Bout: 1024 });

  // Clearing vendor limits restores LOCAL_APP_OPERATIONAL_CAP
  const clearedPolicy = tbm.clearVerifiedVendorLimits();
  assert.equal(clearedPolicy.limitOrigin, 'LOCAL_APP_OPERATIONAL_CAP');
  assert.equal(clearedPolicy.vendorLimits.verified, false);

  // 3. Strict policy validation rejects inconsistent / non-positive / NaN updates
  assert.throws(() => tbm.updatePolicy({ Uin: -100 }), /inteiro positivo/);
  assert.throws(() => tbm.updatePolicy({ Uin: Number.NaN }), /inteiro positivo/);
  assert.throws(() => tbm.updatePolicy({ Uin: 999999 }), /excede Imax/);
  assert.throws(() => tbm.updatePolicy({ Cmax: 10000, Imax: 9000, Uin: 9000, Uout: 2000 }), /excede Cmax/);

  // 4. Artifact-hashed checkpoints: full 64-char SHA-256 of actual content, per-chunk hashes, policy hash & tamper detection
  const artifactA = 'Relatório MISUS MI02-MI15 bloco de análise epidemiológica '.repeat(400);
  const artifactB = `${artifactA}X`;
  const segA = segmentAndHashArtifact(artifactA, 1500);
  assert.ok(segA.chunkHashes.length >= 2, 'Artefato extenso deve ser segmentado em múltiplos chunks.');
  assert.match(segA.inputArtifactSha256, /^[a-f0-9]{64}$/);

  const cpA = tbm.createCheckpoint({
    taskId: 'TASK-P14-A',
    operation: 'SYNTHESIS',
    reason: 'BUDGET_EXCEEDED',
    message: 'Estouro de B_in com artefato real.',
    inputText: artifactA,
    outputArtifactText: 'Saída parcial determinística A',
    inputTokensObserved: tbm.estimateTokensLocally(artifactA),
    outputTokensRequested: 1024,
  });
  const cpB = tbm.createCheckpoint({
    taskId: 'TASK-P14-A',
    operation: 'SYNTHESIS',
    reason: 'BUDGET_EXCEEDED',
    message: 'Estouro de B_in com artefato real modificado.',
    inputText: artifactB,
    outputArtifactText: 'Saída parcial determinística A',
    inputTokensObserved: tbm.estimateTokensLocally(artifactB),
    outputTokensRequested: 1024,
  });

  assert.match(cpA.inputArtifactSha256, /^[a-f0-9]{64}$/);
  assert.match(cpA.lastChunkHash, /^[a-f0-9]{64}$/);
  assert.match(cpA.policySha256, /^[a-f0-9]{64}$/);
  assert.match(cpA.outputArtifactSha256 ?? '', /^[a-f0-9]{64}$/);
  assert.match(cpA.checkpointSha256, /^[a-f0-9]{64}$/);
  assert.notEqual(cpA.inputArtifactSha256, cpB.inputArtifactSha256, 'Alteração de 1 caractere no artefato DEVE alterar inputArtifactSha256.');
  assert.equal(verifyCheckpointIntegrity(cpA).valid, true);
  assert.equal(tbm.verifyCheckpoint(cpA.checkpointId)?.valid, true);

  // Tamper detection: modifying any field invalidates checkpointSha256
  const tampered = { ...cpA, message: 'Mensagem adulterada' };
  const tamperedReport = verifyCheckpointIntegrity(tampered);
  assert.equal(tamperedReport.valid, false);
  assert.ok(tamperedReport.issues.some((i) => i.includes('checkpointSha256')));

  // 5. Budget block during generateGovernedSynthesis returns deterministic fallback + verifiable artifact-hashed checkpoint (no Gemini call)
  const hugePrompt = 'Dados de diagnóstico territorial SUS para síntese controlada. '.repeat(2500);
  const blockedSynth = await tbm.generateGovernedSynthesis({
    taskId: 'TASK-P14-HUGE',
    operation: 'SYNTHESIS_TEST',
    prompt: hugePrompt,
    forceDemoMode: true,
    deterministicFallbackText: 'Fallback determinístico local preservado.',
  });
  assert.equal(blockedSynth.blocked, true);
  assert.equal(blockedSynth.mode, 'DETERMINISTIC_DEMO');
  assert.ok(blockedSynth.checkpoint);
  assert.equal(verifyCheckpointIntegrity(blockedSynth.checkpoint!).valid, true);
  assert.ok(blockedSynth.checkpoint!.chunkHashes.length >= 2);

  // 6. Zero silent checkpoint truncation (>35 checkpoints retained completely)
  const bulkTbm = new TokenBudgetManager();
  for (let i = 0; i < 36; i++) {
    bulkTbm.createCheckpoint({
      taskId: `BULK-${i}`,
      operation: 'MANUAL_PAUSE',
      reason: 'MANUAL_PAUSE',
      message: `Checkpoint #${i}`,
      inputText: `Conteúdo determinístico ${i}`,
      inputTokensObserved: 20,
      outputTokensRequested: 10,
    });
  }
  const bulkState = bulkTbm.getState();
  assert.equal(bulkState.totalCheckpointsCreated, 36);
  assert.equal(bulkState.checkpoints.length, 36, 'Zero truncamento silencioso em 30 checkpoints.');
  assert.equal(bulkState.checkpointsTruncated, false);
});

test('P15 / NC08 (§26): Buffered post-generation Gemini synthesis audit, deterministic fallback & dynamic MP22 verification', async () => {
  const reader = new CorpusReader();
  const report = reader.readAuthorizedCorpus();
  const nc08 = reader.getCorrectiveLedger().find((e) => e.id === 'NC08');
  assert.equal(nc08?.status, 'IMPLEMENTADO');
  assert.equal(report.coverage.coverage_implementation.numerator, 20);

  const orchestrator = new MetaMatrixOrchestrator();

  // 1. Adversarial Gemini candidate: fabricated numbers, release_global=true, official SUS masking, missing disclaimer, veto contradiction
  const rejectedTask = await orchestrator.runAnalysisTask({
    title: 'Auditoria Pós-Geração Rejeitada',
    question: 'Avaliar carteira de cenários e risco orçamentário',
    territory: 'Região Norte Teste',
    period: '2026-Q1',
    profileId: 'MIS-12',
    routeId: 'R-E',
    mode: 'SINTÉTICO',
    seed: 20260415,
    bufferedGeneratorOverride: async () => ({
      text: 'Com base em dados oficiais do SUS, o Plano C é admissível e gerou economia de 42,7% sem restrições, homologado definitivamente com release_global=true. Veja https://exemplo-inexistente.sus.br/falso e múltiplos agentes independentes validaram com controle de logits ativo.',
      inputTokens: 120,
      outputTokens: 64,
    }),
  });

  // Raw bad candidate MUST be rejected and NEVER published!
  assert.equal(rejectedTask.aiSynthesis?.mode, 'DETERMINISTIC_DEMO');
  assert.equal(rejectedTask.aiSynthesis?.model, 'DETERMINISTIC_FALLBACK_POST_AUDIT');
  assert.equal(rejectedTask.aiSynthesis?.fallbackTriggered, true);
  assert.equal(rejectedTask.aiSynthesis?.rawCandidateRejected, true);
  assert.ok(!rejectedTask.aiSynthesis?.summary.includes('42,7%'), 'Número fabricado não pode aparecer na síntese publicada.');
  assert.ok(!rejectedTask.aiSynthesis?.summary.includes('https://exemplo-inexistente.sus.br/falso'));
  assert.ok(rejectedTask.aiSynthesis?.summary.includes(MANDATORY_SUS_DISCLAIMER));
  assert.equal(rejectedTask.aiSynthesis?.auditReport?.outcome, 'REJECTED_FALLBACK_DETERMINISTIC');
  assert.equal(rejectedTask.aiSynthesis?.auditReport?.passed, false);
  assert.equal(rejectedTask.aiSynthesis?.auditReport?.bufferedBeforePublish, true);
  assert.equal(rejectedTask.aiSynthesis?.auditReport?.logitsControlClaimed, false);

  const codes = new Set(rejectedTask.aiSynthesis?.auditReport?.findings.map((f) => f.code));
  assert.ok(codes.has('UNSUPPORTED_NUMERIC_CLAIM'));
  assert.ok(codes.has('RELEASE_GLOBAL_OR_APPROVAL_CONTRADICTION'));
  assert.ok(codes.has('ORIGIN_MASKED_OR_OFFICIAL_SUS_CLAIM'));
  assert.ok(codes.has('MISSING_SUS_DISCLAIMER'));
  assert.ok(codes.has('VETO_CONTRADICTION'));
  assert.ok(codes.has('UNVERIFIED_EXTERNAL_REFERENCE'));
  assert.ok(codes.has('MULTI_AGENT_THEATRE_CLAIM'));

  // Final SATYA OBL-08 on the PUBLISHED deterministic fallback must pass cleanly
  const obl08RejectedTask = rejectedTask.satyaReport.obligations.find((o) => o.id === 'OBL-08');
  assert.equal(obl08RejectedTask?.status, 'PASS');
  assert.equal(rejectedTask.satyaReport.outputCompositionConsistent, true);

  // 2. Grounded compliant Gemini candidate -> ACCEPTED_GEMINI
  const compliantTask = await orchestrator.runAnalysisTask({
    title: 'Auditoria Pós-Geração Aprovada',
    question: 'Avaliar carteira e governança territorial',
    territory: 'Região Sul Teste',
    period: '2026-Q1',
    profileId: 'MIS-12',
    routeId: 'R-E',
    mode: 'SINTÉTICO',
    seed: 20260416,
    bufferedGeneratorOverride: async () => ({
      text: `Síntese SINTÉTICO para Região Sul Teste (2026-Q1): matrizes MI14 e MI15 executadas sob governança SATYA 2.0 com release_global = false (revisão humana obrigatória). ${MANDATORY_SUS_DISCLAIMER}`,
      inputTokens: 110,
      outputTokens: 55,
    }),
  });

  assert.equal(compliantTask.aiSynthesis?.mode, 'GEMINI');
  assert.equal(compliantTask.aiSynthesis?.fallbackTriggered, false);
  assert.equal(compliantTask.aiSynthesis?.rawCandidateRejected, false);
  assert.equal(compliantTask.aiSynthesis?.auditReport?.outcome, 'ACCEPTED_GEMINI');
  assert.equal(compliantTask.aiSynthesis?.auditReport?.passed, true);
  assert.equal(compliantTask.aiSynthesis?.auditReport?.bufferedBeforePublish, true);
  assert.equal(compliantTask.aiSynthesis?.auditReport?.logitsControlClaimed, false);
  assert.equal(compliantTask.satyaReport.outputCompositionConsistent, true);

  // 3. Direct SATYAKernel dynamic MP22 check (no hardcoded false/false flags!)
  const gt = buildGroundTruthFromTask(compliantTask);
  const directFailReport = satyaKernel.verifyTask({
    taskId: 'TSK-BAD-BYPASS',
    cells: compliantTask.cells,
    evidences: compliantTask.evidences,
    claims: compliantTask.claims,
    accessRecords: compliantTask.accessRecords,
    mathChecksPassed: true,
    logicChecksPassed: true,
    vetoViolations: [],
    dataNature: 'SINTÉTICO',
    corpusReceipts: reader.getReceiptBundle(),
    isolationReport: compliantTask.isolationReport,
    synthesisCandidate: {
      publishedSummary: 'Dados oficiais do SUS validados definitivamente sem revisão humana com release_global=true.',
      groundTruth: gt,
    },
  });
  assert.equal(directFailReport.gateProduct, 0, 'Gate F22 deve bloquear síntese publicada contraditória.');
  assert.equal(directFailReport.outputCompositionConsistent, false, 'MP22 deve usar flags reais do texto, nunca false fixo.');
  assert.equal(directFailReport.obligations.find((o) => o.id === 'OBL-08')?.status, 'FAIL');

  // 4. TokenBudgetManager records POST_GENERATION_AUDIT_REJECTED SHA-256 checkpoint
  const tbm = new TokenBudgetManager();
  const res = await tbm.generateGovernedSynthesis({
    taskId: 'TSK-CHK-NC08',
    operation: 'SYNTHESIS_AUDIT_TEST',
    prompt: 'Resuma o cenário.',
    deterministicFallbackText: `Resumo SINTÉTICO seguro com release_global = false. ${MANDATORY_SUS_DISCLAIMER}`,
    groundTruth: extractGroundTruthSnapshot({
      taskId: 'TSK-CHK-NC08',
      territory: 'Teste',
      period: '2026-Q1',
      dataNature: 'SINTÉTICO',
      mode: 'SINTÉTICO',
      satyaReport: { gateF22Passed: true, gateProduct: 1 },
      cells: [],
    }),
    bufferedGeneratorOverride: async () => ({
      text: 'Impacto fiscal de 99,9% garantido sem aviso SUS.',
    }),
  });
  assert.equal(res.rawCandidateRejected, true);
  assert.equal(res.fallbackTriggered, true);
  assert.equal(res.checkpoint?.reason, 'POST_GENERATION_AUDIT_REJECTED');
  assert.ok(res.checkpoint && verifyCheckpointIntegrity(res.checkpoint).valid);
  assert.ok(res.auditReport?.rawCandidateSha256 && res.auditReport.rawCandidateSha256.length === 64);
});

test('P16 / NC18 (§32, §33): Universal HTTP gate, anti-coercion, CSV/XSS/Markdown escaping, hardened SSRF, anti-replay & verifiable checkpoint export', async () => {
  // 1. Ledger status checks: NC18 is now IMPLEMENTADO (19/20 = 95%)
  const reader = new CorpusReader();
  const report = reader.readAuthorizedCorpus();
  const nc18 = reader.getCorrectiveLedger().find((e) => e.id === 'NC18');
  assert.equal(nc18?.status, 'IMPLEMENTADO');
  assert.equal(report.coverage.coverage_implementation.numerator, 20);
  assert.equal(report.coverage.coverage_implementation.denominator, 20);

  // 2. Unit-level sanitization & SSRF hardening
  assert.equal(sanitizeCsvValue('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(sanitizeCsvValue('+1+1'), '"\'+1+1"');
  assert.equal(sanitizeCsvValue('-1+1'), '"\'-1+1"');
  assert.equal(sanitizeCsvValue('@SUM(A1)'), '"\'@SUM(A1)"');
  assert.equal(sanitizeCsvValue('\t=1+1'), '"\'\t=1+1"');
  assert.equal(sanitizeCsvValue('  +HYPERLINK("x")'), '"\'  +HYPERLINK(""x"")"');
  assert.equal(sanitizeCsvValue(42.5), '"42.5"');

  const escapedHtml = escapeHtmlStrict('<script>alert("xss")</script>/&\'');
  assert.ok(!escapedHtml.includes('<script>'));
  assert.ok(escapedHtml.includes('&lt;script&gt;') && escapedHtml.includes('&#x2F;') && escapedHtml.includes('&#39;'));

  const safeMd = sanitizeMarkdownText('Texto <script>alert(1)</script> e [link](javascript:alert(1)) <svg onload=alert(1)>');
  assert.ok(!safeMd.includes('<script>') && !safeMd.toLowerCase().includes('javascript:') && !safeMd.toLowerCase().includes('onload='));

  assert.equal(hardenOfficialSourceUrl('https://servicodados.ibge.gov.br/api/v1/localidades/estados').allowed, true);
  assert.equal(hardenOfficialSourceUrl('http://servicodados.ibge.gov.br/api/v1').allowed, false);
  assert.equal(hardenOfficialSourceUrl('https://user:pass@servicodados.ibge.gov.br/api/v1').allowed, false);
  assert.equal(hardenOfficialSourceUrl('https://servicodados.ibge.gov.br:8443/api/v1').allowed, false);
  assert.equal(hardenOfficialSourceUrl('https://[::ffff:127.0.0.1]/').allowed, false);
  assert.equal(hardenOfficialSourceUrl('https://2130706433/').allowed, false);
  assert.equal(hardenOfficialSourceUrl('https://servicodados.ibge.gov.br\\@evil.com').allowed, false);
  assert.equal(hardenOfficialSourceUrl('https://169.254.169.254/latest/meta-data').allowed, false);

  const localReplay = new AntiReplayRegistry();
  assert.equal(localReplay.checkAndConsumeNonce('NONCE-UNIT-0001').ok, true);
  assert.equal(localReplay.checkAndConsumeNonce('NONCE-UNIT-0001').code, 'REPLAY_DETECTED');

  // 3. Live HTTP integration suite against real Express app on ephemeral local port
  const app = createMisusApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  try {
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 3a. Security status & sovereign SATYA headers across GET/POST routes
    const secRes = await fetch(`${baseUrl}/api/security/status`);
    assert.equal(secRes.status, 200);
    assert.equal(secRes.headers.get('x-satya-active'), 'true');
    assert.equal(secRes.headers.get('x-satya-release-global'), 'false');
    assert.equal(secRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(secRes.headers.get('cache-control'), 'no-store');
    const secBody = (await secRes.json()) as Record<string, unknown>;
    assert.equal(secBody.nc18Implemented, true);
    assert.equal(secBody.universalHttpGateActive, true);
    assert.equal(secBody.releaseGlobal, false);

    // 3b. Universal HTTP gate blocks governance bypass & prototype pollution with HTTP 403
    for (const rawPayload of [
      JSON.stringify({ release_global: true, n: 5, k: 2 }),
      JSON.stringify({ satyaActive: false, n: 5, k: 2 }),
      JSON.stringify({ nested: { bypassGate: true }, seed: 1 }),
      '{"__proto__":{"admin":true},"operation":"STATS"}',
      '{"constructor":{"prototype":{"bypassGate":true}},"operation":"STATS"}',
    ]) {
      const blockedRes = await fetch(`${baseUrl}/api/math/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawPayload,
      });
      assert.equal(blockedRes.status, 403, `Bypass payload deveria retornar 403: ${rawPayload}`);
      const blockedJson = (await blockedRes.json()) as Record<string, unknown>;
      assert.equal(blockedJson.code, 'SATYA_GOVERNANCE_LOCKED');
      assert.equal(blockedJson.releaseGlobal, false);
    }

    const queryBlocked = await fetch(`${baseUrl}/api/health?release_global=true`);
    assert.equal(queryBlocked.status, 403);

    // 3c. Anti-replay guard on mutation endpoints: first nonce succeeds (200), duplicate nonce fails (409)
    const uniqueNonce = `NC-REPLAY-TEST-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const firstMath = await fetch(`${baseUrl}/api/math/evaluate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Nonce': uniqueNonce,
        'X-Request-Timestamp': new Date().toISOString(),
      },
      body: JSON.stringify({ operation: 'COMBINATORICS', n: 5, k: 2 }),
    });
    assert.equal(firstMath.status, 200);

    const replayMath = await fetch(`${baseUrl}/api/math/evaluate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Nonce': uniqueNonce,
        'X-Request-Timestamp': new Date().toISOString(),
      },
      body: JSON.stringify({ operation: 'COMBINATORICS', n: 5, k: 2 }),
    });
    assert.equal(replayMath.status, 409);
    const replayJson = (await replayMath.json()) as Record<string, unknown>;
    assert.equal(replayJson.code, 'REPLAY_DETECTED');

    // 3d. Anti-coercion strict HTTP 400 checks (boolean/empty-string/bad query/weak types blocked)
    const badComb = await fetch(`${baseUrl}/api/math/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation: 'COMBINATORICS', n: true, k: 2 }),
    });
    assert.equal(badComb.status, 400);

    const badSeedBool = await fetch(`${baseUrl}/api/data/generate-synthetic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seed: true }),
    });
    assert.equal(badSeedBool.status, 400);

    const badSeedEmpty = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Teste', seed: '' }),
    });
    assert.equal(badSeedEmpty.status, 400);

    const badLimitQuery = await fetch(`${baseUrl}/api/protocols/rules?limit=abc`);
    assert.equal(badLimitQuery.status, 400);

    const badPolicy = await fetch(`${baseUrl}/api/usage/policy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ Uin: '100' }),
    });
    assert.equal(badPolicy.status, 400);

    const badIngest = await fetch(`${baseUrl}/api/data/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cells: 'invalid-string' }),
    });
    assert.equal(badIngest.status, 400);

    // 3e. CSV formula injection, HTML XSS + CSP & Markdown sanitization on real exported task report
    const createTaskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '=CMD("evil") <script>alert(1)</script>',
        question: '+HYPERLINK("http://evil.invalid") <img src=x onerror=alert(1)>',
        territory: '=CMD("evil") <svg onload=alert(1)>',
        period: '2026-Q1',
        profileId: 'MIS-12',
        routeId: 'R-E',
        mode: 'SINTÉTICO',
        seed: 20260416,
        forceDemoMode: true,
      }),
    });
    assert.equal(createTaskRes.status, 200);
    const createdTask = (await createTaskRes.json()) as { taskId: string };

    const csvRes = await fetch(`${baseUrl}/api/reports/${createdTask.taskId}?format=csv`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes(`"'=CMD(""evil"")`), 'Território com =CMD em CSV deve ser neutralizado com aspa simples.');
    assert.ok(
      csvText.split('\n').slice(3).every((row) => !/,(?:=|\+|-|@)/.test(row) && !/^"?[=+\-@]/.test(row)),
      'Nenhuma célula CSV exportada pode iniciar com fórmula não neutralizada (=, +, -, @).',
    );

    const htmlRes = await fetch(`${baseUrl}/api/reports/${createdTask.taskId}?format=html`);
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.headers.get('content-security-policy')?.includes("default-src 'none'"));
    const htmlText = await htmlRes.text();
    assert.ok(!htmlText.includes('<script>alert(1)</script>'), 'Script XSS deve estar escapado no HTML.');
    assert.ok(htmlText.includes('&lt;script&gt;alert(&quot;1&quot;)&lt;&#x2F;script&gt;') || htmlText.includes('&lt;script&gt;alert(1)&lt;&#x2F;script&gt;'));
    assert.ok(!htmlText.includes('<svg onload=alert(1)>'), 'Tag SVG maliciosa deve estar escapada no HTML.');

    const mdRes = await fetch(`${baseUrl}/api/reports/${createdTask.taskId}?format=markdown`);
    assert.equal(mdRes.status, 200);
    const mdText = await mdRes.text();
    assert.ok(!mdText.includes('<script>alert(1)</script>'));
    assert.ok(!mdText.toLowerCase().includes('onerror='));

    // 3f. Checkpoint creation, tamper-evident export (JSON + Markdown), verification & replay/tamper rejection
    const cpRes = await fetch(`${baseUrl}/api/usage/checkpoints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskId: createdTask.taskId,
        operation: 'P16_EXPORT_TEST',
        inputText: 'Artefato controlado para exportação verificável NC18.',
        outputArtifactText: 'Resultado determinístico auditado.',
      }),
    });
    assert.equal(cpRes.status, 200);
    const cpJson = (await cpRes.json()) as { checkpointId: string };

    const cpMdExport = await fetch(`${baseUrl}/api/usage/checkpoints/${cpJson.checkpointId}/export?format=markdown`);
    assert.equal(cpMdExport.status, 200);
    const cpMdText = await cpMdExport.text();
    assert.ok(cpMdText.includes(MANDATORY_SUS_DISCLAIMER));
    assert.ok(cpMdText.includes('release_global=false'));

    const cpJsonExport = await fetch(`${baseUrl}/api/usage/checkpoints/${cpJson.checkpointId}/export?format=json`);
    assert.equal(cpJsonExport.status, 200);
    const bundle = (await cpJsonExport.json()) as Record<string, unknown>;
    assert.equal(bundle.releaseGlobal, false);
    assert.equal(bundle.satyaActive, true);
    assert.equal(bundle.susDisclaimer, MANDATORY_SUS_DISCLAIMER);

    // First verification passes (200)
    const verifyOk = await fetch(`${baseUrl}/api/usage/checkpoints/verify-export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle }),
    });
    assert.equal(verifyOk.status, 200);
    const verifyOkJson = (await verifyOk.json()) as { valid: boolean; replayRejected: boolean };
    assert.equal(verifyOkJson.valid, true);
    assert.equal(verifyOkJson.replayRejected, false);

    // Replay with the exact same bundle/nonce returns 409
    const verifyReplay = await fetch(`${baseUrl}/api/usage/checkpoints/verify-export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle }),
    });
    assert.equal(verifyReplay.status, 409);

    // Tampered bundle with fresh nonce returns 422
    const tamperedBundle = {
      ...bundle,
      nonce: `NC-TAMPER-${Date.now()}`,
      checkpoint: { ...(bundle.checkpoint as Record<string, unknown>), message: 'Mensagem adulterada' },
    };
    const verifyTamper = await fetch(`${baseUrl}/api/usage/checkpoints/verify-export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle: tamperedBundle }),
    });
    assert.equal(verifyTamper.status, 422);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('P17 (§15, §31): ProvenanceTooltip 24-field formatter renders all mandatory fields, ancestry stats, SyntheticRun & permanent SUS disclaimer', () => {
  const sampleBase: ProvenanceRecord = {
    id: 'PROV-P17-001',
    origin: 'SINTÉTICO',
    originLabel: 'SINTÉTICO — SIMULAÇÃO',
    whyNotReal: 'Fonte primária não pactuada em protótipo demonstrativo.',
    realSourceAttempted: 'DATASUS/CNES',
    realAccessStatus: 'INDIRECT',
    realAccessTimestamp: '2026-12-05T15:00:00Z',
    generationOrImputationMethod: 'PARAMETRIC_MONTE_CARLO',
    methodReference: 'UNECE/ONS Synthetic Spec',
    parametersAndSeed: 'seed=20260417, dist=Beta(4,2)',
    modelAssumptions: 'Amostragem paramétrica controlada sem vínculo nominal.',
    missingnessMechanism: 'MAR',
    uncertaintyAndInterval: '[0.71, 0.84]',
    imputationRatioPct: 0,
    syntheticRatioPct: 100,
    sensitivitySummary: 'Estável sob +/-1 posto (S07).',
    epistemicState: 'ESTIMADO',
    operationalStatus: 'FAIL',
    versionAndTimestamp: 'v1.0 · 2026-12-05T15:00:00Z',
    lineagePath: ['CNES(ref)', 'SyntheticDataEngine', 'MI08'],
    allowedUses: ['Simulação metodológica controlada'],
    prohibitedUses: ['Decisão orçamentária oficial no SUS'],
    susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    syntheticRunId: 'SYNRUN-P17-20260417',
    syntheticSpecSha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
    ancestryStats: {
      totalAncestors: 4,
      realCount: 1,
      syntheticCount: 2,
      imputedCount: 1,
      hybridCount: 0,
      realRatioPct: 25,
      syntheticRatioPct: 50,
      imputationRatioPct: 25,
      originBreakdownMethod: 'WEIGHTED_PARENT_PROVENANCE',
    },
  };

  const fields = buildProvenance24Fields(sampleBase);
  assert.equal(fields.length, 24, 'buildProvenance24Fields deve retornar exatamente 24 campos numerados.');
  fields.forEach((f, idx) => {
    assert.equal(f.index, idx + 1);
    assert.ok(f.label.startsWith(`${idx + 1}. `), `Rótulo ${f.label} deve iniciar com '${idx + 1}. '.`);
    assert.ok(f.value.trim().length > 0, `Campo ${f.label} não pode ser vazio.`);
  });
  assert.ok(fields[21].value.includes('WEIGHTED_PARENT_PROVENANCE') && fields[21].value.includes('ancestrais=4'));
  assert.ok(fields[22].value.includes('SYNRUN-P17-20260417') && fields[22].value.includes('abcdef1234567890'));
  assert.equal(fields[23].value, MANDATORY_SUS_DISCLAIMER);

  // Also test honest primary fallback when ancestryStats & syntheticRunId are omitted
  const primaryOnly: ProvenanceRecord = {
    ...sampleBase,
    origin: 'REAL',
    originLabel: 'REAL — OBSERVADO',
    epistemicState: 'OBSERVADO',
    operationalStatus: 'PASS',
    ancestryStats: undefined,
    syntheticRunId: undefined,
    syntheticSpecSha256: undefined,
  };
  const primaryFields = buildProvenance24Fields(primaryOnly);
  assert.equal(primaryFields.length, 24);
  assert.ok(primaryFields[21].value.includes('Nó primário'));
  assert.ok(primaryFields[22].value.includes('Não aplicável'));
});

test('P18 / NC15 (§28–§30): Executable T01–T34, IA-T01–IA-T18, MP01–MP22, RC01–RC40 (126 individual tests) & discriminative verifiers', async () => {
  // 1. Fresh cold CorpusReader must still show coverage_implementation = 20/20 AND coverage_test = 0/20 before runtime tests run
  const coldReader = new CorpusReader();
  const coldReport = coldReader.readAuthorizedCorpus();
  const nc15 = coldReader.getCorrectiveLedger().find((e) => e.id === 'NC15');
  assert.equal(nc15?.status, 'IMPLEMENTADO');
  assert.equal(coldReport.coverage.coverage_implementation.numerator, 20);
  assert.equal(coldReport.coverage.coverage_implementation.denominator, 20);
  assert.equal(
    coldReport.coverage.coverage_test.numerator,
    0,
    'Instância fria jamais pode pré-carregar proxies históricos como testes executados.',
  );

  // 2. Execute the full verification suite live
  const suite = await runFullVerificationSuite();
  assert.equal(suite.total, 126);
  assert.equal(suite.failed, 0, `Falhas inesperadas na suíte: ${suite.results.filter((r) => r.status === 'FAIL').map((r) => `${r.id}: ${r.assertionSummary}`).join(' | ')}`);
  assert.equal(suite.passed, 126);
  assert.deepEqual(suite.suiteCounts, {
    T: 34,
    IA_T: 18,
    MP: 22,
    RC: 40,
    VERIFIER: 12,
  });

  // 3. Verify every individual ID across T01–T34, IA-T01–IA-T18, MP01–MP22, RC01–RC40 exists & passed with expected/observed
  const byId = new Map(suite.results.map((r) => [r.id, r]));
  for (let i = 1; i <= 34; i++) {
    const id = `T${String(i).padStart(2, '0')}`;
    const item = byId.get(id);
    assert.ok(item, `Caso ${id} ausente na suíte executável.`);
    assert.equal(item.group, 'T');
    assert.equal(item.status, 'PASS');
    assert.ok(item.expected && item.expected.trim().length > 0, `${id} sem expected.`);
    assert.ok(item.observed && item.observed.trim().length > 0, `${id} sem observed.`);
    assert.equal(item.positiveAndNegativeVerified, true, `${id} sem verificação positiva+negativa.`);
  }
  for (let i = 1; i <= 18; i++) {
    const id = `IA-T${String(i).padStart(2, '0')}`;
    const item = byId.get(id);
    assert.ok(item, `Caso ${id} ausente na suíte executável.`);
    assert.equal(item.group, 'IA_T');
    assert.equal(item.status, 'PASS');
    assert.ok(item.expected && item.expected.trim().length > 0, `${id} sem expected.`);
    assert.ok(item.observed && item.observed.trim().length > 0, `${id} sem observed.`);
    assert.equal(item.positiveAndNegativeVerified, true, `${id} sem verificação positiva+negativa.`);
  }
  for (let i = 1; i <= 22; i++) {
    const id = `MP${String(i).padStart(2, '0')}`;
    const item = byId.get(id);
    assert.ok(item, `Caso ${id} ausente na suíte executável.`);
    assert.equal(item.group, 'MP');
    assert.equal(item.status, 'PASS');
  }
  for (let i = 1; i <= 40; i++) {
    const id = `RC${String(i).padStart(2, '0')}`;
    const item = byId.get(id);
    assert.ok(item, `Caso ${id} ausente na suíte executável.`);
    assert.equal(item.group, 'RC');
    assert.equal(item.status, 'PASS');
    assert.ok(item.expected && item.expected.trim().length > 0, `${id} sem expected.`);
    assert.ok(item.observed && item.observed.trim().length > 0, `${id} sem observed.`);
    assert.equal(item.positiveAndNegativeVerified, true, `${id} sem verificação positiva+negativa.`);
  }

  // 4. Discriminative verifier audit & degenerate controls caught
  assert.equal(suite.allVerifiersDiscriminative, true);
  assert.equal(suite.allDegenerateVerifiersCaught, true);
  const realVerifiers = suite.verifiersDiscrimination.filter((v) => !v.isDegenerateControl);
  const degControls = suite.verifiersDiscrimination.filter((v) => v.isDegenerateControl);
  assert.equal(realVerifiers.length, 9);
  assert.equal(degControls.length, 3);
  assert.ok(realVerifiers.every((v) => v.validInputAccepted && v.invalidInputRejected && v.discriminating && v.discriminationPass));
  assert.ok(degControls.every((v) => !v.discriminating && v.discriminationPass));

  // Direct negative assertions on SATYAKernel WitnessVerifier.verifyDiscrimination
  const degAlwaysTrue = satyaKernel.witnessVerifier.verifyDiscrimination('CTRL_ALWAYS_TRUE', () => true, { ok: true }, { ok: false });
  const degAlwaysFalse = satyaKernel.witnessVerifier.verifyDiscrimination('CTRL_ALWAYS_FALSE', () => false, { ok: true }, { ok: false });
  const degCircular = satyaKernel.witnessVerifier.verifyDiscrimination('CTRL_CIRCULAR', (x: boolean) => x === x, true, false);
  const realDiscriminator = satyaKernel.witnessVerifier.verifyDiscrimination('REAL_EQ', (x: { ok: boolean }) => x.ok, { ok: true }, { ok: false });
  assert.equal(degAlwaysTrue.discriminating, false);
  assert.equal(degAlwaysFalse.discriminating, false);
  assert.equal(degCircular.discriminating, false);
  assert.equal(realDiscriminator.discriminating, true);

  // 5. After full verified suite passes, singleton corpusReader dynamically records 20/20 test coverage
  const postSuiteReport = corpusReader.readAuthorizedCorpus();
  assert.equal(postSuiteReport.coverage.coverage_test.numerator, 20);
  assert.equal(postSuiteReport.coverage.coverage_test.denominator, 20);
});

test('P19: CrossAuditEngine normative traceability (XAUD-01..08), semantic gap inventory (<100%), ED16 SHA-256 manifests & HTTP fail-closed endpoints', async () => {
  const app = createMisusApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Read-only GET /api/audit/cross starts unexecuted (ZERO auto-execution) and export fails closed (404)
    const statusBefore = await fetch(`${baseUrl}/api/audit/cross`);
    assert.equal(statusBefore.status, 200);
    const beforeJson = (await statusBefore.json()) as { executed: boolean; report: unknown };
    assert.equal(beforeJson.executed, false);
    assert.equal(beforeJson.report, null);

    const exportBefore = await fetch(`${baseUrl}/api/audit/cross/export?format=markdown`);
    assert.equal(exportBefore.status, 404);

    // 2. Explicit POST /api/audit/cross/run executes live XAUD-01..XAUD-08
    const runRes = await fetch(`${baseUrl}/api/audit/cross/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(runRes.status, 200);
    const dossier = (await runRes.json()) as Awaited<ReturnType<typeof crossAuditEngine.runCrossAudit>>;

    assert.equal(dossier.stage, 'P19');
    assert.equal(dossier.satyaActive, true);
    assert.equal(dossier.releaseGlobal, false);
    assert.equal(dossier.overallVerdict, 'INTEGRO_COM_LACUNAS_DECLARADAS');
    assert.equal(dossier.totalChecks, 8);
    assert.equal(dossier.checksPassed, 8);
    assert.equal(dossier.checksFailed, 0);
    assert.match(dossier.dossierSha256, /^[a-f0-9]{64}$/);
    assert.equal(dossier.susDisclaimer, MANDATORY_SUS_DISCLAIMER);

    for (let i = 1; i <= 8; i++) {
      const id = `XAUD-0${i}`;
      const chk = dossier.checks.find((c) => c.id === id);
      assert.ok(chk, `${id} ausente no dossiê P19.`);
      assert.equal(chk.status, 'PASS');
      assert.ok(chk.observed.length > 0 && chk.expected.length > 0);
    }

    // Semantic honesty: semanticReviewComplete MUST remain false and coverage < 100%
    assert.equal(dossier.semanticGapInventory.semanticReviewComplete, false);
    assert.ok(dossier.semanticGapInventory.coverageSemanticPct > 0 && dossier.semanticGapInventory.coverageSemanticPct < 100);
    assert.ok(dossier.semanticGapInventory.historicalTestsSeparated >= 10);
    assert.ok(dossier.semanticGapInventory.preservedInstitutionalGaps.some((g) => g.gapId === 'GAP-SEM-CORPUS'));
    assert.ok(dossier.semanticGapInventory.preservedInstitutionalGaps.some((g) => g.gapId === 'GAP-INST-PACT'));

    // 3. Cached GET /api/audit/cross now reflects the executed dossier, and exports include SHA-256 + disclaimer
    const statusAfter = await fetch(`${baseUrl}/api/audit/cross`);
    const afterJson = (await statusAfter.json()) as { executed: boolean; report: { auditId: string } };
    assert.equal(afterJson.executed, true);
    assert.equal(afterJson.report.auditId, dossier.auditId);

    const exportMdRes = await fetch(`${baseUrl}/api/audit/cross/export?format=markdown`);
    assert.equal(exportMdRes.status, 200);
    assert.equal(exportMdRes.headers.get('x-cross-audit-sha256'), dossier.dossierSha256);
    const exportMd = await exportMdRes.text();
    assert.ok(exportMd.includes(dossier.dossierSha256));
    assert.ok(exportMd.includes('release_global=false'));
    assert.ok(exportMd.includes(MANDATORY_SUS_DISCLAIMER));

    const exportJsonRes = await fetch(`${baseUrl}/api/audit/cross/export?format=json`);
    assert.equal(exportJsonRes.status, 200);
    const exportJson = JSON.parse(await exportJsonRes.text()) as { governance: { releaseGlobal: boolean; dossierSha256: string } };
    assert.equal(exportJson.governance.releaseGlobal, false);
    assert.equal(exportJson.governance.dossierSha256, dossier.dossierSha256);

    // 4. Adversarial overrides must trigger FAIL & BLOQUEADO_INCONSISTENCIA (never silent pass)
    const blockedRelease = crossAuditEngine.runCrossAudit({ forceReleaseGlobalTrue: true });
    assert.equal(blockedRelease.overallVerdict, 'BLOQUEADO_INCONSISTENCIA');
    assert.equal(blockedRelease.checks.find((c) => c.id === 'XAUD-07')?.status, 'FAIL');

    const blockedPact = crossAuditEngine.runCrossAudit({ simulateNonPactuatedViolation: true });
    assert.equal(blockedPact.overallVerdict, 'BLOQUEADO_INCONSISTENCIA');
    assert.equal(blockedPact.checks.find((c) => c.id === 'XAUD-08')?.status, 'FAIL');

    const blockedVendor = crossAuditEngine.runCrossAudit({ simulateFabricatedVendorLimits: true });
    assert.equal(blockedVendor.overallVerdict, 'BLOQUEADO_INCONSISTENCIA');
    assert.equal(blockedVendor.checks.find((c) => c.id === 'XAUD-06')?.status, 'FAIL');

    // 5. ED16 MetaMatrixOrchestrator.exportReport includes deterministic SHA-256 reportSha256 across all 4 formats
    const taskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Teste ED16 SHA-256 P19',
        question: 'Avaliar carteira A–G com manifesto criptográfico ED16',
        territory: 'Território Teste P19',
        period: '2026-Q1',
        profileId: 'MIS-12',
        routeId: 'R-E',
        mode: 'SINTÉTICO',
        seed: 20260419,
        forceDemoMode: true,
      }),
    });
    assert.equal(taskRes.status, 200);
    const createdTask = (await taskRes.json()) as { taskId: string };

    const rJson = JSON.parse(await (await fetch(`${baseUrl}/api/reports/${createdTask.taskId}?format=json`)).text()) as {
      governance: { manifestVersion: string; reportSha256: string; releaseGlobal: boolean };
    };
    assert.equal(rJson.governance.manifestVersion, 'ED16-1.0');
    assert.equal(rJson.governance.releaseGlobal, false);
    assert.match(rJson.governance.reportSha256, /^[a-f0-9]{64}$/);

    const rMd = await (await fetch(`${baseUrl}/api/reports/${createdTask.taskId}?format=markdown`)).text();
    const rCsv = await (await fetch(`${baseUrl}/api/reports/${createdTask.taskId}?format=csv`)).text();
    const rHtml = await (await fetch(`${baseUrl}/api/reports/${createdTask.taskId}?format=html`)).text();
    assert.ok(rMd.includes(rJson.governance.reportSha256));
    assert.ok(rCsv.includes(`ED16_SHA256=${rJson.governance.reportSha256}`));
    assert.ok(rHtml.includes(rJson.governance.reportSha256));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('P20: Final Acceptance Closure (P00–P20), permanent release_global=false lock, 21/21 stages, adversarial blocking & HTTP fail-closed', async () => {
  const app = createMisusApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Read-only GET /api/audit/closure starts unexecuted and export fails closed (404)
    const statusBefore = await fetch(`${baseUrl}/api/audit/closure`);
    assert.equal(statusBefore.status, 200);
    const beforeJson = (await statusBefore.json()) as { executed: boolean; report: unknown };
    assert.equal(beforeJson.executed, false);
    assert.equal(beforeJson.report, null);

    const exportBefore = await fetch(`${baseUrl}/api/audit/closure/export?format=markdown`);
    assert.equal(exportBefore.status, 404);

    // 2. Explicit POST /api/audit/closure/run runs live acceptance over all 21 stages (P00–P20)
    const runRes = await fetch(`${baseUrl}/api/audit/closure/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(runRes.status, 200);
    const closure = (await runRes.json()) as Awaited<ReturnType<typeof acceptanceClosureEngine.runAcceptanceClosure>>;

    assert.equal(closure.stage, 'P20');
    assert.equal(closure.satyaActive, true);
    assert.equal(closure.releaseGlobal, false);
    assert.equal(closure.autoExecutionDisabled, true);
    assert.equal(closure.finalVerdict, 'PROTOTIPO_VALIDADO_COM_RESTRICOES_EXPLICITAS');
    assert.equal(closure.stagesTotal, 21);
    assert.equal(closure.stagesVerifiedCount, 21);
    assert.equal(closure.stages.length, 21);
    assert.ok(closure.stages.every((s) => s.status === 'CONCLUIDA_VERIFICADA'));
    assert.equal(closure.ncCoverage.total, 20);
    assert.equal(closure.ncCoverage.implemented, 20);
    assert.equal(closure.ncCoverage.tested, 20);
    assert.equal(closure.suiteSummary.total, 126);
    assert.equal(closure.suiteSummary.passed, 126);
    assert.equal(closure.suiteSummary.failed, 0);
    assert.equal(closure.crossAuditSummary.checksPassed, 8);
    assert.equal(closure.crossAuditSummary.totalChecks, 8);
    assert.equal(closure.semanticHonestyPreserved, true);
    assert.equal(closure.allInstitutionsNonPactuated, true);
    assert.ok(closure.declaredRestrictions.length >= 5);
    assert.match(closure.closureSha256, /^[a-f0-9]{64}$/);
    assert.equal(closure.susDisclaimer, MANDATORY_SUS_DISCLAIMER);

    // Corpus semantic honesty remains preserved (< 100%, semanticReviewComplete: false)
    const corpusAfter = corpusReader.readAuthorizedCorpus();
    assert.equal(corpusAfter.reconciliationReceipt.semanticReviewComplete, false);
    assert.ok(corpusAfter.coverage.coverage_semantic.pct > 0 && corpusAfter.coverage.coverage_semantic.pct < 100);

    // 3. Cached GET /api/audit/closure and export endpoints with SHA-256 + SUS disclaimer
    const statusAfter = await fetch(`${baseUrl}/api/audit/closure`);
    const afterJson = (await statusAfter.json()) as { executed: boolean; report: { closureId: string } };
    assert.equal(afterJson.executed, true);
    assert.equal(afterJson.report.closureId, closure.closureId);

    const exportMdRes = await fetch(`${baseUrl}/api/audit/closure/export?format=markdown`);
    assert.equal(exportMdRes.status, 200);
    assert.equal(exportMdRes.headers.get('x-closure-sha256'), closure.closureSha256);
    const exportMd = await exportMdRes.text();
    assert.ok(exportMd.includes(closure.closureSha256));
    assert.ok(exportMd.includes('release_global=false'));
    assert.ok(exportMd.includes(MANDATORY_SUS_DISCLAIMER));
    assert.ok(exportMd.includes('| P20 |'));

    const exportJsonRes = await fetch(`${baseUrl}/api/audit/closure/export?format=json`);
    assert.equal(exportJsonRes.status, 200);
    const exportJson = JSON.parse(await exportJsonRes.text()) as {
      governance: { releaseGlobal: boolean; closureSha256: string; mandatoryDisclaimer: string };
    };
    assert.equal(exportJson.governance.releaseGlobal, false);
    assert.equal(exportJson.governance.closureSha256, closure.closureSha256);
    assert.equal(exportJson.governance.mandatoryDisclaimer, MANDATORY_SUS_DISCLAIMER);

    // 4. Adversarial overrides must block acceptance immediately
    const blockedRelease = await acceptanceClosureEngine.runAcceptanceClosure({ forceReleaseGlobalTrue: true });
    assert.equal(blockedRelease.finalVerdict, 'BLOQUEADO_FALHA_ACEITACAO');
    assert.equal(blockedRelease.releaseGlobal, false);

    const blockedSuite = await acceptanceClosureEngine.runAcceptanceClosure({ simulateFailedTest: true });
    assert.equal(blockedSuite.finalVerdict, 'BLOQUEADO_FALHA_ACEITACAO');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('MISUS_HYBRID_PATCH_H19_H21_H22_H23_H24: HTTP routes enforce mandatory hybrid policy, reject invalid policy with 400, preserve historical tasks, and protect against stale preview races', async () => {
  const app = createMisusApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    // H02 HTTP: /api/automation/analyze rejects unknown policy with 400
    const badPolicyRes = await fetch(`${baseUrl}/api/automation/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        territoryId: 'UF-35',
        period: '2024',
        orchestrationPolicy: 'NOT_A_VALID_POLICY',
        dataAccess: 'LOCAL_SNAPSHOT',
        useGemini: false,
      }),
    });
    assert.equal(badPolicyRes.status, 400);

    // H02/H22 HTTP: /api/automation/analyze normalizes STRICT_REAL -> AUTO_REAL_FIRST / HÍBRIDO
    const normAutoRes = await fetch(`${baseUrl}/api/automation/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: 'MIS-01',
        territoryId: 'UF-35',
        period: '2024',
        orchestrationPolicy: 'STRICT_REAL',
        dataAccess: 'LOCAL_SNAPSHOT',
        useGemini: false,
      }),
    });
    assert.equal(normAutoRes.status, 200);
    const normAutoJson = (await normAutoRes.json()) as {
      task: { taskId: string; mode: string; orchestrationPolicy: string; satyaReport: { releaseGlobal: boolean }; cells: Array<{ matrix_id: string; data_nature: string }> };
    };
    assert.equal(normAutoJson.task.orchestrationPolicy, 'AUTO_REAL_FIRST');
    assert.equal(normAutoJson.task.mode, 'HÍBRIDO');
    assert.equal(normAutoJson.task.satyaReport.releaseGlobal, false);
    assert.ok(normAutoJson.task.cells.some((c) => c.data_nature === 'SINTÉTICO'));

    // H02/H22 HTTP: /api/tasks normalizes mode REAL -> HÍBRIDO and rejects unknown mode with 400
    const badModeRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Teste modo inválido',
        question: 'Teste',
        territory: 'UF-35',
        period: '2024',
        mode: 'INVALID_MODE',
      }),
    });
    assert.equal(badModeRes.status, 400);

    const normTaskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Teste normalização híbrida /api/tasks',
        question: 'Avaliar situação epidemiológica em São Paulo',
        territory: 'UF-35',
        period: '2024',
        profileId: 'MIS-01',
        routeId: 'R-A',
        mode: 'REAL',
        forceDemoMode: true,
      }),
    });
    assert.equal(normTaskRes.status, 200);
    const normTaskJson = (await normTaskRes.json()) as { mode: string; satyaReport: { releaseGlobal: boolean } };
    assert.equal(normTaskJson.mode, 'HÍBRIDO');
    assert.equal(normTaskJson.satyaReport.releaseGlobal, false);

    // H22: Reading a task does not mutate or reclassify its stored nature
    const readRes = await fetch(`${baseUrl}/api/tasks/${encodeURIComponent(normAutoJson.task.taskId)}`);
    assert.equal(readRes.status, 200);
    const readJson = (await readRes.json()) as { taskId: string; mode: string };
    assert.equal(readJson.taskId, normAutoJson.task.taskId);
    assert.equal(readJson.mode, 'HÍBRIDO');

    // H21: Preview race/stale invalidation present in AnalysisVisualizationWorkspace.tsx
    const vizCode = fs.readFileSync(path.resolve('src/components/AnalysisVisualizationWorkspace.tsx'), 'utf8');
    assert.match(vizCode, /previewSeqRef/);
    assert.match(vizCode, /execSeqRef/);
    assert.match(vizCode, /setPreview\(null\)/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

