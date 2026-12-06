/**
 * MISUS — Cross-System Normative Traceability, ED16 Integrity & Gap Inventory Engine (P19)
 *
 * Performs live, zero-shortcut cross-module verification across:
 *   XAUD-01: Corpus SHA-256 (§02), Phase 1/2 receipts & SATYA 2.0 ↔ Livro B exact byte identity (XDOC-001)
 *   XAUD-02: Corrective Ledger NC01–NC20 (honest separation between implementation & live test execution)
 *   XAUD-03: Architecture ED01–ED16, 20 MI01–MI20, 16 MIS-01–MIS-16, Metamatrix K (400 cells, diag != I) & Hyperedges H1–H5
 *   XAUD-04: Non-compensatory Axioms AX01–AX12, isolated Plans A–G fixtures (NC06) & mode isolation (NC05)
 *   XAUD-05: MathematicalKernel F01–F23 (NC13), OCDE/JRC S01–S10 (NC12) & ED12 ScientificRouter separation (NC19)
 *   XAUD-06: TokenBudgetManager zero fabricated vendor limits & SHA-256 checkpoint integrity chain (NC16 + NC08)
 *   XAUD-07: Universal HTTP Security Gate (NC18), CSV/XSS/SSRF/anti-replay hardening & locked release_global=false
 *   XAUD-08: Explicit Semantic Gap Inventory (coverage_semantic < 100% honesty & 25 non-pactuated candidate institutions)
 */
import type {
  CorpusReadReport,
  CrossAuditCheckEntry,
  CrossAuditDossierReport,
  SemanticGapInventorySummary,
} from '../../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../../shared/contracts/misus.ts';
import {
  AXIOMS_AX,
  CANDIDATE_INSTITUTIONS,
  CANDIDATE_SUS_SOURCES,
  HYPEREDGES_H,
  OCDE_STEPS,
  ROUTES_METAMATRIX,
  TRANSFORMATION_ROUTINES_TR,
} from '../../shared/registry/catalogs.ts';
import { tokenBudgetManager } from '../ai/TokenBudgetManager.ts';
import { corpusReader } from '../corpus/CorpusReader.ts';
import { ED_ARCHITECTURE_BINDINGS, sha256Canonical } from '../data/TransformationEngine.ts';
import { auditCatalogIntegrity } from '../matrices/MatrixContractEngine.ts';
import { buildMetamatrixGrid20x20 } from '../matrices/MetaMatrixEngine.ts';
import { F01_F23_MATHEMATICAL_CATALOG } from '../methods/MathematicalKernel.ts';
import { getScientificMethodCatalog } from '../methods/ScientificMethodsEngine.ts';
import { satyaKernel } from '../satya/SATYAKernel.ts';
import { getIsolatedDemoScenarioFixture } from '../scenarios/ScenarioOptimizerEngine.ts';
import {
  ALLOWED_PUBLIC_OFFICIAL_HOSTS,
  antiReplayRegistry,
  blockedGovernanceBypassCount,
  sanitizeMarkdownText,
} from '../security/SecurityHardening.ts';

export interface CrossAuditInputsOverride {
  corpusReport?: CorpusReadReport;
  forceReleaseGlobalTrue?: boolean;
  simulateNonPactuatedViolation?: boolean;
  simulateFabricatedVendorLimits?: boolean;
}

class CrossAuditEngine {
  private lastReport: CrossAuditDossierReport | null = null;
  private runCounter = 0;

  public getCachedReport(): CrossAuditDossierReport | null {
    return this.lastReport;
  }

  public buildSemanticGapInventory(corpusReport: CorpusReadReport): SemanticGapInventorySummary {
    const allSections = corpusReport.documents.flatMap((d) => d.sections);
    const historicalTestsSeparated = allSections.filter((s) => s.contentClass === 'HISTORICAL_TEST').length;
    const normativeSectionsTotal = allSections.filter((s) => s.contentClass !== 'HISTORICAL_TEST').length;
    const anchorReconciledCount = corpusReport.coverage.coverage_semantic.numerator;

    // Sections whose body/title maps to rules with typed normative cross-references (MI, MIS, AX, ED, TR, F, S, NC, IA)
    const sectionKeysWithCrossRefs = new Set<string>();
    for (const r of corpusReport.rules) {
      if (r.crossReferences.length > 0 && r.contentClass !== 'HISTORICAL_TEST') {
        sectionKeysWithCrossRefs.add(`${r.sourceDocId}::${r.sectionId}`);
      }
    }
    const crossRefIndexedCount = sectionKeysWithCrossRefs.size;
    const unreconciledProseSectionsCount = Math.max(0, normativeSectionsTotal - anchorReconciledCount);

    // SATYA honesty rule: automated anchor/symbol reconciliation does NOT equal full human line-by-line semantic review.
    const semanticReviewComplete = Boolean(corpusReport.reconciliationReceipt.semanticReviewComplete);

    return {
      totalSections: allSections.length,
      historicalTestsSeparated,
      normativeSectionsTotal,
      anchorReconciledCount,
      crossRefIndexedCount,
      unreconciledProseSectionsCount,
      coverageSemanticPct: corpusReport.coverage.coverage_semantic.pct,
      semanticReviewComplete,
      preservedInstitutionalGaps: [
        {
          gapId: 'GAP-SEM-CORPUS',
          category: 'SEMANTIC_CORPUS',
          title: `Revisão semântica integral linha-a-linha em aberto (${corpusReport.coverage.coverage_semantic.pct}% reconciliado por âncoras)`,
          honestyNote: `${unreconciledProseSectionsCount} de ${normativeSectionsTotal} seções não-históricas permanecem sem certificação semântica manual completa; indexação UTF-8 (100%) não é declarada como compreensão integral.`,
        },
        {
          gapId: 'GAP-MAPP-08',
          category: 'METHODOLOGICAL_GAP',
          title: 'Lacuna preservada MAPP-08 (uso decisório efetivo das avaliações)',
          honestyNote: 'Bloqueada em runtime até fornecimento de evidência documental primária de uso decisório institucional.',
        },
        {
          gapId: 'GAP-INST-PACT',
          category: 'INSTITUTIONAL_PACTUATION',
          title: `${CANDIDATE_INSTITUTIONS.length} instituições e ${CANDIDATE_SUS_SOURCES.length} fontes públicas sem pactuação formal`,
          honestyNote: 'Nenhuma entidade do SUS está pactuada; conectores restritos (DATASUS/RNDS/SIOPS) não possuem credenciais oficiais.',
        },
        {
          gapId: 'GAP-OPS-PERSIST',
          category: 'OPERATIONAL_PERSISTENCE',
          title: 'Persistência em memória de processo e limites externos de cota não verificados',
          honestyNote: 'Tarefas, snapshots bitemporais e checkpoints residem em memória de execução; limites de modelo Gemini são guardrails locais (LOCAL_APP_OPERATIONAL_CAP).',
        },
      ],
    };
  }

  public runCrossAudit(override?: CrossAuditInputsOverride): CrossAuditDossierReport {
    const corpusReport =
      override?.corpusReport ?? corpusReader.getCachedReport() ?? corpusReader.readAuthorizedCorpus();

    if (!override?.corpusReport) {
      satyaKernel.bindCorpusReceipts(corpusReader.getReceiptBundle());
    }

    const ledger = corpusReader.getCorrectiveLedger();
    const catalogAudit = auditCatalogIntegrity();
    const grid20x20 = buildMetamatrixGrid20x20();
    const methodCatalog = getScientificMethodCatalog();
    const usageState = tokenBudgetManager.getState();
    const checkpoints = tokenBudgetManager.getCheckpoints();
    const demoFixture = getIsolatedDemoScenarioFixture();

    // Verify SHA-256 chain of all stored checkpoints
    const checkpointReports = checkpoints.map((cp) => tokenBudgetManager.verifyCheckpoint(cp.checkpointId));
    const allCheckpointsValid = checkpointReports.every((r) => Boolean(r && r.valid));

    // Verify XDOC-001 (SATYA 2.0 standalone === SATYA IA Livro B)
    const xdoc001 = corpusReport.reconciliationReceipt.crossDocReconciliations.find((x) => x.id === 'XDOC-001');
    const corpusOk =
      corpusReport.phase1Status === 'PASS' &&
      corpusReport.phase2Status === 'PASS' &&
      corpusReport.ingestionReceipt.allExpectedFilesPresent &&
      corpusReport.ingestionReceipt.allExpectedHashesMatched &&
      corpusReport.ingestionReceipt.allUtf8Valid &&
      !corpusReport.ingestionReceipt.anyTruncatedOrCorrupted &&
      Boolean(xdoc001 && xdoc001.relation === 'EXACT_EMBED' && xdoc001.sha256A === xdoc001.sha256B);

    const implementedNCs = ledger.filter((e) => e.status === 'IMPLEMENTADO' || e.status === 'TESTADO').length;
    const testedNCs = ledger.filter((e) => e.status === 'TESTADO').length;
    const ledgerOk = ledger.length === 20 && implementedNCs === 20;

    const edImplementedCount = ED_ARCHITECTURE_BINDINGS.filter((e) => e.maturity === 'IMPLEMENTADO').length;
    const metamatrixOk =
      catalogAudit.valid &&
      catalogAudit.matrixCount === 20 &&
      catalogAudit.profileCount === 16 &&
      ROUTES_METAMATRIX.length === 8 &&
      ED_ARCHITECTURE_BINDINGS.length === 16 &&
      edImplementedCount === 16 &&
      grid20x20.dimension === 20 &&
      grid20x20.totalCells === 400 &&
      grid20x20.diagonalCount === 20 &&
      grid20x20.diagonalIsIdentity === false &&
      HYPEREDGES_H.length === 5;

    const axiomsAndFixtureOk =
      AXIOMS_AX.length === 12 &&
      TRANSFORMATION_ROUTINES_TR.length === 13 &&
      demoFixture.dataNature === 'SINTÉTICO' &&
      demoFixture.plans.length === 7 &&
      demoFixture.plans.every((p) => p.isIsolatedDemoFixture === true);

    const mathAndScienceOk =
      F01_F23_MATHEMATICAL_CATALOG.length === 23 &&
      OCDE_STEPS.length === 10 &&
      methodCatalog.executableCount > 0 &&
      methodCatalog.catalogOnlyCount > 0 &&
      methodCatalog.blockedByCorpusGapCount > 0 &&
      methodCatalog.executableCount < methodCatalog.totalMethods;

    const vendorLimitsHonest = override?.simulateFabricatedVendorLimits
      ? false
      : usageState.vendorLimitsVerified === false || usageState.policy.vendorLimits !== null;
    const budgetAndSynthesisOk =
      usageState.limitOrigin === 'LOCAL_APP_OPERATIONAL_CAP' &&
      vendorLimitsHonest &&
      allCheckpointsValid &&
      satyaKernel.policy.satyaActive === true;

    const effectiveReleaseGlobal = override?.forceReleaseGlobalTrue ? true : satyaKernel.policy.releaseGlobal;
    const securityOk =
      effectiveReleaseGlobal === false &&
      satyaKernel.policy.satyaActive === true &&
      ALLOWED_PUBLIC_OFFICIAL_HOSTS.size >= 4;

    const allInstitutionsNonPactuated = override?.simulateNonPactuatedViolation
      ? false
      : CANDIDATE_INSTITUTIONS.length === 25 &&
        CANDIDATE_INSTITUTIONS.every((i) => i.status === 'CANDIDATA — NÃO PACTUADA') &&
        CANDIDATE_SUS_SOURCES.every((s) => s.status === 'CANDIDATA — NÃO PACTUADA');

    const semanticGapInventory = this.buildSemanticGapInventory(corpusReport);
    const semanticHonestyOk =
      allInstitutionsNonPactuated &&
      semanticGapInventory.semanticReviewComplete === false &&
      semanticGapInventory.coverageSemanticPct > 0 &&
      semanticGapInventory.coverageSemanticPct < 100 &&
      semanticGapInventory.preservedInstitutionalGaps.length >= 4;

    const checks: CrossAuditCheckEntry[] = [
      {
        id: 'XAUD-01',
        domain: 'CORPUS_CRYPTO',
        title: 'Integridade do Corpus §02 SHA-256, UTF-8, Fases 1/2 e XDOC-001 (SATYA 2.0 ↔ Livro B)',
        status: corpusOk ? 'PASS' : 'FAIL',
        expected: '5/5 SHA-256 §02 conferidos, 0 truncamento, XDOC-001=EXACT_EMBED',
        observed: `${corpusReport.totalFiles}/5 arquivos (${corpusReport.totalBytes} B), XDOC-001=${xdoc001?.relation ?? 'AUSENTE'}`,
        witnessRef: `${corpusReport.ingestionReceipt.receiptId} | ${corpusReport.reconciliationReceipt.receiptId}`,
        blocking: true,
      },
      {
        id: 'XAUD-02',
        domain: 'CORRECTIVE_LEDGER',
        title: 'Ledger Corretivo NC01–NC20 com contagem honesta de testes em sessão',
        status: ledgerOk ? 'PASS' : 'FAIL',
        expected: '20/20 NCs IMPLEMENTADAS; coverage_test rastreada sem proxies históricos',
        observed: `${implementedNCs}/20 IMPLEMENTADO · ${testedNCs}/20 TESTADO nesta sessão`,
        witnessRef: `NC01..NC20 (${corpusReport.rules.length} regras indexadas)`,
        blocking: true,
      },
      {
        id: 'XAUD-03',
        domain: 'METAMATRIX_CONTRACTS',
        title: 'Arquitetura ED01–ED16, 20 Matrizes MI01–MI20, 16 Perfis MIS, K 20×20 e H1–H5',
        status: metamatrixOk ? 'PASS' : 'FAIL',
        expected: '16/16 ED, 20 MI, 16 MIS, 8 rotas, 400 células K (diagonal≠I), 5 hiperarestas H',
        observed: `${edImplementedCount}/16 ED · ${catalogAudit.matrixCount} MI · ${catalogAudit.profileCount} MIS · ${grid20x20.totalCells} células K · ${HYPEREDGES_H.length} H`,
        witnessRef: `auditCatalogIntegrity.valid=${catalogAudit.valid}`,
        blocking: true,
      },
      {
        id: 'XAUD-04',
        domain: 'AXIOMS_AND_ISOLATION',
        title: 'Axiomas não-compensatórios AX01–AX12, TR01–TR13 e fixture Planos A–G isolada (NC06)',
        status: axiomsAndFixtureOk ? 'PASS' : 'FAIL',
        expected: '12 AX, 13 TR, 7 planos A–G estritamente SINTÉTICO & isIsolatedDemoFixture=true',
        observed: `${AXIOMS_AX.length} AX · ${TRANSFORMATION_ROUTINES_TR.length} TR · ${demoFixture.plans.length} planos isolados (${demoFixture.fixtureId})`,
        witnessRef: demoFixture.fixtureId,
        blocking: true,
      },
      {
        id: 'XAUD-05',
        domain: 'MATH_SCIENTIFIC_OCDE',
        title: 'Núcleo F01–F23 (NC13), Motor OCDE S01–S10 (NC12) e separação ED12 CATALOGADO vs TESTADO (NC19)',
        status: mathAndScienceOk ? 'PASS' : 'FAIL',
        expected: '23 fórmulas F01–F23, 10 etapas S01–S10 e separação estrita TESTADO vs CATALOGADO',
        observed: `${F01_F23_MATHEMATICAL_CATALOG.length} F · ${OCDE_STEPS.length} S · ${methodCatalog.executableCount} executáveis / ${methodCatalog.catalogOnlyCount} catalogados / ${methodCatalog.blockedByCorpusGapCount} lacuna corpus`,
        witnessRef: `ED12 (${methodCatalog.totalMethods} métodos catalogados)`,
        blocking: true,
      },
      {
        id: 'XAUD-06',
        domain: 'TOKEN_BUDGET_AND_SYNTHESIS',
        title: 'TokenBudgetManager sem limites fabricados (NC16) & cadeia de checkpoints SHA-256',
        status: budgetAndSynthesisOk ? 'PASS' : 'FAIL',
        expected: 'limitOrigin=LOCAL_APP_OPERATIONAL_CAP, vendorLimits honesto, 100% checkpoints íntegros',
        observed: `origin=${usageState.limitOrigin}, vendorVerified=${usageState.vendorLimitsVerified}, checkpoints=${checkpoints.length} (íntegros=${allCheckpointsValid})`,
        witnessRef: `model=${usageState.policy.model}, Bin=${usageState.Bin}, Bout=${usageState.Bout}`,
        blocking: true,
      },
      {
        id: 'XAUD-07',
        domain: 'SECURITY_HTTP_GATE',
        title: 'Gate Universal HTTP, Anti-Replay, SSRF Allowlist & Trava release_global = false (NC18)',
        status: securityOk ? 'PASS' : 'FAIL',
        expected: 'satyaActive=true, release_global=false imutável, >= 4 hosts oficiais HTTPS permitidos',
        observed: `satyaActive=${satyaKernel.policy.satyaActive}, releaseGlobal=${effectiveReleaseGlobal}, hosts=${ALLOWED_PUBLIC_OFFICIAL_HOSTS.size}, bloqueiosBypass=${blockedGovernanceBypassCount}, nonces=${antiReplayRegistry.getTrackedCount()}`,
        witnessRef: `Kernel ${satyaKernel.policy.kernelVersion}`,
        blocking: true,
      },
      {
        id: 'XAUD-08',
        domain: 'SEMANTIC_GAPS_AND_PACTUATION',
        title: 'Declaração honesta de lacunas semânticas (<100%) e 25 instituições não pactuadas',
        status: semanticHonestyOk ? 'PASS' : 'FAIL',
        expected: 'semanticReviewComplete=false, coverage_semantic < 100%, 25/25 CANDIDATA — NÃO PACTUADA',
        observed: `coverage_semantic=${semanticGapInventory.coverageSemanticPct}% (${semanticGapInventory.anchorReconciledCount}/${semanticGapInventory.normativeSectionsTotal} seções), lacunas=${semanticGapInventory.preservedInstitutionalGaps.length}, instituições=${CANDIDATE_INSTITUTIONS.length}`,
        witnessRef: `${semanticGapInventory.historicalTestsSeparated} blocos HISTORICAL_TEST isolados`,
        blocking: true,
      },
    ];

    const checksPassed = checks.filter((c) => c.status === 'PASS').length;
    const checksFailed = checks.filter((c) => c.status === 'FAIL').length;
    const generatedAt = new Date().toISOString();
    this.runCounter += 1;

    const unsignedPayload = {
      stage: 'P19' as const,
      satyaActive: true as const,
      releaseGlobal: false as const,
      checksPassed,
      checksFailed,
      checks,
      semanticGapInventory,
      corpusSnapshotHash: corpusReport.ingestionReceipt.corpusSnapshotHash,
      ingestionReceiptId: corpusReport.ingestionReceipt.receiptId,
      reconciliationReceiptId: corpusReport.reconciliationReceipt.receiptId,
    };

    const dossierSha256 = sha256Canonical(unsignedPayload);
    const report: CrossAuditDossierReport = {
      auditId: `XAUDIT-P19-v${this.runCounter}-${dossierSha256.slice(0, 12)}`,
      stage: 'P19',
      generatedAt,
      satyaActive: true,
      releaseGlobal: false,
      overallVerdict: checksFailed === 0 ? 'INTEGRO_COM_LACUNAS_DECLARADAS' : 'BLOQUEADO_INCONSISTENCIA',
      totalChecks: checks.length,
      checksPassed,
      checksFailed,
      gapsDeclaredCount: semanticGapInventory.preservedInstitutionalGaps.length,
      checks,
      semanticGapInventory,
      corpusSnapshotHash: corpusReport.ingestionReceipt.corpusSnapshotHash,
      ingestionReceiptId: corpusReport.ingestionReceipt.receiptId,
      reconciliationReceiptId: corpusReport.reconciliationReceipt.receiptId,
      dossierSha256,
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    };

    if (!override) {
      this.lastReport = report;
    }
    return report;
  }

  public exportCrossAuditDossier(
    report: CrossAuditDossierReport,
    format: 'json' | 'markdown',
  ): { contentType: string; fileName: string; body: string } {
    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        fileName: `${report.auditId}_cross_audit.json`,
        body: JSON.stringify(
          {
            governance: {
              stage: 'P19',
              satyaActive: true,
              releaseGlobal: false,
              dossierSha256: report.dossierSha256,
              mandatoryDisclaimer: MANDATORY_SUS_DISCLAIMER,
            },
            report,
          },
          null,
          2,
        ),
      };
    }

    const mdLines = [
      `# Dossiê de Auditoria Cruzada Normativa MISUS — Etapa P19`,
      '',
      `> **ID da Auditoria:** \`${sanitizeMarkdownText(report.auditId)}\``,
      `> **Veredito:** \`${report.overallVerdict}\` (${report.checksPassed}/${report.totalChecks} PASS | ${report.checksFailed} FAIL)`,
      `> **GOVERNANÇA:** SATYA ATIVO | \`release_global=false\` | \`dossierSha256=${report.dossierSha256}\``,
      `> **AVISO OBRIGATÓRIO:** ${MANDATORY_SUS_DISCLAIMER}`,
      '',
      `## 1. Matriz de Rastreabilidade Cruzada (XAUD-01..XAUD-08)`,
      `| ID | Domínio | Verificação | Status | Observado | Testemunho |`,
      `|---|---|---|---|---|---|`,
      ...report.checks.map(
        (c) =>
          `| ${c.id} | ${c.domain} | ${sanitizeMarkdownText(c.title)} | ${c.status} | ${sanitizeMarkdownText(c.observed)} | ${sanitizeMarkdownText(c.witnessRef)} |`,
      ),
      '',
      `## 2. Inventário Honesto de Lacunas Semânticas e Institucionais`,
      `- **Seções totais no corpus:** ${report.semanticGapInventory.totalSections} (${report.semanticGapInventory.historicalTestsSeparated} blocos \`HISTORICAL_TEST\` separados)`,
      `- **Seções não-históricas:** ${report.semanticGapInventory.normativeSectionsTotal} | **Reconciliadas por âncora (Fase 2):** ${report.semanticGapInventory.anchorReconciledCount} (${report.semanticGapInventory.coverageSemanticPct}%) | **Seções indexadas com referências tipadas:** ${report.semanticGapInventory.crossRefIndexedCount}`,
      `- **Revisão semântica integral completa:** \`${String(report.semanticGapInventory.semanticReviewComplete)}\` (mantida honesta; leitura de bytes não equivale a compreensão integral)`,
      '',
      ...report.semanticGapInventory.preservedInstitutionalGaps.map(
        (g) => `- **${g.gapId} [${g.category}] — ${sanitizeMarkdownText(g.title)}:** ${sanitizeMarkdownText(g.honestyNote)}`,
      ),
      '',
      `---`,
      `*Exportado por MISUS CrossAuditEngine & ED16 em ${report.generatedAt}. ${MANDATORY_SUS_DISCLAIMER}*`,
    ];

    return {
      contentType: 'text/markdown; charset=utf-8',
      fileName: `${report.auditId}_cross_audit.md`,
      body: mdLines.join('\n'),
    };
  }
}

export const crossAuditEngine = new CrossAuditEngine();
