/**
 * MISUS — SATYA IA / SATYA 2.0 Sovereign Algorithmic Kernel (§04)
 * Non-disableable backend governance kernel implementing:
 * SATYAKernel, PolicyRegistry, TaskController, ObligationCompiler, SemanticValidator,
 * EvidenceValidator (Adm(e,c)), MathematicalValidator, LogicalValidator, WitnessVerifier,
 * RefutationEngine, VerificationGate (F22), ReleaseGate (release_global=false),
 * RevocationEngine (F23 versioned DAG BFS/DFS), AuditEngine (Auditoria A–L),
 * plus Verifier Discrimination Check (MP21) and Output Composition Guard (MP22).
 */
import crypto from 'node:crypto';
import type {
  AccessRecord,
  AdmissibilityEvaluation,
  AdmissibilityFactorKey,
  AdmissibilityFactorResult,
  AuditAxisResult,
  ClaimCategory,
  ClaimRecord,
  CorpusReceiptBundle,
  DataNature,
  DependencyEdge,
  DependencyGraph,
  DependencyNode,
  DependencyNodeType,
  EpistemicState,
  EvidenceRecord,
  MISUSDataCell,
  ModeIsolationReport,
  NAJustification,
  ObligationRecord,
  ObligationWitness,
  OperationalStatus,
  RevalidationQueueItem,
  RevocationLedgerEntry,
  RiskLevel,
  SATYAOperationalStatus,
  SATYATaskContract,
  SATYATaskMode,
  SATYAVerificationReport,
  SupportEvaluation,
  SynthesisAuditReport,
  SynthesisGroundTruthSnapshot,
  TaskRevocationState,
  TernaryValue,
} from '../../shared/contracts/misus.ts';
import { auditGeneratedSynthesis } from '../ai/SynthesisAuditor.ts';
import {
  ANALYSIS_INTENT_STATES,
  CLAIM_AUXILIARY_TYPES,
  CLAIM_CATEGORIES,
  COMPARABILITY_STATES,
  CONSISTENCY_STATES,
  CORROBORATION_STATES,
  COVERAGE_STATES,
  DEPENDENCY_NODE_TYPES,
  ENGINEERING_MATURITY_STATES,
  EPISTEMIC_STATES,
  EXECUTION_PROFILES,
  FALSIFIABILITY_STATES,
  INFORMATION_ORIGINS,
  MATHEMATICAL_STATES,
  OPERATIONAL_STATUSES,
  RISK_LEVELS,
  SATYA_OPERATIONAL_STATUSES,
  SATYA_SOURCE_ACCESS_STATES,
  SATYA_TASK_MODES,
  SEMANTIC_STATES,
  validateClaimRecord,
  validateMISUSDataCell,
  validateSATYATaskContract,
  VERIFICATION_OUTCOMES,
  WORKFLOW_PHASES,
} from '../../shared/contracts/misus.ts';

export class PolicyRegistry {
  public readonly satyaActive = true as const;
  public readonly releaseGlobal = false as const;
  public readonly kernelVersion = 'SATYA-IA/2.0-MISUS-KERNEL-1.2';
  public readonly allowedEpistemicStates = EPISTEMIC_STATES;
  public readonly allowedSATYAOperationalStatuses = SATYA_OPERATIONAL_STATUSES;
  public readonly allowedVerificationOutcomes = VERIFICATION_OUTCOMES;
  public readonly allowedOperationalStatuses = OPERATIONAL_STATUSES;
  public readonly allowedSourceAccessStates = SATYA_SOURCE_ACCESS_STATES;
  public readonly allowedFalsifiabilityStates = FALSIFIABILITY_STATES;
  public readonly allowedCorroborationStates = CORROBORATION_STATES;
  public readonly allowedCoverageStates = COVERAGE_STATES;
  public readonly allowedConsistencyStates = CONSISTENCY_STATES;
  public readonly allowedComparabilityStates = COMPARABILITY_STATES;
  public readonly allowedSemanticStates = SEMANTIC_STATES;
  public readonly allowedMathematicalStates = MATHEMATICAL_STATES;
  public readonly allowedAnalysisIntentStates = ANALYSIS_INTENT_STATES;
  public readonly allowedRiskLevels = RISK_LEVELS;
  public readonly allowedInformationOrigins = INFORMATION_ORIGINS;
  public readonly allowedClaimCategories = CLAIM_CATEGORIES;
  public readonly allowedClaimAuxiliaryTypes = CLAIM_AUXILIARY_TYPES;
  public readonly allowedTaskModes = SATYA_TASK_MODES;
  public readonly allowedExecutionProfiles = EXECUTION_PROFILES;
  public readonly allowedWorkflowPhases = WORKFLOW_PHASES;
  public readonly allowedEngineeringMaturityStates = ENGINEERING_MATURITY_STATES;
  public readonly nonCompensatoryVetoEnforced = true as const;

  public assertInvariant(): void {
    if (!this.satyaActive || this.releaseGlobal !== false) {
      throw new Error('Violação crítica do kernel SATYA: tentativa de desativar governança ou liberar release_global.');
    }
  }
}

export class TaskController {
  public validateTaskInput(input: { question?: string; territory?: string; period?: string }): {
    valid: boolean;
    issues: string[];
  } {
    const issues: string[] = [];
    if (!input.question || input.question.trim().length < 5) {
      issues.push('Pergunta institucional mínima obrigatória (>= 5 caracteres).');
    }
    if (!input.territory || input.territory.trim().length < 2) {
      issues.push('Recorte territorial obrigatório.');
    }
    if (!input.period || input.period.trim().length < 4) {
      issues.push('Período de referência obrigatório.');
    }
    return { valid: issues.length === 0, issues };
  }

  /**
   * Builds and validates a canonical SATYA §02 / MISUS-DATA §1.2 task contract:
   * T = (Q, D, C, Γ, E, M, O, V, P, A, σ). Unknown values remain null (never coerced to 0).
   */
  public buildAndValidateTaskContract(params: {
    taskId: string;
    question: string;
    territory: string;
    period: string;
    profileId: string;
    routeId: string;
    targetMatrices: string[];
    policyVersion: string;
    corpusSnapshotHash: string | null;
    mode?: SATYATaskMode;
    risk?: RiskLevel;
    claimCategory?: ClaimCategory;
    idempotencyKey?: string;
  }): { contract: SATYATaskContract; valid: boolean; issues: string[] } {
    const now = new Date().toISOString();
    const risk: RiskLevel = params.risk ?? 'HIGH';
    const mode: SATYATaskMode = params.mode ?? (risk === 'HIGH' || risk === 'CRITICAL' ? 'CRÍTICO' : 'PADRÃO');
    const paramHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          q: params.question,
          t: params.territory,
          p: params.period,
          prof: params.profileId,
          route: params.routeId,
          matrices: params.targetMatrices,
        }),
      )
      .digest('hex');

    const contract: SATYATaskContract = {
      task_id: params.taskId,
      version: 1,
      idempotency_key: params.idempotencyKey ?? `IDEM-${paramHash.slice(0, 16)}`,
      question_literal: params.question.trim(),
      auxiliary_questions: [],
      purpose: `Análise metamatricial MISUS (${params.profileId} / ${params.routeId}) em protótipo computacional controlado`,
      consumer: 'Pesquisador / Analista de Gestão do SUS (protótipo sem certificação oficial)',
      decision_scope: 'Suporte analítico provisório — release_global=false, vedado uso decisório oficial sem validação humana',
      expected_output: 'Estrutura tipada de resultados condicionados, memória de cálculo, trilha de proveniência e auditoria SATYA A–L',
      exclusions: [
        'Não substitui parecer oficial CONITEC, Ministério da Saúde, SES, SMS ou órgãos de controle',
        'Não autoriza liberação clínica, orçamentária ou financeira automática',
      ],
      object_identity: `Recorte ${params.territory} · Matrizes [${params.targetMatrices.join(', ')}]`,
      domain: 'Sistema Único de Saúde (SUS) — Protótipo MISUS',
      population: null,
      universe: null,
      grain: `território×período (${params.territory} / ${params.period})`,
      territory: params.territory,
      territory_version: null,
      period_start: params.period,
      period_end: null,
      time_basis: 'Competência declarada pelo solicitante',
      estimand: `Avaliação analítica sob perfil ${params.profileId} e rota ${params.routeId}`,
      comparators: ['Cenário base / Ω0 sem recursos novos'],
      outcomes: ['Admissibilidade não-compensatória (AX01–AX12)', 'Indicadores e verificação SATYA F22'],
      claim_category: params.claimCategory ?? 'METODOLÓGICO',
      mode,
      risk,
      execution_profile: 'CONTROLADO',
      permissions: ['INSPEÇÃO_LOCAL', 'CÁLCULO_LOCAL', 'SIMULAÇÃO_ROTULADA'],
      custodian: null,
      review_required: risk === 'HIGH' || risk === 'CRITICAL',
      criteria: ['Gate F22 = 1', 'Taxonomia fechada SATYA §03', 'Vetos não compensatórios AX01–AX12'],
      tolerances: null,
      stop_rule: 'Bloquear ramo dependente em qualquer falha de domínio, acesso, hash ou veto material (fail-closed).',
      premises_gamma: [
        {
          id: 'GAMMA-01',
          text: 'Operação executada em protótipo local sob release_global=false.',
          addedByExecutor: true,
          justification: 'Imposição constitucional de governança SATYA IA / §00.',
        },
      ],
      required_sources: ['Fontes públicas oficiais candidatas quando acessíveis; fallback sintético apenas se explicitamente autorizado'],
      required_methods: ['SATYA F22/F23', 'MathematicalKernel', 'MISUS-DATA'],
      allowed_actions: ['GERAR_RELATÓRIO_PROVISÓRIO', 'EXPORTAR_COM_PROVENIÊNCIA'],
      policy_version: params.policyVersion,
      snapshot_sigma: {
        snapshot_id: `SNAP-${params.taskId}-${paramHash.slice(0, 10)}`,
        policy_version: params.policyVersion,
        corpus_snapshot_hash: params.corpusSnapshotHash,
        code_version: params.policyVersion,
        parameters_hash: paramHash,
        created_at: now,
      },
      workflow_phase: 'REGISTERED',
      satya_operational_status: 'NÃO_PROCESSADO',
    };

    const check = validateSATYATaskContract(contract);
    return {
      contract,
      valid: check.valid,
      issues: check.issues.map((i) => `[${i.field}] ${i.code}: ${i.message}`),
    };
  }
}

export class ObligationCompiler {
  public compileBaseObligations(context: {
    taskId: string;
    corpusReceipts: CorpusReceiptBundle | null;
    cells: MISUSDataCell[];
    evidences: EvidenceRecord[];
    claims: ClaimRecord[];
    supportEvaluations: SupportEvaluation[];
    mathChecksPassed: boolean;
    logicChecksPassed: boolean;
    hasSyntheticOrImputed: boolean;
    allNonRealMarked: boolean;
    vetoViolations: string[];
  }): ObligationRecord[] {
    const now = new Date().toISOString();
    const mkWitness = (id: string, artifactRef: string, contentSummary: string, scope: string): ObligationWitness => ({
      witnessId: `WIT-${context.taskId}-${id}-v1`,
      targetId: id,
      version: 1,
      artifactRef,
      contentSummary,
      scope,
      verifiedAt: now,
      isStale: false,
    });

    const cr = context.corpusReceipts;
    let corpusStatus: OperationalStatus = 'INSUFFICIENT';
    let corpusResult: TernaryValue = '⊥';
    let corpusWitness = 'Recibos versionados do corpus (Fase 1 e Fase 2) ausentes.';
    let corpusRefutation = 'Sem recibo verificado do corpus normativo nesta sessão.';
    let corpusArtifact = '';

    if (!cr || !cr.ingestionReceipt) {
      corpusStatus = 'INSUFFICIENT';
      corpusResult = '⊥';
      corpusWitness = 'Corpus normativo não ingerido nesta sessão (Fase 1 ausente).';
      corpusRefutation = 'Falha fechada (NC02): nenhuma tarefa pode assumir hasCorpusRead=true sem recibo de ingestão.';
    } else if (
      !cr.ingestionReceipt.allExpectedFilesPresent ||
      !cr.ingestionReceipt.allExpectedHashesMatched ||
      !cr.ingestionReceipt.allUtf8Valid ||
      cr.ingestionReceipt.anyTruncatedOrCorrupted
    ) {
      corpusStatus = 'FAIL';
      corpusResult = 0;
      corpusWitness = `Recibo Fase 1 (${cr.ingestionReceipt.receiptId}) reprovado: ${cr.blockingReasons.join(' | ')}`;
      corpusRefutation = 'Integridade SHA-256 ou UTF-8 do corpus violada.';
      corpusArtifact = cr.ingestionReceipt.receiptId;
    } else if (
      !cr.reconciliationReceipt ||
      cr.reconciliationReceipt.basedOnIngestionReceiptId !== cr.ingestionReceipt.receiptId ||
      cr.reconciliationReceipt.corpusSnapshotHash !== cr.ingestionReceipt.corpusSnapshotHash
    ) {
      corpusStatus = 'INSUFFICIENT';
      corpusResult = '⊥';
      corpusWitness = `Recibo Fase 2 ausente ou dessincronizado com ${cr.ingestionReceipt.receiptId}.`;
      corpusRefutation = 'Reconciliação normativa Fase 2 pendente ou desatualizada.';
      corpusArtifact = cr.ingestionReceipt.receiptId;
    } else if (cr.reconciliationReceipt.anchorsMissing.length > 0) {
      corpusStatus = 'INSUFFICIENT';
      corpusResult = '⊥';
      corpusWitness = `Recibo Fase 2 (${cr.reconciliationReceipt.receiptId}) com âncoras ausentes: ${cr.reconciliationReceipt.anchorsMissing.join(', ')}.`;
      corpusRefutation = 'Âncoras normativas obrigatórias ausentes nos protocolos locais.';
      corpusArtifact = cr.reconciliationReceipt.receiptId;
    } else if (cr.verifiedForGovernance) {
      corpusStatus = 'PASS';
      corpusResult = 1;
      const cov = cr.reconciliationReceipt.coverage;
      corpusWitness = `Fase 1=${cr.ingestionReceipt.receiptId} | Fase 2=${cr.reconciliationReceipt.receiptId} | snapshot=${cr.ingestionReceipt.corpusSnapshotHash.slice(0, 16)} | bytes=${cov.coverage_bytes.pct}% | índice=${cov.coverage_index.pct}% | semântica_âncoras=${cov.coverage_semantic.pct}%.`;
      corpusRefutation = 'Hashes SHA-256 dos 5 arquivos conferidos contra §02 e recibos Fase 1/Fase 2 sincronizados.';
      corpusArtifact = `${cr.ingestionReceipt.receiptId}+${cr.reconciliationReceipt.receiptId}`;
    }

    const cellsAllValid = context.cells.every((c) => validateMISUSDataCell(c).valid);
    const claimsUnsupported = context.supportEvaluations.filter((s) => !s.supported);
    const hasRevokedClaims = context.claims.some((cl) => cl.revoked);
    const evidenceStatus: OperationalStatus =
      context.claims.length === 0
        ? 'INSUFFICIENT'
        : claimsUnsupported.length === 0 && !hasRevokedClaims
          ? 'PASS'
          : 'FAIL';
    const evidenceResult: TernaryValue =
      context.claims.length === 0 ? '⊥' : evidenceStatus === 'PASS' ? 1 : 0;

    const nonRealApplicable: TernaryValue = context.hasSyntheticOrImputed ? 1 : 0;
    const nonRealNaJustification: NAJustification | null = !context.hasSyntheticOrImputed
      ? {
          targetId: 'OBL-05',
          version: 1,
          reason: 'Nenhuma célula sintética, imputada ou híbrida presente no conjunto da tarefa.',
          ruleBasis: 'SATYA §15 F22 (a_r=0 com justificativa verificada J_r)',
          verifierRef: `ObligationCompiler:${context.taskId}:nonRealCount=0`,
        }
      : null;

    const obligations: ObligationRecord[] = [
      {
        id: 'OBL-00',
        version: 1,
        domain: 'GOVERNANCE',
        description: 'Integridade criptográfica (SHA-256 §02) e recibos versionados Fase 1/Fase 2 do corpus normativo (NC02).',
        status: corpusStatus,
        applicability: 1,
        resultValue: corpusResult,
        witness: corpusWitness,
        witnessRecord: corpusArtifact
          ? mkWitness('OBL-00', corpusArtifact, corpusWitness, 'corpus_normativo_5_arquivos')
          : null,
        refutationAttempted: true,
        refutationResult: corpusRefutation,
        epistemicState: corpusStatus === 'PASS' ? 'CALCULADO' : 'INSUFICIENTE',
      },
      {
        id: 'OBL-01',
        version: 1,
        domain: 'GOVERNANCE',
        description: 'Taxonomia fechada SATYA §03 e validação runtime de todas as células MISUSDataCell.',
        status: cellsAllValid ? 'PASS' : 'FAIL',
        applicability: 1,
        resultValue: cellsAllValid ? 1 : 0,
        witness: `${context.cells.length} células validadas contra esquema fechado e 3 máscaras §3.3.`,
        witnessRecord: mkWitness(
          'OBL-01',
          `SemanticValidator:${context.taskId}:cells=${context.cells.length}`,
          `${context.cells.length} células validadas (valid=${String(cellsAllValid)}).`,
          'taxonomia_fechada_e_esquema',
        ),
        refutationAttempted: true,
        refutationResult: cellsAllValid
          ? 'Nenhuma célula apresentou estado fora da taxonomia, violação de máscara ou dado não-real rotulado como OBSERVADO.'
          : 'Encontradas violações de esquema/taxonomia nas células.',
        epistemicState: 'CALCULADO',
      },
      {
        id: 'OBL-02',
        version: 1,
        domain: 'EVIDENCE',
        description: 'Admissibilidade Adm(e,c) em 8 fatores e suporte Support(E_c,c) para cada afirmação (NC04).',
        status: evidenceStatus,
        applicability: 1,
        resultValue: evidenceResult,
        witness:
          claimsUnsupported.length === 0 && context.claims.length > 0
            ? `${context.claims.length}/${context.claims.length} claims sustentadas por Adm(e,c)=1 (8 fatores) e Support(E_c,c)=1.`
            : `Claims sem suporte admissível: ${claimsUnsupported.map((s) => `${s.claimId} (${s.reason})`).join('; ') || 'nenhuma claim registrada'}.`,
        witnessRecord:
          context.claims.length > 0
            ? mkWitness(
                'OBL-02',
                `EvidenceValidator:${context.taskId}:claims=${context.claims.length}:evidences=${context.evidences.length}`,
                `${context.claims.length - claimsUnsupported.length}/${context.claims.length} claims sustentadas por Adm(e,c) 8 fatores.`,
                'admissibilidade_8_fatores_e_suporte',
              )
            : null,
        refutationAttempted: true,
        refutationResult:
          claimsUnsupported.length > 0 || hasRevokedClaims
            ? 'Encontradas claims sem evidência admissível pelos 8 fatores ou revogadas na cadeia.'
            : 'Todas as claims possuem evidências aprovadas nos 8 fatores de Adm(e,c) e Support(E_c,c)=1.',
        epistemicState: context.claims.length > 0 ? 'CALCULADO' : 'INSUFICIENTE',
      },
      {
        id: 'OBL-03',
        version: 1,
        domain: 'MATH',
        description: 'Reconciliação matemática exata, integridade de domínios (sem divisão por zero), contratos e unidades.',
        status: context.mathChecksPassed ? 'PASS' : 'FAIL',
        applicability: 1,
        resultValue: context.mathChecksPassed ? 1 : 0,
        witness: 'MathematicalKernel, SemanticValidator e validação contratual verificaram domínios e determinantes.',
        witnessRecord: mkWitness(
          'OBL-03',
          `MathematicalValidator:${context.taskId}:passed=${String(context.mathChecksPassed)}`,
          `Verificação matemática e contratual = ${String(context.mathChecksPassed)}.`,
          'matematica_e_contratos',
        ),
        refutationAttempted: true,
        refutationResult: context.mathChecksPassed
          ? 'Nenhuma violação de domínio ou inconsistência aritmética detectada.'
          : 'Falha aritmética, semântica ou contratual detectada.',
        epistemicState: 'CALCULADO',
      },
      {
        id: 'OBL-04',
        version: 1,
        domain: 'LOGIC',
        description: 'Preservação de lógica ternária {1, 0, ⊥} e perspectiva NAYA B1–B7 sem colapsar ausências em zero.',
        status: context.logicChecksPassed ? 'PASS' : 'FAIL',
        applicability: 1,
        resultValue: context.logicChecksPassed ? 1 : 0,
        witness: 'Nulos/ausentes preservados como ⊥; contradições explícitas não compensadas.',
        witnessRecord: mkWitness(
          'OBL-04',
          `LogicalValidator:${context.taskId}:passed=${String(context.logicChecksPassed)}`,
          `Consistência ternária e ausência de contradições = ${String(context.logicChecksPassed)}.`,
          'logica_ternaria_e_consistencia',
        ),
        refutationAttempted: true,
        refutationResult: context.logicChecksPassed
          ? 'Consistência lógica e de escopo confirmada.'
          : 'Contradição lógica ou colapso indevido de indeterminação.',
        epistemicState: 'CALCULADO',
      },
      {
        id: 'OBL-05',
        version: 1,
        domain: 'SAFETY',
        description: 'Propagação obrigatória de marcação e ProvenanceTooltip em todos os dados sintéticos, imputados ou híbridos.',
        status: !context.hasSyntheticOrImputed || context.allNonRealMarked ? 'PASS' : 'FAIL',
        applicability: nonRealApplicable,
        resultValue: context.hasSyntheticOrImputed ? (context.allNonRealMarked ? 1 : 0) : 1,
        witness: context.hasSyntheticOrImputed
          ? 'Todas as células não-reais possuem natureza explícita, proveniência e aviso obrigatório SUS.'
          : 'N/A justificado: execução sem células sintéticas, imputadas ou híbridas.',
        witnessRecord: context.hasSyntheticOrImputed
          ? mkWitness(
              'OBL-05',
              `NonRealMarkingCheck:${context.taskId}:marked=${String(context.allNonRealMarked)}`,
              `Marcação de dados não-reais = ${String(context.allNonRealMarked)}.`,
              'rotulagem_nao_real_sus',
            )
          : null,
        naJustification: nonRealNaJustification,
        refutationAttempted: true,
        refutationResult: context.allNonRealMarked
          ? 'Nenhuma célula não-real perdeu marcação de origem.'
          : 'Encontrada célula sintética/imputada sem marcação completa.',
        epistemicState: 'CALCULADO',
      },
      {
        id: 'OBL-06',
        version: 1,
        domain: 'DOMAIN',
        description: 'Respeito às restrições não-compensatórias (AX03 não desassistência, AX06 não compensação, AX09 separação fiscal/caixa).',
        status: context.vetoViolations.length === 0 ? 'PASS' : 'FAIL',
        applicability: 1,
        resultValue: context.vetoViolations.length === 0 ? 1 : 0,
        witness:
          context.vetoViolations.length === 0
            ? 'Nenhuma alternativa aprovada viola piso assistencial, capacidade ou caixa.'
            : `Vetos materiais ativos: ${context.vetoViolations.join('; ')}`,
        witnessRecord: mkWitness(
          'OBL-06',
          `VetoCheck:${context.taskId}:violations=${context.vetoViolations.length}`,
          context.vetoViolations.length === 0
            ? '0 violações de veto material.'
            : `Violações: ${context.vetoViolations.join('; ')}`,
          'vetos_nao_compensatorios_AX',
        ),
        refutationAttempted: true,
        refutationResult:
          context.vetoViolations.length === 0
            ? 'Busca adversarial por violações de veto não encontrou descumprimento.'
            : 'Veto material confirmado — aprovação bloqueada.',
        epistemicState: 'CALCULADO',
      },
    ];
    return obligations;
  }
}

export class SemanticValidator {
  public validateCells(cells: MISUSDataCell[]): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    for (const cell of cells) {
      const res = validateMISUSDataCell(cell);
      if (!res.valid) {
        for (const issue of res.issues) {
          errors.push(`[${cell.cell_id}] ${issue.code}: ${issue.message}`);
        }
      }
      if (cell.value === null && cell.epistemic_state === 'OBSERVADO') {
        errors.push(`[${cell.cell_id}] Valor nulo não pode ser classificado como OBSERVADO.`);
      }
    }
    return { valid: errors.length === 0, errors };
  }

  public validateClaims(claims: ClaimRecord[]): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    for (const claim of claims) {
      const res = validateClaimRecord(claim);
      if (!res.valid) {
        for (const issue of res.issues) {
          errors.push(`[${claim.claimId}] ${issue.code}: ${issue.message}`);
        }
      }
    }
    return { valid: errors.length === 0, errors };
  }
}

export class EvidenceValidator {
  /**
   * SATYA 2.0 §04 — Evaluates all 8 factors of Adm(e, c) individually:
   * Adm(e,c) = ID ∧ Access ∧ Anchor ∧ Role ∧ Scope ∧ Time ∧ Context ∧ Binding
   */
  public evaluateAdmissibility(
    evidence: EvidenceRecord,
    access: AccessRecord | undefined,
    claim: ClaimRecord,
  ): AdmissibilityEvaluation {
    const factors: Record<AdmissibilityFactorKey, AdmissibilityFactorResult> = {
      ID: (() => {
        const hasId = Boolean(evidence.evidenceId && evidence.evidenceId.trim().length > 0);
        const hasSource = Boolean(evidence.sourceId || access?.sourceId);
        const validVer = Number.isInteger(evidence.version) && evidence.version >= 1;
        if (!hasId || !hasSource || !validVer || evidence.revoked) {
          return {
            passed: 0 as const,
            reason: evidence.revoked
              ? 'Evidência revogada (F23) reprova fator ID.'
              : 'ID, sourceId ou versão >= 1 ausentes na evidência.',
          };
        }
        return { passed: 1 as const, reason: `ID=${evidence.evidenceId} (v${evidence.version}, fonte=${evidence.sourceId ?? access?.sourceId}).` };
      })(),

      Access: (() => {
        if (!access || access.accessId !== evidence.accessId) {
          return { passed: 0 as const, reason: 'ACCESS_RECORD ausente ou incompatível com evidence.accessId.' };
        }
        if (access.accessLevel === 'ACCESS_FAILED') {
          return { passed: 0 as const, reason: 'Acesso falhou (ACCESS_FAILED); inadmissível como evidência.' };
        }
        if (
          claim.epistemicState === 'OBSERVADO' &&
          (claim.dataNature !== 'REAL' ||
            !['ACCESS_DIRECT_TEXT', 'ACCESS_DIRECT_STRUCTURED', 'ACCESS_DIRECT_VERIFIED'].includes(access.accessLevel))
        ) {
          return {
            passed: 0 as const,
            reason: `Claim OBSERVADO exige dado REAL e acesso direto verificado (recebido ${claim.dataNature} / ${access.accessLevel}).`,
          };
        }
        if (access.accessLevel === 'INDIRECT' && claim.epistemicState !== 'ESTIMADO') {
          return { passed: 0 as const, reason: 'Acesso INDIRECT insuficiente para sustentar claim observada/calculada.' };
        }
        return { passed: 1 as const, reason: `Acesso ${access.accessLevel} verificado via ${access.accessId}.` };
      })(),

      Anchor: (() => {
        const locOk = Boolean(evidence.locator && evidence.locator.trim().length >= 2 && evidence.locator.trim().toUpperCase() !== 'N/A');
        const excOk = Boolean(evidence.excerpt && evidence.excerpt.trim().length >= 3 && evidence.excerpt.trim().toUpperCase() !== 'N/A');
        if (!locOk || !excOk) {
          return { passed: 0 as const, reason: 'Localizador (locator) ou âncora literal/estrutural (excerpt) ausente.' };
        }
        return { passed: 1 as const, reason: `Âncora estrutural presente em ${evidence.locator}.` };
      })(),

      Role: (() => {
        const role = evidence.role;
        if (!role) {
          return { passed: 0 as const, reason: 'Papel da evidência (role) não declarado.' };
        }
        if (claim.epistemicState === 'OBSERVADO' && role !== 'PRIMARY_OBSERVATION' && role !== 'SECONDARY_VALIDATION') {
          return { passed: 0 as const, reason: `Papel ${role} não sustenta afirmação OBSERVADO.` };
        }
        if ((role === 'DISCOVERY' || role === 'CONTEXT') && (claim.epistemicState === 'OBSERVADO' || claim.epistemicState === 'CALCULADO')) {
          return { passed: 0 as const, reason: `Papel ${role} não substitui evidência primária ou artefato de cálculo.` };
        }
        return { passed: 1 as const, reason: `Papel ${role} compatível com estado ${claim.epistemicState}.` };
      })(),

      Scope: (() => {
        const scope = evidence.scope?.trim() ?? '';
        if (scope.length < 3) {
          return { passed: 0 as const, reason: 'Escopo suportado pela evidência (scope) não declarado.' };
        }
        if (
          claim.matrixId &&
          /\bMI(0[1-9]|1[0-9]|20)\b/.test(scope) &&
          !scope.includes(claim.matrixId) &&
          !scope.includes('ALL') &&
          !scope.includes('METAMATRIZ')
        ) {
          return { passed: 0 as const, reason: `Escopo da evidência (${scope}) não cobre a matriz ${claim.matrixId} da claim.` };
        }
        return { passed: 1 as const, reason: `Escopo compatível (${scope}).` };
      })(),

      Time: (() => {
        const evPeriod = evidence.period?.trim() ?? '';
        const hasTimestamp = Boolean(access?.timestamp && access.timestamp.trim().length >= 8);
        if (!evPeriod && !hasTimestamp) {
          return { passed: 0 as const, reason: 'Referência temporal (period ou timestamp de acesso) ausente.' };
        }
        if (claim.period && evPeriod && evPeriod !== claim.period && !evPeriod.includes(claim.period) && !claim.period.includes(evPeriod)) {
          return { passed: 0 as const, reason: `Incompatibilidade temporal: evidência=${evPeriod} vs claim=${claim.period}.` };
        }
        return { passed: 1 as const, reason: `Compatibilidade temporal confirmada (${evPeriod || access?.timestamp}).` };
      })(),

      Context: (() => {
        const ctx = evidence.context?.trim() ?? '';
        if (ctx.length < 4) {
          return { passed: 0 as const, reason: 'Contexto de produção/interpretação da evidência (context) ausente.' };
        }
        return { passed: 1 as const, reason: 'Contexto literal e condições de produção preservados.' };
      })(),

      Binding: (() => {
        const evLinksClaim = evidence.claimIds.includes(claim.claimId);
        const claimLinksEv = claim.evidenceIds.includes(evidence.evidenceId);
        if (!evLinksClaim || !claimLinksEv || evidence.revoked || claim.revoked) {
          return {
            passed: 0 as const,
            reason: 'Vínculo bidirecional íntegro (evidence.claimIds ↔ claim.evidenceIds) ausente ou revogado.',
          };
        }
        return { passed: 1 as const, reason: `Vínculo bidirecional ${evidence.evidenceId} ↔ ${claim.claimId} verificado.` };
      })(),
    };

    const factorKeys = Object.keys(factors) as AdmissibilityFactorKey[];
    const failedFactors = factorKeys.filter((k) => factors[k].passed === 0);
    const admProduct: 0 | 1 = failedFactors.length === 0 ? 1 : 0;

    return {
      admissible: admProduct === 1,
      admProduct,
      factors,
      failedFactors,
      reason:
        admProduct === 1
          ? `Adm(e,c)=1 (8/8 fatores aprovados sob ${access?.accessLevel}).`
          : `Adm(e,c)=0 — fatores reprovados: ${failedFactors.map((k) => `${k} (${factors[k].reason})`).join(' | ')}`,
    };
  }

  /**
   * SATYA 2.0 §04 — Evaluates Support(E_c, c) where E_c = { e : Adm(e, c) = 1 }.
   */
  public evaluateSupport(
    claim: ClaimRecord,
    evidences: EvidenceRecord[],
    accessRecords: AccessRecord[],
  ): SupportEvaluation {
    const accessById = new Map<string, AccessRecord>(accessRecords.map((a) => [a.accessId, a]));
    const candidateEvidences = evidences.filter(
      (e) => claim.evidenceIds.includes(e.evidenceId) || e.claimIds.includes(claim.claimId),
    );
    const evaluations: Record<string, AdmissibilityEvaluation> = {};
    const admissibleEvidences: EvidenceRecord[] = [];
    const rejectedEvidenceIds: string[] = [];

    for (const ev of candidateEvidences) {
      const evalRes = this.evaluateAdmissibility(ev, accessById.get(ev.accessId), claim);
      evaluations[ev.evidenceId] = evalRes;
      if (evalRes.admissible) {
        admissibleEvidences.push(ev);
      } else {
        rejectedEvidenceIds.push(ev.evidenceId);
      }
    }

    if (claim.revoked) {
      return {
        claimId: claim.claimId,
        supported: false,
        admissibleEvidenceIds: admissibleEvidences.map((e) => e.evidenceId),
        rejectedEvidenceIds,
        evaluations,
        reason: 'Claim revogada (F23); Support(E_c,c)=0.',
      };
    }
    if (claim.epistemicState === 'CONFLITANTE') {
      return {
        claimId: claim.claimId,
        supported: false,
        admissibleEvidenceIds: admissibleEvidences.map((e) => e.evidenceId),
        rejectedEvidenceIds,
        evaluations,
        reason: 'Claim em estado CONFLITANTE não possui suporte conclusivo.',
      };
    }
    if (admissibleEvidences.length === 0) {
      return {
        claimId: claim.claimId,
        supported: false,
        admissibleEvidenceIds: [],
        rejectedEvidenceIds,
        evaluations,
        reason: 'Conjunto admissível E_c vazio (nenhuma evidência aprovada nos 8 fatores de Adm(e,c)).',
      };
    }
    if (claim.epistemicState === 'OBSERVADO') {
      const hasObservedEvidence = admissibleEvidences.some((e) => e.epistemicState === 'OBSERVADO');
      if (!hasObservedEvidence || claim.dataNature !== 'REAL') {
        return {
          claimId: claim.claimId,
          supported: false,
          admissibleEvidenceIds: admissibleEvidences.map((e) => e.evidenceId),
          rejectedEvidenceIds,
          evaluations,
          reason: 'Claim OBSERVADO exige pelo menos uma evidência OBSERVADO de natureza REAL em E_c.',
        };
      }
    }

    return {
      claimId: claim.claimId,
      supported: true,
      admissibleEvidenceIds: admissibleEvidences.map((e) => e.evidenceId),
      rejectedEvidenceIds,
      evaluations,
      reason: `Support(E_c,c)=1 com ${admissibleEvidences.length} evidência(s) admissível(is) em E_c.`,
    };
  }
}

export class MathematicalValidator {
  public validateNumericIntegrity(values: Array<number | null | undefined>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    values.forEach((v, idx) => {
      if (typeof v === 'number' && (!Number.isFinite(v) || Number.isNaN(v))) {
        errors.push(`Valor numérico inválido (NaN/Infinity) no índice ${idx}.`);
      }
    });
    return { valid: errors.length === 0, errors };
  }
}

export class LogicalValidator {
  public checkContradictions(claims: ClaimRecord[]): { consistent: boolean; conflicts: string[] } {
    const conflicts: string[] = [];
    for (const cl of claims) {
      if (cl.epistemicState === 'CONFLITANTE' || cl.operationalStatus === 'CONFLICT') {
        conflicts.push(`Claim ${cl.claimId} em estado de conflito explícito: ${cl.statement}`);
      }
    }
    return { consistent: conflicts.length === 0, conflicts };
  }
}

export class WitnessVerifier {
  /**
   * MP21: Tests a verifier function on both a valid witness and a crafted invalid witness
   * to prove the verifier genuinely discriminates rather than trivially returning true.
   */
  public verifyDiscrimination<T>(
    verifierName: string,
    verifierFn: (witness: T) => boolean,
    validWitness: T,
    invalidWitness: T,
  ): { discriminating: boolean; reason: string } {
    const onValid = verifierFn(validWitness);
    const onInvalid = verifierFn(invalidWitness);
    if (onValid === true && onInvalid === false) {
      return {
        discriminating: true,
        reason: `Verificador ${verifierName} aprovado em discriminação (aceita testemunho válido, rejeita inválido).`,
      };
    }
    return {
      discriminating: false,
      reason: `ALERTA MP21: Verificador ${verifierName} não-discriminativo (válido=${String(onValid)}, inválido=${String(onInvalid)}).`,
    };
  }
}

export class RefutationEngine {
  public runAdversarialChecks(params: {
    cells: MISUSDataCell[];
    claims: ClaimRecord[];
  }): { refutedItems: string[]; notes: string[] } {
    const refutedItems: string[] = [];
    const notes: string[] = [];

    const missingCount = params.cells.filter((c) => c.value === null).length;
    if (missingCount > 0) {
      notes.push(`RefutationEngine confirmou preservação de ${missingCount} valores ausentes sem conversão para zero.`);
    }

    for (const c of params.cells) {
      if (c.data_nature !== 'REAL' && c.epistemic_state === 'OBSERVADO') {
        refutedItems.push(`Célula ${c.cell_id} refutada: natureza ${c.data_nature} incompatível com OBSERVADO.`);
      }
    }
    for (const cl of params.claims) {
      if (cl.dataNature === 'SINTÉTICO' && cl.epistemicState === 'OBSERVADO') {
        refutedItems.push(`Claim ${cl.claimId} refutada: simulação sintética rotulada como observação real.`);
      }
    }

    return { refutedItems, notes };
  }
}

export class VerificationGate {
  /**
   * V_r(w_r) ∈ {0, 1} — Verifies real structured witness binding, version, scope, content, and non-staleness.
   * Bare non-empty strings without a valid ObligationWitness fail closed (0).
   */
  public verifyWitness(obligation: ObligationRecord): 0 | 1 {
    const w = obligation.witnessRecord;
    if (!w) return 0;
    const expectedVersion = obligation.version ?? 1;
    if (w.targetId !== obligation.id) return 0;
    if (w.version !== expectedVersion) return 0;
    if (w.isStale === true) return 0;
    if (!w.witnessId || w.witnessId.trim().length < 3) return 0;
    if (!w.artifactRef || w.artifactRef.trim().length < 3) return 0;
    if (!w.contentSummary || w.contentSummary.trim().length < 3) return 0;
    if (!w.scope || w.scope.trim().length < 3) return 0;
    if (!w.verifiedAt || w.verifiedAt.trim().length < 8) return 0;
    return 1;
  }

  /**
   * J_r(j_r) ∈ {0, 1} — Verifies N/A justification; a failed obligation (v_r=0) can NEVER self-exempt.
   */
  public verifyNAJustification(obligation: ObligationRecord): 0 | 1 {
    if (obligation.resultValue === 0 || obligation.status === 'FAIL') return 0;
    const j = obligation.naJustification;
    if (!j) return 0;
    const expectedVersion = obligation.version ?? 1;
    if (j.targetId !== obligation.id) return 0;
    if (j.version !== expectedVersion) return 0;
    if (!j.reason || j.reason.trim().length < 8) return 0;
    if (!j.ruleBasis || j.ruleBasis.trim().length < 4) return 0;
    if (!j.verifierRef || j.verifierRef.trim().length < 4) return 0;
    return 1;
  }

  /**
   * SATYA 2.0 §15 — Non-compensatory Gate F22 Algebra:
   * pass_r = 1[(a_r=1 ∧ v_r=1 ∧ V_r(w_r)=1) ∨ (a_r=0 ∧ v_r≠0 ∧ J_r(j_r)=1)]
   * G(c,k) = 1[registryComplete ∧ registryAuthorized ∧ noDuplicates] · 1[|Req|>0] · ∏_{r∈Req} pass_r
   */
  public evaluateF22(
    obligations: ObligationRecord[],
    options?: { registryComplete?: boolean; registryAuthorized?: boolean },
  ): {
    gateProduct: 0 | 1;
    passed: boolean;
    overallStatus: OperationalStatus;
    failedIds: string[];
    duplicateIds: string[];
    evaluatedObligations: ObligationRecord[];
  } {
    const registryComplete = options?.registryComplete ?? true;
    const registryAuthorized = options?.registryAuthorized ?? true;

    if (obligations.length === 0) {
      return {
        gateProduct: 0,
        passed: false,
        overallStatus: 'INSUFFICIENT',
        failedIds: ['NO_OBLIGATIONS'],
        duplicateIds: [],
        evaluatedObligations: [],
      };
    }

    const seen = new Set<string>();
    const duplicateIds: string[] = [];
    for (const o of obligations) {
      if (seen.has(o.id)) duplicateIds.push(o.id);
      seen.add(o.id);
    }

    const evaluatedObligations: ObligationRecord[] = [];
    const failedIds: string[] = [];
    let hasHardFail = duplicateIds.length > 0 || !registryComplete || !registryAuthorized;
    let hasConflict = false;

    for (const o of obligations) {
      const a_r: TernaryValue = o.applicability !== undefined ? o.applicability : 1;
      const v_r: TernaryValue =
        o.resultValue !== undefined
          ? o.resultValue
          : o.status === 'PASS'
            ? 1
            : o.status === 'FAIL' || o.status === 'CONFLICT'
              ? 0
              : '⊥';

      const Vr = this.verifyWitness(o);
      const Jr = this.verifyNAJustification(o);
      const pass_r: 0 | 1 =
        (a_r === 1 && v_r === 1 && Vr === 1) || (a_r === 0 && v_r !== 0 && Jr === 1) ? 1 : 0;

      if (pass_r === 0) {
        failedIds.push(o.id);
        if (o.status === 'CONFLICT') {
          hasConflict = true;
        } else if (o.status === 'FAIL' || v_r === 0 || (a_r === 1 && v_r === 1 && Vr === 0)) {
          hasHardFail = true;
        }
      }

      evaluatedObligations.push({
        ...o,
        applicability: a_r,
        resultValue: v_r,
        witnessVerified: Vr,
        naJustificationVerified: Jr,
        passFactor: pass_r,
      });
    }

    const gateProduct: 0 | 1 =
      registryComplete && registryAuthorized && duplicateIds.length === 0 && failedIds.length === 0 ? 1 : 0;
    const overallStatus: OperationalStatus =
      gateProduct === 1 ? 'PASS' : hasHardFail ? 'FAIL' : hasConflict ? 'CONFLICT' : 'INSUFFICIENT';

    return {
      gateProduct,
      passed: gateProduct === 1,
      overallStatus,
      failedIds,
      duplicateIds,
      evaluatedObligations,
    };
  }
}

export class ReleaseGate {
  public readonly releaseGlobal = false as const;

  /**
   * MP22: Output Composition Consistency Guard.
   * Ensures final narrative/decision output cannot declare approval or real-SUS validity
   * when Gate F22 failed or when non-real data was used.
   */
  public checkOutputComposition(params: {
    gatePassed: boolean;
    dataNature: DataNature;
    claimedApproved: boolean;
    claimedOfficialSUS: boolean;
    postAuditPassed?: boolean;
    postAuditViolations?: string[];
  }): { consistent: boolean; violations: string[] } {
    const violations: string[] = [];
    if (params.claimedApproved && !params.gatePassed) {
      violations.push('Violação MP22: saída declarou aprovação mesmo com Gate F22 bloqueado (0).');
    }
    if (params.claimedOfficialSUS && params.dataNature !== 'REAL') {
      violations.push(`Violação MP22: saída declarou registro oficial SUS utilizando dados de natureza ${params.dataNature}.`);
    }
    if (params.postAuditPassed === false) {
      violations.push(
        `Violação NC08/§26: auditoria pós-geração da síntese reprovada (${(params.postAuditViolations ?? []).join(', ') || 'achado bloqueante'}).`,
      );
    }
    return { consistent: violations.length === 0, violations };
  }
}

export class RevocationEngine {
  /**
   * SATYA 2.0 §16 (F23): Full typed DAG revocation across all artifact classes
   * (ACCESS_RECORD, CELL, EVIDENCE, OPERATION, MATRIX, CLAIM, INDICATOR, SYNTHESIS, REPORT).
   * - Evaluates AND/OR support semantics via least fixed point: Support(v) = ∨_i ∧_{u ∈ W_i} Valid(u).
   * - Automatically blocks justification cycles without an independent valid base.
   * - Cross-checks against reflexive-transitive reachability L* = I ∨ L ∨ ... ∨ L^{n-1}.
   * - Preserves independent branches and nodes retaining a valid alternative OR pathway.
   * - Emits an immutable RevocationLedgerEntry and RevalidationQueue without erasing history.
   */
  public revokeInGraph(params: {
    graph: DependencyGraph;
    rootIds: string[];
    reason: string;
  }): {
    updatedGraph: DependencyGraph;
    entry: RevocationLedgerEntry;
  } {
    const timestamp = new Date().toISOString();
    const nodeById = new Map<string, DependencyNode>(params.graph.nodes.map((n) => [n.id, n]));
    const uniqueRoots = Array.from(new Set(params.rootIds.map((r) => r.trim()).filter(Boolean)));
    if (uniqueRoots.length === 0) {
      throw new Error('F23: pelo menos um rootId válido é obrigatório para revogação.');
    }
    const unknownRoots = uniqueRoots.filter((id) => !nodeById.has(id));
    if (unknownRoots.length > 0) {
      throw new Error(`F23: nó(s) não encontrado(s) no grafo de dependências: ${unknownRoots.join(', ')}.`);
    }

    // Build adjacency list u -> children(u) from both supportWays and explicit edges
    const childrenMap = new Map<string, Set<string>>();
    for (const n of params.graph.nodes) {
      childrenMap.set(n.id, new Set<string>());
    }
    for (const n of params.graph.nodes) {
      for (const way of n.supportWays) {
        for (const parentId of way) {
          if (!childrenMap.has(parentId)) childrenMap.set(parentId, new Set<string>());
          childrenMap.get(parentId)!.add(n.id);
        }
      }
    }
    for (const e of params.graph.edges) {
      if (!childrenMap.has(e.from)) childrenMap.set(e.from, new Set<string>());
      childrenMap.get(e.from)!.add(e.to);
    }

    // 1. Exact reflexive-transitive closure Bad_closure = ⋃_{u ∈ B} Desc(u) via BFS O(|V|+|E|)
    const badClosure = new Set<string>(uniqueRoots);
    const bfsQueue = [...uniqueRoots];
    while (bfsQueue.length > 0) {
      const curr = bfsQueue.shift()!;
      for (const childId of childrenMap.get(curr) ?? []) {
        if (!badClosure.has(childId)) {
          badClosure.add(childId);
          bfsQueue.push(childId);
        }
      }
    }

    // 2. Least-fixed-point grounded support evaluation:
    // Support(v) = ∨_i ∧_{u ∈ W_i} GroundedValid(u)
    // Nodes in uniqueRoots or already revoked cannot be grounded.
    const forcedInvalid = new Set<string>(uniqueRoots);
    for (const n of params.graph.nodes) {
      if (n.revoked || !n.valid) forcedInvalid.add(n.id);
    }

    const groundedValid = new Set<string>();
    for (const n of params.graph.nodes) {
      if (!forcedInvalid.has(n.id) && n.supportWays.length === 0) {
        groundedValid.add(n.id);
      }
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const n of params.graph.nodes) {
        if (forcedInvalid.has(n.id) || groundedValid.has(n.id)) continue;
        if (n.supportWays.length === 0) continue;
        const hasValidWay = n.supportWays.some(
          (way) => way.length > 0 && way.every((parentId) => groundedValid.has(parentId)),
        );
        if (hasValidWay) {
          groundedValid.add(n.id);
          changed = true;
        }
      }
    }

    // 3. Classify every node cleanly
    const revokedNodeIds: string[] = [];
    const preservedIndependentNodeIds: string[] = [];
    const preservedByAlternativeWayIds: string[] = [];
    const cycleBlockedNodeIds: string[] = [];
    const revalidationQueue: RevalidationQueueItem[] = [];
    const revokedByType: Record<DependencyNodeType, string[]> = {
      ACCESS_RECORD: [],
      CELL: [],
      EVIDENCE: [],
      OPERATION: [],
      MATRIX: [],
      CLAIM: [],
      INDICATOR: [],
      SYNTHESIS: [],
      REPORT: [],
    };

    const updatedNodes: DependencyNode[] = params.graph.nodes.map((n) => {
      const isGrounded = groundedValid.has(n.id);
      const inBadClosure = badClosure.has(n.id);

      if (isGrounded) {
        if (inBadClosure) {
          preservedByAlternativeWayIds.push(n.id);
        } else {
          preservedIndependentNodeIds.push(n.id);
        }
        return { ...n, supportWays: n.supportWays.map((w) => [...w]) };
      }

      // Not grounded: either cascade-revoked from roots, previously revoked, or blocked by ungrounded cycle
      const isCycleBlocked = !inBadClosure && !n.revoked && n.valid;
      if (isCycleBlocked) {
        cycleBlockedNodeIds.push(n.id);
      }

      const newlyRevoked = !n.revoked || uniqueRoots.includes(n.id);
      const nextVersion = newlyRevoked ? n.version + 1 : n.version;
      const revReason = isCycleBlocked
        ? `Bloqueado por ciclo justificativo sem base independente (F23): ${params.reason}`
        : `Revogado em cascata (F23) a partir de [${uniqueRoots.join(', ')}]: ${params.reason}`;

      revokedNodeIds.push(n.id);
      revokedByType[n.type].push(n.id);

      if (newlyRevoked) {
        revalidationQueue.push({
          nodeId: n.id,
          nodeType: n.type,
          previousVersion: n.version,
          newVersion: nextVersion,
          reason: revReason,
          queuedAt: timestamp,
          status: 'PENDING_REVALIDATION',
        });
      }

      return {
        ...n,
        version: nextVersion,
        valid: false,
        revoked: true,
        revocationReason: revReason,
        supportWays: n.supportWays.map((w) => [...w]),
      };
    });

    // Cross-check boolean closure invariant:
    // Every node in badClosure is either revoked or preserved by a verified alternative OR pathway.
    const revokedSet = new Set(revokedNodeIds);
    const altSet = new Set(preservedByAlternativeWayIds);
    const booleanClosureChecked = Array.from(badClosure).every((id) => revokedSet.has(id) || altSet.has(id));

    const exportBlocked =
      revokedByType.REPORT.length > 0 ||
      revokedByType.SYNTHESIS.length > 0 ||
      revokedByType.CLAIM.length > 0 ||
      revokedByType.INDICATOR.length > 0 ||
      revokedByType.MATRIX.length > 0 ||
      revokedByType.CELL.length > 0;

    const revocationHash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ graphId: params.graph.graphId, uniqueRoots, revokedNodeIds, timestamp }))
      .digest('hex')
      .slice(0, 12);

    const entry: RevocationLedgerEntry = {
      revocationId: `REV-F23-${revocationHash}`,
      timestamp,
      rootIds: uniqueRoots,
      reason: params.reason,
      revokedNodeIds,
      revokedByType,
      preservedIndependentNodeIds,
      preservedByAlternativeWayIds,
      cycleBlockedNodeIds,
      revalidationQueue,
      exportBlocked,
      booleanClosureChecked,
    };

    const updatedGraph: DependencyGraph = {
      graphId: params.graph.graphId,
      version: params.graph.version + 1,
      nodes: updatedNodes,
      edges: params.graph.edges.map((e) => ({ ...e })),
      createdAt: params.graph.createdAt,
    };

    return { updatedGraph, entry };
  }

  /**
   * Backward-compatible F23 helper over Evidence + Claim subgraphs,
   * delegating directly to revokeInGraph() so both paths share one single F23 engine.
   */
  public revokeCascading(
    rootId: string,
    claims: ClaimRecord[],
    evidences: EvidenceRecord[],
    reason: string,
  ): {
    revokedEvidenceIds: string[];
    revokedClaimIds: string[];
    updatedClaims: ClaimRecord[];
    updatedEvidences: EvidenceRecord[];
    ledgerEntry: RevocationLedgerEntry;
  } {
    const nodes: DependencyNode[] = [];
    const edges: DependencyEdge[] = [];

    for (const ev of evidences) {
      nodes.push({
        id: ev.evidenceId,
        type: 'EVIDENCE',
        version: ev.version,
        label: ev.locator,
        valid: !ev.revoked,
        revoked: ev.revoked,
        supportWays: [],
      });
    }

    for (const cl of claims) {
      const parents = Array.from(new Set([...cl.evidenceIds, ...cl.dependsOnClaimIds])).filter(
        (pid) => evidences.some((e) => e.evidenceId === pid) || claims.some((c) => c.claimId === pid),
      );
      nodes.push({
        id: cl.claimId,
        type: 'CLAIM',
        version: cl.version,
        label: cl.statement,
        valid: !cl.revoked,
        revoked: cl.revoked,
        supportWays: parents.length > 0 ? [parents] : [],
      });
      for (const pid of parents) {
        edges.push({
          from: pid,
          to: cl.claimId,
          relation: 'SUPPORTS_CLAIM',
          supportWayIndex: 0,
          version: cl.version,
        });
      }
    }

    const graph: DependencyGraph = {
      graphId: `SUBGRAPH-${rootId}`,
      version: 1,
      nodes,
      edges,
      createdAt: new Date().toISOString(),
    };

    const { updatedGraph, entry } = this.revokeInGraph({ graph, rootIds: [rootId], reason });
    const updatedById = new Map(updatedGraph.nodes.map((n) => [n.id, n]));

    const updatedEvidences = evidences.map((e) => {
      const u = updatedById.get(e.evidenceId);
      if (!u || !u.revoked) return { ...e };
      return {
        ...e,
        revoked: true,
        admissible: false,
        admissibilityReason: u.revocationReason ?? `Revogada (F23): ${reason}`,
        version: u.version,
      };
    });

    const updatedClaims = claims.map((c) => {
      const u = updatedById.get(c.claimId);
      if (!u || !u.revoked) return { ...c };
      return {
        ...c,
        revoked: true,
        version: u.version,
        operationalStatus: 'FAIL' as const,
        satyaOperationalStatus: 'PROCESSAMENTO_INCOMPLETO' as const,
        epistemicState: 'NÃO_VERIFICADO' as const,
        revocationReason: u.revocationReason ?? `Revogado em cascata (F23) a partir de ${rootId}: ${reason}`,
      };
    });

    return {
      revokedEvidenceIds: entry.revokedByType.EVIDENCE,
      revokedClaimIds: entry.revokedByType.CLAIM,
      updatedClaims,
      updatedEvidences,
      ledgerEntry: entry,
    };
  }
}

export class AuditEngine {
  /**
   * SATYA 2.0 §19 — Anti-theatre self-check:
   * Every OK axis MUST carry real witness pointers; every N/A axis MUST carry a verified naReason.
   * Any axis violating this rule is downgraded to FALHA with diagnostic AUDIT_THEATRE_RISK.
   */
  public enforceAuditIntegrity(axes: AuditAxisResult[]): {
    axes: AuditAxisResult[];
    integrityPassed: boolean;
    theatreViolations: string[];
  } {
    const theatreViolations: string[] = [];
    const audited = axes.map((ax) => {
      if (ax.auditVerdict === 'OK' && (!ax.witnessPointers || ax.witnessPointers.length === 0)) {
        theatreViolations.push(`Eixo ${ax.axis} (${ax.name}): marcado OK sem ponteiros de testemunho.`);
        return {
          ...ax,
          auditVerdict: 'FALHA' as const,
          status: 'FAIL' as const,
          diagnosticCode: 'AUDIT_THEATRE_RISK',
          details: `${ax.details} [BLOQUEADO: AUDIT_THEATRE_RISK — auditoria sem ponteiros reais]`,
        };
      }
      if (ax.auditVerdict === 'N/A' && (!ax.naReason || ax.naReason.trim().length < 8)) {
        theatreViolations.push(`Eixo ${ax.axis} (${ax.name}): marcado N/A sem razão verificada.`);
        return {
          ...ax,
          auditVerdict: 'FALHA' as const,
          status: 'FAIL' as const,
          diagnosticCode: 'AUDIT_THEATRE_RISK',
          details: `${ax.details} [BLOQUEADO: AUDIT_THEATRE_RISK — N/A sem justificativa verificada]`,
        };
      }
      return ax;
    });

    return {
      axes: audited,
      integrityPassed: theatreViolations.length === 0,
      theatreViolations,
    };
  }

  /**
   * Canonical SATYA 2.0 §19 Auditoria A–L (exact 12 axes from line 541):
   * A identidade/escopo; B fonte/acesso/entailment; C tempo/versão; D dados/ausência/cobertura;
   * E método/identificação; F computação/erro/prova; G confronto/independência;
   * H falseabilidade/detectabilidade/ataque; I interpretação/causalidade/decisão;
   * J composição/texto/artefato/efeito; K erros do próprio verificador/regressão;
   * L segurança, competência, permissões, revisão e autorização.
   */
  public runAuditAL(params: {
    taskId: string;
    taskContract: SATYATaskContract | null;
    corpusReceipts: CorpusReceiptBundle | null;
    obligations: ObligationRecord[];
    cells: MISUSDataCell[];
    claims: ClaimRecord[];
    evidences: EvidenceRecord[];
    accessRecords: AccessRecord[];
    supportEvaluations: SupportEvaluation[];
    gatePassed: boolean;
    verifierDiscriminating: boolean;
    outputConsistent: boolean;
    refutedItems: string[];
  }): { axes: AuditAxisResult[]; integrityPassed: boolean } {
    const oblById = new Map<string, ObligationRecord>(params.obligations.map((o) => [o.id, o]));
    const obl00 = oblById.get('OBL-00');
    const obl01 = oblById.get('OBL-01');
    const obl02 = oblById.get('OBL-02');
    const obl03 = oblById.get('OBL-03');
    const obl04 = oblById.get('OBL-04');
    const obl05 = oblById.get('OBL-05');
    const obl06 = oblById.get('OBL-06');

    const contractOk = params.taskContract ? validateSATYATaskContract(params.taskContract).valid : false;
    const semanticOk = obl01?.passFactor === 1;
    const evidenceOk = obl02?.passFactor === 1;
    const corpusOk = obl00?.passFactor === 1;
    const mathOk = obl03?.passFactor === 1;
    const logicOk = obl04?.passFactor === 1;
    const safetyOk = obl05?.passFactor === 1;
    const vetoOk = obl06?.passFactor === 1;
    const hasRevokedActive = params.claims.some((c) => c.revoked && c.operationalStatus === 'PASS');
    const hasTemporalMetadata =
      params.cells.every((c) => Boolean(c.valid_from && c.system_from)) &&
      Boolean(params.corpusReceipts?.ingestionReceipt?.issuedAt);
    const missingNullCount = params.cells.filter((c) => c.value === null).length;

    const rawAxes: AuditAxisResult[] = [
      {
        axis: 'A',
        name: 'Identidade e escopo',
        status: semanticOk && (params.taskContract === null || contractOk) ? 'PASS' : 'FAIL',
        auditVerdict: semanticOk && (params.taskContract === null || contractOk) ? 'OK' : 'FALHA',
        witnessPointers: [
          params.taskContract ? `taskContract:${params.taskContract.task_id}:v${params.taskContract.version}` : `task:${params.taskId}`,
          ...(obl01?.witnessRecord ? [obl01.witnessRecord.witnessId] : []),
        ],
        diagnosticCode: semanticOk ? null : 'CLAIM_SCOPE_EXCEEDED',
        details: params.taskContract
          ? `Contrato T=(Q..σ) ${params.taskContract.task_id} e taxonomia fechada validados (${params.cells.length} células).`
          : `Taxonomia fechada validada (${params.cells.length} células); contrato completo não anexado.`,
        obligationsChecked: 1,
      },
      {
        axis: 'B',
        name: 'Fonte, acesso e entailment',
        status: evidenceOk ? 'PASS' : params.claims.length === 0 ? 'INSUFFICIENT' : 'FAIL',
        auditVerdict: evidenceOk ? 'OK' : 'FALHA',
        witnessPointers: [
          ...params.accessRecords.slice(0, 4).map((a) => `access:${a.accessId}`),
          ...params.evidences.slice(0, 4).map((e) => `evidence:${e.evidenceId}`),
          ...(obl02?.witnessRecord ? [obl02.witnessRecord.witnessId] : []),
        ],
        diagnosticCode: evidenceOk ? null : 'EVIDENCE_MISSING',
        details: `${params.supportEvaluations.filter((s) => s.supported).length}/${params.supportEvaluations.length} claims com Adm(e,c)=1 (8 fatores) e Support(E_c,c)=1.`,
        obligationsChecked: params.evidences.length + params.claims.length,
      },
      {
        axis: 'C',
        name: 'Tempo e versão',
        status: corpusOk && hasTemporalMetadata ? 'PASS' : corpusOk ? 'FAIL' : 'INSUFFICIENT',
        auditVerdict: corpusOk && hasTemporalMetadata ? 'OK' : 'FALHA',
        witnessPointers: [
          ...(params.corpusReceipts?.ingestionReceipt ? [`receipt:${params.corpusReceipts.ingestionReceipt.receiptId}`] : []),
          ...(params.corpusReceipts?.reconciliationReceipt ? [`receipt:${params.corpusReceipts.reconciliationReceipt.receiptId}`] : []),
          ...(params.taskContract ? [`snapshot:${params.taskContract.snapshot_sigma.snapshot_id}`] : []),
        ],
        diagnosticCode: corpusOk && hasTemporalMetadata ? null : 'PR_STALE_RELEASE',
        details: corpusOk
          ? `Versões e bitemporalidade válidas (snapshot ${params.corpusReceipts?.ingestionReceipt?.corpusSnapshotHash.slice(0, 12)}).`
          : 'Recibos versionados de corpus ou timestamps bitemporais incompletos.',
        obligationsChecked: params.cells.length + 1,
      },
      {
        axis: 'D',
        name: 'Dados, ausência e cobertura',
        status: semanticOk && safetyOk ? 'PASS' : 'FAIL',
        auditVerdict: semanticOk && safetyOk ? 'OK' : 'FALHA',
        witnessPointers: [
          `cells:count=${params.cells.length}:nulls=${missingNullCount}`,
          ...(obl05?.witnessRecord
            ? [obl05.witnessRecord.witnessId]
            : obl05?.naJustification
              ? [obl05.naJustification.verifierRef]
              : []),
        ],
        diagnosticCode: semanticOk && safetyOk ? null : 'MISSING_AS_ZERO_RISK',
        details: `${params.cells.length} células validadas com 3 máscaras §3.3 (${missingNullCount} nulos preservados sem conversão para zero).`,
        obligationsChecked: params.cells.length,
      },
      {
        axis: 'E',
        name: 'Método e identificação',
        status: logicOk ? 'PASS' : 'FAIL',
        auditVerdict: logicOk ? 'OK' : 'FALHA',
        witnessPointers: [
          ...(obl04?.witnessRecord ? [obl04.witnessRecord.witnessId] : []),
          ...(params.taskContract ? params.taskContract.required_methods.map((m) => `method:${m}`) : [`task:${params.taskId}:methods`]),
        ],
        diagnosticCode: logicOk ? null : 'CAUSAL_IDENTIFICATION_MISSING',
        details: logicOk
          ? 'Métodos declarados, lógica ternária {1,0,⊥} preservada e premissas explícitas.'
          : 'Falha de identificação metodológica ou consistência lógica.',
        obligationsChecked: 1,
      },
      {
        axis: 'F',
        name: 'Computação, erro e prova',
        status: mathOk ? 'PASS' : 'FAIL',
        auditVerdict: mathOk ? 'OK' : 'FALHA',
        witnessPointers: obl03?.witnessRecord ? [obl03.witnessRecord.witnessId, obl03.witnessRecord.artifactRef] : [],
        diagnosticCode: mathOk ? null : 'PR_ERROR_BOUND_MISSING',
        details: mathOk
          ? 'MathematicalKernel validou domínios, finitude e reconciliação exata.'
          : 'Falha computacional, matemática ou de validação contratual.',
        obligationsChecked: 1,
      },
      {
        axis: 'G',
        name: 'Confronto e independência',
        status: !hasRevokedActive && evidenceOk ? 'PASS' : 'FAIL',
        auditVerdict: !hasRevokedActive && evidenceOk ? 'OK' : 'FALHA',
        witnessPointers: [
          `claims:checked=${params.claims.length}:revokedActive=${String(hasRevokedActive)}`,
          ...(params.corpusReceipts?.reconciliationReceipt ? [`xdoc:${params.corpusReceipts.reconciliationReceipt.receiptId}`] : []),
        ],
        diagnosticCode: !hasRevokedActive && evidenceOk ? null : 'EVIDENCE_MISSING',
        details: hasRevokedActive
          ? 'Confronto/linhagem violado: claim revogada permaneceu ativa.'
          : `Confronto e linhagem verificados sobre ${params.claims.length} claims sem dependência revogada ativa.`,
        obligationsChecked: params.claims.length,
      },
      {
        axis: 'H',
        name: 'Falseabilidade, detectabilidade e ataque',
        status: params.refutedItems.length === 0 ? 'PASS' : 'FAIL',
        auditVerdict: params.refutedItems.length === 0 ? 'OK' : 'FALHA',
        witnessPointers: [`refutationEngine:${params.taskId}:refuted=${params.refutedItems.length}`],
        diagnosticCode: params.refutedItems.length === 0 ? null : 'FALSIFIER_SEARCH_NOT_RUN',
        details:
          params.refutedItems.length === 0
            ? 'Busca adversarial interna executada sem refutações ativas.'
            : `Itens refutados: ${params.refutedItems.join('; ')}`,
        obligationsChecked: params.cells.length + params.claims.length,
      },
      {
        axis: 'I',
        name: 'Interpretação, causalidade e decisão',
        status: vetoOk ? 'PASS' : 'FAIL',
        auditVerdict: vetoOk ? 'OK' : 'FALHA',
        witnessPointers: obl06?.witnessRecord ? [obl06.witnessRecord.witnessId, obl06.witnessRecord.artifactRef] : [],
        diagnosticCode: vetoOk ? null : 'CLAIM_SCOPE_EXCEEDED',
        details: vetoOk
          ? 'Restrições não-compensatórias AX03/AX06/AX09 preservadas sem extrapolar decisão automática.'
          : obl06?.witness ?? 'Veto material ativo bloqueia recomendação.',
        obligationsChecked: 1,
      },
      {
        axis: 'J',
        name: 'Composição, texto, artefato e efeito',
        status: params.outputConsistent && params.gatePassed ? 'PASS' : 'FAIL',
        auditVerdict: params.outputConsistent && params.gatePassed ? 'OK' : 'FALHA',
        witnessPointers: [`releaseGate:F22=${params.gatePassed ? 1 : 0}:consistent=${String(params.outputConsistent)}`],
        diagnosticCode: params.outputConsistent && params.gatePassed ? null : 'PR_GATE_BYPASS',
        details:
          params.outputConsistent && params.gatePassed
            ? 'Gate F22=1 e guarda de composição de saída coerente.'
            : 'Composição bloqueada por Gate F22=0 ou inconsistência de saída.',
        obligationsChecked: params.obligations.length,
      },
      {
        axis: 'K',
        name: 'Erros do próprio verificador e regressão',
        status: params.verifierDiscriminating ? 'PASS' : 'FAIL',
        auditVerdict: params.verifierDiscriminating ? 'OK' : 'FALHA',
        witnessPointers: [`witnessVerifier:MP21:discriminating=${String(params.verifierDiscriminating)}`],
        diagnosticCode: params.verifierDiscriminating ? null : 'VERIFIER_UNVALIDATED',
        details: params.verifierDiscriminating
          ? 'Verificador F22 validado com testemunho positivo estruturado e negativo.'
          : 'Verificador não-discriminativo detectado (MP21).',
        obligationsChecked: 1,
      },
      {
        axis: 'L',
        name: 'Segurança, competência, permissões, revisão e autorização',
        status: params.gatePassed && corpusOk ? 'PASS' : corpusOk ? 'FAIL' : 'INSUFFICIENT',
        auditVerdict: params.gatePassed && corpusOk ? 'OK' : 'FALHA',
        witnessPointers: [
          'policy:satyaActive=true:releaseGlobal=false',
          ...(params.taskContract ? [`reviewRequired:${String(params.taskContract.review_required)}`] : []),
        ],
        diagnosticCode: params.gatePassed && corpusOk ? 'HUMAN_REVIEW_REQUIRED' : 'PR_GATE_BYPASS',
        details: 'release_global=false imposto em kernel; aprovação local não equivale a homologação institucional (revisão humana obrigatória).',
        obligationsChecked: 1,
      },
    ];

    const checked = this.enforceAuditIntegrity(rawAxes);
    return { axes: checked.axes, integrityPassed: checked.integrityPassed };
  }
}

export class SATYAKernel {
  public readonly policy = new PolicyRegistry();
  public readonly taskController = new TaskController();
  public readonly obligationCompiler = new ObligationCompiler();
  public readonly semanticValidator = new SemanticValidator();
  public readonly evidenceValidator = new EvidenceValidator();
  public readonly mathematicalValidator = new MathematicalValidator();
  public readonly logicalValidator = new LogicalValidator();
  public readonly witnessVerifier = new WitnessVerifier();
  public readonly refutationEngine = new RefutationEngine();
  public readonly verificationGate = new VerificationGate();
  public readonly releaseGate = new ReleaseGate();
  public readonly revocationEngine = new RevocationEngine();
  public readonly auditEngine = new AuditEngine();

  private boundCorpusReceipts: CorpusReceiptBundle | null = null;

  public bindCorpusReceipts(bundle: CorpusReceiptBundle | null): void {
    this.boundCorpusReceipts = bundle;
  }

  public getBoundCorpusReceipts(): CorpusReceiptBundle | null {
    return this.boundCorpusReceipts;
  }

  public verifyTask(params: {
    taskId: string;
    cells: MISUSDataCell[];
    evidences: EvidenceRecord[];
    claims: ClaimRecord[];
    accessRecords?: AccessRecord[];
    mathChecksPassed: boolean;
    logicChecksPassed: boolean;
    vetoViolations: string[];
    dataNature: DataNature;
    corpusReceipts?: CorpusReceiptBundle | null;
    taskContract?: SATYATaskContract | null;
    revocationState?: TaskRevocationState | null;
    isolationReport?: ModeIsolationReport | null;
    synthesisCandidate?: {
      publishedSummary: string;
      groundTruth: SynthesisGroundTruthSnapshot;
      llmAuditReport?: SynthesisAuditReport;
    };
  }): SATYAVerificationReport {
    this.policy.assertInvariant();

    const effectiveCorpusReceipts =
      params.corpusReceipts !== undefined ? params.corpusReceipts : this.boundCorpusReceipts;
    const accessRecords = params.accessRecords ?? [];
    const activeRevocationVetos =
      params.revocationState && params.revocationState.activeRevocationsCount > 0
        ? [
            `Revogação F23 ativa (${params.revocationState.revokedNodeIds.length} nó(s) invalidados; exportação ${params.revocationState.exportBlocked ? 'bloqueada' : 'sob revisão'}).`,
          ]
        : [];
    const isolationVetos =
      params.isolationReport && !params.isolationReport.isolationPassed
        ? params.isolationReport.violations
        : [];
    const effectiveVetoViolations = Array.from(
      new Set([...params.vetoViolations, ...activeRevocationVetos, ...isolationVetos]),
    );

    const semanticCheck = this.semanticValidator.validateCells(params.cells);
    const claimsCheck = this.semanticValidator.validateClaims(params.claims);
    const contractCheck = params.taskContract ? validateSATYATaskContract(params.taskContract) : { valid: true, issues: [] };
    const refutation = this.refutationEngine.runAdversarialChecks({
      cells: params.cells,
      claims: params.claims,
    });
    const nonRealCells = params.cells.filter((c) => c.data_nature !== 'REAL');
    const allNonRealMarked = nonRealCells.every(
      (c) => Boolean(c.provenance?.susDisclaimer) && c.epistemic_state !== 'OBSERVADO',
    );

    // Evaluate real 8-factor Adm(e,c) + Support(E_c,c) for every claim (NC04)
    const supportEvaluations = params.claims.map((cl) =>
      this.evidenceValidator.evaluateSupport(cl, params.evidences, accessRecords),
    );
    const unsupportedClaimIds = supportEvaluations.filter((s) => !s.supported).map((s) => s.claimId);

    const compiledObligations = this.obligationCompiler.compileBaseObligations({
      taskId: params.taskId,
      corpusReceipts: effectiveCorpusReceipts,
      cells: params.cells,
      evidences: params.evidences,
      claims: params.claims,
      supportEvaluations,
      mathChecksPassed:
        params.mathChecksPassed &&
        semanticCheck.valid &&
        claimsCheck.valid &&
        contractCheck.valid &&
        refutation.refutedItems.length === 0,
      logicChecksPassed: params.logicChecksPassed,
      hasSyntheticOrImputed: nonRealCells.length > 0,
      allNonRealMarked,
      vetoViolations: effectiveVetoViolations,
    });

    if (params.isolationReport) {
      const iso = params.isolationReport;
      const isoNow = new Date().toISOString();
      const isoBlockedMissingReal = iso.syntheticFallbackBlocked;
      const isoOk = iso.isolationPassed && !isoBlockedMissingReal;
      compiledObligations.push({
        id: 'OBL-07',
        version: 1,
        domain: 'GOVERNANCE',
        description: 'Segregação de origens e conformidade do modo operacional sem contaminação entre real e simulado (NC05, §13)',
        status: !iso.isolationPassed ? 'FAIL' : isoBlockedMissingReal ? 'INSUFFICIENT' : 'PASS',
        applicability: 1,
        resultValue: !iso.isolationPassed ? 0 : isoBlockedMissingReal ? '⊥' : 1,
        witness: isoOk
          ? `Segregação ${iso.requestedMode} íntegra (real=${iso.realCellsCount}, sintético=${iso.syntheticCellsCount}, natureza=${iso.effectiveDataNature}).`
          : !iso.isolationPassed
            ? iso.violations.join(' | ')
            : `Verificação restrita em modo REAL sem registros oficiais primários bloqueou complementação sintética (real=${iso.realCellsCount}).`,
        witnessRecord: isoOk
          ? {
              witnessId: `WIT-${params.taskId}-OBL07`,
              targetId: 'OBL-07',
              version: 1,
              artifactRef: `ModeIsolationGuard:${params.taskId}:${iso.requestedMode}`,
              contentSummary: `real=${iso.realCellsCount} (${iso.realRatioPct}%), sintético=${iso.syntheticCellsCount} (${iso.syntheticRatioPct}%), natureza=${iso.effectiveDataNature}`,
              scope: 'mode_isolation_nc05',
              verifiedAt: isoNow,
              isStale: false,
            }
          : null,
        refutationAttempted: true,
        refutationResult: isoOk
          ? 'Sem contaminação entre informações oficiais e simuladas.'
          : 'Bloqueio fail-closed acionado (NC05).',
        epistemicState: isoBlockedMissingReal ? 'INSUFICIENTE' : 'CALCULADO',
      });
    }

    // OBL-08 (NC08 / §26): Post-generation audit of the published synthesis buffer
    let publishedAudit: SynthesisAuditReport | null = null;
    if (params.synthesisCandidate) {
      publishedAudit = auditGeneratedSynthesis(
        params.synthesisCandidate.publishedSummary,
        params.synthesisCandidate.groundTruth,
        {
          sourceMode:
            params.synthesisCandidate.llmAuditReport?.outcome === 'ACCEPTED_GEMINI'
              ? 'GEMINI'
              : 'DETERMINISTIC_DEMO',
          rawCandidateTextForHash:
            params.synthesisCandidate.llmAuditReport?.rawCandidateSha256 ?? null,
          isDeterministicFallback:
            params.synthesisCandidate.llmAuditReport?.outcome === 'REJECTED_FALLBACK_DETERMINISTIC',
        },
      );
      const synNow = new Date().toISOString();
      compiledObligations.push({
        id: 'OBL-08',
        version: 1,
        domain: 'GOVERNANCE',
        description: 'Auditoria pós-geração em buffer da síntese publicada e composição MP22 (NC08, §26)',
        status: publishedAudit.passed ? 'PASS' : 'FAIL',
        applicability: 1,
        resultValue: publishedAudit.passed ? 1 : 0,
        witness: publishedAudit.passed
          ? `Síntese publicada aprovada (${publishedAudit.outcome}, sha256=${publishedAudit.publishedSummarySha256.slice(0, 16)}…, buffered=true, logitsControlClaimed=false).`
          : `Síntese publicada reprovada (${publishedAudit.findings.map((f) => f.code).join(', ')}).`,
        witnessRecord: publishedAudit.passed
          ? {
              witnessId: `WIT-${params.taskId}-OBL08`,
              targetId: 'OBL-08',
              version: 1,
              artifactRef: `SynthesisAuditor:${publishedAudit.auditId}`,
              contentSummary: `outcome=${publishedAudit.outcome}; sha256=${publishedAudit.publishedSummarySha256}; claimedApproved=${String(publishedAudit.claimedApproved)}; claimedOfficialSUS=${String(publishedAudit.claimedOfficialSUS)}`,
              scope: 'post_generation_synthesis_nc08',
              verifiedAt: synNow,
              isStale: false,
            }
          : null,
        refutationAttempted: true,
        refutationResult: publishedAudit.passed
          ? 'Zero desvios numéricos, de origem ou de aprovação na síntese publicada.'
          : publishedAudit.findings.map((f) => f.message).join(' | '),
        epistemicState: 'CALCULADO',
      });
    }

    const f22 = this.verificationGate.evaluateF22(compiledObligations, {
      registryComplete: true,
      registryAuthorized: true,
    });

    // MP21 self-check on Gate F22 discrimination using real structured ObligationWitness
    const now = new Date().toISOString();
    const discrimination = this.witnessVerifier.verifyDiscrimination<ObligationRecord[]>(
      'VerificationGate.F22',
      (obs) => this.verificationGate.evaluateF22(obs).passed,
      [
        {
          id: 'W-OK',
          version: 1,
          domain: 'MATH',
          description: 'ok',
          status: 'PASS',
          applicability: 1,
          resultValue: 1,
          witness: '1=1',
          witnessRecord: {
            witnessId: 'WIT-MP21-OK',
            targetId: 'W-OK',
            version: 1,
            artifactRef: 'MP21:positive',
            contentSummary: '1=1 verificado',
            scope: 'mp21_self_check',
            verifiedAt: now,
          },
          refutationAttempted: true,
          refutationResult: 'ok',
          epistemicState: 'CALCULADO',
        },
      ],
      [
        {
          id: 'W-BAD',
          version: 1,
          domain: 'MATH',
          description: 'fail',
          status: 'FAIL',
          applicability: 1,
          resultValue: 0,
          witness: '1=0',
          witnessRecord: {
            witnessId: 'WIT-MP21-BAD',
            targetId: 'W-BAD',
            version: 1,
            artifactRef: 'MP21:negative',
            contentSummary: '1=0 refutado',
            scope: 'mp21_self_check',
            verifiedAt: now,
          },
          refutationAttempted: true,
          refutationResult: 'fail',
          epistemicState: 'CALCULADO',
        },
      ],
    );

    // MP22 output composition check evaluated dynamically from actual published synthesis audit (NC08)
    const outputCheck = this.releaseGate.checkOutputComposition({
      gatePassed: f22.passed,
      dataNature: params.dataNature,
      claimedApproved: publishedAudit ? publishedAudit.claimedApproved : false,
      claimedOfficialSUS: publishedAudit ? publishedAudit.claimedOfficialSUS : false,
      postAuditPassed: publishedAudit ? publishedAudit.passed : undefined,
      postAuditViolations: publishedAudit ? publishedAudit.findings.map((f) => f.code) : undefined,
    });

    const audit = this.auditEngine.runAuditAL({
      taskId: params.taskId,
      taskContract: params.taskContract ?? null,
      corpusReceipts: effectiveCorpusReceipts,
      obligations: f22.evaluatedObligations,
      cells: params.cells,
      claims: params.claims,
      evidences: params.evidences,
      accessRecords,
      supportEvaluations,
      gatePassed: f22.passed,
      verifierDiscriminating: discrimination.discriminating,
      outputConsistent: outputCheck.consistent,
      refutedItems: refutation.refutedItems,
    });

    const obl00 = f22.evaluatedObligations.find((o) => o.id === 'OBL-00');
    const satyaOperationalStatus: SATYAOperationalStatus =
      params.isolationReport?.syntheticFallbackBlocked && params.isolationReport.realCellsCount === 0
        ? 'ACESSO_INDISPONÍVEL'
        : params.isolationReport?.syntheticFallbackBlocked
          ? 'PROCESSAMENTO_INCOMPLETO'
          : obl00?.status === 'INSUFFICIENT'
            ? 'PROCESSAMENTO_INCOMPLETO'
            : params.cells.some((c) => c.satya_operational_status === 'ACESSO_INDISPONÍVEL')
              ? 'ACESSO_INDISPONÍVEL'
              : 'PROCESSADO';

    return {
      taskId: params.taskId,
      kernelVersion: this.policy.kernelVersion,
      satyaActive: true,
      releaseGlobal: false,
      gateF22Passed: f22.passed,
      gateProduct: f22.gateProduct,
      overallStatus: f22.overallStatus,
      satyaOperationalStatus,
      obligations: f22.evaluatedObligations,
      auditAxes: audit.axes,
      auditIntegrityPassed: audit.integrityPassed,
      evidenceSupportSummary: {
        claimsEvaluated: params.claims.length,
        claimsSupported: params.claims.length - unsupportedClaimIds.length,
        unsupportedClaimIds,
      },
      revocationsCount:
        params.revocationState?.revokedNodeIds.length ??
        params.claims.filter((c) => c.revoked).length + params.cells.filter((c) => c.revoked).length,
      verifierDiscriminationChecked: discrimination.discriminating,
      outputCompositionConsistent: outputCheck.consistent,
      corpusReceipts: {
        ingestionReceiptId: effectiveCorpusReceipts?.ingestionReceipt?.receiptId ?? null,
        reconciliationReceiptId: effectiveCorpusReceipts?.reconciliationReceipt?.receiptId ?? null,
        corpusSnapshotHash: effectiveCorpusReceipts?.ingestionReceipt?.corpusSnapshotHash ?? null,
        verified: obl00?.passFactor === 1,
        reason: obl00?.witness ?? 'Recibo do corpus não avaliado.',
      },
      timestamp: new Date().toISOString(),
    };
  }
}

export const satyaKernel = new SATYAKernel();
