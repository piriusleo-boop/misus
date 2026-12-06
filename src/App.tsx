/**
 * MISUS — Main Application Shell (MISUS-AUTO-DATA-1.0 §02, §10, §13 + P00–P20)
 *
 * Implements:
 * - Simplified 5-item primary navigation: Início, Nova análise, Resultados, Dados e fontes, Histórico e auditoria
 * - Collapsible "Módulos avançados" drawer preserving all 18 specialized/legacy views without clutter
 * - Direct 3-choice guided "Analisar o SUS" workflow on Início and Nova análise
 * - Strictly ZERO auto-execution on load (read-only status fetch only)
 * - Permanent SUS institutional disclaimer and SATYA governance header
 */
import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GitMerge,
  Globe,
  Grid3X3,
  History,
  Home,
  Layers,
  Menu,
  Play,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Table2,
  X,
} from 'lucide-react';
import type {
  AnalysisTaskRecord,
  CorpusReadReport,
  TokenBudgetState,
} from '../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../shared/contracts/misus.ts';
import { misusApi, type HealthResponse } from './lib/api.ts';
import {
  AnalisarSusWorkspace,
  DadosEFontesPage,
  ResultadosUnificadosPage,
} from './pages/AutoWorkspacePages.tsx';
import {
  BaseDadosPage,
  FontesPage,
  NovaAnalisePage,
  ProtocolosPage,
  type NavSectionId,
} from './pages/CoreWorkspacePages.tsx';
import {
  CenariosPage,
  CruzamentosPage,
  MatrizesPage,
  MetamatrizPage,
  PerfisPage,
} from './pages/MatrixAndMetaPages.tsx';
import {
  AuditoriaPage,
  ConfiguracoesPage,
  EvidenciasPage,
  GuiaPage,
  IndicadoresPage,
  InstituicoesPage,
  MetodosPage,
  RelatoriosPage,
} from './pages/ScienceAndAuditPages.tsx';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'PRINCIPAL' | 'METAMATRIZ' | 'CIENTÍFICO' | 'GOVERNANÇA';
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Início', icon: Home, group: 'PRINCIPAL' },
  { id: 'nova-analise', label: 'Nova análise', icon: Play, group: 'PRINCIPAL' },
  { id: 'resultados', label: 'Resultados', icon: ClipboardList, group: 'PRINCIPAL' },
  { id: 'dados-fontes', label: 'Dados e fontes', icon: Globe, group: 'PRINCIPAL' },
  { id: 'historico-auditoria', label: 'Histórico e auditoria', icon: History, group: 'PRINCIPAL' },
];

const ADVANCED_NAV_ITEMS: NavItem[] = [
  { id: 'protocolos', label: 'Protocolos (5 arquivos)', icon: FileText, group: 'GOVERNANÇA' },
  { id: 'base-dados', label: 'Base bitemporal (6 camadas)', icon: Database, group: 'GOVERNANÇA' },
  { id: 'fontes', label: 'Fontes candidatas (legado)', icon: Globe, group: 'GOVERNANÇA' },
  { id: 'matrizes', label: 'Matrizes MI01–MI20', icon: Table2, group: 'METAMATRIZ' },
  { id: 'perfis', label: 'Perfis MIS-01–MIS-16', icon: Layers, group: 'METAMATRIZ' },
  { id: 'metamatriz', label: 'Metamatriz 20×20', icon: Grid3X3, group: 'METAMATRIZ' },
  { id: 'cruzamentos', label: 'Cruzamentos', icon: GitMerge, group: 'METAMATRIZ' },
  { id: 'cenarios', label: 'Cenários A–G', icon: Activity, group: 'METAMATRIZ' },
  { id: 'indicadores', label: 'Indicadores OCDE', icon: BarChart3, group: 'CIENTÍFICO' },
  { id: 'metodos', label: 'Métodos e fórmulas', icon: Calculator, group: 'CIENTÍFICO' },
  { id: 'evidencias', label: 'Evidências e F23', icon: FileCheck2, group: 'CIENTÍFICO' },
  { id: 'instituicoes', label: 'Instituições (25 candidatas)', icon: Building2, group: 'GOVERNANÇA' },
  { id: 'auditoria', label: 'Auditoria SATYA A–L', icon: ShieldCheck, group: 'GOVERNANÇA' },
  { id: 'relatorios', label: 'Relatórios ED16', icon: FileSpreadsheet, group: 'GOVERNANÇA' },
  { id: 'configuracoes', label: 'Configurações e tokens', icon: Settings, group: 'GOVERNANÇA' },
  { id: 'guia', label: 'Guia de utilização', icon: BookOpen, group: 'GOVERNANÇA' },
];

const ALL_NAV_ITEMS: NavItem[] = [...PRIMARY_NAV_ITEMS, ...ADVANCED_NAV_ITEMS];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSectionId>('inicio');
  const [selectedMatrixId, setSelectedMatrixId] = useState('MI01');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showLegacyWizard, setShowLegacyWizard] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Strictly read-only initial status state (ZERO automatic analyses/queries on mount — AUTO-01!)
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [corpusReport, setCorpusReport] = useState<CorpusReadReport | null>(null);
  const [tasks, setTasks] = useState<AnalysisTaskRecord[]>([]);
  const [usage, setUsage] = useState<TokenBudgetState | null>(null);

  const refreshReadOnlyState = async () => {
    try {
      const [h, proto, tList, u] = await Promise.all([
        misusApi.getHealth(),
        misusApi.getProtocolsStatus(),
        misusApi.listTasks(),
        misusApi.getUsage(),
      ]);
      setHealth(h);
      if (proto.imported && proto.report) {
        setCorpusReport(proto.report);
      }
      setTasks(tList.tasks);
      setUsage(u);
    } catch {
      // Keep shell responsive during transient restart
    }
  };

  useEffect(() => {
    void refreshReadOnlyState();
  }, []);

  const selectedTask =
    (selectedTaskId ? tasks.find((t) => t.taskId === selectedTaskId) : null) ?? tasks[0] ?? null;

  const handleSelectNav = (id: NavSectionId) => {
    setActiveNav(id);
    if (ADVANCED_NAV_ITEMS.some((item) => item.id === id)) {
      setAdvancedOpen(true);
    }
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenMatrix = (matrixId: string) => {
    setSelectedMatrixId(matrixId);
    setActiveNav('matrizes');
    setAdvancedOpen(true);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleTaskCreated = (task: AnalysisTaskRecord) => {
    setTasks((prev) => [task, ...prev.filter((t) => t.taskId !== task.taskId)]);
    setSelectedTaskId(task.taskId);
    setActiveNav('resultados');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
    void misusApi.getUsage().then(setUsage).catch(() => {});
  };

  const handleNavigateModule = (moduleKey: string) => {
    const valid = ALL_NAV_ITEMS.find((n) => n.id === moduleKey);
    if (valid) {
      handleSelectNav(valid.id);
    }
  };

  const activeItem = ALL_NAV_ITEMS.find((n) => n.id === activeNav) ?? PRIMARY_NAV_ITEMS[0];

  const renderNavList = () => (
    <nav aria-label="Navegação principal MISUS" className="space-y-4 p-3">
      {/* 5 Primary Top-Level Items */}
      <div>
        <div className="mb-1.5 px-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52657A]">
          FLUXO PRINCIPAL
        </div>
        <ul className="space-y-1">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    isActive
                      ? 'border border-[#245784] bg-[#DCEBFA] font-semibold text-[#25364A]'
                      : 'border border-transparent text-[#25364A] hover:bg-[#E7EDF2]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-[#245784]" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'resultados' && tasks.length > 0 && (
                    <span className="font-mono text-[10px] tabular-nums text-[#245784]">{tasks.length}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Collapsible Advanced Modules (Retaining 100% of Legacy Views) */}
      <div className="border-t border-[#E7EDF2] pt-3">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between px-2 py-1.5 text-left font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52657A] hover:bg-[#F7FAFC]"
        >
          <span>Módulos avançados ({ADVANCED_NAV_ITEMS.length})</span>
          {advancedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>

        {advancedOpen && (
          <ul className="mt-1.5 space-y-0.5">
            {ADVANCED_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      isActive
                        ? 'border border-[#245784] bg-[#DCEBFA] font-semibold text-[#25364A]'
                        : 'border border-transparent text-[#52657A] hover:bg-[#E7EDF2] hover:text-[#25364A]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#245784]" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F7FAFC] text-[#25364A]">
      {/* Institutional Header (§19.2) */}
      <header className="sticky top-0 z-30 border-b border-[#D3DEE8] bg-[#FFFFFF] no-print">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Abrir ou fechar menu de navegação"
              className="border border-[#D3DEE8] bg-[#F7FAFC] p-1.5 text-[#25364A] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div>
              <div className="font-display text-sm font-bold tracking-tight text-[#25364A] sm:text-base">
                MISUS — Protótipo
              </div>
              <div className="text-[11px] text-[#52657A]">
                Matriz Institucional do SUS · {activeItem.label}
              </div>
            </div>
          </div>

          {/* Clean typographic governance strip (zero-pill discipline) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-[#25364A]">
            <span className="font-semibold text-[#166534]">SATYA ATIVO</span>
            <span className="text-[#D3DEE8]" aria-hidden="true">·</span>
            <span className="font-semibold text-[#245784]">release_global=false</span>
            <span className="hidden text-[#D3DEE8] sm:inline" aria-hidden="true">·</span>
            <span className="hidden sm:inline">
              Origem: {selectedTask ? selectedTask.dataNature : 'AGUARDANDO COMANDO'}
            </span>
            <span className="hidden text-[#D3DEE8] md:inline" aria-hidden="true">·</span>
            <span className="hidden md:inline">
              Protocolos: {corpusReport ? `${corpusReport.totalFiles}/5` : '0/5'}
            </span>
            <span className="hidden text-[#D3DEE8] xl:inline" aria-hidden="true">·</span>
            <span className="hidden xl:inline">
              IA: {usage?.demoModeActive ? 'DETERMINÍSTICO (sem Gemini)' : usage?.policy.model ?? 'gemini-4-hydrogen'}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 overflow-y-auto border-r border-[#D3DEE8] bg-[#FFFFFF] shadow-lg">
            <div className="flex items-center justify-between border-b border-[#D3DEE8] px-4 py-3">
              <span className="font-display text-sm font-bold text-[#25364A]">Navegação MISUS</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="border border-[#D3DEE8] p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavList()}
          </div>
          <div
            className="flex-1 bg-[#25364A]/25"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Workspace Canvas */}
      <div className="mx-auto flex max-w-[1600px]">
        <aside className="hidden w-60 shrink-0 border-r border-[#D3DEE8] bg-[#FFFFFF] lg:block no-print">
          <div className="sticky top-[57px] max-h-[calc(100vh-57px)] overflow-y-auto">
            {renderNavList()}
          </div>
        </aside>

        <main className="min-w-0 w-full flex-1 overflow-x-clip p-4 lg:p-6">
          {/* Permanent SUS Institutional Disclaimer */}
          <div
            role="note"
            aria-label="Aviso institucional permanente do SUS"
            data-testid="permanent-sus-disclaimer"
            className="mb-4 flex items-start gap-2.5 border border-[#D3DEE8] bg-[#FFF0D3] px-3.5 py-2.5 text-xs text-[#25364A]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#25364A]" aria-hidden="true" />
            <div className="min-w-0 flex-1 leading-snug">
              <strong className="font-semibold">Aviso institucional permanente (SUS):</strong>{' '}
              <span>{MANDATORY_SUS_DISCLAIMER}</span>{' '}
              <span className="font-mono text-[11px] text-[#52657A]">
                · SATYA ativo · release_global=false · origem atual:{' '}
                {selectedTask ? selectedTask.dataNature : 'SEM ANÁLISE ATIVA'}
              </span>
            </div>
          </div>

          {/* 1. INÍCIO — Direct 3-choice workflow + Honest Status Strip */}
          {activeNav === 'inicio' && (
            <div className="space-y-5">
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
                  <div className="text-[11px] text-[#52657A]">Tarefas executadas nesta sessão</div>
                  <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#25364A]">
                    {tasks.length}
                  </div>
                  <div className="text-[11px] text-[#52657A]">
                    {tasks.length === 0 ? 'Zero autoexecução ativa' : `Última: ${tasks[0].taskId}`}
                  </div>
                </div>
                <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
                  <div className="text-[11px] text-[#52657A]">Base territorial oficial</div>
                  <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#245784]">
                    BR · 5R · 27 UFs
                  </div>
                  <div className="text-[11px] text-[#52657A]">+ sincronização IBGE 5.570 municípios</div>
                </div>
                <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
                  <div className="text-[11px] text-[#52657A]">Governança SATYA</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#166534]">
                    {health?.satyaActive ? 'ATIVO' : 'VERIFICANDO'}
                  </div>
                  <div className="text-[11px] text-[#52657A]">Fail-closed · release_global=false</div>
                </div>
                <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-3.5">
                  <div className="text-[11px] text-[#52657A]">Protocolos normativos</div>
                  <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#25364A]">
                    {corpusReport ? `${corpusReport.totalFiles}/5` : '0/5'}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectNav('protocolos')}
                    className="mt-0.5 text-[11px] font-medium text-[#245784] underline"
                  >
                    Inspecionar / importar corpus
                  </button>
                </div>
              </section>

              <AnalisarSusWorkspace
                compact
                onTaskCreated={handleTaskCreated}
                onSyncCompleted={() => void refreshReadOnlyState()}
              />

              {tasks.length > 0 && (
                <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-[#25364A]">
                      Análises recentes desta sessão
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('resultados')}
                      className="text-xs font-medium text-[#245784] underline"
                    >
                      Ver resultados completos
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {tasks.slice(0, 4).map((t) => (
                      <button
                        key={t.taskId}
                        type="button"
                        onClick={() => {
                          setSelectedTaskId(t.taskId);
                          setActiveNav('resultados');
                        }}
                        className="flex w-full flex-wrap items-center justify-between gap-2 border border-[#E7EDF2] bg-[#F7FAFC] px-3 py-2 text-left text-xs hover:bg-[#DCEBFA]/40"
                      >
                        <span className="font-semibold text-[#25364A]">
                          {t.taskId} — {t.territory} ({t.period}) · {t.profileId}
                        </span>
                        <span className="font-mono text-[11px] text-[#245784]">
                          {t.dataNature} · Gate {t.satyaReport.gateProduct}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 2. NOVA ANÁLISE — Simplified 3-choice default + toggle to full legacy E01–E12 form */}
          {activeNav === 'nova-analise' && (
            <div className="space-y-4">
              {showLegacyWizard ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border border-[#D3DEE8] bg-[#FFFFFF] px-4 py-2.5 text-xs">
                    <span className="font-semibold text-[#25364A]">
                      Modo formulário técnico completo (E01–E12 legado)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowLegacyWizard(false)}
                      className="border border-[#245784] bg-[#DCEBFA] px-2.5 py-1 font-medium text-[#25364A]"
                    >
                      Voltar ao fluxo guiado em 3 escolhas
                    </button>
                  </div>
                  <NovaAnalisePage
                    onTaskCreated={handleTaskCreated}
                    latestTask={selectedTask}
                    onNavigate={handleSelectNav}
                  />
                </div>
              ) : (
                <AnalisarSusWorkspace
                  onTaskCreated={handleTaskCreated}
                  onSyncCompleted={() => void refreshReadOnlyState()}
                  onOpenLegacyForm={() => setShowLegacyWizard(true)}
                />
              )}
            </div>
          )}

          {/* 3. RESULTADOS — Unified Coverage + Provenance + Scenarios + ED16 Exports */}
          {activeNav === 'resultados' && (
            <ResultadosUnificadosPage
              tasks={tasks}
              selectedTask={selectedTask}
              onSelectTask={(t) => setSelectedTaskId(t.taskId)}
              onGoNewAnalysis={() => setActiveNav('nova-analise')}
              onNavigateModule={handleNavigateModule}
            />
          )}

          {/* 4. DADOS E FONTES — Dataset-Level Catalog + Controlled Sync + Watermarks */}
          {activeNav === 'dados-fontes' && (
            <DadosEFontesPage onNavigateModule={handleNavigateModule} />
          )}

          {/* 5. HISTÓRICO E AUDITORIA — Session History + Full SATYA Audit */}
          {activeNav === 'historico-auditoria' && (
            <div className="space-y-5">
              <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#25364A]">
                      Histórico de Tarefas e Trilhas Auditáveis
                    </h2>
                    <p className="text-xs text-[#52657A]">
                      Selecione qualquer tarefa para inspecionar resultados, ou abra os dossiês ED16 e protocolos SHA-256.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectNav('relatorios')}
                      className="border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 text-xs font-medium text-[#245784] hover:bg-[#DCEBFA]"
                    >
                      Relatórios ED16
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('protocolos')}
                      className="border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 text-xs font-medium text-[#245784] hover:bg-[#DCEBFA]"
                    >
                      Protocolos (5 arquivos)
                    </button>
                  </div>
                </div>
                {tasks.length === 0 ? (
                  <p className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs text-[#52657A]">
                    Nenhuma análise executada nesta sessão (zero autoexecução). Execute uma análise em Início ou Nova análise.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                          <th className="px-2.5 py-2">Tarefa</th>
                          <th className="px-2.5 py-2">Território</th>
                          <th className="px-2.5 py-2">Período</th>
                          <th className="px-2.5 py-2">Origem</th>
                          <th className="px-2.5 py-2">Gate F22</th>
                          <th className="px-2.5 py-2">Ação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tasks.map((t) => (
                          <tr key={t.taskId} className="border-b border-[#E7EDF2]">
                            <td className="px-2.5 py-2 font-mono font-semibold text-[#245784]">{t.taskId}</td>
                            <td className="px-2.5 py-2">{t.territory}</td>
                            <td className="px-2.5 py-2 font-mono">{t.period}</td>
                            <td className="px-2.5 py-2 font-mono">{t.dataNature}</td>
                            <td className="px-2.5 py-2 font-mono">{t.satyaReport.gateProduct}</td>
                            <td className="px-2.5 py-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTaskId(t.taskId);
                                  setActiveNav('resultados');
                                }}
                                className="border border-[#245784] bg-[#DCEBFA] px-2 py-0.5 text-[11px] font-semibold text-[#25364A]"
                              >
                                Abrir resultado
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <AuditoriaPage latestTask={selectedTask} onSuiteCompleted={() => void refreshReadOnlyState()} />
            </div>
          )}

          {/* ADVANCED / LEGACY MODULES (100% Preserved) */}
          {activeNav === 'protocolos' && (
            <ProtocolosPage
              corpusReport={corpusReport}
              onCorpusLoaded={(rep) => {
                setCorpusReport(rep);
                void misusApi.getHealth().then(setHealth).catch(() => {});
              }}
            />
          )}
          {activeNav === 'fontes' && <FontesPage />}
          {activeNav === 'base-dados' && <BaseDadosPage />}
          {activeNav === 'matrizes' && (
            <MatrizesPage latestTask={selectedTask} initialMatrixId={selectedMatrixId} />
          )}
          {activeNav === 'perfis' && <PerfisPage onOpenMatrix={handleOpenMatrix} />}
          {activeNav === 'metamatriz' && <MetamatrizPage />}
          {activeNav === 'cruzamentos' && <CruzamentosPage />}
          {activeNav === 'cenarios' && <CenariosPage latestTask={selectedTask} />}
          {activeNav === 'indicadores' && <IndicadoresPage />}
          {activeNav === 'metodos' && <MetodosPage />}
          {activeNav === 'evidencias' && (
            <EvidenciasPage latestTask={selectedTask} onTaskUpdated={() => void refreshReadOnlyState()} />
          )}
          {activeNav === 'instituicoes' && <InstituicoesPage />}
          {activeNav === 'auditoria' && (
            <AuditoriaPage latestTask={selectedTask} onSuiteCompleted={() => void refreshReadOnlyState()} />
          )}
          {activeNav === 'relatorios' && <RelatoriosPage tasks={tasks} />}
          {activeNav === 'configuracoes' && (
            <ConfiguracoesPage usage={usage} onUsageUpdated={setUsage} />
          )}
          {activeNav === 'guia' && <GuiaPage />}
        </main>
      </div>
    </div>
  );
}
