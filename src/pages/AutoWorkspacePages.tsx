/**
 * MISUS — Jornada Simplificada, Resultados Narrativos e Fontes Públicas (§09–§15, §18)
 *
 * - AnalisarSusWorkspace: 4 perguntas simples e naturais + botões "Realizar análise" e "Atualizar dados"
 * - ResultadosUnificadosPage: leitura clara orientada à realidade do SUS (resposta direta,
 *   principais resultados com contexto e origem, alternativas e indicadores, relatórios)
 * - DadosEFontesPage: catálogo legível das fontes públicas oficiais e atualização sob demanda
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  AnalysisPurpose,
  AnalysisTaskRecord,
  DataAccessMode,
  DatasetCatalogEntry,
  GeminiProposalBundle,
  SyncJobReport,
  Territory,
} from '../../shared/contracts/misus.ts';
import {
  MANDATORY_SUS_DISCLAIMER,
  MISUS_ANALYSIS_POLICY,
  type DataNature,
} from '../../shared/contracts/misus.ts';
import { PROFILES_MIS } from '../../shared/registry/catalogs.ts';
import {
  AnalysisSelectionPanel,
  AnalysisVisualizationWorkspace,
  useCellReportInspector,
} from '../components/AnalysisVisualizationWorkspace.tsx';
import { CellAnalysisReport } from '../components/CellAnalysisReport.tsx';
import { HonestEmptyState } from '../components/ContextualGuide.tsx';
import { ProvenanceTooltip } from '../components/ProvenanceTooltip.tsx';
import { TerritorySelector } from '../components/TerritorySelector.tsx';
import { misusApi } from '../lib/api.ts';
import {
  cleanInternalCodes,
  formatAdapterStatusHuman,
  formatDataNatureHuman,
  formatDataNatureNotice,
  formatDataNatureShort,
  formatEpistemicStateShort,
  formatLimitationHuman,
  formatMatrixBlockHuman,
  formatMatrixNameHuman,
  formatNumberPtBr,
  formatOrchestrationPolicyHuman,
  formatPeriodHuman,
  formatPeriodicityHuman,
  formatProfileNameHuman,
  formatProfileSubtitleHuman,
  formatRecommendedActionHuman,
  formatSourceCategoryHuman,
  MANDATORY_HYBRID_POLICY_LABEL,
  sanitizeUserError,
} from '../lib/naturalLanguage.ts';

const OriginIndicator: React.FC<{ nature: DataNature }> = ({ nature }) => {
  const cfg =
    nature === 'REAL'
      ? { cls: 'border-[#B7DFC5] bg-[#E7F4EC] text-[#185C37]', glyph: '●' }
      : nature === 'HÍBRIDO'
        ? { cls: 'border-[#BBD5EE] bg-[#E8F2FC] text-[#1D4E7A]', glyph: '◐' }
        : nature === 'IMPUTADO'
          ? { cls: 'border-[#D4C5EA] bg-[#F3EEFA] text-[#4C2C7A]', glyph: '▲' }
          : { cls: 'border-[#E6C98B] bg-[#FFF5E0] text-[#7A4B00]', glyph: '◈' };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-semibold ${cfg.cls}`}>
      <span aria-hidden="true">{cfg.glyph}</span>
      <span>{formatDataNatureShort(nature)}</span>
    </span>
  );
};

const PERIOD_PRESETS: Array<{ value: string; label: string }> = [
  { value: '2024', label: 'Ano de 2024' },
  { value: '2023', label: 'Ano de 2023' },
  { value: '2022-2024', label: 'Período de 2022 a 2024' },
  { value: '2025-Q1', label: '1º trimestre de 2025' },
  { value: '2024-B6', label: 'Final de 2024 (6º bimestre fiscal)' },
];

const PURPOSE_OPTIONS: Array<{ value: AnalysisPurpose; label: string }> = [
  { value: 'DIAGNOSTICO_SITUACIONAL', label: 'Diagnóstico situacional do SUS' },
  { value: 'FORMULACAO_POLITICA_PROGRAMA', label: 'Formulação de política ou programa' },
  { value: 'IMPLEMENTACAO_ORGANIZACAO_SERVICO', label: 'Implementação e organização de serviço' },
  { value: 'MONITORAMENTO_DESEMPENHO', label: 'Monitoramento de desempenho' },
  { value: 'AVALIACAO_IMPACTO_EFETIVIDADE', label: 'Avaliação de impacto e efetividade' },
  { value: 'GESTAO_ALOCACAO_FINANCIAMENTO', label: 'Gestão, alocação e financiamento' },
  { value: 'REVISAO_REORGANIZACAO_REDE', label: 'Revisão e reorganização da rede' },
];

const REPORT_FORMAT_LABELS: Record<'markdown' | 'html' | 'csv' | 'json', string> = {
  markdown: 'Texto estruturado',
  html: 'Página para leitura e impressão',
  csv: 'Planilha de dados',
  json: 'Arquivo estruturado',
};

/* ========================= 1. REALIZAR ANÁLISE DO SUS ========================= */
export const AnalisarSusWorkspace: React.FC<{
  compact?: boolean;
  onTaskCreated: (task: AnalysisTaskRecord) => void;
  onSyncCompleted?: (report: SyncJobReport) => void;
  initialExplicitMatrices?: string[];
  onClearExplicitMatrices?: () => void;
}> = ({
  compact = false,
  onTaskCreated,
  onSyncCompleted,
  initialExplicitMatrices,
  onClearExplicitMatrices,
}) => {
  const [profileSearch, setProfileSearch] = useState('');
  const [profileId, setProfileId] = useState('MIS-12');
  const [purpose, setPurpose] = useState<AnalysisPurpose>('DIAGNOSTICO_SITUACIONAL');
  const [dataAccess, setDataAccess] = useState<DataAccessMode>('LOCAL_SNAPSHOT');
  const [explicitMatrices, setExplicitMatrices] = useState<string[] | undefined>(initialExplicitMatrices);
  const [selectedTerritory, setSelectedTerritory] = useState<Territory | null>(null);
  const [periodPreset, setPeriodPreset] = useState('');
  const [customPeriod, setCustomPeriod] = useState('');
  const [question, setQuestion] = useState('');

  useEffect(() => {
    setExplicitMatrices(initialExplicitMatrices);
  }, [initialExplicitMatrices]);

  // Opções complementares recolhidas por padrão
  const [showOptions, setShowOptions] = useState(false);
  const [showGranularPanel, setShowGranularPanel] = useState(!compact);
  const orchestrationPolicy = MISUS_ANALYSIS_POLICY;
  const [omega0Only, setOmega0Only] = useState(false);

  const [runningAnalyze, setRunningAnalyze] = useState(false);
  const [runningSync, setRunningSync] = useState(false);
  const [runningPropose, setRunningPropose] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSyncReport, setLastSyncReport] = useState<SyncJobReport | null>(null);
  const [proposal, setProposal] = useState<GeminiProposalBundle | null>(null);

  const filteredProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    if (!q) return PROFILES_MIS;
    return PROFILES_MIS.filter((p) => {
      const humanTitle = formatProfileNameHuman(p.id, p.name).toLowerCase();
      const humanSub = formatProfileSubtitleHuman(p.id).toLowerCase();
      return humanTitle.includes(q) || humanSub.includes(q) || p.name.toLowerCase().includes(q);
    });
  }, [profileSearch]);

  const effectivePeriod = (customPeriod.trim() || periodPreset).trim();
  const activeProfile = PROFILES_MIS.find((p) => p.id === profileId) ?? PROFILES_MIS[11];

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTerritory) {
      setErrorMsg('Selecione explicitamente o território (país, estado, região, município ou estabelecimento CNES) antes de realizar a análise.');
      return;
    }
    if (!effectivePeriod) {
      setErrorMsg('Selecione ou informe explicitamente o período ou competência antes de realizar a análise.');
      return;
    }
    setRunningAnalyze(true);
    setErrorMsg(null);
    setStatusMessage('Consultando informações oficiais e organizando os dados disponíveis para o recorte selecionado...');
    try {
      const res = await misusApi.runAutomatedAnalysis({
        profileId,
        purpose,
        dataAccess,
        explicitMatrices,
        territoryId: selectedTerritory.territory_id,
        territoryQuery: selectedTerritory.name,
        period: effectivePeriod,
        question: question.trim() || undefined,
        orchestrationPolicy,
        omega0Only,
        useGemini: false,
        enableSearchGrounding: false,
      });
      setStatusMessage('Análise concluída. Preparando a apresentação dos resultados...');
      onTaskCreated(res.task);
    } catch (err: unknown) {
      setErrorMsg(
        sanitizeUserError(
          err,
          'Não foi possível concluir a análise neste momento. Verifique o território e o período escolhidos e tente novamente.',
        ),
      );
      setStatusMessage(null);
    } finally {
      setRunningAnalyze(false);
    }
  };

  const handleSyncOnly = async () => {
    if (!selectedTerritory) {
      setErrorMsg('Selecione explicitamente o território antes de atualizar os dados das fontes oficiais.');
      return;
    }
    if (!effectivePeriod) {
      setErrorMsg('Selecione ou informe explicitamente o período antes de atualizar os dados das fontes oficiais.');
      return;
    }
    setRunningSync(true);
    setErrorMsg(null);
    setStatusMessage('Consultando fontes oficiais para atualizar as informações disponíveis...');
    try {
      const res = await misusApi.syncOfficialData({
        territoryId: selectedTerritory.territory_id,
        territoryQuery: selectedTerritory.name,
        period: effectivePeriod,
        profileId,
        explicitMatrices,
        forceRefresh: true,
      });
      setLastSyncReport(res.report);
      setStatusMessage(
        `Informações atualizadas com sucesso (${res.report.total_real_cells_ingested} registro(s) consultado(s) em ${res.report.datasets_attempted} fonte(s) pública(s)).`,
      );
      onSyncCompleted?.(res.report);
    } catch (err: unknown) {
      setErrorMsg(
        sanitizeUserError(
          err,
          'Não foi possível atualizar as informações oficiais neste momento.',
        ),
      );
      setStatusMessage(null);
    } finally {
      setRunningSync(false);
    }
  };

  const handleSuggestScope = async () => {
    if (!question.trim()) {
      setErrorMsg('Escreva primeiro a pergunta que deseja investigar para sugerirmos o tema mais adequado.');
      return;
    }
    setRunningPropose(true);
    setErrorMsg(null);
    try {
      const prop = await misusApi.proposeWithGemini({
        question: question.trim(),
        profileId: undefined,
        territoryQuery: selectedTerritory?.name,
        periodHint: effectivePeriod || undefined,
        enableSearchGrounding: false,
        forceDeterministic: false,
      });
      setProposal(prop);
    } catch (err: unknown) {
      setErrorMsg(
        sanitizeUserError(err, 'Não foi possível sugerir um tema a partir desta pergunta.'),
      );
    } finally {
      setRunningPropose(false);
    }
  };

  const handleApplyProposal = () => {
    if (!proposal) return;
    if (proposal.interpreted_intent.suggested_profile_id) {
      setProfileId(proposal.interpreted_intent.suggested_profile_id);
    }
    if (proposal.interpreted_intent.suggested_period_hint && !effectivePeriod) {
      setCustomPeriod(proposal.interpreted_intent.suggested_period_hint);
    }
    if (
      Array.isArray(proposal.interpreted_intent.suggested_matrices) &&
      proposal.interpreted_intent.suggested_matrices.length > 0
    ) {
      setExplicitMatrices(proposal.interpreted_intent.suggested_matrices);
    }
  };

  return (
    <form onSubmit={handleAnalyze} className="space-y-5 rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 sm:p-6">
      <div className="border-b border-[#E7EDF2] pb-3.5">
        <h2 className="font-display text-base font-semibold text-[#1E2F42]">
          Realizar uma análise do SUS por recorte territorial e período explícitos
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#52657A]">
          Escolha o tema, a finalidade institucional, o território e o período desejados. A ferramenta preserva o vínculo exato de cada indicador ao território e ao período selecionados e sinaliza explicitamente quando há lacuna de informação oficial.
        </p>
      </div>

      {explicitMatrices && explicitMatrices.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#BBD5EE] bg-[#E8F2FC] px-3.5 py-2.5 text-xs text-[#163D61]">
          <div>
            <strong>Escopo focado em dimensão específica:</strong>{' '}
            <span>{explicitMatrices.map((m) => formatMatrixNameHuman(m)).join(', ')}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setExplicitMatrices(undefined);
              onClearExplicitMatrices?.();
            }}
            className="rounded-sm border border-[#1D4E7A] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#163D61] hover:bg-[#EDF2F7]"
          >
            Usar todas as dimensões do tema
          </button>
        </div>
      )}

      {/* Perguntas 1 e 2 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 1. O que você deseja analisar? */}
        <div className="space-y-2.5 rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5 lg:col-span-5">
          <label htmlFor="auto-profile-search" className="block text-xs font-semibold text-[#1E2F42]">
            1. O que você deseja analisar e qual a finalidade no SUS?
          </label>
          <select
            aria-label="Finalidade institucional no SUS"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value as AnalysisPurpose)}
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1E2F42]"
          >
            {PURPOSE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#52657A]" />
            <input
              id="auto-profile-search"
              type="text"
              value={profileSearch}
              onChange={(e) => setProfileSearch(e.target.value)}
              placeholder="Filtrar assunto (ex.: orçamento, filas, atenção primária)..."
              className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] py-1.5 pl-8 pr-2.5 text-xs text-[#1E2F42]"
            />
          </div>
          <label htmlFor="auto-profile-select" className="sr-only">
            Escolher tema da análise
          </label>
          <select
            id="auto-profile-select"
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            size={compact ? 5 : 6}
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-1 text-xs text-[#1E2F42]"
          >
            {filteredProfiles.map((p) => (
              <option key={p.id} value={p.id} className="py-1">
                {formatProfileNameHuman(p.id, p.name)}
              </option>
            ))}
          </select>
          <p className="text-[11px] leading-relaxed text-[#4F647A]">
            {formatProfileSubtitleHuman(activeProfile.id)}
          </p>
        </div>

        {/* 2. Qual território deseja conhecer? */}
        <div className="lg:col-span-7">
          <TerritorySelector
            selected={selectedTerritory}
            onSelect={setSelectedTerritory}
            idPrefix={compact ? 'home-terr' : 'new-terr'}
          />
        </div>
      </div>

      {/* Perguntas 3 e 4 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2.5 rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5 lg:col-span-5">
          <label htmlFor="auto-period-preset" className="block text-xs font-semibold text-[#1E2F42]">
            3. Qual período deseja investigar? (obrigatório)
          </label>
          <select
            id="auto-period-preset"
            value={periodPreset}
            onChange={(e) => {
              setPeriodPreset(e.target.value);
              setCustomPeriod('');
            }}
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1E2F42]"
          >
            <option value="">Selecione explicitamente o período...</option>
            {PERIOD_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={customPeriod}
            onChange={(e) => setCustomPeriod(e.target.value)}
            aria-label="Outro período opcional"
            placeholder="Ou informe outro ano/competência (ex.: 2024, 2022-2024, 2024-06)"
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1E2F42]"
          />
        </div>

        <div className="space-y-2.5 rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="auto-question" className="text-xs font-semibold text-[#1E2F42]">
              4. Qual pergunta deseja responder? (opcional)
            </label>
            <button
              type="button"
              onClick={handleSuggestScope}
              disabled={runningPropose || !question.trim()}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#1D4E7A] transition-colors hover:bg-[#E8F2FC] disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              {runningPropose ? 'Analisando pergunta...' : 'Sugerir tema adequado'}
            </button>
          </div>
          <textarea
            id="auto-question"
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Exemplo: Como evoluiu o financiamento em saúde e a disponibilidade de leitos neste território?"
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1E2F42]"
          />
          {proposal && (
            <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5 text-xs text-[#25364A]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-[#1D4E7A]">
                  Tema sugerido: {formatProfileNameHuman(proposal.interpreted_intent.suggested_profile_id)}
                </div>
                <button
                  type="button"
                  onClick={handleApplyProposal}
                  className="rounded-sm bg-[#1D4E7A] px-2.5 py-1 text-[11px] font-semibold text-[#FFFFFF] hover:bg-[#163D61]"
                >
                  Aplicar sugestão
                </button>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#4F647A]">
                {cleanInternalCodes(proposal.interpreted_intent.rationale)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Opções sobre o tipo de informação utilizada */}
      <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC]">
        <button
          type="button"
          onClick={() => setShowOptions((v) => !v)}
          aria-expanded={showOptions}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#1E2F42] transition-colors hover:bg-[#EDF2F7]"
        >
          <span className="inline-flex items-center gap-1.5">
            {showOptions ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Opções sobre o tipo de informação e modo de acesso (opcional)
          </span>
          <span className="hidden text-xs font-normal text-[#52657A] sm:inline">
            {formatOrchestrationPolicyHuman(orchestrationPolicy)}
          </span>
        </button>

        {showOptions && (
          <div className="space-y-3 border-t border-[#E3ECF3] bg-[#FFFFFF] p-3.5 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-[#1E2F42]">Modo de acesso às bases de dados</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2 rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                  <input
                    type="radio"
                    name="dataAccessMode"
                    checked={dataAccess === 'LOCAL_SNAPSHOT'}
                    onChange={() => setDataAccess('LOCAL_SNAPSHOT')}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-[#1E2F42]">Base local verificada (padrão)</div>
                    <div className="text-[11px] text-[#52657A]">
                      Utiliza apenas registros já presentes e verificados localmente para o recorte selecionado.
                    </div>
                  </div>
                </label>
                <label className="flex cursor-pointer items-start gap-2 rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                  <input
                    type="radio"
                    name="dataAccessMode"
                    checked={dataAccess === 'AUTHORIZED_REFRESH'}
                    onChange={() => setDataAccess('AUTHORIZED_REFRESH')}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-[#1E2F42]">Consulta online autorizada às fontes oficiais</div>
                    <div className="text-[11px] text-[#52657A]">
                      Autoriza consultar os conectores oficiais (IBGE SIDRA, DEMAS/CNES, SICONFI) para o território e período escolhidos.
                    </div>
                  </div>
                </label>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#EDF2F7] pt-2.5">
              <div className="font-semibold text-[#1E2F42]">Política de composição de dados (fixa)</div>
              <div
                data-testid="analisar-sus-fixed-hybrid-policy"
                className="rounded-sm border border-[#BBD5EE] bg-[#E8F2FC]/60 p-2.5 text-xs text-[#163D61]"
              >
                <div className="font-semibold">{MANDATORY_HYBRID_POLICY_LABEL}</div>
                <div className="mt-1 text-[11px] leading-relaxed text-[#25364A]">
                  Registros oficiais validados têm sempre prioridade e nunca são sobrescritos. Lacunas com método interno admissível recebem complemento simulado claramente rotulado; itens que dependem de documento ou evidência oficial permanecem como lacuna explícita.
                </div>
              </div>
            </div>

            <div className="border-t border-[#EDF2F7] pt-2.5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#25364A]">
                <input
                  type="checkbox"
                  checked={omega0Only}
                  onChange={(e) => setOmega0Only(e.target.checked)}
                />
                Considerar apenas alternativas que não exijam aumento de orçamento
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Nota de transparência antes da execução */}
      <div
        data-testid="analisar-sus-hybrid-transparency-note"
        className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] px-3.5 py-2.5 text-xs leading-relaxed text-[#4F647A]"
      >
        <strong className="font-semibold text-[#1E2F42]">Como os dados são tratados:</strong>{' '}
        {MANDATORY_HYBRID_POLICY_LABEL} No modo de base local, nenhuma consulta externa é realizada automaticamente; qualquer ausência sem método de simulação autorizado permanece registrada como lacuna explícita.
      </div>

      {errorMsg && (
        <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs font-medium text-[#7A4B00]" role="alert">
          {errorMsg}
        </div>
      )}

      {statusMessage && !errorMsg && (
        <div className="rounded-sm border border-[#BBD5EE] bg-[#E8F2FC] p-3 text-xs text-[#163D61]" role="status">
          {statusMessage}
        </div>
      )}

      {/* Ações Principais */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={runningAnalyze || runningSync}
          data-testid="run-analysis-button"
          className="inline-flex items-center gap-2 rounded-sm bg-[#1D4E7A] px-5 py-2.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#163D61] disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {runningAnalyze ? 'Realizando análise...' : 'Realizar análise'}
        </button>

        <button
          type="button"
          onClick={handleSyncOnly}
          disabled={runningSync || runningAnalyze}
          className="inline-flex items-center gap-1.5 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#1E2F42] transition-colors hover:bg-[#EDF2F7] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runningSync ? 'animate-spin' : ''}`} />
          {runningSync ? 'Atualizando dados...' : 'Atualizar dados'}
        </button>
      </div>

      {lastSyncReport && (
        <div className="rounded-sm border border-[#D8E2EC] bg-[#F7FAFC] p-3 text-xs text-[#25364A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#1E2F42]">
              Última atualização de dados: {lastSyncReport.territory_name} ({formatPeriodHuman(lastSyncReport.period.canonical_period)})
            </span>
            <span className="text-[#1D4E7A]">
              {lastSyncReport.total_real_cells_ingested} registro(s) oficial(is) atualizado(s)
            </span>
          </div>
          {lastSyncReport.f23_invalidated_task_ids.length > 0 && (
            <p className="mt-1 text-[11px] text-[#7A4B00]">
              Novas informações oficiais substituíram estimativas anteriores em {lastSyncReport.f23_invalidated_task_ids.length} análise(s) desta sessão; recomenda-se refazer a análise para usar os dados atualizados.
            </p>
          )}
        </div>
      )}

      {/* Construtor Granular Multidimensional e Pré-Visualização de Plano (P03–P05) */}
      <div className="border-t border-[#D8E2EC] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1E2F42]">
            Exploração Granular Multidimensional (Múltiplos Territórios, Séries Temporais, 20 Matrizes e Pré-Visualização Passiva do Plano)
          </span>
          <button
            type="button"
            data-testid="toggle-granular-selection-panel"
            onClick={() => setShowGranularPanel((prev) => !prev)}
            className="rounded-sm border border-[#1D4E7A] bg-[#F7FAFC] px-3 py-1 text-xs font-semibold text-[#1D4E7A] hover:bg-[#E8F2FC]"
          >
            {showGranularPanel ? 'Ocultar construtor granular' : 'Abrir construtor granular e pré-visualização'}
          </button>
        </div>
        {showGranularPanel && (
          <div className="mt-3">
            <AnalysisSelectionPanel
              initialProfileId={profileId}
              initialPurpose={purpose}
              onTaskExecuted={onTaskCreated}
            />
          </div>
        )}
      </div>
    </form>
  );
};

/* ========================= 2. RESULTADOS UNIFICADOS (§10, §11) ========================= */
export const ResultadosUnificadosPage: React.FC<{
  tasks: AnalysisTaskRecord[];
  selectedTask: AnalysisTaskRecord | null;
  onSelectTask: (task: AnalysisTaskRecord | null) => void;
  onGoNewAnalysis: () => void;
  onNavigateModule: (moduleKey: string) => void;
}> = ({ tasks, selectedTask, onSelectTask, onGoNewAnalysis, onNavigateModule }) => {
  const [tab, setTab] = useState<'RESUMO' | 'VISUALIZACOES' | 'RESULTADOS' | 'ALTERNATIVAS' | 'RELATORIOS'>('RESUMO');
  const [exportText, setExportText] = useState<string | null>(null);
  const [exportFmt, setExportFmt] = useState<'markdown' | 'html' | 'csv' | 'json'>('markdown');
  const [exportError, setExportError] = useState<string | null>(null);

  const task = selectedTask;
  const {
    activeReport,
    loadingReport,
    reportError,
    openReportKey,
    closeReport,
  } = useCellReportInspector(task);

  const handlePreviewExport = async (fmt: 'markdown' | 'html' | 'csv' | 'json') => {
    if (!task) return;
    setExportFmt(fmt);
    setExportError(null);
    try {
      const txt = await misusApi.fetchReportText(task.taskId, fmt);
      setExportText(txt);
    } catch (err: unknown) {
      setExportText(null);
      setExportError(sanitizeUserError(err, 'Não foi possível gerar o relatório neste momento.'));
    }
  };

  if (tasks.length === 0) {
    return (
      <HonestEmptyState
        title="Nenhuma análise foi realizada ainda"
        description="A ferramenta não executa análises automaticamente ao abrir. Escolha um tema, um território e um período para consultar os resultados."
        actionLabel="Realizar primeira análise"
        onAction={onGoNewAnalysis}
      />
    );
  }

  if (!task) {
    return (
      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-[#1E2F42]">
          Selecione explicitamente qual análise realizada deseja visualizar
        </h2>
        <p className="text-xs text-[#52657A]">
          Para preservar a separação entre recortes territoriais e temporais distintos, nenhuma análise anterior é aberta sem seleção explícita.
        </p>
        <div className="space-y-2">
          {tasks.map((t) => (
            <button
              key={t.taskId}
              type="button"
              onClick={() => onSelectTask(t)}
              className="flex w-full flex-wrap items-center justify-between gap-2 rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3.5 py-2.5 text-left text-xs hover:bg-[#E8F2FC]"
            >
              <div>
                <div className="font-semibold text-[#1E2F42]">
                  {formatProfileNameHuman(t.profileId, t.title)}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  {t.territory} · {formatPeriodHuman(t.period)}
                </div>
              </div>
              <span className="font-semibold text-[#1D4E7A]">Abrir análise</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const cov = task.coverageBreakdown;
  const hasCoverageDenom = cov
    ? cov.denominator_known !== false && cov.total_required_keys > 0
    : (task.isolationReport ? (task.isolationReport.realCellsCount + task.isolationReport.syntheticCellsCount) > 0 : false);
  const realPct = cov
    ? (cov.cobertura_real_pct ?? null)
    : (task.isolationReport?.realRatioPct ?? null);
  const synthPct = cov
    ? (cov.cobertura_sintetica_pct ?? null)
    : (task.isolationReport?.syntheticRatioPct ?? null);
  const blockPct = cov ? (cov.lacunas_pct ?? null) : null;
  const isSyntheticOnly =
    (cov ? cov.real_keys_count === 0 && cov.synthetic_keys_count > 0 : (task.isolationReport?.realCellsCount ?? 0) === 0 && (task.isolationReport?.syntheticCellsCount ?? 0) > 0);
  const relCounts = task.relationSummaryCounts;

  return (
    <div className="space-y-5">
      {tasks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] px-4 py-2.5 text-xs">
          <span className="font-semibold text-[#1E2F42]">Análise exibida:</span>
          <select
            aria-label="Escolher análise realizada"
            value={task.taskId}
            onChange={(e) => {
              const found = tasks.find((t) => t.taskId === e.target.value) ?? null;
              onSelectTask(found);
            }}
            className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1 text-xs text-[#1E2F42]"
          >
            {tasks.map((t) => (
              <option key={t.taskId} value={t.taskId}>
                {formatProfileNameHuman(t.profileId, t.title)} — {t.territory} ({formatPeriodHuman(t.period)})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Cabeçalho narrativo dos resultados */}
      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold text-[#1E2F42] [overflow-wrap:anywhere]">
              {formatProfileNameHuman(task.profileId, task.title)}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4F647A] [overflow-wrap:anywhere]">
              {cleanInternalCodes(task.question)}
            </p>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <OriginIndicator nature={task.dataNature} />
            <span className="text-[11px] text-[#52657A]">
              Apoio analítico · exige revisão humana antes de qualquer decisão
            </span>
          </div>
        </div>

        {/* Resumo objetivo do recorte e da composição das informações */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3">
            <div className="text-[11px] text-[#52657A]">Território analisado</div>
            <div className="mt-1 text-sm font-semibold text-[#1E2F42]">{task.territory}</div>
          </div>
          <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3">
            <div className="text-[11px] text-[#52657A]">Período analisado</div>
            <div className="mt-1 text-sm font-semibold text-[#1E2F42]">{formatPeriodHuman(task.period)}</div>
          </div>
          <div className="rounded-sm border border-[#CDE6D6] bg-[#EFF8F2] p-3">
            <div className="text-[11px] text-[#185C37]">Dados de fontes oficiais</div>
            <div className="mt-1 text-base font-bold tabular-nums text-[#185C37]">
              {hasCoverageDenom && realPct !== null ? `${realPct}%` : 'Indeterminado'}
            </div>
            <div className="text-[11px] text-[#185C37]">
              {cov
                ? `${cov.real_keys_count} de ${cov.total_required_keys} itens`
                : `${task.isolationReport?.realCellsCount ?? 0} registro(s)`}
            </div>
          </div>
          <div className="rounded-sm border border-[#EBD5A7] bg-[#FFF8E6] p-3">
            <div className="text-[11px] text-[#7A4B00]">Dados simulados ou estimados</div>
            <div className="mt-1 text-base font-bold tabular-nums text-[#7A4B00]">
              {hasCoverageDenom && synthPct !== null ? `${synthPct}%` : 'Indeterminado'}
            </div>
            <div className="text-[11px] text-[#7A4B00]">
              {cov
                ? `${cov.synthetic_keys_count} de ${cov.total_required_keys} itens`
                : `${task.isolationReport?.syntheticCellsCount ?? 0} registro(s)`}
            </div>
          </div>
          <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3">
            <div className="text-[11px] text-[#52657A]">Lacunas sem informação</div>
            <div className="mt-1 text-base font-bold tabular-nums text-[#1E2F42]">
              {hasCoverageDenom && blockPct !== null ? `${blockPct}%` : 'Indeterminado'}
            </div>
            <div className="text-[11px] text-[#52657A]">
              {cov ? `${cov.blocked_keys_count} de ${cov.total_required_keys} itens` : 'Nenhuma lacuna registrada'}
            </div>
          </div>
        </div>

        {isSyntheticOnly && (
          <div
            data-testid="synthetic-only-origin-alert"
            className="mt-4 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-3.5 py-2.5 text-xs leading-relaxed text-[#5C3A00]"
          >
            <strong className="font-semibold">Atenção:</strong> Não foram obtidas informações oficiais válidas para este recorte. A análise apresenta valores simulados — utilize os resultados para exploração metodológica, não como diagnóstico oficial.
          </div>
        )}

        <p className="mt-4 rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] px-3.5 py-2.5 text-xs leading-relaxed text-[#25364A]">
          <strong className="font-semibold text-[#1E2F42]">Sobre a origem destes resultados:</strong>{' '}
          {formatDataNatureNotice(task.dataNature)}
        </p>
      </section>

      {/* Abas de leitura progressiva */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#D8E2EC] pb-2.5">
        {(
          [
            { id: 'RESUMO', label: 'Resposta direta e síntese' },
            { id: 'VISUALIZACOES', label: 'Visualizações, Matrizes e Metamatriz 20×20' },
            { id: 'RESULTADOS', label: `Principais resultados (${task.cells.length})` },
            { id: 'ALTERNATIVAS', label: `Alternativas e indicadores (${task.scenarios.length})` },
            { id: 'RELATORIOS', label: 'Relatórios' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-sm border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'border-[#1D4E7A] bg-[#1D4E7A] text-[#FFFFFF]'
                : 'border-[#CBD8E4] bg-[#FFFFFF] text-[#1E2F42] hover:bg-[#EDF2F7]'
            }`}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onNavigateModule('auditoria')}
          className="ml-auto rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1D4E7A] hover:bg-[#E8F2FC]"
        >
          Ver verificação dos resultados
        </button>
      </div>

      {/* ABA 1: RESPOSTA DIRETA E SÍNTESE */}
      {tab === 'RESUMO' && (
        <div className="space-y-4">
          <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
            <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
              Resposta à pergunta e síntese
            </h3>
            <div className="mt-2.5 whitespace-pre-line rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-4 text-xs leading-relaxed text-[#1E2F42]">
              {cleanInternalCodes(task.aiSynthesis?.summary ?? 'Nenhuma síntese disponível para esta análise.')}
            </div>
            {task.aiSynthesis?.limitations && task.aiSynthesis.limitations.length > 0 && (
              <div className="mt-3">
                <div className="text-xs font-semibold text-[#1E2F42]">Limitações e cuidados na interpretação</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#4F647A]">
                  {task.aiSynthesis.limitations.map((l, i) => (
                    <li key={i}>{formatLimitationHuman(l)}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {task.matrixSummaries && task.matrixSummaries.length > 0 && (
            <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
              <h3 className="mb-1 font-display text-sm font-semibold text-[#1E2F42]">
                Achados por dimensão do SUS ({task.matrixSummaries.length})
              </h3>
              <p className="mb-3 text-xs text-[#52657A]">
                Síntese factual por dimensão do SUS para o território {task.territory} no período {formatPeriodHuman(task.period)}.
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {task.matrixSummaries.map((ms) => {
                  const findings = ms.keyFindings.length > 0 ? ms.keyFindings : [ms.interpretationRule];
                  return (
                    <div key={ms.matrixId} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#1E2F42]">
                          {formatMatrixNameHuman(ms.matrixId, ms.matrixName)}
                        </span>
                        <span className="text-[11px] font-medium text-[#1D4E7A]">
                          {ms.observedCount} oficial(is) · {ms.syntheticCount ?? 0} simulado(s) · {ms.missingCount} lacuna(s)
                        </span>
                      </div>
                      {findings.length === 1 ? (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#25364A]">
                          {cleanInternalCodes(findings[0])}
                        </p>
                      ) : (
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-[#25364A]">
                          {findings.map((finding, fIdx) => (
                            <li key={fIdx}>{cleanInternalCodes(finding)}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {task.relationships && task.relationships.length > 0 && (
            <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
                  Relações avaliadas no recorte ({relCounts ? relCounts.evaluatedInScope : task.relationships.length})
                </h3>
                {relCounts && (
                  <div
                    data-testid="relation-summary-counts"
                    className="flex flex-wrap gap-1.5 text-[11px]"
                  >
                    <span className="rounded-sm border border-[#CDE6D6] bg-[#EFF8F2] px-2 py-0.5 font-medium text-[#185C37]">
                      Compatíveis: {relCounts.compatible}
                    </span>
                    {relCounts.partiallyExecuted > 0 && (
                      <span className="rounded-sm border border-[#9EC0DE] bg-[#E8F2FC] px-2 py-0.5 font-medium text-[#163D61]">
                        Parciais: {relCounts.partiallyExecuted}
                      </span>
                    )}
                    <span className="rounded-sm border border-[#EBD5A7] bg-[#FFF8E6] px-2 py-0.5 font-medium text-[#7A4B00]">
                      Insuficientes: {relCounts.insufficientData}
                    </span>
                    <span className="rounded-sm border border-[#D8E2EC] bg-[#F7FAFC] px-2 py-0.5 font-medium text-[#4F647A]">
                      Sem contrato direto: {relCounts.uncontracted + relCounts.candidateBlocked}
                    </span>
                    {relCounts.blockedCompatR > 0 && (
                      <span className="rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] px-2 py-0.5 font-medium text-[#7A2020]">
                        Bloqueadas: {relCounts.blockedCompatR}
                      </span>
                    )}
                    <span className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-0.5 text-[#52657A]">
                      Fora do recorte (não avaliadas): {relCounts.notEvaluated}
                    </span>
                  </div>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                      <th className="px-3 py-2 font-semibold">Relação</th>
                      <th className="px-3 py-2 font-semibold">Situação</th>
                      <th className="px-3 py-2 font-semibold">Justificativa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {task.relationships.map((rel, idx) => {
                      const badgeCls =
                        rel.status === 'COMPATIVEL'
                          ? 'bg-[#E7F4EC] text-[#185C37]'
                          : rel.status === 'PARCIALMENTE_EXECUTADA'
                            ? 'bg-[#E8F2FC] text-[#163D61]'
                            : rel.status === 'NAO_CONTRATADA'
                              ? 'bg-[#F1F5F9] text-[#475569]'
                              : rel.status === 'BLOQUEADA'
                                ? 'bg-[#FDF2F2] text-[#7A2020]'
                                : 'bg-[#FFF5E0] text-[#7A4B00]';
                      const badgeLabel =
                        rel.status === 'COMPATIVEL'
                          ? 'Compatível no recorte'
                          : rel.status === 'PARCIALMENTE_EXECUTADA'
                            ? 'Executada parcialmente'
                            : rel.status === 'NAO_CONTRATADA'
                              ? 'Sem contrato direto'
                              : rel.status === 'BLOQUEADA'
                                ? 'Bloqueada'
                                : 'Sem dados suficientes';
                      return (
                        <tr key={`${rel.fromMatrix}-${rel.toMatrix}-${idx}`} className="border-b border-[#EDF2F7]">
                          <td className="px-3 py-2 font-medium text-[#1E2F42]">
                            {formatMatrixNameHuman(rel.fromMatrix)} → {formatMatrixNameHuman(rel.toMatrix)}
                          </td>
                          <td className="px-3 py-2">
                            <span className={`inline-block rounded-sm px-2 py-0.5 text-[11px] font-semibold ${badgeCls}`}>
                              {badgeLabel}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-[#4F647A]">{formatMatrixBlockHuman(rel.reason)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {task.comparisons && task.comparisons.length > 0 && (
            <section
              data-testid="task-comparisons-section"
              className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5"
            >
              <h3 className="mb-1 font-display text-sm font-semibold text-[#1E2F42]">
                Comparações Analíticas e Distribuições ({task.comparisons.length})
              </h3>
              <p className="mb-3 text-xs text-[#52657A]">
                Distingue comparações temporais, comparações territoriais, avaliações econômicas comparativas e indicadores compostos.
              </p>
              <div className="space-y-2.5 text-xs">
                {task.comparisons.map((cmp, idx) => {
                  const cmpKind = cmp.purposeKind ?? cmp.kind;
                  const kindMeta =
                    cmpKind === 'ECONOMIC_COMPARATIVE'
                      ? {
                          label: 'Avaliação Econômica Comparativa',
                          cls: 'border-[#C3B1E1] bg-[#F3EEFA] text-[#4C2C7A]',
                        }
                      : cmpKind === 'COMPOSITE_MULTITERRITORIAL'
                        ? {
                            label: 'Indicador Composto Multiterritorial',
                            cls: 'border-[#E6C98B] bg-[#FFF8E6] text-[#7A4B00]',
                          }
                        : cmpKind === 'TEMPORAL'
                          ? {
                              label: 'Comparação Temporal',
                              cls: 'border-[#9EC0DE] bg-[#E8F2FC] text-[#163D61]',
                            }
                          : {
                              label: 'Comparação Territorial',
                              cls: 'border-[#9EC6B0] bg-[#EFF8F3] text-[#185C37]',
                            };
                  const diffUnit = cmp.unit === '%' ? 'p.p.' : cmp.unit ?? '';
                  return (
                    <div
                      key={cmp.comparisonId ?? idx}
                      data-testid={`comparison-card-${idx}`}
                      className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#1E2F42]">
                            {cleanInternalCodes(cmp.label || cmp.variableName)}
                          </span>
                          <span
                            data-testid={`comparison-kind-badge-${idx}`}
                            className={`rounded-sm border px-2 py-0.5 text-[11px] font-semibold ${kindMeta.cls}`}
                          >
                            {kindMeta.label}
                          </span>
                        </div>
                        {cmp.reportKey && (
                          <button
                            type="button"
                            data-testid={`comparison-inspect-btn-${idx}`}
                            onClick={() => void openReportKey(cmp.reportKey!)}
                            className="rounded-sm border border-[#9EC0DE] bg-[#E8F2FC] px-2.5 py-1 text-[11px] font-semibold text-[#163D61] hover:bg-[#D5E7F8]"
                          >
                            Inspecionar explicação
                          </button>
                        )}
                      </div>

                      {(cmp.baseLabel || cmp.comparatorLabel) && (
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-4">
                          <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5">
                            <div className="text-[10px] font-semibold uppercase text-[#52657A]">Base</div>
                            <div className="font-semibold text-[#1E2F42]">
                              {cmp.baseLabel ?? '—'}:{' '}
                              <span className="font-mono">
                                {cmp.baseValue !== undefined && cmp.baseValue !== null
                                  ? formatNumberPtBr(cmp.baseValue, cmp.unit ?? undefined)
                                  : 'Sem dado disponível'}
                              </span>
                            </div>
                          </div>
                          <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5">
                            <div className="text-[10px] font-semibold uppercase text-[#52657A]">Comparador</div>
                            <div className="font-semibold text-[#1E2F42]">
                              {cmp.comparatorLabel ?? '—'}:{' '}
                              <span className="font-mono">
                                {cmp.comparatorValue !== undefined && cmp.comparatorValue !== null
                                  ? formatNumberPtBr(cmp.comparatorValue, cmp.unit ?? undefined)
                                  : 'Sem dado disponível'}
                              </span>
                            </div>
                          </div>
                          <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5">
                            <div className="text-[10px] font-semibold uppercase text-[#52657A]">Diferença Absoluta</div>
                            <div className="font-mono font-semibold text-[#1D4E7A]">
                              {cmp.absoluteDiff !== undefined && cmp.absoluteDiff !== null
                                ? formatNumberPtBr(cmp.absoluteDiff, diffUnit || undefined)
                                : 'Sem comparação válida'}
                            </div>
                          </div>
                          <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5">
                            <div className="text-[10px] font-semibold uppercase text-[#52657A]">Variação Relativa</div>
                            <div className="font-mono font-semibold text-[#1D4E7A]">
                              {cmp.relativeDiffPct !== undefined && cmp.relativeDiffPct !== null
                                ? formatNumberPtBr(cmp.relativeDiffPct, '%')
                                : 'Não aplicável / ausente'}
                            </div>
                          </div>
                        </div>
                      )}

                      <p className="mt-2 text-[#1E2F42]">
                        {formatMatrixBlockHuman(cmp.interpretation || cmp.summary || cmp.reason || '')}
                      </p>
                      {cmp.coverageText && (
                        <p className="mt-1 text-[11px] text-[#52657A]">
                          <strong>Cobertura:</strong> {cmp.coverageText}
                        </p>
                      )}
                      {cmp.blockReason && (
                        <p className="mt-1 text-[11px] font-medium text-[#7A2020]">
                          Limitação / Bloqueio: {formatMatrixBlockHuman(cmp.blockReason)}
                        </p>
                      )}
                      {cmp.constraints && cmp.constraints.length > 0 && (
                        <ul className="mt-1 list-inside list-disc text-[11px] text-[#52657A]">
                          {cmp.constraints.map((cText, cIdx) => (
                            <li key={cIdx}>{formatMatrixBlockHuman(cText)}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {task.dataGaps && task.dataGaps.length > 0 && (
            <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
              <h3 className="mb-1 font-display text-sm font-semibold text-[#1E2F42]">
                Lacunas explícitas e ações de obtenção de dados ({task.dataGaps.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                      <th className="px-3 py-2 font-semibold">Dimensão</th>
                      <th className="px-3 py-2 font-semibold">Variável</th>
                      <th className="px-3 py-2 font-semibold">Motivo da lacuna</th>
                      <th className="px-3 py-2 font-semibold">Como obter o dado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {task.dataGaps.map((gap) => (
                      <tr key={gap.specKey} className="border-b border-[#EDF2F7]">
                        <td className="px-3 py-2 font-medium text-[#1E2F42]">
                          {formatMatrixNameHuman(gap.matrixId)}
                        </td>
                        <td className="px-3 py-2 text-[#1E2F42]">{cleanInternalCodes(gap.variableName)}</td>
                        <td className="px-3 py-2 text-[#7A4B00]">{formatMatrixBlockHuman(gap.reason)}</td>
                        <td className="px-3 py-2 text-[#4F647A]">{formatRecommendedActionHuman(gap.recommendedAction)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {cov && cov.entries.length > 0 && (
            <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
              <h3 className="mb-1 font-display text-sm font-semibold text-[#1E2F42]">
                Origem e completude das informações analisadas
              </h3>
              <p className="mb-3 text-xs text-[#52657A]">
                Veja quais informações foram obtidas de fontes oficiais, quais foram simuladas para preencher lacunas e quais permaneceram sem preenchimento.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                      <th className="px-3 py-2 font-semibold">Dimensão do SUS</th>
                      <th className="px-3 py-2 font-semibold">Situação do dado</th>
                      <th className="px-3 py-2 font-semibold">Explicação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cov.entries.map((entry) => (
                      <tr key={entry.spec_key} className="border-b border-[#EDF2F7]">
                        <td className="px-3 py-2 font-medium text-[#1E2F42]">
                          {formatMatrixNameHuman(entry.matrix_id)}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block rounded-sm px-2 py-0.5 text-[11px] font-semibold ${
                              entry.bucket === 'Q_REAL'
                                ? 'bg-[#E7F4EC] text-[#185C37]'
                                : entry.bucket === 'Q_SYNTH'
                                  ? 'bg-[#FFF5E0] text-[#7A4B00]'
                                  : 'bg-[#EDF2F7] text-[#4F647A]'
                            }`}
                          >
                            {entry.bucket === 'Q_REAL'
                              ? 'Fonte oficial'
                              : entry.bucket === 'Q_SYNTH'
                                ? 'Simulação em lacuna'
                                : 'Sem dado disponível'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[#4F647A]">{cleanInternalCodes(entry.reason)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ABA VISUALIZAÇÕES, MATRIZES E METAMATRIZ 20×20 (P06–P11) */}
      {tab === 'VISUALIZACOES' && (
        <AnalysisVisualizationWorkspace
          task={task}
          onRevokeRoot={async (rootId, reason) => {
            await misusApi.revokeInTask(task.taskId, rootId, reason);
            const refreshed = await misusApi.listTasks();
            const updated = refreshed.tasks.find((t) => t.taskId === task.taskId) ?? null;
            if (updated) onSelectTask(updated);
          }}
        />
      )}

      {/* ABA 2: PRINCIPAIS RESULTADOS */}
      {tab === 'RESULTADOS' && (
        <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
                Principais informações e valores encontrados
              </h3>
              <p className="mt-0.5 text-xs text-[#52657A]">
                Clique em qualquer linha ou no botão &ldquo;Relatório da Célula (24 campos)&rdquo; para abrir o dossiê completo com origem, fórmula, substituição e limitações.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('VISUALIZACOES')}
                className="rounded-sm border border-[#1D4E7A] bg-[#E8F2FC] px-3 py-1.5 text-xs font-semibold text-[#163D61] hover:bg-[#D5E7F8]"
              >
                Abrir gráficos, matrizes e metamatriz 20×20
              </button>
              <button
                type="button"
                onClick={() => onNavigateModule('matrizes')}
                className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-1.5 text-xs font-medium text-[#1D4E7A] hover:bg-[#E8F2FC]"
              >
                Explorar quadros de análise
              </button>
            </div>
          </div>
          {task.cells.length === 0 ? (
            <HonestEmptyState
              title="Nenhum valor numérico disponível para este recorte"
              description="Quando você solicita somente informações reais de fontes oficiais e os registros não estão acessíveis neste momento, a ferramenta mantém os itens vazios sem criar valores fictícios."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                    <th className="px-3 py-2 font-semibold">Dimensão do SUS</th>
                    <th className="px-3 py-2 font-semibold">Indicador</th>
                    <th className="px-3 py-2 text-right font-semibold">Valor</th>
                    <th className="px-3 py-2 font-semibold">Classificação</th>
                    <th className="px-3 py-2 font-semibold">Origem e Relatório Analítico</th>
                  </tr>
                </thead>
                <tbody>
                  {task.cells.map((c) => (
                    <tr key={c.cell_id} className="border-b border-[#EDF2F7] hover:bg-[#F7FAFC]">
                      <td className="px-3 py-2.5 text-[#4F647A]">
                        {formatMatrixNameHuman(c.matrix_id)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#1E2F42]">{cleanInternalCodes(c.variable_name)}</div>
                        <div className="text-[11px] text-[#52657A]">
                          {c.territory} · {formatPeriodHuman(c.period)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[#1E2F42]">
                        <button
                          type="button"
                          data-testid={`result-cell-report-btn-${c.cell_id}`}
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
        </section>
      )}

      {/* ABA 3: ALTERNATIVAS E INDICADORES */}
      {tab === 'ALTERNATIVAS' && (
        <div className="space-y-4">
          <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
            <h3 className="mb-1 font-display text-sm font-semibold text-[#1E2F42]">
              Alternativas de atuação analisadas
            </h3>
            <p className="mb-3 text-xs text-[#52657A]">
              Compara os caminhos possíveis considerando equilíbrio financeiro, continuidade dos serviços e respeito às regras obrigatórias de proteção à saúde.
            </p>
            {task.scenarios.length === 0 ? (
              <p className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-4 text-xs text-[#52657A]">
                Não houve comparação de alternativas para este tema ou não havia propostas reais disponíveis no recorte escolhido.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                      <th className="px-3 py-2 font-semibold">Alternativa</th>
                      <th className="px-3 py-2 font-semibold">Viabilidade</th>
                      <th className="px-3 py-2 font-semibold">Melhor equilíbrio</th>
                      <th className="px-3 py-2 text-right font-semibold">Saldo orçamentário</th>
                      <th className="px-3 py-2 text-right font-semibold">Caixa mínimo</th>
                      <th className="px-3 py-2 font-semibold">Restrições ou impedimentos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {task.scenarios.map((s) => (
                      <tr key={s.planId} className="border-b border-[#EDF2F7]">
                        <td className="px-3 py-2.5 font-semibold text-[#1E2F42]">
                          Plano {s.planId} — {cleanInternalCodes(s.name)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`font-semibold ${
                              s.admissible ? 'text-[#185C37]' : 'text-[#9A3412]'
                            }`}
                          >
                            {s.admissible ? 'Viável' : 'Com impedimento'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[#25364A]">
                          {s.paretoEfficient ? 'Sim (destaque)' : 'Não'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#1E2F42]">
                          {formatNumberPtBr(s.metrics.budgetBalance)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#1E2F42]">
                          {formatNumberPtBr(s.metrics.cashFlowMin)}
                        </td>
                        <td className="px-3 py-2.5 text-[#7A4B00]">
                          {s.vetos.length > 0
                            ? s.vetos.map((v) => cleanInternalCodes(v)).join('; ')
                            : 'Nenhum impedimento identificado'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {task.oecdResult && (
            <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
              <h3 className="mb-1 font-display text-sm font-semibold text-[#1E2F42]">
                Indicador síntese comparativo
              </h3>
              <p className="mb-3 text-xs text-[#52657A]">
                Reúne os indicadores disponíveis em uma pontuação comparativa ({formatDataNatureHuman(task.oecdResult.dataNature).toLowerCase()}).
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {task.oecdResult.scores.map((sc) => (
                  <div key={sc.unit} className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs">
                    <div className="font-semibold text-[#1E2F42]">{sc.unit}</div>
                    <div className="mt-1 text-base font-bold tabular-nums text-[#1D4E7A]">
                      {sc.score !== null
                        ? sc.score.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                        : 'Sem dado disponível'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#52657A]">
                      {sc.rank ? `${sc.rank}º lugar na comparação` : 'Sem posição definida'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ABA 4: RELATÓRIOS */}
      {tab === 'RELATORIOS' && (
        <section className="space-y-4 rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#1E2F42]">
                Relatório completo desta análise
              </h3>
              <p className="mt-0.5 text-xs text-[#52657A]">
                Visualize ou baixe o documento com os resultados, a origem das informações e o aviso institucional sobre o SUS.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['markdown', 'html', 'csv', 'json'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handlePreviewExport(fmt)}
                  className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    exportFmt === fmt && exportText
                      ? 'border-[#1D4E7A] bg-[#E8F2FC] text-[#163D61]'
                      : 'border-[#CBD8E4] bg-[#FFFFFF] text-[#1E2F42] hover:bg-[#EDF2F7]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {REPORT_FORMAT_LABELS[fmt]}
                </button>
              ))}
              <a
                href={`/api/reports/${encodeURIComponent(task.taskId)}?format=${exportFmt}`}
                download={`relatorio_sus_${exportFmt === 'markdown' ? 'texto.md' : exportFmt}`}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-3.5 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61]"
              >
                <Download className="h-3.5 w-3.5" /> Baixar arquivo
              </a>
            </div>
          </div>
          {exportError && (
            <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs text-[#7A4B00]">
              {exportError}
            </div>
          )}
          {exportText && (
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-sm border border-[#D8E2EC] bg-[#F7FAFC] p-4 font-sans text-xs leading-relaxed text-[#1E2F42]">
              {exportText}
            </pre>
          )}
        </section>
      )}

      {/* Relatório Universal de Célula (P09) */}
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

/* ========================= 3. DADOS E FONTES ========================= */
export const DadosEFontesPage: React.FC<{
  onNavigateModule: (moduleKey: string) => void;
}> = ({ onNavigateModule }) => {
  const [datasets, setDatasets] = useState<DatasetCatalogEntry[]>([]);
  const [syncHistory, setSyncHistory] = useState<SyncJobReport[]>([]);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncAllLoading, setSyncAllLoading] = useState(false);
  const [territoryForSync, setTerritoryForSync] = useState('');
  const [periodForSync, setPeriodForSync] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDatasets = async () => {
    try {
      const res = await misusApi.getDatasets();
      setDatasets(res.datasets);
      setSyncHistory(res.syncHistory);
    } catch {
      // mantém tela estável em caso de falha transitória
    }
  };

  useEffect(() => {
    void loadDatasets();
  }, []);

  const handleSyncDataset = async (datasetId?: string) => {
    if (!territoryForSync || !periodForSync) {
      setFeedback('Selecione explicitamente o território e o período antes de atualizar dados das fontes oficiais.');
      return;
    }
    if (datasetId) setSyncingId(datasetId);
    else setSyncAllLoading(true);
    setFeedback(null);
    try {
      const res = await misusApi.syncOfficialData({
        territoryId: territoryForSync,
        period: periodForSync,
        datasetIds: datasetId ? [datasetId] : undefined,
        forceRefresh: true,
      });
      setFeedback(
        `Atualização concluída: ${res.report.total_real_cells_ingested} registro(s) oficial(is) consultado(s) em ${res.report.datasets_attempted} fonte(s) pública(s).`,
      );
      await loadDatasets();
    } catch (err: unknown) {
      setFeedback(
        sanitizeUserError(err, 'Não foi possível atualizar esta fonte pública no momento.'),
      );
    } finally {
      setSyncingId(null);
      setSyncAllLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl">
            <h2 className="font-display text-base font-semibold text-[#1E2F42]">
              Dados e fontes públicas oficiais
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52657A]">
              Conheça os órgãos públicos e as bases de informação utilizadas nas análises do SUS. Selecione explicitamente o território e o período para atualizar informações oficiais sob demanda.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Escolher território para atualização"
              value={territoryForSync}
              onChange={(e) => setTerritoryForSync(e.target.value)}
              className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs text-[#1E2F42]"
            >
              <option value="">Selecione o território...</option>
              <option value="BR">Brasil</option>
              <option value="UF-35">São Paulo</option>
              <option value="UF-33">Rio de Janeiro</option>
              <option value="UF-31">Minas Gerais</option>
              <option value="UF-29">Bahia</option>
              <option value="UF-26">Pernambuco</option>
              <option value="UF-53">Distrito Federal</option>
            </select>
            <select
              aria-label="Escolher período para atualização"
              value={periodForSync}
              onChange={(e) => setPeriodForSync(e.target.value)}
              className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs text-[#1E2F42]"
            >
              <option value="">Selecione o período...</option>
              <option value="2024">2024</option>
              <option value="2023">2023</option>
              <option value="2022">2022</option>
            </select>
            <button
              type="button"
              onClick={() => handleSyncDataset(undefined)}
              disabled={syncAllLoading}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-3.5 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncAllLoading ? 'animate-spin' : ''}`} />
              {syncAllLoading ? 'Atualizando fontes...' : 'Atualizar dados disponíveis'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('instituicoes')}
              className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1D4E7A] hover:bg-[#E8F2FC]"
            >
              Ver instituições de referência
            </button>
          </div>
        </div>

        {feedback && (
          <div className="mt-4 rounded-sm border border-[#BBD5EE] bg-[#E8F2FC] p-3 text-xs text-[#163D61]">
            {feedback}
          </div>
        )}
      </section>

      <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
        <h3 className="mb-3 font-display text-sm font-semibold text-[#1E2F42]">
          Bases públicas acompanhadas ({datasets.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                <th className="px-3 py-2 font-semibold">Fonte de informação</th>
                <th className="px-3 py-2 font-semibold">Órgão responsável</th>
                <th className="px-3 py-2 font-semibold">Temas relacionados</th>
                <th className="px-3 py-2 font-semibold">Atualização</th>
                <th className="px-3 py-2 font-semibold">Disponibilidade</th>
                <th className="px-3 py-2 font-semibold">Ação</th>
              </tr>
            </thead>
            <tbody>
              {datasets.map((ds) => {
                const status = formatAdapterStatusHuman(ds.adapter_status);
                const statusCls =
                  status.tone === 'emerald'
                    ? 'text-[#185C37]'
                    : status.tone === 'amber'
                      ? 'text-[#7A4B00]'
                      : 'text-[#52657A]';
                return (
                  <tr key={ds.dataset_id} className="border-b border-[#EDF2F7] hover:bg-[#F7FAFC]">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[#1E2F42]">{ds.title}</div>
                      <div className="mt-0.5 text-[11px] text-[#52657A]">
                        {formatSourceCategoryHuman(ds.access_class)} · {ds.territorial_coverage}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[#25364A]">{ds.organ}</td>
                    <td className="px-3 py-2.5 text-[#4F647A]">
                      {ds.target_matrices
                        .slice(0, 3)
                        .map((m) => formatMatrixNameHuman(m))
                        .join('; ')}
                    </td>
                    <td className="px-3 py-2.5 text-[#4F647A]">{formatPeriodicityHuman(ds.periodicity)}</td>
                    <td className={`px-3 py-2.5 font-medium ${statusCls}`}>{status.label}</td>
                    <td className="px-3 py-2.5">
                      {ds.adapter_status === 'IMPLEMENTADO_LIVE' ? (
                        <button
                          type="button"
                          onClick={() => handleSyncDataset(ds.dataset_id)}
                          disabled={syncingId === ds.dataset_id}
                          className="rounded-sm border border-[#1D4E7A] bg-[#E8F2FC] px-2.5 py-1 text-xs font-semibold text-[#163D61] hover:bg-[#D4E7FA] disabled:opacity-60"
                        >
                          {syncingId === ds.dataset_id ? 'Consultando...' : 'Atualizar'}
                        </button>
                      ) : (
                        <a
                          href={ds.verified_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-[#1D4E7A] underline hover:text-[#163D61]"
                        >
                          Abrir portal oficial
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {syncHistory.length > 0 && (
        <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
          <h3 className="mb-3 font-display text-sm font-semibold text-[#1E2F42]">
            Atualizações recentes nesta sessão
          </h3>
          <div className="space-y-2">
            {syncHistory.slice(0, 5).map((rep) => (
              <div
                key={rep.sync_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium text-[#1E2F42]">
                  {rep.territory_name} ({formatPeriodHuman(rep.period.canonical_period)})
                </span>
                <span className="text-[#4F647A]">
                  {rep.total_real_cells_ingested} registro(s) atualizado(s) em {rep.datasets_attempted} fonte(s)
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
