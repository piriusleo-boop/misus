/**
 * MISUS — Páginas de Apoio Científico, Verificação, Instituições, Relatórios e Guia (§12–§14, §22)
 *
 * - IndicadoresPage ("Indicadores")
 * - MetodosPage ("Como os resultados foram obtidos")
 * - EvidenciasPage ("Informações que sustentam os resultados")
 * - InstituicoesPage ("Instituições")
 * - AuditoriaPage ("Verificação dos resultados" — sem exposição de suítes internas de software §22)
 * - RelatoriosPage ("Relatórios")
 * - GuiaPage ("Guia de utilização")
 */
import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  AnalysisTaskRecord,
  FormulaExplanation,
  OECDCompositeInput,
  OECDCompositeResult,
  ScientificMethodCatalogSummary,
  TokenBudgetState,
} from '../../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../../shared/contracts/misus.ts';
import {
  CANDIDATE_INSTITUTIONS,
  CANDIDATE_SUS_SOURCES,
  OCDE_CAVEATS_D,
  OCDE_STEPS,
  SECTOR_METHODS_SUMMARY,
} from '../../shared/registry/catalogs.ts';
import {
  ContextualGuide,
  HonestEmptyState,
  InstitutionalBarChart,
} from '../components/ContextualGuide.tsx';
import { FormulaExplainer } from '../components/FormulaExplainer.tsx';
import { ProvenanceTooltip } from '../components/ProvenanceTooltip.tsx';
import { misusApi } from '../lib/api.ts';
import {
  cleanInternalCodes,
  formatAuditAxisHuman,
  formatDataNatureShort,
  formatEpistemicStateShort,
  formatMatrixNameHuman,
  formatPeriodHuman,
  formatProfileNameHuman,
  formatVerificationStatusHuman,
  sanitizeUserError,
} from '../lib/naturalLanguage.ts';

/* ========================= INDICADORES ========================= */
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
        units: ['Região Norte (exemplo)', 'Região Sul (exemplo)', 'Região Leste (exemplo)', 'Região Oeste (exemplo)', 'Região Centro (exemplo)'],
        indicators: [
          { id: 'COB_APS', name: 'Cobertura de Atenção Primária (%)', polarity: 1 },
          { id: 'CAP_SEG', name: 'Capacidade segura de atendimento (%)', polarity: 1 },
          { id: 'ESPERA', name: 'Tempo médio de espera (dias)', polarity: -1 },
          { id: 'ESTQ_MED', name: 'Disponibilidade de medicamentos (%)', polarity: 1 },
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
        sourceNote: 'Exemplo demonstrativo com dados simulados e duas lacunas para ilustrar o cálculo comparativo de indicadores',
      });
      setResult(res);
    } catch (err: unknown) {
      setErrorMsg(
        sanitizeUserError(err, 'Não foi possível calcular o indicador comparativo neste momento.'),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Indicadores síntese comparativos"
        purpose="Combina vários indicadores de saúde (como cobertura, capacidade de atendimento, tempo de espera e acesso a medicamentos) em uma nota comparativa transparente, mostrando como o método escolhido afeta a classificação."
        howToUse={[
          'Escolha como lidar com dados ausentes, como colocar os indicadores na mesma escala e como atribuir pesos.',
          'Clique em Calcular indicador comparativo para ver a pontuação, a sensibilidade da classificação e o passo a passo do cálculo.',
        ]}
        caution="Este simulador utiliza um conjunto de exemplo com informações simuladas para demonstrar o método de cálculo."
      />

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Tratamento de dados ausentes</label>
            <select
              value={imputation}
              onChange={(e) => setImputation(e.target.value as OECDCompositeInput['imputation'])}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-2 text-xs text-[#1E2F42]"
            >
              <option value="MULTIPLE_IMPUTATION">Estimativa múltipla com incerteza (recomendado)</option>
              <option value="HOT_DECK">Uso de unidade semelhante como referência</option>
              <option value="MEAN">Substituição pela média simples</option>
              <option value="NONE">Manter sem preenchimento</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Padronização da escala</label>
            <select
              value={normalization}
              onChange={(e) => setNormalization(e.target.value as OECDCompositeInput['normalization'])}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-2 text-xs text-[#1E2F42]"
            >
              <option value="MIN_MAX">Escala proporcional de 0 a 1</option>
              <option value="Z_SCORE">Desvio em relação à média</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Peso dos indicadores</label>
            <select
              value={weighting}
              onChange={(e) => setWeighting(e.target.value as OECDCompositeInput['weighting'])}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-2 text-xs text-[#1E2F42]"
            >
              <option value="PCA">Pesos derivados da relação entre indicadores</option>
              <option value="EQUAL">Peso igual para todos os indicadores</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Forma de combinação</label>
            <select
              value={aggregation}
              onChange={(e) => setAggregation(e.target.value as OECDCompositeInput['aggregation'])}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-2 text-xs text-[#1E2F42]"
            >
              <option value="LINEAR">Média ponderada linear</option>
              <option value="GEOMETRIC">Média geométrica (exige valores positivos)</option>
              <option value="MCA_CONDORCET">Comparação direta sem compensação</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={handleCompute}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61]"
          >
            <Play className="h-4 w-4" /> {loading ? 'Calculando...' : 'Calcular indicador comparativo'}
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#7A4B00]">
            {errorMsg}
          </div>
        )}

        {!result && (
          <div className="mt-5 border-t border-[#E7EDF2] pt-4">
            <HonestEmptyState
              title="Nenhum indicador comparativo calculado ainda"
              description="Escolha as opções desejadas acima e clique em Calcular indicador comparativo para ver o resultado de demonstração e o detalhamento do cálculo."
              actionLabel={loading ? 'Calculando...' : 'Calcular agora'}
              onAction={handleCompute}
            />
          </div>
        )}

        {result && (
          <div className="mt-5 space-y-4 border-t border-[#E7EDF2] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#25364A]">
              <div>
                Consistência interna entre indicadores:{' '}
                <strong>{result.cronbachAlpha !== null ? result.cronbachAlpha.toLocaleString('pt-BR') : 'Não aplicável'}</strong>{' '}
                · Valores ausentes tratados: {result.missingCellsCount} de {result.totalCellsCount}
              </div>
              <ProvenanceTooltip provenance={result.provenance} />
            </div>

            {result.caveatsTriggered.length > 0 && (
              <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs text-[#5C3A00]">
                <div className="font-semibold">Ressalvas importantes sobre este cálculo:</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {result.caveatsTriggered.map((c, i) => (
                    <li key={i}>{cleanInternalCodes(c)}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                    <th className="px-3 py-2 font-semibold">Território de exemplo</th>
                    <th className="px-3 py-2 text-right font-semibold">Pontuação principal</th>
                    <th className="px-3 py-2 text-right font-semibold">Posição</th>
                    <th className="px-3 py-2 text-right font-semibold">Média linear</th>
                    <th className="px-3 py-2 text-right font-semibold">Média geométrica</th>
                    <th className="px-3 py-2 text-right font-semibold">Variação de posição</th>
                    <th className="px-3 py-2 font-semibold">Origem</th>
                  </tr>
                </thead>
                <tbody>
                  {result.scores.map((s) => (
                    <tr key={s.unit} className="border-b border-[#EDF2F7]">
                      <td className="px-3 py-2.5 font-medium text-[#1E2F42]">{s.unit}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        {s.score !== null ? s.score.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : 'Indisponível'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{s.rank ? `${s.rank}º` : '—'}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {s.linearScore !== null ? s.linearScore.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {s.geometricScore !== null ? s.geometricScore.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : 'Não aplicável'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{s.rankShiftSensitivity}</td>
                      <td className="px-3 py-2.5">
                        <ProvenanceTooltip provenance={s.provenance} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <InstitutionalBarChart
              title="Comparativo visual das pontuações calculadas"
              unit="escala comparativa padronizada"
              originNotice={formatDataNatureShort(result.provenance.origin)}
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
        <div className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#1E2F42]">
            Etapas seguidas na construção de indicadores compostos
          </h3>
          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {OCDE_STEPS.map((st, idx) => (
              <div key={st.id} className="border-b border-[#EDF2F7] pb-1.5 last:border-b-0">
                <span className="font-semibold text-[#1D4E7A]">{idx + 1}. {st.name}:</span>{' '}
                <span className="text-[#25364A]">{cleanInternalCodes(st.summary)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#1E2F42]">
            Cuidados metodológicos observados
          </h3>
          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {OCDE_CAVEATS_D.map((d, idx) => (
              <div key={d.id} className="border-b border-[#EDF2F7] pb-1.5 last:border-b-0">
                <span className="font-semibold text-[#1D4E7A]">Cuidado {idx + 1}:</span>{' '}
                <span className="text-[#25364A]">{cleanInternalCodes(d.note)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

/* ========================= COMO OS RESULTADOS FORAM OBTIDOS ========================= */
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
      .catch(() => {});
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
      setErrorMsg(sanitizeUserError(err, 'Não foi possível executar este cálculo demonstrativo.'));
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Como os resultados foram obtidos"
        purpose="Permite testar e compreender, passo a passo, os principais cálculos econômicos, estatísticos e lógicos usados nas análises do SUS."
        howToUse={[
          'Ajuste os valores de exemplo ou clique diretamente em um dos cálculos abaixo.',
          'Observe o passo a passo, as unidades utilizadas e as limitações de cada método.',
        ]}
      />

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-[#1E2F42]">
          <Calculator className="h-4 w-4 text-[#1D4E7A]" /> Demonstração interativa dos cálculos
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Diferença de custo (R$)</label>
            <input
              type="number"
              value={deltaC}
              onChange={(e) => setDeltaC(Number(e.target.value))}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Ganho em saúde (0 bloqueia divisão)</label>
            <input
              type="number"
              step="0.5"
              value={deltaE}
              onChange={(e) => setDeltaE(Number(e.target.value))}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Total de itens (n)</label>
            <input
              type="number"
              value={combN}
              onChange={(e) => setCombN(Number(e.target.value))}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Tamanho do grupo (k)</label>
            <input
              type="number"
              value={combK}
              onChange={(e) => setCombK(Number(e.target.value))}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => runMathTool('ECONOMIC')}
            className="rounded-sm bg-[#1D4E7A] px-3.5 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61]"
          >
            Avaliação econômica em saúde
          </button>
          <button
            type="button"
            onClick={() => runMathTool('DET')}
            className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-1.5 text-xs font-semibold text-[#1E2F42] hover:bg-[#E8F2FC]"
          >
            Conferência exata de matrizes
          </button>
          <button
            type="button"
            onClick={() => runMathTool('COMB')}
            className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-1.5 text-xs font-semibold text-[#1E2F42] hover:bg-[#E8F2FC]"
          >
            Combinações exatas
          </button>
          <button
            type="button"
            onClick={() => runMathTool('TERNARY')}
            className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-1.5 text-xs font-semibold text-[#1E2F42] hover:bg-[#E8F2FC]"
          >
            Tratamento de dados ausentes
          </button>
          <button
            type="button"
            onClick={() => runMathTool('CALCULUS')}
            className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-1.5 text-xs font-semibold text-[#1E2F42] hover:bg-[#E8F2FC]"
          >
            Variação e acumulação numérica
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs text-[#7A4B00]">
            {errorMsg}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {formulasOut.length === 0 ? (
            <HonestEmptyState
              title="Nenhum cálculo demonstrativo selecionado"
              description="Escolha um dos botões acima para ver o passo a passo completo, os valores usados e os limites de cada cálculo."
            />
          ) : (
            formulasOut.map((f) => <FormulaExplainer key={f.formulaId} formula={f} />)
          )}
        </div>
      </section>

      {catalogInfo && (
        <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 text-xs">
          <h3 className="mb-1 font-display text-sm font-semibold text-[#1E2F42]">
            Referências metodológicas utilizadas na ferramenta
          </h3>
          <p className="mb-3 text-[#52657A]">
            Separa claramente os métodos disponíveis para execução direta daqueles registrados apenas como referência de leitura.
          </p>
          <div className="max-h-64 overflow-y-auto rounded-sm border border-[#E7EDF2]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                  <th className="px-3 py-2 font-semibold">Método</th>
                  <th className="px-3 py-2 font-semibold">Disponibilidade</th>
                  <th className="px-3 py-2 font-semibold">Observação</th>
                </tr>
              </thead>
              <tbody>
                {catalogInfo.methods.map((m) => (
                  <tr key={m.methodId} className="border-b border-[#EDF2F7]">
                    <td className="px-3 py-2 font-medium text-[#1E2F42]">{cleanInternalCodes(m.name)}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-medium">
                      {m.maturity === 'TESTADO' ? (
                        <span className="text-[#185C37]">● Disponível para cálculo</span>
                      ) : m.maturity === 'BLOQUEADO_LACUNA_CORPUS' ? (
                        <span className="text-[#7A4B00]">◌ Indisponível por falta de especificação</span>
                      ) : (
                        <span className="text-[#1D4E7A]">◆ Referência metodológica</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-[#52657A]">{cleanInternalCodes(m.blockingNote || m.corpusReference)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 text-xs">
        <h3 className="mb-2 font-display text-sm font-semibold text-[#1E2F42]">
          Referências de avaliação em saúde pública
        </h3>
        <div className="space-y-2 leading-relaxed text-[#25364A]">
          <div>
            <strong>Avaliação de tecnologias em saúde (CONITEC):</strong>{' '}
            {cleanInternalCodes(`${SECTOR_METHODS_SUMMARY.CONITEC.protocolCount}; ${SECTOR_METHODS_SUMMARY.CONITEC.decisionCount}; ${SECTOR_METHODS_SUMMARY.CONITEC.economicCount}`)}
          </div>
          <div>
            <strong>Análise de impacto regulatório e econômico:</strong>{' '}
            {cleanInternalCodes(`${SECTOR_METHODS_SUMMARY.CIPI.principles}; ${SECTOR_METHODS_SUMMARY.CIPI.methods}`)}
          </div>
        </div>
      </section>
    </div>
  );
};

/* ========================= INFORMAÇÕES QUE SUSTENTAM OS RESULTADOS ========================= */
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
        'Informação marcada como invalidada pelo usuário para revisão dos resultados dependentes',
      );
      setRevocationMsg(
        `A informação foi invalidada e ${res.revokedNodeIds.length} item(ns) dependente(s) nesta análise foram automaticamente sinalizados para revisão. A exportação de relatórios desta análise fica temporariamente suspensa até nova análise.`,
      );
      onTaskUpdated(latestTask.taskId);
    } catch (err: unknown) {
      setErrorMsg(sanitizeUserError(err, 'Não foi possível invalidar esta informação no momento.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Informações que sustentam os resultados"
        purpose="Mostra quais registros e conclusões sustentam a análise atual e permite sinalizar uma informação como inválida para ver automaticamente o que depende dela."
        howToUse={[
          'Realize uma análise na tela inicial para visualizar as informações que sustentam os resultados.',
          'Caso identifique algum dado incorreto ou desatualizado, utilize o botão Invalidar informação para sinalizar todos os resultados dependentes.',
        ]}
      />

      {!latestTask ? (
        <HonestEmptyState
          title="Nenhuma informação registrada nesta sessão"
          description="Realize uma análise para visualizar os registros que sustentam cada conclusão e acompanhar eventuais revisões."
        />
      ) : (
        <div className="space-y-4">
          {errorMsg && (
            <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#7A4B00]">
              {errorMsg}
            </div>
          )}
          {revocationMsg && (
            <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#5C3A00]">
              {revocationMsg}
            </div>
          )}

          <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
            <h2 className="mb-3 font-display text-sm font-semibold text-[#1E2F42]">
              Registros utilizados — {formatProfileNameHuman(latestTask.profileId, latestTask.title)} ({latestTask.territory})
            </h2>
            <div className="space-y-2.5 text-xs">
              {latestTask.evidences.map((ev, idx) => (
                <div
                  key={ev.evidenceId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#1E2F42]">
                      Registro {idx + 1} ·{' '}
                      <span className={ev.revoked ? 'text-[#9A3412]' : 'text-[#185C37]'}>
                        {ev.revoked ? 'Invalidado para revisão' : 'Ativo'}
                      </span>{' '}
                      · <span className="text-[#4F647A]">{formatEpistemicStateShort(ev.epistemicState)}</span>
                    </div>
                    <p className="mt-1 text-[#25364A]">{cleanInternalCodes(ev.excerpt)}</p>
                    <p className="mt-0.5 text-[11px] text-[#52657A]">
                      Critério de aceitação: {cleanInternalCodes(ev.admissibilityReason)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loading || ev.revoked}
                    onClick={() => handleRevoke(ev.evidenceId)}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-3 py-1.5 text-xs font-semibold text-[#5C3A00] hover:bg-[#FCEFC7] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> {ev.revoked ? 'Já invalidado' : 'Invalidar informação'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
            <h3 className="mb-3 font-display text-sm font-semibold text-[#1E2F42]">
              Conclusões derivadas nesta análise
            </h3>
            <div className="space-y-2.5 text-xs">
              {latestTask.claims.map((cl, idx) => (
                <div
                  key={cl.claimId}
                  className={`rounded-sm border p-3.5 ${
                    cl.revoked ? 'border-[#E6C98B] bg-[#FFF8E6]' : 'border-[#E7EDF2] bg-[#F7FAFC]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1D4E7A]">
                      Conclusão {idx + 1} · {formatMatrixNameHuman(cl.matrixId)}
                    </span>
                    <span className="text-[11px] text-[#52657A]">
                      {formatEpistemicStateShort(cl.epistemicState)}
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-[#1E2F42]">{cleanInternalCodes(cl.statement)}</p>
                  {cl.revocationReason && (
                    <p className="mt-1 font-semibold text-[#9A3412]">
                      Motivo da invalidação: {cleanInternalCodes(cl.revocationReason)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

/* ========================= INSTITUIÇÕES ========================= */
export const InstituicoesPage: React.FC = () => {
  const [filterCat, setFilterCat] = useState('ALL');
  const filtered = CANDIDATE_INSTITUTIONS.filter((i) => filterCat === 'ALL' || i.category === filterCat);

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Instituições de referência do SUS"
        purpose="Apresenta os 25 órgãos públicos, conselhos, entidades reguladoras e organismos internacionais relacionados às informações sobre o Sistema Único de Saúde."
        howToUse={['Filtre por área de atuação para conhecer o papel de cada instituição e acessar seu portal público oficial.']}
        caution="Nenhuma das instituições listadas possui convênio, homologação ou vínculo formal com esta ferramenta."
      />

      <section className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-4 text-xs leading-relaxed text-[#5C3A00]">
        <strong>Esclarecimento institucional:</strong> As 25 instituições e {CANDIDATE_SUS_SOURCES.length} fontes públicas listadas abaixo servem apenas como referência informativa sobre o ecossistema do SUS. Não há convênio, credenciamento, parceria oficial ou acesso institucional restrito ativo nesta ferramenta.
      </section>

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#1E2F42]">
            <Building2 className="h-4 w-4 text-[#1D4E7A]" /> 25 instituições de referência
          </h2>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs text-[#1E2F42]"
          >
            <option value="ALL">Todas as áreas (25)</option>
            <option value="FEDERAL_SUS">Gestão federal do SUS</option>
            <option value="REGULACAO_CTI">Regulação e avaliação de tecnologias</option>
            <option value="CONTROLE_FISCAL">Controle e finanças públicas</option>
            <option value="ESTATISTICA_PESQUISA">Estatística e pesquisa</option>
            <option value="GESTAO_FEDERATIVA">Gestão federativa e controle social</option>
            <option value="INTERNACIONAL">Organismos internacionais</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((inst) => (
            <div key={inst.id} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-[#1D4E7A]">{inst.acronym}</span>
                <span className="text-[11px] font-medium text-[#7A4B00]">Sem vínculo formal</span>
              </div>
              <div className="mt-1 font-semibold text-[#1E2F42]">{inst.name}</div>
              <p className="mt-1 leading-relaxed text-[#52657A]">{inst.roleDescription}</p>
              <a
                href={inst.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#1D4E7A] hover:underline"
              >
                Acessar portal oficial <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

/* ========================= VERIFICAÇÃO DOS RESULTADOS (§22) ========================= */
export const AuditoriaPage: React.FC<{
  latestTask: AnalysisTaskRecord | null;
  onSuiteCompleted?: () => void;
}> = ({ latestTask }) => {
  if (!latestTask) {
    return (
      <div className="space-y-4">
        <ContextualGuide
          title="Verificação dos resultados"
          purpose="Mostra de forma clara o que foi confirmado, o que apresentou ressalvas ou divergências e o que não pôde ser verificado em cada análise realizada."
          howToUse={['Realize uma análise na tela inicial para visualizar o resumo completo de verificação dos resultados.']}
        />
        <HonestEmptyState
          title="Nenhuma análise disponível para verificação"
          description="Após realizar uma análise, esta seção apresentará os critérios verificados, eventuais limitações encontradas e se houve alguma informação invalidada."
        />
      </div>
    );
  }

  const axes = latestTask.satyaReport.auditAxes;
  const confirmedCount = axes.filter((a) => a.status === 'PASS').length;
  const caveatOrIssueCount = axes.filter((a) => a.status === 'FAIL').length;
  const unverifiedCount = axes.length - confirmedCount - caveatOrIssueCount;
  const exportBlocked = Boolean(latestTask.revocationState?.exportBlocked);

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Verificação dos resultados"
        purpose="Apresenta em linguagem clara o que foi conferido na análise atual, eventuais ressalvas encontradas e os limites de uso dos resultados."
        howToUse={[
          'Confira o resumo dos critérios confirmados, pontos de atenção e itens que não puderam ser verificados.',
          'Antes de utilizar qualquer resultado em decisões de gestão ou atendimento, realize sempre uma revisão humana com as fontes oficiais.',
        ]}
      />

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF2F7] pb-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#1E2F42]">
              <ShieldCheck className="h-4 w-4 text-[#1D4E7A]" /> Verificação dos resultados
            </h2>
            <p className="mt-1 text-xs text-[#52657A]">
              Análise verificada: <strong className="text-[#1E2F42]">{formatProfileNameHuman(latestTask.profileId, latestTask.title)}</strong> — {latestTask.territory} ({formatPeriodHuman(latestTask.period)})
            </p>
          </div>
          <span className="text-xs font-medium text-[#7A4B00]">
            Revisão humana obrigatória antes de qualquer decisão
          </span>
        </div>

        {/* Resumo claro em 3 pilares (§22) */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-sm border border-[#CDE6D6] bg-[#EFF8F2] p-3.5">
            <div className="text-xs font-medium text-[#185C37]">Critérios confirmados</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[#185C37]">{confirmedCount}</div>
            <div className="mt-0.5 text-[11px] text-[#185C37]">Itens conferidos sem impedimentos</div>
          </div>
          <div className="rounded-sm border border-[#EBD5A7] bg-[#FFF8E6] p-3.5">
            <div className="text-xs font-medium text-[#7A4B00]">Ressalvas ou impedimentos</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[#7A4B00]">{caveatOrIssueCount}</div>
            <div className="mt-0.5 text-[11px] text-[#7A4B00]">Pontos que exigem atenção ou revisão</div>
          </div>
          <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] p-3.5">
            <div className="text-xs font-medium text-[#4F647A]">Não puderam ser verificados</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[#1E2F42]">{unverifiedCount}</div>
            <div className="mt-0.5 text-[11px] text-[#52657A]">Itens sem evidência suficiente para conferência</div>
          </div>
        </div>

        {exportBlocked && (
          <div className="mt-4 flex items-start gap-2 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3.5 text-xs text-[#7A4B00]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Informação invalidada nesta análise:</strong> parte dos dados utilizados foi marcada para revisão. A emissão de relatórios permanece suspensa até que uma nova análise seja realizada com informações atualizadas.
            </div>
          </div>
        )}

        <div className="mt-4 rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] p-3.5 text-xs leading-relaxed text-[#25364A]">
          <strong>Condição de uso:</strong> {MANDATORY_SUS_DISCLAIMER} Os resultados não têm liberação automática para decisões clínicas, administrativas ou orçamentárias e dependem sempre de avaliação humana qualificada.
        </div>

        <div className="mt-5 space-y-2">
          <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
            Detalhamento dos critérios conferidos
          </h3>
          {axes.map((ax) => {
            const human = formatAuditAxisHuman(ax.axis);
            const status = formatVerificationStatusHuman(ax.status);
            const statusColor =
              status.tone === 'emerald'
                ? 'text-[#185C37]'
                : status.tone === 'amber'
                  ? 'text-[#7A4B00]'
                  : status.tone === 'rose'
                    ? 'text-[#9A3412]'
                    : 'text-[#52657A]';
            return (
              <div
                key={ax.axis}
                className="flex flex-wrap items-start justify-between gap-2 rounded-sm border border-[#EDF2F7] bg-[#F7FAFC] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[#1E2F42]">{human.title}</div>
                  <p className="mt-0.5 text-[#52657A]">{human.description}</p>
                </div>
                <span className={`inline-flex shrink-0 items-center gap-1 font-semibold ${statusColor}`}>
                  {status.tone === 'emerald' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {status.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

/* ========================= RELATÓRIOS ========================= */
const EXPORT_LABELS: Record<'markdown' | 'html' | 'csv' | 'json', string> = {
  markdown: 'Texto estruturado',
  html: 'Página para impressão',
  csv: 'Planilha de dados',
  json: 'Arquivo estruturado',
};

export const RelatoriosPage: React.FC<{ tasks: AnalysisTaskRecord[] }> = ({ tasks }) => {
  const [selectedTaskId, setSelectedTaskId] = useState<string>(tasks[0]?.taskId ?? '');
  const [previewFormat, setPreviewFormat] = useState<'markdown' | 'csv' | 'json' | 'html'>('markdown');
  const [previewText, setPreviewText] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
        a.download = `relatorio_sus.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err: unknown) {
      setPreviewText('');
      setErrorMsg(sanitizeUserError(err, 'Não foi possível gerar o relatório neste momento.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Relatórios das análises"
        purpose="Permite visualizar e baixar um documento completo da análise realizada, sempre acompanhado da origem das informações e do aviso institucional do SUS."
        howToUse={[
          'Selecione uma das análises realizadas nesta sessão.',
          'Escolha o formato desejado para leitura na tela ou para baixar o arquivo.',
        ]}
        caution="Todos os relatórios mantêm visíveis a indicação sobre dados simulados ou estimados e o aviso de que as informações não constituem registro oficial do SUS."
      />

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        {tasks.length === 0 ? (
          <HonestEmptyState
            title="Nenhum relatório disponível ainda"
            description="Realize uma análise primeiro para gerar e baixar o relatório correspondente."
          />
        ) : (
          <div className="space-y-4">
            {activeTask?.revocationState?.exportBlocked && (
              <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#7A4B00]">
                <strong>Emissão suspensa:</strong> esta análise possui informações invalidadas que precisam ser revisadas antes da emissão do relatório.
              </div>
            )}
            {errorMsg && (
              <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#7A4B00]">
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
                className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-2 text-xs text-[#1E2F42]"
              >
                {tasks.map((t) => (
                  <option key={t.taskId} value={t.taskId}>
                    {formatProfileNameHuman(t.profileId, t.title)} — {t.territory} ({formatPeriodHuman(t.period)})
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap gap-2">
                {(['markdown', 'html', 'csv', 'json'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={loading}
                    onClick={() => handleLoadReport(fmt, false)}
                    className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      previewFormat === fmt && previewText
                        ? 'border-[#1D4E7A] bg-[#1D4E7A] text-[#FFFFFF]'
                        : 'border-[#CBD8E4] bg-[#FFFFFF] text-[#1E2F42] hover:bg-[#E8F2FC]'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" /> {EXPORT_LABELS[fmt]}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!activeTaskId || loading}
                  onClick={() => handleLoadReport(previewFormat, true)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#1D4E7A] bg-[#E8F2FC] px-3 py-1.5 text-xs font-semibold text-[#163D61] hover:bg-[#D4E7FA]"
                >
                  <Download className="h-3.5 w-3.5" /> Baixar arquivo
                </button>
              </div>
            </div>

            {!previewText && !errorMsg && (
              <HonestEmptyState
                title="Escolha um formato para visualizar o relatório"
                description="Clique em uma das opções acima para ver o relatório completo na tela ou salvá-lo no seu computador."
              />
            )}

            {previewText && (
              <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-sm border border-[#D8E2EC] bg-[#F7FAFC] p-4 font-sans text-xs leading-relaxed text-[#1E2F42]">
                {previewText}
              </pre>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

/* ========================= CONFIGURAÇÕES (RESERVADO — NÃO EXPOSTO NO MENU COMUM) ========================= */
export const ConfiguracoesPage: React.FC<{
  usage: TokenBudgetState | null;
  onUsageUpdated: (u: TokenBudgetState) => void;
}> = () => null;

/* ========================= GUIA DE UTILIZAÇÃO ========================= */
export const GuiaPage: React.FC = () => {
  const glossaryItems = [
    {
      term: 'Informação observada em fonte oficial',
      definition: 'Dado obtido diretamente de base pública oficial do setor saúde ou de estatística nacional, referente ao território e período selecionados.',
    },
    {
      term: 'Informação calculada',
      definition: 'Resultado obtido por fórmula ou combinação transparente a partir de outras informações disponíveis na análise.',
    },
    {
      term: 'Informação estimada',
      definition: 'Valor produzido por método estatístico para preencher uma lacuna de dados, sempre acompanhado de aviso sobre sua incerteza.',
    },
    {
      term: 'Informação simulada',
      definition: 'Valor gerado exclusivamente para demonstração ou exploração de cenários, que nunca substitui registros reais do SUS.',
    },
    {
      term: 'Alternativa com impedimento obrigatório',
      definition: 'Proposta bloqueada porque viola limites essenciais — como redução do atendimento mínimo à população, falta de caixa ou desigualdade inaceitável — mesmo que pareça vantajosa financeiramente.',
    },
    {
      term: 'Revisão humana obrigatória',
      definition: 'Princípio segundo o qual nenhum resultado produzido pela ferramenta pode ser usado automaticamente como decisão clínica, administrativa ou orçamentária sem conferência por pessoas responsáveis.',
    },
  ];

  return (
    <div className="space-y-5">
      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-6">
        <h2 className="font-display text-lg font-bold text-[#1E2F42]">
          Guia de utilização da MISUS
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#4F647A]">
          A MISUS ajuda gestores, pesquisadores e cidadãos a analisar informações sobre o Sistema Único de Saúde com transparência sobre a origem dos dados, os cálculos realizados e as limitações de cada resultado.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-sm border border-[#CDE6D6] bg-[#EFF8F2] p-4 text-xs">
            <h3 className="font-display text-sm font-semibold text-[#185C37]">Exemplo de boa prática</h3>
            <p className="mt-1.5 leading-relaxed text-[#1E2F42]">
              Escolher um tema (como financiamento ou atenção primária), selecionar o estado ou município desejado, consultar o resumo dos resultados e clicar nos selos de origem para conferir quais valores vieram de fontes oficiais e quais foram estimados ou simulados antes de tomar qualquer decisão.
            </p>
          </div>
          <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-4 text-xs">
            <h3 className="font-display text-sm font-semibold text-[#7A4B00]">O que a ferramenta impede</h3>
            <p className="mt-1.5 leading-relaxed text-[#5C3A00]">
              Misturar dados simulados como se fossem registros reais do SUS; substituir informações ausentes por zero para distorcer médias; ou recomendar uma alternativa com economia financeira que comprometa o atendimento mínimo à população ou o caixa dos serviços.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <h3 className="mb-3 font-display text-sm font-semibold text-[#1E2F42]">
          Glossário em linguagem clara
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {glossaryItems.map((g) => (
            <div key={g.term} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
              <div className="font-semibold text-[#1D4E7A]">{g.term}</div>
              <p className="mt-1 leading-relaxed text-[#25364A]">{g.definition}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 text-xs">
        <h3 className="mb-2 font-display text-sm font-semibold text-[#1E2F42]">
          Alcance e limitações declaradas com transparência
        </h3>
        <ul className="list-disc space-y-1.5 pl-5 leading-relaxed text-[#25364A]">
          <li>
            <strong>Uso de apoio analítico:</strong> a ferramenta organiza informações públicas, compara alternativas e explica os cálculos utilizados, mas não substitui os sistemas oficiais do Ministério da Saúde nem a avaliação de gestores e profissionais.
          </li>
          <li>
            <strong>Disponibilidade das fontes externas:</strong> a consulta direta a bases públicas oficiais depende da disponibilidade dos portais públicos no momento da solicitação. Quando um dado não está disponível, a lacuna é sempre informada com clareza.
          </li>
          <li>
            <strong>Ausência de vínculo institucional formal:</strong> as 25 instituições de referência citadas na ferramenta não possuem convênio, credenciamento ou homologação formal com este ambiente.
          </li>
        </ul>
      </section>
    </div>
  );
};
