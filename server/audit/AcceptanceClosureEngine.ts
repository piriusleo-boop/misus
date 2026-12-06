/**
 * MISUS — Final Acceptance & P00–P20 Closure Engine (P20)
 *
 * Executes live end-to-end verification (126-test suite + P19 cross-audit) ONLY upon explicit user action,
 * audits every stage P00–P20 against verified ledger/test/cross-audit evidence, and permanently locks
 * release_global = false with transparent institutional & semantic restrictions.
 */
import type {
  AcceptanceStageEntry,
  CrossAuditDossierReport,
  FinalAcceptanceReport,
  FullVerificationSuiteReport,
} from '../../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../../shared/contracts/misus.ts';
import { CANDIDATE_INSTITUTIONS } from '../../shared/registry/catalogs.ts';
import { corpusReader } from '../corpus/CorpusReader.ts';
import { sha256Canonical } from '../data/TransformationEngine.ts';
import { satyaKernel } from '../satya/SATYAKernel.ts';
import { sanitizeMarkdownText } from '../security/SecurityHardening.ts';
import { runFullVerificationSuite } from '../tests/TestSuiteRunner.ts';
import { crossAuditEngine } from './CrossAuditEngine.ts';

interface StageDefinition {
  stage: string;
  title: string;
  ncIds: string[];
  requiredCrossCheckId: string;
  requiredTestPrefixes: string[];
}

const STAGE_DEFINITIONS_P00_P20: StageDefinition[] = [
  { stage: 'P00', title: 'Fundação arquitetural sem autoexecução', ncIds: [], requiredCrossCheckId: 'XAUD-07', requiredTestPrefixes: ['MP18'] },
  { stage: 'P01', title: 'CorpusReader duas fases (§02 SHA-256) e SATYA fail-closed', ncIds: ['NC01', 'NC02'], requiredCrossCheckId: 'XAUD-01', requiredTestPrefixes: ['MP01', 'MP02', 'MP03', 'T01'] },
  { stage: 'P02', title: '14 taxonomias fechadas SATYA §03 e máscaras celulares', ncIds: ['NC09'], requiredCrossCheckId: 'XAUD-03', requiredTestPrefixes: ['RC01', 'RC02'] },
  { stage: 'P03', title: 'Gate F22 não-compensatório, Adm(e,c) 8 fatores e Auditoria A–L', ncIds: ['NC03', 'NC04', 'NC14'], requiredCrossCheckId: 'XAUD-02', requiredTestPrefixes: ['MP11', 'MP21', 'T02', 'T30'] },
  { stage: 'P04', title: 'Revogação em grafo DAG F23 AND/OR e bloqueio de exportação', ncIds: ['NC17'], requiredCrossCheckId: 'XAUD-02', requiredTestPrefixes: ['MP15', 'T31', 'RC19'] },
  { stage: 'P05', title: 'MISUS-DATA 6 camadas, bitemporalidade, ED01–ED16 e TR01–TR13', ncIds: ['NC11'], requiredCrossCheckId: 'XAUD-03', requiredTestPrefixes: ['MP13', 'RC20'] },
  { stage: 'P06', title: 'Isolamento estrito REAL/SINTÉTICO/HÍBRIDO e execução seletiva', ncIds: ['NC05', 'NC20'], requiredCrossCheckId: 'XAUD-04', requiredTestPrefixes: ['MP05', 'MP10', 'IA-T04'] },
  { stage: 'P07', title: 'Protocolo sintético UNECE/ONS e proveniência por ancestralidade', ncIds: ['NC10'], requiredCrossCheckId: 'XAUD-04', requiredTestPrefixes: ['MP06', 'RC22'] },
  { stage: 'P08', title: 'Motor OCDE/JRC S01–S10, Rubin MI e bloqueio de variância nula', ncIds: ['NC12'], requiredCrossCheckId: 'XAUD-05', requiredTestPrefixes: ['MP09', 'RC24', 'VER-08'] },
  { stage: 'P09', title: 'Contratos tipados 20 matrizes MI01–MI20 e 16 perfis MIS-01–MIS-16', ncIds: [], requiredCrossCheckId: 'XAUD-03', requiredTestPrefixes: ['RC26', 'RC27'] },
  { stage: 'P10', title: 'Metamatriz dirigida K 20×20, Compat_r e hiperarestas H1–H5', ncIds: ['NC07'], requiredCrossCheckId: 'XAUD-03', requiredTestPrefixes: ['MP12', 'RC28', 'VER-06'] },
  { stage: 'P11', title: 'Endurecimento matemático F01–F23 sem coerção silenciosa', ncIds: ['NC13'], requiredCrossCheckId: 'XAUD-05', requiredTestPrefixes: ['MP08', 'RC30'] },
  { stage: 'P12', title: 'Roteador científico ED12 TESTADO vs CATALOGADO vs lacuna', ncIds: ['NC19'], requiredCrossCheckId: 'XAUD-05', requiredTestPrefixes: ['RC32', 'VER-09'] },
  { stage: 'P13', title: 'Otimizador de cenários AX01–AX12 e isolamento Planos A–G', ncIds: ['NC06'], requiredCrossCheckId: 'XAUD-04', requiredTestPrefixes: ['MP14', 'RC33', 'VER-07'] },
  { stage: 'P14', title: 'TokenBudgetManager sem limites fabricados e checkpoints SHA-256', ncIds: ['NC16'], requiredCrossCheckId: 'XAUD-06', requiredTestPrefixes: ['MP04', 'RC35'] },
  { stage: 'P15', title: 'Auditoria pós-geração Gemini e fallback determinístico seguro', ncIds: ['NC08'], requiredCrossCheckId: 'XAUD-06', requiredTestPrefixes: ['MP19', 'MP22', 'VER-04'] },
  { stage: 'P16', title: 'Gate universal HTTP e endurecimento CSV/XSS/SSRF/anti-replay', ncIds: ['NC18'], requiredCrossCheckId: 'XAUD-07', requiredTestPrefixes: ['MP17', 'RC38', 'VER-05'] },
  { stage: 'P17', title: 'Interface autoinstrucional, tooltip 24 campos, aviso SUS e estados vazios', ncIds: [], requiredCrossCheckId: 'XAUD-08', requiredTestPrefixes: ['MP16'] },
  { stage: 'P18', title: 'Suíte executável 126 testes (T/IA-T/MP/RC) e verificadores discriminativos', ncIds: ['NC15'], requiredCrossCheckId: 'XAUD-02', requiredTestPrefixes: ['T34', 'IA-T18', 'RC40'] },
  { stage: 'P19', title: 'Auditoria cruzada normativa XAUD-01..08, manifesto ED16 e lacunas', ncIds: [], requiredCrossCheckId: 'XAUD-01', requiredTestPrefixes: ['MP01', 'MP16'] },
  { stage: 'P20', title: 'Aceitação final P00–P20 e trava permanente release_global = false', ncIds: [], requiredCrossCheckId: 'XAUD-07', requiredTestPrefixes: ['MP18', 'VER-01'] },
];

export interface AcceptanceClosureOverride {
  forceReleaseGlobalTrue?: boolean;
  simulateFailedTest?: boolean;
  simulateCrossAuditFailure?: boolean;
}

class AcceptanceClosureEngine {
  private lastReport: FinalAcceptanceReport | null = null;
  private closureCounter = 0;

  public getCachedReport(): FinalAcceptanceReport | null {
    return this.lastReport;
  }

  public async runAcceptanceClosure(override?: AcceptanceClosureOverride): Promise<FinalAcceptanceReport> {
    const rawSuite: FullVerificationSuiteReport = await runFullVerificationSuite();
    const suite: FullVerificationSuiteReport = override?.simulateFailedTest
      ? { ...rawSuite, passed: rawSuite.total - 1, failed: 1 }
      : rawSuite;

    const crossAudit: CrossAuditDossierReport = crossAuditEngine.runCrossAudit(
      override?.simulateCrossAuditFailure || override?.forceReleaseGlobalTrue
        ? { forceReleaseGlobalTrue: override.forceReleaseGlobalTrue ?? true }
        : undefined,
    );

    const ledger = corpusReader.getCorrectiveLedger();
    const ledgerById = new Map(ledger.map((e) => [e.id, e]));
    const testById = new Map(suite.results.map((r) => [r.id, r]));
    const crossById = new Map(crossAudit.checks.map((c) => [c.id, c]));

    const effectiveReleaseGlobal = override?.forceReleaseGlobalTrue ? true : satyaKernel.policy.releaseGlobal;
    const allInstitutionsNonPactuated =
      CANDIDATE_INSTITUTIONS.length === 25 &&
      CANDIDATE_INSTITUTIONS.every((i) => i.status === 'CANDIDATA — NÃO PACTUADA');
    const semanticHonestyPreserved =
      crossAudit.semanticGapInventory.semanticReviewComplete === false &&
      crossAudit.semanticGapInventory.coverageSemanticPct > 0 &&
      crossAudit.semanticGapInventory.coverageSemanticPct < 100;

    const suiteOk =
      suite.failed === 0 &&
      suite.passed === suite.total &&
      suite.total === 126 &&
      suite.allVerifiersDiscriminative &&
      suite.allDegenerateVerifiersCaught;

    const crossOk =
      crossAudit.overallVerdict === 'INTEGRO_COM_LACUNAS_DECLARADAS' &&
      crossAudit.checksFailed === 0 &&
      effectiveReleaseGlobal === false &&
      satyaKernel.policy.satyaActive === true &&
      semanticHonestyPreserved &&
      allInstitutionsNonPactuated;

    const stages: AcceptanceStageEntry[] = STAGE_DEFINITIONS_P00_P20.map((def) => {
      const ncPassed = def.ncIds.every((id) => ledgerById.get(id)?.status === 'TESTADO');
      const testsPassed = def.requiredTestPrefixes.every((tid) => testById.get(tid)?.status === 'PASS');
      const crossPassed = crossById.get(def.requiredCrossCheckId)?.status === 'PASS';

      const stageOk =
        ncPassed &&
        testsPassed &&
        crossPassed &&
        suite.failed === 0 &&
        effectiveReleaseGlobal === false &&
        (def.stage !== 'P20' || (suiteOk && crossOk));

      return {
        stage: def.stage,
        title: def.title,
        ncIds: def.ncIds,
        status: stageOk ? 'CONCLUIDA_VERIFICADA' : 'FALHA',
        evidenceRef: `${def.requiredCrossCheckId} | testes=[${def.requiredTestPrefixes.join(', ')}]`,
      };
    });

    const stagesVerifiedCount = stages.filter((s) => s.status === 'CONCLUIDA_VERIFICADA').length;
    const ncImplemented = ledger.filter((e) => e.status === 'IMPLEMENTADO' || e.status === 'TESTADO').length;
    const ncTested = ledger.filter((e) => e.status === 'TESTADO').length;

    const finalVerdict: FinalAcceptanceReport['finalVerdict'] =
      suiteOk && crossOk && stagesVerifiedCount === 21 && ncImplemented === 20 && ncTested === 20
        ? 'PROTOTIPO_VALIDADO_COM_RESTRICOES_EXPLICITAS'
        : 'BLOQUEADO_FALHA_ACEITACAO';

    const declaredRestrictions = [
      'release_global = false (permanente: este sistema é protótipo científico computacional, não decisão clínica/orçamentária/institucional oficial do SUS).',
      `Revisão semântica integral linha-a-linha dos 5 protocolos permanece parcial (${crossAudit.semanticGapInventory.coverageSemanticPct}% ancorado Fase 2; indexação UTF-8 de 100% não equivale a compreensão integral).`,
      '25 instituições e fontes oficiais catalogadas permanecem estritamente CANDIDATA — NÃO PACTUADA (zero credenciamento DATASUS/RNDS/SIOPS).',
      'Persistência operacional em memória de processo e limites de cota Gemini configurados localmente (LOCAL_APP_OPERATIONAL_CAP; cotas externas de fabricante não verificadas).',
      'Execução automática na inicialização permanece desativada (autoExecutionDisabled = true); toda análise, busca e auditoria exige acionamento explícito do usuário.',
    ];

    const generatedAt = new Date().toISOString();
    this.closureCounter += 1;

    const unsignedPayload = {
      stage: 'P20' as const,
      satyaActive: true as const,
      releaseGlobal: false as const,
      autoExecutionDisabled: true as const,
      finalVerdict,
      stagesVerifiedCount,
      stages,
      ncCoverage: { total: 20 as const, implemented: ncImplemented, tested: ncTested },
      suiteSummary: {
        total: suite.total,
        passed: suite.passed,
        failed: suite.failed,
        allVerifiersDiscriminative: suite.allVerifiersDiscriminative,
        allDegenerateVerifiersCaught: suite.allDegenerateVerifiersCaught,
        version: suite.version,
      },
      crossAuditSummary: {
        auditId: crossAudit.auditId,
        overallVerdict: crossAudit.overallVerdict,
        checksPassed: crossAudit.checksPassed,
        totalChecks: crossAudit.totalChecks,
        gapsDeclaredCount: crossAudit.gapsDeclaredCount,
        dossierSha256: crossAudit.dossierSha256,
      },
      semanticHonestyPreserved,
      allInstitutionsNonPactuated,
    };

    const closureSha256 = sha256Canonical(unsignedPayload);
    const report: FinalAcceptanceReport = {
      closureId: `CLOSURE-P20-v${this.closureCounter}-${closureSha256.slice(0, 12)}`,
      stage: 'P20',
      generatedAt,
      satyaActive: true,
      releaseGlobal: false,
      autoExecutionDisabled: true,
      finalVerdict,
      stagesTotal: 21,
      stagesVerifiedCount,
      stages,
      ncCoverage: {
        total: 20,
        implemented: ncImplemented,
        tested: ncTested,
      },
      suiteSummary: unsignedPayload.suiteSummary,
      crossAuditSummary: unsignedPayload.crossAuditSummary,
      semanticHonestyPreserved,
      allInstitutionsNonPactuated,
      declaredRestrictions,
      closureSha256,
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    };

    if (!override) {
      this.lastReport = report;
    }
    return report;
  }

  public exportClosureReport(
    report: FinalAcceptanceReport,
    format: 'json' | 'markdown',
  ): { contentType: string; fileName: string; body: string } {
    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        fileName: `${report.closureId}_acceptance_closure.json`,
        body: JSON.stringify(
          {
            governance: {
              stage: 'P20',
              satyaActive: true,
              releaseGlobal: false,
              autoExecutionDisabled: true,
              closureSha256: report.closureSha256,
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
      `# Termo de Aceitação Final e Fechamento MISUS — Etapa P20 (P00–P20)`,
      '',
      `> **ID de Fechamento:** \`${sanitizeMarkdownText(report.closureId)}\``,
      `> **Veredito Final:** \`${report.finalVerdict}\``,
      `> **Governança SATYA:** \`satyaActive=true\` | \`release_global=false\` (permanente) | \`autoExecutionDisabled=true\``,
      `> **Provas Ao Vivo:** Suíte ${report.suiteSummary.passed}/${report.suiteSummary.total} PASS · Auditoria Cruzada ${report.crossAuditSummary.checksPassed}/${report.crossAuditSummary.totalChecks} PASS · NCs ${report.ncCoverage.tested}/${report.ncCoverage.total} TESTADAS · Etapas ${report.stagesVerifiedCount}/${report.stagesTotal}`,
      `> **closureSha256:** \`${report.closureSha256}\``,
      `> **AVISO OBRIGATÓRIO:** ${MANDATORY_SUS_DISCLAIMER}`,
      '',
      `## 1. Matriz de Rastreabilidade das 21 Etapas (P00–P20)`,
      `| Etapa | Entrega | NCs | Status | Evidência Verificada |`,
      `|---|---|---|---|---|`,
      ...report.stages.map(
        (s) =>
          `| ${s.stage} | ${sanitizeMarkdownText(s.title)} | ${s.ncIds.join(', ') || 'Estrutural'} | ${s.status} | ${sanitizeMarkdownText(s.evidenceRef)} |`,
      ),
      '',
      `## 2. Restrições Permanentes Declaradas (Zero Atalhos)`,
      ...report.declaredRestrictions.map((r) => `- ${sanitizeMarkdownText(r)}`),
      '',
      `---`,
      `*Emitido por MISUS AcceptanceClosureEngine (P20) em ${report.generatedAt}. ${MANDATORY_SUS_DISCLAIMER}*`,
    ];

    return {
      contentType: 'text/markdown; charset=utf-8',
      fileName: `${report.closureId}_acceptance_closure.md`,
      body: mdLines.join('\n'),
    };
  }
}

export const acceptanceClosureEngine = new AcceptanceClosureEngine();
