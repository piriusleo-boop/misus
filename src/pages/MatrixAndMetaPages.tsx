/**
 * MISUS — Dimensões de Análise do SUS:
 * - MatrizesPage ("Quadros de análise")
 * - PerfisPage ("Temas de análise")
 * - MetamatrizPage ("Visão integrada")
 * - CruzamentosPage ("Relações entre informações")
 * - CenariosPage ("Alternativas e cenários")
 */
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, GitMerge, Grid3X3, Play, ShieldAlert } from 'lucide-react';
import type { AnalysisTaskRecord, ScenarioEvaluationResult } from '../../shared/contracts/misus.ts';
import {
  HYPEREDGES_H,
  INTERFACE_CONTRACTS_K,
  MATRICES_MI,
  PROFILES_MIS,
  ROUTES_METAMATRIX,
} from '../../shared/registry/catalogs.ts';
import {
  MatrixDataGrid,
  MetaMatrixGrid,
  useCellReportInspector,
} from '../components/AnalysisVisualizationWorkspace.tsx';
import { CellAnalysisReport } from '../components/CellAnalysisReport.tsx';
import { ContextualGuide, HonestEmptyState, InstitutionalBarChart } from '../components/ContextualGuide.tsx';
import { ProvenanceTooltip } from '../components/ProvenanceTooltip.tsx';
import { misusApi } from '../lib/api.ts';
import {
  cleanInternalCodes,
  formatDataNatureShort,
  formatEpistemicStateShort,
  formatMatrixBlockHuman,
  formatMatrixNameHuman,
  formatNumberPtBr,
  formatPeriodHuman,
  formatProfileNameHuman,
  formatProfileSubtitleHuman,
  sanitizeUserError,
} from '../lib/naturalLanguage.ts';

/* ========================= QUADROS DE ANÁLISE ========================= */
export const MatrizesPage: React.FC<{
  latestTask: AnalysisTaskRecord | null;
  tasks?: AnalysisTaskRecord[];
  onSelectTask?: (task: AnalysisTaskRecord | null) => void;
  onAnalyzeDimension?: (matrixId: string) => void;
  initialMatrixId?: string;
}> = ({
  latestTask,
  tasks = [],
  onSelectTask,
  onAnalyzeDimension,
  initialMatrixId = 'MI01',
}) => {
  const [selectedId, setSelectedId] = useState(initialMatrixId);
  const [filterText, setFilterText] = useState('');
  const {
    activeReport,
    loadingReport,
    reportError,
    openReportKey,
    closeReport,
  } = useCellReportInspector(latestTask);

  useEffect(() => {
    setSelectedId(initialMatrixId);
  }, [initialMatrixId]);

  const spec = MATRICES_MI.find((m) => m.id === selectedId) ?? MATRICES_MI[0];
  const cellsForMatrix = (latestTask?.cells ?? []).filter(
    (c) =>
      c.matrix_id === spec.id &&
      (!filterText.trim() ||
        `${c.variable_name} ${c.territory} ${c.stratum}`.toLowerCase().includes(filterText.toLowerCase())),
  );
  const requiredSpecsForMatrix = (latestTask?.requiredCellSpecs ?? []).filter(
    (r) => r.matrix_id === spec.id,
  );
  const coverageEntriesForMatrix = (latestTask?.coverageBreakdown?.entries ?? []).filter(
    (e) => e.matrix_id === spec.id,
  );
  const matrixSummaryForTask = (latestTask?.matrixSummaries ?? []).find(
    (ms) => ms.matrixId === spec.id,
  );
  const comparisonsForMatrix = (latestTask?.comparisons ?? []).filter(
    (cmp) => cmp.matrixId === spec.id,
  );
  const dataGapsForMatrix = (latestTask?.dataGaps ?? []).filter(
    (g) => g.matrixId === spec.id,
  );
  const relationshipsForMatrix = (latestTask?.relationships ?? []).filter(
    (r) => r.fromMatrix === spec.id || r.toMatrix === spec.id,
  );
  const outgoing = INTERFACE_CONTRACTS_K.filter((k) => k.from === spec.id);
  const incoming = INTERFACE_CONTRACTS_K.filter((k) => k.to === spec.id);

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Quadros de análise do SUS (MI01–MI20)"
        purpose="Organiza as 20 dimensões do Sistema Único de Saúde — da base legal e epidemiológica até a rede de serviços, financiamento, transparência e visão integrada — por recorte territorial e período explícitos."
        howToUse={[
          'Escolha uma análise ativa (ou opere em modo somente catálogo, sem recorte ativo) e selecione qualquer uma das 20 dimensões do SUS abaixo.',
          'Consulte as 5 seções analíticas da dimensão: o que se sabe do recorte, como interpretar, como se distribui, como se conecta e o que requer ação.',
          'Use "Analisar esta dimensão em novo recorte" para configurar território e período focados nesta dimensão.',
        ]}
        caution="Custos assistenciais, autorização orçamentária e fluxo de caixa são mantidos sempre separados para evitar interpretações distorcidas."
      />

      {/* Barra de Contexto Territorial / Tarefa Ativa (§04.2) */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#1E2F42]">Recorte territorial e temporal em leitura:</span>
          {tasks.length > 0 && onSelectTask ? (
            <select
              aria-label="Escolher recorte analisado para leitura nas dimensões"
              value={latestTask?.taskId ?? ''}
              onChange={(e) => {
                const found = tasks.find((t) => t.taskId === e.target.value) ?? null;
                onSelectTask(found);
              }}
              className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1 text-xs text-[#1E2F42]"
            >
              <option value="">Modo somente catálogo (sem recorte territorial ativo)</option>
              {tasks.map((t) => (
                <option key={t.taskId} value={t.taskId}>
                  {t.territory} · {formatPeriodHuman(t.period)} — {formatProfileNameHuman(t.profileId, t.title)}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] px-2.5 py-1 text-[#52657A]">
              Modo somente catálogo (nenhuma análise executada ainda)
            </span>
          )}
        </div>

        {onAnalyzeDimension && (
          <button
            type="button"
            onClick={() => onAnalyzeDimension(spec.id)}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-3.5 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61]"
          >
            <Play className="h-3.5 w-3.5" />
            Analisar esta dimensão no recorte
          </button>
        )}
      </section>

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-4">
        <div className="mb-2.5 text-xs font-semibold text-[#1E2F42]">
          Escolha uma dimensão do SUS para explorar
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
          {MATRICES_MI.map((m) => {
            const active = m.id === selectedId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`rounded-sm border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? 'border-[#1D4E7A] bg-[#1D4E7A] font-semibold text-[#FFFFFF]'
                    : 'border-[#E3ECF3] bg-[#F7FAFC] text-[#1E2F42] hover:border-[#9EC0DE] hover:bg-[#E8F2FC]/60'
                }`}
              >
                <span className="line-clamp-2 leading-snug">{formatMatrixNameHuman(m.id, m.name)}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7EDF2] pb-3.5">
          <div>
            {spec.transversal && (
              <div className="text-xs font-medium text-[#1D4E7A]">Dimensão transversal presente em todas as análises</div>
            )}
            <h2 className="mt-0.5 font-display text-lg font-bold text-[#1E2F42]">
              {formatMatrixNameHuman(spec.id, spec.name)}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4F647A]">{cleanInternalCodes(spec.centralQuestion)}</p>
          </div>
          <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] px-3 py-1.5 text-xs text-[#25364A]">
            <span className="font-semibold text-[#1D4E7A]">Grão canônico:</span>{' '}
            <span>{cleanInternalCodes(spec.grain)}</span>
          </div>
        </div>

        {/* SEÇÃO 1 (§11.1): 1. O que se sabe deste recorte? */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
              1. O que se sabe deste recorte? ({cellsForMatrix.length} indicador(es) preenchido(s))
            </h3>
            <input
              type="text"
              placeholder="Filtrar indicador ou território..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1 text-xs text-[#1E2F42]"
            />
          </div>

          {cellsForMatrix.length === 0 ? (
            <HonestEmptyState
              title={
                latestTask
                  ? `Nenhum valor observado para ${formatMatrixNameHuman(spec.id)} em ${latestTask.territory} (${formatPeriodHuman(latestTask.period)})`
                  : 'Nenhum recorte territorial ativo selecionado'
              }
              description={
                latestTask
                  ? 'Veja abaixo os indicadores planejados para esta dimensão e o motivo exato de qualquer lacuna ou bloqueio no recorte atual.'
                  : 'Selecione uma análise já realizada no seletor acima ou clique em "Analisar esta dimensão no recorte" para consultar dados de um território e período específicos.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                    <th className="px-3 py-2 font-semibold">Indicador</th>
                    <th className="px-3 py-2 font-semibold">Território e competência</th>
                    <th className="px-3 py-2 text-right font-semibold">Valor</th>
                    <th className="px-3 py-2 font-semibold">Estado epistêmico</th>
                    <th className="px-3 py-2 font-semibold">Proveniência</th>
                  </tr>
                </thead>
                <tbody>
                  {cellsForMatrix.map((c) => (
                    <tr key={c.cell_id} className="border-b border-[#EDF2F7]">
                      <td className="px-3 py-2.5 font-medium text-[#1E2F42]">
                        {cleanInternalCodes(c.variable_name)}
                      </td>
                      <td className="px-3 py-2.5 text-[#52657A]">
                        {c.territory} · {formatPeriodHuman(c.period)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[#1E2F42]">
                        <button
                          type="button"
                          onClick={() => void openReportKey(`CELL::${c.cell_id}`)}
                          className="font-mono font-bold text-[#1D4E7A] underline hover:text-[#16293D]"
                        >
                          {formatNumberPtBr(c.value, c.unit)}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-[#4F647A]">
                        {formatEpistemicStateShort(c.epistemic_state)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <ProvenanceTooltip provenance={c.provenance} compact />
                          <button
                            type="button"
                            onClick={() => void openReportKey(`CELL::${c.cell_id}`)}
                            className="rounded-sm border border-[#9EC0DE] bg-[#E8F2FC] px-2 py-0.5 text-[11px] font-semibold text-[#163D61] hover:bg-[#D5E7F8]"
                          >
                            Relatório (24 campos)
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {latestTask && (
            <div className="pt-2">
              <MatrixDataGrid
                task={latestTask}
                selectedMatrixId={selectedId}
                onSelectMatrixId={setSelectedId}
                onOpenCellReport={(rk) => void openReportKey(rk)}
              />
            </div>
          )}

          {latestTask && (requiredSpecsForMatrix.length > 0 || coverageEntriesForMatrix.length > 0) && (
            <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
              <div className="mb-2 font-semibold text-[#1E2F42]">
                Cobertura planejada para esta dimensão no recorte ({latestTask.territory} · {formatPeriodHuman(latestTask.period)})
              </div>
              <div className="space-y-1.5">
                {coverageEntriesForMatrix.map((entry) => (
                  <div
                    key={entry.spec_key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#E3ECF3] bg-[#FFFFFF] px-3 py-1.5"
                  >
                    <span className="font-medium text-[#1E2F42]">
                      {cleanInternalCodes(entry.variable_id)}
                    </span>
                    <span className="text-[11px] text-[#4F647A]">
                      {entry.bucket === 'Q_REAL'
                        ? 'Preenchido com fonte oficial verificada'
                        : entry.bucket === 'Q_SYNTH'
                          ? 'Preenchido com simulação rotulada'
                          : `Lacuna explícita: ${cleanInternalCodes(entry.reason)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* SEÇÃO 2 (§11.1): 2. Como interpretar? */}
        <div className="grid grid-cols-1 gap-4 border-t border-[#E7EDF2] pt-4 md:grid-cols-3">
          <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
            <div className="mb-1.5 font-semibold text-[#1E2F42]">2. Como interpretar? — O que observa</div>
            <p className="leading-relaxed text-[#4F647A]">{cleanInternalCodes(spec.functionSummary)}</p>
          </div>

          <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
            <div className="mb-1.5 font-semibold text-[#1E2F42]">Passos de leitura técnica</div>
            <ol className="list-decimal space-y-1 pl-4 leading-relaxed text-[#25364A]">
              {spec.guideSteps.map((g, idx) => (
                <li key={idx}>{cleanInternalCodes(g)}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3.5 text-xs">
            <div className="mb-1.5 font-semibold text-[#5C3A00]">Regras de bloqueio e não-compensabilidade</div>
            <ul className="list-disc space-y-1 pl-4 leading-relaxed text-[#5C3A00]">
              {spec.blockers.map((b, idx) => (
                <li key={idx}>{cleanInternalCodes(b)}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* SEÇÃO 3 (§11.1): 3. Como se distribui? */}
        <div className="border-t border-[#E7EDF2] pt-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#1E2F42]">
            3. Como se distribui no tempo e no território?
          </h3>
          {comparisonsForMatrix.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {comparisonsForMatrix.map((cmp, idx) => (
                <div key={idx} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3">
                  <div className="font-semibold text-[#1E2F42]">
                    {cleanInternalCodes(cmp.variableName)} ({cmp.kind === 'TEMPORAL' ? 'Série histórica' : 'Comparação territorial'})
                  </div>
                  <p className="mt-1 text-[#4F647A]">{cleanInternalCodes(cmp.reason ?? '')}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-[#52657A]">
              {latestTask
                ? `A análise ativa (${latestTask.territory} · ${formatPeriodHuman(latestTask.period)}) contempla um único ponto territorial/temporal para esta dimensão. Para série histórica ou comparação entre pares, selecione um intervalo plurianual ou múltiplos recortes.`
                : 'Selecione uma análise com série temporal ou comparação territorial para visualizar variações absolutas e relativas auditadas.'}
            </p>
          )}
        </div>

        {/* SEÇÃO 4 (§11.1): 4. Como se conecta? */}
        <div className="border-t border-[#E7EDF2] pt-4 text-xs space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
            4. Como se conecta com outras dimensões do SUS?
          </h3>
          {relationshipsForMatrix.length > 0 && (
            <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3 space-y-1.5">
              <div className="font-semibold text-[#1D4E7A]">
                Estado das conexões no recorte ativo ({latestTask?.territory} · {latestTask ? formatPeriodHuman(latestTask.period) : ''}):
              </div>
              {relationshipsForMatrix.map((rel, idx) => (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECF3] pb-1 last:border-b-0">
                  <span className="font-medium text-[#1E2F42]">
                    {formatMatrixNameHuman(rel.fromMatrix)} → {formatMatrixNameHuman(rel.toMatrix)}
                  </span>
                  <span className="text-[11px] text-[#4F647A]">
                    {rel.status === 'COMPATIVEL' ? '● Compatível' : '✕ Bloqueada / Sem dados'} — {cleanInternalCodes(rel.reason)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1.5 font-semibold text-[#1E2F42]">Dimensões que recebem informações daqui</div>
              {outgoing.length === 0 ? (
                <p className="text-[#52657A]">Nenhuma relação direta adicional além da integração geral.</p>
              ) : (
                <ul className="space-y-1.5">
                  {outgoing.map((k) => (
                    <li key={k.id} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                      <span className="font-semibold text-[#1D4E7A]">{formatMatrixNameHuman(k.to)}:</span>{' '}
                      <span className="text-[#25364A]">{cleanInternalCodes(k.description)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <div className="mb-1.5 font-semibold text-[#1E2F42]">Dimensões que fornecem informações para cá</div>
              {incoming.length === 0 ? (
                <p className="text-[#52657A]">Nenhuma dependência direta adicional além da base legal e síntese.</p>
              ) : (
                <ul className="space-y-1.5">
                  {incoming.map((k) => (
                    <li key={k.id} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                      <span className="font-semibold text-[#1D4E7A]">{formatMatrixNameHuman(k.from)}:</span>{' '}
                      <span className="text-[#25364A]">{cleanInternalCodes(k.description)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* SEÇÃO 5 (§11.1): 5. O que requer ação? */}
        <div className="border-t border-[#E7EDF2] pt-4 text-xs">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#1E2F42]">
            5. O que requer ação técnica ou obtenção de dados?
          </h3>
          {dataGapsForMatrix.length > 0 ? (
            <div className="space-y-2">
              {dataGapsForMatrix.map((gap) => (
                <div key={gap.specKey} className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-[#5C3A00]">
                  <div className="font-semibold">{cleanInternalCodes(gap.variableName)} — Lacuna explícita</div>
                  <p className="mt-0.5">{cleanInternalCodes(gap.reason)}</p>
                  <p className="mt-1 font-medium">Ação recomendada: {cleanInternalCodes(gap.recommendedAction)}</p>
                </div>
              ))}
            </div>
          ) : matrixSummaryForTask ? (
            <div className="rounded-sm border border-[#CDE6D6] bg-[#EFF8F2] p-3 text-[#185C37]">
              Todos os indicadores planejados para esta dimensão no recorte ativo estão preenchidos. Valide os resultados junto à equipe técnica antes de deliberação institucional.
            </div>
          ) : (
            <p className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-[#52657A]">
              Execute uma análise para este recorte ou clique em "Analisar esta dimensão no recorte" acima para verificar pendências de cobertura oficial e pontos de atenção.
            </p>
          )}
        </div>
      </section>

      <CellAnalysisReport
        report={activeReport}
        loading={loadingReport}
        error={reportError}
        onClose={closeReport}
        onInspectRelatedReportKey={(rk) => void openReportKey(rk)}
      />
    </div>
  );
};

/* ========================= TEMAS DE ANÁLISE ========================= */
export const PerfisPage: React.FC<{ onOpenMatrix: (matrixId: string) => void }> = ({ onOpenMatrix }) => {
  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Temas de análise do SUS"
        purpose="Reúne os 16 grandes temas disponíveis para investigação do Sistema Único de Saúde e mostra quais dimensões cada tema integra."
        howToUse={[
          'Localize o tema de interesse (saúde da população, financiamento, atenção primária, filas, infraestrutura, entre outros).',
          'Clique em qualquer dimensão associada para explorar seu quadro de análise em detalhe.',
        ]}
      />

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {PROFILES_MIS.map((p) => (
          <div key={p.id} className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-4">
            <div className="border-b border-[#EDF2F7] pb-2.5">
              <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
                {formatProfileNameHuman(p.id, p.name)}
              </h3>
              <p className="mt-0.5 text-xs text-[#52657A]">{formatProfileSubtitleHuman(p.id)}</p>
            </div>
            <div className="mt-2.5 space-y-2 text-xs">
              <div>
                <div className="mb-1 font-semibold text-[#4F647A]">Dimensões analisadas:</div>
                <div className="flex flex-wrap gap-1.5">
                  {p.matrices.map((mid) => (
                    <button
                      key={mid}
                      type="button"
                      onClick={() => onOpenMatrix(mid)}
                      className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2 py-0.5 text-[11px] font-medium text-[#1D4E7A] hover:bg-[#E8F2FC]"
                    >
                      {formatMatrixNameHuman(mid)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-[#4F647A]">
                <strong className="text-[#1E2F42]">Resultados esperados:</strong> {cleanInternalCodes(p.outputs)}
              </div>
              <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-2.5 py-1.5 text-[#5C3A00]">
                <strong>Atenção importante:</strong> {cleanInternalCodes(p.blockers)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ========================= VISÃO INTEGRADA ========================= */
export const MetamatrizPage: React.FC<{ latestTask?: AnalysisTaskRecord | null }> = ({ latestTask = null }) => {
  const [selectedPair, setSelectedPair] = useState<{ from: string; to: string }>({ from: 'MI14', to: 'MI15' });
  const {
    activeReport,
    loadingReport,
    reportError,
    openReportKey,
    closeReport,
  } = useCellReportInspector(latestTask);

  const contractMap = new Map(INTERFACE_CONTRACTS_K.map((c) => [`${c.from}->${c.to}`, c]));
  const activeContract = contractMap.get(`${selectedPair.from}->${selectedPair.to}`) ?? null;
  const reverseContract = contractMap.get(`${selectedPair.to}->${selectedPair.from}`) ?? null;
  const activeTaskRelationship = (latestTask?.relationships ?? []).find(
    (r) => r.fromMatrix === selectedPair.from && r.toMatrix === selectedPair.to,
  );

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Visão integrada das dimensões do SUS"
        purpose="Mostra como as 20 dimensões do SUS se influenciam mutuamente, respeitando a direção correta de cada relação."
        howToUse={[
          'Clique em qualquer célula da grade para ver se existe relação direta entre a dimensão de origem (linha) e a de destino (coluna).',
          'Consulte abaixo as conexões simultâneas entre múltiplas dimensões e os percursos completos de análise.',
        ]}
        caution="Relações entre áreas diferentes do SUS nem sempre funcionam nos dois sentidos; cruzamentos sem base conceitual válida não são permitidos."
      />

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#1E2F42]">
            <Grid3X3 className="h-4 w-4 text-[#1D4E7A]" /> Mapa de relações entre as 20 dimensões
          </h2>
          <div className="flex flex-wrap gap-3 text-xs text-[#52657A]">
            <span>■ Azul: relação direta entre dimensões</span>
            <span>■ Lilás: atualização interna da própria dimensão</span>
            <span>■ Branco: sem ligação direta</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="border-collapse text-[11px]">
            <thead>
              <tr>
                <th className="border border-[#D8E2EC] bg-[#F7FAFC] px-2 py-1 text-left font-semibold text-[#4F647A]">
                  Origem \ Destino
                </th>
                {MATRICES_MI.map((col, idx) => (
                  <th
                    key={col.id}
                    title={formatMatrixNameHuman(col.id, col.name)}
                    className="border border-[#D8E2EC] bg-[#F7FAFC] px-1.5 py-1 text-center font-semibold text-[#1D4E7A]"
                  >
                    {idx + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MATRICES_MI.map((row, rIdx) => (
                <tr key={row.id}>
                  <th
                    title={formatMatrixNameHuman(row.id, row.name)}
                    className="max-w-[200px] truncate border border-[#D8E2EC] bg-[#F7FAFC] px-2 py-1 text-left font-medium text-[#1E2F42]"
                  >
                    {rIdx + 1}. {formatMatrixNameHuman(row.id, row.name)}
                  </th>
                  {MATRICES_MI.map((col) => {
                    const key = `${row.id}->${col.id}`;
                    const c = contractMap.get(key);
                    const isDiag = row.id === col.id;
                    const isSelected = selectedPair.from === row.id && selectedPair.to === col.id;
                    const isTransversal = row.id === 'MI01' || row.id === 'MI20' || col.id === 'MI20';
                    const bg = isSelected
                      ? 'bg-[#1D4E7A] text-[#FFFFFF]'
                      : c
                        ? isDiag
                          ? 'bg-[#EDE8F7] text-[#4C2C7A]'
                          : 'bg-[#DCEBFA] text-[#163D61]'
                        : isTransversal && !isDiag
                          ? 'bg-[#EFF8F2] text-[#52657A]'
                          : 'bg-[#FFFFFF] text-[#CBD8E4]';
                    return (
                      <td key={col.id} className="border border-[#D8E2EC] p-0">
                        <button
                          type="button"
                          onClick={() => setSelectedPair({ from: row.id, to: col.id })}
                          title={`${formatMatrixNameHuman(row.id)} → ${formatMatrixNameHuman(col.id)}`}
                          className={`block h-6 w-7 text-center font-semibold transition-colors hover:outline hover:outline-1 hover:outline-[#1D4E7A] ${bg}`}
                        >
                          {c ? (isDiag ? '•' : '→') : isTransversal && !isDiag ? '·' : ''}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 rounded-sm border border-[#D8E2EC] bg-[#F7FAFC] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#1D4E7A]">
              Relação selecionada: {formatMatrixNameHuman(selectedPair.from)} → {formatMatrixNameHuman(selectedPair.to)}
            </span>
            <span className="text-[#52657A]">
              {selectedPair.from === selectedPair.to
                ? 'Análise interna da dimensão'
                : reverseContract
                  ? 'Influência nos dois sentidos'
                  : 'Relação em sentido único'}
            </span>
          </div>
          {activeContract ? (
            <div className="mt-2 space-y-1.5 leading-relaxed text-[#25364A]">
              <p><strong>Como se conectam:</strong> {cleanInternalCodes(activeContract.description)}</p>
              <p><strong>Condição de compatibilidade:</strong> {cleanInternalCodes(activeContract.compatibilityRule)}</p>
              <p><strong>Por que a direção importa:</strong> {cleanInternalCodes(activeContract.nonSymmetricReason)}</p>
              <p className="text-[#7A4B00]"><strong>Quando a relação é bloqueada:</strong> {cleanInternalCodes(activeContract.vetoCondition)}</p>
              {activeTaskRelationship && (
                <p className="mt-2 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-3 py-2">
                  <strong>Estado na análise ativa ({latestTask?.territory} · {latestTask ? formatPeriodHuman(latestTask.period) : ''}):</strong>{' '}
                  <span>
                    {activeTaskRelationship.status === 'COMPATIVEL'
                      ? 'Compatível e verificada com células observadas'
                      : activeTaskRelationship.status === 'BLOQUEADA'
                        ? 'Bloqueada no recorte'
                        : 'Sem dados suficientes no recorte'}{' '}
                    — {cleanInternalCodes(activeTaskRelationship.reason)}
                  </span>
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-[#52657A]">
              Não há relação direta entre estas duas dimensões. Para conectá-las com segurança, é necessário passar pelas dimensões intermediárias ou pela visão integrada.
            </p>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-4">
          <h3 className="mb-3 font-display text-sm font-semibold text-[#1E2F42]">
            Conexões simultâneas entre múltiplas dimensões
          </h3>
          <div className="space-y-2.5 text-xs">
            {HYPEREDGES_H.map((h) => (
              <div key={h.id} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3">
                <div className="font-semibold text-[#1D4E7A]">{cleanInternalCodes(h.name)}</div>
                <div className="mt-0.5 text-[11px] text-[#52657A]">
                  Envolve: {h.matrices.map((m) => formatMatrixNameHuman(m)).join(' + ')}
                </div>
                <p className="mt-1.5 text-[#25364A]">{cleanInternalCodes(h.simultaneityCondition)}</p>
                <p className="mt-1 text-[#7A4B00]">Restrição obrigatória: {cleanInternalCodes(h.vetoRule)}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-4">
          <h3 className="mb-3 font-display text-sm font-semibold text-[#1E2F42]">
            Percursos completos de análise no SUS
          </h3>
          <div className="space-y-2 text-xs">
            {ROUTES_METAMATRIX.map((r) => (
              <div key={r.id} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3">
                <div className="font-semibold text-[#1E2F42]">{cleanInternalCodes(r.flow)}</div>
                <div className="mt-1 text-[11px] text-[#52657A]">
                  Dimensões percorridas: {r.matrices.map((m) => formatMatrixNameHuman(m)).join(' → ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {latestTask && (
        <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
          <MetaMatrixGrid
            task={latestTask}
            onOpenCellReport={(rk) => void openReportKey(rk)}
          />
        </section>
      )}

      <CellAnalysisReport
        report={activeReport}
        loading={loadingReport}
        error={reportError}
        onClose={closeReport}
        onInspectRelatedReportKey={(rk) => void openReportKey(rk)}
      />
    </div>
  );
};

/* ========================= RELAÇÕES ENTRE INFORMAÇÕES ========================= */
export const CruzamentosPage: React.FC<{ latestTask?: AnalysisTaskRecord | null }> = ({ latestTask = null }) => {
  const [fromMatrix, setFromMatrix] = useState('MI14');
  const [toMatrix, setToMatrix] = useState('MI15');
  const [leftKeysStr, setLeftKeysStr] = useState('');
  const [rightKeysStr, setRightKeysStr] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const reqSeqRef = useRef(0);

  const fromTaskCells = (latestTask?.cells ?? []).filter((c) => c.matrix_id === fromMatrix);
  const toTaskCells = (latestTask?.cells ?? []).filter((c) => c.matrix_id === toMatrix);

  const handleExecute = async () => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const hasManualKeys = Boolean(leftKeysStr.trim() || rightKeysStr.trim());
      if (latestTask && !hasManualKeys) {
        const res = await misusApi.executeTaskCrossing({
          taskId: latestTask.taskId,
          fromMatrix,
          toMatrix,
          fromCellIds: fromTaskCells.map((c) => c.cell_id),
          toCellIds: toTaskCells.map((c) => c.cell_id),
        });
        if (seq === reqSeqRef.current) setResult(res);
      } else {
        const leftKeys = leftKeysStr.split(',').map((s) => s.trim()).filter(Boolean);
        const rightKeys = rightKeysStr.split(',').map((s) => s.trim()).filter(Boolean);
        if (leftKeys.length === 0 || rightKeys.length === 0) {
          if (seq === reqSeqRef.current) {
            setErrorMsg(
              'Nenhuma análise ativa foi selecionada. Execute uma análise ou informe pares de códigos no exercício algébrico isolado abaixo.',
            );
          }
          return;
        }
        const res = await misusApi.executeMetamatrix({ fromMatrix, toMatrix, leftKeys, rightKeys });
        if (seq === reqSeqRef.current) setResult(res);
      }
    } catch (err: unknown) {
      if (seq === reqSeqRef.current) {
        setErrorMsg(
          sanitizeUserError(err, 'Não foi possível verificar o cruzamento entre essas dimensões.'),
        );
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const compatR = result?.compatR as { compatValue?: number; reason?: string } | undefined;
  const joinAnalysis = result?.joinAnalysis as { isFanoutManyToMany?: boolean; reason?: string } | undefined;
  const blockers = Array.isArray(result?.blockers) ? (result?.blockers as string[]) : [];
  const compatible = compatR ? compatR.compatValue === 1 : Boolean(result?.compatible ?? result?.allowed ?? result?.ok);
  const blockedManyToMany = Boolean(joinAnalysis?.isFanoutManyToMany || blockers.length > 0);
  const summaryReason =
    blockers.length > 0
      ? blockers.map((b) => formatMatrixBlockHuman(b)).join(' ')
      : typeof compatR?.reason === 'string'
        ? formatMatrixBlockHuman(compatR.reason)
        : typeof joinAnalysis?.reason === 'string'
          ? formatMatrixBlockHuman(joinAnalysis.reason)
          : compatible
            ? 'As dimensões escolhidas são compatíveis e os identificadores verificados permitem cruzamento seguro sem duplicação indevida.'
            : 'O cruzamento foi bloqueado para evitar duplicação indevida ou ligação entre dimensões sem compatibilidade verificada.';

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Relações entre informações do SUS"
        purpose="Verifica se duas dimensões do SUS podem ser cruzadas com segurança e impede automaticamente combinações que duplicariam registros ou misturariam territórios/períodos distintos."
        howToUse={[
          'Escolha a dimensão de origem e a dimensão de destino.',
          'Se houver uma análise ativa, o cruzamento avalia automaticamente as células auditadas dessa tarefa no servidor — sem exigir que você digite códigos manuais.',
          'O bloco inferior de chaves manuais é apenas um exercício algébrico isolado (demonstração) e não substitui os dados da análise ativa.',
        ]}
      />

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        {latestTask && (
          <div className="mb-4 rounded-sm border border-[#BBD5EE] bg-[#E8F2FC] px-3.5 py-2.5 text-xs text-[#163D61]">
            <strong>Análise ativa vinculada:</strong> {latestTask.territory} ({formatPeriodHuman(latestTask.period)}) —{' '}
            {fromTaskCells.length} célula(s) em {formatMatrixNameHuman(fromMatrix)} e {toTaskCells.length} célula(s) em {formatMatrixNameHuman(toMatrix)}.
            {fromTaskCells.length === 0 || toTaskCells.length === 0 ? (
              <span className="ml-1 text-[#7A4B00]">
                Uma das dimensões selecionadas não possui dados no recorte; ao clicar em &quot;Verificar relação&quot;, o sistema exibirá o motivo estruturado da lacuna.
              </span>
            ) : null}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Dimensão de origem</label>
            <select
              value={fromMatrix}
              onChange={(e) => setFromMatrix(e.target.value)}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-2 text-xs text-[#1E2F42]"
            >
              {MATRICES_MI.map((m) => (
                <option key={m.id} value={m.id}>
                  {formatMatrixNameHuman(m.id, m.name)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">Dimensão de destino</label>
            <select
              value={toMatrix}
              onChange={(e) => setToMatrix(e.target.value)}
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-2 text-xs text-[#1E2F42]"
            >
              {MATRICES_MI.map((m) => (
                <option key={m.id} value={m.id}>
                  {formatMatrixNameHuman(m.id, m.name)}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 rounded-sm border border-[#E6C98B] bg-[#FFF8E6]/60 p-3">
            <div className="mb-2 text-[11px] font-semibold text-[#5C3A00]">
              Exercício algébrico isolado (demonstração de cardinalidade — não representa dados da análise ativa do SUS)
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">
                  Códigos de demonstração da origem (deixe vazio para usar a análise ativa)
                </label>
                <input
                  type="text"
                  value={leftKeysStr}
                  onChange={(e) => setLeftKeysStr(e.target.value)}
                  placeholder="Deixe vazio para avaliar a análise ativa"
                  className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-3 py-2 text-xs text-[#1E2F42]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">
                  Códigos de demonstração do destino (deixe vazio para usar a análise ativa)
                </label>
                <input
                  type="text"
                  value={rightKeysStr}
                  onChange={(e) => setRightKeysStr(e.target.value)}
                  placeholder="Deixe vazio para avaliar a análise ativa"
                  className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-3 py-2 text-xs text-[#1E2F42]"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={handleExecute}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61]"
          >
            <GitMerge className="h-4 w-4" /> {loading ? 'Verificando...' : 'Verificar relação'}
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftKeysStr('MUN-3550308, MUN-3550308, MUN-3304557');
              setRightKeysStr('MUN-3550308, MUN-3550308, MUN-3304557');
            }}
            className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-3 py-2 text-xs font-semibold text-[#5C3A00] hover:bg-[#FCEFC7]"
          >
            Demonstrar bloqueio de duplicidade N:M (exercício isolado)
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#7A4B00]">
            {errorMsg}
          </div>
        )}

        {!result ? (
          <div className="mt-4">
            <HonestEmptyState
              title="Nenhuma relação verificada ainda"
              description="Escolha as duas dimensões acima e clique em Verificar relação para confirmar se o cruzamento pode ser feito com segurança."
              actionLabel="Verificar relação agora"
              onAction={handleExecute}
            />
          </div>
        ) : (
          <div className="mt-4 rounded-sm border border-[#D8E2EC] bg-[#F7FAFC] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECF3] pb-2.5">
              <div className="font-semibold text-[#1E2F42]">
                {formatMatrixNameHuman(fromMatrix)} → {formatMatrixNameHuman(toMatrix)}
              </div>
              <span
                className={`font-semibold ${
                  compatible && !blockedManyToMany ? 'text-[#185C37]' : 'text-[#9A3412]'
                }`}
              >
                {compatible && !blockedManyToMany
                  ? '● Cruzamento seguro e compatível'
                  : '✕ Cruzamento bloqueado por segurança'}
              </span>
            </div>
            <p className="mt-2.5 leading-relaxed text-[#25364A]">{summaryReason}</p>
            {blockedManyToMany && (
              <p className="mt-1.5 text-[#7A4B00]">
                O cruzamento direto foi bloqueado por incompatibilidade de escopo ou multiplicação N:M.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

/* ========================= ALTERNATIVAS E CENÁRIOS ========================= */
export const CenariosPage: React.FC<{ latestTask: AnalysisTaskRecord | null }> = ({ latestTask }) => {
  const [lambdaThreshold, setLambdaThreshold] = useState(40000);
  const [omega0Only, setOmega0Only] = useState(false);
  const [plans, setPlans] = useState<ScenarioEvaluationResult[]>(latestTask?.scenarios ?? []);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleEvaluate = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await misusApi.evaluateScenarios({
        lambdaThreshold,
        omega0Only,
        dataNature: 'SINTÉTICO',
        seed: 20260401,
        useIsolatedDemoFixture: true,
      });
      setPlans(res.plans);
    } catch (err: unknown) {
      setErrorMsg(
        sanitizeUserError(err, 'Não foi possível avaliar as alternativas de cenário no momento.'),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Alternativas e cenários de atuação no SUS"
        purpose="Compara alternativas de gestão frente a limites obrigatórios que não podem ser compensados entre si: proteção do atendimento à população, capacidade de atendimento, equidade, orçamento e caixa."
        howToUse={[
          'Ajuste o valor de referência por ano de vida ganho ou ative a restrição de orçamento sem novos recursos.',
          'Clique em Simular comparação de alternativas para ver quais opções são viáveis e quais possuem impedimento obrigatório.',
        ]}
        caution="Nenhuma economia financeira compensa redução do atendimento mínimo à população ou falta de caixa para manter os serviços funcionando."
      />

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#1E2F42]">
                Valor de referência por benefício em saúde (R$)
              </label>
              <input
                type="number"
                value={lambdaThreshold}
                onChange={(e) => setLambdaThreshold(Number(e.target.value) || 40000)}
                className="w-44 rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-1.5 text-xs tabular-nums text-[#1E2F42]"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 pb-1.5 text-xs font-medium text-[#1E2F42]">
              <input
                type="checkbox"
                checked={omega0Only}
                onChange={(e) => setOmega0Only(e.target.checked)}
                className="h-4 w-4 accent-[#1D4E7A]"
              />
              Considerar apenas alternativas sem novos recursos financeiros
            </label>
          </div>
          <button
            type="button"
            onClick={handleEvaluate}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61]"
          >
            <Play className="h-4 w-4" /> {loading ? 'Avaliando alternativas...' : 'Simular comparação de alternativas'}
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#7A4B00]">
            {errorMsg}
          </div>
        )}

        {plans.length === 0 ? (
          <div className="mt-4">
            <HonestEmptyState
              title="Nenhuma simulação de alternativas realizada ainda"
              description="As alternativas demonstrativas permanecem separadas das análises com dados reais. Clique no botão acima para executar uma simulação comparativa."
              actionLabel="Simular comparação de alternativas"
              onAction={handleEvaluate}
            />
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                    <th className="px-3 py-2 font-semibold">Alternativa</th>
                    <th className="px-3 py-2 font-semibold">Situação</th>
                    <th className="px-3 py-2 text-right font-semibold">Piso de atendimento</th>
                    <th className="px-3 py-2 text-right font-semibold">Margem de capacidade</th>
                    <th className="px-3 py-2 text-right font-semibold">Saldo orçamentário</th>
                    <th className="px-3 py-2 text-right font-semibold">Caixa mínimo</th>
                    <th className="px-3 py-2 text-right font-semibold">Benefício líquido</th>
                    <th className="px-3 py-2 font-semibold">Origem</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((p) => (
                    <tr key={p.planId} className="border-b border-[#EDF2F7]">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[#1E2F42]">
                          Plano {p.planId} — {cleanInternalCodes(p.name)}
                        </div>
                        {p.vetos.length > 0 && (
                          <div className="mt-1 space-y-0.5 text-[11px] text-[#7A4B00]">
                            {p.vetos.map((v, i) => (
                              <div key={i} className="flex items-start gap-1">
                                <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                                <span>{cleanInternalCodes(v)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs font-semibold">
                        {p.admissible ? (
                          <span className="inline-flex items-center gap-1 text-[#185C37]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {p.paretoEfficient ? 'Viável (destaque)' : 'Viável'}
                          </span>
                        ) : (
                          <span className="text-[#9A3412]">Com impedimento</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatNumberPtBr(p.metrics.careFloorDelta, '%')}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatNumberPtBr(p.metrics.capacityHoursMargin, 'h')}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {p.metrics.budgetBalance >= 0 ? `+${formatNumberPtBr(p.metrics.budgetBalance)}` : formatNumberPtBr(p.metrics.budgetBalance)}
                      </td>
                      <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${p.metrics.cashFlowMin < 0 ? 'bg-[#FFF5E0] text-[#9A3412]' : ''}`}>
                        {p.metrics.cashFlowMin >= 0 ? `+${formatNumberPtBr(p.metrics.cashFlowMin)}` : formatNumberPtBr(p.metrics.cashFlowMin)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatNumberPtBr(p.metrics.nmb, 'R$')}
                      </td>
                      <td className="px-3 py-2.5">
                        <ProvenanceTooltip provenance={p.provenance} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <InstitutionalBarChart
              title="Comparativo de disponibilidade mínima de caixa por alternativa"
              unit="R$ milhões (valores negativos impedem a adoção da alternativa)"
              originNotice={formatDataNatureShort(plans[0].provenance.origin)}
              data={plans.map((p) => ({
                label: `Plano ${p.planId}`,
                value: p.metrics.cashFlowMin,
                highlight: p.admissible ? 'OK' : 'VETO',
              }))}
            />
          </div>
        )}
      </section>
    </div>
  );
};
