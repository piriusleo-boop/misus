/**
 * MISUS — Simplified User Journey & Unified Results / Data-Sources Pages (MISUS-AUTO-DATA-1.0 §02, §10, §13)
 *
 * Implements:
 * - AnalisarSusWorkspace: 3 primary choices (Theme/Profile, Official Territory, Period) + optional question
 *   + Primary CTA ("Analisar — dados oficiais primeiro; simular lacunas admissíveis")
 *   + Secondary CTA ("Atualizar dados" sync-only without executing analysis — AUTO-35)
 *   + Collapsible Advanced Options (STRICT_REAL, HYBRID_AUTHORIZED, SYNTHETIC_ISOLATED, Ω0, Gemini/Search)
 * - ResultadosUnificadosPage: Summary strip with exact |Q_real|/|Q|, |Q_synth|/|Q|, |Q_block|/|Q| denominators,
 *   permanent SUS disclaimer, release_global=false, and progressive tabs (Diagnóstico, Matrizes/Células,
 *   Cenários/Indicadores, Relatórios ED16).
 * - DadosEFontesPage: Dataset-level catalog table, freshness calendar, explicit sync-only action, watermarks,
 *   access ledger, and links to 6-layer bitemporal store.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FileText,
  Globe,
  Layers,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AccessRecord,
  AnalysisTaskRecord,
  DatasetCatalogEntry,
  GeminiProposalBundle,
  OrchestrationPolicy,
  SyncJobReport,
  Territory,
} from '../../shared/contracts/misus.ts';
import { getOriginDisplayLabel, MANDATORY_SUS_DISCLAIMER, type DataNature } from '../../shared/contracts/misus.ts';
import { PROFILES_MIS } from '../../shared/registry/catalogs.ts';
import { HonestEmptyState } from '../components/ContextualGuide.tsx';
import { ProvenanceTooltip } from '../components/ProvenanceTooltip.tsx';
import { TerritorySelector } from '../components/TerritorySelector.tsx';
import { misusApi } from '../lib/api.ts';

const OriginBadge: React.FC<{ nature: DataNature }> = ({ nature }) => {
  const cfg =
    nature === 'REAL'
      ? { cls: 'border-[#166534] bg-[#E8F4EC] text-[#166534]', glyph: '●' }
      : nature === 'HÍBRIDO'
        ? { cls: 'border-[#245784] bg-[#DCEBFA] text-[#25364A]', glyph: '◈' }
        : nature === 'IMPUTADO'
          ? { cls: 'border-[#52657A] bg-[#EDE8F7] text-[#25364A]', glyph: '◆' }
          : { cls: 'border-[#B45309] bg-[#FFF0D3] text-[#9A3412]', glyph: '▲' };
  return (
    <span className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[11px] font-semibold ${cfg.cls}`}>
      <span aria-hidden="true">{cfg.glyph}</span>
      <span>{getOriginDisplayLabel(nature)}</span>
    </span>
  );
};

const PERIOD_PRESETS: Array<{ value: string; label: string }> = [
  { value: 'LATEST_OFFICIAL', label: 'Último período oficial comparável (2024)' },
  { value: '2024', label: 'Exercício anual 2024' },
  { value: '2023', label: 'Exercício anual 2023' },
  { value: '2022-2024', label: 'Série plurianual 2022–2024' },
  { value: '2025-Q1', label: '1º Trimestre 2025 (2025-Q1)' },
  { value: '2024-B6', label: '6º Bimestre Fiscal 2024 (RREO 2024-B6)' },
];

const POLICY_OPTIONS: Array<{ value: OrchestrationPolicy; label: string; desc: string }> = [
  {
    value: 'AUTO_REAL_FIRST',
    label: 'Automático — dados oficiais primeiro; simular lacunas admissíveis (Padrão)',
    desc: 'Busca APIs públicas oficiais (IBGE, SIDRA, SICONFI, DEMAS) e aplica simulação contextualizada apenas às lacunas admissíveis (nunca MI01/MI03/MI05/MI20).',
  },
  {
    value: 'STRICT_REAL',
    label: 'REAL estrito (fail-closed, zero simulação)',
    desc: 'Utiliza apenas dados observados oficiais. Qualquer lacuna permanece bloqueada sem simulação.',
  },
  {
    value: 'HYBRID_AUTHORIZED',
    label: 'HÍBRIDO autorizado (real + simulação de lacunas)',
    desc: 'Mantém prioridade absoluta ao dado oficial real e complementa lacunas admissíveis com rastreio explícito.',
  },
  {
    value: 'SYNTHETIC_ISOLATED',
    label: 'SINTÉTICO isolado (offline, zero acesso externo)',
    desc: 'Não acessa APIs externas; gera apenas simulação controlada marcada como não oficial do SUS.',
  },
];

/* ========================= 1. ANALISAR O SUS (3-CHOICE SIMPLIFIED FLOW) ========================= */
export const AnalisarSusWorkspace: React.FC<{
  compact?: boolean;
  onTaskCreated: (task: AnalysisTaskRecord) => void;
  onSyncCompleted?: (report: SyncJobReport) => void;
  onOpenLegacyForm?: () => void;
}> = ({ compact = false, onTaskCreated, onSyncCompleted, onOpenLegacyForm }) => {
  const [profileSearch, setProfileSearch] = useState('');
  const [profileId, setProfileId] = useState('MIS-12');
  const [selectedTerritory, setSelectedTerritory] = useState<Territory | null>({
    territory_id: 'BR',
    scheme: 'IBGE_BR',
    type: 'BRASIL',
    official_code: '0',
    code_ibge6: null,
    name: 'Brasil',
    short_name: 'BR',
    uf_sigla: null,
    uf_code: null,
    parent_id: null,
    valid_from: '2017-01-01',
    valid_to: null,
    catalog_version: 'IBGE-DGC-2024.1',
    source_ref: 'IBGE/Localidades',
    selectable_in_ui: true,
  });
  const [periodPreset, setPeriodPreset] = useState('LATEST_OFFICIAL');
  const [customPeriod, setCustomPeriod] = useState('');
  const [question, setQuestion] = useState('');

  // Advanced collapsible options (hidden by default to keep basic flow simple!)
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [orchestrationPolicy, setOrchestrationPolicy] = useState<OrchestrationPolicy>('AUTO_REAL_FIRST');
  const [omega0Only, setOmega0Only] = useState(false);
  const [useGemini, setUseGemini] = useState(true);
  const [enableSearchGrounding, setEnableSearchGrounding] = useState(false);
  const [seed, setSeed] = useState(20260401);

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
    return PROFILES_MIS.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.outputs.toLowerCase().includes(q),
    );
  }, [profileSearch]);

  const effectivePeriod = customPeriod.trim() || periodPreset;
  const activeProfile = PROFILES_MIS.find((p) => p.id === profileId) ?? PROFILES_MIS[11];

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunningAnalyze(true);
    setErrorMsg(null);
    setStatusMessage('Consultando fontes públicas oficiais (IBGE, SIDRA, SICONFI, DEMAS) e auditando cobertura por chave lógica...');
    try {
      const res = await misusApi.runAutomatedAnalysis({
        profileId,
        territoryId: selectedTerritory?.territory_id ?? 'BR',
        period: effectivePeriod,
        question: question.trim() || undefined,
        orchestrationPolicy,
        omega0Only,
        useGemini,
        enableSearchGrounding,
        seed,
      });
      setStatusMessage(res.job.message);
      onTaskCreated(res.task);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar análise automatizada MISUS.');
      setStatusMessage(null);
    } finally {
      setRunningAnalyze(false);
    }
  };

  const handleSyncOnly = async () => {
    setRunningSync(true);
    setErrorMsg(null);
    setStatusMessage('Atualizando dados oficiais para o recorte selecionado (sem executar análise)...');
    try {
      const res = await misusApi.syncOfficialData({
        territoryId: selectedTerritory?.territory_id ?? 'BR',
        period: effectivePeriod,
        profileId,
        forceRefresh: true,
      });
      setLastSyncReport(res.report);
      setStatusMessage(
        `Dados atualizados sem executar análise: ${res.report.total_real_cells_ingested} célula(s) real(is) ingerida(s) em ${res.report.datasets_attempted} dataset(s).`,
      );
      onSyncCompleted?.(res.report);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao atualizar dados oficiais.');
      setStatusMessage(null);
    } finally {
      setRunningSync(false);
    }
  };

  const handleSuggestScope = async () => {
    if (!question.trim()) {
      setErrorMsg('Digite uma pergunta livre antes de solicitar sugestão de escopo.');
      return;
    }
    setRunningPropose(true);
    setErrorMsg(null);
    try {
      const prop = await misusApi.proposeWithGemini({
        question: question.trim(),
        profileId: undefined,
        territoryQuery: selectedTerritory?.name,
        periodHint: effectivePeriod === 'LATEST_OFFICIAL' ? undefined : effectivePeriod,
        enableSearchGrounding,
        forceDeterministic: !useGemini,
      });
      setProposal(prop);
      setProfileId(prop.interpreted_intent.suggested_profile_id);
      if (prop.interpreted_intent.suggested_period_hint) {
        setCustomPeriod(prop.interpreted_intent.suggested_period_hint);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao interpretar pergunta.');
    } finally {
      setRunningPropose(false);
    }
  };

  return (
    <form onSubmit={handleAnalyze} className="space-y-4 border border-[#D3DEE8] bg-[#FFFFFF] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E7EDF2] pb-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#25364A]">
            Analisar o SUS — Fluxo Guiado em 3 Escolhas
          </h2>
          <p className="mt-0.5 text-xs text-[#52657A]">
            Escolha tema, território oficial e período. O sistema busca dados públicos oficiais automaticamente e separa de forma auditável o que é real, simulado em lacuna e bloqueado.
          </p>
        </div>
        {onOpenLegacyForm && !compact && (
          <button
            type="button"
            onClick={onOpenLegacyForm}
            className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1 text-[11px] font-medium text-[#245784] hover:bg-[#DCEBFA]"
          >
            Formulário técnico completo (legado)
          </button>
        )}
      </div>

      {/* 3 Primary Choices */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 1. Theme / Profile */}
        <div className="space-y-2 border border-[#D3DEE8] bg-[#F7FAFC] p-3 lg:col-span-5">
          <label htmlFor="auto-profile-search" className="block text-xs font-semibold text-[#25364A]">
            1. Tema / Finalidade analítica (MIS-01–MIS-16)
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#52657A]" />
            <input
              id="auto-profile-search"
              type="text"
              value={profileSearch}
              onChange={(e) => setProfileSearch(e.target.value)}
              placeholder="Filtrar tema (ex.: APS, orçamento, filas, CONITEC, equidade)..."
              className="w-full border border-[#D3DEE8] bg-[#FFFFFF] py-1.5 pl-8 pr-2.5 text-xs text-[#25364A]"
            />
          </div>
          <label htmlFor="auto-profile-select" className="sr-only">
            Selecionar perfil MISUS
          </label>
          <select
            id="auto-profile-select"
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            size={compact ? 5 : 6}
            className="w-full border border-[#D3DEE8] bg-[#FFFFFF] p-1 text-xs text-[#25364A]"
          >
            {filteredProfiles.map((p) => (
              <option key={p.id} value={p.id} className="py-1">
                {p.id} — {p.name}
              </option>
            ))}
          </select>
          <div className="text-[11px] text-[#52657A]">
            <span className="font-semibold text-[#25364A]">Escopo:</span> {activeProfile.matrices.join(', ')} ·{' '}
            {activeProfile.grain}
          </div>
        </div>

        {/* 2. Official Territory */}
        <div className="lg:col-span-7">
          <TerritorySelector
            selected={selectedTerritory}
            onSelect={setSelectedTerritory}
            idPrefix={compact ? 'home-terr' : 'new-terr'}
          />
        </div>
      </div>

      {/* 3. Period + Optional Free Question */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 border border-[#D3DEE8] bg-[#F7FAFC] p-3 lg:col-span-5">
          <label htmlFor="auto-period-preset" className="block text-xs font-semibold text-[#25364A]">
            3. Período / Competência oficial
          </label>
          <select
            id="auto-period-preset"
            value={periodPreset}
            onChange={(e) => {
              setPeriodPreset(e.target.value);
              setCustomPeriod('');
            }}
            className="w-full border border-[#D3DEE8] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#25364A]"
          >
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
            aria-label="Período personalizado opcional"
            placeholder="Ou digite competência (ex.: 2024, 2025-Q1, 2024-06, 2022-2024)"
            className="w-full border border-[#D3DEE8] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#25364A]"
          />
        </div>

        <div className="space-y-2 border border-[#D3DEE8] bg-[#F7FAFC] p-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="auto-question" className="text-xs font-semibold text-[#25364A]">
              Pergunta livre (opcional)
            </label>
            <button
              type="button"
              onClick={handleSuggestScope}
              disabled={runningPropose || !question.trim()}
              className="inline-flex items-center gap-1 border border-[#D3DEE8] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#245784] hover:bg-[#DCEBFA] disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              {runningPropose ? 'Interpretando...' : 'Sugerir tema/fontes'}
            </button>
          </div>
          <textarea
            id="auto-question"
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Opcional: descreva a pergunta gerencial, assistencial ou orçamentária do SUS que deseja investigar..."
            className="w-full border border-[#D3DEE8] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#25364A]"
          />
          {proposal && (
            <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-2 text-[11px] text-[#25364A]">
              <div className="font-semibold text-[#245784]">
                Proposta validada ({proposal.mode} · {proposal.model}): {proposal.interpreted_intent.suggested_profile_id} / Rota {proposal.interpreted_intent.suggested_route_id}
              </div>
              <div className="mt-0.5 text-[#52657A]">{proposal.interpreted_intent.rationale}</div>
              {proposal.rejected_llm_claims.length > 0 && (
                <div className="mt-1 text-[#9A3412]">
                  Rejeições backend: {proposal.rejected_llm_claims.join(' | ')}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Advanced Options */}
      <div className="border border-[#E7EDF2] bg-[#F7FAFC]">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-[#25364A] hover:bg-[#EDF3F8]"
        >
          <span className="inline-flex items-center gap-1.5">
            {showAdvanced ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Opções avançadas de política de dados, Ω₀ e IA (opcional)
          </span>
          <span className="font-mono text-[11px] font-normal text-[#52657A]">
            Política ativa: {orchestrationPolicy}
          </span>
        </button>

        {showAdvanced && (
          <div className="space-y-3 border-t border-[#E7EDF2] bg-[#FFFFFF] p-3 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-[#25364A]">Política de orquestração de dados</div>
              {POLICY_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-start gap-2 border p-2 ${
                    orchestrationPolicy === opt.value ? 'border-[#245784] bg-[#DCEBFA]/40' : 'border-[#E7EDF2] bg-[#F7FAFC]'
                  }`}
                >
                  <input
                    type="radio"
                    name="orchestrationPolicy"
                    value={opt.value}
                    checked={orchestrationPolicy === opt.value}
                    onChange={() => setOrchestrationPolicy(opt.value)}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-[#25364A]">{opt.label}</div>
                    <div className="text-[11px] text-[#52657A]">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 border-t border-[#E7EDF2] pt-2.5">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={omega0Only} onChange={(e) => setOmega0Only(e.target.checked)} />
                Restringir carteira a Ω₀ (sem novos recursos)
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={useGemini} onChange={(e) => setUseGemini(e.target.checked)} />
                Permitir assistência Gemini (com fallback determinístico)
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={enableSearchGrounding}
                  onChange={(e) => setEnableSearchGrounding(e.target.checked)}
                />
                Descoberta Google Search (somente descoberta, nunca dado observado)
              </label>
              <label className="inline-flex items-center gap-1.5">
                <span>Seed:</span>
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value) || 20260401)}
                  className="w-24 border border-[#D3DEE8] bg-[#F7FAFC] px-2 py-0.5 font-mono text-xs tabular-nums"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Pre-click Honest Notice */}
      <div className="border-l-2 border-[#245784] bg-[#F7FAFC] px-3 py-2 text-[11px] text-[#25364A]">
        <strong>Transparência antes da execução:</strong> o protótipo consulta primeiro APIs públicas oficiais (IBGE, SIDRA, SICONFI, DEMAS). Lacunas admissíveis só são simuladas fora do modo REAL estrito e sempre marcadas como <em>SINTÉTICO — SIMULAÇÃO</em> (não oficial do SUS). Identidade territorial (MI01), normas (MI03), citações (MI05) e recibos (MI20) nunca são simulados.
      </div>

      {errorMsg && (
        <div className="border border-[#B45309] bg-[#FFF0D3] p-2.5 text-xs font-medium text-[#9A3412]" role="alert">
          {errorMsg}
        </div>
      )}

      {statusMessage && !errorMsg && (
        <div className="border border-[#D3DEE8] bg-[#DCEBFA]/50 p-2.5 text-xs text-[#25364A]" role="status">
          {statusMessage}
        </div>
      )}

      {/* Primary & Secondary Explicit Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={runningAnalyze || runningSync}
          className="inline-flex items-center gap-2 border border-[#245784] bg-[#245784] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1c466b] disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {runningAnalyze
            ? 'Analisando fontes oficiais e auditando...'
            : orchestrationPolicy === 'STRICT_REAL'
              ? 'Analisar (REAL estrito — zero simulação)'
              : orchestrationPolicy === 'SYNTHETIC_ISOLATED'
                ? 'Analisar (SINTÉTICO isolado — simulação controlada)'
                : 'Analisar — dados oficiais primeiro; simular lacunas admissíveis'}
        </button>

        <button
          type="button"
          onClick={handleSyncOnly}
          disabled={runningSync || runningAnalyze}
          className="inline-flex items-center gap-1.5 border border-[#D3DEE8] bg-[#F7FAFC] px-3.5 py-2.5 text-xs font-semibold text-[#25364A] hover:bg-[#DCEBFA] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runningSync ? 'animate-spin' : ''}`} />
          {runningSync ? 'Atualizando dados...' : 'Atualizar dados'}
        </button>
      </div>

      {lastSyncReport && (
        <div className="border border-[#D3DEE8] bg-[#F7FAFC] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#25364A]">
            <span>
              Última sincronização isolada ({lastSyncReport.sync_id}) — {lastSyncReport.territory_name} ({lastSyncReport.period.canonical_period})
            </span>
            <span className="font-mono text-[11px] text-[#245784]">
              {lastSyncReport.total_real_cells_ingested} real(is) · {lastSyncReport.datasets_synced_live} live · {lastSyncReport.datasets_reused_fresh} cache
            </span>
          </div>
          {lastSyncReport.f23_invalidated_task_ids.length > 0 && (
            <div className="mt-1 text-[11px] text-[#9A3412]">
              Invalidação F23 disparada nas tarefas com estimativa sintética substituída: {lastSyncReport.f23_invalidated_task_ids.join(', ')}
            </div>
          )}
        </div>
      )}
    </form>
  );
};

/* ========================= 2. RESULTADOS UNIFICADOS ========================= */
export const ResultadosUnificadosPage: React.FC<{
  tasks: AnalysisTaskRecord[];
  selectedTask: AnalysisTaskRecord | null;
  onSelectTask: (task: AnalysisTaskRecord) => void;
  onGoNewAnalysis: () => void;
  onNavigateModule: (moduleKey: string) => void;
}> = ({ tasks, selectedTask, onSelectTask, onGoNewAnalysis, onNavigateModule }) => {
  const [tab, setTab] = useState<'DIAGNOSTICO' | 'CELULAS' | 'CENARIOS' | 'RELATORIOS'>('DIAGNOSTICO');
  const [exportText, setExportText] = useState<string | null>(null);
  const [exportFmt, setExportFmt] = useState<'markdown' | 'csv' | 'json' | 'html'>('markdown');
  const [exportError, setExportError] = useState<string | null>(null);

  const task = selectedTask ?? tasks[0] ?? null;

  const handlePreviewExport = async (fmt: 'markdown' | 'csv' | 'json' | 'html') => {
    if (!task) return;
    setExportFmt(fmt);
    setExportError(null);
    try {
      const txt = await misusApi.fetchReportText(task.taskId, fmt);
      setExportText(txt);
    } catch (err: unknown) {
      setExportText(null);
      setExportError(err instanceof Error ? err.message : 'Falha ao exportar relatório.');
    }
  };

  if (!task) {
    return (
      <HonestEmptyState
        title="Nenhum resultado gerado nesta sessão"
        description="O protótipo nunca executa análises automaticamente ao abrir. Inicie uma análise guiada escolhendo tema, território oficial e período."
        reason="0 tarefas executadas · ZERO autoexecução"
        actionLabel="Ir para Analisar o SUS"
        onAction={onGoNewAnalysis}
      />
    );
  }

  const cov = task.coverageBreakdown;
  const realPct = cov ? cov.cobertura_real_pct : (task.isolationReport?.realRatioPct ?? 0);
  const synthPct = cov ? cov.cobertura_sintetica_pct : (task.isolationReport?.syntheticRatioPct ?? 0);
  const blockPct = cov ? cov.lacunas_pct : 0;

  return (
    <div className="space-y-4">
      {/* Task Switcher if multiple tasks exist */}
      {tasks.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#D3DEE8] bg-[#FFFFFF] px-4 py-2.5 text-xs">
          <span className="font-semibold text-[#25364A]">Tarefa em inspeção:</span>
          <select
            aria-label="Selecionar tarefa executada"
            value={task.taskId}
            onChange={(e) => {
              const found = tasks.find((t) => t.taskId === e.target.value);
              if (found) onSelectTask(found);
            }}
            className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1 text-xs text-[#25364A]"
          >
            {tasks.map((t) => (
              <option key={t.taskId} value={t.taskId}>
                {t.taskId} — {t.territory} ({t.period}) · {t.dataNature}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Summary Top Strip */}
      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[11px] text-[#52657A]">
              {task.taskId} · Perfil {task.profileId} · Rota {task.routeId}
              {task.orchestrationPolicy ? ` · Política ${task.orchestrationPolicy}` : ''}
            </div>
            <h2 className="mt-1 font-display text-lg font-semibold text-[#25364A] [overflow-wrap:anywhere]">
              {task.title}
            </h2>
            <p className="mt-1 text-xs text-[#52657A] [overflow-wrap:anywhere]">{task.question}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <OriginBadge nature={task.dataNature} />
            <div className="font-mono text-[11px] text-[#25364A]">
              Gate F22: <strong>{task.satyaReport.gateProduct}</strong> ({task.satyaReport.overallStatus}) ·{' '}
              <span className="text-[#9A3412]">release_global=false</span>
            </div>
          </div>
        </div>

        {/* Exact Denominator KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-3">
            <div className="text-[11px] text-[#52657A]">Território oficial</div>
            <div className="mt-0.5 text-xs font-semibold text-[#25364A]">{task.territory}</div>
            <div className="font-mono text-[10px] text-[#52657A]">
              {task.territoryRef ? `${task.territoryRef.scheme}:${task.territoryRef.official_code}` : 'Recorte declarado'}
            </div>
          </div>
          <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-3">
            <div className="text-[11px] text-[#52657A]">Competência resolvida</div>
            <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#25364A]">{task.period}</div>
            <div className="font-mono text-[10px] text-[#52657A]">
              {task.resolvedPeriod ? `${task.resolvedPeriod.valid_from} a ${task.resolvedPeriod.valid_to}` : 'Intervalo declarado'}
            </div>
          </div>
          <div className="border border-[#E7EDF2] bg-[#E8F4EC] p-3">
            <div className="text-[11px] text-[#166534]">Cobertura Real (|Q_real|/|Q|)</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#166534]">{realPct}%</div>
            <div className="font-mono text-[10px] text-[#166534]">
              {cov ? `${cov.real_keys_count} de ${cov.total_required_keys} chaves` : `${task.isolationReport?.realCellsCount ?? 0} células`}
            </div>
          </div>
          <div className="border border-[#E7EDF2] bg-[#FFF0D3] p-3">
            <div className="text-[11px] text-[#9A3412]">Simulação em Lacunas (|Q_synth|/|Q|)</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#9A3412]">{synthPct}%</div>
            <div className="font-mono text-[10px] text-[#9A3412]">
              {cov ? `${cov.synthetic_keys_count} de ${cov.total_required_keys} chaves` : `${task.isolationReport?.syntheticCellsCount ?? 0} células`}
            </div>
          </div>
          <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-3">
            <div className="text-[11px] text-[#52657A]">Lacunas Bloqueadas (|Q_block|/|Q|)</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#25364A]">{blockPct}%</div>
            <div className="font-mono text-[10px] text-[#52657A]">
              {cov ? `${cov.blocked_keys_count} de ${cov.total_required_keys} chaves` : 'Sem chaves bloqueadas'}
            </div>
          </div>
        </div>

        <div className="mt-3 border-l-2 border-[#B45309] bg-[#FFF0D3]/60 px-3 py-1.5 text-[11px] text-[#25364A]">
          <strong>{getOriginDisplayLabel(task.dataNature)}:</strong> {MANDATORY_SUS_DISCLAIMER}
        </div>
      </section>

      {/* Progressive Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#D3DEE8] pb-2">
        {(
          [
            { id: 'DIAGNOSTICO', label: 'Diagnóstico e cobertura' },
            { id: 'CELULAS', label: `Células e matrizes (${task.cells.length})` },
            { id: 'CENARIOS', label: `Cenários e indicadores (${task.scenarios.length})` },
            { id: 'RELATORIOS', label: 'Relatórios ED16' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border px-3 py-1.5 text-xs font-semibold ${
              tab === t.id
                ? 'border-[#245784] bg-[#245784] text-white'
                : 'border-[#D3DEE8] bg-[#FFFFFF] text-[#25364A] hover:bg-[#F7FAFC]'
            }`}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onNavigateModule('auditoria')}
          className="ml-auto border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 text-xs font-medium text-[#245784] hover:bg-[#DCEBFA]"
        >
          Abrir Auditoria SATYA completa
        </button>
      </div>

      {/* TAB 1: DIAGNÓSTICO & COBERTURA */}
      {tab === 'DIAGNOSTICO' && (
        <div className="space-y-4">
          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <h3 className="font-display text-sm font-semibold text-[#25364A]">
              Síntese Auditada ({task.aiSynthesis?.mode ?? 'DETERMINISTIC_DEMO'} · {task.modelUsed})
            </h3>
            <pre className="mt-2 whitespace-pre-wrap border border-[#E7EDF2] bg-[#F7FAFC] p-3 font-sans text-xs leading-relaxed text-[#25364A]">
              {task.aiSynthesis?.summary ?? 'Nenhuma síntese registrada.'}
            </pre>
            {task.aiSynthesis?.limitations && task.aiSynthesis.limitations.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-[#52657A]">
                {task.aiSynthesis.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
          </section>

          {cov && (
            <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
              <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
                Resolução por Chave Lógica (Q = Q_real ⊔ Q_synth ⊔ Q_block)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                      <th className="px-2.5 py-2">Matriz</th>
                      <th className="px-2.5 py-2">Variável</th>
                      <th className="px-2.5 py-2">Bucket</th>
                      <th className="px-2.5 py-2">Justificativa e Rastreio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cov.entries.map((entry) => (
                      <tr key={entry.spec_key} className="border-b border-[#E7EDF2]">
                        <td className="px-2.5 py-2 font-mono font-semibold text-[#245784]">{entry.matrix_id}</td>
                        <td className="px-2.5 py-2 font-mono text-[11px] text-[#25364A]">{entry.variable_id}</td>
                        <td className="px-2.5 py-2 font-mono text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 font-semibold ${
                              entry.bucket === 'Q_REAL'
                                ? 'bg-[#E8F4EC] text-[#166534]'
                                : entry.bucket === 'Q_SYNTH'
                                  ? 'bg-[#FFF0D3] text-[#9A3412]'
                                  : 'bg-[#E7EDF2] text-[#25364A]'
                            }`}
                          >
                            {entry.bucket}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-[#52657A]">{entry.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {task.engineBindings && task.engineBindings.length > 0 && (
            <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
              <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
                Bindings para Motores Matemáticos (Fórmulas Preservadas Sem Alteração)
              </h3>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {task.engineBindings.map((b) => (
                  <div key={b.binding_id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2 font-mono font-semibold text-[#25364A]">
                      <span>{b.consumer_engine}</span>
                      <span>{b.executed ? `EXECUTADO (${b.effective_input_nature})` : 'BLOQUEADO/DISPENSADO'}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#52657A]">
                      Entradas: {b.real_input_count} real(is), {b.synthetic_input_count} sintética(s) · {b.blocked_reason ?? b.notes}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: CÉLULAS E MATRIZES */}
      {tab === 'CELULAS' && (
        <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#25364A]">
              Células Resolvidas com ProvenanceTooltip de 24 Campos
            </h3>
            <button
              type="button"
              onClick={() => onNavigateModule('matrizes')}
              className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1 text-xs font-medium text-[#245784] hover:bg-[#DCEBFA]"
            >
              Ver catálogo MI01–MI20
            </button>
          </div>
          {task.cells.length === 0 ? (
            <HonestEmptyState
              title="Nenhuma célula numérica emitida"
              description="Em modo REAL estrito sem API pública disponível para as matrizes solicitadas, o sistema bloqueia falhando fechado sem fabricar valores."
              reason={`Modo=${task.mode} · 0 células emitidas`}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Matriz</th>
                    <th className="px-2.5 py-2">Variável</th>
                    <th className="px-2.5 py-2 text-right">Valor</th>
                    <th className="px-2.5 py-2">Natureza / Estado</th>
                    <th className="px-2.5 py-2">Vigência ISO</th>
                    <th className="px-2.5 py-2">Proveniência</th>
                  </tr>
                </thead>
                <tbody>
                  {task.cells.map((c) => (
                    <tr key={c.cell_id} className="border-b border-[#E7EDF2] hover:bg-[#F7FAFC]">
                      <td className="px-2.5 py-2 font-mono font-semibold text-[#245784]">{c.matrix_id}</td>
                      <td className="px-2.5 py-2">
                        <div className="font-medium text-[#25364A]">{c.variable_name}</div>
                        <div className="font-mono text-[10px] text-[#52657A]">{c.variable_id}</div>
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums text-[#25364A]">
                        {typeof c.value === 'number' ? c.value.toLocaleString('pt-BR') : String(c.value ?? '⊥')}{' '}
                        <span className="font-normal text-[#52657A]">{c.unit}</span>
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[11px]">
                        <div>{c.data_nature}</div>
                        <div className="text-[10px] text-[#52657A]">{c.epistemic_state}</div>
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[10px] text-[#52657A]">
                        {c.valid_from}
                        {c.valid_to ? ` → ${c.valid_to}` : ''}
                      </td>
                      <td className="px-2.5 py-2">
                        <ProvenanceTooltip provenance={c.provenance} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: CENÁRIOS E INDICADORES */}
      {tab === 'CENARIOS' && (
        <div className="space-y-4">
          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
              Avaliação de Carteira (Planos A–G) e Vetos AX01–AX12
            </h3>
            {task.scenarios.length === 0 ? (
              <p className="text-xs text-[#52657A]">
                Módulo de cenários não executado neste recorte (fora do escopo seletivo ou bloqueado em modo REAL estrito sem planos reais).
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                      <th className="px-2.5 py-2">Plano</th>
                      <th className="px-2.5 py-2">Admissível</th>
                      <th className="px-2.5 py-2">Pareto</th>
                      <th className="px-2.5 py-2 text-right">Orçamento</th>
                      <th className="px-2.5 py-2 text-right">Caixa Mín.</th>
                      <th className="px-2.5 py-2">Vetos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {task.scenarios.map((s) => (
                      <tr key={s.planId} className="border-b border-[#E7EDF2]">
                        <td className="px-2.5 py-2 font-semibold text-[#25364A]">
                          Plano {s.planId} — {s.name}
                        </td>
                        <td className="px-2.5 py-2 font-mono">{s.admissible ? 'SIM' : 'VETADO'}</td>
                        <td className="px-2.5 py-2 font-mono">{s.paretoEfficient ? 'SIM' : 'NÃO'}</td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums">{s.metrics.budgetBalance}</td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums">{s.metrics.cashFlowMin}</td>
                        <td className="px-2.5 py-2 text-[#9A3412]">{s.vetos.join('; ') || 'Nenhum'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {task.oecdResult && (
            <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
              <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
                Indicador Composto OCDE/JRC ({task.oecdResult.dataNature})
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {task.oecdResult.scores.map((sc) => (
                  <div key={sc.unit} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
                    <div className="font-semibold text-[#25364A]">{sc.unit}</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#245784]">
                      {sc.score !== null ? sc.score.toFixed(4) : '⊥'}
                    </div>
                    <div className="font-mono text-[10px] text-[#52657A]">Rank #{sc.rank ?? 'N/A'}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: RELATÓRIOS ED16 */}
      {tab === 'RELATORIOS' && (
        <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#25364A]">
                Exportação Auditável ED16 (Proveniência + Cobertura + Aviso SUS Não Removíveis)
              </h3>
              <p className="text-xs text-[#52657A]">
                Gere pré-visualização ou baixe o dossiê completo. Exportação falha fechada (HTTP 409) se algum artefato estiver revogado por F23.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['markdown', 'json', 'csv', 'html'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handlePreviewExport(fmt)}
                  className="inline-flex items-center gap-1 border border-[#245784] bg-[#DCEBFA] px-3 py-1.5 text-xs font-semibold text-[#25364A] hover:bg-[#c5def8]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {fmt.toUpperCase()}
                </button>
              ))}
              <a
                href={`/api/reports/${encodeURIComponent(task.taskId)}?format=${exportFmt}`}
                download={`${task.taskId}_misus.${exportFmt === 'markdown' ? 'md' : exportFmt}`}
                className="inline-flex items-center gap-1 border border-[#245784] bg-[#245784] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1c466b]"
              >
                <Download className="h-3.5 w-3.5" /> Baixar {exportFmt.toUpperCase()}
              </a>
            </div>
          </div>
          {exportError && (
            <div className="border border-[#B45309] bg-[#FFF0D3] p-2.5 text-xs text-[#9A3412]">{exportError}</div>
          )}
          {exportText && (
            <pre className="max-h-96 overflow-auto border border-[#D3DEE8] bg-[#F7FAFC] p-3 font-mono text-[11px] text-[#25364A]">
              {exportText}
            </pre>
          )}
        </section>
      )}
    </div>
  );
};

/* ========================= 3. DADOS E FONTES (DATASET-LEVEL CATALOG & SYNC) ========================= */
export const DadosEFontesPage: React.FC<{
  onNavigateModule: (moduleKey: string) => void;
}> = ({ onNavigateModule }) => {
  const [datasets, setDatasets] = useState<DatasetCatalogEntry[]>([]);
  const [accessLedger, setAccessLedger] = useState<AccessRecord[]>([]);
  const [syncHistory, setSyncHistory] = useState<SyncJobReport[]>([]);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncAllLoading, setSyncAllLoading] = useState(false);
  const [territoryForSync, setTerritoryForSync] = useState('BR');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDatasets = async () => {
    try {
      const res = await misusApi.getDatasets();
      setDatasets(res.datasets);
      setAccessLedger(res.accessLedger);
      setSyncHistory(res.syncHistory);
    } catch {
      // keep silent on read-only error
    }
  };

  useEffect(() => {
    void loadDatasets();
  }, []);

  const handleSyncDataset = async (datasetId?: string) => {
    if (datasetId) setSyncingId(datasetId);
    else setSyncAllLoading(true);
    setFeedback(null);
    try {
      const res = await misusApi.syncOfficialData({
        territoryId: territoryForSync,
        period: 'LATEST_OFFICIAL',
        datasetIds: datasetId ? [datasetId] : undefined,
        forceRefresh: true,
      });
      setFeedback(
        `Sincronização concluída (${res.report.sync_id}): ${res.report.total_real_cells_ingested} célula(s) real(is) ingerida(s); ${res.report.datasets_synced_live} live, ${res.report.datasets_reused_fresh} cache, ${res.report.datasets_unavailable} indisponível/portal.`,
      );
      await loadDatasets();
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Falha na sincronização.');
    } finally {
      setSyncingId(null);
      setSyncAllLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#25364A]">
              Catálogo de Datasets Oficiais do SUS e Sincronização Controlada
            </h2>
            <p className="mt-0.5 text-xs text-[#52657A]">
              Registro por dataset/recurso (órgão, periodicidade, calendário de frescor, quebras estruturais e status real do conector). Nenhuma consulta externa ocorre ao carregar a página.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Território para sincronização"
              value={territoryForSync}
              onChange={(e) => setTerritoryForSync(e.target.value)}
              className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 text-xs text-[#25364A]"
            >
              <option value="BR">Brasil (BR)</option>
              <option value="UF-35">São Paulo (UF-35)</option>
              <option value="UF-33">Rio de Janeiro (UF-33)</option>
              <option value="UF-31">Minas Gerais (UF-31)</option>
              <option value="UF-29">Bahia (UF-29)</option>
              <option value="UF-53">Distrito Federal (UF-53)</option>
              <option value="MUN-3550308">Município São Paulo (3550308)</option>
            </select>
            <button
              type="button"
              onClick={() => handleSyncDataset()}
              disabled={syncAllLoading}
              className="inline-flex items-center gap-1.5 border border-[#245784] bg-[#245784] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1c466b] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncAllLoading ? 'animate-spin' : ''}`} />
              {syncAllLoading ? 'Atualizando...' : 'Atualizar dados oficiais'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('base-dados')}
              className="inline-flex items-center gap-1 border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 text-xs font-medium text-[#245784] hover:bg-[#DCEBFA]"
            >
              <Layers className="h-3.5 w-3.5" /> Repositório 6 Camadas
            </button>
          </div>
        </div>

        {feedback && (
          <div className="mt-3 border border-[#D3DEE8] bg-[#DCEBFA]/50 p-2.5 text-xs text-[#25364A]">
            {feedback}
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                <th className="px-2.5 py-2">Dataset / Órgão</th>
                <th className="px-2.5 py-2">Status do Conector</th>
                <th className="px-2.5 py-2">Matrizes</th>
                <th className="px-2.5 py-2">Calendário / Frescor</th>
                <th className="px-2.5 py-2 text-right">Ação Explícita</th>
              </tr>
            </thead>
            <tbody>
              {datasets.map((ds) => (
                <tr key={ds.dataset_id} className="border-b border-[#E7EDF2] hover:bg-[#F7FAFC]">
                  <td className="px-2.5 py-2">
                    <div className="font-semibold text-[#25364A]">{ds.title}</div>
                    <div className="font-mono text-[10px] text-[#52657A]">
                      {ds.dataset_id} · {ds.organ} · {ds.grain}
                    </div>
                    {ds.structural_breaks.length > 0 && (
                      <div className="mt-0.5 text-[10px] text-[#9A3412]">
                        <AlertTriangle className="mr-1 inline h-3 w-3" />
                        {ds.structural_breaks[0]}
                      </div>
                    )}
                  </td>
                  <td className="px-2.5 py-2 font-mono text-[11px]">
                    <span
                      className={`px-1.5 py-0.5 font-semibold ${
                        ds.adapter_status === 'IMPLEMENTADO_LIVE'
                          ? 'bg-[#E8F4EC] text-[#166534]'
                          : ds.adapter_status === 'CATALOGADO_PORTAL'
                            ? 'bg-[#DCEBFA] text-[#245784]'
                            : 'bg-[#FFF0D3] text-[#9A3412]'
                      }`}
                    >
                      {ds.adapter_status}
                    </span>
                  </td>
                  <td className="px-2.5 py-2 font-mono text-[11px] text-[#245784]">{ds.target_matrices.join(', ')}</td>
                  <td className="px-2.5 py-2 font-mono text-[11px] text-[#52657A]">
                    {ds.periodicity} · tol. {ds.freshness_tolerance_days}d
                  </td>
                  <td className="px-2.5 py-2 text-right">
                    <button
                      type="button"
                      disabled={syncingId === ds.dataset_id}
                      onClick={() => handleSyncDataset(ds.dataset_id)}
                      className="inline-flex items-center gap-1 whitespace-nowrap border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1 text-xs font-semibold text-[#25364A] hover:bg-[#DCEBFA] disabled:opacity-60"
                    >
                      <Globe className="h-3 w-3" />
                      {syncingId === ds.dataset_id
                        ? 'Consultando...'
                        : ds.adapter_status === 'IMPLEMENTADO_LIVE'
                          ? 'Sincronizar'
                          : 'Registrar status'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <h3 className="mb-2 flex items-center gap-1.5 font-display text-sm font-semibold text-[#25364A]">
            <ShieldCheck className="h-4 w-4 text-[#245784]" />
            Livro de Acessos Recentes ({accessLedger.length})
          </h3>
          {accessLedger.length === 0 ? (
            <p className="text-xs text-[#52657A]">
              Nenhum acesso externo disparado nesta sessão (ZERO autoexecução).
            </p>
          ) : (
            <div className="max-h-60 space-y-1.5 overflow-y-auto text-xs">
              {accessLedger.slice(0, 15).map((acc) => (
                <div key={acc.accessId} className="border border-[#E7EDF2] bg-[#F7FAFC] p-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-[#245784]">{acc.sourceId}</span>
                    <span>
                      {acc.accessLevel} · HTTP {acc.httpStatus ?? 'N/A'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#52657A]">{acc.notes}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <h3 className="mb-2 flex items-center gap-1.5 font-display text-sm font-semibold text-[#25364A]">
            <Database className="h-4 w-4 text-[#245784]" />
            Histórico de Sincronizações ({syncHistory.length})
          </h3>
          {syncHistory.length === 0 ? (
            <p className="text-xs text-[#52657A]">
              Nenhuma sincronização explícita executada nesta sessão.
            </p>
          ) : (
            <div className="max-h-60 space-y-1.5 overflow-y-auto text-xs">
              {syncHistory.map((rep) => (
                <div key={rep.sync_id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-[#25364A]">{rep.sync_id}</span>
                    <span>
                      {rep.territory_name} ({rep.period.canonical_period})
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#52657A]">
                    Células reais: {rep.total_real_cells_ingested} · Live: {rep.datasets_synced_live} · Cache: {rep.datasets_reused_fresh}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
