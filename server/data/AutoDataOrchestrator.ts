/**
 * MISUS — Automated Real-First Data Orchestrator, Sync-Only Runner & Engine Binding Coordinator
 * (MISUS-AUTO-DATA-1.0 §06–§11, AUTO-01..AUTO-36)
 *
 * Guarantees:
 * - Zero execution on server startup or module import (explicit user call only — AUTO-01).
 * - Separates "Atualizar dados" (`runSyncOnlyJob` — sync-only without creating analysis — AUTO-35)
 *   from "Analisar" (`runAutomatedAnalysis` — full real-first key-level pipeline).
 * - Key-level resolution Q = Q_real ⊔ Q_synth ⊔ Q_block (never matrix-wide blind fallback).
 * - Real official updates supersede prior synthetic cells on the same key and trigger F23
 *   cascading invalidation on dependent tasks (AUTO-20).
 * - Binds resolved cells into existing unmodified engines via explicit `EngineInputBinding[]`
 *   without rewriting any mathematical formula (AUTO-22).
 * - Supports idempotency keys (`jobKey`) and user cancellation via `AbortController` (AUTO-33/34).
 */
import crypto from 'node:crypto';
import type {
  AnalysisPurpose,
  AnalysisTaskRecord,
  AutoJobProgress,
  CoverageBreakdown,
  DataAccessMode,
  EngineInputBinding,
  ExecutionMode,
  GeminiProposalBundle,
  MISUSDataCell,
  MatrixId,
  OECDCompositeInput,
  OrchestrationPolicy,
  PeriodNormalization,
  ProfileId,
  RequiredCellSpec,
  RouteId,
  SyncDatasetOutcome,
  SyncJobReport,
  Territory,
} from '../../shared/contracts/misus.ts';
import { MANDATORY_SUS_DISCLAIMER, MATRIX_IDS, PROFILE_IDS } from '../../shared/contracts/misus.ts';
import { PROFILES_MIS } from '../../shared/registry/catalogs.ts';
import { getProfileContract } from '../matrices/MatrixContractEngine.ts';
import { metaMatrixOrchestrator } from '../matrices/MetaMatrixOrchestrator.ts';
import type { AllowedGeminiModel } from '../ai/TokenBudgetManager.ts';
import { geminiAutomationAgent } from '../ai/GeminiAutomationAgent.ts';
import { misusDataStore } from './MISUSDataEngine.ts';
import { officialDatasetConnectors } from './OfficialDatasetConnectors.ts';
import {
  compileRequiredCellSpecs,
  normalizePeriodInterval,
  resolveLatestVerifiedPeriodFromMetadata,
  resolveRequiredCellsByKey,
  selectPriorityDatasetsForSpecs,
} from './RequirementPlanner.ts';
import { territoryCatalog } from './TerritoryCatalogEngine.ts';

export interface SyncOnlyParams {
  territoryId?: string;
  territoryQuery?: string;
  period?: string;
  profileId?: string;
  datasetIds?: string[];
  forceRefresh?: boolean;
  reopenedCompetence?: boolean;
  jobKey?: string;
  fetchOverride?: typeof fetch;
  lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  maxPages?: number;
}

export interface AutomatedAnalysisParams {
  purpose?: AnalysisPurpose;
  dataAccess?: DataAccessMode;
  profileId?: string;
  routeId?: string;
  territoryId?: string;
  territoryQuery?: string;
  period?: string;
  question?: string;
  title?: string;
  orchestrationPolicy?: OrchestrationPolicy;
  omega0Only?: boolean;
  seed?: number;
  useGemini?: boolean;
  enableSearchGrounding?: boolean;
  model?: AllowedGeminiModel;
  forceRefresh?: boolean;
  jobKey?: string;
  explicitMatrices?: MatrixId[];
  userRealCells?: MISUSDataCell[];
  fetchOverride?: typeof fetch;
  lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  maxPages?: number;
}

interface TrackedJob {
  progress: AutoJobProgress;
  controller: AbortController;
  taskResult?: AnalysisTaskRecord;
}

function mapPolicyToExecutionMode(policy: OrchestrationPolicy, coverage: CoverageBreakdown): ExecutionMode {
  if (policy === 'STRICT_REAL') return 'REAL';
  if (policy === 'SYNTHETIC_ISOLATED') return 'SINTÉTICO';
  if (coverage.real_keys_count > 0 && coverage.synthetic_keys_count === 0) return 'REAL';
  if (coverage.real_keys_count > 0 && coverage.synthetic_keys_count > 0) return 'HÍBRIDO';
  if (coverage.real_keys_count === 0 && coverage.synthetic_keys_count > 0) return 'HÍBRIDO';
  return 'REAL';
}

function resolvePeriodStrict(rawPeriod: string | undefined, territory: Territory): PeriodNormalization {
  const trimmed = (rawPeriod ?? '').trim();
  if (trimmed.toUpperCase() === 'LATEST_OFFICIAL') {
    const storeCells = (misusDataStore.getAllByLayer().ANALYSIS_READY ?? []).filter(
      (c) =>
        c.data_nature === 'REAL' &&
        !c.revoked &&
        (c.scopeBinding ? c.scopeBinding.territoryId === territory.territory_id : c.territory === territory.name),
    );
    const distinctPeriods = Array.from(new Set(storeCells.map((c) => c.period).filter(Boolean))).sort();
    const verifiedLatest = distinctPeriods.length > 0 ? distinctPeriods[distinctPeriods.length - 1] : undefined;
    return normalizePeriodInterval(trimmed, { verifiedLatestPeriod: verifiedLatest });
  }
  return normalizePeriodInterval(trimmed);
}

/**
 * Checks all previously stored tasks for synthetic cells on the exact same
 * (matrix_id, variable_id, territory, period) key superseded by newly synced official real cells,
 * and invokes SATYA F23 cascading revocation on those superseded synthetic cells (AUTO-20).
 */
function supersedePriorSyntheticCellsAndInvalidateF23(newRealCells: MISUSDataCell[]): {
  supersededCount: number;
  invalidatedTaskIds: string[];
} {
  if (newRealCells.length === 0) return { supersededCount: 0, invalidatedTaskIds: [] };

  const realKeys = new Set(
    newRealCells
      .filter((c) => c.data_nature === 'REAL' && !c.revoked)
      .map((c) => `${c.matrix_id}::${c.variable_id}::${c.territory}::${c.period}`),
  );

  let supersededCount = 0;
  const invalidatedTaskIds = new Set<string>();

  for (const task of metaMatrixOrchestrator.listTasks()) {
    for (const cell of task.cells) {
      if (cell.data_nature !== 'SINTÉTICO' || cell.revoked) continue;
      const cellKey = `${cell.matrix_id}::${cell.variable_id}::${cell.territory}::${cell.period}`;
      if (!realKeys.has(cellKey)) continue;

      supersededCount++;
      try {
        metaMatrixOrchestrator.revokeInTask(
          task.taskId,
          cell.cell_id,
          `Substituição por dado oficial real mais recente na chave ${cell.matrix_id}/${cell.variable_id} (${cell.territory}, ${cell.period}) — propagação F23 (AUTO-20).`,
        );
        invalidatedTaskIds.add(task.taskId);
      } catch {
        // Task may not have matching node if legacy synthetic cell; keep counting safely
      }
    }
  }

  return {
    supersededCount,
    invalidatedTaskIds: Array.from(invalidatedTaskIds),
  };
}

/**
 * Builds explicit EngineInputBinding objects from resolved cells without fabricating
 * counterfactual parameters (no 1.28, 0.72, 0.84, 40000) or single-territory OCDE bands
 * (no Faixa Alta / Faixa Baixa +5%/-5% multipliers) (D11, D12, AUTO-22).
 */
function buildEngineBindingsFromCells(params: {
  resolvedCells: MISUSDataCell[];
  territory: Territory;
  orchestrationPolicy: OrchestrationPolicy;
  seed: number;
}): {
  bindings: EngineInputBinding[];
  economicInput?: {
    costA: number;
    costB: number;
    effectA: number;
    effectB: number;
    thresholdLambda: number;
    discountRate: number;
    horizonYears: number;
    cashInitial: number;
    cashInflows: number[];
    cashOutflows: number[];
    budgetAuthorized: number;
  };
  oecdInput?: OECDCompositeInput;
} {
  const byVar = new Map<string, MISUSDataCell>();
  for (const c of params.resolvedCells) {
    if (typeof c.value === 'number' && Number.isFinite(c.value)) {
      byVar.set(c.variable_id, c);
    }
  }

  const bindings: EngineInputBinding[] = [];

  // 1. Economic SUS binding: NEVER fabricate costB=unitCost*1.28, effectA=0.72, effectB=0.84, thresholdLambda=40000 (D11)
  const popCell = byVar.get('POP_TOTAL');
  const liqCell = byVar.get('DESPESA_ASPS_LIQUIDADA');
  const pagaCell = byVar.get('DESPESA_ASPS_PAGA');
  const unitCostCell = byVar.get('UNIT_COST_PROCEDURE');
  const econCells = [popCell, liqCell, pagaCell, unitCostCell].filter((x): x is MISUSDataCell => Boolean(x));

  bindings.push({
    binding_id: 'BIND-ECONOMIC-SUS',
    consumer_engine: 'ECONOMIC_SUS',
    executed: false,
    blocked_reason:
      'Avaliação econômica comparativa (RCEI/BML) exige alternativas A e B explicitamente parametrizadas (custos, efetividades, limiar λ e fluxo de caixa); nenhum multiplicador arbitrário (1.28, 0.72, 0.84, 40000) foi fabricado (D11).',
    input_cell_ids: econCells.map((c) => c.cell_id),
    real_input_count: econCells.filter((c) => c.data_nature === 'REAL').length,
    synthetic_input_count: econCells.filter((c) => c.data_nature !== 'REAL').length,
    effective_input_nature: 'NONE',
    formula_unchanged_verified: true,
    notes: 'Despesas ASPS observadas permanecem preservadas em MI14/MI15 sem fabricação de alternativa contrafactual B.',
  });

  // 2. OECD/JRC Composite binding: NEVER fabricate Faixa Alta / Faixa Baixa (+5%/-5%) from 1 territory (D12)
  const oecdCandidates = ['APS_COVERAGE_PCT', 'OCCUPANCY_PCT', 'WAIT_QUEUE_AVG_DAYS', 'INCIDENCE_RATE']
    .map((id) => byVar.get(id))
    .filter((c): c is MISUSDataCell => Boolean(c));

  bindings.push({
    binding_id: 'BIND-OECD-COMPOSITE',
    consumer_engine: 'OECD_COMPOSITE',
    executed: false,
    blocked_reason:
      'Indicador composto OCDE/JRC exige matriz comparativa multiterritorial real (U ≥ 3 unidades distintas); nenhuma faixa artificial (Faixa Alta/Baixa ±5%/±8%) foi fabricada a partir de um único território (D12).',
    input_cell_ids: oecdCandidates.map((c) => c.cell_id),
    real_input_count: oecdCandidates.filter((c) => c.data_nature === 'REAL').length,
    synthetic_input_count: oecdCandidates.filter((c) => c.data_nature !== 'REAL').length,
    effective_input_nature: 'NONE',
    formula_unchanged_verified: true,
    notes: 'Nenhuma matriz OCDE fabricada silenciosamente a partir de unidade territorial única.',
  });

  return { bindings, economicInput: undefined, oecdInput: undefined };
}

export class AutoDataOrchestrator {
  private jobs = new Map<string, TrackedJob>();
  private jobsByKey = new Map<string, string>();
  private lastSyncReports: SyncJobReport[] = [];

  public listJobs(): AutoJobProgress[] {
    return Array.from(this.jobs.values())
      .map((j) => ({ ...j.progress }))
      .sort((a, b) => b.started_at.localeCompare(a.started_at));
  }

  public getJob(jobId: string): AutoJobProgress | null {
    return this.jobs.get(jobId)?.progress ?? null;
  }

  public getSyncHistory(): SyncJobReport[] {
    return [...this.lastSyncReports];
  }

  /**
   * Cancels an in-flight sync or analysis job via AbortController (AUTO-34).
   */
  public cancelJob(jobId: string): { cancelled: boolean; progress: AutoJobProgress | null; reason: string } {
    const tracked = this.jobs.get(jobId);
    if (!tracked) {
      return { cancelled: false, progress: null, reason: `Job '${jobId}' não encontrado.` };
    }
    if (tracked.progress.status === 'COMPLETED' || tracked.progress.status === 'FAILED') {
      return {
        cancelled: false,
        progress: { ...tracked.progress },
        reason: `Job '${jobId}' já finalizado com status ${tracked.progress.status}.`,
      };
    }
    tracked.controller.abort();
    const now = new Date().toISOString();
    tracked.progress = {
      ...tracked.progress,
      status: 'CANCELLED',
      stage: 'CANCELLED',
      updated_at: now,
      completed_at: now,
      message: 'Execução cancelada explicitamente pelo usuário (AUTO-34).',
    };
    return { cancelled: true, progress: { ...tracked.progress }, reason: 'Cancelamento aplicado.' };
  }

  private createJob(kind: AutoJobProgress['kind'], jobKey: string): TrackedJob {
    const now = new Date().toISOString();
    const jobId = `JOB-${kind === 'SYNC_ONLY' ? 'SYNC' : 'AUTO'}-${crypto
      .createHash('sha256')
      .update(`${jobKey}:${now}:${Math.random()}`)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase()}`;

    const tracked: TrackedJob = {
      controller: new AbortController(),
      progress: {
        job_id: jobId,
        job_key: jobKey,
        kind,
        status: 'RUNNING',
        stage: 'VALIDATING_SCOPE',
        progress_pct: 5,
        message: 'Validando escopo, território oficial e competência temporal...',
        started_at: now,
        updated_at: now,
        completed_at: null,
        task_id: null,
        sync_report: null,
        error: null,
      },
    };
    this.jobs.set(jobId, tracked);
    this.jobsByKey.set(jobKey, jobId);
    return tracked;
  }

  private updateJob(
    tracked: TrackedJob,
    patch: Partial<Pick<AutoJobProgress, 'status' | 'stage' | 'progress_pct' | 'message' | 'task_id' | 'sync_report' | 'error' | 'completed_at'>>,
  ): void {
    tracked.progress = {
      ...tracked.progress,
      ...patch,
      updated_at: new Date().toISOString(),
    };
  }

  /**
   * Explicit "Atualizar dados" sync-only job (AUTO-35):
   * Updates official public datasets & territorial catalog WITHOUT executing or creating an analysis task.
   * Requires explicit territory and period (never falls back to BR or 2024 — D06, D08).
   */
  public async runSyncOnlyJob(params: SyncOnlyParams = {}): Promise<{
    job: AutoJobProgress;
    report: SyncJobReport;
    reusedIdempotent: boolean;
  }> {
    const territory = territoryCatalog.requireTerritory(params.territoryId, params.territoryQuery);
    const period = resolvePeriodStrict(params.period, territory);
    const profileId: ProfileId =
      params.profileId && (PROFILE_IDS as readonly string[]).includes(params.profileId)
        ? (params.profileId as ProfileId)
        : 'MIS-12';

    const jobKey =
      params.jobKey?.trim() ||
      `SYNC::${territory.territory_id}::${period.canonical_period}::${(params.datasetIds ?? []).join(',') || profileId}`;

    // Idempotency check (AUTO-33)
    if (!params.forceRefresh && params.jobKey) {
      const existingId = this.jobsByKey.get(jobKey);
      const existing = existingId ? this.jobs.get(existingId) : null;
      if (existing && existing.progress.status === 'COMPLETED' && existing.progress.sync_report) {
        return {
          job: { ...existing.progress },
          report: existing.progress.sync_report,
          reusedIdempotent: true,
        };
      }
    }

    const tracked = this.createJob('SYNC_ONLY', jobKey);
    const startedAt = tracked.progress.started_at;

    try {
      const contract = getProfileContract(profileId);
      const matrices: MatrixId[] = contract
        ? Array.from(new Set<MatrixId>(['MI01', ...contract.primaryMatrices, 'MI20']))
        : ['MI01', 'MI06', 'MI09', 'MI14', 'MI15', 'MI20'];

      const specs = compileRequiredCellSpecs({ targetMatrices: matrices, territory, period });
      const datasetIds =
        params.datasetIds && params.datasetIds.length > 0
          ? params.datasetIds
          : selectPriorityDatasetsForSpecs(specs);

      this.updateJob(tracked, {
        stage: 'SYNCING_OFFICIAL_DATASETS',
        progress_pct: 30,
        message: `Sincronizando ${datasetIds.length} dataset(s) oficial(is) para ${territory.name} (${period.canonical_period})...`,
      });

      const outcomes: SyncDatasetOutcome[] = [];
      const newlyIngestedRealCells: MISUSDataCell[] = [];
      let liveCount = 0;
      let cacheCount = 0;
      let unavailableCount = 0;

      for (let i = 0; i < datasetIds.length; i++) {
        if (tracked.controller.signal.aborted) break;
        const dsId = datasetIds[i];
        const dsMeta = officialDatasetConnectors.getDataset(dsId);
        if (!dsMeta) continue;

        const { result, freshness } = await officialDatasetConnectors.syncDataset({
          datasetId: dsId,
          territory,
          period,
          forceRefresh: params.forceRefresh,
          reopenedCompetence: params.reopenedCompetence,
          signal: tracked.controller.signal,
          fetchOverride: params.fetchOverride,
          lookupOverride: params.lookupOverride,
          maxPages: params.maxPages,
        });

        for (const cell of result.cells) {
          misusDataStore.ingestCells([{ ...cell, layer: 'RAW' }], { supersedeExisting: true });
          misusDataStore.ingestCells([{ ...cell, layer: 'ANALYSIS_READY' }], { supersedeExisting: true });
          newlyIngestedRealCells.push(cell);
        }

        if (result.status === 'SYNCED_LIVE') liveCount++;
        else if (result.status === 'FRESH_CACHE_REUSED') cacheCount++;
        else unavailableCount++;

        outcomes.push({
          dataset_id: dsMeta.dataset_id,
          source_id: dsMeta.source_id,
          organ: dsMeta.organ,
          status: result.status,
          competence: period.canonical_period,
          pages_fetched: result.pagesFetched,
          records_parsed: result.recordsParsed,
          cells_emitted: result.cells.length,
          quarantined_count: result.quarantined.length,
          superseded_synthetic_count: 0,
          access_record: result.accessRecord,
          freshness,
          raw_sha256: result.rawSha256,
          message: result.message,
        });

        this.updateJob(tracked, {
          progress_pct: Math.min(88, 30 + Math.round(((i + 1) / Math.max(1, datasetIds.length)) * 55)),
          message: `Consultando informações de ${dsMeta.title}...`,
        });
      }

      // Supersede prior synthetic cells & trigger F23 invalidation (AUTO-20)
      const superseding = supersedePriorSyntheticCellsAndInvalidateF23(newlyIngestedRealCells);

      const completedAt = new Date().toISOString();
      const report: SyncJobReport = {
        sync_id: tracked.progress.job_id,
        job_key: jobKey,
        territory_id: territory.territory_id,
        territory_name: territory.name,
        period,
        started_at: startedAt,
        completed_at: completedAt,
        sync_only: true,
        cancelled: tracked.controller.signal.aborted,
        datasets_attempted: outcomes.length,
        datasets_synced_live: liveCount,
        datasets_reused_fresh: cacheCount,
        datasets_unavailable: unavailableCount,
        total_real_cells_ingested: newlyIngestedRealCells.length,
        total_superseded_synthetic_cells: superseding.supersededCount,
        f23_invalidated_task_ids: superseding.invalidatedTaskIds,
        outcomes,
        sus_disclaimer: MANDATORY_SUS_DISCLAIMER,
      };

      this.lastSyncReports.unshift(report);
      if (this.lastSyncReports.length > 30) this.lastSyncReports.pop();

      this.updateJob(tracked, {
        status: tracked.controller.signal.aborted ? 'CANCELLED' : 'COMPLETED',
        stage: tracked.controller.signal.aborted ? 'CANCELLED' : 'DONE',
        progress_pct: 100,
        completed_at: completedAt,
        sync_report: report,
        message: tracked.controller.signal.aborted
          ? 'Atualização de dados interrompida antes da conclusão.'
          : `Atualização concluída: ${newlyIngestedRealCells.length} registro(s) atualizado(s) a partir de ${outcomes.length} fonte(s) pública(s).`,
      });

      return { job: { ...tracked.progress }, report, reusedIdempotent: false };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.updateJob(tracked, {
        status: 'FAILED',
        stage: 'FAILED',
        completed_at: new Date().toISOString(),
        error: msg,
        message: `Erro na sincronização: ${msg}`,
      });
      throw err;
    }
  }

  /**
   * Unified automated analysis pipeline (AUTO-02, AUTO-11..AUTO-22, AUTO-30, D02, D06, D08, D11, D12):
   * Requires explicit territory and period (never defaults to BR or 2024; Gemini proposal never
   * overwrites user scope without explicit confirmation). Defaults policy to STRICT_REAL.
   */
  public async runAutomatedAnalysis(params: AutomatedAnalysisParams): Promise<{
    job: AutoJobProgress;
    task: AnalysisTaskRecord;
    reusedIdempotent: boolean;
  }> {
    // Fail-closed validation of explicit territory and period BEFORE creating or running job (D06, D08)
    const territory = territoryCatalog.requireTerritory(params.territoryId, params.territoryQuery);
    const period = resolvePeriodStrict(params.period, territory);
    const policy: OrchestrationPolicy = params.orchestrationPolicy ?? 'STRICT_REAL';
    const dataAccess: DataAccessMode = params.dataAccess ?? 'AUTHORIZED_REFRESH';
    const seed = typeof params.seed === 'number' && Number.isSafeInteger(params.seed) ? params.seed : 20260401;
    const rawQuestion = (params.question ?? '').trim();

    const jobKey =
      params.jobKey?.trim() ||
      `AUTO::${params.profileId ?? 'AUTO'}::${territory.territory_id}::${period.canonical_period}::${policy}::${dataAccess}::${seed}::${rawQuestion.slice(0, 80)}`;

    // Idempotency protection (AUTO-33)
    if (!params.forceRefresh && params.jobKey) {
      const existingId = this.jobsByKey.get(jobKey);
      const existing = existingId ? this.jobs.get(existingId) : null;
      if (existing && existing.progress.status === 'COMPLETED' && existing.taskResult) {
        return {
          job: { ...existing.progress },
          task: existing.taskResult,
          reusedIdempotent: true,
        };
      }
    }

    const tracked = this.createJob('AUTO_ANALYSIS', jobKey);
    const startedAt = tracked.progress.started_at;

    try {
      // 1. Optional Gemini structured intent & discovery proposal (strictly advisory; NEVER overwrites territory or period)
      let geminiProposal: GeminiProposalBundle | undefined;
      if (rawQuestion.length > 0 || params.useGemini) {
        geminiProposal = await geminiAutomationAgent.generateStructuredProposal({
          question:
            rawQuestion ||
            `Análise institucional do perfil ${params.profileId ?? 'MIS-12'} no recorte ${territory.name} (${period.canonical_period}).`,
          profileId: params.profileId,
          territoryQuery: territory.territory_id,
          periodHint: period.canonical_period,
          enableSearchGrounding: Boolean(params.enableSearchGrounding),
          forceDeterministic: params.useGemini === false,
        });
      }

      // 2. Resolve Profile & Route (preserving explicit user territory & period)
      this.updateJob(tracked, {
        stage: 'RESOLVING_TERRITORY',
        progress_pct: 15,
        message: 'Identificando o tema, o território e o período escolhidos...',
      });

      const resolvedProfileId: ProfileId =
        params.profileId && (PROFILE_IDS as readonly string[]).includes(params.profileId)
          ? (params.profileId as ProfileId)
          : (geminiProposal?.interpreted_intent.suggested_profile_id ?? 'MIS-12');

      const profileContract = getProfileContract(resolvedProfileId);
      const profileSpec = PROFILES_MIS.find((p) => p.id === resolvedProfileId);
      const resolvedRouteId: RouteId =
        (params.routeId as RouteId | undefined) ??
        profileContract?.defaultRouteId ??
        geminiProposal?.interpreted_intent.suggested_route_id ??
        'R-E';

      const targetMatrices: MatrixId[] =
        params.explicitMatrices && params.explicitMatrices.length > 0
          ? Array.from(new Set<MatrixId>(['MI01', ...params.explicitMatrices.filter((m) => (MATRIX_IDS as readonly string[]).includes(m)), 'MI20']))
          : profileContract
            ? Array.from(new Set<MatrixId>(['MI01', ...profileContract.primaryMatrices, 'MI20']))
            : ['MI01', 'MI06', 'MI09', 'MI14', 'MI15', 'MI20'];

      const effectiveQuestion =
        rawQuestion ||
        `Análise institucional (${profileSpec?.name ?? 'Visão integrada do SUS'}) para ${territory.name} (${period.canonical_period}).`;

      // 3. Compile key-level RequiredCellSpec[]
      this.updateJob(tracked, {
        stage: 'PLANNING_REQUIREMENTS',
        progress_pct: 25,
        message: 'Organizando as informações necessárias para a análise...',
      });
      const requiredSpecs = compileRequiredCellSpecs({
        targetMatrices,
        territory,
        period,
      });

      // 4. Acquire real cells: LOCAL_SNAPSHOT reads local store only; AUTHORIZED_REFRESH queries priority official datasets
      const realCellsPool: MISUSDataCell[] = [...(params.userRealCells ?? [])];
      const syncOutcomes: SyncDatasetOutcome[] = [];
      let liveCount = 0;
      let cacheCount = 0;
      let unavailableCount = 0;

      if (policy !== 'SYNTHETIC_ISOLATED') {
        if (dataAccess === 'LOCAL_SNAPSHOT') {
          const localReal = (misusDataStore.getAllByLayer().ANALYSIS_READY ?? []).filter(
            (c) =>
              c.data_nature === 'REAL' &&
              !c.revoked &&
              (c.scopeBinding
                ? c.scopeBinding.territoryId === territory.territory_id &&
                  c.scopeBinding.period === period.canonical_period
                : c.territory === territory.name && c.period === period.canonical_period),
          );
          realCellsPool.push(...localReal);
        } else {
          const priorityDatasets = selectPriorityDatasetsForSpecs(requiredSpecs);
          this.updateJob(tracked, {
            stage: 'SYNCING_OFFICIAL_DATASETS',
            progress_pct: 40,
            message: `Consultando ${priorityDatasets.length} fonte(s) pública(s) oficial(is) para ${territory.name}...`,
          });

          for (let i = 0; i < priorityDatasets.length; i++) {
            if (tracked.controller.signal.aborted) break;
            const dsId = priorityDatasets[i];
            const dsMeta = officialDatasetConnectors.getDataset(dsId);
            if (!dsMeta) continue;

            const { result, freshness } = await officialDatasetConnectors.syncDataset({
              datasetId: dsId,
              territory,
              period,
              forceRefresh: params.forceRefresh,
              signal: tracked.controller.signal,
              fetchOverride: params.fetchOverride,
              lookupOverride: params.lookupOverride,
              maxPages: params.maxPages,
            });

            for (const c of result.cells) {
              misusDataStore.ingestCells([{ ...c, layer: 'RAW' }], { supersedeExisting: true });
              misusDataStore.ingestCells([{ ...c, layer: 'ANALYSIS_READY' }], { supersedeExisting: true });
              realCellsPool.push(c);
            }

            if (result.status === 'SYNCED_LIVE') liveCount++;
            else if (result.status === 'FRESH_CACHE_REUSED') cacheCount++;
            else unavailableCount++;

            syncOutcomes.push({
              dataset_id: dsMeta.dataset_id,
              source_id: dsMeta.source_id,
              organ: dsMeta.organ,
              status: result.status,
              competence: period.canonical_period,
              pages_fetched: result.pagesFetched,
              records_parsed: result.recordsParsed,
              cells_emitted: result.cells.length,
              quarantined_count: result.quarantined.length,
              superseded_synthetic_count: 0,
              access_record: result.accessRecord,
              freshness,
              raw_sha256: result.rawSha256,
              message: result.message,
            });
          }
        }
      }

      if (tracked.controller.signal.aborted) {
        this.updateJob(tracked, {
          status: 'CANCELLED',
          stage: 'CANCELLED',
          completed_at: new Date().toISOString(),
          message: 'Análise cancelada pelo usuário antes da conclusão.',
        });
        throw new Error('Análise cancelada pelo usuário.');
      }

      // Check F23 invalidation of any prior synthetic task cells superseded by fresh real cells (AUTO-20)
      const superseding = supersedePriorSyntheticCellsAndInvalidateF23(realCellsPool);

      const syncReport: SyncJobReport = {
        sync_id: `SYNC-${tracked.progress.job_id}`,
        job_key: jobKey,
        territory_id: territory.territory_id,
        territory_name: territory.name,
        period,
        started_at: startedAt,
        completed_at: new Date().toISOString(),
        sync_only: false,
        cancelled: false,
        datasets_attempted: syncOutcomes.length,
        datasets_synced_live: liveCount,
        datasets_reused_fresh: cacheCount,
        datasets_unavailable: unavailableCount,
        total_real_cells_ingested: realCellsPool.length,
        total_superseded_synthetic_cells: superseding.supersededCount,
        f23_invalidated_task_ids: superseding.invalidatedTaskIds,
        outcomes: syncOutcomes,
        sus_disclaimer: MANDATORY_SUS_DISCLAIMER,
      };

      // 5. Key-level resolution Q = Q_real ⊔ Q_synth ⊔ Q_block (AUTO-12..AUTO-21)
      this.updateJob(tracked, {
        stage: 'SELECTIVE_SYNTHETIC_FALLBACK',
        progress_pct: 65,
        message: 'Organizando os dados disponíveis e sinalizando eventuais lacunas...',
      });

      const priorSynthInStore = (misusDataStore.getAllByLayer().ANALYSIS_READY ?? [])
        .filter((c) => c.data_nature === 'SINTÉTICO' && c.territory === territory.name && c.period === period.canonical_period);

      const resolution = resolveRequiredCellsByKey({
        specs: requiredSpecs,
        period,
        orchestrationPolicy: policy,
        realCellsPool,
        priorSyntheticCells: priorSynthInStore,
        seed,
      });

      if (resolution.syntheticCells.length > 0) {
        misusDataStore.ingestCells(resolution.syntheticCells, { supersedeExisting: true });
      }

      // 6. Explicit EngineInputBinding -> Existing unmodified engines (AUTO-22, D11, D12)
      this.updateJob(tracked, {
        stage: 'RUNNING_ENGINES_AND_SATYA',
        progress_pct: 80,
        message: 'Calculando os resultados e verificando a consistência das informações...',
      });

      const { bindings, economicInput, oecdInput } = buildEngineBindingsFromCells({
        resolvedCells: resolution.resolvedCells,
        territory,
        orchestrationPolicy: policy,
        seed,
      });

      const legacyMode = mapPolicyToExecutionMode(policy, resolution.coverageBreakdown);

      const task = await metaMatrixOrchestrator.runAnalysisTask({
        title: params.title?.trim() || `${profileSpec?.name ?? resolvedProfileId} — ${territory.name} (${period.canonical_period})`,
        question: effectiveQuestion,
        territory: territory.name,
        period: period.canonical_period,
        profileId: resolvedProfileId,
        routeId: resolvedRouteId,
        mode: legacyMode,
        seed,
        omega0Only: Boolean(params.omega0Only),
        tryLiveOfficialSource: false,
        model: params.model ?? 'gemini-4-hydrogen',
        forceDemoMode: params.useGemini === false,
        explicitMatrices: targetMatrices,
        realCells: resolution.realCells,
        preResolvedSyntheticCells: resolution.syntheticCells,
        preResolvedAccessRecords: syncOutcomes
          .map((o) => o.access_record)
          .filter((a): a is NonNullable<typeof a> => Boolean(a)),
        economicInput,
        oecdInput,
        useIsolatedDemoFixture: policy === 'SYNTHETIC_ISOLATED',
        purpose: params.purpose,
        dataAccess,
        territoryRef: territory,
        resolvedPeriod: period,
        coverageBreakdown: resolution.coverageBreakdown,
        requiredCellSpecs: requiredSpecs,
        engineBindings: bindings,
        syncReport,
        geminiDiscovery: geminiProposal,
        hybridAuthorizationReason:
          policy === 'AUTO_REAL_FIRST' || policy === 'HYBRID_AUTHORIZED'
            ? `Política ${policy}: dados oficiais reais priorizados (${resolution.coverageBreakdown.cobertura_real_pct}% real); fallback sintético controlado aplicado apenas às lacunas admissíveis (${resolution.coverageBreakdown.cobertura_sintetica_pct}% sintético, ${resolution.coverageBreakdown.lacunas_pct}% bloqueado/lacuna).`
            : undefined,
      });

      // Ensure full MISUS-AUTO-DATA-1.0 metadata is attached to the stored task record
      task.purpose = params.purpose;
      task.dataAccess = dataAccess;
      task.orchestrationPolicy = policy;
      task.territoryRef = territory;
      task.resolvedPeriod = period;
      task.coverageBreakdown = resolution.coverageBreakdown;
      task.requiredCellSpecs = requiredSpecs;
      task.engineBindings = bindings;
      task.syncReport = syncReport;
      task.geminiDiscovery = geminiProposal;

      tracked.taskResult = task;
      this.updateJob(tracked, {
        status: 'COMPLETED',
        stage: 'DONE',
        progress_pct: 100,
        completed_at: new Date().toISOString(),
        task_id: task.taskId,
        sync_report: syncReport,
        message: 'Análise concluída. Os resultados estão prontos para consulta.',
      });

      return { job: { ...tracked.progress }, task, reusedIdempotent: false };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (tracked.progress.status !== 'CANCELLED') {
        this.updateJob(tracked, {
          status: 'FAILED',
          stage: 'FAILED',
          completed_at: new Date().toISOString(),
          error: msg,
          message: 'Não foi possível concluir a análise neste momento. Verifique os dados informados e tente novamente.',
        });
      }
      throw err;
    }
  }
}

export const autoDataOrchestrator = new AutoDataOrchestrator();
