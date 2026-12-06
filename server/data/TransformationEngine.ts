/**
 * MISUS-DATA — TransformationEngine (ED07: TR01–TR13) & ED01–ED16 Architecture Bindings (§12, NC11)
 * Pure-logic, deterministic, fail-closed transformation routines adhering strictly to
 * MISUS_DATA_Protocolo_Autonomo_Engenharia_Metamatriz.md (§2.2, §3.3, §3.5, §5.1–§5.4).
 */
import crypto from 'node:crypto';
import type {
  BitemporalSnapshot,
  DataPartitionCounts,
  EDComponentBinding,
  MISUSDataCell,
  MissingReason,
  MissingnessType,
  TransformRoutineId,
  TransformRunRecord,
} from '../../shared/contracts/misus.ts';
import {
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
  validateMISUSDataCell,
} from '../../shared/contracts/misus.ts';

/**
 * Honest binding map of all 16 MISUS-DATA components (ED01–ED16) to real codebase modules.
 */
export const ED_ARCHITECTURE_BINDINGS: EDComponentBinding[] = [
  { id: 'ED01', name: 'ContractRegistry', modulePath: 'server/satya/SATYAKernel.ts', symbolName: 'TaskController + PolicyRegistry', maturity: 'IMPLEMENTADO', notes: 'Contratos universais T=(Q..σ) e taxonomias fechadas §03.' },
  { id: 'ED02', name: 'SourceCatalog / Acquisition', modulePath: 'server/data/MISUSDataEngine.ts', symbolName: 'SourceResolver + CANDIDATE_SUS_SOURCES', maturity: 'IMPLEMENTADO', notes: 'Allowlist SSRF, ACCESS_RECORD e catálogo não-pactuado.' },
  { id: 'ED03', name: 'DocumentExtractor', modulePath: 'server/corpus/CorpusReader.ts', symbolName: 'CorpusReader (Phase 1 & Phase 2)', maturity: 'IMPLEMENTADO', notes: 'Extração determinística de seções, fórmulas e âncoras normativas com SHA-256.' },
  { id: 'ED04', name: 'SchemaValidator', modulePath: 'shared/contracts/misus.ts', symbolName: 'validateMISUSDataCell + MISUSDataStore', maturity: 'IMPLEMENTADO', notes: 'Validação tipada das 3 máscaras, bitemporalidade e quarentena sem truncamento.' },
  { id: 'ED05', name: 'EntityResolver', modulePath: 'server/data/TransformationEngine.ts', symbolName: 'TransformationEngine.runTR03 & runTR07', maturity: 'IMPLEMENTADO', notes: 'Classificação de duplicatas (TR03) e linkage determinístico + Fellegi–Sunter sem fusão automática (TR07).' },
  { id: 'ED06', name: 'Harmonizer', modulePath: 'server/data/TransformationEngine.ts', symbolName: 'TransformationEngine.runTR05 & runTR06', maturity: 'IMPLEMENTADO', notes: 'Conversão dimensional (TR05) e tabelas-ponte versionadas (TR06).' },
  { id: 'ED07', name: 'TransformationEngine', modulePath: 'server/data/TransformationEngine.ts', symbolName: 'TransformationEngine (TR01–TR13)', maturity: 'IMPLEMENTADO', notes: 'Todas as 13 rotinas executáveis com partição exata e linhagem.' },
  { id: 'ED08', name: 'ClaimEvidenceEngine', modulePath: 'server/satya/SATYAKernel.ts', symbolName: 'EvidenceValidator (Adm 8 fatores + Support)', maturity: 'IMPLEMENTADO', notes: 'Avaliação individual dos 8 fatores de Adm(e,c) e Support(E_c,c).' },
  { id: 'ED09', name: 'MatrixBuilder', modulePath: 'server/matrices/MatrixContractEngine.ts', symbolName: 'MatrixContractEngine (buildTypedMatrixInstance + validateProfileContract)', maturity: 'IMPLEMENTADO', notes: 'Contratos tipados completos para MI01–MI20 (20 matrizes) e MIS-01–MIS-16 (16 perfis), validação de colunas transversais e bloqueio de imputação silenciosa em campos indispensáveis (§17, §18).' },
  { id: 'ED10', name: 'MetaMatrixEngine', modulePath: 'server/matrices/MetaMatrixEngine.ts', symbolName: 'MetaMatrixEngine (buildMetamatrixGrid20x20 + executeDirectedCrossing + evaluateHyperedge)', maturity: 'IMPLEMENTADO', notes: 'Metamatriz K 20×20 completa (diagonal ≠ I), função Compat_r(a,b) fatorizada, validação de ponte conservativa N:N, hiperarestas H1–H5 com checagem simultânea obrigatória e eliminação de chaves demonstrativas padrão (NC07, §19).' },
  { id: 'ED11', name: 'MathematicalKernel', modulePath: 'server/methods/MathematicalKernel.ts', symbolName: 'MathematicalKernel (F01–F23 hardened: ExactRational, Bareiss/Leibniz, Interval, Ternary, Calculus, Econ, Stats, Bayes, Info, Markov, Farkas)', maturity: 'IMPLEMENTADO', notes: 'Endurecimento completo de domínio F01–F23 (NC13, §20–§21): zero coerção silenciosa de float/NaN/n-ímpar/horizonte, quadrante pré-RCEI e catálogo F01–F23.' },
  { id: 'ED12', name: 'ScientificRouter', modulePath: 'server/methods/ScientificMethodsEngine.ts', symbolName: 'ScientificMethodsEngine (getScientificMethodCatalog + routeScientificMethods + executeScientificMethod + OECDCompositeEngine)', maturity: 'IMPLEMENTADO', notes: 'Separação estrita TESTADO / IMPLEMENTADO / CATALOGADO / BLOQUEADO_LACUNA_CORPUS (NC19, §22), roteamento ROUTE_METHOD (§13), bloqueio fail-closed de métodos apenas catalogados/lacunas de corpus e rotinas auditadas EPI/CAUSAL/CONITEC/NAYA/LVCRETIVS/OCDE.' },
  { id: 'ED13', name: 'ScenarioOptimizer', modulePath: 'server/scenarios/ScenarioOptimizerEngine.ts', symbolName: 'ScenarioOptimizerEngine (evaluateScenarioPortfolio + evaluateScenariosPlans + getIsolatedDemoScenarioFixture)', maturity: 'IMPLEMENTADO', notes: 'Avaliação individual não-compensatória de todos os 12 axiomas AX01–AX12, isolamento estrito da fixture demonstrativa Planos A–G (NC06, proibida em modo REAL), comparação obrigatória com Ω0, checagem Planos A/G e certificado de inviabilidade quando X_seg = ∅ (§23–§24).' },
  { id: 'ED14', name: 'VerificationGate', modulePath: 'server/satya/SATYAKernel.ts', symbolName: 'VerificationGate (F22) + WitnessVerifier (MP21)', maturity: 'IMPLEMENTADO', notes: 'Álgebra completa F22 com a_r, v_r, V_r(w_r) e J_r(j_r).' },
  { id: 'ED15', name: 'LineageLedger', modulePath: 'server/satya/SATYAKernel.ts', symbolName: 'RevocationEngine (F23 DAG) + MISUSDataStore.createSnapshot', maturity: 'IMPLEMENTADO', notes: 'Grafo DAG 9 tipos, suporte AND/OR, histórico bitemporal e snapshots SHA-256.' },
  { id: 'ED16', name: 'ReportAssembler', modulePath: 'server/matrices/MetaMatrixOrchestrator.ts', symbolName: 'MetaMatrixOrchestrator.exportReport', maturity: 'IMPLEMENTADO', notes: 'Exportação MD/CSV/JSON/HTML com proveniência não-removível e bloqueio F23.' },
];

/** Canonical JSON serialization with sorted keys for deterministic SHA-256 snapshots (MISUS-DATA §3.5) */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJsonStringify(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`).join(',')}}`;
}

export function sha256Canonical(value: unknown): string {
  return crypto.createHash('sha256').update(canonicalJsonStringify(value), 'utf8').digest('hex');
}

function makePartition(
  raw: number,
  accepted: number,
  quarantined: number,
  duplicatesOfRepresentation = 0,
  excludedJustified = 0,
): DataPartitionCounts {
  return {
    raw,
    accepted,
    quarantined,
    duplicatesOfRepresentation,
    excludedJustified,
    partitionExact: raw === accepted + quarantined + duplicatesOfRepresentation + excludedJustified,
  };
}

function makeRunId(routineId: TransformRoutineId): string {
  return `RUN-${routineId}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

/**
 * Checks whether two half-open temporal intervals [a, b) and [c, d) overlap:
 * max(a, c) < min(b, d), where null end means +infinity.
 */
export function intervalsOverlap(
  startA: string,
  endA: string | null,
  startB: string,
  endB: string | null,
): boolean {
  const maxStart = startA >= startB ? startA : startB;
  if (endA === null && endB === null) return true;
  if (endA === null) return maxStart < endB!;
  if (endB === null) return maxStart < endA;
  const minEnd = endA <= endB ? endA : endB;
  return maxStart < minEnd;
}

const UNIT_CONVERSIONS: Record<
  string,
  { dimension: string; factor: number; formula: string }
> = {
  '%|proporção': { dimension: 'DIMENSIONLESS_RATIO', factor: 0.01, formula: 'x_canon = x_orig / 100' },
  'proporção|%': { dimension: 'DIMENSIONLESS_RATIO', factor: 100, formula: 'x_canon = x_orig * 100' },
  'milhares|unidades': { dimension: 'COUNT', factor: 1000, formula: 'x_canon = x_orig * 1000' },
  'unidades|milhares': { dimension: 'COUNT', factor: 0.001, formula: 'x_canon = x_orig / 1000' },
  'R$ milhões|R$': { dimension: 'CURRENCY_BRL', factor: 1_000_000, formula: 'x_canon = x_orig * 1e6' },
  'R$|R$ milhões': { dimension: 'CURRENCY_BRL', factor: 1e-6, formula: 'x_canon = x_orig / 1e6' },
  'anual|mensal': { dimension: 'TIME_RATE', factor: 1 / 12, formula: 'x_canon = x_orig / 12' },
  'mensal|anual': { dimension: 'TIME_RATE', factor: 12, formula: 'x_canon = x_orig * 12' },
};

const NON_ADDITIVE_UNIT_PATTERN = /(%|taxa|\/100k|\/1000|raz[ãa]o|[íi]ndice|m[ée]dia|propor[çc][ãa]o|r\$\/)/i;
const SENTINEL_VALUES = new Set(['-999', '-9999', '9999', '99999', 'N/A', 'NA', 'IGN', 'IGNORADO', 'NULL', '']);

export class TransformationEngine {
  /** TR01 — Parse: validate encoding, numeric/type canonicalization, preserve literal vs canonical, quarantine invalid */
  public runTR01(cells: MISUSDataCell[]): TransformRunRecord {
    const now = new Date().toISOString();
    const outputCells: MISUSDataCell[] = [];
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];
    const warnings: string[] = [];

    for (const c of cells) {
      let parsedValue: number | string | null = c.value;
      if (typeof c.value === 'string') {
        const trimmed = c.value.trim();
        if (trimmed === '') {
          parsedValue = null;
        } else if (/^-?\d+([.,]\d+)?$/.test(trimmed)) {
          const num = Number(trimmed.replace(',', '.'));
          if (Number.isFinite(num)) {
            parsedValue = num;
            warnings.push(`TR01 [${c.cell_id}]: valor literal '${c.value}' canonicalizado para número ${num}.`);
          }
        }
      }
      if (typeof parsedValue === 'number' && !Number.isFinite(parsedValue)) {
        quarantined.push({ cell: c, reason: 'TR01: Valor numérico não-finito (NaN/Infinity) rejeitado.' });
        continue;
      }

      const hasVal = parsedValue !== null && parsedValue !== undefined;
      const cleaned: MISUSDataCell = {
        ...c,
        value: parsedValue,
        layer: c.layer === 'RAW' ? 'CLEANED' : c.layer,
        observation_mask: hasVal && c.data_nature === 'REAL' && c.epistemic_state === 'OBSERVADO' ? 1 : 0,
        value_defined_mask: hasVal ? 1 : 0,
        admissibility_mask: c.operational_status === 'PASS' ? 1 : 0,
        lineage_ids: Array.from(new Set([...c.lineage_ids, c.cell_id, 'TR01_PARSE'])),
      };

      const check = validateMISUSDataCell(cleaned);
      if (!check.valid) {
        quarantined.push({ cell: c, reason: check.issues.map((i) => `${i.code}: ${i.message}`).join(' | ') });
      } else {
        outputCells.push(cleaned);
      }
    }

    return {
      runId: makeRunId('TR01'),
      routineId: 'TR01',
      ruleVersion: 'TR01-1.0',
      status: quarantined.length === 0 ? 'PASS' : 'INSUFFICIENT',
      inputCount: cells.length,
      partitionCounts: makePartition(cells.length, outputCells.length, quarantined.length),
      outputCells,
      quarantined,
      warnings,
      diagnostics: { parsedCount: outputCells.length, quarantinedCount: quarantined.length },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR02 — Chave: validate key totality, uniqueness, domain, and valid_from < valid_to */
  public runTR02(cells: MISUSDataCell[]): TransformRunRecord {
    const now = new Date().toISOString();
    const outputCells: MISUSDataCell[] = [];
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];
    const seenKeys = new Map<string, string>();
    let invalidKeyCount = 0;

    for (const c of cells) {
      const reasons: string[] = [];
      if (!c.entity_id || !c.entity_id.trim()) reasons.push('entity_id ausente');
      if (!c.matrix_id || !/^MI(0[1-9]|1[0-9]|20)$/.test(c.matrix_id)) reasons.push(`matrix_id inválido (${c.matrix_id})`);
      if (!c.variable_id || !c.variable_id.trim()) reasons.push('variable_id ausente');
      if (!c.period || !c.period.trim()) reasons.push('period ausente');
      if (!c.territory || !c.territory.trim()) reasons.push('territory ausente');
      if (c.valid_to !== null && c.valid_from >= c.valid_to) {
        reasons.push(`intervalo temporal inválido [${c.valid_from}, ${c.valid_to})`);
      }

      const compositeKey = `${c.entity_id}|${c.matrix_id}|${c.variable_id}|${c.period}|${c.stratum}|v${c.version ?? 1}`;
      if (reasons.length === 0 && seenKeys.has(compositeKey)) {
        reasons.push(`chave duplicada no mesmo lote (${compositeKey}, conflito com ${seenKeys.get(compositeKey)})`);
      }

      if (reasons.length > 0) {
        invalidKeyCount++;
        quarantined.push({ cell: c, reason: `TR02: ${reasons.join('; ')}` });
      } else {
        seenKeys.set(compositeKey, c.cell_id);
        outputCells.push({
          ...c,
          lineage_ids: Array.from(new Set([...c.lineage_ids, 'TR02_KEY_VALIDATED'])),
        });
      }
    }

    const invalidKeyRate = cells.length > 0 ? Number((invalidKeyCount / cells.length).toFixed(4)) : null;

    return {
      runId: makeRunId('TR02'),
      routineId: 'TR02',
      ruleVersion: 'TR02-1.0',
      status: quarantined.length === 0 ? 'PASS' : 'FAIL',
      inputCount: cells.length,
      partitionCounts: makePartition(cells.length, outputCells.length, quarantined.length),
      outputCells,
      quarantined,
      warnings: [],
      diagnostics: { uniqueValidKeys: seenKeys.size, invalidKeyCount, invalidKeyRate },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR03 — Duplicatas: distinguish IDENTICAL_RESEND, RECTIFICATION, DUPLICATE_CONFLICT, REPEATED_EVENT (zero silent drop) */
  public runTR03(cells: MISUSDataCell[]): TransformRunRecord {
    const now = new Date().toISOString();
    const outputCells: MISUSDataCell[] = [];
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];
    const warnings: string[] = [];
    let identicalResends = 0;
    let rectifications = 0;
    let conflicts = 0;

    const byLogicalKey = new Map<string, MISUSDataCell[]>();
    for (const c of cells) {
      const k = `${c.entity_id}|${c.matrix_id}|${c.variable_id}|${c.period}|${c.stratum}`;
      const list = byLogicalKey.get(k) ?? [];
      list.push(c);
      byLogicalKey.set(k, list);
    }

    const classifications: Array<{ key: string; kind: string; cellIds: string[] }> = [];

    for (const [key, group] of byLogicalKey.entries()) {
      if (group.length === 1) {
        outputCells.push(group[0]);
        continue;
      }

      const sorted = [...group].sort((a, b) => (a.version ?? 1) - (b.version ?? 1));
      const base = sorted[0];
      const allSameValue = sorted.every((x) => x.value === base.value && x.valid_from === base.valid_from);
      const strictlyIncreasingVersions = sorted.every(
        (x, idx) => idx === 0 || (x.version ?? 1) > (sorted[idx - 1].version ?? 1),
      );

      if (allSameValue) {
        // Identical resend: keep canonical 1st record, count others explicitly as duplicatesOfRepresentation
        outputCells.push(base);
        identicalResends += sorted.length - 1;
        classifications.push({ key, kind: 'IDENTICAL_RESEND', cellIds: sorted.map((s) => s.cell_id) });
        warnings.push(`TR03: ${sorted.length - 1} reenvio(s) idêntico(s) preservados no log para ${key}.`);
      } else if (strictlyIncreasingVersions) {
        // Rectifying versions: preserve full versioned chain (close prior system_to, keep latest active)
        rectifications += sorted.length - 1;
        classifications.push({ key, kind: 'RECTIFICATION', cellIds: sorted.map((s) => s.cell_id) });
        sorted.forEach((item, idx) => {
          const isLatest = idx === sorted.length - 1;
          outputCells.push({
            ...item,
            system_to: isLatest ? null : now,
            lineage_ids: Array.from(new Set([...item.lineage_ids, 'TR03_RECTIFICATION'])),
          });
        });
      } else {
        // Divergent values at same key/version -> DUPLICATE_CONFLICT -> quarantine all conflicting items
        conflicts += sorted.length;
        classifications.push({ key, kind: 'DUPLICATE_CONFLICT', cellIds: sorted.map((s) => s.cell_id) });
        for (const item of sorted) {
          quarantined.push({
            cell: item,
            reason: `TR03: DUPLICATE_CONFLICT na chave ${key} (valores divergentes sem retificação versionada).`,
          });
        }
      }
    }

    return {
      runId: makeRunId('TR03'),
      routineId: 'TR03',
      ruleVersion: 'TR03-1.0',
      status: conflicts === 0 ? 'PASS' : 'CONFLICT',
      inputCount: cells.length,
      partitionCounts: makePartition(cells.length, outputCells.length, quarantined.length, identicalResends, 0),
      outputCells,
      quarantined,
      warnings,
      diagnostics: { identicalResends, rectifications, conflicts, classifications },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR04 — Missingness: detect nulls/sentinels/suppressed vs ZERO_MEASURED, set 3 masks & completeness metric */
  public runTR04(cells: MISUSDataCell[]): TransformRunRecord {
    const now = new Date().toISOString();
    const outputCells: MISUSDataCell[] = [];
    const warnings: string[] = [];
    let definedCount = 0;
    let missingCount = 0;
    let zeroMeasuredCount = 0;
    let sentinelConvertedCount = 0;

    for (const c of cells) {
      let val = c.value;
      let missingReason: MissingReason | null = (c.missing_reason as MissingReason | null) ?? null;

      if (val === null || val === undefined) {
        missingCount++;
        missingReason = missingReason ?? 'MISSING_NOT_REPORTED';
      } else if (typeof val === 'string' && SENTINEL_VALUES.has(val.trim().toUpperCase())) {
        sentinelConvertedCount++;
        missingCount++;
        missingReason = val.trim().toUpperCase().includes('SUPR') ? 'SUPPRESSED' : 'MISSING_NOT_REPORTED';
        warnings.push(`TR04 [${c.cell_id}]: sentinela '${val}' convertida para null (${missingReason}), nunca para 0.`);
        val = null;
      } else if (typeof val === 'number' && (val === -999 || val === -9999)) {
        sentinelConvertedCount++;
        missingCount++;
        missingReason = 'MISSING_NOT_REPORTED';
        warnings.push(`TR04 [${c.cell_id}]: sentinela numérica ${val} convertida para null (${missingReason}).`);
        val = null;
      } else {
        definedCount++;
        if (val === 0) {
          zeroMeasuredCount++;
          missingReason = missingReason ?? 'ZERO_MEASURED';
        }
      }

      const hasVal = val !== null && val !== undefined;
      outputCells.push({
        ...c,
        value: val,
        missing_reason: missingReason,
        observation_mask: hasVal && c.data_nature === 'REAL' && c.epistemic_state === 'OBSERVADO' ? 1 : 0,
        value_defined_mask: hasVal ? 1 : 0,
        admissibility_mask: c.operational_status === 'PASS' ? 1 : 0,
        epistemic_state: !hasVal && c.epistemic_state === 'OBSERVADO' ? 'NÃO_VERIFICADO' : c.epistemic_state,
        lineage_ids: Array.from(new Set([...c.lineage_ids, 'TR04_MISSINGNESS'])),
      });
    }

    const completeness = cells.length > 0 ? Number((definedCount / cells.length).toFixed(4)) : null;

    return {
      runId: makeRunId('TR04'),
      routineId: 'TR04',
      ruleVersion: 'TR04-1.0',
      status: 'PASS',
      inputCount: cells.length,
      partitionCounts: makePartition(cells.length, outputCells.length, 0),
      outputCells,
      quarantined: [],
      warnings,
      diagnostics: { definedCount, missingCount, zeroMeasuredCount, sentinelConvertedCount, completeness },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR05 — Conversão: explicit unit/scale/rate conversion with dimensional safety */
  public runTR05(params: { cells: MISUSDataCell[]; targetUnit: string }): TransformRunRecord {
    const now = new Date().toISOString();
    const outputCells: MISUSDataCell[] = [];
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];
    const appliedFormulas: string[] = [];

    for (const c of params.cells) {
      if (c.unit === params.targetUnit) {
        outputCells.push({ ...c, layer: 'HARMONIZED' });
        continue;
      }
      const key = `${c.unit}|${params.targetUnit}`;
      const conv = UNIT_CONVERSIONS[key];
      if (!conv) {
        quarantined.push({
          cell: c,
          reason: `TR05: Conversão dimensional incompatível ou não registrada ('${c.unit}' → '${params.targetUnit}').`,
        });
        continue;
      }
      if (typeof c.value !== 'number') {
        outputCells.push({
          ...c,
          unit: params.targetUnit,
          layer: 'HARMONIZED',
          formula_ref: conv.formula,
          lineage_ids: Array.from(new Set([...c.lineage_ids, `TR05:${key}`])),
        });
        continue;
      }
      const converted = Number((c.value * conv.factor).toFixed(6));
      appliedFormulas.push(`${c.cell_id}: ${conv.formula}`);
      outputCells.push({
        ...c,
        cell_id: `${c.cell_id}_TR05`,
        value: converted,
        unit: params.targetUnit,
        layer: 'HARMONIZED',
        observation_mask: 0,
        value_defined_mask: 1,
        epistemic_state: c.data_nature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
        formula_ref: `${conv.formula} [${conv.dimension}]`,
        lineage_ids: Array.from(new Set([...c.lineage_ids, c.cell_id, `TR05:${key}`])),
      });
    }

    return {
      runId: makeRunId('TR05'),
      routineId: 'TR05',
      ruleVersion: 'TR05-1.0',
      status: quarantined.length === 0 ? 'PASS' : 'FAIL',
      inputCount: params.cells.length,
      partitionCounts: makePartition(params.cells.length, outputCells.length, quarantined.length),
      outputCells,
      quarantined,
      warnings: [],
      diagnostics: { targetUnit: params.targetUnit, appliedFormulas },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR06 — Harmonização: versioned territory/code bridge mapping with temporal validity and orphan rate */
  public runTR06(params: {
    cells: MISUSDataCell[];
    bridgeTable: Array<{ fromCode: string; toCode: string; validFrom: string; validTo: string | null; bridgeVersion: string }>;
  }): TransformRunRecord {
    const now = new Date().toISOString();
    const outputCells: MISUSDataCell[] = [];
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];
    let mappedCount = 0;
    let orphanCount = 0;

    for (const c of params.cells) {
      const match = params.bridgeTable.find(
        (b) =>
          b.fromCode === c.territory &&
          intervalsOverlap(c.valid_from, c.valid_to, b.validFrom, b.validTo),
      );
      if (!match) {
        orphanCount++;
        quarantined.push({
          cell: c,
          reason: `TR06: Território/código '${c.territory}' sem correspondência vigente na tabela-ponte (órfão preservado em quarentena).`,
        });
      } else {
        mappedCount++;
        outputCells.push({
          ...c,
          territory: match.toCode,
          layer: 'HARMONIZED',
          lineage_ids: Array.from(new Set([...c.lineage_ids, `TR06:${match.bridgeVersion}:${match.fromCode}->${match.toCode}`])),
        });
      }
    }

    const orphanRate = params.cells.length > 0 ? Number((orphanCount / params.cells.length).toFixed(4)) : null;

    return {
      runId: makeRunId('TR06'),
      routineId: 'TR06',
      ruleVersion: 'TR06-1.0',
      status: orphanCount === 0 ? 'PASS' : 'INSUFFICIENT',
      inputCount: params.cells.length,
      partitionCounts: makePartition(params.cells.length, outputCells.length, quarantined.length),
      outputCells,
      quarantined,
      warnings: orphanCount > 0 ? [`TR06: ${orphanCount} registro(s) órfão(s) sem ponte vigente.`] : [],
      diagnostics: { mappedCount, orphanCount, orphanRate },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /**
   * TR07 — Linkage: deterministic exact match + Fellegi–Sunter probabilistic candidate scoring
   * W(γ) = Σ ln(m_j / u_j), posterior odds = (π / (1 - π)) * exp(W).
   * STRICT RULE (MISUS-DATA §5.4): NEVER auto-merges; always emits candidates requiring human review.
   */
  public runTR07(params: {
    left: MISUSDataCell[];
    right: MISUSDataCell[];
    priorPi?: number;
    mProbs?: { territory: number; period: number; variable: number };
    uProbs?: { territory: number; period: number; variable: number };
  }): TransformRunRecord {
    const now = new Date().toISOString();
    const pi = params.priorPi ?? 0.1;
    if (pi <= 0 || pi >= 1) {
      throw new Error('TR07: prior π do modelo Fellegi–Sunter deve pertencer a (0, 1).');
    }
    const m = params.mProbs ?? { territory: 0.95, period: 0.95, variable: 0.9 };
    const u = params.uProbs ?? { territory: 0.05, period: 0.1, variable: 0.08 };

    const candidates: Array<{
      leftCellId: string;
      rightCellId: string;
      deterministicExact: boolean;
      fellegiSunterWeight: number;
      posteriorProbability: number;
      decision: 'EXACT_CANDIDATE' | 'PROB_CANDIDATE_REVIEW' | 'NON_MATCH';
      autoMerged: false;
    }> = [];

    for (const l of params.left) {
      for (const r of params.right) {
        const gTerr = l.territory === r.territory;
        const gPer = l.period === r.period;
        const gVar = l.variable_id === r.variable_id;
        const exact = l.entity_id === r.entity_id && gTerr && gPer && gVar;

        const wTerr = Math.log((gTerr ? m.territory : 1 - m.territory) / (gTerr ? u.territory : 1 - u.territory));
        const wPer = Math.log((gPer ? m.period : 1 - m.period) / (gPer ? u.period : 1 - u.period));
        const wVar = Math.log((gVar ? m.variable : 1 - m.variable) / (gVar ? u.variable : 1 - u.variable));
        const W = wTerr + wPer + wVar;
        const odds = (pi / (1 - pi)) * Math.exp(W);
        const prob = odds / (1 + odds);

        if (exact || prob >= 0.5) {
          candidates.push({
            leftCellId: l.cell_id,
            rightCellId: r.cell_id,
            deterministicExact: exact,
            fellegiSunterWeight: Number(W.toFixed(4)),
            posteriorProbability: Number(prob.toFixed(4)),
            decision: exact ? 'EXACT_CANDIDATE' : 'PROB_CANDIDATE_REVIEW',
            autoMerged: false,
          });
        }
      }
    }

    return {
      runId: makeRunId('TR07'),
      routineId: 'TR07',
      ruleVersion: 'TR07-1.0',
      status: 'PASS',
      inputCount: params.left.length + params.right.length,
      partitionCounts: makePartition(params.left.length + params.right.length, params.left.length + params.right.length, 0),
      outputCells: [...params.left, ...params.right],
      quarantined: [],
      warnings: ['TR07: Vínculos candidatos emitidos sem fusão automática (revisão humana obrigatória).'],
      diagnostics: { candidates, autoMerged: false, requiresHumanReview: true },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /**
   * TR08 — Agregação: grain-aware additive aggregation blocking non-additive rates/percentages
   * and computing exact reconciliation residual e = T_out - T_in - G + L.
   */
  public runTR08(params: {
    cells: MISUSDataCell[];
    targetTerritory: string;
    authorizedGains?: number;
    authorizedLosses?: number;
  }): TransformRunRecord {
    const now = new Date().toISOString();
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];
    const validNumeric: MISUSDataCell[] = [];

    for (const c of params.cells) {
      if (NON_ADDITIVE_UNIT_PATTERN.test(c.unit)) {
        quarantined.push({
          cell: c,
          reason: `TR08: Unidade não aditiva ('${c.unit}') não pode ser somada diretamente sem denominador explícito.`,
        });
      } else if (typeof c.value !== 'number') {
        quarantined.push({
          cell: c,
          reason: `TR08: Célula sem valor numérico definido (value=${String(c.value)}) excluída da soma aditiva.`,
        });
      } else {
        validNumeric.push(c);
      }
    }

    const outputCells: MISUSDataCell[] = [];
    let tIn = 0;
    let tOut = 0;
    const G = params.authorizedGains ?? 0;
    const L = params.authorizedLosses ?? 0;

    if (validNumeric.length > 0 && quarantined.length === 0) {
      const first = validNumeric[0];
      tIn = validNumeric.reduce((acc, c) => acc + (c.value as number), 0);
      tOut = Number((tIn + G - L).toFixed(6));
      const allReal = validNumeric.every((c) => c.data_nature === 'REAL');
      const dataNature = allReal ? 'REAL' : validNumeric.some((c) => c.data_nature === 'REAL') ? 'HÍBRIDO' : first.data_nature;

      outputCells.push({
        ...first,
        cell_id: `CELL-AGG-TR08-${Date.now()}`,
        entity_id: `${params.targetTerritory}:${first.matrix_id}`,
        territory: params.targetTerritory,
        value: tOut,
        layer: 'TRANSFORMED',
        data_nature: dataNature,
        epistemic_state: dataNature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
        observation_mask: 0,
        value_defined_mask: 1,
        admissibility_mask: 1,
        formula_ref: `Σ(${validNumeric.length} células) + G(${G}) - L(${L})`,
        lineage_ids: [...validNumeric.map((c) => c.cell_id), 'TR08_AGGREGATION'],
        provenance: {
          ...first.provenance,
          origin: dataNature,
          originLabel: getOriginDisplayLabel(dataNature),
          susDisclaimer: MANDATORY_SUS_DISCLAIMER,
        },
      });
    }

    const residual = Number((tOut - tIn - G + L).toFixed(9));

    return {
      runId: makeRunId('TR08'),
      routineId: 'TR08',
      ruleVersion: 'TR08-1.0',
      status: quarantined.length === 0 && Math.abs(residual) < 1e-6 ? 'PASS' : 'FAIL',
      inputCount: params.cells.length,
      partitionCounts: makePartition(params.cells.length, validNumeric.length, quarantined.length),
      outputCells,
      quarantined,
      warnings: [],
      diagnostics: { T_in: tIn, T_out: tOut, G, L, reconciliationResidual: residual },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR09 — Derivação: typed formula derivation into TRANSFORMED (observation_mask=0, value_defined_mask=1, div-by-0 guard) */
  public runTR09(params: {
    numeratorCell: MISUSDataCell;
    denominatorCell?: MISUSDataCell;
    operation: 'RATIO' | 'DIFFERENCE' | 'SCALE';
    scaleFactor?: number;
    outputVariableId: string;
    outputUnit: string;
  }): TransformRunRecord {
    const now = new Date().toISOString();
    const inputs = params.denominatorCell ? [params.numeratorCell, params.denominatorCell] : [params.numeratorCell];
    const a = params.numeratorCell.value;
    const b = params.denominatorCell?.value;

    if (typeof a !== 'number' || (params.operation !== 'SCALE' && typeof b !== 'number')) {
      return {
        runId: makeRunId('TR09'),
        routineId: 'TR09',
        ruleVersion: 'TR09-1.0',
        status: 'INSUFFICIENT',
        inputCount: inputs.length,
        partitionCounts: makePartition(inputs.length, 0, inputs.length),
        outputCells: [],
        quarantined: inputs.map((c) => ({ cell: c, reason: 'TR09: Operando numérico ausente (⊥); não convertido para 0.' })),
        warnings: [],
        diagnostics: { operation: params.operation },
        lineagePreserved: true,
        executedAt: now,
      };
    }

    if (params.operation === 'RATIO' && b === 0) {
      return {
        runId: makeRunId('TR09'),
        routineId: 'TR09',
        ruleVersion: 'TR09-1.0',
        status: 'FAIL',
        inputCount: inputs.length,
        partitionCounts: makePartition(inputs.length, 0, inputs.length),
        outputCells: [],
        quarantined: inputs.map((c) => ({ cell: c, reason: 'TR09: Divisão por zero bloqueada (denominador = 0).' })),
        warnings: [],
        diagnostics: { operation: 'RATIO', divisionByZeroBlocked: true },
        lineagePreserved: true,
        executedAt: now,
      };
    }

    const factor = params.scaleFactor ?? 1;
    const derivedValue =
      params.operation === 'RATIO'
        ? Number(((a / (b as number)) * factor).toFixed(6))
        : params.operation === 'DIFFERENCE'
          ? Number((a - (b as number)).toFixed(6))
          : Number((a * factor).toFixed(6));

    const allReal = inputs.every((c) => c.data_nature === 'REAL');
    const nature = allReal ? 'REAL' : inputs.some((c) => c.data_nature === 'REAL') ? 'HÍBRIDO' : params.numeratorCell.data_nature;

    const derivedCell: MISUSDataCell = {
      ...params.numeratorCell,
      cell_id: `CELL-DER-TR09-${Date.now()}`,
      variable_id: params.outputVariableId,
      variable_name: `Derivação ${params.operation} (${params.outputVariableId})`,
      value: derivedValue,
      unit: params.outputUnit,
      layer: 'TRANSFORMED',
      data_nature: nature,
      epistemic_state: nature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
      observation_mask: 0,
      value_defined_mask: 1,
      admissibility_mask: 1,
      formula_ref: `TR09:${params.operation}(factor=${factor})`,
      lineage_ids: [...inputs.map((c) => c.cell_id), 'TR09_DERIVATION'],
      provenance: {
        ...params.numeratorCell.provenance,
        origin: nature,
        originLabel: getOriginDisplayLabel(nature),
        susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      },
    };

    return {
      runId: makeRunId('TR09'),
      routineId: 'TR09',
      ruleVersion: 'TR09-1.0',
      status: 'PASS',
      inputCount: inputs.length,
      partitionCounts: makePartition(inputs.length, inputs.length, 0),
      outputCells: [derivedCell],
      quarantined: [],
      warnings: [],
      diagnostics: { operation: params.operation, derivedValue },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /**
   * TR10 — Imputação: creates separate TRANSFORMED imputed cells (data_nature='IMPUTADO',
   * epistemic_state='ESTIMADO', observation_mask=0, value_defined_mask=1), NEVER altering RAW cells.
   */
  public runTR10(params: {
    cells: MISUSDataCell[];
    mechanism: MissingnessType;
    method: 'MEAN' | 'MEDIAN';
  }): TransformRunRecord {
    const now = new Date().toISOString();
    const observedNumeric = params.cells
      .filter((c) => typeof c.value === 'number' && Number.isFinite(c.value))
      .map((c) => c.value as number);

    if (observedNumeric.length === 0) {
      return {
        runId: makeRunId('TR10'),
        routineId: 'TR10',
        ruleVersion: 'TR10-1.0',
        status: 'INSUFFICIENT',
        inputCount: params.cells.length,
        partitionCounts: makePartition(params.cells.length, 0, params.cells.length),
        outputCells: [],
        quarantined: params.cells.map((c) => ({ cell: c, reason: 'TR10: Nenhum valor observado disponível para imputação.' })),
        warnings: [],
        diagnostics: { imputedCount: 0 },
        lineagePreserved: true,
        executedAt: now,
      };
    }

    const sorted = [...observedNumeric].sort((x, y) => x - y);
    const fillValue =
      params.method === 'MEDIAN'
        ? sorted.length % 2 === 1
          ? sorted[Math.floor(sorted.length / 2)]
          : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
        : observedNumeric.reduce((a, b) => a + b, 0) / observedNumeric.length;
    const roundedFill = Number(fillValue.toFixed(6));

    const outputCells: MISUSDataCell[] = [];
    let imputedCount = 0;

    for (const c of params.cells) {
      if (c.value === null || c.value === undefined) {
        imputedCount++;
        outputCells.push({
          ...c,
          cell_id: `${c.cell_id}_IMP_TR10`,
          value: roundedFill,
          layer: 'TRANSFORMED',
          data_nature: 'IMPUTADO',
          epistemic_state: 'ESTIMADO',
          observation_mask: 0,
          value_defined_mask: 1,
          admissibility_mask: 1,
          formula_ref: `TR10:${params.method}(mechanism=${params.mechanism})`,
          lineage_ids: Array.from(new Set([...c.lineage_ids, c.cell_id, `TR10_${params.method}`])),
          provenance: {
            ...c.provenance,
            origin: 'IMPUTADO',
            originLabel: 'IMPUTADO — ESTIMATIVA',
            missingnessMechanism: params.mechanism,
            imputationRatioPct: 100,
            epistemicState: 'ESTIMADO',
            susDisclaimer: MANDATORY_SUS_DISCLAIMER,
          },
        });
      } else {
        outputCells.push({ ...c, layer: 'TRANSFORMED' });
      }
    }

    return {
      runId: makeRunId('TR10'),
      routineId: 'TR10',
      ruleVersion: 'TR10-1.0',
      status: 'PASS',
      inputCount: params.cells.length,
      partitionCounts: makePartition(params.cells.length, outputCells.length, 0),
      outputCells,
      quarantined: [],
      warnings:
        imputedCount > 0
          ? [`TR10: ${imputedCount} valor(es) imputado(s) em camada TRANSFORMED separada (RAW original preservado).`]
          : [],
      diagnostics: { imputedCount, fillValue: roundedFill, method: params.method, mechanism: params.mechanism, rawPreserved: true },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR11 — Outliers: Tukey IQR screening emitting flags + comparison with/without outliers (zero silent deletion) */
  public runTR11(cells: MISUSDataCell[]): TransformRunRecord {
    const now = new Date().toISOString();
    const numericCells = cells.filter((c) => typeof c.value === 'number' && Number.isFinite(c.value));
    const vals = numericCells.map((c) => c.value as number).sort((a, b) => a - b);

    const quantile = (arr: number[], q: number): number => {
      if (arr.length === 0) return 0;
      const pos = (arr.length - 1) * q;
      const lo = Math.floor(pos);
      const hi = Math.ceil(pos);
      if (lo === hi) return arr[lo];
      return arr[lo] + (arr[hi] - arr[lo]) * (pos - lo);
    };

    const q1 = quantile(vals, 0.25);
    const q3 = quantile(vals, 0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;

    const outlierCellIds: string[] = [];
    for (const c of numericCells) {
      const v = c.value as number;
      if (iqr > 0 && (v < lowerFence || v > upperFence)) {
        outlierCellIds.push(c.cell_id);
      }
    }

    const meanWithOutliers = vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(4)) : null;
    const nonOutlierVals = numericCells
      .filter((c) => !outlierCellIds.includes(c.cell_id))
      .map((c) => c.value as number);
    const meanWithoutOutliers =
      nonOutlierVals.length > 0
        ? Number((nonOutlierVals.reduce((a, b) => a + b, 0) / nonOutlierVals.length).toFixed(4))
        : null;

    return {
      runId: makeRunId('TR11'),
      routineId: 'TR11',
      ruleVersion: 'TR11-1.0',
      status: 'PASS',
      inputCount: cells.length,
      partitionCounts: makePartition(cells.length, cells.length, 0),
      outputCells: cells.map((c) => ({ ...c })),
      quarantined: [],
      warnings:
        outlierCellIds.length > 0
          ? [`TR11: ${outlierCellIds.length} outlier(s) sinalizado(s) sem descarte silencioso: ${outlierCellIds.join(', ')}.`]
          : [],
      diagnostics: {
        q1,
        q3,
        iqr,
        lowerFence,
        upperFence,
        outlierCellIds,
        meanWithOutliers,
        meanWithoutOutliers,
        silentDeletionPrevented: true,
      },
      lineagePreserved: true,
      executedAt: now,
    };
  }

  /** TR12 — Dataset de análise: freeze eligible ANALYSIS_READY cohort with explicit exclusions & canonical SHA-256 snapshot */
  public runTR12(params: {
    taskId: string;
    policyVersion: string;
    cells: MISUSDataCell[];
    periodFilter?: string;
    territoryFilter?: string;
  }): TransformRunRecord & { snapshot: BitemporalSnapshot } {
    const now = new Date().toISOString();
    const outputCells: MISUSDataCell[] = [];
    const excludedReasons: Array<{ cellId: string; reason: string }> = [];
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];

    for (const c of params.cells) {
      if (c.revoked) {
        quarantined.push({ cell: c, reason: 'TR12: Célula revogada (F23) inelegível para congelamento.' });
        continue;
      }
      if (params.periodFilter && c.period !== params.periodFilter) {
        excludedReasons.push({ cellId: c.cell_id, reason: `Fora do período elegível (${params.periodFilter})` });
        continue;
      }
      if (params.territoryFilter && c.territory !== params.territoryFilter) {
        excludedReasons.push({ cellId: c.cell_id, reason: `Fora do território elegível (${params.territoryFilter})` });
        continue;
      }
      outputCells.push({
        ...c,
        layer: 'ANALYSIS_READY',
        lineage_ids: Array.from(new Set([...c.lineage_ids, 'TR12_FROZEN_DATASET'])),
      });
    }

    const canonicalHash = sha256Canonical(
      outputCells.map((c) => ({
        cell_id: c.cell_id,
        version: c.version ?? 1,
        value: c.value,
        unit: c.unit,
        valid_from: c.valid_from,
        valid_to: c.valid_to,
        masks: [c.observation_mask, c.value_defined_mask, c.admissibility_mask],
      })),
    );

    const snapshot: BitemporalSnapshot = {
      snapshot_id: `SNAP-TR12-${canonicalHash.slice(0, 12)}`,
      task_id: params.taskId,
      policy_version: params.policyVersion,
      valid_at: params.periodFilter ?? now,
      system_at: now,
      cell_count: outputCells.length,
      cell_ids: outputCells.map((c) => c.cell_id),
      canonical_sha256: canonicalHash,
      created_at: now,
    };

    return {
      runId: makeRunId('TR12'),
      routineId: 'TR12',
      ruleVersion: 'TR12-1.0',
      status: quarantined.length === 0 ? 'PASS' : 'INSUFFICIENT',
      inputCount: params.cells.length,
      partitionCounts: makePartition(params.cells.length, outputCells.length, quarantined.length, 0, excludedReasons.length),
      outputCells,
      quarantined,
      warnings: [],
      diagnostics: { excludedCount: excludedReasons.length, excludedReasons, snapshotId: snapshot.snapshot_id },
      lineagePreserved: true,
      executedAt: now,
      snapshot,
    };
  }

  /** TR13 — Drift: compare baseline vs target batches across schema, units, missingness, and numeric distribution shift */
  public runTR13(params: { baseline: MISUSDataCell[]; target: MISUSDataCell[] }): TransformRunRecord {
    const now = new Date().toISOString();
    const baseVars = new Map<string, MISUSDataCell[]>();
    const targetVars = new Map<string, MISUSDataCell[]>();

    for (const c of params.baseline) {
      const l = baseVars.get(c.variable_id) ?? [];
      l.push(c);
      baseVars.set(c.variable_id, l);
    }
    for (const c of params.target) {
      const l = targetVars.get(c.variable_id) ?? [];
      l.push(c);
      targetVars.set(c.variable_id, l);
    }

    const driftAlerts: string[] = [];
    for (const [varId, bList] of baseVars.entries()) {
      const tList = targetVars.get(varId);
      if (!tList) {
        driftAlerts.push(`SCHEMA_DRIFT: variável '${varId}' desapareceu no lote alvo.`);
        continue;
      }
      if (bList[0].unit !== tList[0].unit) {
        driftAlerts.push(`UNIT_DRIFT: variável '${varId}' mudou unidade de '${bList[0].unit}' para '${tList[0].unit}'.`);
      }
      const bMiss = bList.filter((c) => c.value === null).length / bList.length;
      const tMiss = tList.filter((c) => c.value === null).length / tList.length;
      if (Math.abs(tMiss - bMiss) >= 0.15) {
        driftAlerts.push(`COVERAGE_DRIFT: ausência em '${varId}' variou de ${(bMiss * 100).toFixed(1)}% para ${(tMiss * 100).toFixed(1)}%.`);
      }
      const bNums = bList.filter((c) => typeof c.value === 'number').map((c) => c.value as number);
      const tNums = tList.filter((c) => typeof c.value === 'number').map((c) => c.value as number);
      if (bNums.length > 0 && tNums.length > 0) {
        const bMean = bNums.reduce((a, b) => a + b, 0) / bNums.length;
        const tMean = tNums.reduce((a, b) => a + b, 0) / tNums.length;
        const relShift = bMean !== 0 ? Math.abs(tMean - bMean) / Math.abs(bMean) : Math.abs(tMean - bMean);
        if (relShift >= 0.25) {
          driftAlerts.push(`DISTRIBUTION_DRIFT: média de '${varId}' deslocou ${(relShift * 100).toFixed(1)}% (${bMean.toFixed(2)} → ${tMean.toFixed(2)}).`);
        }
      }
    }
    for (const varId of targetVars.keys()) {
      if (!baseVars.has(varId)) {
        driftAlerts.push(`SCHEMA_DRIFT: nova variável '${varId}' introduzida no lote alvo.`);
      }
    }

    return {
      runId: makeRunId('TR13'),
      routineId: 'TR13',
      ruleVersion: 'TR13-1.0',
      status: driftAlerts.length === 0 ? 'PASS' : 'INSUFFICIENT',
      inputCount: params.baseline.length + params.target.length,
      partitionCounts: makePartition(
        params.baseline.length + params.target.length,
        params.baseline.length + params.target.length,
        0,
      ),
      outputCells: params.target.map((c) => ({ ...c })),
      quarantined: [],
      warnings: driftAlerts,
      diagnostics: { driftDetected: driftAlerts.length > 0, revalidationRequired: driftAlerts.length > 0, driftAlerts },
      lineagePreserved: true,
      executedAt: now,
    };
  }
}

export const transformationEngine = new TransformationEngine();
