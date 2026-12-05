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
import React, { useState } from 'react';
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
  FormulaExplanation,
  OECDCompositeInput,
  OECDCompositeResult,
  TokenBudgetState,
  UnitTestResult,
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
import { ContextualGuide, InstitutionalBarChart } from '../components/ContextualGuide.tsx';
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

  const handleCompute = async () => {
    setLoading(true);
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
          'Clique em Calcular Indicador Composto OCDE/JRC e inspecione o ProvenanceTooltip e as fórmulas detalhadas.',
        ]}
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
          {formulasOut.map((f) => (
            <FormulaExplainer key={f.formulaId} formula={f} />
          ))}
        </div>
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
  const [loading, setLoading] = useState(false);

  const handleRevoke = async (rootId: string) => {
    if (!latestTask) return;
    setLoading(true);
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
      />

      {!latestTask ? (
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-6 text-center text-xs text-[#52657A]">
          Nenhuma análise executada ainda. Crie uma análise em <strong>Nova análise</strong> para inspecionar o grafo de evidências e testar a revogação F23.
        </div>
      ) : (
        <div className="space-y-4">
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

/* ========================= 15. AUDITORIA SATYA & TESTES MP01–MP22 ========================= */
export const AuditoriaPage: React.FC<{ latestTask: AnalysisTaskRecord | null }> = ({ latestTask }) => {
  const [suite, setSuite] = useState<{
    total: number;
    passed: number;
    failed: number;
    executedAt: string;
    results: UnitTestResult[];
  } | null>(null);
  const [running, setRunning] = useState(false);

  const handleRunTests = async () => {
    setRunning(true);
    try {
      const res = await misusApi.runTests();
      setSuite(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Auditoria SATYA (Eixos A–L, Gate F22) e Suíte Executável MP01–MP22"
        purpose="Exibe a auditoria dos 12 eixos A–L sobre a última análise e executa ao vivo, no servidor, os testes verificáveis MP01–MP22 e invariantes SATYA."
        howToUse={[
          'Clique em Executar Bateria MP01–MP22 + SATYA agora para rodar asserções reais no backend.',
          'Consulte os 12 eixos da Auditoria A–L gerados para a análise mais recente.',
        ]}
        caution="Nenhum resultado de teste é simulado ou importado de registros históricos dos documentos."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
              <ShieldCheck className="h-4 w-4 text-[#245784]" /> Bateria Executável MP01–MP22 e Invariantes SATYA
            </h2>
            <p className="text-xs text-[#52657A]">
              Executa asserções reais sobre CorpusReader, TokenBudgetManager, MathematicalKernel, OCDE/JRC, Gate F22, DAG F23, MP21 e MP22.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunTests}
            disabled={running}
            className="inline-flex items-center gap-1.5 border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b]"
          >
            <Play className="h-4 w-4" /> {running ? 'Executando testes...' : 'Executar Bateria MP01–MP22 agora'}
          </button>
        </div>

        {suite && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#D3DEE8] bg-[#E2F1E7] px-3.5 py-2 font-mono text-xs text-[#25364A]">
              <span>
                Resultado ao vivo: <strong>{suite.passed}/{suite.total} PASS</strong> · Falhas: <strong>{suite.failed}</strong>
              </span>
              <span>Executado em: {suite.executedAt}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Código</th>
                    <th className="px-2.5 py-2">Verificação</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-2.5 py-2 text-right">Tempo</th>
                    <th className="px-2.5 py-2">Evidência de Execução</th>
                  </tr>
                </thead>
                <tbody>
                  {suite.results.map((r) => (
                    <tr key={r.id} className="border-b border-[#E7EDF2]">
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold text-[#245784]">{r.id}</td>
                      <td className="px-2.5 py-1.5 font-medium text-[#25364A]">{r.name}</td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-semibold">
                        {r.status === 'PASS' ? (
                          <span className="text-[#166534]">● PASS</span>
                        ) : (
                          <span className="text-[#9A3412]">✖ FAIL</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-[#52657A]">{r.durationMs} ms</td>
                      <td className="px-2.5 py-1.5 text-[#52657A]">{r.assertionSummary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {latestTask && (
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
          <div className="py-6 text-center text-xs text-[#52657A]">
            Nenhuma análise disponível para exportar. Execute uma análise em <strong>Nova análise</strong> primeiro.
          </div>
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Configurações Operacionais, TokenBudgetManager e Governança Travada"
        purpose="Ajusta limites de entrada/saída de tokens (Uin, Uout), taxa RPM, roteamento de modelo Gemini server-side e política de atualidade."
        howToUse={['Configure os limites desejados e clique em Salvar política operacional.']}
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
            B_in = {usage?.Bin ?? Math.min(64000, uin)} · B_out = {usage?.Bout ?? Math.min(8192, uout)} · Tokens usados na sessão: {(usage?.totalInputTokensUsed ?? 0) + (usage?.totalOutputTokensUsed ?? 0)}
          </span>
          <button
            type="submit"
            className="border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b]"
          >
            Salvar política operacional
          </button>
        </div>

        {savedMsg && <div className="mt-3 border border-[#D3DEE8] bg-[#E2F1E7] p-2.5 text-xs">{savedMsg}</div>}
      </form>
    </div>
  );
};

/* ========================= 18. GUIA DE UTILIZAÇÃO ========================= */
export const GuiaPage: React.FC = () => {
  return (
    <div className="space-y-5">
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
            <strong>Implementado de forma executável:</strong> CorpusReader sobre os 5 protocolos anexos (UTF-8, SHA-256, segmentação, deduplicação exata, RuleRegistry); Kernel SATYA IA / SATYA 2.0 não desativável (Gate F22, DAG F23, Auditoria A–L, MP21, MP22); MathematicalKernel (BigInt/Racionais, Bareiss×Leibniz, combinatória, N:N, lógica ternária, cálculo numérico, intervalos, economia SUS); Motor OCDE/JRC S01–S10 (Rubin MI, Cronbach, PCA, Linear/Geométrica/MCA Condorcet, D05); 20 Matrizes MI01–MI20; 16 Perfis MIS-01–MIS-16; Metamatriz 20×20 K e Hiperarestas H; ScenarioOptimizer Planos A–G; ProvenanceTooltip 20 campos; ReportAssembler MD/CSV/JSON/HTML; Suíte MP01–MP22.
          </li>
          <li>
            <strong>Limitações declaradas com transparência:</strong> Não há pactuação ou credenciamento institucional com MS/DATASUS/RNDS/HÓRUS/Conecta gov.br; fontes públicas oficiais (IBGE, SIDRA, SICONFI, DEMAS) dependem de conectividade de rede no momento do clique do usuário; persistência atual é em memória de execução do servidor; modelos Gemini pagos não são ativados sem autorização prévia explícita.
          </li>
        </ul>
      </section>
    </div>
  );
};
