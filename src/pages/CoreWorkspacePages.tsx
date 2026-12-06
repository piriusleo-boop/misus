/**
 * MISUS — Core Workspace Pages (1–5):
 * 1. Início (Home overview, zero auto-execution)
 * 2. Nova análise (Self-instructional wizard E01–E12, REAL/SINTÉTICO/HÍBRIDO, Gemini / Demo Mode)
 * 3. Protocolos (CorpusReader import, SHA-256 verification, deduplication map, RuleRegistry)
 * 4. Fontes (Candidate SUS connectors with on-demand SSRF-guarded resolution & AccessRecord ledger)
 * 5. Base de dados (6 layers RAW→RESULT, quarantine, ED01–ED16, TR01–TR13, bitemporal cell table)
 */
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  FileText,
  Globe,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  AccessRecord,
  AnalysisTaskRecord,
  CorpusReadReport,
  DataLayer,
  ExecutionMode,
  MISUSDataCell,
  RuleEntry,
} from '../../shared/contracts/misus.ts';
import { DATA_LAYERS } from '../../shared/contracts/misus.ts';
import {
  AXIOMS_AX,
  CANDIDATE_SUS_SOURCES,
  DATA_COMPONENTS_ED,
  PROFILES_MIS,
  ROUTES_METAMATRIX,
  TRANSFORMATION_ROUTINES_TR,
} from '../../shared/registry/catalogs.ts';
import { ContextualGuide, HonestEmptyState, InstitutionalBarChart } from '../components/ContextualGuide.tsx';
import { FormulaExplainer } from '../components/FormulaExplainer.tsx';
import { ProvenanceTooltip } from '../components/ProvenanceTooltip.tsx';
import { misusApi, type HealthResponse } from '../lib/api.ts';

export type NavSectionId =
  | 'inicio'
  | 'nova-analise'
  | 'resultados'
  | 'dados-fontes'
  | 'historico-auditoria'
  | 'protocolos'
  | 'fontes'
  | 'base-dados'
  | 'matrizes'
  | 'perfis'
  | 'metamatriz'
  | 'cruzamentos'
  | 'cenarios'
  | 'indicadores'
  | 'metodos'
  | 'evidencias'
  | 'instituicoes'
  | 'auditoria'
  | 'relatorios'
  | 'configuracoes'
  | 'guia';

/* ========================= 1. INÍCIO ========================= */
export const InicioPage: React.FC<{
  health: HealthResponse | null;
  corpusReport: CorpusReadReport | null;
  tasks: AnalysisTaskRecord[];
  onNavigate: (id: NavSectionId) => void;
}> = ({ health, corpusReport, tasks, onNavigate }) => {
  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Início e Arquitetura Operacional MISUS"
        purpose="Apresenta o estado atual do protótipo sob governança SATYA IA / SATYA 2.0 sem executar nenhuma análise, busca externa ou chamada Gemini automaticamente."
        howToUse={[
          'Importe e verifique os 5 protocolos autorizados na seção Protocolos (SHA-256 e RuleRegistry).',
          'Inicie uma análise controlada em Nova análise escolhendo o modo REAL, SINTÉTICO ou HÍBRIDO.',
          'Inspecione as 20 matrizes (MI01–MI20), a Metamatriz 20×20 K, os cenários A–G e a Auditoria SATYA A–L.',
        ]}
        caution="Nenhuma análise institucional é executada na inicialização (MP18). Toda execução exige comando explícito do usuário."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-6">
        <div className="mb-1 font-mono text-xs uppercase tracking-wider text-[#245784]">
          Protótipo Computacional Científico · Kernel Soberano SATYA IA / SATYA 2.0
        </div>
        <h1 className="font-display text-2xl font-bold text-[#25364A] [text-wrap:balance]">
          MISUS — Matriz Institucional do Sistema Único de Saúde
        </h1>
        <p className="mt-2 max-w-4xl text-sm leading-relaxed text-[#52657A]">
          Ambiente computacional híbrido, autoinstrucional, lógico, matemático e metamatricial construído a partir
          dos 5 protocolos autorizados (MISUS–DATA, MISUS Geral, SATYA 2.0, SATYA IA e Metodologia OCDE/JRC).
          Separa estritamente dados reais, sintéticos e imputados, preserva <span className="font-mono text-[#25364A]">release_global=false</span> e
          aplica vetos não-compensatórios sobre desassistência, capacidade e caixa.
        </p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('protocolos')}
            className="inline-flex items-center gap-2 border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1c466b]"
          >
            <FileText className="h-4 w-4" />
            Importar e verificar 5 protocolos
          </button>
          <button
            type="button"
            onClick={() => onNavigate('nova-analise')}
            className="inline-flex items-center gap-2 border border-[#D3DEE8] bg-[#DCEBFA] px-4 py-2 text-xs font-semibold text-[#25364A] transition-colors hover:bg-[#cbe0f7]"
          >
            <Play className="h-4 w-4" />
            Executar nova análise guiada
          </button>
          <button
            type="button"
            onClick={() => onNavigate('auditoria')}
            className="inline-flex items-center gap-2 border border-[#D3DEE8] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#25364A] transition-colors hover:bg-[#F7FAFC]"
          >
            <ShieldCheck className="h-4 w-4 text-[#245784]" />
            Auditoria SATYA e suíte (126 testes)
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <div className="text-xs font-medium text-[#52657A]">Governança SATYA</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#25364A]">ATIVO (Imutável)</div>
          <div className="mt-1 font-mono text-[11px] text-[#52657A]">
            release_global = {String(health?.releaseGlobal ?? false)} · auto-exec = false
          </div>
        </div>
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <div className="text-xs font-medium text-[#52657A]">Corpus Normativo</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#25364A]">
            {corpusReport ? `${corpusReport.totalFiles} / 5 lidos` : '0 / 5 importados'}
          </div>
          <div className="mt-1 text-[11px] text-[#52657A]">
            {corpusReport
              ? `${corpusReport.totalRulesIndexed} regras · ${corpusReport.exactDuplicatesCollapsed} dedups exatas`
              : 'Aguardando importação explícita em Protocolos'}
          </div>
        </div>
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <div className="text-xs font-medium text-[#52657A]">Análises Executadas</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#25364A]">
            {tasks.length}
          </div>
          <div className="mt-1 text-[11px] text-[#52657A]">
            {tasks.length === 0 ? 'Zero execuções automáticas na inicialização' : `Última: ${tasks[0].taskId}`}
          </div>
        </div>
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <div className="text-xs font-medium text-[#52657A]">Estrutura Metamatricial</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#25364A]">
            20 MI · 16 MIS · 12 AX
          </div>
          <div className="mt-1 text-[11px] text-[#52657A]">
            K (20×20 dirigida) · 5 hiperarestas H · 8 rotas
          </div>
        </div>
      </section>

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="mb-3 flex items-baseline justify-between border-b border-[#E7EDF2] pb-2">
          <h2 className="font-display text-base font-semibold text-[#25364A]">
            Constituição Institucional MISUS (Axiomas AX01–AX12)
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('guia')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#245784] hover:underline"
          >
            Abrir guia completo <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
          {AXIOMS_AX.map((ax) => (
            <div key={ax.id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
              <div className="font-mono font-semibold text-[#245784]">
                {ax.id} · {ax.name}
              </div>
              <p className="mt-1 leading-snug text-[#25364A]">{ax.rule}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

/* ========================= 2. NOVA ANÁLISE ========================= */
export const NovaAnalisePage: React.FC<{
  onTaskCreated: (task: AnalysisTaskRecord) => void;
  latestTask: AnalysisTaskRecord | null;
  onNavigate: (id: NavSectionId) => void;
}> = ({ onTaskCreated, latestTask, onNavigate }) => {
  const [title, setTitle] = useState('Avaliação Híbrida de Capacidade, Orçamento e Caixa (R-E)');
  const [question, setQuestion] = useState(
    'Quais planos da carteira A–G são admissíveis sem violar piso assistencial (AX03), capacidade (MI08) e liquidez de caixa (MI15)?',
  );
  const [territory, setTerritory] = useState('Região de Saúde Metropolitana (Simulação)');
  const [period, setPeriod] = useState('2026-Q1');
  const [profileId, setProfileId] = useState('MIS-12');
  const [routeId, setRouteId] = useState('R-E');
  const [mode, setMode] = useState<ExecutionMode>('SINTÉTICO');
  const [seed, setSeed] = useState(20260401);
  const [omega0Only, setOmega0Only] = useState(false);
  const [tryLiveOfficialSource, setTryLiveOfficialSource] = useState(false);
  const [model, setModel] = useState<'gemini-4-hydrogen' | 'gemini-3.1-flash-lite'>('gemini-4-hydrogen');
  const [highThinking, setHighThinking] = useState(false);
  const [forceDemoMode, setForceDemoMode] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const created = await misusApi.createTask({
        title,
        question,
        territory,
        period,
        profileId,
        routeId,
        mode,
        seed,
        omega0Only,
        tryLiveOfficialSource,
        model,
        highThinking,
        forceDemoMode,
      });
      onTaskCreated(created);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao executar tarefa.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Nova Análise Institucional (Fluxo E01–E12)"
        purpose="Permite formular e executar explicitamente uma análise MISUS controlada sob governança SATYA."
        howToUse={[
          'Defina pergunta, recorte territorial, período, perfil MIS e rota metamatricial (R-A a R-G).',
          'Escolha o modo de dados (REAL, HÍBRIDO ou SINTÉTICO) e se deseja síntese determinística local (MP19) ou assistida por Gemini.',
          'Clique em Executar análise MISUS para gerar células validadas, avaliação A–G, indicador OCDE/JRC e Auditoria SATYA A–L.',
        ]}
        caution="Se dados reais não estiverem disponíveis sem pactuação, o sistema sinalizará o fallback sintético com marcação não-removível e ProvenanceTooltip."
      />

      <form onSubmit={handleRun} className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <h2 className="mb-4 font-display text-base font-semibold text-[#25364A]">
          Parametrização da Tarefa Institucional
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-title">
              Título da análise
            </label>
            <input
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-sm text-[#25364A] focus:border-[#245784] focus:bg-white focus:outline-none"
              required
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-question">
              Pergunta institucional delimitada
            </label>
            <textarea
              id="task-question"
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-sm text-[#25364A] focus:border-[#245784] focus:bg-white focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-territory">
              Território / Ente de referência
            </label>
            <input
              id="task-territory"
              type="text"
              value={territory}
              onChange={(e) => setTerritory(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-sm text-[#25364A] focus:border-[#245784] focus:bg-white focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-period">
              Período de referência
            </label>
            <input
              id="task-period"
              type="text"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-sm text-[#25364A] focus:border-[#245784] focus:bg-white focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-profile">
              Perfil de especialidade (MIS-01–MIS-16)
            </label>
            <select
              id="task-profile"
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-sm text-[#25364A] focus:border-[#245784] focus:bg-white focus:outline-none"
            >
              {PROFILES_MIS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} — {p.name} ({p.matrices.join(', ')})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-route">
              Rota Metamatricial (R-A a R-G)
            </label>
            <select
              id="task-route"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-sm text-[#25364A] focus:border-[#245784] focus:bg-white focus:outline-none"
            >
              {ROUTES_METAMATRIX.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} — {r.matrices.join(' → ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-mode">
              Modo de dados (Natureza)
            </label>
            <select
              id="task-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as ExecutionMode)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-sm text-[#25364A] focus:border-[#245784] focus:bg-white focus:outline-none"
            >
              <option value="SINTÉTICO">SINTÉTICO — Simulação controlada (UNECE/ONS)</option>
              <option value="HÍBRIDO">HÍBRIDO — Prioridade real + fallback sintético marcado</option>
              <option value="REAL">REAL — Prioridade estrita para API pública oficial</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-seed">
              Semente determinística (PRNG seed)
            </label>
            <input
              id="task-seed"
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 20260401)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-sm tabular-nums text-[#25364A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25364A]" htmlFor="task-model">
              Motor de síntese textual
            </label>
            <select
              id="task-model"
              value={forceDemoMode ? 'DEMO' : model}
              onChange={(e) => {
                if (e.target.value === 'DEMO') {
                  setForceDemoMode(true);
                } else {
                  setForceDemoMode(false);
                  setModel(e.target.value as 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite');
                }
              }}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-sm text-[#25364A]"
            >
              <option value="DEMO">Modo Demonstrativo Determinístico sem Gemini (MP19)</option>
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Síntese governada server-side)</option>
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Baixa latência server-side)</option>
            </select>
          </div>

          <div className="flex flex-col justify-center gap-2 pt-2 text-xs text-[#25364A]">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={omega0Only}
                onChange={(e) => setOmega0Only(e.target.checked)}
                className="h-4 w-4 accent-[#245784]"
              />
              Restringir ao cenário prudencial Ω0 (AX01 — sem novos recursos)
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={tryLiveOfficialSource}
                onChange={(e) => setTryLiveOfficialSource(e.target.checked)}
                disabled={mode === 'SINTÉTICO'}
                className="h-4 w-4 accent-[#245784]"
              />
              Consultar API pública oficial IBGE Localidades antes do fallback
            </label>
            {!forceDemoMode && model === 'gemini-4-hydrogen' && (
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={highThinking}
                  onChange={(e) => setHighThinking(e.target.checked)}
                  className="h-4 w-4 accent-[#245784]"
                />
                Ativar raciocínio estendido (ThinkingLevel.HIGH)
              </label>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-4 border border-[#D3DEE8] bg-[#FFF0D3] p-3 text-xs font-medium text-[#25364A]">
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7EDF2] pt-4">
          <div className="text-xs text-[#52657A]">
            Kernel SATYA ativo · <span className="font-mono">release_global=false</span> · Execução apenas sob comando.
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 border border-[#245784] bg-[#245784] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1c466b] disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {loading ? 'Executando pipeline MISUS...' : 'Executar análise MISUS'}
          </button>
        </div>
      </form>

      {!latestTask ? (
        <HonestEmptyState
          title="Nenhuma análise executada nesta sessão"
          description="Preencha os parâmetros acima e clique em 'Executar análise MISUS'. Nenhum cálculo, consulta externa ou síntese é disparado automaticamente antes da sua confirmação."
          reason="AUTOEXECUÇÃO DESATIVADA · Estado inicial aguardando comando explícito"
        />
      ) : null}

      {latestTask && (
        <section className="space-y-4 border border-[#D3DEE8] bg-[#FFFFFF] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7EDF2] pb-3">
            <div>
              <div className="font-mono text-xs text-[#245784]">
                {latestTask.taskId} · Rota {latestTask.routeId} · Gate F22 = {latestTask.satyaReport.gateProduct} ({latestTask.status})
              </div>
              <h3 className="font-display text-base font-semibold text-[#25364A]">{latestTask.title}</h3>
            </div>
            <ProvenanceTooltip provenance={latestTask.provenance} />
          </div>

          <div className="whitespace-pre-line border border-[#E7EDF2] bg-[#F7FAFC] p-3.5 text-xs leading-relaxed text-[#25364A]">
            {latestTask.aiSynthesis?.summary}
          </div>

          {latestTask.executionPlan && latestTask.isolationReport && (
            <div className="grid grid-cols-1 gap-3 border border-[#D3DEE8] bg-[#F7FAFC] p-3.5 text-xs text-[#25364A] md:grid-cols-2">
              <div>
                <div className="font-semibold text-[#245784]">Execução Seletiva (NC20 — Proporcionalidade)</div>
                <div className="mt-1">
                  Matrizes ({latestTask.targetMatrices.length}/20):{' '}
                  <span className="font-mono">{latestTask.targetMatrices.join(', ')}</span>
                </div>
                <div className="mt-1">
                  Executados:{' '}
                  <span className="font-mono">{latestTask.executionPlan.executedModuleIds.join(', ')}</span>
                </div>
                <div className="mt-1 text-[#52657A]">
                  Dispensados: {latestTask.executionPlan.skippedModuleIds.join(', ') || 'nenhum'}
                  {latestTask.executionPlan.blockedModuleIds.length > 0 &&
                    ` · Bloqueados (sem reais): ${latestTask.executionPlan.blockedModuleIds.join(', ')}`}
                </div>
              </div>
              <div>
                <div className="font-semibold text-[#245784]">Isolamento de Modos (NC05)</div>
                <div className="mt-1">
                  Solicitado: <span className="font-mono font-semibold">{latestTask.isolationReport.requestedMode}</span>{' '}
                  · Natureza efetiva:{' '}
                  <span className="font-mono font-semibold">{latestTask.isolationReport.effectiveDataNature}</span>
                </div>
                <div className="mt-1">
                  Reais: {latestTask.isolationReport.realCellsCount} ({latestTask.isolationReport.realRatioPct}%) ·
                  Sintéticas: {latestTask.isolationReport.syntheticCellsCount} ({latestTask.isolationReport.syntheticRatioPct}%)
                </div>
                {latestTask.isolationReport.syntheticFallbackBlocked && (
                  <div className="mt-1 font-semibold text-[#8A4B08]">
                    Fallback sintético bloqueado (fail-closed) por ausência de dados reais primários.
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {latestTask.scenarios.length > 0 ? (
              <InstitutionalBarChart
                title="Saldo Orçamentário (MI14) vs Fluxo de Caixa Mínimo (MI15)"
                unit="R$ milhões"
                originNotice={latestTask.provenance.originLabel}
                data={latestTask.scenarios.map((s) => ({
                  label: `Plano ${s.planId} (${s.admissible ? 'Admissível' : 'VETADO'})`,
                  value: s.metrics.cashFlowMin,
                  highlight: s.admissible ? 'OK' : 'VETO',
                }))}
              />
            ) : (
              <div className="border border-[#D3DEE8] bg-[#F7FAFC] p-4 text-xs text-[#52657A]">
                <h4 className="mb-1 font-display text-sm font-semibold text-[#25364A]">
                  Avaliação de Carteira (Planos A–G) não executada
                </h4>
                <p>
                  {latestTask.executionPlan?.blockedModuleIds.includes('SCENARIO_OPTIMIZER')
                    ? 'Bloqueada em modo REAL estrito porque nenhum plano real foi fornecido (sem fallback para fixtures demonstrativos).'
                    : 'Dispensada pelo planejador seletivo (NC20) por estar fora do escopo da pergunta e rota selecionadas.'}
                </p>
              </div>
            )}

            <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
              <h4 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
                Ações subsequentes sobre esta análise
              </h4>
              <p className="mb-3 text-xs text-[#52657A]">
                Inspecione cada matriz, audite os 12 eixos SATYA ou exporte o dossiê estático com proveniência não-removível.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('cenarios')}
                  className="border border-[#D3DEE8] bg-[#DCEBFA] px-3 py-1.5 text-xs font-semibold text-[#25364A] hover:bg-[#cbe0f7]"
                >
                  Ver Planos A–G e Vetos
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('auditoria')}
                  className="border border-[#D3DEE8] bg-[#E2F1E7] px-3 py-1.5 text-xs font-semibold text-[#25364A]"
                >
                  Ver Auditoria A–L
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('relatorios')}
                  className="border border-[#D3DEE8] bg-[#EDE8F7] px-3 py-1.5 text-xs font-semibold text-[#25364A]"
                >
                  Exportar Dossiê (MD/CSV/JSON/HTML)
                </button>
              </div>
            </div>
          </div>

          {latestTask.formulas.slice(0, 2).map((f) => (
            <FormulaExplainer key={f.formulaId} formula={f} />
          ))}
        </section>
      )}
    </div>
  );
};

/* ========================= 3. PROTOCOLOS ========================= */
export const ProtocolosPage: React.FC<{
  corpusReport: CorpusReadReport | null;
  onCorpusLoaded: (report: CorpusReadReport) => void;
}> = ({ corpusReport, onCorpusLoaded }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [filteredRules, setFilteredRules] = useState<RuleEntry[] | null>(null);

  const handleImport = async () => {
    setLoading(true);
    setError(null);
    try {
      const report = await misusApi.importProtocols();
      onCorpusLoaded(report);
      setFilteredRules(report.rules.slice(0, 80));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha na leitura do corpus.');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterRules = async () => {
    try {
      const res = await misusApi.getRules({ category: categoryFilter, search });
      setFilteredRules(res.rules);
    } catch {
      // ignore
    }
  };

  const rulesToDisplay = filteredRules ?? corpusReport?.rules.slice(0, 60) ?? [];

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="CorpusReader, Deduplicação Exata e RuleRegistry (§02)"
        purpose="Lê integralmente do disco os 5 documentos Markdown autorizados, valida UTF-8, calcula SHA-256, segmenta capítulos/fórmulas/tabelas e deduplica apenas blocos comprovadamente idênticos."
        howToUse={[
          'Clique em Importar e processar 5 protocolos autorizados.',
          'Verifique os hashes SHA-256, contagem de bytes/linhas e o mapa de deduplicação exata preservando todos os originais.',
          'Pesquise requisitos normativos no RuleRegistry distinguindo regras normativas de testes históricos.',
        ]}
        caution="Testes históricos descritos nos documentos são separados como HISTORICAL_TEST e nunca contam como testes executados neste aplicativo."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#25364A]">
              Motor CorpusReader — 5 Arquivos Autorizados
            </h2>
            <p className="text-xs text-[#52657A]">
              Origem confinada: <span className="font-mono">/public/assets/aistudio/*.md</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleImport}
            disabled={loading}
            className="inline-flex items-center gap-2 border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Processando UTF-8 e SHA-256...' : 'Importar e processar 5 protocolos autorizados'}
          </button>
        </div>
        {error && <div className="mt-3 border border-[#D3DEE8] bg-[#FFF0D3] p-2.5 text-xs">{error}</div>}
      </section>

      {!corpusReport ? (
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-8 text-center text-xs text-[#52657A]">
          Nenhum protocolo importado ainda nesta sessão. Clique no botão acima para iniciar a leitura integral com verificação SHA-256.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
              <div className="text-[11px] font-medium text-[#52657A]">Cobertura de Bytes (Fase 1)</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-[#25364A]">
                {corpusReport.coverage.coverage_bytes.pct}%
              </div>
              <div className="font-mono text-[10px] text-[#52657A]">
                {corpusReport.coverage.coverage_bytes.numerator.toLocaleString('pt-BR')} /{' '}
                {corpusReport.coverage.coverage_bytes.denominator.toLocaleString('pt-BR')} B
              </div>
            </div>
            <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
              <div className="text-[11px] font-medium text-[#52657A]">Cobertura de Índice (Fase 1)</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-[#25364A]">
                {corpusReport.coverage.coverage_index.pct}%
              </div>
              <div className="font-mono text-[10px] text-[#52657A]">
                {corpusReport.totalRulesIndexed} regras · sem truncamento
              </div>
            </div>
            <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
              <div className="text-[11px] font-medium text-[#52657A]">Cobertura Semântica (Fase 2)</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-[#245784]">
                {corpusReport.coverage.coverage_semantic.pct}%
              </div>
              <div className="font-mono text-[10px] text-[#52657A]">
                {corpusReport.reconciliationReceipt.anchorsVerified}/{corpusReport.reconciliationReceipt.anchorsChecked} âncoras ({corpusReport.coverage.coverage_semantic.numerator}/{corpusReport.coverage.coverage_semantic.denominator} seções)
              </div>
            </div>
            <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
              <div className="text-[11px] font-medium text-[#52657A]">Cobertura de Implementação</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-[#25364A]">
                {corpusReport.coverage.coverage_implementation.pct}%
              </div>
              <div className="font-mono text-[10px] text-[#52657A]">
                {corpusReport.coverage.coverage_implementation.numerator}/{corpusReport.coverage.coverage_implementation.denominator} NCs implementadas
              </div>
            </div>
            <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
              <div className="text-[11px] font-medium text-[#52657A]">Cobertura de Testes</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-[#25364A]">
                {corpusReport.coverage.coverage_test.pct}%
              </div>
              <div className="font-mono text-[10px] text-[#52657A]">
                {corpusReport.coverage.coverage_test.numerator}/{corpusReport.coverage.coverage_test.denominator} NCs testadas
              </div>
            </div>
          </section>

          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
              Recibos Versionados (Fase 1 + Fase 2) e Reconciliação Interdocumental (§06)
            </h3>
            <div className="mb-3 grid grid-cols-1 gap-2 text-xs md:grid-cols-3">
              <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                <div className="text-[11px] text-[#52657A]">Recibo Fase 1 (Determinística)</div>
                <div className="font-mono text-[11px] font-semibold text-[#25364A]">{corpusReport.ingestionReceipt.receiptId}</div>
                <div className="font-mono text-[10px] text-[#52657A]">
                  Hashes §02: {corpusReport.ingestionReceipt.allExpectedHashesMatched ? '5/5 CONFERIDOS' : 'DIVERGÊNCIA'}
                </div>
              </div>
              <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                <div className="text-[11px] text-[#52657A]">Recibo Fase 2 (Reconciliação)</div>
                <div className="font-mono text-[11px] font-semibold text-[#25364A]">{corpusReport.reconciliationReceipt.receiptId}</div>
                <div className="font-mono text-[10px] text-[#52657A]">
                  Revisão semântica integral: {corpusReport.reconciliationReceipt.semanticReviewComplete ? 'SIM' : 'PARCIAL (ancoragem Fase 2; revisão humana < 100%)'}
                </div>
              </div>
              <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                <div className="text-[11px] text-[#52657A]">Snapshot SHA-256 do Corpus</div>
                <div className="font-mono text-[11px] text-[#245784]" title={corpusReport.ingestionReceipt.corpusSnapshotHash}>
                  {corpusReport.ingestionReceipt.corpusSnapshotHash.slice(0, 24)}…
                </div>
                <div className="font-mono text-[10px] text-[#52657A]">
                  Blocos exatos deduplicados: {corpusReport.exactDuplicatesCollapsed}
                </div>
              </div>
            </div>
            {corpusReport.reconciliationReceipt.crossDocReconciliations.length > 0 && (
              <div className="space-y-1.5 text-xs">
                {corpusReport.reconciliationReceipt.crossDocReconciliations.map((item) => (
                  <div key={item.id} className="border border-[#E7EDF2] bg-[#FAFCFE] p-2.5">
                    <span className="font-mono font-semibold text-[#245784]">{item.id}</span>{' '}
                    <span className="font-mono text-[11px] text-[#52657A]">[{item.relation}]</span>{' '}
                    <span className="font-medium text-[#25364A]">{item.sourceDocA} ↔ {item.sourceDocB}:</span>{' '}
                    <span className="text-[#25364A]">{item.details}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
              Inventário Documental, Integridade UTF-8 e Hashes SHA-256 (§02)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Documento</th>
                    <th className="px-2.5 py-2 text-right">Bytes</th>
                    <th className="px-2.5 py-2 text-right">Linhas</th>
                    <th className="px-2.5 py-2 text-right">Seções</th>
                    <th className="px-2.5 py-2 text-right">Fórmulas</th>
                    <th className="px-2.5 py-2 text-right">Semântica (F2)</th>
                    <th className="px-2.5 py-2">§02 Hash</th>
                    <th className="px-2.5 py-2">SHA-256 (prefixo)</th>
                  </tr>
                </thead>
                <tbody>
                  {corpusReport.documents.map((doc) => (
                    <tr key={doc.documentId} className="border-b border-[#E7EDF2] hover:bg-[#F7FAFC]">
                      <td className="px-2.5 py-2 font-medium text-[#25364A]">{doc.fileName}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{doc.byteLength.toLocaleString('pt-BR')}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{doc.lineCount.toLocaleString('pt-BR')}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{doc.sectionsCount}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{doc.formulasCount}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {doc.coverage.coverage_semantic.pct}%
                      </td>
                      <td className="px-2.5 py-2 font-mono">{doc.sha256Matched && doc.encodingUtf8Valid ? 'OK' : 'FALHA'}</td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-[#245784]" title={doc.sha256}>
                        {doc.sha256.slice(0, 16)}…
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
              Registro de Deduplicação Exata (§02.2 — Somente Igualdade SHA-256)
            </h3>
            <p className="mb-3 text-xs text-[#52657A]">{corpusReport.note}</p>
            {corpusReport.deduplications.length === 0 ? (
              <p className="text-xs text-[#52657A]">Nenhum bloco repetido idêntico acima de 180 bytes encontrado entre seções.</p>
            ) : (
              <div className="max-h-56 overflow-y-auto border border-[#E7EDF2]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                      <th className="px-2.5 py-1.5">ID</th>
                      <th className="px-2.5 py-1.5">SHA-256</th>
                      <th className="px-2.5 py-1.5">Ocorrências Originais Preservadas</th>
                      <th className="px-2.5 py-1.5 text-right">Bytes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {corpusReport.deduplications.slice(0, 30).map((d) => (
                      <tr key={d.id} className="border-b border-[#E7EDF2]">
                        <td className="px-2.5 py-1.5 font-mono text-[#245784]">{d.id}</td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px]">{d.sha256.slice(0, 14)}…</td>
                        <td className="px-2.5 py-1.5">
                          {d.duplicateOccurrences.map((o, idx) => (
                            <div key={idx} className="font-mono text-[11px]">
                              {o.fileName} (L{o.lineStart}–L{o.lineEnd}, bytes {o.byteStart}–{o.byteEnd}) — {o.heading}
                            </div>
                          ))}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">{d.byteLength}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#25364A]">
                RuleRegistry — Requisitos Normativos Indexados
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 text-xs"
                >
                  <option value="ALL">Todas as categorias</option>
                  <option value="SATYA_CORE">SATYA_CORE</option>
                  <option value="MISUS_AXIOM">MISUS_AXIOM</option>
                  <option value="MISUS_MATRIX">MISUS_MATRIX</option>
                  <option value="MISUS_DATA">MISUS_DATA</option>
                  <option value="OCDE_JRC">OCDE_JRC</option>
                  <option value="CONITEC">CONITEC</option>
                  <option value="CIPI_TDM_MAPP">CIPI_TDM_MAPP</option>
                  <option value="LOGIC_MATH">LOGIC_MATH</option>
                </select>
                <input
                  type="text"
                  placeholder="Filtrar termo, código ou regra..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleFilterRules}
                  className="inline-flex items-center gap-1 border border-[#245784] bg-[#245784] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Search className="h-3.5 w-3.5" /> Filtrar
                </button>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto border border-[#E7EDF2]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-1.5">Regra</th>
                    <th className="px-2.5 py-1.5">Classe</th>
                    <th className="px-2.5 py-1.5">Origem / Seção</th>
                    <th className="px-2.5 py-1.5">Trecho Normativo</th>
                  </tr>
                </thead>
                <tbody>
                  {rulesToDisplay.map((r) => (
                    <tr key={r.ruleId} className="border-b border-[#E7EDF2]">
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[#245784]">
                        {r.ruleId}
                        <div className="text-[10px] text-[#52657A]">{r.category}</div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px]">{r.contentClass}</td>
                      <td className="px-2.5 py-1.5">
                        <div className="font-medium">{r.sectionTitle}</div>
                        <div className="font-mono text-[10px] text-[#52657A]">
                          {r.sourceFileName} · L{r.lineStart}
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5 text-[#25364A]">{r.normativeText}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

/* ========================= 4. FONTES ========================= */
export const FontesPage: React.FC = () => {
  const [records, setRecords] = useState<AccessRecord[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPayload, setLastPayload] = useState<{ sourceId: string; payload: unknown } | null>(null);

  useEffect(() => {
    void misusApi
      .getSourceRecords()
      .then((res) => setRecords(res.records))
      .catch(() => {});
  }, []);

  const handleResolve = async (sourceId: string) => {
    setLoadingId(sourceId);
    setErrorMsg(null);
    try {
      const res = await misusApi.resolveSource(sourceId);
      setRecords((prev) => [res.record, ...prev]);
      setLastPayload({ sourceId, payload: res.samplePayload });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao consultar fonte.');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Fontes de Dados Candidatas do SUS e Prioridade Real (§06, §20.1)"
        purpose="Lista fontes candidatas do SUS e permite testar conectores públicos oficiais (IBGE, SIDRA, SICONFI, DEMAS) estritamente sob solicitação do usuário, gerando ACCESS_RECORD auditável."
        howToUse={[
          'Clique em Consultar agora em uma fonte pública com API oficial para registrar um ACCESS_RECORD real com SHA-256.',
          'Fontes restritas (RNDS, HÓRUS, Conecta gov.br) retornam política de não pactuação sem jamais simular acesso real.',
        ]}
        expectedOutput="Registro ACCESS_RECORD auditável com código HTTP, SHA-256 do payload e estado de acesso real."
        caution="Proteção SSRF ativa no backend: apenas domínios HTTPS oficiais da allowlist são consultáveis. Nenhuma consulta ocorre automaticamente."
      />

      {errorMsg && (
        <div className="border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
          {errorMsg}
        </div>
      )}

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <h2 className="mb-3 font-display text-base font-semibold text-[#25364A]">
          Catálogo de Fontes Candidatas ({CANDIDATE_SUS_SOURCES.length} fontes — Não pactuadas)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                <th className="px-2.5 py-2">Fonte</th>
                <th className="px-2.5 py-2">Instituição</th>
                <th className="px-2.5 py-2">Tipo de Acesso</th>
                <th className="px-2.5 py-2">Finalidade MISUS</th>
                <th className="px-2.5 py-2 text-right">Ação Explícita</th>
              </tr>
            </thead>
            <tbody>
              {CANDIDATE_SUS_SOURCES.map((s) => (
                <tr key={s.id} className="border-b border-[#E7EDF2] hover:bg-[#F7FAFC]">
                  <td className="px-2.5 py-2 font-medium text-[#25364A]">
                    <div>{s.name}</div>
                    <div className="font-mono text-[10px] text-[#52657A]">{s.domain}</div>
                  </td>
                  <td className="px-2.5 py-2">{s.institution}</td>
                  <td className="px-2.5 py-2 font-mono text-[11px]">
                    {s.accessType} · {s.status}
                  </td>
                  <td className="px-2.5 py-2 text-[#52657A]">{s.description}</td>
                  <td className="px-2.5 py-2 text-right">
                    <button
                      type="button"
                      disabled={loadingId === s.id}
                      onClick={() => handleResolve(s.id)}
                      className="inline-flex items-center gap-1 whitespace-nowrap border border-[#D3DEE8] bg-[#DCEBFA] px-2.5 py-1.5 text-xs font-semibold text-[#25364A] hover:bg-[#cbe0f7] disabled:opacity-60"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {loadingId === s.id ? 'Consultando...' : s.liveConnectorSupported ? 'Consultar API' : 'Registrar status'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {records.length === 0 ? (
        <HonestEmptyState
          title="Nenhum ACCESS_RECORD registrado nesta sessão"
          description="O protótipo nunca dispara requisições externas automaticamente ao carregar a página. Selecione uma fonte na tabela acima para registrar uma tentativa real ou política de não pactuação."
          reason="0 consultas externas realizadas · ZERO autoexecução"
        />
      ) : (
        <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
          <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
            Livro de Acessos (ACCESS_RECORD — Sessão Atual: {records.length})
          </h3>
          <div className="space-y-2">
            {records.map((rec) => (
              <div key={rec.accessId} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                  <span className="font-semibold text-[#245784]">{rec.accessId} · {rec.sourceName}</span>
                  <span>{rec.accessLevel} · HTTP {rec.httpStatus ?? 'N/A'}</span>
                </div>
                <p className="mt-1 text-[#25364A]">{rec.notes}</p>
                {rec.sha256 && (
                  <div className="mt-1 font-mono text-[11px] text-[#52657A]">
                    SHA-256: {rec.sha256} · {rec.byteLength} bytes
                  </div>
                )}
              </div>
            ))}
          </div>
          {lastPayload && lastPayload.payload !== null && (
            <pre className="mt-3 max-h-48 overflow-auto border border-[#D3DEE8] bg-[#F7FAFC] p-3 font-mono text-[11px] text-[#25364A]">
              {JSON.stringify(lastPayload.payload, null, 2)}
            </pre>
          )}
        </section>
      )}
    </div>
  );
};

/* ========================= 5. BASE DE DADOS ========================= */
export const BaseDadosPage: React.FC = () => {
  const [selectedLayer, setSelectedLayer] = useState<DataLayer>('ANALYSIS_READY');
  const [layers, setLayers] = useState<Record<DataLayer, MISUSDataCell[]> | null>(null);
  const [quarantine, setQuarantine] = useState<Array<{ cell: Partial<MISUSDataCell>; reason: string; timestamp: string }>>([]);
  const [seed, setSeed] = useState(20260401);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStore = async () => {
    try {
      const res = await misusApi.getDataCells();
      setLayers(res.layers);
      setQuarantine(res.quarantine);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao ler repositório bitemporal.');
    }
  };

  useEffect(() => {
    void loadStore();
  }, []);

  const handleGenerateSynthetic = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await misusApi.generateSynthetic({
        territory: 'Região Piloto MISUS',
        period: '2026-Q1',
        seed,
        method: 'PARAMETRIC_MONTE_CARLO',
      });
      await loadStore();
      setSelectedLayer('ANALYSIS_READY');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar lote sintético.');
    } finally {
      setLoading(false);
    }
  };

  const currentCells = layers ? layers[selectedLayer] : [];

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Engenharia MISUS–DATA (ED01–ED16, 6 Camadas e Rotinas TR01–TR13)"
        purpose="Gerencia o ciclo bitemporal RAW → CLEANED → HARMONIZED → TRANSFORMED → ANALYSIS_READY → RESULT com quarentena de validação e ProvenanceTooltip de 24 campos em toda célula."
        howToUse={[
          'Clique em Gerar lote sintético controlado (UNECE/ONS) ou execute uma análise para popular as camadas.',
          'Alterne entre as 6 camadas para auditar valid_from, system_from, estado epistêmico e proveniência.',
        ]}
        expectedOutput="Células estratificadas por camada com histórico bitemporal e ProvenanceTooltip completo de 24 campos."
        caution="A camada RAW nunca é sobrescrita por imputação ou transformação (TR10). Células inválidas são retidas em Quarentena."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#25364A]">
              Repositório Bitemporal de 6 Camadas e Quarentena
            </h2>
            <p className="text-xs text-[#52657A]">
              Esquema universal <span className="font-mono">MISUSDataCell</span> validado em tempo de execução (ED04).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 20260401)}
              aria-label="Semente do gerador sintético"
              className="w-28 border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1.5 font-mono text-xs tabular-nums"
            />
            <button
              type="button"
              onClick={handleGenerateSynthetic}
              disabled={loading}
              className="inline-flex items-center gap-1.5 whitespace-nowrap border border-[#245784] bg-[#245784] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1c466b]"
            >
              <Database className="h-3.5 w-3.5" />
              {loading ? 'Gerando...' : 'Gerar lote sintético (UNECE/ONS)'}
            </button>
            <button
              type="button"
              onClick={loadStore}
              className="whitespace-nowrap border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 text-xs font-semibold text-[#25364A] hover:bg-[#E7EDF2]"
            >
              Atualizar camadas
            </button>
          </div>
        </div>
        {errorMsg && (
          <div className="mt-3 border border-[#D97706] bg-[#FFF0D3] p-2.5 text-xs font-medium text-[#9A3412]">
            {errorMsg}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-1.5 border-b border-[#E7EDF2] pb-3">
          {DATA_LAYERS.map((layer) => (
            <button
              key={layer}
              type="button"
              onClick={() => setSelectedLayer(layer)}
              className={`border px-3 py-1 font-mono text-xs font-medium ${
                selectedLayer === layer
                  ? 'border-[#245784] bg-[#DCEBFA] text-[#25364A]'
                  : 'border-[#D3DEE8] bg-[#FFFFFF] text-[#52657A] hover:bg-[#F7FAFC]'
              }`}
            >
              {layer} ({layers ? layers[layer].length : 0})
            </button>
          ))}
        </div>

        {currentCells.length === 0 ? (
          <div className="mt-4">
            <HonestEmptyState
              title={`Camada ${selectedLayer} vazia no momento`}
              description="Nenhuma célula foi ingerida ou promovida para esta camada nesta sessão. Gere um lote sintético controlado (UNECE/ONS) ou execute uma análise guiada."
              reason={`Camada=${selectedLayer} · 0 células armazenadas`}
              actionLabel="Gerar lote sintético (UNECE/ONS)"
              onAction={handleGenerateSynthetic}
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                  <th className="px-2 py-2">Matriz</th>
                  <th className="px-2 py-2">Variável</th>
                  <th className="px-2 py-2 text-right">Valor</th>
                  <th className="px-2 py-2">Estado Epistêmico</th>
                  <th className="px-2 py-2">Bitemporal (valid / system)</th>
                  <th className="px-2 py-2">Proveniência (Clique/Foco)</th>
                </tr>
              </thead>
              <tbody>
                {currentCells.slice(0, 40).map((c) => (
                  <tr key={c.cell_id} className="border-b border-[#E7EDF2] hover:bg-[#F7FAFC]">
                    <td className="px-2 py-2 font-mono font-semibold text-[#245784]">{c.matrix_id}</td>
                    <td className="px-2 py-2">
                      <div className="font-medium text-[#25364A]">{c.variable_name}</div>
                      <div className="font-mono text-[10px] text-[#52657A]">{c.territory} · {c.period}</div>
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums">
                      {c.value ?? '⊥'} <span className="font-normal text-[#52657A]">{c.unit}</span>
                    </td>
                    <td className="px-2 py-2 font-mono text-[11px]">{c.epistemic_state}</td>
                    <td className="px-2 py-2 font-mono text-[10px] text-[#52657A]">
                      v: {c.valid_from}
                      <br />
                      s: {c.system_from.slice(0, 19)}
                    </td>
                    <td className="px-2 py-2">
                      <ProvenanceTooltip provenance={c.provenance} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {quarantine.length > 0 && (
          <div className="mt-4 border border-[#D3DEE8] bg-[#FFF0D3] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#25364A]">
              <AlertTriangle className="h-4 w-4" /> Quarentena ED04 ({quarantine.length} registros retidos)
            </div>
            {quarantine.slice(0, 5).map((q, i) => (
              <div key={i} className="mt-1 font-mono text-[11px]">
                {q.reason}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
            16 Componentes de Engenharia de Dados (ED01–ED16)
          </h3>
          <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
            {DATA_COMPONENTS_ED.map((ed) => (
              <div key={ed.id} className="border-b border-[#E7EDF2] pb-1.5">
                <span className="font-mono font-semibold text-[#245784]">{ed.id} · {ed.name}:</span>{' '}
                <span>{ed.description}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <h3 className="mb-2 font-display text-sm font-semibold text-[#25364A]">
            13 Rotinas de Transformação e Qualidade (TR01–TR13)
          </h3>
          <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
            {TRANSFORMATION_ROUTINES_TR.map((tr) => (
              <div key={tr.id} className="border-b border-[#E7EDF2] pb-1.5">
                <span className="font-mono font-semibold text-[#245784]">{tr.id} · {tr.name}:</span>{' '}
                <span>{tr.rule}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
