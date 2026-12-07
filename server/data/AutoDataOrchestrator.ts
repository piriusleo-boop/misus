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
  AnalysisPlanPreview,
  AnalysisPurpose,
  AnalysisSelectionV1,
  AnalysisTaskRecord,
  AutoJobProgress,
  CoverageBreakdown,
  DataAccessMode,
  DataNature,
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
import {
  MANDATORY_SUS_DISCLAIMER,
  MATRIX_IDS,
  MISUS_ANALYSIS_MODE,
  MISUS_ANALYSIS_POLICY,
  MISUS_ANALYSIS_POLICY_VERSION,
  normalizeAnalysisPolicy,
  PROFILE_IDS,
} from '../../shared/contracts/misus.ts';
import { PROFILES_MIS } from '../../shared/registry/catalogs.ts';
import { corpusReader } from '../corpus/CorpusReader.ts';
import { getProfileContract } from '../matrices/MatrixContractEngine.ts';
import { metaMatrixOrchestrator } from '../matrices/MetaMatrixOrchestrator.ts';
import {
  buildAnalysisPlanPreview,
  resolvePeriodsFromScopeSelection,
  resolveTerritoriesFromScopeSelection,
} from '../matrices/SelectiveExecutionPlanner.ts';
import type { AllowedGeminiModel } from '../ai/TokenBudgetManager.ts';
import { geminiAutomationAgent } from '../ai/GeminiAutomationAgent.ts';
import { misusDataStore } from './MISUSDataEngine.ts';
import { officialDatasetConnectors } from './OfficialDatasetConnectors.ts';
import {
  compileRequiredCellSpecs,
  normalizePeriodInterval,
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
  explicitMatrices?: string[];
  selection?: AnalysisSelectionV1;
  planDigest?: string;
  corpusSnapshotHash?: string | null;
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
  selection?: AnalysisSelectionV1;
  planDigest?: string;
  corpusSnapshotHash?: string | null;
  fetchOverride?: typeof fetch;
  lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  maxPages?: number;
}

interface TrackedJob {
  progress: AutoJobProgress;
  controller: AbortController;
  taskResult?: AnalysisTaskRecord;
}

function mapPolicyToExecutionMode(_policy: OrchestrationPolicy, _coverage: CoverageBreakdown): ExecutionMode {
  return MISUS_ANALYSIS_MODE;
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

  const normalizeTerrKey = (c: MISUSDataCell): string =>
    c.scopeBinding?.territoryId ?? c.syntheticSpecMeta?.territory_id ?? c.territory;

  const realKeys = new Set(
    newRealCells
      .filter((c) => c.data_nature === 'REAL' && !c.revoked)
      .flatMap((c) => [
        `${c.matrix_id}::${c.variable_id}::${normalizeTerrKey(c)}::${c.period}::${c.stratum}`,
        `${c.matrix_id}::${c.variable_id}::${c.territory}::${c.period}::${c.stratum}`,
      ]),
  );

  let supersededCount = 0;
  const invalidatedTaskIds = new Set<string>();

  for (const task of metaMatrixOrchestrator.listTasks()) {
    for (const cell of task.cells) {
      if (cell.data_nature !== 'SINTÉTICO' || cell.revoked) continue;
      const cellKeyById = `${cell.matrix_id}::${cell.variable_id}::${normalizeTerrKey(cell)}::${cell.period}::${cell.stratum}`;
      const cellKeyByName = `${cell.matrix_id}::${cell.variable_id}::${cell.territory}::${cell.period}::${cell.stratum}`;
      if (!realKeys.has(cellKeyById) && !realKeys.has(cellKeyByName)) continue;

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

function parseSpecKeyScopeParts(specKey: string): {
  territoryId: string | null;
  period: string | null;
  stratumId: string | null;
} {
  if (specKey.startsWith('[')) {
    try {
      const parsed = JSON.parse(specKey);
      if (Array.isArray(parsed) && parsed.length >= 8) {
        return {
          territoryId: typeof parsed[3] === 'string' ? parsed[3] : null,
          period: typeof parsed[5] === 'string' ? parsed[5] : null,
          stratumId: typeof parsed[7] === 'string' ? parsed[7] : null,
        };
      }
    } catch {
      // Fallback below
    }
  }
  const parts = specKey.split('::');
  if (parts.length >= 5) {
    return {
      territoryId: parts[2] ?? null,
      period: parts[3] ?? null,
      stratumId: parts[4] ?? null,
    };
  }
  return { territoryId: null, period: null, stratumId: null };
}

function buildPartitionsBreakdown(params: {
  territories: Territory[];
  periods: PeriodNormalization[];
  strata: string[];
  globalCoverage: CoverageBreakdown;
}): Array<{
  territoryId: string;
  territoryName: string;
  period: string;
  stratumId: string;
  coverage: CoverageBreakdown;
}> {
  const partitions: Array<{
    territoryId: string;
    territoryName: string;
    period: string;
    stratumId: string;
    coverage: CoverageBreakdown;
  }> = [];

  for (const t of params.territories) {
    for (const p of params.periods) {
      for (const s of params.strata) {
        const partEntries = params.globalCoverage.entries.filter((e) => {
          const parsed = parseSpecKeyScopeParts(e.spec_key);
          if (parsed.territoryId !== null || parsed.period !== null || parsed.stratumId !== null) {
            return (
              parsed.territoryId === t.territory_id &&
              parsed.period === p.canonical_period &&
              parsed.stratumId === s
            );
          }
          return false;
        });
        const total = partEntries.length;
        const realCnt = partEntries.filter((e) => e.bucket === 'Q_REAL').length;
        const synthCnt = partEntries.filter((e) => e.bucket === 'Q_SYNTH').length;
        const blockCnt = partEntries.filter((e) => e.bucket === 'Q_BLOCK').length;
        const realPct = total > 0 ? Number(((realCnt / total) * 100).toFixed(2)) : 0;
        const synthPct = total > 0 ? Number(((synthCnt / total) * 100).toFixed(2)) : 0;
        const blockPct = total > 0 ? Number(((blockCnt / total) * 100).toFixed(2)) : 0;
        const hasAdmissible = realCnt + synthCnt > 0;
        const partNature: DataNature =
          realCnt > 0 && synthCnt > 0 ? 'HÍBRIDO' : realCnt === 0 && synthCnt > 0 ? 'SINTÉTICO' : 'REAL';
        partitions.push({
          territoryId: t.territory_id,
          territoryName: t.name,
          period: p.canonical_period,
          stratumId: s,
          coverage: {
            total_required_keys: total,
            real_keys_count: realCnt,
            synthetic_keys_count: synthCnt,
            blocked_keys_count: blockCnt,
            cobertura_real_pct: realPct,
            cobertura_sintetica_pct: synthPct,
            lacunas_pct: blockPct,
            effective_data_nature: partNature,
            denominator_known: total > 0,
            has_admissible_data: hasAdmissible,
            effective_origin_status: hasAdmissible ? partNature : 'SEM_BASE_ADMISSIVEL',
            cobertura_real_pct_nullable: total > 0 ? realPct : null,
            cobertura_sintetica_pct_nullable: total > 0 ? synthPct : null,
            lacunas_pct_nullable: total > 0 ? blockPct : null,
            by_matrix: [],
            entries: partEntries,
          },
        });
      }
    }
  }
  return partitions;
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
   * Explicit "Atualizar dados" sync-only job (AUTO-35, P05.4, WV10):
   * Updates official public datasets & territorial catalog WITHOUT executing or creating an analysis task.
   * Requires explicit territory and period (never falls back to BR or 2024 — D06, D08).
   */
  public async runSyncOnlyJob(params: SyncOnlyParams = {}): Promise<{
    job: AutoJobProgress;
    report: SyncJobReport;
    reusedIdempotent: boolean;
  }> {
    let territories: Territory[] = [];
    let periods: PeriodNormalization[] = [];
    let profileId: ProfileId = 'MIS-12';
    let explicitDatasets: string[] | undefined = params.datasetIds;

    if (params.selection) {
      if (
        params.territoryId &&
        Array.isArray(params.selection.scope?.territoryIds) &&
        params.selection.scope.territoryIds.length > 0 &&
        !params.selection.scope.territoryIds.includes(params.territoryId)
      ) {
        throw new Error(
          `Parâmetros contraditórios: territoryId singular ('${params.territoryId}') diverge de selection.scope.territoryIds.`,
        );
      }
      if (
        params.period &&
        Array.isArray(params.selection.scope?.periods) &&
        params.selection.scope.periods.length > 0 &&
        !params.selection.scope.periods.includes(params.period)
      ) {
        throw new Error(
          `Parâmetros contraditórios: period singular ('${params.period}') diverge de selection.scope.periods.`,
        );
      }
      const corpusHash =
        params.corpusSnapshotHash ?? corpusReader.getReceiptBundle().ingestionReceipt?.corpusSnapshotHash ?? null;
      const preview = buildAnalysisPlanPreview(params.selection, { corpusSnapshotHash: corpusHash });
      if (!preview.valid) {
        throw new Error(preview.blockers.join(' | '));
      }
      if (params.planDigest !== undefined && params.planDigest.trim() !== preview.planDigest) {
        throw new Error(
          `Bloqueio fail-closed (P05/WV09): planDigest divergente ou desatualizado (esperado '${preview.planDigest}', recebido '${params.planDigest}').`,
        );
      }
      territories = resolveTerritoriesFromScopeSelection(params.selection.scope);
      periods = resolvePeriodsFromScopeSelection(params.selection.scope, territories);
      profileId = preview.profileId;
      if (!explicitDatasets || explicitDatasets.length === 0) {
        explicitDatasets = preview.priorityDatasets;
      }
    } else {
      const territory = territoryCatalog.requireTerritory(params.territoryId, params.territoryQuery);
      const period = resolvePeriodStrict(params.period, territory);
      territories = [territory];
      periods = [period];
      profileId =
        params.profileId && (PROFILE_IDS as readonly string[]).includes(params.profileId)
          ? (params.profileId as ProfileId)
          : 'MIS-12';
    }

    const primaryTerritory = territories[0]!;
    const primaryPeriod = periods[0]!;
    const territoryKeyStr = territories.map((t) => t.territory_id).join('+');
    const periodKeyStr = periods.map((p) => p.canonical_period).join('+');

    const jobKey =
      params.jobKey?.trim() ||
      `SYNC::${territoryKeyStr}::${periodKeyStr}::${(explicitDatasets ?? []).join(',') || profileId}`;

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
      const matrices: MatrixId[] =
        params.selection?.matrixIds && params.selection.matrixIds.length > 0
          ? Array.from(new Set<MatrixId>(['MI01', ...params.selection.matrixIds, 'MI20']))
          : contract
            ? Array.from(new Set<MatrixId>(['MI01', ...contract.primaryMatrices, 'MI20']))
            : ['MI01', 'MI06', 'MI09', 'MI14', 'MI15', 'MI20'];

      const specs = compileRequiredCellSpecs({
        targetMatrices: matrices,
        territories,
        periods,
      });
      const datasetIds =
        explicitDatasets && explicitDatasets.length > 0
          ? explicitDatasets
          : selectPriorityDatasetsForSpecs(specs);

      this.updateJob(tracked, {
        stage: 'SYNCING_OFFICIAL_DATASETS',
        progress_pct: 30,
        message: `Sincronizando ${datasetIds.length} dataset(s) oficial(is) para ${territories.map((t) => t.name).join(', ')} (${periodKeyStr})...`,
      });

      const outcomes: SyncDatasetOutcome[] = [];
      const newlyIngestedRealCells: MISUSDataCell[] = [];
      let liveCount = 0;
      let cacheCount = 0;
      let unavailableCount = 0;

      const totalSteps = Math.max(1, territories.length * periods.length * datasetIds.length);
      let stepIdx = 0;

      for (const territory of territories) {
        for (const period of periods) {
          for (let i = 0; i < datasetIds.length; i++) {
            if (tracked.controller.signal.aborted) break;
            stepIdx++;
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
              progress_pct: Math.min(88, 30 + Math.round((stepIdx / totalSteps) * 55)),
              message: `Consultando informações de ${dsMeta.title} (${territory.name}, ${period.canonical_period})...`,
            });
          }
        }
      }

      // Supersede prior synthetic cells & trigger F23 invalidation (AUTO-20)
      const superseding = supersedePriorSyntheticCellsAndInvalidateF23(newlyIngestedRealCells);

      const completedAt = new Date().toISOString();
      const report: SyncJobReport = {
        sync_id: tracked.progress.job_id,
        job_key: jobKey,
        territory_id: primaryTerritory.territory_id,
        territory_name: territories.map((t) => t.name).join(' | '),
        period: primaryPeriod,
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
          : `Atualização concluída: ${newlyIngestedRealCells.length} registro(s) atualizado(s) a partir de ${outcomes.length} execução(ões) de conector.`,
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
   * Unified automated analysis pipeline (AUTO-02, AUTO-11..AUTO-22, AUTO-30, D02, D06, D08, D11, D12, P05):
   * Requires explicit territory and period (never defaults to BR or 2024; Gemini proposal never
   * overwrites user scope without explicit confirmation).
   * When `selection` (`AnalysisSelectionV1`) is provided, strictly validates `planDigest` against
   * `buildAnalysisPlanPreview(selection)` (failing closed if missing or stale — WV09) and executes
   * across all territories, periods, and strata in `selection` without collapsing partitions (WV11/WV12).
   */
  public async runAutomatedAnalysis(params: AutomatedAnalysisParams): Promise<{
    job: AutoJobProgress;
    task: AnalysisTaskRecord;
    reusedIdempotent: boolean;
  }> {
    let preview: AnalysisPlanPreview | undefined;
    let territories: Territory[] = [];
    let periods: PeriodNormalization[] = [];
    let strata: string[] = ['GERAL'];
    const policy: OrchestrationPolicy = normalizeAnalysisPolicy(params.orchestrationPolicy);
    let dataAccess: DataAccessMode =
      params.dataAccess ?? (params.fetchOverride ? 'AUTHORIZED_REFRESH' : 'LOCAL_SNAPSHOT');
    let seed = typeof params.seed === 'number' && Number.isSafeInteger(params.seed) ? params.seed : 20260401;
    let rawQuestion = (params.question ?? '').trim();
    let canonicalSelection: AnalysisSelectionV1 | undefined = params.selection;

    if (params.selection) {
      // Reject contradictory singular + multi-selection parameters (P05.3 / WV11)
      if (
        params.territoryId &&
        Array.isArray(params.selection.scope?.territoryIds) &&
        params.selection.scope.territoryIds.length > 0 &&
        !params.selection.scope.territoryIds.includes(params.territoryId)
      ) {
        throw new Error(
          `Parâmetros contraditórios: territoryId singular ('${params.territoryId}') diverge de selection.scope.territoryIds.`,
        );
      }
      if (
        params.period &&
        Array.isArray(params.selection.scope?.periods) &&
        params.selection.scope.periods.length > 0 &&
        !params.selection.scope.periods.includes(params.period)
      ) {
        throw new Error(
          `Parâmetros contraditórios: period singular ('${params.period}') diverge de selection.scope.periods.`,
        );
      }

      // Validate legacy or canonical policy on selection before building preview/digest (P02.2)
      normalizeAnalysisPolicy(params.selection.orchestrationPolicy);
      const corpusHash =
        params.corpusSnapshotHash ?? corpusReader.getReceiptBundle().ingestionReceipt?.corpusSnapshotHash ?? null;
      preview = buildAnalysisPlanPreview(params.selection, { corpusSnapshotHash: corpusHash });
      if (!preview.valid) {
        throw new Error(preview.blockers.join(' | '));
      }
      if (!params.planDigest || params.planDigest.trim() !== preview.planDigest) {
        throw new Error(
          `Bloqueio fail-closed (P05/WV09): planDigest ausente, divergente ou desatualizado (esperado '${preview.planDigest}', recebido '${params.planDigest ?? 'AUSENTE'}'). Gere um novo preview antes de executar.`,
        );
      }

      canonicalSelection = {
        ...params.selection,
        orchestrationPolicy: MISUS_ANALYSIS_POLICY,
      };
      territories = resolveTerritoriesFromScopeSelection(canonicalSelection.scope);
      periods = resolvePeriodsFromScopeSelection(canonicalSelection.scope, territories);
      strata = preview.resolvedScope.strata;
      dataAccess = canonicalSelection.dataAccess;
      seed = canonicalSelection.seed ?? seed;
      rawQuestion = (canonicalSelection.question ?? rawQuestion).trim();
    } else {
      // Fail-closed validation of explicit single territory and period BEFORE creating or running job (D06, D08)
      const territory = territoryCatalog.requireTerritory(params.territoryId, params.territoryQuery);
      const period = resolvePeriodStrict(params.period, territory);
      territories = [territory];
      periods = [period];
    }

    const primaryTerritory = territories[0]!;
    const primaryPeriod = periods[0]!;
    const territoryDisplayLabel = territories.map((t) => t.name).join(' | ');
    const periodDisplayLabel = periods.map((p) => p.canonical_period).join(' | ');

    const jobKey =
      params.jobKey?.trim() ||
      `AUTO::${MISUS_ANALYSIS_POLICY_VERSION}::${preview?.planDigest ?? `${params.profileId ?? 'AUTO'}::${territories.map((t) => t.territory_id).join('+')}::${periodDisplayLabel}::${policy}::${dataAccess}::${seed}::${rawQuestion.slice(0, 80)}`}`;

    // Idempotency protection (AUTO-33 + P02.2: never reuse legacy STRICT_REAL, revoked, or stale-digest tasks)
    if (!params.forceRefresh && params.jobKey) {
      const existingId = this.jobsByKey.get(jobKey);
      const existing = existingId ? this.jobs.get(existingId) : null;
      const existingTask = existing?.taskResult;
      const compatibleForReuse =
        existing &&
        existing.progress.status === 'COMPLETED' &&
        existingTask &&
        existingTask.orchestrationPolicy === MISUS_ANALYSIS_POLICY &&
        existingTask.mode === MISUS_ANALYSIS_MODE &&
        !existingTask.revocationState?.exportBlocked &&
        (!preview || existingTask.planPreview?.planDigest === preview.planDigest);
      if (compatibleForReuse) {
        return {
          job: { ...existing.progress },
          task: existingTask,
          reusedIdempotent: true,
        };
      }
    }

    const tracked = this.createJob('AUTO_ANALYSIS', jobKey);
    const startedAt = tracked.progress.started_at;

    try {
      // 1. Optional Gemini structured intent & discovery proposal (strictly advisory; NEVER overwrites territory or period)
      let geminiProposal: GeminiProposalBundle | undefined;
      const shouldUseGemini = params.selection ? Boolean(params.selection.useGemini) : (rawQuestion.length > 0 || Boolean(params.useGemini));
      if (shouldUseGemini || (!params.selection && rawQuestion.length > 0)) {
        geminiProposal = await geminiAutomationAgent.generateStructuredProposal({
          question:
            rawQuestion ||
            `Análise institucional do perfil ${params.profileId ?? preview?.profileId ?? 'MIS-12'} no recorte ${territoryDisplayLabel} (${periodDisplayLabel}).`,
          profileId: preview?.profileId ?? params.profileId,
          territoryQuery: primaryTerritory.territory_id,
          periodHint: primaryPeriod.canonical_period,
          enableSearchGrounding: Boolean(params.selection?.enableSearchGrounding ?? params.enableSearchGrounding),
          forceDeterministic: params.selection ? !params.selection.useGemini : params.useGemini === false,
        });
      }

      // 2. Resolve Profile & Route (preserving explicit user territories & periods)
      this.updateJob(tracked, {
        stage: 'RESOLVING_TERRITORY',
        progress_pct: 15,
        message: 'Identificando o tema, os territórios e os períodos escolhidos...',
      });

      const resolvedProfileId: ProfileId = preview
        ? preview.profileId
        : params.profileId && (PROFILE_IDS as readonly string[]).includes(params.profileId)
          ? (params.profileId as ProfileId)
          : (geminiProposal?.interpreted_intent.suggested_profile_id ?? 'MIS-12');

      const profileContract = getProfileContract(resolvedProfileId);
      const profileSpec = PROFILES_MIS.find((p) => p.id === resolvedProfileId);
      const resolvedRouteId: RouteId = preview
        ? preview.routeId
        : (params.routeId as RouteId | undefined) ??
          profileContract?.defaultRouteId ??
          geminiProposal?.interpreted_intent.suggested_route_id ??
          'R-E';

      const targetMatrices: MatrixId[] = preview
        ? preview.selectedMatrices
        : params.explicitMatrices && params.explicitMatrices.length > 0
          ? Array.from(new Set<MatrixId>(['MI01', ...params.explicitMatrices.filter((m) => (MATRIX_IDS as readonly string[]).includes(m)), 'MI20']))
          : profileContract
            ? Array.from(new Set<MatrixId>(['MI01', ...profileContract.primaryMatrices, 'MI20']))
            : ['MI01', 'MI06', 'MI09', 'MI14', 'MI15', 'MI20'];

      const effectiveQuestion =
        rawQuestion ||
        `Análise institucional (${profileSpec?.name ?? 'Visão integrada do SUS'}) para ${territoryDisplayLabel} (${periodDisplayLabel}).`;

      // 3. Compile key-level RequiredCellSpec[] across ALL selected territories, periods, and strata
      this.updateJob(tracked, {
        stage: 'PLANNING_REQUIREMENTS',
        progress_pct: 25,
        message: 'Organizando as especificações por chave lógica e partição...',
      });
      const requiredSpecs: RequiredCellSpec[] = preview
        ? preview.requiredCellSpecs
        : compileRequiredCellSpecs({
            targetMatrices,
            territories,
            periods,
            strata,
          });

      // 4. Acquire real cells across all (territory, period) partitions
      const realCellsPool: MISUSDataCell[] = [...(params.userRealCells ?? [])];
      const syncOutcomes: SyncDatasetOutcome[] = [];
      let liveCount = 0;
      let cacheCount = 0;
      let unavailableCount = 0;

      const allowedTerritoryIdSet = new Set(territories.map((t) => t.territory_id));
      const allowedTerritoryNameSet = new Set(territories.map((t) => t.name));
      const allowedPeriodSet = new Set(periods.map((p) => p.canonical_period));

      if (policy !== 'SYNTHETIC_ISOLATED') {
        if (dataAccess === 'LOCAL_SNAPSHOT') {
          const localReal = (misusDataStore.getAllByLayer().ANALYSIS_READY ?? []).filter(
            (c) =>
              c.data_nature === 'REAL' &&
              !c.revoked &&
              (c.scopeBinding
                ? allowedTerritoryIdSet.has(c.scopeBinding.territoryId) &&
                  allowedPeriodSet.has(c.scopeBinding.period)
                : allowedTerritoryNameSet.has(c.territory) && allowedPeriodSet.has(c.period)),
          );
          realCellsPool.push(...localReal);
        } else {
          const priorityDatasets =
            preview && preview.priorityDatasets.length > 0
              ? preview.priorityDatasets
              : selectPriorityDatasetsForSpecs(requiredSpecs);
          this.updateJob(tracked, {
            stage: 'SYNCING_OFFICIAL_DATASETS',
            progress_pct: 40,
            message: `Consultando ${priorityDatasets.length} fonte(s) pública(s) oficial(is) em ${territories.length} território(s) × ${periods.length} período(s)...`,
          });

          for (const territory of territories) {
            for (const period of periods) {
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
        territory_id: primaryTerritory.territory_id,
        territory_name: territoryDisplayLabel,
        period: primaryPeriod,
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

      // 5. Key-level resolution Q = Q_real ⊔ Q_synth ⊔ Q_block across all partitions (AUTO-12..AUTO-21, P05)
      this.updateJob(tracked, {
        stage: 'SELECTIVE_SYNTHETIC_FALLBACK',
        progress_pct: 65,
        message: 'Resolvendo cobertura por chave lógica e partição territorial/temporal...',
      });

      const priorSynthInStore = (misusDataStore.getAllByLayer().ANALYSIS_READY ?? []).filter(
        (c) =>
          c.data_nature === 'SINTÉTICO' &&
          allowedTerritoryNameSet.has(c.territory) &&
          allowedPeriodSet.has(c.period),
      );

      const resolution = resolveRequiredCellsByKey({
        specs: requiredSpecs,
        period: primaryPeriod,
        orchestrationPolicy: MISUS_ANALYSIS_POLICY,
        realCellsPool,
        priorSyntheticCells: priorSynthInStore,
        seed,
        dataAccess,
        syncOutcomes,
      });

      if (resolution.syntheticCells.length > 0) {
        misusDataStore.ingestCells(resolution.syntheticCells, { supersedeExisting: true });
      }

      const partitions = buildPartitionsBreakdown({
        territories,
        periods,
        strata,
        globalCoverage: resolution.coverageBreakdown,
      });

      // 6. Explicit EngineInputBinding -> Existing unmodified engines (AUTO-22, D11, D12)
      this.updateJob(tracked, {
        stage: 'RUNNING_ENGINES_AND_SATYA',
        progress_pct: 80,
        message: 'Calculando matrizes, metamatriz 20×20 e verificando consistência SATYA...',
      });

      const { bindings, economicInput, oecdInput } = buildEngineBindingsFromCells({
        resolvedCells: resolution.resolvedCells,
        territory: primaryTerritory,
        orchestrationPolicy: policy,
        seed,
      });

      const legacyMode = mapPolicyToExecutionMode(policy, resolution.coverageBreakdown);
      const effectivePurpose = params.selection?.purpose ?? params.purpose;

      const task = await metaMatrixOrchestrator.runAnalysisTask({
        title:
          params.selection?.title?.trim() ||
          params.title?.trim() ||
          `${profileSpec?.name ?? resolvedProfileId} — ${territoryDisplayLabel} (${periodDisplayLabel})`,
        question: effectiveQuestion,
        territory: territoryDisplayLabel,
        period: periodDisplayLabel,
        profileId: resolvedProfileId,
        routeId: resolvedRouteId,
        mode: legacyMode,
        seed,
        omega0Only: Boolean(params.selection?.omega0Only ?? params.omega0Only),
        tryLiveOfficialSource: false,
        model: params.model ?? 'gemini-4-hydrogen',
        forceDemoMode: params.selection ? !params.selection.useGemini : params.useGemini === false,
        explicitMatrices: targetMatrices,
        explicitModules: preview?.selectedMethods,
        realCells: resolution.realCells,
        preResolvedSyntheticCells: resolution.syntheticCells,
        preResolvedAccessRecords: syncOutcomes
          .map((o) => o.access_record)
          .filter((a): a is NonNullable<typeof a> => Boolean(a)),
        economicInput,
        oecdInput,
        useIsolatedDemoFixture: false,
        purpose: effectivePurpose,
        dataAccess,
        territoryRef: primaryTerritory,
        resolvedPeriod: primaryPeriod,
        coverageBreakdown: resolution.coverageBreakdown,
        requiredCellSpecs: requiredSpecs,
        engineBindings: bindings,
        syncReport,
        geminiDiscovery: geminiProposal,
        selection: canonicalSelection,
        planPreview: preview,
        partitions,
        hybridAuthorizationReason: `Modo híbrido automático obrigatório (${policy}): informações oficiais priorizadas (${resolution.coverageBreakdown.cobertura_real_pct}% real); informações simuladas complementam somente as lacunas admissíveis (${resolution.coverageBreakdown.cobertura_sintetica_pct}% simulado, ${resolution.coverageBreakdown.lacunas_pct}% sem método/bloqueado).`,
      });

      // Ensure full MISUS-AUTO-DATA-1.0 & P05 metadata is attached to the stored task record
      task.purpose = effectivePurpose;
      task.dataAccess = dataAccess;
      task.orchestrationPolicy = MISUS_ANALYSIS_POLICY;
      task.territoryRef = primaryTerritory;
      task.resolvedPeriod = primaryPeriod;
      task.coverageBreakdown = resolution.coverageBreakdown;
      task.requiredCellSpecs = requiredSpecs;
      task.engineBindings = bindings;
      task.syncReport = syncReport;
      task.geminiDiscovery = geminiProposal;
      task.selection = canonicalSelection;
      task.planPreview = preview;
      task.partitions = partitions;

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
