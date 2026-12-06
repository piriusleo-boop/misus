/**
 * MISUS — Frontend API Client
 * Strict separation: read-only GETs never trigger analyses or external source queries.
 * All executions happen only via explicit user-triggered POST requests.
 */
import type {
  AccessRecord,
  AnalysisTaskRecord,
  AutoJobProgress,
  CorpusReadReport,
  CrossAuditDossierReport,
  DataLayer,
  DatasetCatalogEntry,
  FinalAcceptanceReport,
  FullVerificationSuiteReport,
  GeminiProposalBundle,
  MISUSDataCell,
  OECDCompositeInput,
  OECDCompositeResult,
  OrchestrationPolicy,
  RuleEntry,
  ScenarioEvaluationResult,
  ScientificMethodCatalogSummary,
  SyncJobReport,
  Territory,
  TokenBudgetState,
  TokenCheckpoint,
} from '../../shared/contracts/misus.ts';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const text = await resp.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Resposta inválida do servidor (${resp.status}).`);
  }
  if (!resp.ok) {
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `Erro HTTP ${resp.status}`;
    throw new Error(errMsg);
  }
  return parsed as T;
}

export interface HealthResponse {
  app: string;
  status: string;
  autoExecutionDisabled: boolean;
  satyaActive: boolean;
  releaseGlobal: boolean;
  kernelVersion: string;
  corpusImported: boolean;
  corpusFilesCount: number;
  corpusSnapshotHash?: string | null;
  corpusReceiptsVerified?: boolean;
  tasksExecutedCount: number;
  demoModeActive: boolean;
  geminiConfigured: boolean;
  freshnessMaxAgeDays: number;
}

export const misusApi = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),
  getCatalogs: () => requestJson<Record<string, unknown>>('/api/catalogs'),
  getProtocolsStatus: () =>
    requestJson<{ imported: boolean; receipts?: unknown; report: CorpusReadReport | null }>('/api/protocols/status'),
  importProtocols: () => requestJson<CorpusReadReport>('/api/protocols/import', { method: 'POST' }),
  getRules: (params: { category?: string; docId?: string; search?: string; offset?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set('category', params.category);
    if (params.docId) qs.set('docId', params.docId);
    if (params.search) qs.set('search', params.search);
    if (params.offset !== undefined) qs.set('offset', String(params.offset));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    return requestJson<{ total: number; totalMatched?: number; rules: RuleEntry[] }>(`/api/protocols/rules?${qs.toString()}`);
  },
  getSourceRecords: () => requestJson<{ records: AccessRecord[] }>('/api/sources/records'),
  resolveSource: (sourceId: string) =>
    requestJson<{ record: AccessRecord; samplePayload: unknown }>('/api/sources/resolve', {
      method: 'POST',
      body: JSON.stringify({ sourceId }),
    }),
  getDataCells: () =>
    requestJson<{
      layers: Record<DataLayer, MISUSDataCell[]>;
      quarantine: Array<{ cell: Partial<MISUSDataCell>; reason: string; timestamp: string }>;
    }>('/api/data/cells'),
  generateSynthetic: (body: { territory: string; period: string; seed: number; method: string }) =>
    requestJson<{ cells: MISUSDataCell[]; qualityGate: { passed: boolean; checks: string[] } }>(
      '/api/data/generate-synthetic',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  executeMetamatrix: (body: { fromMatrix: string; toMatrix: string; leftKeys?: string[]; rightKeys?: string[]; strictFactualMode?: boolean }) =>
    requestJson<Record<string, unknown>>('/api/metamatrix/execute', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  executeTaskCrossing: (body: {
    taskId: string;
    fromMatrix: string;
    toMatrix: string;
    fromCellIds?: string[];
    toCellIds?: string[];
    bridgeWeights?: Array<{ fromKey: string; toKey: string; weight: number }>;
  }) =>
    requestJson<Record<string, unknown>>('/api/metamatrix/execute', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  evaluateScenarios: (body: {
    lambdaThreshold: number;
    omega0Only: boolean;
    dataNature: string;
    seed: number;
    useIsolatedDemoFixture?: boolean;
  }) =>
    requestJson<{ plans: ScenarioEvaluationResult[] }>('/api/scenarios/evaluate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  computeOECD: (body: OECDCompositeInput) =>
    requestJson<OECDCompositeResult>('/api/indicators/compute', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  evaluateMath: (body: Record<string, unknown>) =>
    requestJson<Record<string, unknown>>('/api/math/evaluate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listTasks: () => requestJson<{ tasks: AnalysisTaskRecord[] }>('/api/tasks'),
  createTask: (body: Record<string, unknown>) =>
    requestJson<AnalysisTaskRecord>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeInTask: (taskId: string, rootId: string, reason: string) =>
    requestJson<{
      taskId: string;
      revocationId: string;
      revokedEvidenceIds: string[];
      revokedClaimIds: string[];
      revokedCellIds: string[];
      revokedOperationIds: string[];
      revokedMatrixIds: string[];
      revokedIndicatorIds: string[];
      revokedSynthesisIds: string[];
      revokedReportIds: string[];
      revokedNodeIds: string[];
      preservedIndependentNodeIds: string[];
      preservedByAlternativeWayIds: string[];
      exportBlocked: boolean;
      updatedSatyaReport: AnalysisTaskRecord['satyaReport'];
    }>(`/api/results/${encodeURIComponent(taskId)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ rootId, reason }),
    }),
  getMethodCatalog: () => requestJson<ScientificMethodCatalogSummary>('/api/methods/catalog'),
  getSecurityStatus: () => requestJson<Record<string, unknown>>('/api/security/status'),
  getUsage: () => requestJson<TokenBudgetState>('/api/usage'),
  getUsageCheckpoints: () =>
    requestJson<{ total: number; truncated: boolean; checkpoints: TokenCheckpoint[] }>('/api/usage/checkpoints'),
  updateUsagePolicy: (body: Record<string, unknown>) =>
    requestJson<{ usage: TokenBudgetState; freshnessMaxAgeDays: number }>('/api/usage/policy', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  runTests: () =>
    requestJson<FullVerificationSuiteReport>('/api/tests/run', { method: 'POST' }),
  getCrossAuditStatus: () =>
    requestJson<{ executed: boolean; report: CrossAuditDossierReport | null }>('/api/audit/cross'),
  runCrossAudit: () =>
    requestJson<CrossAuditDossierReport>('/api/audit/cross/run', { method: 'POST' }),
  fetchCrossAuditExport: async (format: 'markdown' | 'json'): Promise<string> => {
    const resp = await fetch(`/api/audit/cross/export?format=${format}`);
    if (!resp.ok) {
      const text = await resp.text();
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed?.error) throw new Error(parsed.error);
      } catch (e) {
        if (e instanceof Error && e.message && !e.message.includes('JSON')) throw e;
      }
      throw new Error(`Erro ao exportar auditoria cruzada (${resp.status})`);
    }
    return resp.text();
  },
  getClosureStatus: () =>
    requestJson<{ executed: boolean; report: FinalAcceptanceReport | null }>('/api/audit/closure'),
  runAcceptanceClosure: () =>
    requestJson<FinalAcceptanceReport>('/api/audit/closure/run', { method: 'POST' }),
  fetchClosureExport: async (format: 'markdown' | 'json'): Promise<string> => {
    const resp = await fetch(`/api/audit/closure/export?format=${format}`);
    if (!resp.ok) {
      const text = await resp.text();
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed?.error) throw new Error(parsed.error);
      } catch (e) {
        if (e instanceof Error && e.message && !e.message.includes('JSON')) throw e;
      }
      throw new Error(`Erro ao exportar termo P20 (${resp.status})`);
    }
    return resp.text();
  },
  fetchReportText: async (taskId: string, format: 'markdown' | 'csv' | 'json' | 'html'): Promise<string> => {
    const resp = await fetch(`/api/reports/${encodeURIComponent(taskId)}?format=${format}`);
    if (!resp.ok) {
      const text = await resp.text();
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed?.error) throw new Error(parsed.error);
      } catch (e) {
        if (e instanceof Error && e.message && !e.message.includes('JSON')) throw e;
      }
      throw new Error(`Erro ao gerar relatório (${resp.status})`);
    }
    return resp.text();
  },
  // MISUS-AUTO-DATA-1.0 endpoints
  getTerritories: (params?: { q?: string; type?: string; ufCode?: string; parentId?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.type && params.type !== 'ALL') qs.set('type', params.type);
    if (params?.ufCode) qs.set('ufCode', params.ufCode);
    if (params?.parentId) qs.set('parentId', params.parentId);
    if (params?.limit) qs.set('limit', String(params.limit));
    return requestJson<{
      stats: {
        catalogVersion: string;
        totalTerritories: number;
        byType: Record<string, number>;
        liveSyncedMunicipalitiesCount: number;
        liveSyncedHealthRegionsCount: number;
        fullNationalMunicipalitiesLoaded: boolean;
        lastSyncedAt: string | null;
      };
      territories: Territory[];
    }>(`/api/territories?${qs.toString()}`);
  },
  syncTerritories: (body?: { territoryId?: string; forceRefresh?: boolean }) =>
    requestJson<{ stats: Record<string, unknown>; syncReport: SyncJobReport }>('/api/territories/sync', {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),
  getDatasets: () =>
    requestJson<{
      datasets: DatasetCatalogEntry[];
      cache: Array<{
        cacheKey: string;
        datasetId: string;
        competence: string;
        cachedAt: string;
        watermark: string | null;
        cellsCount: number;
      }>;
      accessLedger: AccessRecord[];
      syncHistory: SyncJobReport[];
    }>('/api/datasets'),
  syncOfficialData: (body: {
    territoryId?: string;
    territoryQuery?: string;
    period?: string;
    profileId?: string;
    explicitMatrices?: string[];
    datasetIds?: string[];
    forceRefresh?: boolean;
    jobKey?: string;
  }) =>
    requestJson<{ job: AutoJobProgress; report: SyncJobReport; reusedIdempotent: boolean }>('/api/data/sync', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  runAutomatedAnalysis: (body: {
    purpose?: string;
    dataAccess?: 'LOCAL_SNAPSHOT' | 'AUTHORIZED_REFRESH';
    profileId?: string;
    territoryId?: string;
    territoryQuery?: string;
    period?: string;
    question?: string;
    orchestrationPolicy?: OrchestrationPolicy;
    explicitMatrices?: string[];
    omega0Only?: boolean;
    useGemini?: boolean;
    enableSearchGrounding?: boolean;
    forceRefresh?: boolean;
    seed?: number;
    jobKey?: string;
  }) =>
    requestJson<{ job: AutoJobProgress; task: AnalysisTaskRecord; reusedIdempotent: boolean }>(
      '/api/automation/analyze',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),
  getAutomationJobs: () => requestJson<{ jobs: AutoJobProgress[] }>('/api/automation/jobs'),
  cancelAutomationJob: (jobId: string) =>
    requestJson<{ cancelled: boolean; progress: AutoJobProgress | null; reason: string }>(
      `/api/automation/jobs/${encodeURIComponent(jobId)}/cancel`,
      { method: 'POST', body: JSON.stringify({}) },
    ),
  proposeWithGemini: (body: {
    question: string;
    profileId?: string;
    territoryQuery?: string;
    periodHint?: string;
    enableSearchGrounding?: boolean;
    forceDeterministic?: boolean;
  }) =>
    requestJson<GeminiProposalBundle>('/api/ai/propose', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
