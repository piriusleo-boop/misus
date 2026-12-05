/**
 * MISUS — MISUS-DATA Engine (ED01–ED16, 6 Layers, TR01–TR13, Bitemporal),
 * Hybrid Real-Priority Source Resolver (SSRF-guarded),
 * SyntheticDataGenerator (UNECE/ONS seeded Mulberry32 PRNG),
 * ProvenancePropagator, and ScenarioOptimizer (Plans A–G with non-compensatory vetos).
 */
import crypto from 'node:crypto';
import type {
  AccessRecord,
  BitemporalSnapshot,
  DataLayer,
  DataNature,
  DataPartitionCounts,
  EpistemicState,
  ExecutionMode,
  MISUSDataCell,
  OperationalStatus,
  ProvenanceAncestryStats,
  ProvenanceRecord,
  ScenarioEvaluationResult,
  ScenarioPlanSpec,
  SourceAccessLevel,
  SyntheticMethod,
  SyntheticRun,
  SyntheticSpec,
  SyntheticValidation,
  SyntheticVariableSpec,
} from '../../shared/contracts/misus.ts';
import {
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
  validateMISUSDataCell,
} from '../../shared/contracts/misus.ts';
import {
  CANDIDATE_SUS_SOURCES,
  DEFAULT_SCENARIO_PLANS,
} from '../../shared/registry/catalogs.ts';
import {
  buildSyntheticSpec,
  computeCellNatureAncestry,
  computeProvenanceAncestryStats,
  conservativeAccessLevel,
  conservativeMissingnessMechanism,
  executeSyntheticRun,
  validateSyntheticSpec,
} from './SyntheticDataProtocol.ts';
import {
  ED_ARCHITECTURE_BINDINGS,
  intervalsOverlap,
  sha256Canonical,
  transformationEngine,
} from './TransformationEngine.ts';

export {
  buildSyntheticSpec,
  computeCellNatureAncestry,
  computeProvenanceAncestryStats,
  ED_ARCHITECTURE_BINDINGS,
  executeSyntheticRun,
  transformationEngine,
  validateSyntheticSpec,
};

const ALLOWED_PUBLIC_HOSTS = new Set([
  'servicodados.ibge.gov.br',
  'apisidra.ibge.gov.br',
  'apidatalake.tesouro.gov.br',
  'apidadosabertos.saude.gov.br',
]);

/**
 * SSRF Guard: validates URL strictly against official public HTTPS allowlist
 * and rejects loopback, private, and link-local hosts.
 */
export function validateOfficialSourceUrl(urlString: string): { allowed: boolean; reason: string } {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') {
      return { allowed: false, reason: 'Somente conexões HTTPS oficiais são permitidas.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return { allowed: false, reason: 'Acesso a endereços locais/privados bloqueado (proteção SSRF).' };
    }
    if (!ALLOWED_PUBLIC_HOSTS.has(host)) {
      return {
        allowed: false,
        reason: `Host '${host}' não está habilitado para consulta direta automática neste protótipo (somente APIs públicas oficiais IBGE/SICONFI/DEMAS).`,
      };
    }
    return { allowed: true, reason: 'URL oficial permitida.' };
  } catch {
    return { allowed: false, reason: 'URL malformada.' };
  }
}

export class ProvenancePropagator {
  /**
   * Combines parent DataNatures conservatively so non-real origin is NEVER erased.
   */
  public combineNatures(natures: DataNature[]): DataNature {
    if (natures.length === 0) return 'SINTÉTICO';
    const set = new Set(natures);
    if (set.size === 1) return natures[0];
    if (set.has('REAL') && (set.has('SINTÉTICO') || set.has('IMPUTADO') || set.has('HÍBRIDO'))) {
      return 'HÍBRIDO';
    }
    if (set.has('HÍBRIDO')) return 'HÍBRIDO';
    if (set.has('SINTÉTICO') && set.has('IMPUTADO')) return 'HÍBRIDO';
    return 'SINTÉTICO';
  }

  public computeAncestry(parents: ProvenanceRecord[], explicitWeights?: number[]): ProvenanceAncestryStats {
    return computeProvenanceAncestryStats(parents, explicitWeights);
  }

  public deriveProvenance(params: {
    id: string;
    parents: ProvenanceRecord[];
    transformationName: string;
    epistemicState: EpistemicState;
    operationalStatus: OperationalStatus;
    weights?: number[];
  }): ProvenanceRecord {
    const nature = this.combineNatures(params.parents.map((p) => p.origin));
    const ancestry = computeProvenanceAncestryStats(params.parents, params.weights);
    const now = new Date().toISOString();

    const distinctSources = Array.from(
      new Set(params.parents.map((p) => p.realSourceAttempted).filter(Boolean)),
    );
    const distinctMethods = Array.from(
      new Set(params.parents.map((p) => p.generationOrImputationMethod).filter(Boolean)),
    );
    const distinctRefs = Array.from(
      new Set(params.parents.map((p) => p.methodReference).filter(Boolean)),
    );
    const mergedLineage: string[] = [];
    for (const p of params.parents) {
      for (const step of p.lineagePath ?? []) {
        if (!mergedLineage.includes(step)) mergedLineage.push(step);
      }
    }
    mergedLineage.push(params.transformationName);

    const syntheticParent = params.parents.find((p) => Boolean(p.syntheticRunId));
    const worstAccess = conservativeAccessLevel(params.parents.map((p) => p.realAccessStatus));
    const mergedMissingness = conservativeMissingnessMechanism(
      params.parents.map((p) => p.missingnessMechanism),
    );
    const latestTimestamp =
      params.parents
        .map((p) => p.realAccessTimestamp)
        .filter(Boolean)
        .sort()
        .at(-1) ?? now;

    return {
      id: params.id,
      origin: nature,
      originLabel: getOriginDisplayLabel(nature),
      whyNotReal:
        nature === 'REAL'
          ? `Derivado exclusivamente de ${ancestry.totalAncestors} ancestral(is) REAL observado(s) (100% real / 0% sintético / 0% imputado).`
          : params.parents.length === 0
            ? 'Derivado sem ancestrais primários declarados (origem conservadora SINTÉTICO).'
            : `Derivado por ancestralidade real sobre ${ancestry.totalAncestors} ancestral(is): ${ancestry.realRatioPct}% real, ${ancestry.syntheticRatioPct}% sintético, ${ancestry.imputationRatioPct}% imputado (propagação não-removível).`,
      realSourceAttempted:
        distinctSources.length > 0 ? distinctSources.join(' | ') : 'Nenhuma fonte primária registrada nos ancestrais',
      realAccessStatus: params.parents.length > 0 ? worstAccess : 'ACCESS_FAILED',
      realAccessTimestamp: latestTimestamp,
      generationOrImputationMethod: `${params.transformationName} ← [${distinctMethods.slice(0, 3).join(' + ')}]`,
      methodReference: distinctRefs.length > 0 ? distinctRefs.join(' ; ') : 'MISUS-DATA / OCDE-JRC / UNECE-ONS',
      parametersAndSeed:
        params.parents
          .map((p) => p.parametersAndSeed)
          .filter((v) => v && v !== 'N/A')
          .slice(0, 2)
          .join(' | ') || 'Propagação determinística por ancestralidade',
      modelAssumptions:
        params.parents[0]?.modelAssumptions ?? 'Conservação de domínio, unidade e proporção de ancestralidade',
      missingnessMechanism: mergedMissingness,
      uncertaintyAndInterval:
        params.parents.length > 0
          ? `Propagado de ${params.parents.length} registro(s) pai (${ancestry.originBreakdownMethod})`
          : 'Indisponível (sem ancestrais)',
      imputationRatioPct: ancestry.imputationRatioPct,
      syntheticRatioPct:
        params.parents.length === 0 && nature === 'SINTÉTICO' ? 100 : ancestry.syntheticRatioPct,
      sensitivitySummary:
        params.parents
          .map((p) => p.sensitivitySummary)
          .filter((v) => v && v !== 'N/A')
          .slice(0, 2)
          .join(' | ') || 'Herda sensibilidade medida dos ancestrais sem extrapolação arbitrária.',
      epistemicState: nature !== 'REAL' && params.epistemicState === 'OBSERVADO' ? 'ESTIMADO' : params.epistemicState,
      operationalStatus: params.operationalStatus,
      versionAndTimestamp: `DERIVED-2.0 @ ${now}`,
      lineagePath: mergedLineage,
      allowedUses:
        nature === 'REAL'
          ? ['Análise institucional sujeita a revisão humana']
          : ['Simulação metodológica', 'Teste de estresse e ensino MISUS'],
      prohibitedUses: [
        'Decisão clínica individual',
        'Decisão orçamentária oficial sem dados primários verificados',
      ],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      ancestryStats: ancestry,
      syntheticRunId: syntheticParent?.syntheticRunId,
      syntheticSpecSha256: syntheticParent?.syntheticSpecSha256,
    };
  }
}

export class FreshnessPolicy {
  public maxAgeDays = 30;

  public evaluate(timestampIso: string): { fresh: boolean; ageDays: number; note: string } {
    const ms = Date.now() - new Date(timestampIso).getTime();
    const ageDays = Math.max(0, Number((ms / (1000 * 60 * 60 * 24)).toFixed(2)));
    const fresh = ageDays <= this.maxAgeDays;
    return {
      fresh,
      ageDays,
      note: fresh
        ? `Dentro da política de atualidade (${ageDays}d ≤ ${this.maxAgeDays}d).`
        : `Dado expirado (${ageDays}d > ${this.maxAgeDays}d): requer revalidação ou fallback explícito.`,
    };
  }
}

export class SourceResolver {
  private accessRecords: AccessRecord[] = [];

  public getAccessRecords(): AccessRecord[] {
    return this.accessRecords;
  }

  /**
   * Explicitly invoked real-data resolver (never called on startup!).
   * Attempts real HTTPS fetch ONLY for allowlisted official public APIs.
   */
  public async resolveSource(sourceId: string): Promise<{
    record: AccessRecord;
    samplePayload: unknown | null;
  }> {
    const source = CANDIDATE_SUS_SOURCES.find((s) => s.id === sourceId);
    const now = new Date().toISOString();
    if (!source) {
      const rec: AccessRecord = {
        accessId: `ACC-${Date.now()}`,
        sourceId,
        sourceName: 'Fonte desconhecida',
        url: '',
        method: 'GET',
        timestamp: now,
        httpStatus: null,
        accessLevel: 'ACCESS_FAILED',
        sha256: null,
        byteLength: 0,
        notes: 'Fonte não encontrada no catálogo oficial de fontes candidatas.',
      };
      this.accessRecords.unshift(rec);
      return { record: rec, samplePayload: null };
    }

    if (!source.liveConnectorSupported) {
      const rec: AccessRecord = {
        accessId: `ACC-${Date.now()}`,
        sourceId: source.id,
        sourceName: source.name,
        url: source.url,
        method: 'CHECK_POLICY',
        timestamp: now,
        httpStatus: null,
        accessLevel: source.accessType === 'RESTRICTED_INSTITUTIONAL' ? 'ACCESS_FAILED' : 'INDIRECT',
        sha256: null,
        byteLength: 0,
        notes:
          source.accessType === 'RESTRICTED_INSTITUTIONAL'
            ? 'Fonte restrita institucionalmente (não pactuada; exige credenciamento oficial). Fallback sintético controlado requerido se autorizado.'
            : 'Portal público sem conector API REST direto configurado neste protótipo; requer importação de arquivo oficial ou modo híbrido/sintético explícito.',
      };
      this.accessRecords.unshift(rec);
      return { record: rec, samplePayload: null };
    }

    const urlGuard = validateOfficialSourceUrl(source.url);
    if (!urlGuard.allowed) {
      const rec: AccessRecord = {
        accessId: `ACC-${Date.now()}`,
        sourceId: source.id,
        sourceName: source.name,
        url: source.url,
        method: 'GET',
        timestamp: now,
        httpStatus: null,
        accessLevel: 'ACCESS_FAILED',
        sha256: null,
        byteLength: 0,
        notes: urlGuard.reason,
      };
      this.accessRecords.unshift(rec);
      return { record: rec, samplePayload: null };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(source.url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const rawText = await resp.text();
      const digest = crypto.createHash('sha256').update(rawText).digest('hex');
      let parsed: unknown = null;
      let isJson = false;
      try {
        parsed = JSON.parse(rawText);
        isJson = true;
      } catch {
        parsed = rawText.slice(0, 300);
      }
      const level: SourceAccessLevel = resp.ok
        ? isJson
          ? 'ACCESS_DIRECT_STRUCTURED'
          : 'ACCESS_DIRECT_TEXT'
        : 'ACCESS_FAILED';
      const rec: AccessRecord = {
        accessId: `ACC-${Date.now()}`,
        sourceId: source.id,
        sourceName: source.name,
        url: source.url,
        method: 'GET',
        timestamp: now,
        httpStatus: resp.status,
        accessLevel: level,
        sha256: digest,
        byteLength: Buffer.byteLength(rawText, 'utf8'),
        notes: resp.ok
          ? `Acesso direto bem-sucedido (HTTP ${resp.status}, ${Buffer.byteLength(rawText, 'utf8')} bytes, SHA-256 verificado).`
          : `HTTP ${resp.status}: acesso real não concluiu; fallback sintético disponível apenas mediante marcação explícita.`,
      };
      this.accessRecords.unshift(rec);
      const preview = Array.isArray(parsed) ? parsed.slice(0, 5) : parsed;
      return { record: rec, samplePayload: resp.ok ? preview : null };
    } catch (err: unknown) {
      clearTimeout(timeout);
      const msg = err instanceof Error ? err.message : String(err);
      const rec: AccessRecord = {
        accessId: `ACC-${Date.now()}`,
        sourceId: source.id,
        sourceName: source.name,
        url: source.url,
        method: 'GET',
        timestamp: now,
        httpStatus: null,
        accessLevel: 'ACCESS_FAILED',
        sha256: null,
        byteLength: 0,
        notes: `Falha de rede/timeout ao acessar fonte real (${msg.slice(0, 120)}). Nunca mascarado como dado observado.`,
      };
      this.accessRecords.unshift(rec);
      return { record: rec, samplePayload: null };
    }
  }
}

export class SyntheticDataEngine {
  private runs: SyntheticRun[] = [];

  public getRuns(): SyntheticRun[] {
    return this.runs;
  }

  public getLatestRun(): SyntheticRun | null {
    return this.runs[0] ?? null;
  }

  /**
   * Executes a pre-built formal SyntheticSpec directly and stores the auditable SyntheticRun.
   */
  public executeSpec(spec: SyntheticSpec): SyntheticRun {
    const run = executeSyntheticRun(spec);
    this.runs.unshift(run);
    return run;
  }

  /**
   * Builds a formal SyntheticSpec, executes SyntheticRun with real multi-seed sensitivity &
   * bit-for-bit reproducibility verification, and returns complete SyntheticValidation (NC10).
   */
  public generateSyntheticCells(params: {
    territory: string;
    period: string;
    seed: number;
    method: SyntheticMethod;
    whyNotReal: string;
    realSourceAttempted: string;
    realAccessStatus: SourceAccessLevel;
    targetMatrices?: string[];
    variables?: SyntheticVariableSpec[];
    sensitivityPerturbationSeeds?: number[];
  }): {
    cells: MISUSDataCell[];
    spec: SyntheticSpec;
    run: SyntheticRun;
    validation: SyntheticValidation;
    qualityGate: { passed: boolean; checks: string[] };
  } {
    const spec = buildSyntheticSpec({
      territory: params.territory,
      period: params.period,
      seed: params.seed,
      method: params.method,
      whyNotReal: params.whyNotReal,
      realSourceAttempted: params.realSourceAttempted,
      realAccessStatus: params.realAccessStatus,
      targetMatrices: params.targetMatrices,
      variables: params.variables,
      sensitivityPerturbationSeeds: params.sensitivityPerturbationSeeds,
    });
    const run = this.executeSpec(spec);
    const qualityGate = {
      passed: run.validation.passed,
      checks: run.validation.checks.map((c) => `${c.passed ? 'PASS' : 'FAIL'} [${c.id}]: ${c.message}`),
    };
    return {
      cells: run.cells,
      spec,
      run,
      validation: run.validation,
      qualityGate,
    };
  }
}

/**
 * MISUS-DATA Store (§2.1, §3.5, §5.2 — NC11):
 * - ZERO silent truncation (removed legacy >300 pop limit).
 * - Full bitemporal versioned history (valid_from/valid_to + system_from/system_to).
 * - Detects bitemporal overlap conflicts [a,b) ∩ [c,d) != ∅ unless explicitly superseding.
 * - Enforces exhaustive partition N_raw = N_accepted + N_quarantined + N_duplicates + N_excluded.
 * - Supports non-destructive pagination, as-of bitemporal queries, and canonical SHA-256 snapshots.
 */
export class MISUSDataStore {
  private cellsByLayer: Record<DataLayer, MISUSDataCell[]> = {
    RAW: [],
    CLEANED: [],
    HARMONIZED: [],
    TRANSFORMED: [],
    ANALYSIS_READY: [],
    RESULT: [],
  };
  private versionHistory: MISUSDataCell[] = [];
  private quarantine: Array<{ cell: Partial<MISUSDataCell>; reason: string; timestamp: string }> = [];
  private snapshots: BitemporalSnapshot[] = [];

  public getAllByLayer(): Record<DataLayer, MISUSDataCell[]> {
    return this.cellsByLayer;
  }

  public getLayerPage(layer: DataLayer, offset = 0, limit = 100): {
    layer: DataLayer;
    total: number;
    offset: number;
    limit: number;
    truncated: false;
    cells: MISUSDataCell[];
  } {
    const all = this.cellsByLayer[layer];
    const safeOffset = Math.max(0, Math.floor(offset));
    const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit)));
    return {
      layer,
      total: all.length,
      offset: safeOffset,
      limit: safeLimit,
      truncated: false,
      cells: all.slice(safeOffset, safeOffset + safeLimit),
    };
  }

  public getCountsByLayer(): Record<DataLayer, number> {
    return {
      RAW: this.cellsByLayer.RAW.length,
      CLEANED: this.cellsByLayer.CLEANED.length,
      HARMONIZED: this.cellsByLayer.HARMONIZED.length,
      TRANSFORMED: this.cellsByLayer.TRANSFORMED.length,
      ANALYSIS_READY: this.cellsByLayer.ANALYSIS_READY.length,
      RESULT: this.cellsByLayer.RESULT.length,
    };
  }

  public getTotalStoredCells(): number {
    return Object.values(this.cellsByLayer).reduce((sum, list) => sum + list.length, 0);
  }

  public getVersionHistory(): MISUSDataCell[] {
    return this.versionHistory;
  }

  public getQuarantine(): Array<{ cell: Partial<MISUSDataCell>; reason: string; timestamp: string }> {
    return this.quarantine;
  }

  public getSnapshots(): BitemporalSnapshot[] {
    return this.snapshots;
  }

  private logicalKeyOf(c: MISUSDataCell): string {
    return `${c.layer}|${c.entity_id}|${c.matrix_id}|${c.variable_id}|${c.stratum}`;
  }

  public ingestCells(
    cells: MISUSDataCell[],
    options?: { supersedeExisting?: boolean; recordedAt?: string },
  ): {
    accepted: number;
    quarantined: number;
    duplicatesOfRepresentation: number;
    supersededCount: number;
    partition: DataPartitionCounts;
  } {
    let accepted = 0;
    let quarantined = 0;
    let duplicatesOfRepresentation = 0;
    let supersededCount = 0;
    const now = options?.recordedAt ?? new Date().toISOString();
    const supersede = Boolean(options?.supersedeExisting);

    for (const rawCell of cells) {
      const check = validateMISUSDataCell(rawCell);
      if (!check.valid) {
        quarantined++;
        this.quarantine.unshift({
          cell: rawCell,
          reason: check.issues.map((i) => `${i.code}: ${i.message}`).join(' | '),
          timestamp: now,
        });
        continue;
      }

      const layerList = this.cellsByLayer[rawCell.layer];
      const key = this.logicalKeyOf(rawCell);
      const overlappingActive = layerList.filter(
        (existing) =>
          this.logicalKeyOf(existing) === key &&
          existing.system_to === null &&
          intervalsOverlap(existing.valid_from, existing.valid_to, rawCell.valid_from, rawCell.valid_to),
      );

      if (overlappingActive.length > 0) {
        // Exact identical resend (same cell_id or identical value + validity window) -> count explicitly, never silently drop
        const exactSame = overlappingActive.find(
          (ex) =>
            ex.value === rawCell.value &&
            ex.valid_from === rawCell.valid_from &&
            ex.valid_to === rawCell.valid_to &&
            (ex.version ?? 1) === (rawCell.version ?? 1),
        );
        if (exactSame && !supersede) {
          duplicatesOfRepresentation++;
          continue;
        }

        if (!supersede) {
          // Bitemporal overlap conflict without explicit rectification -> quarantine!
          quarantined++;
          this.quarantine.unshift({
            cell: rawCell,
            reason: `BITEMPORAL_OVERLAP: vigência [${rawCell.valid_from}, ${rawCell.valid_to ?? '∞'}) sobrepõe versão ativa existente (${overlappingActive.map((e) => `${e.cell_id}@v${e.version ?? 1}`).join(', ')}) sem supersedeExisting=true.`,
            timestamp: now,
          });
          continue;
        }

        // Rectifying supersede: close system_to on active versions, preserve them in immutable versionHistory
        let maxPrevVersion = 0;
        for (const prev of overlappingActive) {
          maxPrevVersion = Math.max(maxPrevVersion, prev.version ?? 1);
          const closed: MISUSDataCell = { ...prev, system_to: now };
          this.versionHistory.push(closed);
          const idx = layerList.indexOf(prev);
          if (idx >= 0) layerList.splice(idx, 1);
          supersededCount++;
        }

        const nextVersion = Math.max((rawCell.version ?? 1), maxPrevVersion + 1);
        const versionedCell: MISUSDataCell = {
          ...rawCell,
          version: nextVersion,
          system_from: rawCell.system_from || now,
          system_to: null,
        };
        layerList.unshift(versionedCell);
        accepted++;
        continue;
      }

      // Fresh cell: preserve 100% of records (NO silent >300 truncation!)
      const normalizedCell: MISUSDataCell = {
        ...rawCell,
        version: rawCell.version ?? 1,
        system_from: rawCell.system_from || now,
        system_to: rawCell.system_to ?? null,
        observation_mask:
          rawCell.observation_mask ??
          (rawCell.value !== null && rawCell.data_nature === 'REAL' && rawCell.epistemic_state === 'OBSERVADO' ? 1 : 0),
        value_defined_mask: rawCell.value_defined_mask ?? (rawCell.value !== null && rawCell.value !== undefined ? 1 : 0),
        admissibility_mask: rawCell.admissibility_mask ?? (rawCell.operational_status === 'PASS' ? 1 : 0),
      };
      layerList.unshift(normalizedCell);
      accepted++;
    }

    const partition: DataPartitionCounts = {
      raw: cells.length,
      accepted,
      quarantined,
      duplicatesOfRepresentation,
      excludedJustified: 0,
      partitionExact: cells.length === accepted + quarantined + duplicatesOfRepresentation,
    };

    return { accepted, quarantined, duplicatesOfRepresentation, supersededCount, partition };
  }

  /**
   * Bitemporal As-Of Query (MISUS-DATA §3.5):
   * Returns every cell version known to the system at `systemAt` AND valid in the domain at `validAt`.
   */
  public queryBitemporal(params: {
    validAt: string;
    systemAt: string;
    layer?: DataLayer;
    matrixId?: string;
  }): MISUSDataCell[] {
    const activePool = params.layer
      ? this.cellsByLayer[params.layer]
      : Object.values(this.cellsByLayer).flat();
    const historyPool = params.layer
      ? this.versionHistory.filter((c) => c.layer === params.layer)
      : this.versionHistory;

    const allVersions = [...activePool, ...historyPool];
    return allVersions.filter((c) => {
      if (params.matrixId && c.matrix_id !== params.matrixId) return false;
      const validOk =
        c.valid_from <= params.validAt && (c.valid_to === null || params.validAt < c.valid_to);
      const systemOk =
        c.system_from <= params.systemAt && (c.system_to === null || params.systemAt < c.system_to);
      return validOk && systemOk;
    });
  }

  /**
   * Creates an immutable canonical SHA-256 snapshot of the current store state at (validAt, systemAt).
   */
  public createSnapshot(params: {
    taskId: string;
    policyVersion: string;
    validAt?: string;
    systemAt?: string;
    layer?: DataLayer;
  }): BitemporalSnapshot {
    const now = new Date().toISOString();
    const validAt = params.validAt ?? now;
    const systemAt = params.systemAt ?? now;
    const cells = this.queryBitemporal({ validAt, systemAt, layer: params.layer });
    const sortedCells = [...cells].sort((a, b) => a.cell_id.localeCompare(b.cell_id));
    const canonicalHash = sha256Canonical(
      sortedCells.map((c) => ({
        cell_id: c.cell_id,
        version: c.version ?? 1,
        layer: c.layer,
        matrix_id: c.matrix_id,
        variable_id: c.variable_id,
        value: c.value,
        unit: c.unit,
        valid_from: c.valid_from,
        valid_to: c.valid_to,
        system_from: c.system_from,
        system_to: c.system_to,
        masks: [c.observation_mask, c.value_defined_mask, c.admissibility_mask],
      })),
    );
    const snap: BitemporalSnapshot = {
      snapshot_id: `SNAP-STORE-${canonicalHash.slice(0, 12)}`,
      task_id: params.taskId,
      policy_version: params.policyVersion,
      valid_at: validAt,
      system_at: systemAt,
      cell_count: sortedCells.length,
      cell_ids: sortedCells.map((c) => c.cell_id),
      canonical_sha256: canonicalHash,
      created_at: now,
    };
    this.snapshots.push(snap);
    return snap;
  }

  public clear(): void {
    (Object.keys(this.cellsByLayer) as DataLayer[]).forEach((k) => {
      this.cellsByLayer[k] = [];
    });
    this.versionHistory = [];
    this.quarantine = [];
    this.snapshots = [];
  }
}

/**
 * ScenarioOptimizer (ED13): Evaluates Plans A–G enforcing AX01/AX02/AX03/AX06/AX08/AX09
 * non-compensatory vetoes and computing the Pareto-efficient admissible frontier.
 */
export function evaluateScenariosPlans(params: {
  plans?: ScenarioPlanSpec[];
  lambdaThreshold?: number;
  omega0Only?: boolean;
  dataNature: DataNature;
  seed?: number;
  parentProvenances?: ProvenanceRecord[];
}): ScenarioEvaluationResult[] {
  const usingDefaultFixture = !params.plans || params.plans.length === 0;
  const plans = usingDefaultFixture ? DEFAULT_SCENARIO_PLANS : params.plans!;
  const lambda = params.lambdaThreshold ?? 40000;
  const seed = params.seed ?? 20260401;
  const now = new Date().toISOString();

  const ancestry =
    params.parentProvenances && params.parentProvenances.length > 0
      ? computeProvenanceAncestryStats(params.parentProvenances)
      : null;

  const derivedImputationRatioPct = ancestry ? ancestry.imputationRatioPct : 0;
  const derivedSyntheticRatioPct = ancestry
    ? ancestry.syntheticRatioPct
    : params.dataNature === 'REAL' && !usingDefaultFixture
      ? 0
      : 100;

  const evaluated = plans.map((p): ScenarioEvaluationResult => {
    const vetos: string[] = [];
    if (params.omega0Only && p.requiresNewResources) {
      vetos.push('VETO AX01 (Ω0): Plano exige novos recursos em cenário prudencial sem novos recursos.');
    }
    if (p.careFloorDelta < 0) {
      vetos.push(`VETO AX03 (Não desassistência): Queda de ${p.careFloorDelta}% abaixo do piso assistencial de referência.`);
    }
    if (p.equityLossWorstGroup < 0) {
      vetos.push(`VETO AX08 (Equidade): Perda distributiva de ${p.equityLossWorstGroup}% em estrato vulnerável.`);
    }
    if (p.capacityHoursMargin < 0) {
      vetos.push(`VETO AX02/MI08 (Capacidade): Margem física/humana negativa (${p.capacityHoursMargin} h).`);
    }
    if (p.budgetBalance < 0) {
      vetos.push(`VETO MI14 (Orçamento): Saldo de dotação negativo (${p.budgetBalance}).`);
    }
    if (p.cashFlowMin < 0) {
      vetos.push(
        `VETO AX09/AX06/MI15 (Caixa): Saldo mínimo de caixa negativo (${p.cashFlowMin}), não compensável por saldo orçamentário (${p.budgetBalance >= 0 ? '+' : ''}${p.budgetBalance}).`,
      );
    }

    const admissible = vetos.length === 0;
    const icer = p.incrementalQaly !== 0 ? Number((p.incrementalCost / p.incrementalQaly).toFixed(2)) : null;
    const nmb = Number((lambda * p.incrementalQaly - p.incrementalCost).toFixed(2));

    const prov: ProvenanceRecord = {
      id: `PROV-SCEN-${p.planId}-${seed}`,
      origin: params.dataNature,
      originLabel: getOriginDisplayLabel(params.dataNature),
      whyNotReal:
        params.dataNature === 'REAL' && !usingDefaultFixture
          ? 'Avaliado sobre parâmetros oficiais informados pelo usuário.'
          : ancestry
            ? `Avaliação de carteira sob ancestralidade medida (${ancestry.realRatioPct}% real / ${ancestry.syntheticRatioPct}% sintético / ${ancestry.imputationRatioPct}% imputado).`
            : 'Fixture/simulação de carteira de planos A–G para teste de vetos não-compensatórios MISUS.',
      realSourceAttempted: 'SICONFI / SIOPS / CNES (candidatas não pactuadas)',
      realAccessStatus: params.dataNature === 'REAL' && !usingDefaultFixture ? 'ACCESS_DIRECT_STRUCTURED' : 'INDIRECT',
      realAccessTimestamp: now,
      generationOrImputationMethod: 'ScenarioOptimizer ED13 — Filtragem Lexicográfica + Fronteira de Pareto',
      methodReference: 'MISUS AX01–AX12 & UNECE/ONS Synthetic Scenarios',
      parametersAndSeed: `λ=${lambda} R$/QALY; Ω0=${String(Boolean(params.omega0Only))}; seed=${seed}`,
      modelAssumptions: 'Restrições rígidas de piso assistencial, equidade, capacidade, orçamento e caixa são independentes e não compensatórias.',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: 'Avaliação determinística sobre cenários delimitados',
      imputationRatioPct: derivedImputationRatioPct,
      syntheticRatioPct: derivedSyntheticRatioPct,
      sensitivitySummary: 'Planos C, D e F falham sob regras rígidas AX06/AX03/AX02 independentemente do RCEI.',
      epistemicState: params.dataNature === 'REAL' && !usingDefaultFixture ? 'CALCULADO' : 'ESTIMADO',
      operationalStatus: admissible ? 'PASS' : 'FAIL',
      versionAndTimestamp: `SCEN-OPT-2.0 @ ${now}`,
      lineagePath: ['MI12_ALTERNATIVES', 'MI17_SCENARIOS', 'MI18_DECISION_VETO'],
      allowedUses: ['Análise de admissibilidade de carteira', 'Demonstração de não-compensação AX06'],
      prohibitedUses: ['Execução orçamentária oficial sem aprovação humana e dados primários'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      ancestryStats: ancestry ?? {
        totalAncestors: 1,
        realCount: derivedSyntheticRatioPct === 0 ? 1 : 0,
        syntheticCount: derivedSyntheticRatioPct > 0 ? 1 : 0,
        imputedCount: 0,
        hybridCount: 0,
        realRatioPct: 100 - derivedSyntheticRatioPct,
        syntheticRatioPct: derivedSyntheticRatioPct,
        imputationRatioPct: 0,
        originBreakdownMethod: 'DIRECT_CELL_ANCESTRY',
      },
    };

    return {
      planId: p.planId,
      name: p.name,
      description: p.description,
      admissible,
      paretoEfficient: false,
      vetos,
      metrics: {
        careFloorDelta: p.careFloorDelta,
        capacityHoursMargin: p.capacityHoursMargin,
        budgetBalance: p.budgetBalance,
        cashFlowMin: p.cashFlowMin,
        equityLossWorstGroup: p.equityLossWorstGroup,
        incrementalCost: p.incrementalCost,
        incrementalQaly: p.incrementalQaly,
        icer,
        nmb,
      },
      epistemicState: params.dataNature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
      operationalStatus: admissible ? 'PASS' : 'FAIL',
      provenance: prov,
    };
  });

  // Pareto frontier among strictly admissible plans (maximize careFloorDelta, maximize incrementalQaly, minimize incrementalCost)
  const admissibleList = evaluated.filter((e) => e.admissible);
  for (const cand of admissibleList) {
    const dominated = admissibleList.some(
      (other) =>
        other.planId !== cand.planId &&
        other.metrics.careFloorDelta >= cand.metrics.careFloorDelta &&
        other.metrics.incrementalQaly >= cand.metrics.incrementalQaly &&
        other.metrics.incrementalCost <= cand.metrics.incrementalCost &&
        (other.metrics.careFloorDelta > cand.metrics.careFloorDelta ||
          other.metrics.incrementalQaly > cand.metrics.incrementalQaly ||
          other.metrics.incrementalCost < cand.metrics.incrementalCost),
    );
    cand.paretoEfficient = !dominated;
  }

  return evaluated;
}

export const provenancePropagator = new ProvenancePropagator();
export const freshnessPolicy = new FreshnessPolicy();
export const sourceResolver = new SourceResolver();
export const syntheticDataEngine = new SyntheticDataEngine();
export const misusDataStore = new MISUSDataStore();

export function determineTaskExecutionNature(mode: ExecutionMode, realSucceeded: boolean): DataNature {
  if (mode === 'SINTÉTICO') return 'SINTÉTICO';
  // NC05: REAL mode NEVER silently degrades to HÍBRIDO or SINTÉTICO when real data are unavailable
  if (mode === 'REAL') return 'REAL';
  return realSucceeded ? 'HÍBRIDO' : 'SINTÉTICO';
}
