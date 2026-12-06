/**
 * MISUS — Science, Institutions, Audit, Reports, Settings & Guide Pages (11–18):
 * 11. Indicadores (OCDE/JRC S01–S10 interactive workbench)
 * 12. Métodos e fórmulas (MathematicalKernel workbench + CONITEC/CIPI/TDM/MAPP/NAYA/LVCRETIVS)
 * 13. Evidências (ACCESS_RECORD, EVIDENCE_LEDGER, CLAIM_LEDGER, F23 DAG Revocation)
 * 14. Instituições ("INSTITUIÇÕES E FONTES" — 25 candidate institutions explicitly non-pactuated)
 * 15. Auditoria SATYA (Auditoria A–L, F22 Gate, live MP01–MP22 + SATYA test suite runner)
 * 16. Relatórios (Full dossier preview + Markdown, CSV, JSON, print-HTML export)
 * 17. Configurações (Token budget bounds, freshness, Gemini model routing — no API key UI, SATYA locked)
 * 18. Guia de utilização (Complete manual, glossary, counterexamples, implementation manifesto)
 */
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import type {
  AnalysisTaskRecord,
  CrossAuditDossierReport,
  FinalAcceptanceReport,
  FormulaExplanation,
  FullVerificationSuiteReport,
  OECDCompositeInput,
  OECDCompositeResult,
  ScientificMethodCatalogSummary,
  TestSuiteGroup,
  TokenBudgetState,
  TokenCheckpoint,
} from '../../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../../shared/contracts/misus.ts';
import {
  CANDIDATE_INSTITUTIONS,
  CANDIDATE_SUS_SOURCES,
  LVCRETIVS_CONTROLS,
  MAPP_RUBRIC_ITEMS,
  NAYA_PRINCIPLES,
  NAYA_PROTOCOL_NOTE,
  OCDE_AGGREGATION_CATALOG,
  OCDE_CAVEATS_D,
  OCDE_IMPUTATION_CATALOG,
  OCDE_STEPS,
  OCDE_WEIGHTING_CATALOG,
  SECTOR_METHODS_SUMMARY,
  SELF_INSTRUCTIONAL_GLOSSARY,
} from '../../shared/registry/catalogs.ts';
import {
  ContextualGuide,
  HonestEmptyState,
  InstitutionalBarChart,
} from '../components/ContextualGuide.tsx';
import { FormulaExplainer } from '../components/FormulaExplainer.tsx';
import { ProvenanceTooltip } from '../components/ProvenanceTooltip.tsx';
import { misusApi } from '../lib/api.ts';

/* ========================= 11. INDICADORES (OCDE/JRC) ========================= */
export const IndicadoresPage: React.FC = () => {
  const [normalization, setNormalization] = useState<OECDCompositeInput['normalization']>('MIN_MAX');
  const [weighting, setWeighting] = useState<OECDCompositeInput['weighting']>('PCA');
  const [aggregation, setAggregation] = useState<OECDCompositeInput['aggregation']>('LINEAR');
  const [imputation, setImputation] = useState<OECDCompositeInput['imputation']>('MULTIPLE_IMPUTATION');
  const [result, setResult] = useState<OECDCompositeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCompute = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await misusApi.computeOECD({
        units: ['Macrorregião Norte', 'Macrorregião Sul', 'Macrorregião Leste', 'Macrorregião Oeste', 'Macrorregião Centro'],
        indicators: [
          { id: 'COB_APS', name: 'Cobertura APS (%)', polarity: 1 },
          { id: 'CAP_SEG', name: 'Capacidade Segura (%)', polarity: 1 },
          { id: 'ESPERA', name: 'Tempo de Espera (dias)', polarity: -1 },
          { id: 'ESTQ_MED', name: 'Disponibilidade Insumos (%)', polarity: 1 },
        ],
        matrix: [
          [74.2, 81.0, 24.5, 88.0],
          [89.5, 92.0, 11.2, 95.0],
          [63.0, null, 36.0, 72.5],
          [81.1, 78.4, 19.0, 84.0],
          [85.4, 86.2, 15.8, null],
        ],
        normalization,
        weighting,
        aggregation,
        imputation,
        seed: 20260401,
        dataNature: 'SINTÉTICO',
        sourceNote: 'Fixture delimitada OCDE/JRC com 2 células ausentes para demonstração de imputação e sensibilidade',
      });
      setResult(res);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao calcular indicador composto OCDE/JRC.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Indicadores Compostos — Metodologia OCDE/JRC (Etapas S01–S10)"
        purpose="Executa imputação (incluindo Imputação Múltipla com regras de Rubin), Alfa de Cronbach, PCA, normalização, agregação linear/geométrica/MCA Condorcet e análise de sensibilidade."
        howToUse={[
          'Configure método de imputação (S03), normalização (S05), ponderação (S06) e agregação (A03, A04 ou A05).',
          'Teste Agregação Geométrica com Min-Max para verificar o acionamento automático da ressalva D05 (domínio x > 0).',
          'Clique em Calcular Indicador Composto OCDE/JRC e inspecione o ProvenanceTooltip (24 campos) e as fórmulas detalhadas.',
        ]}
        expectedOutput="Tabela comparativa Linear × Geométrica × Condorcet com desvio de posto (S07), resumo Rubin MI (M=5) e ProvenanceTooltip."
        caution="Matriz de demonstração marcada explicitamente como SINTÉTICO; colunas com variância ou amplitude nula bloqueiam Z-Score/Min-Max sem divisão por zero."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">S03 · Imputação</label>
            <select
              value={imputation}
              onChange={(e) => setImputation(e.target.value as OECDCompositeInput['imputation'])}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-2 text-xs"
            >
              <option value="MULTIPLE_IMPUTATION">IMP09 — Imputação Múltipla (Rubin)</option>
              <option value="HOT_DECK">IMP01 — Hot Deck (doador próximo)</option>
              <option value="MEAN">IMP04 — Média incondicional (D15)</option>
              <option value="NONE">IMP00 — Sem imputação</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">S05 · Normalização</label>
            <select
              value={normalization}
              onChange={(e) => setNormalization(e.target.value as OECDCompositeInput['normalization'])}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-2 text-xs"
            >
              <option value="MIN_MAX">Min-Max [0, 1]</option>
              <option value="Z_SCORE">Z-Score (padronização)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">S06 · Ponderação</label>
            <select
              value={weighting}
              onChange={(e) => setWeighting(e.target.value as OECDCompositeInput['weighting'])}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-2 text-xs"
            >
              <option value="PCA">W02 — PCA (cargas 1º componente)</option>
              <option value="EQUAL">W01 — Ponderação igual (EW)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">S06 · Agregação</label>
            <select
              value={aggregation}
              onChange={(e) => setAggregation(e.target.value as OECDCompositeInput['aggregation'])}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-2 text-xs"
            >
              <option value="LINEAR">A03 — Linear ponderada (LIN)</option>
              <option value="GEOMETRIC">A04 — Geométrica (GME, exige x &gt; 0)</option>
              <option value="MCA_CONDORCET">A05 — Condorcet–Kemeny (MCA não compens.)</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={handleCompute}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b]"
          >
            <Play className="h-4 w-4" /> {loading ? 'Calculando...' : 'Calcular Indicador Composto OCDE/JRC'}
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
            {errorMsg}
          </div>
        )}

        {!result && (
          <div className="mt-5 border-t border-[#E7EDF2] pt-4">
            <HonestEmptyState
              title="Nenhum indicador composto OCDE/JRC calculado nesta sessão"
              description="Os escores S01–S10 (Rubin MI, Cronbach α, PCA, Linear/Geométrica/MCA Condorcet e sensibilidade de postos) permanecem não avaliados até você clicar em Calcular Indicador Composto OCDE/JRC."
              reason="UNASSESSED · ZERO_AUTOEXECUTION"
              actionLabel={loading ? 'Calculando...' : 'Calcular Indicador Composto agora'}
              onAction={handleCompute}
            />
          </div>
        )}

        {result && (
          <div className="mt-5 space-y-4 border-t border-[#E7EDF2] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-xs text-[#25364A]">
                Cronbach α = <strong>{result.cronbachAlpha ?? 'N/A'}</strong> · Ausentes: {result.missingCellsCount}/{result.totalCellsCount} · Pesos: [{result.weightsUsed.map((w) => w.toFixed(3)).join(', ')}]
              </div>
              <ProvenanceTooltip provenance={result.provenance} />
            </div>

            {result.rubinSummary && (
              <div className="border border-[#D3DEE8] bg-[#EDE8F7] p-3 font-mono text-xs text-[#25364A]">
                <strong>Regras de Rubin (IMP09, M={result.rubinSummary.m}):</strong> θ̄ = {result.rubinSummary.pooledMean} · Ū = {result.rubinSummary.withinVarianceU} · B = {result.rubinSummary.betweenVarianceB} · Variância Total T = {result.rubinSummary.totalVarianceT} · FMI = {(result.rubinSummary.fractionMissingInfo * 100).toFixed(1)}%
              </div>
            )}

            {result.caveatsTriggered.length > 0 && (
              <div className="border border-[#D3DEE8] bg-[#FFF0D3] p-3 text-xs text-[#25364A]">
                <div className="font-semibold">Ressalvas Metodológicas Acionadas (OCDE D01–D15):</div>
                <ul className="mt-1 list-disc pl-4">
                  {result.caveatsTriggered.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Unidade</th>
                    <th className="px-2.5 py-2 text-right">Escore Primário</th>
                    <th className="px-2.5 py-2 text-right">Posto</th>
                    <th className="px-2.5 py-2 text-right">Linear (A03)</th>
                    <th className="px-2.5 py-2 text-right">Geométrica (A04)</th>
                    <th className="px-2.5 py-2 text-right">MCA Condorcet (A05)</th>
                    <th className="px-2.5 py-2 text-right">Δ Posto (S07)</th>
                    <th className="px-2.5 py-2">Proveniência</th>
                  </tr>
                </thead>
                <tbody>
                  {result.scores.map((s) => (
                    <tr key={s.unit} className="border-b border-[#E7EDF2]">
                      <td className="px-2.5 py-2 font-medium text-[#25364A]">{s.unit}</td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums">{s.score ?? 'BLOQUEADO'}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{s.rank ?? '—'}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{s.linearScore ?? '—'}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{s.geometricScore ?? 'BLOQ (D05)'}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{s.mcaScore ?? '—'}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{s.rankShiftSensitivity}</td>
                      <td className="px-2.5 py-2">
                        <ProvenanceTooltip provenance={s.provenance} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <InstitutionalBarChart
              title="Comparativo de Escores Compostos OCDE/JRC"
              unit="escala normalizada"
              originNotice={result.provenance.originLabel}
              data={result.scores.map((s) => ({
                label: s.unit,
                value: s.score ?? 0,
                highlight: s.score === null ? 'VETO' : 'OK',
              }))}
            />

            {result.formulas.map((f) => (
              <FormulaExplainer key={f.formulaId} formula={f} />
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">Etapas S01–S10 & Catálogos IMP/W/A</h3>
          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {OCDE_STEPS.map((st) => (
              <div key={st.id} className="border-b border-[#E7EDF2] pb-1">
                <span className="font-mono font-semibold text-[#245784]">{st.id} · {st.name}:</span> {st.summary}
              </div>
            ))}
          </div>
          <div className="mt-2 font-mono text-[11px] text-[#52657A]">
            Imputação: {OCDE_IMPUTATION_CATALOG.map((i) => i.id).join(', ')} · Pesos: {OCDE_WEIGHTING_CATALOG.map((w) => w.id).join(', ')} · Agregação: {OCDE_AGGREGATION_CATALOG.map((a) => a.id).join(', ')}
          </div>
        </div>
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">Ressalvas Documentais OCDE/JRC (D01–D15)</h3>
          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {OCDE_CAVEATS_D.map((d) => (
              <div key={d.id} className="border-b border-[#E7EDF2] pb-1">
                <span className="font-mono font-semibold text-[#245784]">{d.id}:</span> {d.note}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

/* ========================= 12. MÉTODOS E FÓRMULAS ========================= */
export const MetodosPage: React.FC = () => {
  const [deltaE, setDeltaE] = useState(0);
  const [deltaC, setDeltaC] = useState(180000);
  const [combN, setCombN] = useState(20);
  const [combK, setCombK] = useState(3);
  const [formulasOut, setFormulasOut] = useState<FormulaExplanation[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [catalogInfo, setCatalogInfo] = useState<ScientificMethodCatalogSummary | null>(null);

  useEffect(() => {
    misusApi
      .getMethodCatalog()
      .then((res) => setCatalogInfo(res))
      .catch(() => {
        /* Read-only catalog failure stays isolated from interactive workbench */
      });
  }, []);

  const runMathTool = async (kind: 'ECONOMIC' | 'DET' | 'COMB' | 'TERNARY' | 'CALCULUS') => {
    setErrorMsg(null);
    try {
      if (kind === 'ECONOMIC') {
        const res = await misusApi.evaluateMath({
          operation: 'ECONOMIC_SUS',
          costA: 1000000,
          costB: 1000000 + deltaC,
          effectA: 100,
          effectB: 100 + deltaE,
          thresholdLambda: 40000,
          discountRate: 0.05,
          horizonYears: 5,
          cashInitial: 2,
          cashInflows: [4, 4],
          cashOutflows: [10, 10],
          budgetAuthorized: 6,
        });
        setFormulasOut((res.formulas as FormulaExplanation[]) ?? []);
      } else if (kind === 'DET') {
        const res = await misusApi.evaluateMath({
          operation: 'DETERMINANT',
          matrix: [
            [3, 2, -1],
            [2, 1, 5],
            [0, 5, 2],
          ],
        });
        setFormulasOut([res.explanation as FormulaExplanation]);
      } else if (kind === 'COMB') {
        const res = await misusApi.evaluateMath({ operation: 'COMBINATORICS', n: combN, k: combK });
        setFormulasOut([res.explanation as FormulaExplanation]);
      } else if (kind === 'TERNARY') {
        const res = await misusApi.evaluateMath({ operation: 'TERNARY', values: [1, 1, 0, '⊥', '⊥', 1, '⊥'] });
        setFormulasOut([res.explanation as FormulaExplanation]);
      } else {
        const res = await misusApi.evaluateMath({
          operation: 'CALCULUS',
          fnName: 'EXP_DECAY',
          x0: 1.5,
          h: 0.001,
          a: 0,
          b: 4,
          n: 12,
        });
        setFormulasOut([res.explanation as FormulaExplanation]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro de cálculo.');
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Bancada MathematicalKernel (ED11) e Protocolos Epistemológicos e Setoriais"
        purpose="Permite testar interativamente fórmulas econômicas do SUS (incluindo bloqueio MP08 para ΔE=0), determinantes Bareiss×Leibniz, combinatória exata, lógica ternária {1,0,⊥} e quadratura com cota de erro."
        howToUse={[
          'Mantenha ΔE = 0 e clique em Avaliar Economia SUS para verificar o bloqueio de divisão por zero na RCEI.',
          'Teste Bareiss × Leibniz, Combinatória C(20,3), Lógica Ternária e Cálculo Numérico.',
          'Consulte os catálogos NAYA B1–B7, LVCRETIVS M01–M15, CONITEC, CIPI, TDM e MAPP (com lacunas preservadas).',
        ]}
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
          <Calculator className="h-4 w-4 text-[#245784]" /> Bancada Interativa do MathematicalKernel (ED11)
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">ΔC (R$)</label>
            <input
              type="number"
              value={deltaC}
              onChange={(e) => setDeltaC(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">ΔE (QALY — 0 aciona bloqueio MP08)</label>
            <input
              type="number"
              step="0.5"
              value={deltaE}
              onChange={(e) => setDeltaE(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Combinatória n</label>
            <input
              type="number"
              value={combN}
              onChange={(e) => setCombN(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Combinatória k</label>
            <input
              type="number"
              value={combK}
              onChange={(e) => setCombK(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => runMathTool('ECONOMIC')} className="border border-[#245784] bg-[#245784] px-3 py-1.5 text-xs font-semibold text-white">
            Avaliar Economia SUS (RCEI/BML/Caixa)
          </button>
          <button type="button" onClick={() => runMathTool('DET')} className="border border-[#D3DEE8] bg-[#DCEBFA] px-3 py-1.5 text-xs font-semibold text-[#25364A]">
            Reconciliar Bareiss × Leibniz
          </button>
          <button type="button" onClick={() => runMathTool('COMB')} className="border border-[#D3DEE8] bg-[#E2F1E7] px-3 py-1.5 text-xs font-semibold text-[#25364A]">
            Combinatória Exata C(n,k)
          </button>
          <button type="button" onClick={() => runMathTool('TERNARY')} className="border border-[#D3DEE8] bg-[#EDE8F7] px-3 py-1.5 text-xs font-semibold text-[#25364A]">
            Lógica Ternária &#123;1,0,⊥&#125;
          </button>
          <button type="button" onClick={() => runMathTool('CALCULUS')} className="border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 text-xs font-semibold text-[#25364A]">
            Diferença Central & Simpson
          </button>
        </div>

        {errorMsg && <div className="mt-3 border border-[#D3DEE8] bg-[#FFF0D3] p-2.5 text-xs">{errorMsg}</div>}

        <div className="mt-4 space-y-3">
          {formulasOut.length === 0 ? (
            <HonestEmptyState
              title="Nenhuma fórmula executada ainda na bancada ED11"
              description="Escolha uma das cinco operações matemáticas acima (Economia SUS, Bareiss × Leibniz, Combinatória Exata C(n,k), Lógica Ternária {1,0,⊥} ou Cálculo Numérico) para visualizar passos exatos e bloqueios de domínio."
              reason="AWAITING_USER_EXECUTION"
            />
          ) : (
            formulasOut.map((f) => <FormulaExplainer key={f.formulaId} formula={f} />)
          )}
        </div>
      </section>

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#25364A]">
              Catálogo Científico e Institucional (NC19 — Separação Estrita TESTADO vs CATALOGADO)
            </h3>
            <p className="text-[#52657A]">
              Classificação auditável separando estritamente métodos com implementador executável e teste verificado daqueles apenas catalogados ou bloqueados por lacuna no corpus.
            </p>
          </div>
          {catalogInfo && (
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <span className="border border-[#D3DEE8] bg-[#E2F1E7] px-2.5 py-1 text-[#166534]">
                TESTADO: {catalogInfo.executableCount}/{catalogInfo.totalMethods} ({catalogInfo.executableRatioPct}%)
              </span>
              <span className="border border-[#D3DEE8] bg-[#DCEBFA] px-2.5 py-1 text-[#245784]">
                CATALOGADO: {catalogInfo.catalogOnlyCount}
              </span>
              <span className="border border-[#D3DEE8] bg-[#FFF0D3] px-2.5 py-1 text-[#92400E]">
                BLOQUEADO LACUNA: {catalogInfo.blockedByCorpusGapCount}
              </span>
            </div>
          )}
        </div>

        {!catalogInfo ? (
          <HonestEmptyState
            title="Catálogo científico aguardando consulta somente-leitura"
            description="Quando conectado ao servidor local, exibe todos os métodos classificados entre IMPLEMENTADO_E_TESTADO, CATALOGADO e BLOQUEADO_LACUNA_CORPUS."
            reason="READ_ONLY_STATUS"
          />
        ) : (
          <div className="max-h-64 overflow-y-auto border border-[#E7EDF2]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                  <th className="px-2.5 py-1.5">ID</th>
                  <th className="px-2.5 py-1.5">Nome / Família</th>
                  <th className="px-2.5 py-1.5">Status NC19</th>
                  <th className="px-2.5 py-1.5">Implementação / Ressalva</th>
                </tr>
              </thead>
              <tbody>
                {catalogInfo.methods.map((m) => (
                  <tr key={m.methodId} className="border-b border-[#E7EDF2]">
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold text-[#245784]">{m.methodId}</td>
                    <td className="px-2.5 py-1.5 font-medium text-[#25364A]">
                      {m.name} <span className="font-mono text-[10px] text-[#52657A]">({m.namespace} · {m.domain})</span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px] font-semibold">
                      {m.maturity === 'TESTADO' ? (
                        <span className="text-[#166534]">● TESTADO</span>
                      ) : m.maturity === 'BLOQUEADO_LACUNA_CORPUS' ? (
                        <span className="text-[#9A3412]">■ BLOQUEADO_LACUNA_CORPUS</span>
                      ) : (
                        <span className="text-[#245784]">◆ {m.maturity}</span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-[#52657A]">{m.blockingNote || m.corpusReference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-1.5 font-display text-sm font-semibold text-[#25364A]">NAYA (B1–B7)</h3>
          <p className="mb-2 border border-[#D3DEE8] bg-[#FFF0D3] p-2 font-medium">{NAYA_PROTOCOL_NOTE}</p>
          <div className="space-y-1.5">
            {NAYA_PRINCIPLES.map((n) => (
              <div key={n.id} className="border-b border-[#E7EDF2] pb-1">
                <span className="font-mono font-semibold text-[#245784]">{n.id} · {n.name}:</span> {n.rule}
              </div>
            ))}
          </div>
        </div>

        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">LVCRETIVS (M01–M15)</h3>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {LVCRETIVS_CONTROLS.map((m) => (
              <div key={m.id} className="border-b border-[#E7EDF2] pb-1">
                <span className="font-mono font-semibold text-[#245784]">{m.id} · {m.name}:</span> {m.focus}
              </div>
            ))}
          </div>
        </div>

        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">CONITEC, CIPI e TDM</h3>
          <div className="space-y-2">
            <div><strong>CONITEC:</strong> {SECTOR_METHODS_SUMMARY.CONITEC.protocolCount}; {SECTOR_METHODS_SUMMARY.CONITEC.decisionCount}; {SECTOR_METHODS_SUMMARY.CONITEC.economicCount}</div>
            <div><strong>CIPI:</strong> {SECTOR_METHODS_SUMMARY.CIPI.principles}; {SECTOR_METHODS_SUMMARY.CIPI.methods}; {SECTOR_METHODS_SUMMARY.CIPI.factors}</div>
            <div><strong>TDM:</strong> {SECTOR_METHODS_SUMMARY.TDM.join(' → ')}</div>
          </div>
        </div>

        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">MAPP-01..MAPP-10 (Lacunas Preservadas)</h3>
          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {MAPP_RUBRIC_ITEMS.map((m) => (
              <div key={m.id} className="border-b border-[#E7EDF2] pb-1">
                <span className="font-mono font-semibold text-[#245784]">{m.id}</span> [{m.status}] — {m.title}: {m.gapNote}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

/* ========================= 13. EVIDÊNCIAS & REVOGAÇÃO F23 ========================= */
export const EvidenciasPage: React.FC<{
  latestTask: AnalysisTaskRecord | null;
  onTaskUpdated: (taskId: string) => void;
}> = ({ latestTask, onTaskUpdated }) => {
  const [revocationMsg, setRevocationMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRevoke = async (rootId: string) => {
    if (!latestTask) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await misusApi.revokeInTask(
        latestTask.taskId,
        rootId,
        'Simulação de revogação F23 pelo usuário para testar invalidação transitiva no DAG',
      );
      setRevocationMsg(
        `Revogação F23 (${res.revocationId}) sobre ${rootId}: ${res.revokedNodeIds.length} nó(s) no DAG invalidados [evidências=${res.revokedEvidenceIds.length}, células=${res.revokedCellIds.length}, operações=${res.revokedOperationIds.length}, matrizes=${res.revokedMatrixIds.length}, claims=${res.revokedClaimIds.length}, indicadores=${res.revokedIndicatorIds.length}, sínteses=${res.revokedSynthesisIds.length}, relatórios=${res.revokedReportIds.length}]. Exportação bloqueada=${res.exportBlocked ? 'SIM' : 'NÃO'}. Gate F22 = ${res.updatedSatyaReport.gateProduct} (${res.updatedSatyaReport.overallStatus}).`,
      );
      onTaskUpdated(latestTask.taskId);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao executar revogação F23.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Evidências, Admissibilidade Adm(e,c) e Revogação em Cascata F23"
        purpose="Exibe ACCESS_RECORD, EVIDENCE_LEDGER e CLAIM_LEDGER vinculados à análise e permite acionar revogação versionada no DAG (F23)."
        howToUse={[
          'Execute uma tarefa em Nova análise para popular os registros de evidência e claims.',
          'Clique em Revogar evidência (F23) para verificar a invalidação imediata de todos os descendentes dependentes.',
        ]}
        expectedOutput="Lista de evidências e claims vinculados com cálculo Adm(e,c) de 8 fatores e impacto transitivo F23."
      />

      {!latestTask ? (
        <HonestEmptyState
          title="Nenhuma evidência ou claim registrado nesta sessão"
          description="Crie uma análise em Nova análise para popular ACCESS_RECORD, EVIDENCE_LEDGER, CLAIM_LEDGER e habilitar testes interativos de revogação transitiva no grafo DAG (F23)."
          reason="NO_TASK_EXECUTED_IN_SESSION"
        />
      ) : (
        <div className="space-y-4">
          {errorMsg && (
            <div className="border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
              {errorMsg}
            </div>
          )}
          {revocationMsg && (
            <div className="border border-[#D3DEE8] bg-[#FFF0D3] p-3 text-xs font-medium text-[#25364A]">
              {revocationMsg}
            </div>
          )}

          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <h2 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
              EVIDENCE_LEDGER — Tarefa {latestTask.taskId}
            </h2>
            <div className="space-y-2 text-xs">
              {latestTask.evidences.map((ev) => (
                <div key={ev.evidenceId} className="flex flex-wrap items-center justify-between gap-2 border border-[#E7EDF2] bg-[#F7FAFC] p-3">
                  <div>
                    <div className="font-mono font-semibold text-[#245784]">
                      {ev.evidenceId} (v{ev.version}) · {ev.revoked ? 'REVOGADA (F23)' : 'ATIVA'} · {ev.epistemicState}
                    </div>
                    <p className="mt-0.5 text-[#25364A]">{ev.excerpt}</p>
                    <div className="font-mono text-[11px] text-[#52657A]">Adm(e,c): {ev.admissibilityReason}</div>
                  </div>
                  <button
                    type="button"
                    disabled={loading || ev.revoked}
                    onClick={() => handleRevoke(ev.evidenceId)}
                    className="inline-flex items-center gap-1 border border-[#D3DEE8] bg-[#FFF0D3] px-3 py-1.5 text-xs font-semibold text-[#25364A] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> {ev.revoked ? 'Já revogada' : 'Revogar (F23)'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
              CLAIM_LEDGER e Dependências no Grafo DAG
            </h3>
            <div className="space-y-2 text-xs">
              {latestTask.claims.map((cl) => (
                <div key={cl.claimId} className={`border p-3 ${cl.revoked ? 'border-[#D97706] bg-[#FFF0D3]' : 'border-[#E7EDF2] bg-[#F7FAFC]'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-[#245784]">
                      {cl.claimId} (v{cl.version}) · {cl.matrixId} · {cl.epistemicState} · {cl.operationalStatus}
                    </span>
                    <span>Depende de: {cl.dependsOnClaimIds.length > 0 ? cl.dependsOnClaimIds.join(', ') : 'Raiz'}</span>
                  </div>
                  <p className="mt-1 text-[#25364A]">{cl.statement}</p>
                  {cl.revocationReason && <p className="mt-1 font-semibold text-[#9A3412]">{cl.revocationReason}</p>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

/* ========================= 14. INSTITUIÇÕES E FONTES (§20) ========================= */
export const InstituicoesPage: React.FC = () => {
  const [filterCat, setFilterCat] = useState('ALL');
  const filtered = CANDIDATE_INSTITUTIONS.filter((i) => filterCat === 'ALL' || i.category === filterCat);

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="INSTITUIÇÕES E FONTES — 25 Instituições Candidatas (Não Pactuadas)"
        purpose="Apresenta o ecossistema institucional de referência do SUS e organismos metodológicos internacionais, deixando explícito que nenhuma parceria, convênio ou integração formal está pactuada."
        howToUse={['Filtre por categoria institucional para localizar órgãos federais, reguladores, controle fiscal ou organismos internacionais.']}
        caution="Todas as 25 instituições constam estritamente como CANDIDATA — NÃO PACTUADA. O protótipo não alega vínculo institucional oficial."
      />

      <section className="border border-[#D3DEE8] bg-[#FFF0D3] p-4 text-xs text-[#25364A]">
        <strong>Declaração de não pactuação (§20):</strong> As 25 instituições e {CANDIDATE_SUS_SOURCES.length} fontes abaixo são listadas exclusivamente como referências candidatas de arquitetura e domínio do SUS. Não há convênio, credenciamento, homologação ou acesso institucional privado ativo neste protótipo.
      </section>

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
            <Building2 className="h-4 w-4 text-[#245784]" /> 25 Instituições Candidatas
          </h2>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Todas as categorias (25)</option>
            <option value="FEDERAL_SUS">Gestão Federal SUS</option>
            <option value="REGULACAO_CTI">Regulação e ATS</option>
            <option value="CONTROLE_FISCAL">Controle e Finanças Públicas</option>
            <option value="ESTATISTICA_PESQUISA">Estatística e Pesquisa</option>
            <option value="GESTAO_FEDERATIVA">Gestão Federativa e Controle Social</option>
            <option value="INTERNACIONAL">Organismos Internacionais</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((inst) => (
            <div key={inst.id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono font-semibold text-[#245784]">{inst.acronym}</span>
                <span className="font-mono text-[10px] font-semibold text-[#92400E]">{inst.status}</span>
              </div>
              <div className="mt-0.5 font-semibold text-[#25364A]">{inst.name}</div>
              <p className="mt-1 text-[#52657A]">{inst.roleDescription}</p>
              <a
                href={inst.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#245784] hover:underline"
              >
                Portal oficial <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

/* ========================= 15. AUDITORIA SATYA & SUÍTES EXECUTÁVEIS (NC15) ========================= */
export const AuditoriaPage: React.FC<{
  latestTask: AnalysisTaskRecord | null;
  onSuiteCompleted?: () => void;
}> = ({ latestTask, onSuiteCompleted }) => {
  const [suite, setSuite] = useState<FullVerificationSuiteReport | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<'ALL' | TestSuiteGroup>('ALL');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [crossAudit, setCrossAudit] = useState<CrossAuditDossierReport | null>(null);
  const [crossRunning, setCrossRunning] = useState(false);
  const [crossErrorMsg, setCrossErrorMsg] = useState<string | null>(null);
  const [crossExportPreview, setCrossExportPreview] = useState('');
  const [crossExportFmt, setCrossExportFmt] = useState<'markdown' | 'json'>('markdown');

  const [closure, setClosure] = useState<FinalAcceptanceReport | null>(null);
  const [closureRunning, setClosureRunning] = useState(false);
  const [closureErrorMsg, setClosureErrorMsg] = useState<string | null>(null);
  const [closureExportPreview, setClosureExportPreview] = useState('');
  const [closureExportFmt, setClosureExportFmt] = useState<'markdown' | 'json'>('markdown');

  useEffect(() => {
    misusApi
      .getCrossAuditStatus()
      .then((res) => {
        if (res.executed && res.report) {
          setCrossAudit(res.report);
        }
      })
      .catch(() => {
        /* Read-only poll keeps honest empty state when server restarts */
      });

    misusApi
      .getClosureStatus()
      .then((res) => {
        if (res.executed && res.report) {
          setClosure(res.report);
        }
      })
      .catch(() => {
        /* Read-only poll keeps honest empty state when server restarts */
      });
  }, []);

  const handleRunTests = async () => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await misusApi.runTests();
      setSuite(res);
      setSelectedGroup('ALL');
      onSuiteCompleted?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao executar suíte verificável.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunCrossAudit = async () => {
    setCrossRunning(true);
    setCrossErrorMsg(null);
    setCrossExportPreview('');
    try {
      const res = await misusApi.runCrossAudit();
      setCrossAudit(res);
      onSuiteCompleted?.();
    } catch (err: unknown) {
      setCrossErrorMsg(err instanceof Error ? err.message : 'Falha ao executar auditoria cruzada P19.');
    } finally {
      setCrossRunning(false);
    }
  };

  const handleExportCrossAudit = async (fmt: 'markdown' | 'json', download = false) => {
    setCrossErrorMsg(null);
    setCrossExportFmt(fmt);
    try {
      const text = await misusApi.fetchCrossAuditExport(fmt);
      setCrossExportPreview(text);
      if (download && crossAudit) {
        const ext = fmt === 'markdown' ? 'md' : 'json';
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${crossAudit.auditId}_cross_audit.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err: unknown) {
      setCrossErrorMsg(err instanceof Error ? err.message : 'Falha ao exportar auditoria cruzada.');
    }
  };

  const handleRunClosure = async () => {
    setClosureRunning(true);
    setClosureErrorMsg(null);
    setClosureExportPreview('');
    try {
      const res = await misusApi.runAcceptanceClosure();
      setClosure(res);
      onSuiteCompleted?.();
    } catch (err: unknown) {
      setClosureErrorMsg(err instanceof Error ? err.message : 'Falha ao executar aceitação final P20.');
    } finally {
      setClosureRunning(false);
    }
  };

  const handleExportClosure = async (fmt: 'markdown' | 'json', download = false) => {
    setClosureErrorMsg(null);
    setClosureExportFmt(fmt);
    try {
      const text = await misusApi.fetchClosureExport(fmt);
      setClosureExportPreview(text);
      if (download && closure) {
        const ext = fmt === 'markdown' ? 'md' : 'json';
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${closure.closureId}_acceptance_closure.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err: unknown) {
      setClosureErrorMsg(err instanceof Error ? err.message : 'Falha ao exportar termo de aceitação P20.');
    }
  };

  const visibleResults =
    suite?.results.filter((r) => selectedGroup === 'ALL' || r.group === selectedGroup) ?? [];

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Auditoria SATYA (Eixos A–L, Gate F22) e Suítes Executáveis T01–T34 / IA-T01–IA-T18 / MP01–MP22 / RC01–RC40"
        purpose="Exibe a auditoria dos 12 eixos A–L sobre a última análise e executa ao vivo, no servidor, os 126 testes individualizados e verificadores discriminativos (NC15, §28–§30)."
        howToUse={[
          'Clique em Executar Suíte Completa (126 testes) para rodar asserções positivas e adversariais no backend.',
          'Filtre pelos blocos T01–T34, IA-T01–IA-T18, MP01–MP22, RC01–RC40 ou Verificadores Discriminativos.',
          'Confira o painel de discriminação que comprova a rejeição de verificadores degenerados (sempre verdadeiro, sempre falso e circular).',
        ]}
        expectedOutput="Tabela individualizada com código, grupo, esperado vs observado, veredito PASS/FAIL e auditoria dos verificadores."
        caution="Nenhum resultado de teste é simulado na inicialização e nenhum registro histórico de documento é contado como teste executado."
      />

      <section className="min-w-0 border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#245784]" /> Suíte Executável Completa (T01–T34, IA-T01–IA-T18, MP01–MP22, RC01–RC40 & Verificadores)
            </h2>
            <p className="mt-0.5 text-xs text-[#52657A]">
              Executa asserções reais positivas e negativas sobre SATYA 2.0 (§20), SATYA IA (§IA-14), MP01–MP22 (§25), Contratos RC01–RC40 (§28) e Discriminação de Verificadores (§29–§30).
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunTests}
            disabled={running}
            className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b] sm:w-auto"
          >
            <Play className="h-4 w-4 shrink-0" /> {running ? 'Executando suíte...' : 'Executar Suíte Completa (126 testes)'}
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
            {errorMsg}
          </div>
        )}

        {!suite && (
          <div className="mt-4">
            <HonestEmptyState
              title="Suíte verificável T01–T34 / IA-T01–IA-T18 / MP01–MP22 / RC01–RC40 ainda não executada"
              description="Nenhum teste é disparado automaticamente na inicialização e nenhum registro histórico de documento é contado como teste executado. Acione o botão acima para rodar os 126 testes ao vivo no servidor."
              reason="NOT_YET_RUN · ZERO_HISTORICAL_PROXY"
              actionLabel={running ? 'Executando...' : 'Executar Suíte Completa (126 testes)'}
              onAction={handleRunTests}
            />
          </div>
        )}

        {suite && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#D3DEE8] bg-[#E2F1E7] px-3.5 py-2 font-mono text-xs text-[#25364A]">
              <span>
                Resultado ao vivo ({suite.version}): <strong>{suite.passed}/{suite.total} PASS</strong> · Falhas: <strong>{suite.failed}</strong> · Discriminação:{' '}
                <strong>{suite.allVerifiersDiscriminative && suite.allDegenerateVerifiersCaught ? 'ÍNTEGRA' : 'FALHA'}</strong>
              </span>
              <span>Executado em: {suite.executedAt}</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {suite.groups.map((grp) => (
                <button
                  key={grp.group}
                  type="button"
                  onClick={() => setSelectedGroup((prev) => (prev === grp.group ? 'ALL' : grp.group))}
                  className={`border p-2.5 text-left text-xs transition-colors ${
                    selectedGroup === grp.group
                      ? 'border-[#245784] bg-[#DCEBFA]'
                      : 'border-[#E7EDF2] bg-[#F7FAFC] hover:bg-[#EDF3F8]'
                  }`}
                >
                  <div className="font-mono text-[11px] font-semibold text-[#245784]">{grp.label}</div>
                  <div className="mt-1 font-mono text-xs font-semibold text-[#25364A]">
                    {grp.passed}/{grp.total} PASS {grp.failed > 0 ? `(${grp.failed} FAIL)` : ''}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedGroup('ALL')}
                className={`border px-2.5 py-1 font-mono font-semibold ${
                  selectedGroup === 'ALL'
                    ? 'border-[#245784] bg-[#245784] text-white'
                    : 'border-[#D3DEE8] bg-[#F7FAFC] text-[#25364A]'
                }`}
              >
                Todos ({suite.total})
              </button>
              {suite.groups.map((grp) => (
                <button
                  key={grp.group}
                  type="button"
                  onClick={() => setSelectedGroup(grp.group)}
                  className={`border px-2.5 py-1 font-mono font-semibold ${
                    selectedGroup === grp.group
                      ? 'border-[#245784] bg-[#245784] text-white'
                      : 'border-[#D3DEE8] bg-[#F7FAFC] text-[#25364A]'
                  }`}
                >
                  {grp.group} ({grp.total})
                </button>
              ))}
            </div>

            <div className="max-w-full overflow-x-auto border border-[#E7EDF2]">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Código</th>
                    <th className="px-2.5 py-2">Grupo</th>
                    <th className="px-2.5 py-2">Verificação</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-2.5 py-2 text-right">Tempo</th>
                    <th className="px-2.5 py-2">Esperado vs Observado</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleResults.map((r) => (
                    <tr key={r.id} className="border-b border-[#E7EDF2] align-top">
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold text-[#245784]">{r.id}</td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px] text-[#52657A]">{r.group}</td>
                      <td className="min-w-[180px] px-2.5 py-1.5 font-medium text-[#25364A]">{r.name}</td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold">
                        {r.status === 'PASS' ? (
                          <span className="text-[#166534]">● PASS</span>
                        ) : (
                          <span className="text-[#9A3412]">✖ FAIL</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-mono tabular-nums text-[#52657A]">{r.durationMs} ms</td>
                      <td className="max-w-[340px] px-2.5 py-1.5 text-[#52657A] [overflow-wrap:anywhere]">
                        <div>{r.assertionSummary}</div>
                        {r.expected && (
                          <div className="mt-0.5 font-mono text-[10px] text-[#25364A]">
                            Esp: {r.expected} · Obs: {r.observed ?? '—'}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-[#D3DEE8] bg-[#F7FAFC] p-4">
              <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
                Painel de Verificadores Discriminativos (§29–§30 · Auditoria de Controles Degenerados)
              </h3>
              <p className="mb-3 text-xs text-[#52657A]">
                Todo verificador real deve aceitar entradas válidas e rejeitar entradas inválidas; controles degenerados (sempre verdadeiro, sempre falso ou circular) devem falhar na discriminação e serem capturados pelo harness.
              </p>
              <div className="max-w-full overflow-x-auto border border-[#E7EDF2] bg-[#FFFFFF]">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                      <th className="px-2.5 py-2">Verificador</th>
                      <th className="px-2.5 py-2">Tipo</th>
                      <th className="px-2.5 py-2">Aceita Válido</th>
                      <th className="px-2.5 py-2">Rejeita Inválido</th>
                      <th className="px-2.5 py-2">Discriminativo</th>
                      <th className="px-2.5 py-2">Auditoria</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suite.verifiersDiscrimination.map((v) => (
                      <tr key={v.verifierId} className="border-b border-[#E7EDF2]">
                        <td className="px-2.5 py-1.5">
                          <div className="font-mono font-semibold text-[#245784]">{v.verifierId}</div>
                          <div className="text-[11px] text-[#25364A]">{v.verifierName}</div>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px]">
                          {v.isDegenerateControl ? 'Controle Degenerado' : 'Verificador Real'}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono">
                          {v.validInputAccepted ? 'SIM' : 'NÃO'}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono">
                          {v.invalidInputRejected ? 'SIM' : 'NÃO'}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono">
                          {v.discriminating ? 'SIM' : 'NÃO (não discriminativo)'}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold">
                          {v.discriminationPass ? (
                            <span className="text-[#166534]">● PASS</span>
                          ) : (
                            <span className="text-[#9A3412]">✖ FAIL</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="min-w-0 border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#245784]" /> Auditoria Cruzada Normativa & Inventário de Lacunas (P19 · ED16)
            </h2>
            <p className="mt-0.5 text-xs text-[#52657A]">
              Verifica simultaneamente integridade §02/XDOC-001, ledger NC01–NC20, contratos ED01–ED16, 20 matrizes, K 20×20, axiomas AX01–AX12, catálogo NC19, checkpoints SHA-256, trava HTTP NC18 e lacunas semânticas declaradas (&lt;100%).
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunCrossAudit}
            disabled={crossRunning}
            className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b] sm:w-auto"
          >
            <Play className="h-4 w-4 shrink-0" /> {crossRunning ? 'Auditando sistema...' : 'Executar Auditoria Cruzada (P19)'}
          </button>
        </div>

        {crossErrorMsg && (
          <div className="mt-4 border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
            {crossErrorMsg}
          </div>
        )}

        {!crossAudit ? (
          <div className="mt-4">
            <HonestEmptyState
              title="Auditoria cruzada normativa P19 ainda não executada nesta sessão"
              description="Nenhum cruzamento intermodular ou leitura automática é executado na inicialização. Clique em Executar Auditoria Cruzada (P19) para gerar o dossiê criptográfico SHA-256 e o inventário honesto de lacunas semânticas."
              reason="NOT_YET_RUN · ZERO_AUTOEXECUTION"
              actionLabel={crossRunning ? 'Auditando...' : 'Executar Auditoria Cruzada (P19)'}
              onAction={handleRunCrossAudit}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border border-[#D3DEE8] px-3.5 py-2 font-mono text-xs text-[#25364A] ${
                crossAudit.overallVerdict === 'INTEGRO_COM_LACUNAS_DECLARADAS' ? 'bg-[#E2F1E7]' : 'bg-[#FFF0D3]'
              }`}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                Veredito P19 (<strong>{crossAudit.auditId}</strong>): <strong>{crossAudit.overallVerdict}</strong> · Checagens:{' '}
                <strong>{crossAudit.checksPassed}/{crossAudit.totalChecks} PASS</strong> · Lacunas declaradas: <strong>{crossAudit.gapsDeclaredCount}</strong> · release_global=false
              </span>
              <span className="shrink-0">SHA-256: {crossAudit.dossierSha256.slice(0, 16)}…</span>
            </div>

            <div className="max-w-full overflow-x-auto border border-[#E7EDF2]">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Código</th>
                    <th className="px-2.5 py-2">Domínio</th>
                    <th className="px-2.5 py-2">Verificação Cruzada</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-2.5 py-2">Observado & Testemunho</th>
                  </tr>
                </thead>
                <tbody>
                  {crossAudit.checks.map((chk) => (
                    <tr key={chk.id} className="border-b border-[#E7EDF2] align-top">
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold text-[#245784]">{chk.id}</td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px] text-[#52657A]">{chk.domain}</td>
                      <td className="min-w-[200px] px-2.5 py-1.5 font-medium text-[#25364A]">{chk.title}</td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold">
                        {chk.status === 'PASS' ? (
                          <span className="text-[#166534]">● PASS</span>
                        ) : (
                          <span className="text-[#9A3412]">✖ FAIL</span>
                        )}
                      </td>
                      <td className="max-w-[360px] px-2.5 py-1.5 text-[#52657A] [overflow-wrap:anywhere]">
                        <div className="text-[#25364A]">{chk.observed}</div>
                        <div className="mt-0.5 font-mono text-[10px]">
                          Esp: {chk.expected} · Ref: {chk.witnessRef}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-[#D3DEE8] bg-[#FFF0D3] p-4 text-xs text-[#25364A]">
              <div className="font-display text-sm font-semibold text-[#9A3412]">
                Inventário Honesto de Lacunas Semânticas e Institucionais
              </div>
              <div className="mt-1 font-mono text-[11px]">
                Seções totais: {crossAudit.semanticGapInventory.totalSections} · HISTORICAL_TEST separados: {crossAudit.semanticGapInventory.historicalTestsSeparated} · Reconciliadas por âncora (Fase 2): {crossAudit.semanticGapInventory.anchorReconciledCount}/{crossAudit.semanticGapInventory.normativeSectionsTotal} ({crossAudit.semanticGapInventory.coverageSemanticPct}%) · Referências tipadas: {crossAudit.semanticGapInventory.crossRefIndexedCount} · Revisão integral completa: {crossAudit.semanticGapInventory.semanticReviewComplete ? 'SIM' : 'NÃO (lacuna preservada)'}
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {crossAudit.semanticGapInventory.preservedInstitutionalGaps.map((g) => (
                  <li key={g.gapId}>
                    <strong>{g.gapId} ({g.title}):</strong> {g.honestyNote}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7EDF2] pt-3">
              <span className="font-mono text-[11px] text-[#52657A]">
                Exportação ED16 auditável (com SHA-256 e aviso SUS obrigatório):
              </span>
              <div className="flex flex-wrap gap-2">
                {(['markdown', 'json'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleExportCrossAudit(fmt, false)}
                    className={`inline-flex items-center gap-1 border px-3 py-1.5 font-mono text-xs font-semibold uppercase ${
                      crossExportFmt === fmt && crossExportPreview
                        ? 'border-[#245784] bg-[#245784] text-white'
                        : 'border-[#D3DEE8] bg-[#DCEBFA] text-[#25364A]'
                    }`}
                  >
                    <FileCode2 className="h-3.5 w-3.5" /> Pré-visualizar {fmt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleExportCrossAudit(crossExportFmt, true)}
                  className="inline-flex items-center gap-1 border border-[#245784] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#245784] hover:bg-[#F7FAFC]"
                >
                  <Download className="h-3.5 w-3.5" /> Baixar {crossExportFmt.toUpperCase()}
                </button>
              </div>
            </div>

            {crossExportPreview && (
              <pre className="max-h-64 overflow-auto border border-[#D3DEE8] bg-[#F7FAFC] p-3 font-mono text-[11px] text-[#25364A]">
                {crossExportPreview}
              </pre>
            )}
          </div>
        )}
      </section>

      <section className="min-w-0 border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
              <Lock className="h-4 w-4 shrink-0 text-[#245784]" /> Termo de Aceitação Final & Fechamento (P20 · P00–P20)
            </h2>
            <p className="mt-0.5 text-xs text-[#52657A]">
              Consolida ao vivo a verificação das 21 etapas (P00–P20), os 126 testes executáveis, o dossiê cruzado XAUD-01..08 e as 20 não-conformidades TESTADAS, mantendo trava permanente release_global = false.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunClosure}
            disabled={closureRunning}
            className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b] sm:w-auto"
          >
            <Play className="h-4 w-4 shrink-0" /> {closureRunning ? 'Validando P00–P20...' : 'Executar Aceitação Final (P20)'}
          </button>
        </div>

        {closureErrorMsg && (
          <div className="mt-4 border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
            {closureErrorMsg}
          </div>
        )}

        {!closure ? (
          <div className="mt-4">
            <HonestEmptyState
              title="Aceitação final P20 ainda não executada nesta sessão"
              description="Nenhum fechamento ou verificação de aceitação é executado automaticamente na inicialização. Clique em Executar Aceitação Final (P20) para consolidar ao vivo as 21 etapas (P00–P20) com trava release_global = false."
              reason="NOT_YET_RUN · ZERO_AUTOEXECUTION"
              actionLabel={closureRunning ? 'Validando...' : 'Executar Aceitação Final (P20)'}
              onAction={handleRunClosure}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border border-[#D3DEE8] px-3.5 py-2 font-mono text-xs text-[#25364A] ${
                closure.finalVerdict === 'PROTOTIPO_VALIDADO_COM_RESTRICOES_EXPLICITAS' ? 'bg-[#E2F1E7]' : 'bg-[#FFF0D3]'
              }`}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                Veredito P20 (<strong>{closure.closureId}</strong>): <strong>{closure.finalVerdict}</strong> · Etapas:{' '}
                <strong>{closure.stagesVerifiedCount}/{closure.stagesTotal}</strong> · Testes:{' '}
                <strong>{closure.suiteSummary.passed}/{closure.suiteSummary.total}</strong> · Cruzada:{' '}
                <strong>{closure.crossAuditSummary.checksPassed}/{closure.crossAuditSummary.totalChecks}</strong> · NCs:{' '}
                <strong>{closure.ncCoverage.tested}/{closure.ncCoverage.total} TESTADAS</strong> · release_global=false
              </span>
              <span className="shrink-0">SHA-256: {closure.closureSha256.slice(0, 16)}…</span>
            </div>

            <div className="max-w-full overflow-x-auto border border-[#E7EDF2]">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Etapa</th>
                    <th className="px-2.5 py-2">Entrega do Programa</th>
                    <th className="px-2.5 py-2">NCs</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-2.5 py-2">Evidência Verificada</th>
                  </tr>
                </thead>
                <tbody>
                  {closure.stages.map((st) => (
                    <tr key={st.stage} className="border-b border-[#E7EDF2] align-top">
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold text-[#245784]">{st.stage}</td>
                      <td className="min-w-[210px] px-2.5 py-1.5 font-medium text-[#25364A]">{st.title}</td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px] text-[#52657A]">
                        {st.ncIds.length > 0 ? st.ncIds.join(', ') : 'Estrutural'}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold">
                        {st.status === 'CONCLUIDA_VERIFICADA' ? (
                          <span className="text-[#166534]">● CONCLUÍDA</span>
                        ) : (
                          <span className="text-[#9A3412]">✖ FALHA</span>
                        )}
                      </td>
                      <td className="max-w-[340px] px-2.5 py-1.5 font-mono text-[11px] text-[#52657A] [overflow-wrap:anywhere]">
                        {st.evidenceRef}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-[#D97706] bg-[#FFF0D3] p-4 text-xs text-[#25364A]">
              <div className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#9A3412]">
                <AlertTriangle className="h-4 w-4 shrink-0" /> Restrições Permanentes Declaradas (release_global = false)
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {closure.declaredRestrictions.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <div className="mt-2 border-t border-[#D97706]/30 pt-2 font-mono text-[11px] text-[#9A3412]">
                {closure.susDisclaimer}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7EDF2] pt-3">
              <span className="font-mono text-[11px] text-[#52657A]">
                Exportação do Termo P20 (com closureSha256, release_global=false e aviso SUS):
              </span>
              <div className="flex flex-wrap gap-2">
                {(['markdown', 'json'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleExportClosure(fmt, false)}
                    className={`inline-flex items-center gap-1 border px-3 py-1.5 font-mono text-xs font-semibold uppercase ${
                      closureExportFmt === fmt && closureExportPreview
                        ? 'border-[#245784] bg-[#245784] text-white'
                        : 'border-[#D3DEE8] bg-[#DCEBFA] text-[#25364A]'
                    }`}
                  >
                    <FileCode2 className="h-3.5 w-3.5" /> Pré-visualizar {fmt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleExportClosure(closureExportFmt, true)}
                  className="inline-flex items-center gap-1 border border-[#245784] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#245784] hover:bg-[#F7FAFC]"
                >
                  <Download className="h-3.5 w-3.5" /> Baixar {closureExportFmt.toUpperCase()}
                </button>
              </div>
            </div>

            {closureExportPreview && (
              <pre className="max-h-64 overflow-auto border border-[#D3DEE8] bg-[#F7FAFC] p-3 font-mono text-[11px] text-[#25364A]">
                {closureExportPreview}
              </pre>
            )}
          </div>
        )}
      </section>

      {!latestTask ? (
        <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
          <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
            Auditoria SATYA A–L (Gate F22)
          </h3>
          <HonestEmptyState
            title="Auditoria SATYA A–L aguardando primeira tarefa"
            description="Execute uma análise em Nova análise para inspecionar os 12 eixos obrigatórios (A–L), seus ponteiros de testemunho e o produto do Gate F22."
            reason="AWAITING_TASK"
          />
        </section>
      ) : (
        <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#25364A]">
              Auditoria SATYA A–L — Tarefa {latestTask.taskId}
            </h3>
            <span className="font-mono text-xs font-semibold text-[#245784]">
              Gate F22 = {latestTask.satyaReport.gateProduct} ({latestTask.satyaReport.overallStatus}) · release_global = false
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
            {latestTask.satyaReport.auditAxes.map((ax) => (
              <div key={ax.axis} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
                <div className="flex items-center justify-between gap-2 font-mono font-semibold">
                  <span className="text-[#245784]">Eixo {ax.axis} · {ax.name}</span>
                  <span className={ax.auditVerdict === 'OK' ? 'text-[#166534]' : 'text-[#9A3412]'}>
                    {ax.auditVerdict} ({ax.status})
                  </span>
                </div>
                <p className="mt-1 text-[#52657A]">{ax.details}</p>
                <div className="mt-1.5 font-mono text-[10px] text-[#52657A]">
                  Ponteiros ({ax.witnessPointers.length}): {ax.witnessPointers.slice(0, 2).join(' · ') || 'nenhum'}
                  {ax.diagnosticCode ? ` · Diag: ${ax.diagnosticCode}` : ''}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

/* ========================= 16. RELATÓRIOS ========================= */
export const RelatoriosPage: React.FC<{ tasks: AnalysisTaskRecord[] }> = ({ tasks }) => {
  const [selectedTaskId, setSelectedTaskId] = useState(tasks[0]?.taskId ?? '');
  const [previewText, setPreviewText] = useState('');
  const [previewFormat, setPreviewFormat] = useState<'markdown' | 'csv' | 'json' | 'html'>('markdown');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const activeTaskId = selectedTaskId || tasks[0]?.taskId || '';
  const activeTask = tasks.find((t) => t.taskId === activeTaskId) ?? null;

  const handleLoadReport = async (fmt: 'markdown' | 'csv' | 'json' | 'html', download = false) => {
    if (!activeTaskId) return;
    setLoading(true);
    setErrorMsg(null);
    setPreviewFormat(fmt);
    try {
      const text = await misusApi.fetchReportText(activeTaskId, fmt);
      setPreviewText(text);
      if (download) {
        const ext = fmt === 'markdown' ? 'md' : fmt;
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${activeTaskId}_misus_report.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err: unknown) {
      setPreviewText('');
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao exportar relatório.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="ReportAssembler (ED16) — Exportações Estáticas com Proveniência Não-Removível"
        purpose="Gera e exporta o dossiê institucional completo em Markdown, CSV, JSON ou HTML imprimível mantendo obrigatoriamente a natureza dos dados e o aviso do SUS."
        howToUse={[
          'Selecione uma tarefa executada.',
          'Visualize ou baixe o relatório em Markdown, CSV, JSON ou HTML para impressão.',
        ]}
        caution="Nenhuma exportação pode omitir a marcação SINTÉTICO / IMPUTADO / HÍBRIDO nem o aviso obrigatório do SUS (MP16). Tarefas com revogação F23 ativa têm a exportação bloqueada até revalidação."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        {tasks.length === 0 ? (
          <HonestEmptyState
            title="Nenhum dossiê disponível para exportação"
            description="Execute uma análise em Nova análise para habilitar exportações estáticas (Markdown, CSV, JSON e HTML imprimível) com marcação não-removível de proveniência."
            reason="NO_TASKS_TO_EXPORT"
          />
        ) : (
          <div className="space-y-4">
            {activeTask?.revocationState?.exportBlocked && (
              <div className="border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
                <strong>EXPORTAÇÃO BLOQUEADA (F23):</strong> {activeTask.revocationState.exportBlockReason}
              </div>
            )}
            {errorMsg && (
              <div className="border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
                {errorMsg}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <select
                value={activeTaskId}
                onChange={(e) => {
                  setSelectedTaskId(e.target.value);
                  setErrorMsg(null);
                }}
                className="border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-xs"
              >
                {tasks.map((t) => (
                  <option key={t.taskId} value={t.taskId}>
                    {t.taskId} — {t.title} ({t.dataNature}){t.revocationState?.exportBlocked ? ' [REVOGADO F23]' : ''}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap gap-2">
                {(['markdown', 'csv', 'json', 'html'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={loading}
                    onClick={() => handleLoadReport(fmt, false)}
                    className={`inline-flex items-center gap-1 border px-3 py-1.5 font-mono text-xs font-semibold uppercase ${
                      previewFormat === fmt && previewText
                        ? 'border-[#245784] bg-[#245784] text-white'
                        : 'border-[#D3DEE8] bg-[#DCEBFA] text-[#25364A]'
                    }`}
                  >
                    <FileCode2 className="h-3.5 w-3.5" /> {fmt}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!activeTaskId || loading}
                  onClick={() => handleLoadReport(previewFormat, true)}
                  className="inline-flex items-center gap-1 border border-[#245784] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#245784] hover:bg-[#F7FAFC]"
                >
                  <Download className="h-3.5 w-3.5" /> Baixar {previewFormat.toUpperCase()}
                </button>
              </div>
            </div>

            {!previewText && !errorMsg && (
              <HonestEmptyState
                title="Selecione o formato para pré-visualizar o dossiê"
                description="Clique em MARKDOWN, CSV, JSON ou HTML acima para montar o relatório estático sanitizado com o aviso obrigatório do SUS e a proveniência integral."
                reason="READY_FOR_EXPORT_FORMAT"
              />
            )}

            {previewText && (
              <pre className="max-h-[28rem] overflow-auto border border-[#D3DEE8] bg-[#F7FAFC] p-4 font-mono text-xs text-[#25364A]">
                {previewText}
              </pre>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

/* ========================= 17. CONFIGURAÇÕES ========================= */
export const ConfiguracoesPage: React.FC<{
  usage: TokenBudgetState | null;
  onUsageUpdated: (u: TokenBudgetState) => void;
}> = ({ usage, onUsageUpdated }) => {
  const [uin, setUin] = useState(usage?.policy.Uin ?? 12000);
  const [uout, setUout] = useState(usage?.policy.Uout ?? 2048);
  const [rpm, setRpm] = useState(usage?.policy.rpmLimit ?? 15);
  const [model, setModel] = useState(usage?.policy.model ?? 'gemini-4-hydrogen');
  const [demoMode, setDemoMode] = useState(usage?.demoModeActive ?? false);
  const [freshDays, setFreshDays] = useState(30);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkpoints, setCheckpoints] = useState<TokenCheckpoint[]>([]);
  const [checkpointsLoaded, setCheckpointsLoaded] = useState(false);

  useEffect(() => {
    misusApi
      .getUsageCheckpoints()
      .then((res) => {
        setCheckpoints(res.checkpoints);
        setCheckpointsLoaded(true);
      })
      .catch(() => setCheckpointsLoaded(true));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      const res = await misusApi.updateUsagePolicy({
        Uin: uin,
        Uout: uout,
        rpmLimit: rpm,
        model,
        demoModeActive: demoMode,
        freshnessMaxAgeDays: freshDays,
      });
      onUsageUpdated(res.usage);
      setSavedMsg('Política de orçamento de tokens e atualidade atualizada no servidor.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao salvar política operacional.');
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Configurações Operacionais, TokenBudgetManager e Governança Travada"
        purpose="Ajusta limites locais da aplicação (Uin, Uout, RPM), roteamento de modelo Gemini server-side, política de atualidade e inspeção de checkpoints SHA-256."
        howToUse={[
          'Configure os limites operacionais locais (nunca apresentados como cotas oficiais do fabricante) e clique em Salvar política operacional.',
          'Consulte os checkpoints verificáveis gravados em bloqueios de orçamento ou sínteses auditadas.',
        ]}
        expectedOutput="Limites B_in/B_out recalculados no servidor com origem LOCAL_APP_OPERATIONAL_CAP e trilha íntegra de checkpoints."
        caution="SATYA IA / SATYA 2.0 e release_global=false são imutáveis pela interface. Nenhuma chave de API é solicitada ou exibida no navegador."
      />

      <section className="border border-[#D3DEE8] bg-[#E2F1E7] p-4 text-xs text-[#25364A]">
        <div className="flex items-center gap-2 font-semibold">
          <Lock className="h-4 w-4 text-[#245784]" /> Governança SATYA Travada (Não Desativável)
        </div>
        <p className="mt-1">
          Kernel: <span className="font-mono">SATYA-IA/2.0</span> · Estado: <strong>ATIVO</strong> · <span className="font-mono">release_global = false</span> · Autoexecução na inicialização: <strong>DESATIVADA</strong>.
        </p>
      </section>

      <form onSubmit={handleSave} className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <h2 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
          <Sliders className="h-4 w-4 text-[#245784]" /> Parâmetros do TokenBudgetManager (§03)
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Modelo padrão server-side</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
              <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Limite U_in (tokens de entrada)</label>
            <input
              type="number"
              value={uin}
              onChange={(e) => setUin(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Limite U_out (tokens de saída)</label>
            <input
              type="number"
              value={uout}
              onChange={(e) => setUout(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Limite RPM (req/min)</label>
            <input
              type="number"
              value={rpm}
              onChange={(e) => setRpm(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">FreshnessPolicy (dias máximos)</label>
            <input
              type="number"
              value={freshDays}
              onChange={(e) => setFreshDays(Number(e.target.value))}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#25364A]">
              <input
                type="checkbox"
                checked={demoMode}
                onChange={(e) => setDemoMode(e.target.checked)}
                className="h-4 w-4 accent-[#245784]"
              />
              Forçar Modo Demonstrativo sem Gemini (MP19)
            </label>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7EDF2] pt-3 text-xs">
          <span className="font-mono text-[#52657A]">
            B_in = {usage?.Bin ?? uin} · B_out = {usage?.Bout ?? uout} · Origem: {usage?.limitOrigin ?? 'LOCAL_APP_OPERATIONAL_CAP'} (limites de fabricante: {usage?.vendorLimitsVerified ? 'verificados' : 'não verificados'}) · Tokens na sessão: {(usage?.totalInputTokensUsed ?? 0) + (usage?.totalOutputTokensUsed ?? 0)}
          </span>
          <button
            type="submit"
            className="border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b]"
          >
            Salvar política operacional
          </button>
        </div>

        {errorMsg && <div className="mt-3 border border-[#D97706] bg-[#FFF0D3] p-2.5 text-xs text-[#9A3412]">{errorMsg}</div>}
        {savedMsg && <div className="mt-3 border border-[#D3DEE8] bg-[#E2F1E7] p-2.5 text-xs">{savedMsg}</div>}
      </form>

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5 text-xs">
        <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
          Checkpoints Verificáveis com Hash SHA-256 de Artefatos (NC16)
        </h3>
        {!checkpointsLoaded || checkpoints.length === 0 ? (
          <HonestEmptyState
            title="Nenhum checkpoint de orçamento registrado até o momento"
            description="Checkpoints SHA-256 são gravados automaticamente quando há bloqueio por estouro de orçamento (T_in + H > B_in) ou solicitação explícita de trilha auditável — nenhum checkpoint artificial é pré-populado."
            reason="EMPTY_CHECKPOINT_LEDGER"
          />
        ) : (
          <div className="space-y-2">
            {checkpoints.map((cp) => (
              <div key={cp.checkpointId} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono font-semibold text-[#245784]">
                  <span>{cp.checkpointId} · {cp.operation}</span>
                  <span>{cp.timestamp}</span>
                </div>
                <p className="mt-1 text-[#25364A]">{cp.message}</p>
                <div className="mt-1 font-mono text-[10px] text-[#52657A]">
                  InputSHA256: {cp.inputArtifactSha256.slice(0, 16)}… · OutputSHA256: {cp.outputArtifactSha256 ? `${cp.outputArtifactSha256.slice(0, 16)}…` : 'n/a'} · CheckpointSHA256: {cp.checkpointSha256.slice(0, 16)}…
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

/* ========================= 18. GUIA DE UTILIZAÇÃO ========================= */
export const GuiaPage: React.FC = () => {
  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Manual Operacional, Glossário e Manifesto Honesto MISUS / SATYA"
        purpose="Consolida exemplos válidos, contraexemplos bloqueados pelo Kernel SATYA, termos técnicos e a fronteira exata entre o que está implementado e as lacunas restantes."
        howToUse={[
          'Compare um exemplo válido de execução híbrida (R-E) com contraexemplos reprovados pelo Gate F22.',
          'Consulte o manifesto ao final para conferir exatamente quais controles estão executáveis neste protótipo.',
        ]}
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <h2 className="font-display text-lg font-bold text-[#25364A]">
          Guia Autoinstrucional da MISUS — Manual, Glossário, Contraexemplos e Manifesto de Implementação
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#52657A]">
          Este guia orienta o uso completo do protótipo computacional MISUS sob governança SATYA IA / SATYA 2.0,
          incluindo a distinção rigorosa entre dados reais observados, dados imputados (OCDE/JRC) e dados sintéticos (UNECE/ONS).
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
            <h3 className="font-display text-sm font-semibold text-[#245784]">Exemplo válido</h3>
            <p className="mt-1 text-[#25364A]">
              Executar uma análise híbrida da rota R-E (MI08→MI13→MI14→MI15), verificar que o Plano B mantém piso assistencial (+4,5%), capacidade (+8 h), orçamento (+1,2) e caixa (+0,8), e exportar o dossiê com marcação <span className="font-mono">SINTÉTICO — SIMULAÇÃO</span> preservada.
            </p>
          </div>
          <div className="border border-[#D3DEE8] bg-[#FFF0D3] p-3.5 text-xs">
            <h3 className="font-display text-sm font-semibold text-[#9A3412]">Contraexemplo bloqueado por SATYA</h3>
            <p className="mt-1 text-[#25364A]">
              Aprovar o Plano C porque apresenta orçamento positivo (+6) e RCEI favorável, ignorando seu déficit de caixa (-14); ou substituir valores ausentes (⊥) por zero para inflar artificialmente uma taxa; ou rotular dado sintético como OBSERVADO. Todos esses casos são bloqueados em runtime.
            </p>
          </div>
        </div>
      </section>

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
          Glossário Operacional MISUS / SATYA
        </h3>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {SELF_INSTRUCTIONAL_GLOSSARY.map((g) => (
            <div key={g.term} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
              <div className="font-mono font-semibold text-[#245784]">{g.term}</div>
              <p className="mt-1 text-[#25364A]">{g.definition}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5 text-xs">
        <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
          Manifesto Honesto de Cobertura e Limitações do Protótipo
        </h3>
        <ul className="list-disc space-y-1.5 pl-5 text-[#25364A]">
          <li>
            <strong>Implementado de forma executável (P00–P20):</strong> CorpusReader sobre os 5 protocolos anexos (UTF-8, SHA-256, segmentação, deduplicação exata, RuleRegistry); Kernel SATYA IA / SATYA 2.0 não desativável (Gate F22, DAG F23, Auditoria A–L, MP21, MP22 e auditoria pós-geração Gemini NC08); MathematicalKernel (BigInt/Racionais, Bareiss×Leibniz, combinatória, N:N, lógica ternária, cálculo numérico, intervalos, economia SUS); Motor OCDE/JRC S01–S10 (Rubin MI, Cronbach, PCA, Linear/Geométrica/MCA Condorcet, D05, variância nula); 20 Matrizes MI01–MI20; 16 Perfis MIS-01–MIS-16; Metamatriz 20×20 K e Hiperarestas H; Catálogo Científico NC19 (TESTADO vs CATALOGADO); ScenarioOptimizer Planos A–G isolados (NC06); Checkpoints SHA-256 e limites locais honestos (NC16); Gate universal HTTP e endurecimento CSV/XSS/SSRF/anti-replay (NC18); ProvenanceTooltip 24 campos; Aviso SUS permanente; ReportAssembler MD/CSV/JSON/HTML com manifesto SHA-256 (ED16); Suíte executável completa de 126 testes (T01–T34, IA-T01–IA-T18, MP01–MP22, RC01–RC40 e Verificadores Discriminativos NC15); Auditoria Cruzada Normativa XAUD-01..08 &amp; Inventário de Lacunas Semânticas (P19); e Termo de Aceitação Final P00–P20 com trava permanente <span className="font-mono">release_global = false</span> (P20).
          </li>
          <li>
            <strong>Limitações declaradas com transparência:</strong> Não há pactuação ou credenciamento institucional com MS/DATASUS/RNDS/HÓRUS/Conecta gov.br (25 instituições estritamente <span className="font-mono">CANDIDATA — NÃO PACTUADA</span>); fontes públicas oficiais (IBGE, SIDRA, SICONFI, DEMAS) dependem de conectividade de rede no momento do clique do usuário; persistência atual é em memória de execução do servidor; modelos Gemini pagos não são ativados sem autorização prévia explícita; revisão semântica integral linha-a-linha dos 5 protocolos (<span className="font-mono">coverage_semantic &lt; 100%</span>) permanece declarada sem atalhos; e a trava <span className="font-mono">release_global = false</span> permanece ativa por desenho.
          </li>
        </ul>
      </section>
    </div>
  );
};
