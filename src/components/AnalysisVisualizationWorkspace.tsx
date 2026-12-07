/**
 * MISUS — Workspace Unificado de Exploração Analítica e Web Data Visualization (P03–P11, WV01–WV32)
 *
 * Contém:
 * - useCellReportInspector(task): hook passivo (lookup local em task.cellReportsByKey ou GET sob demanda)
 * - AnalysisSelectionPanel / AnalysisSelectionSummary: seleção granular multidimensional (P03–P04)
 * - MatrixPreview: pré-visualização passiva determinística do plano (P05) sem efeitos colaterais
 * - MatrixDataGrid: exibição completa de MatrixViewSpec (canônica, projeções 1D/2D, temporal, territorial, lacunas) (P06)
 * - MetaMatrixGrid: metamatriz direcionada 20×20 K completa com K01–K08 e diagonal SELF_TRANSFORM (P07)
 * - AnalysisVisualizationWorkspace: roteador visual determinístico (P10) + relatório de célula clicável (P09)
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Eye,
  Grid3X3,
  Play,
  Table2,
} from 'lucide-react';
import type {
  AnalysisCatalogBundle,
  AnalysisFieldDescriptor,
  AnalysisPlanPreview,
  AnalysisPurpose,
  AnalysisSelectionV1,
  AnalysisTaskRecord,
  CellAnalysisReportRecord,
  DataAccessMode,
  DirectedRelationExecutionRecord,
  ElementaryOperationId,
  ElementaryOperationSpec,
  MatrixId,
  MatrixViewSpec,
  ProfileId,
  RouteId,
  Territory,
  VisualizationKind,
} from '../../shared/contracts/misus.ts';
import {
  MATRIX_IDS,
  MISUS_ANALYSIS_POLICY,
  PROFILE_IDS,
  ROUTE_IDS,
} from '../../shared/contracts/misus.ts';
import { MATRICES_MI, ROUTES_METAMATRIX } from '../../shared/registry/catalogs.ts';
import { misusApi } from '../lib/api.ts';
import {
  cleanInternalCodes,
  formatDataNatureShort,
  formatEpistemicStateShort,
  formatMatrixBlockHuman,
  formatMatrixNameHuman,
  formatProfileNameHuman,
  MANDATORY_HYBRID_POLICY_LABEL,
  sanitizeUserError,
} from '../lib/naturalLanguage.ts';
import { CellAnalysisReport } from './CellAnalysisReport.tsx';
import { TerritorySelector } from './TerritorySelector.tsx';

/* ============================================================================
 * 1. HOOK DE INSPEÇÃO UNIVERSAL DE RELATÓRIO DE CÉLULA (P09)
 * ============================================================================ */
export function useCellReportInspector(task: AnalysisTaskRecord | null) {
  const [activeReportKey, setActiveReportKey] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<CellAnalysisReportRecord | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const reqSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const revokedCount =
    task?.revocationState?.revokedNodeIds?.length ??
    task?.revocationState?.activeRevocationsCount ??
    0;

  useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    reqSeqRef.current += 1;
    setActiveReportKey(null);
    setActiveReport(null);
    setLoadingReport(false);
    setReportError(null);
  }, [task?.taskId]);

  useEffect(() => {
    if (!task || !activeReportKey || revokedCount === 0) return;
    const seq = ++reqSeqRef.current;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setLoadingReport(true);
    misusApi
      .getCellAnalysisReport(task.taskId, activeReportKey, controller.signal)
      .then((fetched) => {
        if (seq === reqSeqRef.current && !controller.signal.aborted) {
          setActiveReport(fetched);
          setReportError(null);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        setReportError(
          sanitizeUserError(err, `Não foi possível atualizar o relatório da célula (${activeReportKey}).`),
        );
      })
      .finally(() => {
        if (seq === reqSeqRef.current && !controller.signal.aborted) {
          setLoadingReport(false);
        }
      });
  }, [task, revokedCount, activeReportKey]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const openReportKey = useCallback(
    async (reportKey: string) => {
      if (!task) return;
      abortControllerRef.current?.abort();
      const seq = ++reqSeqRef.current;
      setActiveReportKey(reportKey);
      setReportError(null);

      // 1. Lookup local instantâneo apenas se não houver revogação ativa (evita leitura obsoleta pós-F23)
      const localFound = revokedCount === 0 ? task.cellReportsByKey?.[reportKey] : undefined;
      if (localFound) {
        setActiveReport(localFound);
        setLoadingReport(false);
        return;
      }

      // 2. Fallback passivo GET /api/analysis/tasks/:taskId/cells/:reportKey com AbortController
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setLoadingReport(true);
      try {
        const fetched = await misusApi.getCellAnalysisReport(task.taskId, reportKey, controller.signal);
        if (seq === reqSeqRef.current && !controller.signal.aborted) {
          setActiveReport(fetched);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        setActiveReport(null);
        setReportError(
          sanitizeUserError(err, `Não foi possível carregar o relatório da célula (${reportKey}).`),
        );
      } finally {
        if (seq === reqSeqRef.current && !controller.signal.aborted) {
          setLoadingReport(false);
        }
      }
    },
    [task, revokedCount],
  );

  const closeReport = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    reqSeqRef.current += 1;
    setActiveReportKey(null);
    setActiveReport(null);
    setLoadingReport(false);
    setReportError(null);
  }, []);

  return {
    activeReportKey,
    activeReport,
    loadingReport,
    reportError,
    openReportKey,
    closeReport,
  };
}

/* ============================================================================
 * 2. RESUMO E PRÉ-VISUALIZAÇÃO PASSIVA DO PLANO (P04–P05)
 * ============================================================================ */
export const AnalysisSelectionSummary: React.FC<{
  selection: AnalysisSelectionV1;
  selectedTerritories: Territory[];
}> = ({ selection, selectedTerritories }) => {
  return (
    <div
      data-testid="analysis-selection-summary"
      className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] p-3 text-xs text-[#1E2F42]"
    >
      <div className="mb-1.5 font-bold text-[#16324F]">
        Resumo da Seleção Analítica Granular ({selection.schemaVersion})
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="font-semibold text-[#52657A]">Finalidade: </span>
          <span>{selection.purpose}</span>
        </div>
        <div>
          <span className="font-semibold text-[#52657A]">Perfis ({selection.profileIds.length}): </span>
          <span>{selection.profileIds.join(', ') || 'Nenhum'}</span>
        </div>
        <div>
          <span className="font-semibold text-[#52657A]">Matrizes ({selection.matrixIds.length}): </span>
          <span>{selection.matrixIds.join(', ') || 'Derivadas do perfil'}</span>
        </div>
        <div>
          <span className="font-semibold text-[#52657A]">Territórios ({selectedTerritories.length}): </span>
          <span>
            {selectedTerritories.length > 0
              ? selectedTerritories.map((t) => `${t.name} (${t.official_code})`).join('; ')
              : 'Nenhum selecionado'}
          </span>
        </div>
        <div>
          <span className="font-semibold text-[#52657A]">Períodos ({selection.scope.periods.length}): </span>
          <span>{selection.scope.periods.join(', ') || 'Nenhum selecionado'}</span>
        </div>
        <div>
          <span className="font-semibold text-[#52657A]">Estratos ({selection.scope.strata.length}): </span>
          <span>{selection.scope.strata.join(', ') || 'GERAL'}</span>
        </div>
        <div>
          <span className="font-semibold text-[#52657A]">Campos explícitos: </span>
          <span>
            {selection.selectedFieldIds.length > 0
              ? `${selection.selectedFieldIds.length} campo(s)`
              : 'Todos os campos executáveis das matrizes'}
          </span>
        </div>
        <div>
          <span className="font-semibold text-[#52657A]">Política e acesso: </span>
          <span>
            Modo híbrido automático · {selection.dataAccess === 'AUTHORIZED_REFRESH' ? 'Consulta online autorizada' : 'Base local verificada'}
          </span>
        </div>
      </div>
    </div>
  );
};

export const MatrixPreview: React.FC<{
  preview: AnalysisPlanPreview | null;
  loading?: boolean;
}> = ({ preview, loading = false }) => {
  if (loading) {
    return (
      <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-3 text-xs text-[#4F647A]">
        Compilando pré-visualização determinística do plano (sem consultas externas)...
      </div>
    );
  }
  if (!preview) return null;

  return (
    <div
      data-testid="analysis-plan-preview"
      className="space-y-2.5 rounded-sm border border-[#9EC0DE] bg-[#FFFFFF] p-3.5 text-xs text-[#1E2F42]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECF3] pb-2">
        <div>
          <span className="font-bold text-[#16324F]">
            Pré-Visualização Passiva do Plano Analítico
          </span>
          <span className="ml-2 font-mono text-[11px] text-[#52657A]">
            planDigest: {preview.planDigest?.slice(0, 16) ?? 'N/A'}…
          </span>
        </div>
        <span
          className={`rounded-sm border px-2 py-0.5 text-[11px] font-bold ${
            preview.canExecute
              ? 'border-[#9EC6B0] bg-[#EFF8F3] text-[#185C37]'
              : 'border-[#E2A6A6] bg-[#FDF2F2] text-[#7A2020]'
          }`}
        >
          {preview.canExecute ? 'PRONTO PARA EXECUÇÃO' : 'BLOQUEADO (VER PENDÊNCIAS)'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] p-2">
          <div className="text-[10px] font-semibold uppercase text-[#52657A]">Matrizes no Escopo</div>
          <div className="font-bold text-[#16324F]">
            {preview.selectedMatrices.length} no plano
          </div>
          {preview.dependencyMatricesAdded.length > 0 && (
            <div className="text-[10px] text-[#1D4E7A]">
              +{preview.dependencyMatricesAdded.length} dependência(s):{' '}
              {preview.dependencyMatricesAdded.map((d) => d.matrixId).join(', ')}
            </div>
          )}
        </div>
        <div className="rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] p-2">
          <div className="text-[10px] font-semibold uppercase text-[#52657A]">Partição Territorial × Temporal</div>
          <div className="font-bold text-[#16324F]">
            {preview.resolvedTerritories.length} territórios × {preview.resolvedPeriods.length} períodos
          </div>
          <div className="text-[10px] text-[#52657A]">
            {preview.resolvedStrata.length} estrato(s)
          </div>
        </div>
        <div className="rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] p-2">
          <div className="text-[10px] font-semibold uppercase text-[#52657A]">Células Requeridas</div>
          <div className="font-bold text-[#16324F]">
            {preview.requiredCellSpecs.length} célula(s) planejada(s)
          </div>
          <div className="text-[10px] text-[#52657A]">
            {preview.executableFieldsCount} campo(s) executável(is)
          </div>
        </div>
        <div className="rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] p-2">
          <div className="text-[10px] font-semibold uppercase text-[#52657A]">Cruzamentos K e Hiperarestas</div>
          <div className="font-bold text-[#16324F]">
            {preview.plannedDirectedCrossings.length} par(es) em K
          </div>
          <div className="text-[10px] text-[#52657A]">
            {preview.plannedHyperedges.length} hiperaresta(s) H
          </div>
        </div>
      </div>

      {preview.catalogOnlyFields.length > 0 && (
        <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-2.5 text-[11px] text-[#5C3A00]">
          <div className="font-semibold">
            Campos contratuais em modo CATALOG_ONLY ({preview.catalogOnlyFields.length}):
          </div>
          <div className="mt-0.5">
            {preview.catalogOnlyFields
              .slice(0, 6)
              .map((f) => `${f.matrixId}.${f.fieldId}`)
              .join(', ')}
            {preview.catalogOnlyFields.length > 6 ? ` (+${preview.catalogOnlyFields.length - 6} mais)` : ''} — permanecem
            visíveis como campos contratuais sem extrator numérico direto.
          </div>
        </div>
      )}

      {preview.blockers.length > 0 && (
        <div className="rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] p-2.5 text-[11px] text-[#7A2020]">
          <div className="font-bold">Bloqueios identificados na pré-visualização:</div>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {preview.blockers.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      {preview.warnings.length > 0 && (
        <div className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] p-2.5 text-[11px] text-[#31465B]">
          <div className="font-semibold">Avisos metodológicos:</div>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {preview.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. PAINEL DE SELEÇÃO GRANULAR MULTIDIMENSIONAL (P03–P05)
 * ============================================================================ */
const ELEMENTARY_OP_CATALOG: Array<{
  id: ElementaryOperationId;
  label: string;
  formulaExpression: string;
}> = [
  { id: 'RATE', label: 'Taxa padronizada', formulaExpression: '(numerador / denominador) * k' },
  { id: 'PROPORTION', label: 'Proporção percentual (%)', formulaExpression: '(parte / total) * 100' },
  { id: 'MEAN', label: 'Média aritmética', formulaExpression: 'sum(x) / n' },
  { id: 'MEDIAN', label: 'Mediana', formulaExpression: 'median(x)' },
  { id: 'SUM_ADDITIVE', label: 'Soma aditiva homogênea (Σ)', formulaExpression: 'sum(x)' },
  { id: 'ABS_DIFF', label: 'Diferença absoluta (Δ)', formulaExpression: 'y_t1 - y_t0' },
  { id: 'REL_DIFF', label: 'Variação relativa (%)', formulaExpression: '((y_t1 - y_t0) / |y_t0|) * 100' },
  { id: 'COVERAGE_RATIO', label: 'Razão de cobertura', formulaExpression: 'observados / planejados' },
];

export const AnalysisSelectionPanel: React.FC<{
  initialProfileId?: string;
  initialPurpose?: AnalysisPurpose;
  onTaskExecuted?: (task: AnalysisTaskRecord) => void;
}> = ({
  initialProfileId = 'MIS-01',
  initialPurpose = 'DIAGNOSTICO_SITUACIONAL',
  onTaskExecuted,
}) => {
  const [catalog, setCatalog] = useState<AnalysisCatalogBundle | null>(null);
  const [purpose] = useState<AnalysisPurpose>(initialPurpose);
  const [profileIds, setProfileIds] = useState<ProfileId[]>([initialProfileId as ProfileId]);
  const [routeIds, setRouteIds] = useState<RouteId[]>(['R-A']);
  const [matrixIds, setMatrixIds] = useState<MatrixId[]>(['MI01', 'MI03', 'MI14', 'MI15', 'MI20']);
  const [includeDependencies, setIncludeDependencies] = useState<boolean>(false);
  const [selectedTerritories, setSelectedTerritories] = useState<Territory[]>([]);
  const [periodsInput, setPeriodsInput] = useState<string>('2023, 2024');
  const [strataInput, setStrataInput] = useState<string>('GERAL');
  const [selectedFieldIds, setSelectedFieldIds] = useState<string[]>([]);
  const [selectedOps, setSelectedOps] = useState<ElementaryOperationId[]>(['ABS_DIFF', 'REL_DIFF']);
  const [dataAccess] = useState<DataAccessMode>('LOCAL_SNAPSHOT');
  const orchestrationPolicy = MISUS_ANALYSIS_POLICY;
  const [omega0Only] = useState<boolean>(false);
  const [question] = useState<string>('');

  const [preview, setPreview] = useState<AnalysisPlanPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [executing, setExecuting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const previewSeqRef = useRef(0);
  const execSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    misusApi
      .getAnalysisCatalog()
      .then((res) => {
        if (active) setCatalog(res);
      })
      .catch(() => {
        // mantém catálogos estáticos se falhar
      });
    return () => {
      active = false;
    };
  }, []);

  const parsedPeriods = useMemo(
    () =>
      periodsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [periodsInput],
  );

  const parsedStrata = useMemo(
    () =>
      strataInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [strataInput],
  );

  const availableFieldsForSelectedMatrices = useMemo<AnalysisFieldDescriptor[]>(() => {
    if (!catalog) return [];
    const matrixSet = new Set<string>(matrixIds);
    return catalog.fields.filter((f) => matrixSet.has(f.matrixId));
  }, [catalog, matrixIds]);

  const selectionObject = useMemo<AnalysisSelectionV1>(() => {
    const territoryIds = selectedTerritories.map((t) => t.territory_id);
    const elementaryOperations: ElementaryOperationSpec[] = selectedOps.map((opId) => {
      const desc = ELEMENTARY_OP_CATALOG.find((x) => x.id === opId);
      return {
        id: opId,
        label: desc?.label ?? opId,
        formulaExpression: desc?.formulaExpression ?? opId,
        inputFieldIds: selectedFieldIds,
        groupByFieldIds: ['territory_id', 'period'],
      };
    });

    return {
      schemaVersion: 'ANALYSIS-SELECTION-1.0',
      selectionId: 'SEL-GRANULAR-UI',
      createdAt: '2025-01-01T00:00:00.000Z',
      purpose,
      profileIds,
      routeIds,
      matrixIds,
      includeMaterialDependencies: includeDependencies,
      scope: {
        territoryScheme: selectedTerritories[0]?.scheme ?? 'IBGE',
        territorySelectionMode: territoryIds.length > 1 ? 'MULTIPLE' : 'SINGLE',
        territoryIds,
        periodSelectionMode: parsedPeriods.length > 1 ? 'MULTIPLE' : 'SINGLE',
        periods: parsedPeriods,
        strata: parsedStrata.length > 0 ? parsedStrata : ['GERAL'],
        facetFilters: [],
      },
      datasetSelectionMode: 'AUTO_PRIORITY',
      datasetIds: [],
      sourceIds: [],
      institutionIds: [],
      selectedFieldIds,
      rowDimensionIds: ['territory_id', 'period', 'stratum'],
      colDimensionIds: ['variable_id'],
      measureFieldIds: selectedFieldIds,
      elementaryOperations,
      scientificMethodIds: [],
      transformationRoutineIds: [],
      visualizationSpecs: [
        {
          id: 'VIZ-DEFAULT-TABLE',
          kind: 'DYNAMIC_TABLE',
          title: 'Tabela Canônica de Matrizes',
          matrixId: matrixIds[0] ?? 'MI01',
          xFieldId: 'territory_id',
          yFieldId: selectedFieldIds[0] ?? 'valor',
        },
      ],
      dataAccess,
      orchestrationPolicy,
      omega0Only,
      seed: 42,
      question: question.trim() || undefined,
    };
  }, [
    purpose,
    profileIds,
    routeIds,
    matrixIds,
    includeDependencies,
    selectedTerritories,
    parsedPeriods,
    parsedStrata,
    selectedFieldIds,
    selectedOps,
    dataAccess,
    orchestrationPolicy,
    omega0Only,
    question,
  ]);

  useEffect(() => {
    previewSeqRef.current += 1;
    execSeqRef.current += 1;
    setPreview(null);
  }, [selectionObject]);

  const handlePreviewPlan = async () => {
    const seq = ++previewSeqRef.current;
    setLoadingPreview(true);
    setErrorMsg(null);
    try {
      const res = await misusApi.previewAnalysisPlan(selectionObject);
      if (seq === previewSeqRef.current) {
        setPreview(res);
      }
    } catch (err: unknown) {
      if (seq === previewSeqRef.current) {
        setErrorMsg(sanitizeUserError(err, 'Não foi possível gerar a pré-visualização do plano.'));
      }
    } finally {
      if (seq === previewSeqRef.current) {
        setLoadingPreview(false);
      }
    }
  };

  const handleExecuteSelection = async () => {
    const seq = ++execSeqRef.current;
    setErrorMsg(null);
    setExecuting(true);
    try {
      let currentPreview = preview;
      if (!currentPreview) {
        currentPreview = await misusApi.previewAnalysisPlan(selectionObject);
        if (seq !== execSeqRef.current) return;
        setPreview(currentPreview);
      }
      if (!currentPreview.canExecute) {
        if (seq === execSeqRef.current) {
          setErrorMsg(
            currentPreview.blockers?.join(' ') ||
              'O plano possui bloqueios obrigatórios (ex.: selecione ao menos um território e um período).',
          );
        }
        return;
      }
      const res = await misusApi.runAutomatedAnalysis({
        selection: selectionObject,
        planDigest: currentPreview.planDigest,
        purpose: selectionObject.purpose,
        dataAccess: selectionObject.dataAccess,
        profileId: selectionObject.profileIds[0] ?? 'MIS-01',
        routeId: selectionObject.routeIds[0] ?? 'R-A',
        territoryId: selectionObject.scope.territoryIds[0],
        period: selectionObject.scope.periods[0] ?? '2024',
        orchestrationPolicy: selectionObject.orchestrationPolicy,
        explicitMatrices: selectionObject.matrixIds,
        omega0Only: selectionObject.omega0Only,
        question:
          selectionObject.question ??
          `Análise granular (${selectionObject.matrixIds.join(', ')}) para ${selectionObject.scope.territoryIds.join(', ')}`,
      });
      if (seq === execSeqRef.current && onTaskExecuted) {
        onTaskExecuted(res.task);
      }
    } catch (err: unknown) {
      if (seq === execSeqRef.current) {
        setErrorMsg(sanitizeUserError(err, 'Não foi possível executar o plano granular selecionado.'));
      }
    } finally {
      if (seq === execSeqRef.current) {
        setExecuting(false);
      }
    }
  };

  const toggleInArray = <T extends string>(arr: T[], item: T, setter: (next: T[]) => void) => {
    if (arr.includes(item)) {
      setter(arr.filter((x) => x !== item));
    } else {
      setter([...arr, item]);
    }
  };

  return (
    <div
      data-testid="analysis-selection-panel"
      className="space-y-4 rounded-sm border border-[#9EC0DE] bg-[#FFFFFF] p-4 text-xs text-[#1E2F42]"
    >
      <div className="border-b border-[#E3ECF3] pb-2.5">
        <h3 className="text-sm font-bold text-[#16324F]">
          Construtor Granular de Seleção Analítica e Pré-Visualização Passiva (P03–P05)
        </h3>
        <p className="mt-0.5 text-[11px] text-[#52657A]">
          Selecione múltiplos territórios, múltiplos períodos, matrizes específicas (MI01–MI20), variáveis executáveis ou
          contratuais e operações elementares. A pré-visualização calcula o escopo exato sem disparar consultas externas.
        </p>
        <div
          data-testid="granular-fixed-hybrid-notice"
          className="mt-2 rounded-sm border border-[#BBD5EE] bg-[#E8F2FC]/60 px-2.5 py-1.5 text-[11px] font-medium text-[#163D61]"
        >
          {MANDATORY_HYBRID_POLICY_LABEL}
        </div>
      </div>

      {/* 1. Seleção Multi-Território (sem pré-seleção silenciosa) */}
      <TerritorySelector
        selected={selectedTerritories[0] ?? null}
        onSelect={(t) => {
          if (selectedTerritories.length === 0) setSelectedTerritories([t]);
        }}
        selectedList={selectedTerritories}
        onChangeMultiple={(list) => {
          setSelectedTerritories(list);
          setPreview(null);
        }}
        multiSelect
        idPrefix="granular-territory"
      />

      {/* 2. Períodos e Estratos */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block font-semibold text-[#1E2F42]">
            Períodos / Competências (separados por vírgula para série temporal)
          </label>
          <input
            type="text"
            data-testid="granular-periods-input"
            value={periodsInput}
            onChange={(e) => {
              setPeriodsInput(e.target.value);
              setPreview(null);
            }}
            placeholder="Ex.: 2022, 2023, 2024 ou 2022-2024"
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block font-semibold text-[#1E2F42]">
            Estratos Analíticos (separados por vírgula)
          </label>
          <input
            type="text"
            value={strataInput}
            onChange={(e) => {
              setStrataInput(e.target.value);
              setPreview(null);
            }}
            placeholder="Ex.: GERAL, URBANO, RURAL"
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* 3. Perfis MIS-01..MIS-16 e Rotas R-A..R-T */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] p-3">
          <div className="mb-1.5 font-semibold text-[#1E2F42]">
            Perfis de Investigação (MIS-01 a MIS-16)
          </div>
          <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
            {PROFILE_IDS.map((pid) => {
              const active = profileIds.includes(pid);
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => {
                    toggleInArray(profileIds, pid, setProfileIds);
                    setPreview(null);
                  }}
                  className={`rounded-sm border px-2 py-0.5 text-[11px] ${
                    active
                      ? 'border-[#1D4E7A] bg-[#1D4E7A] font-semibold text-[#FFFFFF]'
                      : 'border-[#CBD8E4] bg-[#FFFFFF] text-[#25364A]'
                  }`}
                >
                  {pid} — {formatProfileNameHuman(pid)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] p-3">
          <div className="mb-1.5 font-semibold text-[#1E2F42]">
            Rotas da Metamatriz (R-A a R-T)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ROUTE_IDS.map((rid) => {
              const active = routeIds.includes(rid);
              const rSpec = ROUTES_METAMATRIX.find((r) => r.id === rid);
              return (
                <button
                  key={rid}
                  type="button"
                  onClick={() => {
                    toggleInArray(routeIds, rid, setRouteIds);
                    setPreview(null);
                  }}
                  title={rSpec?.flow}
                  className={`rounded-sm border px-2 py-0.5 text-[11px] ${
                    active
                      ? 'border-[#1D4E7A] bg-[#1D4E7A] font-semibold text-[#FFFFFF]'
                      : 'border-[#CBD8E4] bg-[#FFFFFF] text-[#25364A]'
                  }`}
                >
                  {rid}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. Seleção das 20 Matrizes MI01–MI20 */}
      <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#1E2F42]">
            Matrizes Analíticas (MI01–MI20) — {matrixIds.length} selecionada(s)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#25364A]">
              <input
                type="checkbox"
                checked={includeDependencies}
                onChange={(e) => {
                  setIncludeDependencies(e.target.checked);
                  setPreview(null);
                }}
              />
              Incluir dependências materiais em K
            </label>
            <button
              type="button"
              onClick={() => {
                setMatrixIds([...MATRIX_IDS]);
                setPreview(null);
              }}
              className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium text-[#1D4E7A]"
            >
              Selecionar todas as 20
            </button>
            <button
              type="button"
              onClick={() => {
                setMatrixIds(['MI01', 'MI20']);
                setPreview(null);
              }}
              className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium text-[#52657A]"
            >
              Apenas transversais (MI01, MI20)
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-5">
          {MATRICES_MI.map((m) => {
            const active = matrixIds.includes(m.id as MatrixId);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  toggleInArray(matrixIds, m.id as MatrixId, setMatrixIds);
                  setPreview(null);
                }}
                className={`rounded-sm border px-2 py-1 text-left text-[11px] transition-colors ${
                  active
                    ? 'border-[#1D4E7A] bg-[#E8F2FC] font-semibold text-[#16324F]'
                    : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#4F647A]'
                }`}
              >
                <div className="font-mono text-[10px] font-bold text-[#1D4E7A]">{m.id}</div>
                <div className="truncate">{formatMatrixNameHuman(m.id, m.name)}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Campos / Variáveis do Catálogo Unificado (EXECUTABLE vs CATALOG_ONLY) */}
      {availableFieldsForSelectedMatrices.length > 0 && (
        <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] p-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#1E2F42]">
              Variáveis e Campos Contratuais das Matrizes Selecionadas ({availableFieldsForSelectedMatrices.length}{' '}
              disponíveis)
            </span>
            {selectedFieldIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFieldIds([]);
                  setPreview(null);
                }}
                className="text-[11px] font-medium text-[#1D4E7A] underline"
              >
                Usar todas as variáveis executáveis ({selectedFieldIds.length} filtradas)
              </button>
            )}
          </div>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {availableFieldsForSelectedMatrices.map((f) => {
              const active = selectedFieldIds.includes(f.canonicalKey);
              const isExec = f.bindingState === 'EXECUTABLE';
              return (
                <button
                  key={f.canonicalKey}
                  type="button"
                  onClick={() => {
                    toggleInArray(selectedFieldIds, f.canonicalKey, setSelectedFieldIds);
                    setPreview(null);
                  }}
                  className={`rounded-sm border px-2 py-0.5 text-[11px] ${
                    active
                      ? 'border-[#1D4E7A] bg-[#1D4E7A] font-semibold text-[#FFFFFF]'
                      : isExec
                        ? 'border-[#9EC6B0] bg-[#FFFFFF] text-[#185C37]'
                        : 'border-[#E6C98B] bg-[#FFF8E6] text-[#5C3A00]'
                  }`}
                >
                  [{f.matrixId}] {f.label} ({isExec ? 'EXEC' : 'CATÁLOGO'})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Operações Elementares de Data Analyst (P08) */}
      <div className="rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] p-3">
        <div className="mb-1.5 font-semibold text-[#1E2F42]">
          Operações Elementares de Análise de Dados (P08)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ELEMENTARY_OP_CATALOG.map((op) => {
            const active = selectedOps.includes(op.id);
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => {
                  toggleInArray(selectedOps, op.id, setSelectedOps);
                  setPreview(null);
                }}
                className={`rounded-sm border px-2 py-1 text-[11px] ${
                  active
                    ? 'border-[#1D4E7A] bg-[#E8F2FC] font-semibold text-[#16324F]'
                    : 'border-[#CBD8E4] bg-[#FFFFFF] text-[#4F647A]'
                }`}
              >
                {op.label} <span className="font-mono text-[10px]">({op.formulaExpression})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 7. Resumo e Pré-Visualização Passiva */}
      <AnalysisSelectionSummary selection={selectionObject} selectedTerritories={selectedTerritories} />
      <MatrixPreview preview={preview} loading={loadingPreview} />

      {errorMsg && (
        <div className="rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] p-2.5 text-xs text-[#7A2020]">
          {errorMsg}
        </div>
      )}

      {/* 8. Botões Passivos de Pré-Visualização vs Execução */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          data-testid="preview-granular-plan-btn"
          onClick={() => void handlePreviewPlan()}
          disabled={loadingPreview || executing}
          className="inline-flex items-center gap-1.5 rounded-sm border border-[#1D4E7A] bg-[#F7FAFC] px-3.5 py-2 text-xs font-semibold text-[#1D4E7A] hover:bg-[#E8F2FC] disabled:opacity-60"
        >
          <Eye className="h-3.5 w-3.5" />
          {loadingPreview ? 'Calculando plano...' : 'Pré-visualizar plano (passivo)'}
        </button>

        <button
          type="button"
          data-testid="execute-granular-plan-btn"
          onClick={() => void handleExecuteSelection()}
          disabled={executing || loadingPreview}
          className="inline-flex items-center gap-1.5 rounded-sm bg-[#1D4E7A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#163D61] disabled:opacity-60"
        >
          <Play className="h-3.5 w-3.5" />
          {executing ? 'Executando plano granular...' : 'Confirmar e executar plano granular'}
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. COMPONENTE DE GRADE DE MATRIZ E PROJEÇÕES (P06 — MatrixDataGrid)
 * ============================================================================ */
function formatViewKindHuman(viewKind: MatrixViewSpec['viewKind']): string {
  switch (viewKind) {
    case 'CANONICAL_CONTRACT':
    case 'CANONICAL_CONTRACT_TABLE':
      return 'Tabela completa';
    case 'PROJECTION_1D':
      return 'Recorte unidimensional';
    case 'PROJECTION_2D':
      return 'Grade bidimensional';
    case 'TEMPORAL_COMPARISON':
      return 'Evolução no tempo';
    case 'TERRITORIAL_COMPARISON':
      return 'Comparação entre territórios';
    case 'BLOCKED_OR_EMPTY':
      return 'Sem dados no recorte';
    default:
      return 'Visão analítica';
  }
}

function formatMatrixViewCellSublabel(
  cell: NonNullable<MatrixViewSpec['rows'][number]['cells'][string]>,
  colRole: MatrixViewSpec['columns'][number]['role'],
): string {
  if (cell.revoked || cell.cellKind === 'REVOKED') {
    return 'Revogado — revisão necessária';
  }
  if (cell.cellKind === 'CONFLICT') {
    return 'Divergência entre fontes';
  }
  if (cell.cellKind === 'DIMENSION' || colRole === 'DIMENSION') {
    return 'Identificador do recorte';
  }
  if (cell.cellKind === 'GAP' || (cell.operationalStatus !== 'PASS' && cell.formattedValue === 'Sem dado disponível')) {
    return 'Lacuna explícita (sem dado)';
  }
  if (cell.cellKind === 'EMPTY') {
    return 'Sem registro nesta célula';
  }
  if (cell.cellKind === 'ZERO_MEASURED') {
    return `Zero medido · ${formatDataNatureShort(cell.dataNature)}`;
  }
  if (cell.cellKind === 'DIFF' || colRole === 'DIFF') {
    return `Variação calculada · ${formatDataNatureShort(cell.dataNature)}`;
  }
  if (cell.cellKind === 'AGGREGATE') {
    return `Resumo calculado · ${formatDataNatureShort(cell.dataNature)}`;
  }
  if (cell.cellKind === 'SYNTHETIC' || cell.dataNature === 'SINTÉTICO') {
    return 'Simulado (uso demonstrativo)';
  }
  return `${formatEpistemicStateShort(cell.epistemicState)} · ${formatDataNatureShort(cell.dataNature)}`;
}

export const MatrixDataGrid: React.FC<{
  task: AnalysisTaskRecord;
  selectedMatrixId?: string;
  onSelectMatrixId?: (matrixId: string) => void;
  onOpenCellReport: (reportKey: string) => void;
}> = ({ task, selectedMatrixId, onSelectMatrixId, onOpenCellReport }) => {
  const allViews = useMemo<MatrixViewSpec[]>(() => task.matrixViews ?? [], [task.matrixViews]);

  const availableMatrices = useMemo(() => {
    const ids = Array.from(new Set(allViews.map((v) => v.matrixId)));
    return ids.length > 0 ? ids : (task.targetMatrices as MatrixId[]);
  }, [allViews, task.targetMatrices]);

  const activeMatrixId = selectedMatrixId && availableMatrices.includes(selectedMatrixId as MatrixId)
    ? selectedMatrixId
    : availableMatrices[0] ?? 'MI01';

  const viewsForMatrix = useMemo(
    () => allViews.filter((v) => v.matrixId === activeMatrixId),
    [allViews, activeMatrixId],
  );

  const [selectedViewId, setSelectedViewId] = useState<string>('');

  useEffect(() => {
    if (viewsForMatrix.length > 0 && !viewsForMatrix.some((v) => v.viewId === selectedViewId)) {
      setSelectedViewId(viewsForMatrix[0].viewId);
    }
  }, [viewsForMatrix, selectedViewId]);

  const activeView = viewsForMatrix.find((v) => v.viewId === selectedViewId) ?? viewsForMatrix[0] ?? null;

  if (allViews.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="matrix-data-grid"
      className="space-y-3 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-4 text-xs text-[#1E2F42]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECF3] pb-2.5">
        <div>
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#16324F]">
            <Table2 className="h-4 w-4 text-[#1D4E7A]" />
            Quadros de Dados, Projeções e Comparações
          </h4>
          <p className="mt-0.5 text-[11px] text-[#52657A]">
            Clique em qualquer valor, identificador, total ou lacuna para abrir a explicação completa em português claro.
          </p>
        </div>

        {availableMatrices.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {availableMatrices.map((mid) => (
              <button
                key={mid}
                type="button"
                data-testid={`matrix-view-tab-${mid}`}
                onClick={() => onSelectMatrixId?.(mid)}
                className={`rounded-sm border px-2.5 py-1 text-xs font-semibold ${
                  mid === activeMatrixId
                    ? 'border-[#1D4E7A] bg-[#1D4E7A] text-[#FFFFFF]'
                    : 'border-[#CBD8E4] bg-[#F7FAFC] text-[#1E2F42] hover:bg-[#E8F2FC]'
                }`}
                title={formatMatrixNameHuman(mid)}
              >
                {mid} · {formatMatrixNameHuman(mid)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Seletor de Visão (Tabela Completa, Projeção 1D/2D por indicador, Comparação Temporal/Territorial) */}
      {viewsForMatrix.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#52657A]">
            Visões de {formatMatrixNameHuman(activeMatrixId)}:
          </span>
          {viewsForMatrix.map((v) => (
            <button
              key={v.viewId}
              type="button"
              data-testid={`matrix-subview-btn-${v.viewId}`}
              onClick={() => setSelectedViewId(v.viewId)}
              className={`rounded-sm border px-2.5 py-1 text-[11px] font-medium ${
                activeView?.viewId === v.viewId
                  ? 'border-[#1D4E7A] bg-[#E8F2FC] font-bold text-[#16324F]'
                  : 'border-[#E2E8F0] bg-[#F7FAFC] text-[#4F647A]'
              }`}
            >
              {v.title} ({formatViewKindHuman(v.viewKind)})
            </button>
          ))}
        </div>
      )}

      {activeView && (
        <div className="space-y-2.5">
          {/* Cabeçalho da visão e cobertura exata */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] px-3 py-2 text-[11px]">
            <div>
              <span className="font-bold text-[#16324F]">{activeView.title}</span>
              <span className="ml-2 text-[#52657A]">{formatMatrixBlockHuman(activeView.subtitle)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-sm border border-[#9EC6B0] bg-[#EFF8F3] px-2 py-0.5 font-semibold text-[#185C37]">
                Oficiais: {activeView.provenanceSummary.realCount}
              </span>
              <span className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-2 py-0.5 font-semibold text-[#7A4B00]">
                Simulados: {activeView.provenanceSummary.syntheticCount}
              </span>
              <span className="rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] px-2 py-0.5 font-semibold text-[#7A2020]">
                Lacunas: {activeView.provenanceSummary.blockedCount}
              </span>
            </div>
          </div>

          {/* Explicação executiva em português claro do recorte exibido */}
          {activeView.explanation && (
            <div
              data-testid="matrix-view-explanation"
              className="rounded-sm border border-[#D3DEE8] bg-[#F9FBFD] px-3 py-2 text-[11px] text-[#25364A]"
            >
              <div className="font-semibold text-[#16324F]">{activeView.explanation.shortAnswer}</div>
              <div className="mt-0.5 text-[#52657A]">{activeView.explanation.whatItAnswers}</div>
              {activeView.explanation.coverageAndQuality?.coverageText && (
                <div className="mt-0.5 text-[#31465B]">
                  {activeView.explanation.coverageAndQuality.coverageText}
                </div>
              )}
            </div>
          )}

          {activeView.disambiguationNote && (
            <div className="rounded-sm border border-[#BBD5EE] bg-[#E8F2FC]/60 px-3 py-2 text-[11px] text-[#163D61]">
              <strong>Nota de desambiguação:</strong> {activeView.disambiguationNote}
            </div>
          )}

          {activeView.provenanceSummary.realCount === 0 && activeView.provenanceSummary.syntheticCount > 0 && (
            <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-2.5 text-xs text-[#5C3A00]">
              <strong>Atenção sobre a origem:</strong> Não foram obtidas informações oficiais válidas para este recorte. A análise apresenta valores simulados — utilize para exploração metodológica, não como diagnóstico oficial.
            </div>
          )}

          {activeView.emptyOrBlockReason && (
            <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-2.5 text-xs text-[#5C3A00]">
              <strong>Nota de estado do quadro:</strong> {formatMatrixBlockHuman(activeView.emptyOrBlockReason)}
            </div>
          )}

          {/* Tabela Bidimensional Linha × Coluna */}
          {activeView.rows.length > 0 && activeView.columns.length > 0 && (
            <div className="overflow-x-auto rounded-sm border border-[#CBD8E4]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CBD8E4] bg-[#F0F5FA] text-[#16324F]">
                    <th className="border-r border-[#CBD8E4] px-3 py-2 font-bold">
                      {activeView.rowGrainKeys.join(' · ') || 'Linha Analítica'}
                    </th>
                    {activeView.columns.map((col) => (
                      <th key={col.key} className="border-r border-[#E2E8F0] px-3 py-2 font-bold last:border-r-0">
                        <div>{cleanInternalCodes(col.label)}</div>
                        <div className="text-[10px] font-normal text-[#52657A]">
                          {col.unit ? `Unidade: ${col.unit} · ` : ''}
                          {col.role === 'DIMENSION'
                            ? 'Dimensão'
                            : col.role === 'DIFF'
                              ? 'Variação'
                              : col.role === 'MEASURE'
                                ? 'Medida'
                                : 'Contexto'}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeView.rows.map((row) => (
                    <tr key={row.rowKey} className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F7FAFC]">
                      <th className="border-r border-[#CBD8E4] bg-[#F9FBFD] px-3 py-2 font-semibold text-[#1E2F42]">
                        {row.rowLabel}
                      </th>
                      {activeView.columns.map((col) => {
                        const cell = row.cells[col.key];
                        if (!cell) {
                          return (
                            <td
                              key={col.key}
                              className="border-r border-[#E2E8F0] px-3 py-2 text-center text-[11px] text-[#52657A] last:border-r-0"
                            >
                              Sem dado disponível
                            </td>
                          );
                        }
                        const badgeCls =
                          cell.revoked || cell.cellKind === 'REVOKED' || cell.cellKind === 'CONFLICT'
                            ? 'border-[#D48484] bg-[#FDF2F2] text-[#7A2020]'
                            : cell.cellKind === 'DIMENSION' || col.role === 'DIMENSION'
                              ? 'border-[#CBD8E4] bg-[#F7FAFC] text-[#1E2F42]'
                              : cell.cellKind === 'EMPTY'
                                ? 'border-[#CBD8E4] bg-[#F8FAFC] text-[#52657A]'
                                : cell.operationalStatus === 'PASS' && cell.dataNature === 'REAL'
                                  ? 'border-[#9EC6B0] bg-[#EFF8F3] text-[#185C37]'
                                  : cell.operationalStatus === 'PASS' && cell.dataNature === 'SINTÉTICO'
                                    ? 'border-[#E6C98B] bg-[#FFF8E6] text-[#7A4B00]'
                                    : cell.operationalStatus === 'PASS'
                                      ? 'border-[#9EC0DE] bg-[#E8F2FC] text-[#163D61]'
                                      : 'border-[#E2A6A6] bg-[#FDF2F2] text-[#7A2020]';
                        return (
                          <td
                            key={col.key}
                            className="border-r border-[#E2E8F0] p-1.5 align-top last:border-r-0"
                          >
                            <button
                              type="button"
                              data-testid={`matrix-cell-btn-${cell.reportKey}`}
                              onClick={() => onOpenCellReport(cell.reportKey)}
                              title={cell.shortExplanation ?? `Inspecionar explicação de ${col.label}`}
                              aria-label={`${row.rowLabel}, ${col.label}: ${cell.formattedValue}`}
                              className={`flex w-full flex-col items-end rounded-sm border px-2.5 py-1.5 text-right transition-colors hover:outline hover:outline-1 hover:outline-[#1D4E7A] ${badgeCls}`}
                            >
                              <span className="font-mono text-xs font-bold">{cell.formattedValue}</span>
                              <span className="mt-0.5 text-[10px]">
                                {formatMatrixViewCellSublabel(cell, col.role)}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Resumos e Operações Elementares por Medida (Homogêneos por Unidade — WV12) */}
          {activeView.totals && Object.keys(activeView.totals).length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {Object.entries(activeView.totals).map(([colKey, totCell]) => (
                <button
                  key={colKey}
                  type="button"
                  data-testid={`matrix-total-btn-${totCell.reportKey}`}
                  onClick={() => onOpenCellReport(totCell.reportKey)}
                  title={totCell.shortExplanation ?? `Inspecionar resumo de ${colKey}`}
                  className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2.5 py-1 text-[11px] hover:border-[#1D4E7A] hover:bg-[#E8F2FC]"
                >
                  <span className="font-semibold text-[#16324F]">{cleanInternalCodes(colKey)}: </span>
                  <span className="font-mono font-bold text-[#1D4E7A]">{totCell.formattedValue}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 5. GRADE DA METAMATRIZ DIRECIONADA 20×20 K COMPLETA (P07 — MetaMatrixGrid)
 * ============================================================================ */
function formatDirectedRelationStatusHuman(rec: DirectedRelationExecutionRecord | undefined): string {
  if (!rec) return 'Não avaliada neste recorte';
  switch (rec.executionStatus) {
    case 'COMPATIBLE':
      return rec.isDiagonal ? 'Autotransformação na dimensão (não é identidade trivial)' : 'Compatível neste recorte';
    case 'PARTIALLY_EXECUTED':
      return 'Executada parcialmente (com partições em quarentena)';
    case 'BLOCKED_COMPAT_R':
      return 'Bloqueada por critério de compatibilidade ou duplicidade';
    case 'BLOCKED_CANDIDATE':
      return 'Bloqueada por fonte candidata não pactuada';
    case 'INSUFFICIENT_DATA':
      return 'Sem dados suficientes no recorte';
    case 'FORBIDDEN_UNCONTRACTED':
      return 'Sem contrato direto entre estas dimensões';
    case 'NOT_EVALUATED':
    default:
      return 'Não avaliada neste recorte (fora das dimensões selecionadas)';
  }
}

export const MetaMatrixGrid: React.FC<{
  task: AnalysisTaskRecord;
  onOpenCellReport: (reportKey: string) => void;
}> = ({ task, onOpenCellReport }) => {
  const relations = useMemo<DirectedRelationExecutionRecord[]>(
    () => task.directedRelations ?? [],
    [task.directedRelations],
  );

  const relMap = useMemo(() => {
    const map = new Map<string, DirectedRelationExecutionRecord>();
    for (const r of relations) {
      map.set(`${r.from}->${r.to}`, r);
    }
    return map;
  }, [relations]);

  const [filterInScopeOnly, setFilterInScopeOnly] = useState<boolean>(false);

  const displayedMatrices = useMemo(() => {
    if (!filterInScopeOnly) return MATRIX_IDS;
    const inScope = new Set(task.targetMatrices);
    return MATRIX_IDS.filter((m) => inScope.has(m));
  }, [filterInScopeOnly, task.targetMatrices]);

  return (
    <div
      data-testid="metamatrix-20x20-grid"
      className="space-y-3 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-4 text-xs text-[#1E2F42]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECF3] pb-2.5">
        <div>
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#16324F]">
            <Grid3X3 className="h-4 w-4 text-[#1D4E7A]" />
            Metamatriz Direcionada 20×20 K Completa (Linha = Origem → Coluna = Destino)
          </h4>
          <p className="mt-0.5 text-[11px] text-[#52657A]">
            Esta grade mostra todas as 400 relações direcionadas possíveis entre as 20 dimensões do SUS. A direção importa:
            cruzar A → B é diferente de B → A, e a diagonal principal representa transformação interna da própria dimensão.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#1E2F42]">
          <input
            type="checkbox"
            checked={filterInScopeOnly}
            onChange={(e) => setFilterInScopeOnly(e.target.checked)}
          />
          Mostrar apenas matrizes no escopo da tarefa ({task.targetMatrices.length})
        </label>
      </div>

      <div
        data-testid="metamatrix-guide-banner"
        className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 text-[11px] text-[#25364A]"
      >
        <strong>Como ler esta grade:</strong> escolha uma linha (dimensão de origem) e siga até a coluna (dimensão de destino).
        Clique em qualquer uma das 400 casas — inclusive nas não avaliadas ou bloqueadas — para ler o significado da relação,
        os 8 critérios de compatibilidade, a cardinalidade e o motivo exato do status.
      </div>

      <div className="flex flex-wrap gap-2 text-[11px]">
        <span className="rounded-sm border border-[#9EC6B0] bg-[#EFF8F3] px-2 py-0.5 font-semibold text-[#185C37]">
          → Compatível no recorte
        </span>
        <span className="rounded-sm border border-[#9EC0DE] bg-[#E8F2FC] px-2 py-0.5 font-semibold text-[#163D61]">
          ◐ Executada parcialmente (com quarentena)
        </span>
        <span className="rounded-sm border border-[#C3B1E1] bg-[#F3EEFA] px-2 py-0.5 font-semibold text-[#4C2C7A]">
          ⟳ Diagonal (autotransformação, não identidade)
        </span>
        <span className="rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] px-2 py-0.5 font-semibold text-[#7A2020]">
          ✕ Bloqueada por compatibilidade / duplicidade
        </span>
        <span className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-2 py-0.5 font-semibold text-[#7A4B00]">
          ! Sem dados suficientes no recorte
        </span>
        <span className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2 py-0.5 text-[#52657A]">
          ∅ Sem contrato direto
        </span>
        <span className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-0.5 text-[#52657A]">
          · Não avaliada neste recorte
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="border-collapse text-[11px]">
          <thead>
            <tr>
              <th className="border border-[#CBD8E4] bg-[#F0F5FA] px-2 py-1 text-left font-bold text-[#16324F]">
                Origem \ Destino
              </th>
              {displayedMatrices.map((colId) => (
                <th
                  key={colId}
                  title={formatMatrixNameHuman(colId)}
                  className="border border-[#CBD8E4] bg-[#F0F5FA] px-1.5 py-1 text-center font-mono font-bold text-[#1D4E7A]"
                >
                  {colId}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayedMatrices.map((rowId) => (
              <tr key={rowId}>
                <th
                  title={formatMatrixNameHuman(rowId)}
                  className="border border-[#CBD8E4] bg-[#F9FBFD] px-2 py-1 text-left font-mono font-bold text-[#1E2F42]"
                >
                  {rowId}
                </th>
                {displayedMatrices.map((colId) => {
                  const rec = relMap.get(`${rowId}->${colId}`);
                  const reportKey = rec?.reportKey ?? `K::${rowId}::${colId}`;
                  const isDiag = rowId === colId;
                  let cls = 'bg-[#FFFFFF] text-[#8FA2B5]';
                  let glyph = '·';
                  if (rec) {
                    if (rec.executionStatus === 'COMPATIBLE') {
                      cls = isDiag
                        ? 'bg-[#F3EEFA] text-[#4C2C7A] font-bold'
                        : 'bg-[#EFF8F3] text-[#185C37] font-bold';
                      glyph = isDiag ? '⟳' : '→';
                    } else if (rec.executionStatus === 'PARTIALLY_EXECUTED') {
                      cls = 'bg-[#E8F2FC] text-[#163D61] font-bold';
                      glyph = '◐';
                    } else if (rec.executionStatus === 'BLOCKED_COMPAT_R' || rec.executionStatus === 'BLOCKED_CANDIDATE') {
                      cls = 'bg-[#FDF2F2] text-[#7A2020] font-bold';
                      glyph = '✕';
                    } else if (rec.executionStatus === 'INSUFFICIENT_DATA') {
                      cls = 'bg-[#FFF8E6] text-[#7A4B00] font-semibold';
                      glyph = '!';
                    } else if (rec.executionStatus === 'NOT_EVALUATED') {
                      cls = 'bg-[#FFFFFF] text-[#94A3B8]';
                      glyph = '·';
                    } else {
                      cls = 'bg-[#F7FAFC] text-[#8FA2B5]';
                      glyph = isDiag ? '⟳' : '∅';
                    }
                  }
                  const statusHuman = formatDirectedRelationStatusHuman(rec);
                  const ariaText = `Linha ${rowId} (${formatMatrixNameHuman(rowId)}) para Coluna ${colId} (${formatMatrixNameHuman(colId)}): ${statusHuman}`;
                  return (
                    <td key={colId} className="border border-[#CBD8E4] p-0">
                      <button
                        type="button"
                        data-testid={`k-grid-cell-${rowId}-${colId}`}
                        onClick={() => onOpenCellReport(reportKey)}
                        aria-label={ariaText}
                        title={ariaText}
                        className={`block h-6 w-8 text-center transition-colors hover:outline hover:outline-1 hover:outline-[#1D4E7A] ${cls}`}
                      >
                        {glyph}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. WORKSPACE INTEGRADO DE WEB DATA VISUALIZATION (P10–P11)
 * ============================================================================ */
const VIZ_KIND_TABS: Array<{ kind: VisualizationKind; label: string }> = [
  { kind: 'DYNAMIC_TABLE', label: 'Tabela de Matrizes e Projeções' },
  { kind: 'METAMATRIX_K_GRAPH', label: 'Metamatriz Direcionada 20×20 K' },
  { kind: 'BAR_COMPARISON', label: 'Gráfico de Comparação Territorial / Indicadores' },
  { kind: 'TIME_SERIES_LINE', label: 'Série Temporal e Variação' },
  { kind: 'STACKED_COMPOSITION', label: 'Cobertura (Oficiais, Simulados e Lacunas)' },
  { kind: 'MATRIX_HEATMAP', label: 'Ranking de Cenários e Hiperarestas H1–H5' },
];

export const AnalysisVisualizationWorkspace: React.FC<{
  task: AnalysisTaskRecord;
  onRevokeRoot?: (rootId: string, reason: string) => Promise<void>;
}> = ({ task }) => {
  const [activeVizKind, setActiveVizKind] = useState<VisualizationKind>('DYNAMIC_TABLE');
  const [selectedMatrixId, setSelectedMatrixId] = useState<string>(task.targetMatrices[0] ?? 'MI01');
  const [selectedUnitFilter, setSelectedUnitFilter] = useState<string>('ALL');

  const {
    activeReport,
    loadingReport,
    reportError,
    openReportKey,
    closeReport,
  } = useCellReportInspector(task);

  const distinctUnits = useMemo(() => {
    const set = new Set<string>();
    for (const c of task.cells) {
      if (c.unit) set.add(c.unit);
    }
    return Array.from(set);
  }, [task.cells]);

  useEffect(() => {
    if (distinctUnits.length > 0 && selectedUnitFilter === 'ALL') {
      setSelectedUnitFilter(distinctUnits[0]);
    }
  }, [distinctUnits, selectedUnitFilter]);

  const numericCellsForSelectedUnit = useMemo(() => {
    return task.cells.filter(
      (c) =>
        typeof c.value === 'number' &&
        Number.isFinite(c.value) &&
        c.value_defined_mask === 1 &&
        c.admissibility_mask === 1 &&
        !c.revoked &&
        (selectedUnitFilter === 'ALL' || c.unit === selectedUnitFilter),
    );
  }, [task.cells, selectedUnitFilter]);

  const maxAbsVal = useMemo(() => {
    const vals = numericCellsForSelectedUnit.map((c) => Math.abs(Number(c.value)));
    return vals.length > 0 ? Math.max(...vals, 1) : 1;
  }, [numericCellsForSelectedUnit]);

  const projAndDiffReports = useMemo(() => {
    if (!task.cellReportsByKey) return [];
    return Object.values(task.cellReportsByKey).filter(
      (r) => r.targetKind === 'PROJECTION_CELL',
    );
  }, [task.cellReportsByKey]);

  const comparativeViews = useMemo(() => {
    return (task.matrixViews ?? []).filter(
      (v) => v.viewKind === 'TEMPORAL_COMPARISON' || v.viewKind === 'TERRITORIAL_COMPARISON',
    );
  }, [task.matrixViews]);

  return (
    <div data-testid="analysis-visualization-workspace" className="space-y-4">
      {/* Barra de seleção de visualização Web Data Visualization (P10) */}
      <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#16324F]">
            <BarChart3 className="h-4 w-4 text-[#1D4E7A]" />
            Roteador de Visualizações Analíticas e Gráficos Interativos
          </div>
          <span className="text-[11px] text-[#52657A]">
            Todo ponto, barra, célula ou posição da metamatriz abre uma explicação completa ao ser clicado.
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {VIZ_KIND_TABS.map((tab) => (
            <button
              key={tab.kind}
              type="button"
              data-testid={`viz-tab-${tab.kind}`}
              onClick={() => setActiveVizKind(tab.kind)}
              className={`rounded-sm border px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeVizKind === tab.kind
                  ? 'border-[#1D4E7A] bg-[#1D4E7A] text-[#FFFFFF]'
                  : 'border-[#CBD8E4] bg-[#F7FAFC] text-[#1E2F42] hover:bg-[#E8F2FC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. TABELA DE MATRIZES E PROJEÇÕES */}
      {activeVizKind === 'DYNAMIC_TABLE' && (
        <MatrixDataGrid
          task={task}
          selectedMatrixId={selectedMatrixId}
          onSelectMatrixId={setSelectedMatrixId}
          onOpenCellReport={(rk) => void openReportKey(rk)}
        />
      )}

      {/* 2. METAMATRIZ DIRECIONADA 20×20 K */}
      {activeVizKind === 'METAMATRIX_K_GRAPH' && (
        <MetaMatrixGrid task={task} onOpenCellReport={(rk) => void openReportKey(rk)} />
      )}

      {/* 3. GRÁFICO DE BARRAS HOMOGÊNEO POR UNIDADE (P10.2 / WV25) */}
      {activeVizKind === 'BAR_COMPARISON' && (
        <div
          data-testid="viz-territorial-bar"
          className="space-y-3 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-4 text-xs text-[#1E2F42]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECF3] pb-2">
            <div>
              <h4 className="font-bold text-[#16324F]">
                Gráfico de Barras por Unidade Homogênea (Base Zero · Sem Mistura de Unidades)
              </h4>
              <p className="text-[11px] text-[#52657A]">
                Cada eixo agrupa exclusivamente medidas com a mesma unidade, excluindo valores ausentes ou revogados.
                Clique em qualquer barra para abrir o relatório analítico completo.
              </p>
            </div>
            {distinctUnits.length > 0 && (
              <div className="flex items-center gap-1.5">
                <label className="font-semibold text-[#52657A]">Unidade do eixo:</label>
                <select
                  value={selectedUnitFilter}
                  onChange={(e) => setSelectedUnitFilter(e.target.value)}
                  className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2 py-1 text-xs font-semibold text-[#16324F]"
                >
                  {distinctUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {numericCellsForSelectedUnit.length === 0 ? (
            <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-xs text-[#5C3A00]">
              Não há valores numéricos válidos e não revogados para construir o gráfico na unidade selecionada neste recorte.
            </div>
          ) : (
            <div className="space-y-2">
              {numericCellsForSelectedUnit.every((c) => c.data_nature !== 'REAL') && (
                <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-2.5 text-xs text-[#5C3A00]">
                  <strong>Aviso de origem:</strong> nenhum registro oficial válido foi utilizado neste gráfico; todas as barras representam valores simulados para apoio metodológico.
                </div>
              )}
              {numericCellsForSelectedUnit.map((c) => {
                const val = Number(c.value);
                const widthPct = val === 0 ? 2 : Math.max(4, Math.min(100, Math.round((Math.abs(val) / maxAbsVal) * 100)));
                return (
                  <button
                    key={c.cell_id}
                    type="button"
                    data-testid={`chart-bar-${c.cell_id}`}
                    onClick={() => void openReportKey(`CELL::${c.cell_id}`)}
                    className="block w-full rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] p-2.5 text-left transition-colors hover:border-[#1D4E7A] hover:bg-[#E8F2FC]/50"
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#16324F]">
                        {formatMatrixNameHuman(c.matrix_id)} — {cleanInternalCodes(c.variable_name)} · {c.territory} ({c.period})
                      </span>
                      <span className="font-mono font-bold text-[#1D4E7A]">
                        {val.toLocaleString('pt-BR')} {c.unit} · {formatDataNatureShort(c.data_nature)}
                        {val === 0 ? ' (zero medido)' : ''}
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-sm bg-[#E2E8F0]">
                      <div
                        className={`h-3 rounded-sm ${
                          c.data_nature === 'REAL' ? 'bg-[#1D4E7A]' : 'bg-[#C98A27]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[10px] text-[#52657A]">
                      {formatEpistemicStateShort(c.epistemic_state)} · estrato {c.stratum}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. SÉRIE TEMPORAL E OPERAÇÕES ELEMENTARES (TIME_SERIES_LINE) */}
      {activeVizKind === 'TIME_SERIES_LINE' && (
        <div
          data-testid="viz-time-series"
          className="space-y-3 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-4 text-xs text-[#1E2F42]"
        >
          <div>
            <h4 className="font-bold text-[#16324F]">
              Comparações Temporais / Territoriais e Operações Elementares Auditadas
            </h4>
            <p className="mt-0.5 text-[11px] text-[#52657A]">
              Exibe variações, totais e diferenças calculadas apenas sobre dados admissíveis, sem substituir lacunas por zero.
            </p>
          </div>
          {comparativeViews.length > 0 && (
            <div className="space-y-1.5 rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3 text-[11px]">
              <div className="font-bold text-[#16324F]">Visões comparativas disponíveis no recorte:</div>
              {comparativeViews.map((cv) => (
                <div key={cv.viewId} className="text-[#31465B]">
                  <strong>{cv.title}:</strong> {cv.explanation?.shortAnswer ?? cv.subtitle}
                </div>
              ))}
            </div>
          )}
          {projAndDiffReports.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {projAndDiffReports.map((opRep) => (
                <button
                  key={opRep.reportKey}
                  type="button"
                  data-testid={`elementary-op-card-${opRep.reportKey}`}
                  onClick={() => void openReportKey(opRep.reportKey)}
                  className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] p-3 text-left hover:border-[#1D4E7A] hover:bg-[#E8F2FC]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#16324F]">
                      {formatMatrixNameHuman(opRep.identification.matrixId ?? '')} — {opRep.identification.fieldLabel}
                    </span>
                    <span className="font-mono font-bold text-[#1D4E7A]">
                      {opRep.valueAndSemantics.formattedValue}
                    </span>
                  </div>
                  {opRep.explanation?.shortAnswer && (
                    <div className="mt-1 text-[11px] font-medium text-[#1E2F42]">
                      {opRep.explanation.shortAnswer}
                    </div>
                  )}
                  <div className="mt-1 font-mono text-[11px] text-[#52657A]">
                    {opRep.formulaAndCalculation.stepByStepSubstitution}
                  </div>
                  {opRep.explanation?.coverageAndQuality?.coverageText && (
                    <div className="mt-1 text-[10px] text-[#52657A]">
                      {opRep.explanation.coverageAndQuality.coverageText}
                    </div>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] p-3 text-[#52657A]">
              Clique em qualquer célula nas tabelas para inspecionar sua fórmula, cobertura e explicação passo a passo.
            </div>
          )}
        </div>
      )}

      {/* 5. DECOMPOSIÇÃO DE COBERTURA (STACKED_COMPOSITION) */}
      {activeVizKind === 'STACKED_COMPOSITION' && (
        <div
          data-testid="viz-coverage-waterfall"
          className="space-y-3 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-4 text-xs text-[#1E2F42]"
        >
          <h4 className="font-bold text-[#16324F]">
            Decomposição de Cobertura por Item Planejado (Oficiais, Simulados e Lacunas)
          </h4>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#52657A]">Total Planejado</div>
              <div className="text-base font-bold text-[#16324F]">
                {task.coverageBreakdown?.total_required_keys ?? task.requiredCellSpecs?.length ?? 0}
              </div>
            </div>
            <div className="rounded-sm border border-[#9EC6B0] bg-[#EFF8F3] p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#185C37]">Oficial Verificado</div>
              <div className="text-base font-bold text-[#185C37]">
                {task.coverageBreakdown?.real_keys_count ?? 0}
              </div>
            </div>
            <div className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#7A4B00]">Simulado Rotulado</div>
              <div className="text-base font-bold text-[#7A4B00]">
                {task.coverageBreakdown?.synthetic_keys_count ?? 0}
              </div>
            </div>
            <div className="rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#7A2020]">Lacuna sem Informação</div>
              <div className="text-base font-bold text-[#7A2020]">
                {task.coverageBreakdown?.blocked_keys_count ?? 0}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            {(task.coverageBreakdown?.entries ?? []).map((entry) => (
              <button
                key={entry.spec_key}
                type="button"
                onClick={() =>
                  void openReportKey(entry.cell_id ? `CELL::${entry.cell_id}` : `SPEC::${entry.spec_key}`)
                }
                className="flex w-full flex-wrap items-center justify-between gap-2 rounded-sm border border-[#E2E8F0] bg-[#F7FAFC] px-3 py-2 text-left hover:border-[#1D4E7A] hover:bg-[#E8F2FC]"
              >
                <div>
                  <span className="font-mono font-bold text-[#1D4E7A]">[{entry.matrix_id}]</span>{' '}
                  <span className="font-semibold">{cleanInternalCodes(entry.variable_id)}</span>{' '}
                  <span className="text-[11px] text-[#52657A]">({entry.spec_key})</span>
                </div>
                <span className="text-[11px] font-semibold text-[#1D4E7A]">
                  {entry.bucket === 'Q_REAL'
                    ? 'Oficial verificado'
                    : entry.bucket === 'Q_SYNTH'
                      ? 'Simulado rotulado'
                      : 'Lacuna sem informação'}{' '}
                  — Inspecionar relatório
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 6. HIPERARESTAS H1–H5 E CENÁRIOS (MATRIX_HEATMAP) */}
      {activeVizKind === 'MATRIX_HEATMAP' && (
        <div
          data-testid="viz-scenario-hyperedges"
          className="space-y-3 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-4 text-xs text-[#1E2F42]"
        >
          <h4 className="font-bold text-[#16324F]">
            Avaliação de Hiperarestas Multi-Matriz (H1–H5) e Alternativas (P07.4)
          </h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(task.hyperedgeEvaluations ?? []).map((h) => (
              <button
                key={h.hyperedgeId}
                type="button"
                data-testid={`hyperedge-card-${h.hyperedgeId}`}
                onClick={() => void openReportKey(`HYPEREDGE::${h.hyperedgeId}`)}
                className={`rounded-sm border p-3 text-left hover:outline hover:outline-1 hover:outline-[#1D4E7A] ${
                  h.admissible
                    ? 'border-[#9EC6B0] bg-[#EFF8F3] text-[#185C37]'
                    : 'border-[#E6C98B] bg-[#FFF8E6] text-[#5C3A00]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {h.hyperedgeId} — {h.name}
                  </span>
                  <span className="font-mono text-[11px] font-bold">
                    {h.admissible ? 'SATISFEITA' : h.vetos.length > 0 ? 'VETO ATIVO' : h.status}
                  </span>
                </div>
                <div className="mt-1 text-[11px]">
                  Presentes: {h.presentMatrices.join(', ') || 'Nenhuma'} · Ausentes:{' '}
                  {h.missingMatrices.join(', ') || 'Nenhuma'}
                </div>
                {h.blockers.length > 0 && (
                  <div className="mt-1 text-[11px]">
                    {h.blockers.map((b) => formatMatrixBlockHuman(b)).join(' · ')}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Painel do Relatório Analítico Universal da Célula Selecionada (P09) */}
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
