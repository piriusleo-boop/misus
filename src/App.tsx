/**
 * MISUS — Main Application Shell
 * Strictly enforces §19 Light Soft Institutional Palette, Institutional Header (§19.2),
 * all 18 wired menu views, responsive mobile drawer, and ZERO auto-execution on load.
 */
import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GitMerge,
  Globe,
  Grid3X3,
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
  BaseDadosPage,
  FontesPage,
  InicioPage,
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
  group: 'OPERACIONAL' | 'METAMATRIZ' | 'CIENTÍFICO' | 'GOVERNANÇA';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Início', icon: Home, group: 'OPERACIONAL' },
  { id: 'nova-analise', label: 'Nova análise', icon: Play, group: 'OPERACIONAL' },
  { id: 'protocolos', label: 'Protocolos', icon: FileText, group: 'OPERACIONAL' },
  { id: 'fontes', label: 'Fontes', icon: Globe, group: 'OPERACIONAL' },
  { id: 'base-dados', label: 'Base de dados', icon: Database, group: 'OPERACIONAL' },
  { id: 'matrizes', label: 'Matrizes MI01–MI20', icon: Table2, group: 'METAMATRIZ' },
  { id: 'perfis', label: 'Perfis MIS-01–MIS-16', icon: Layers, group: 'METAMATRIZ' },
  { id: 'metamatriz', label: 'Metamatriz 20×20', icon: Grid3X3, group: 'METAMATRIZ' },
  { id: 'cruzamentos', label: 'Cruzamentos', icon: GitMerge, group: 'METAMATRIZ' },
  { id: 'cenarios', label: 'Cenários A–G', icon: Activity, group: 'METAMATRIZ' },
  { id: 'indicadores', label: 'Indicadores OCDE', icon: BarChart3, group: 'CIENTÍFICO' },
  { id: 'metodos', label: 'Métodos e fórmulas', icon: Calculator, group: 'CIENTÍFICO' },
  { id: 'evidencias', label: 'Evidências e F23', icon: FileCheck2, group: 'CIENTÍFICO' },
  { id: 'instituicoes', label: 'Instituições', icon: Building2, group: 'GOVERNANÇA' },
  { id: 'auditoria', label: 'Auditoria SATYA', icon: ShieldCheck, group: 'GOVERNANÇA' },
  { id: 'relatorios', label: 'Relatórios', icon: FileSpreadsheet, group: 'GOVERNANÇA' },
  { id: 'configuracoes', label: 'Configurações', icon: Settings, group: 'GOVERNANÇA' },
  { id: 'guia', label: 'Guia de utilização', icon: BookOpen, group: 'GOVERNANÇA' },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSectionId>('inicio');
  const [selectedMatrixId, setSelectedMatrixId] = useState('MI01');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Strictly read-only initial status state (ZERO automatic analyses/queries on mount!)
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
      // keep shell responsive even during transient server restart
    }
  };

  useEffect(() => {
    void refreshReadOnlyState();
  }, []);

  const latestTask = tasks[0] ?? null;

  const handleSelectNav = (id: NavSectionId) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const handleOpenMatrix = (matrixId: string) => {
    setSelectedMatrixId(matrixId);
    setActiveNav('matrizes');
  };

  const handleTaskCreated = (task: AnalysisTaskRecord) => {
    setTasks((prev) => [task, ...prev.filter((t) => t.taskId !== task.taskId)]);
    void misusApi.getUsage().then(setUsage).catch(() => {});
  };

  const activeItem = NAV_ITEMS.find((n) => n.id === activeNav) ?? NAV_ITEMS[0];
  const groups: NavItem['group'][] = ['OPERACIONAL', 'METAMATRIZ', 'CIENTÍFICO', 'GOVERNANÇA'];

  const renderNavList = () => (
    <nav aria-label="Navegação principal MISUS" className="space-y-4 p-3">
      {groups.map((grp) => (
        <div key={grp}>
          <div className="mb-1 px-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52657A]">
            {grp}
          </div>
          <ul className="space-y-0.5">
            {NAV_ITEMS.filter((item) => item.group === grp).map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      isActive
                        ? 'border border-[#245784] bg-[#DCEBFA] font-semibold text-[#25364A]'
                        : 'border border-transparent text-[#25364A] hover:bg-[#E7EDF2]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[#245784]" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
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
                Matriz Institucional do Sistema Único de Saúde · {activeItem.label}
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
              Modo: {latestTask ? latestTask.dataNature : 'AGUARDANDO COMANDO'}
            </span>
            <span className="hidden text-[#D3DEE8] md:inline" aria-hidden="true">·</span>
            <span className="hidden md:inline">
              Protocolos: {corpusReport ? `${corpusReport.totalFiles}/5` : '0/5'}
            </span>
            <span className="hidden text-[#D3DEE8] xl:inline" aria-hidden="true">·</span>
            <span className="hidden xl:inline">
              Modelo: {usage?.demoModeActive ? 'DEMO (sem Gemini)' : usage?.policy.model ?? 'gemini-4-hydrogen'}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 overflow-y-auto border-r border-[#D3DEE8] bg-[#FFFFFF] shadow-lg">
            <div className="flex items-center justify-between border-b border-[#D3DEE8] px-4 py-3">
              <span className="font-display text-sm font-bold text-[#25364A]">Menu MISUS (18 módulos)</span>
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
                · SATYA ativo · release_global=false · origem atual: {latestTask ? latestTask.dataNature : 'SEM ANÁLISE ATIVA'}
              </span>
            </div>
          </div>
          {activeNav === 'inicio' && (
            <InicioPage
              health={health}
              corpusReport={corpusReport}
              tasks={tasks}
              onNavigate={handleSelectNav}
            />
          )}
          {activeNav === 'nova-analise' && (
            <NovaAnalisePage
              onTaskCreated={handleTaskCreated}
              latestTask={latestTask}
              onNavigate={handleSelectNav}
            />
          )}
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
            <MatrizesPage latestTask={latestTask} initialMatrixId={selectedMatrixId} />
          )}
          {activeNav === 'perfis' && <PerfisPage onOpenMatrix={handleOpenMatrix} />}
          {activeNav === 'metamatriz' && <MetamatrizPage />}
          {activeNav === 'cruzamentos' && <CruzamentosPage />}
          {activeNav === 'cenarios' && <CenariosPage latestTask={latestTask} />}
          {activeNav === 'indicadores' && <IndicadoresPage />}
          {activeNav === 'metodos' && <MetodosPage />}
          {activeNav === 'evidencias' && (
            <EvidenciasPage latestTask={latestTask} onTaskUpdated={() => void refreshReadOnlyState()} />
          )}
          {activeNav === 'instituicoes' && <InstituicoesPage />}
          {activeNav === 'auditoria' && (
            <AuditoriaPage latestTask={latestTask} onSuiteCompleted={() => void refreshReadOnlyState()} />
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
