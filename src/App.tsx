/**
 * MISUS — Estrutura Principal da Aplicação (§07, §08, §18, §22)
 *
 * Navegação principal clara em 5 itens:
 * Início, Nova análise, Resultados, Dados e fontes, Histórico de análises.
 * Menu secundário recolhível exclusivamente com visões úteis ao usuário sobre o SUS.
 * Zero autoexecução ao abrir a página; aviso institucional permanente do SUS sempre visível.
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
  FileCheck2,
  FileSpreadsheet,
  GitMerge,
  Globe,
  Grid3X3,
  History,
  Home,
  Layers,
  Menu,
  Play,
  ShieldAlert,
  ShieldCheck,
  Table2,
  X,
} from 'lucide-react';
import type { AnalysisTaskRecord } from '../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER } from '../shared/contracts/misus.ts';
import { misusApi } from './lib/api.ts';
import {
  formatDataNatureShort,
  formatPeriodHuman,
  formatProfileNameHuman,
} from './lib/naturalLanguage.ts';
import {
  AnalisarSusWorkspace,
  DadosEFontesPage,
  ResultadosUnificadosPage,
} from './pages/AutoWorkspacePages.tsx';
import type { NavSectionId } from './pages/CoreWorkspacePages.tsx';
import {
  CenariosPage,
  CruzamentosPage,
  MatrizesPage,
  MetamatrizPage,
  PerfisPage,
} from './pages/MatrixAndMetaPages.tsx';
import {
  AuditoriaPage,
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
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'nova-analise', label: 'Nova análise', icon: Play },
  { id: 'resultados', label: 'Resultados', icon: ClipboardList },
  { id: 'dados-fontes', label: 'Dados e fontes', icon: Globe },
  { id: 'historico-auditoria', label: 'Histórico de análises', icon: History },
];

const SECONDARY_NAV_ITEMS: NavItem[] = [
  { id: 'matrizes', label: 'Quadros de análise', icon: Table2 },
  { id: 'metamatriz', label: 'Visão integrada', icon: Grid3X3 },
  { id: 'perfis', label: 'Temas de análise', icon: Layers },
  { id: 'cruzamentos', label: 'Relações entre informações', icon: GitMerge },
  { id: 'cenarios', label: 'Alternativas e cenários', icon: Activity },
  { id: 'indicadores', label: 'Indicadores', icon: BarChart3 },
  { id: 'metodos', label: 'Como os resultados foram obtidos', icon: Calculator },
  { id: 'evidencias', label: 'Informações que sustentam os resultados', icon: FileCheck2 },
  { id: 'auditoria', label: 'Verificação dos resultados', icon: ShieldCheck },
  { id: 'relatorios', label: 'Relatórios', icon: FileSpreadsheet },
  { id: 'instituicoes', label: 'Instituições', icon: Building2 },
  { id: 'guia', label: 'Guia de utilização', icon: BookOpen },
];

const ALL_NAV_ITEMS: NavItem[] = [...PRIMARY_NAV_ITEMS, ...SECONDARY_NAV_ITEMS];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSectionId>('inicio');
  const [selectedMatrixId, setSelectedMatrixId] = useState('MI01');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Leitura exclusivamente passiva ao abrir (zero análises automáticas)
  const [tasks, setTasks] = useState<AnalysisTaskRecord[]>([]);

  const refreshReadOnlyState = async () => {
    try {
      const tList = await misusApi.listTasks();
      setTasks(tList.tasks);
    } catch {
      // mantém a interface responsiva em caso de indisponibilidade momentânea
    }
  };

  useEffect(() => {
    void refreshReadOnlyState();
  }, []);

  const [scopedMatricesForAnalysis, setScopedMatricesForAnalysis] = useState<string[] | undefined>(undefined);

  const selectedTask = selectedTaskId ? tasks.find((t) => t.taskId === selectedTaskId) ?? null : null;

  const handleSelectNav = (id: NavSectionId) => {
    setActiveNav(id);
    if (SECONDARY_NAV_ITEMS.some((item) => item.id === id)) {
      setMoreOpen(true);
    }
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenMatrix = (matrixId: string) => {
    setSelectedMatrixId(matrixId);
    setActiveNav('matrizes');
    setMoreOpen(true);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleAnalyzeMatrixInScope = (matrixId: string) => {
    setScopedMatricesForAnalysis([matrixId]);
    setActiveNav('nova-analise');
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleTaskCreated = (task: AnalysisTaskRecord) => {
    setTasks((prev) => [task, ...prev.filter((t) => t.taskId !== task.taskId)]);
    setSelectedTaskId(task.taskId);
    setActiveNav('resultados');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleNavigateModule = (moduleKey: string) => {
    const valid = ALL_NAV_ITEMS.find((n) => n.id === moduleKey);
    if (valid) {
      handleSelectNav(valid.id);
    }
  };

  const activeItem = ALL_NAV_ITEMS.find((n) => n.id === activeNav) ?? PRIMARY_NAV_ITEMS[0];

  const renderNavList = () => (
    <nav aria-label="Navegação principal" className="space-y-4 p-3.5">
      <div>
        <div className="mb-2 px-2 text-[11px] font-semibold text-[#52657A]">
          Navegação principal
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
                  className={`flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E8F2FC] font-semibold text-[#163D61]'
                      : 'text-[#25364A] hover:bg-[#EDF2F7]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#1D4E7A]' : 'text-[#52657A]'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'resultados' && tasks.length > 0 && (
                    <span className="text-[11px] font-semibold tabular-nums text-[#1D4E7A]">
                      {tasks.length}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="border-t border-[#E7EDF2] pt-3">
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => {
              setMoreOpen(true);
              handleSelectNav('matrizes');
            }}
            className="flex-1 rounded-sm px-2 py-1.5 text-left text-[11px] font-semibold text-[#52657A] transition-colors hover:bg-[#EDF2F7] hover:text-[#1E2F42]"
          >
            Explorar dimensões do SUS
          </button>
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-label={moreOpen ? 'Recolher menu de dimensões do SUS' : 'Expandir menu de dimensões do SUS'}
            className="rounded-sm p-1.5 text-[#52657A] transition-colors hover:bg-[#EDF2F7] hover:text-[#1E2F42]"
          >
            {moreOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        </div>

        {moreOpen && (
          <ul className="mt-1.5 space-y-0.5">
            {SECONDARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#E8F2FC] font-semibold text-[#163D61]'
                        : 'text-[#4F647A] hover:bg-[#EDF2F7] hover:text-[#1E2F42]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#1D4E7A]" aria-hidden="true" />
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
    <div className="min-h-screen bg-[#F7FAFC] text-[#1E2F42]">
      {/* Cabeçalho Institucional Limpo */}
      <header className="sticky top-0 z-30 border-b border-[#D8E2EC] bg-[#FFFFFF] no-print">
        <div className="mx-auto flex max-w-[1520px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Abrir ou fechar menu de navegação"
              className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] p-1.5 text-[#1E2F42] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold tracking-tight text-[#1E2F42] sm:text-base">
                MISUS — Matriz Institucional do SUS
              </div>
              <div className="truncate text-xs text-[#52657A]">
                {activeItem.label}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {selectedTask && (
              <span className="hidden text-xs text-[#4F647A] md:inline">
                Análise aberta: <strong className="font-semibold text-[#1E2F42]">{selectedTask.territory}</strong> ({formatPeriodHuman(selectedTask.period)})
              </span>
            )}
            {activeNav !== 'nova-analise' && activeNav !== 'inicio' && (
              <button
                type="button"
                onClick={() => handleSelectNav('nova-analise')}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-3.5 py-1.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#163D61]"
              >
                <Play className="h-3.5 w-3.5" />
                Nova análise
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Menu Mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-72 overflow-y-auto border-r border-[#D8E2EC] bg-[#FFFFFF] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D8E2EC] px-4 py-3">
              <span className="font-display text-sm font-bold text-[#1E2F42]">Menu</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="rounded-sm border border-[#CBD8E4] p-1 text-[#1E2F42]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavList()}
          </div>
          <div
            className="flex-1 bg-[#1E2F42]/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Área Principal */}
      <div className="mx-auto flex max-w-[1520px]">
        <aside className="hidden w-64 shrink-0 border-r border-[#D8E2EC] bg-[#FFFFFF] lg:block no-print">
          <div className="sticky top-[61px] max-h-[calc(100vh-61px)] overflow-y-auto">
            {renderNavList()}
          </div>
        </aside>

        <main className="min-w-0 w-full flex-1 overflow-x-clip px-4 py-5 lg:px-8 lg:py-6">
          {/* Aviso Institucional Permanente do SUS */}
          <div
            role="note"
            aria-label="Aviso institucional permanente sobre uso das informações do SUS"
            data-testid="permanent-sus-disclaimer"
            className="mb-5 flex items-start gap-2.5 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-4 py-2.5 text-xs text-[#5C3A00]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 leading-relaxed">
              <strong className="font-semibold">Aviso importante:</strong>{' '}
              <span>{MANDATORY_SUS_DISCLAIMER}</span>
              {selectedTask && (
                <span className="ml-1.5 text-[#7A4B00]">
                  · Origem da análise exibida: {formatDataNatureShort(selectedTask.dataNature)}.
                </span>
              )}
            </div>
          </div>

          {/* 1. INÍCIO (§08 — Abertura direta e acolhedora) */}
          {activeNav === 'inicio' && (
            <div className="space-y-6">
              <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] px-6 py-6">
                <h1 className="font-display text-xl font-bold tracking-tight text-[#1E2F42] sm:text-2xl">
                  MISUS — Matriz Institucional do Sistema Único de Saúde
                </h1>
                <p className="mt-1.5 text-sm font-medium text-[#1D4E7A]">
                  Conheça, analise e compreenda a situação do SUS.
                </p>
                <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#4F647A] sm:text-sm">
                  Analise informações sobre saúde, serviços, população, recursos, financiamento e políticas públicas para compreender problemas, identificar relações e avaliar alternativas.
                </p>
              </section>

              <AnalisarSusWorkspace
                compact
                onTaskCreated={handleTaskCreated}
                onSyncCompleted={() => void refreshReadOnlyState()}
                initialExplicitMatrices={scopedMatricesForAnalysis}
                onClearExplicitMatrices={() => setScopedMatricesForAnalysis(undefined)}
              />

              {tasks.length > 0 && (
                <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-[#1E2F42]">
                      Análises realizadas nesta sessão
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('resultados')}
                      className="text-xs font-medium text-[#1D4E7A] underline hover:text-[#163D61]"
                    >
                      Abrir resultados completos
                    </button>
                  </div>
                  <div className="space-y-2">
                    {tasks.slice(0, 4).map((t) => (
                      <button
                        key={t.taskId}
                        type="button"
                        onClick={() => {
                          setSelectedTaskId(t.taskId);
                          setActiveNav('resultados');
                        }}
                        className="flex w-full flex-wrap items-center justify-between gap-2 rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#9EC0DE] hover:bg-[#E8F2FC]/60"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#1E2F42]">
                            {formatProfileNameHuman(t.profileId, t.title)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#52657A]">
                            {t.territory} · {formatPeriodHuman(t.period)}
                          </div>
                        </div>
                        <span className="text-[11px] font-medium text-[#1D4E7A]">
                          {formatDataNatureShort(t.dataNature)}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 2. NOVA ANÁLISE */}
          {activeNav === 'nova-analise' && (
            <AnalisarSusWorkspace
              onTaskCreated={handleTaskCreated}
              onSyncCompleted={() => void refreshReadOnlyState()}
              initialExplicitMatrices={scopedMatricesForAnalysis}
              onClearExplicitMatrices={() => setScopedMatricesForAnalysis(undefined)}
            />
          )}

          {/* 3. RESULTADOS */}
          {activeNav === 'resultados' && (
            <ResultadosUnificadosPage
              tasks={tasks}
              selectedTask={selectedTask}
              onSelectTask={(t) => setSelectedTaskId(t ? t.taskId : null)}
              onGoNewAnalysis={() => handleSelectNav('nova-analise')}
              onNavigateModule={handleNavigateModule}
            />
          )}

          {/* 4. DADOS E FONTES */}
          {activeNav === 'dados-fontes' && (
            <DadosEFontesPage onNavigateModule={handleNavigateModule} />
          )}

          {/* 5. HISTÓRICO DE ANÁLISES */}
          {activeNav === 'historico-auditoria' && (
            <div className="space-y-5">
              <section className="rounded-sm border border-[#D8E2EC] bg-[#FFFFFF] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#1E2F42]">
                      Histórico de análises desta sessão
                    </h2>
                    <p className="mt-0.5 text-xs text-[#52657A]">
                      Consulte qualquer análise realizada anteriormente ou gere relatórios completos para leitura e compartilhamento.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectNav('relatorios')}
                    className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-3 py-1.5 text-xs font-medium text-[#1D4E7A] hover:bg-[#E8F2FC]"
                  >
                    Ir para Relatórios
                  </button>
                </div>

                {tasks.length === 0 ? (
                  <p className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-4 text-xs text-[#52657A]">
                    Nenhuma análise foi realizada ainda nesta sessão. Escolha um tema em Início ou Nova análise para começar.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#D8E2EC] bg-[#F7FAFC] text-[#4F647A]">
                          <th className="px-3 py-2 font-semibold">Tema analisado</th>
                          <th className="px-3 py-2 font-semibold">Território</th>
                          <th className="px-3 py-2 font-semibold">Período</th>
                          <th className="px-3 py-2 font-semibold">Origem das informações</th>
                          <th className="px-3 py-2 font-semibold">Ação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tasks.map((t) => (
                          <tr key={t.taskId} className="border-b border-[#EDF2F7] hover:bg-[#F7FAFC]">
                            <td className="px-3 py-2.5 font-medium text-[#1E2F42]">
                              {formatProfileNameHuman(t.profileId, t.title)}
                            </td>
                            <td className="px-3 py-2.5 text-[#25364A]">{t.territory}</td>
                            <td className="px-3 py-2.5 text-[#4F647A]">{formatPeriodHuman(t.period)}</td>
                            <td className="px-3 py-2.5 text-[#25364A]">{formatDataNatureShort(t.dataNature)}</td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTaskId(t.taskId);
                                  setActiveNav('resultados');
                                }}
                                className="rounded-sm border border-[#1D4E7A] bg-[#E8F2FC] px-2.5 py-1 text-xs font-semibold text-[#163D61] hover:bg-[#D4E7FA]"
                              >
                                Ver resultados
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

          {/* DIMENSÕES SECUNDÁRIAS VOLTADAS AO USUÁRIO */}
          {activeNav === 'matrizes' && (
            <MatrizesPage
              latestTask={selectedTask}
              tasks={tasks}
              onSelectTask={(t) => setSelectedTaskId(t ? t.taskId : null)}
              onAnalyzeDimension={handleAnalyzeMatrixInScope}
              initialMatrixId={selectedMatrixId}
            />
          )}
          {activeNav === 'perfis' && <PerfisPage onOpenMatrix={handleOpenMatrix} />}
          {activeNav === 'metamatriz' && <MetamatrizPage latestTask={selectedTask} />}
          {activeNav === 'cruzamentos' && <CruzamentosPage latestTask={selectedTask} />}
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
          {activeNav === 'guia' && <GuiaPage />}
        </main>
      </div>
    </div>
  );
}
