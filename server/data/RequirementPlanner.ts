/**
 * MISUS — Key-Level Requirement Planner, Bitemporal Period Normalizer & Selective Resolver
 * (MISUS-AUTO-DATA-1.0 §06, §07, §08, §09)
 *
 * Guarantees:
 * - Valid ISO bitemporal intervals (never concatenates `-01` onto `2026-Q1` — AUTO-18).
 * - Compiles key-level RequiredCellSpec[] from target matrices, Territory, Period, and profile.
 * - Strictly marks MI01 (territorial/normative identity), MI03 (norms/competences), MI05 (scientific
 *   evidence/citations), and MI20 (audit receipts) as `synthesizable: false` (AUTO-14).
 * - Partition Q = Q_real ⊔ Q_synth ⊔ Q_block at key level (AUTO-12, AUTO-13, AUTO-15, AUTO-16):
 *   - Real official cells ALWAYS take priority and are NEVER overwritten by synthetic cells (AUTO-19).
 *   - STRICT_REAL never synthesizes any missing key (G_synth = ∅).
 *   - When fresh official real data arrives for a key previously covered by synthetic data, records
 *     exact superseding lineage for F23 invalidation/recalculation (AUTO-20).
 * - Exact denominator coverage breakdown: cobertura_real = |Q_real|/|Q|, cobertura_sintetica = |Q_synth|/|Q|,
 *   lacunas = |Q_block|/|Q| (AUTO-21).
 * - Contextualized reproducible synthetic generator routed by variable nature (counts, bounded rates 0<=N<=D,
 *   signed monetary balances, stock/flow queue balance fila_{t+1} = fila_t + entradas - atendimentos - saidas >= 0).
 */
import crypto from 'node:crypto';
import type {
  CoverageBreakdown,
  DataNature,
  KeyResolutionEntry,
  MISUSDataCell,
  MatrixId,
  OrchestrationPolicy,
  PeriodNormalization,
  RequiredCellSpec,
  Territory,
  VariableDataKind,
} from '../../shared/contracts/misus.ts';
import { getOriginDisplayLabel, MANDATORY_SUS_DISCLAIMER } from '../../shared/contracts/misus.ts';
import { sha256Canonical } from './TransformationEngine.ts';

/**
 * Matrices whose official identity, legal norms, scientific citations, or audit receipts
 * MUST NEVER be synthesized under any orchestration policy (AUTO-14 / §09).
 */
export const NON_SYNTHESIZABLE_MATRICES = new Set<MatrixId>(['MI01', 'MI03', 'MI05', 'MI20']);

function lastDayOfMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Normalizes any user/system period expression into strict ISO `valid_from` / `valid_to` (AUTO-18).
 * Never produces malformed dates like `2026-Q1-01`.
 */
export function normalizePeriodInterval(rawInput: string | null | undefined): PeriodNormalization {
  const raw = String(rawInput ?? '').trim();

  if (!raw || raw.toUpperCase() === 'LATEST_OFFICIAL' || raw.toLowerCase() === 'ultimo_oficial') {
    // Latest broadly comparable official annual competence (IBGE SIDRA 6579 / SICONFI RREO 2024)
    return {
      raw_input: raw || 'LATEST_OFFICIAL',
      canonical_period: '2024',
      granularity: 'ANNUAL',
      valid_from: '2024-01-01',
      valid_to: '2024-12-31',
      year: 2024,
      quarter: null,
      month: null,
      resolved_latest_official: true,
      notes: 'Resolvido automaticamente para a última competência anual amplamente comparável nas fontes públicas (2024).',
    };
  }

  // Quarterly: YYYY-Q1..Q4
  const qMatch = /^(\d{4})-Q([1-4])$/i.exec(raw);
  if (qMatch) {
    const year = Number(qMatch[1]);
    const q = Number(qMatch[2]);
    const startMonth = (q - 1) * 3 + 1;
    const endMonth = q * 3;
    return {
      raw_input: raw,
      canonical_period: `${year}-Q${q}`,
      granularity: 'QUARTERLY',
      valid_from: `${year}-${pad2(startMonth)}-01`,
      valid_to: `${year}-${pad2(endMonth)}-${pad2(lastDayOfMonth(year, endMonth))}`,
      year,
      quarter: q,
      month: null,
      resolved_latest_official: false,
      notes: `Trimestre civil ${year}-Q${q} normalizado para intervalo ISO exato.`,
    };
  }

  // Bimonthly: YYYY-B1..B6 (SICONFI/SIOPS)
  const bMatch = /^(\d{4})-B([1-6])$/i.exec(raw);
  if (bMatch) {
    const year = Number(bMatch[1]);
    const b = Number(bMatch[2]);
    const startMonth = (b - 1) * 2 + 1;
    const endMonth = b * 2;
    return {
      raw_input: raw,
      canonical_period: `${year}-B${b}`,
      granularity: 'BIMONTHLY',
      valid_from: `${year}-${pad2(startMonth)}-01`,
      valid_to: `${year}-${pad2(endMonth)}-${pad2(lastDayOfMonth(year, endMonth))}`,
      year,
      quarter: Math.ceil(endMonth / 3),
      month: null,
      resolved_latest_official: false,
      notes: `Bimestre fiscal ${year}-B${b} normalizado para intervalo ISO exato.`,
    };
  }

  // Monthly: YYYY-MM
  const mMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(raw);
  if (mMatch) {
    const year = Number(mMatch[1]);
    const month = Number(mMatch[2]);
    return {
      raw_input: raw,
      canonical_period: `${year}-${pad2(month)}`,
      granularity: 'MONTHLY',
      valid_from: `${year}-${pad2(month)}-01`,
      valid_to: `${year}-${pad2(month)}-${pad2(lastDayOfMonth(year, month))}`,
      year,
      quarter: Math.ceil(month / 3),
      month,
      resolved_latest_official: false,
      notes: `Competência mensal ${year}-${pad2(month)} normalizada para intervalo ISO exato.`,
    };
  }

  // Range of years: YYYY-YYYY
  const rangeMatch = /^(\d{4})\s*[-–/]\s*(\d{4})$/.exec(raw);
  if (rangeMatch) {
    const y1 = Math.min(Number(rangeMatch[1]), Number(rangeMatch[2]));
    const y2 = Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]));
    return {
      raw_input: raw,
      canonical_period: `${y1}-${y2}`,
      granularity: 'RANGE',
      valid_from: `${y1}-01-01`,
      valid_to: `${y2}-12-31`,
      year: y2,
      quarter: null,
      month: null,
      resolved_latest_official: false,
      notes: `Intervalo plurianual ${y1}–${y2} normalizado para datas ISO exatas.`,
    };
  }

  // Annual: YYYY
  const yMatch = /^(\d{4})$/.exec(raw);
  if (yMatch) {
    const year = Number(yMatch[1]);
    return {
      raw_input: raw,
      canonical_period: String(year),
      granularity: 'ANNUAL',
      valid_from: `${year}-01-01`,
      valid_to: `${year}-12-31`,
      year,
      quarter: null,
      month: null,
      resolved_latest_official: false,
      notes: `Exercício anual ${year} normalizado para intervalo ISO exato.`,
    };
  }

  // Fallback safe extraction of 4-digit year if embedded
  const embeddedYear = /(20\d{2}|19\d{2})/.exec(raw);
  const year = embeddedYear ? Number(embeddedYear[1]) : 2024;
  return {
    raw_input: raw,
    canonical_period: String(year),
    granularity: 'ANNUAL',
    valid_from: `${year}-01-01`,
    valid_to: `${year}-12-31`,
    year,
    quarter: null,
    month: null,
    resolved_latest_official: false,
    notes: `Entrada temporal '${raw}' convertida conservadoramente ao exercício ${year}.`,
  };
}

interface VariableTemplate {
  matrix_id: MatrixId;
  variable_id: string;
  variable_name: string;
  unit_id: string;
  grain: string;
  variable_kind: VariableDataKind;
  synthesizable: boolean;
  non_synthesizable_reason?: string;
  formula_consumers: string[];
  dataset_priority: string[];
}

const MATRIX_REQUIRED_VARIABLES: VariableTemplate[] = [
  // MI01 — Identidade Territorial (NUNCA sintetizável)
  {
    matrix_id: 'MI01',
    variable_id: 'TERRITORY_CATALOG_COUNT',
    variable_name: 'Municípios oficiais IBGE no recorte territorial (MI01)',
    unit_id: 'municípios',
    grain: 'Recorte territorial oficial IBGE',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason: 'MI01 (identidade territorial, códigos IBGE e vigência) jamais pode ser sintetizada (§05 / §09 / AUTO-14).',
    formula_consumers: ['TERRITORY_SCOPE'],
    dataset_priority: ['DS-IBGE-LOCALIDADES-MUN', 'DS-DEMAS-MACRORREGIOES-SAUDE'],
  },
  // MI03 — Normas & Competências (NUNCA sintetizável)
  {
    matrix_id: 'MI03',
    variable_id: 'NORMATIVE_MANDATE_REF',
    variable_name: 'Competência normativa e pactuação federativa verificada (MI03)',
    unit_id: 'norma verificada',
    grain: 'Ente / Ato normativo',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason: 'MI03 (leis, portarias, resoluções e pactuações) jamais pode ser sintetizada (§09 / AUTO-14).',
    formula_consumers: ['GOVERNANCE_CHECK'],
    dataset_priority: [],
  },
  // MI05 — Evidência Científica / Citações (NUNCA sintetizável)
  {
    matrix_id: 'MI05',
    variable_id: 'CLINICAL_EVIDENCE_DOSSIER',
    variable_name: 'Evidência científica / parecer CONITEC verificado (MI05)',
    unit_id: 'estudo/parecer',
    grain: 'Tecnologia × Desfecho',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason: 'MI05 (estudos, citações, pareceres CONITEC) jamais pode ser sintetizada (§09 / AUTO-14).',
    formula_consumers: ['EVIDENCE_VALIDATOR'],
    dataset_priority: [],
  },
  // MI06 — Demografia e Epidemiologia
  {
    matrix_id: 'MI06',
    variable_id: 'POP_TOTAL',
    variable_name: 'População residente estimada (IBGE SIDRA 6579)',
    unit_id: 'habitantes',
    grain: 'Território × Ano',
    variable_kind: 'DISCRETE_COUNT',
    synthesizable: true,
    formula_consumers: ['ECONOMIC_SUS', 'OECD_COMPOSITE'],
    dataset_priority: ['DS-IBGE-SIDRA-POP-6579'],
  },
  {
    matrix_id: 'MI06',
    variable_id: 'INCIDENCE_RATE',
    variable_name: 'Taxa de incidência de agravo prioritário por 100 mil hab.',
    unit_id: 'casos/100k hab',
    grain: 'Território × Competência',
    variable_kind: 'PROPORTION_OR_RATE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  // MI07 — Acesso e Demanda
  {
    matrix_id: 'MI07',
    variable_id: 'APS_COVERAGE_PCT',
    variable_name: 'Cobertura estimada de Atenção Primária à Saúde (e-SUS APS)',
    unit_id: '%',
    grain: 'Território × Competência',
    variable_kind: 'PROPORTION_OR_RATE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-MS-SIAPS-SISAB'],
  },
  // MI09 — Capacidade Instalada (CNES)
  {
    matrix_id: 'MI09',
    variable_id: 'CNES_ESTABELECIMENTOS_SUS',
    variable_name: 'Estabelecimentos CNES com atendimento SUS no recorte (MI09)',
    unit_id: 'estabelecimentos',
    grain: 'Território × Competência CNES',
    variable_kind: 'DISCRETE_COUNT',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DEMAS-CNES-ESTABELECIMENTOS'],
  },
  // MI10 — Fluxo Assistencial e Filas (Stock-Flow)
  {
    matrix_id: 'MI10',
    variable_id: 'WAIT_QUEUE_AVG_DAYS',
    variable_name: 'Tempo médio estimado de espera em fila regulada (MI10)',
    unit_id: 'dias',
    grain: 'Território × Especialidade × Competência',
    variable_kind: 'STOCK_FLOW_QUEUE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE', 'SCENARIO_OPTIMIZER'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  {
    matrix_id: 'MI10',
    variable_id: 'QUEUE_STOCK_BALANCE',
    variable_name: 'Estoque regulado de fila (balanço fila_t+1 = fila_t + entradas - atendimentos - saídas >= 0)',
    unit_id: 'solicitações',
    grain: 'Território × Competência',
    variable_kind: 'STOCK_FLOW_QUEUE',
    synthesizable: true,
    formula_consumers: ['SCENARIO_OPTIMIZER'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  // MI11 — Qualidade e Ocupação
  {
    matrix_id: 'MI11',
    variable_id: 'OCCUPANCY_PCT',
    variable_name: 'Taxa de ocupação de leitos SUS (MI11)',
    unit_id: '%',
    grain: 'Território × Competência',
    variable_kind: 'PROPORTION_OR_RATE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  // MI14 — Financiamento e Orçamento (ASPS)
  {
    matrix_id: 'MI14',
    variable_id: 'DESPESA_ASPS_LIQUIDADA',
    variable_name: 'Despesa ASPS liquidada acumulada — RREO Anexo 12 (MI14)',
    unit_id: 'R$',
    grain: 'Ente × Exercício × Bimestre',
    variable_kind: 'SIGNED_MONETARY_BALANCE',
    synthesizable: true,
    formula_consumers: ['ECONOMIC_SUS', 'SCENARIO_OPTIMIZER'],
    dataset_priority: ['DS-STN-SICONFI-RREO-SAUDE', 'DS-MS-SIOPS-FNS'],
  },
  {
    matrix_id: 'MI14',
    variable_id: 'IPCA_INDICE',
    variable_name: 'IPCA número-índice nacional para deflacionamento (IBGE SIDRA 1737)',
    unit_id: 'índice (dez/1993=100)',
    grain: 'Brasil × Mês',
    variable_kind: 'CONTINUOUS_POSITIVE',
    synthesizable: true,
    formula_consumers: ['ECONOMIC_SUS'],
    dataset_priority: ['DS-IBGE-SIDRA-IPCA-1737'],
  },
  // MI15 — Caixa e Fluxo Financeiro (separado de MI14 por AX06)
  {
    matrix_id: 'MI15',
    variable_id: 'DESPESA_ASPS_PAGA',
    variable_name: 'Despesa ASPS paga acumulada — fluxo de caixa RREO Anexo 12 (MI15)',
    unit_id: 'R$',
    grain: 'Ente × Exercício × Bimestre',
    variable_kind: 'SIGNED_MONETARY_BALANCE',
    synthesizable: true,
    formula_consumers: ['ECONOMIC_SUS', 'SCENARIO_OPTIMIZER'],
    dataset_priority: ['DS-STN-SICONFI-RREO-SAUDE', 'DS-MS-SIOPS-FNS'],
  },
  // MI16 — Avaliação Econômica (CONITEC / ATS)
  {
    matrix_id: 'MI16',
    variable_id: 'UNIT_COST_PROCEDURE',
    variable_name: 'Custo econômico unitário de referência do procedimento (distinto de repasse SIGTAP)',
    unit_id: 'R$',
    grain: 'Procedimento × Território × Exercício',
    variable_kind: 'CONTINUOUS_POSITIVE',
    synthesizable: true,
    formula_consumers: ['ECONOMIC_SUS'],
    dataset_priority: [],
  },
  // MI17 — Equidade Territorial
  {
    matrix_id: 'MI17',
    variable_id: 'EQUITY_WORST_STRATUM_GAP',
    variable_name: 'Hiato assistencial no estrato mais vulnerável (MI17)',
    unit_id: 'p.p.',
    grain: 'Território × Estrato',
    variable_kind: 'SIGNED_MONETARY_BALANCE',
    synthesizable: true,
    formula_consumers: ['SCENARIO_OPTIMIZER', 'OECD_COMPOSITE'],
    dataset_priority: [],
  },
  // MI20 — Auditoria, Recibos e Logs (NUNCA sintetizável)
  {
    matrix_id: 'MI20',
    variable_id: 'AUDIT_RECEIPT_INTEGRITY',
    variable_name: 'Recibo criptográfico de auditoria SATYA/ED16 (MI20)',
    unit_id: 'recibo SHA-256',
    grain: 'Tarefa × Artefato',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason: 'MI20 (recibos de acesso, logs e certificados SATYA) jamais pode ser sintetizada (§09 / AUTO-14).',
    formula_consumers: ['SATYA_VERIFICATION_GATE'],
    dataset_priority: [],
  },
];

export function makeSpecKey(
  matrixId: string,
  variableId: string,
  territoryScheme: string,
  territoryCode: string,
  period: string,
): string {
  return `${matrixId}::${variableId}::${territoryScheme}:${territoryCode}::${period}`;
}

/**
 * Compiles key-level RequiredCellSpec[] from selected targetMatrices, Territory, and PeriodNormalization.
 */
export function compileRequiredCellSpecs(params: {
  targetMatrices: MatrixId[];
  territory: Territory;
  period: PeriodNormalization;
}): RequiredCellSpec[] {
  const matrixSet = new Set<MatrixId>(params.targetMatrices);
  const specs: RequiredCellSpec[] = [];

  for (const tpl of MATRIX_REQUIRED_VARIABLES) {
    if (!matrixSet.has(tpl.matrix_id)) continue;
    const nonSynth = NON_SYNTHESIZABLE_MATRICES.has(tpl.matrix_id) || !tpl.synthesizable;
    specs.push({
      spec_key: makeSpecKey(
        tpl.matrix_id,
        tpl.variable_id,
        params.territory.scheme,
        params.territory.official_code,
        params.period.canonical_period,
      ),
      matrix_id: tpl.matrix_id,
      variable_id: tpl.variable_id,
      variable_name: tpl.variable_name,
      territory_scheme: params.territory.scheme,
      territory_id: params.territory.territory_id,
      territory_code: params.territory.official_code,
      territory_name: params.territory.name,
      reference_period: params.period.canonical_period,
      stratum_id: `${params.territory.scheme}:${params.territory.official_code}`,
      entity_key: params.territory.territory_id,
      measure_definition_version: 'MISUS-VAR-2025.1',
      unit_id: tpl.unit_id,
      grain: tpl.grain,
      variable_kind: tpl.variable_kind,
      synthesizable: !nonSynth,
      non_synthesizable_reason: nonSynth
        ? (tpl.non_synthesizable_reason ?? `Matriz ${tpl.matrix_id} não admite síntese (AUTO-14).`)
        : null,
      formula_consumers: [...tpl.formula_consumers],
      dataset_priority: [...tpl.dataset_priority],
    });
  }

  return specs;
}

/**
 * Collects the ordered unique set of official live dataset IDs needed to cover a list of RequiredCellSpec[].
 */
export function selectPriorityDatasetsForSpecs(specs: RequiredCellSpec[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const s of specs) {
    for (const ds of s.dataset_priority) {
      if (!seen.has(ds)) {
        seen.add(ds);
        ordered.push(ds);
      }
    }
  }
  return ordered;
}

function deterministicUnit(seed: number, salt: string): number {
  const h = crypto.createHash('sha256').update(`${seed}::${salt}`).digest();
  const u32 = h.readUInt32BE(0);
  return u32 / 0xffffffff;
}

/**
 * Contextualized reproducible synthetic generator routed strictly by VariableDataKind (§09 / AUTO-15):
 * - NEVER generates cells for non-synthesizable specs (MI01/MI03/MI05/MI20).
 * - Preserves domain invariants:
 *   - DISCRETE_COUNT: positive integer scaled conservatively by real population context if available.
 *   - PROPORTION_OR_RATE: explicitly constructs numerator N and denominator D with 0 <= N <= D.
 *   - SIGNED_MONETARY_BALANCE: monetary value scaled by population context; separates MI14 vs MI15.
 *   - STOCK_FLOW_QUEUE: enforces fila_{t+1} = fila_t + entradas - atendimentos - saidas >= 0.
 *   - CONTINUOUS_POSITIVE: positive finite value within realistic bounds.
 */
export function synthesizeCellForSpec(params: {
  spec: RequiredCellSpec;
  period: PeriodNormalization;
  seed: number;
  realPopulationContext?: number | null;
  reasonNotReal: string;
}): MISUSDataCell | null {
  if (!params.spec.synthesizable || NON_SYNTHESIZABLE_MATRICES.has(params.spec.matrix_id)) {
    return null;
  }

  const u1 = deterministicUnit(params.seed, `${params.spec.spec_key}:1`);
  const u2 = deterministicUnit(params.seed, `${params.spec.spec_key}:2`);
  const u3 = deterministicUnit(params.seed, `${params.spec.spec_key}:3`);
  const popScale =
    params.realPopulationContext && params.realPopulationContext > 0
      ? params.realPopulationContext
      : 500_000;

  let value: number;
  let methodNote: string;
  let low: number;
  let high: number;

  switch (params.spec.variable_id) {
    case 'POP_TOTAL': {
      value = Math.round(120_000 + u1 * 1_800_000);
      low = Math.round(value * 0.96);
      high = Math.round(value * 1.04);
      methodNote = 'Contagem discreta paramétrica (Poisson/Log-normal limitada); sem microdados reais.';
      break;
    }
    case 'INCIDENCE_RATE': {
      const denom = Math.max(100_000, Math.round(popScale));
      const num = Math.max(0, Math.min(denom, Math.round((denom / 100_000) * (140 + u1 * 180))));
      value = Number(((num / denom) * 100_000).toFixed(2));
      low = Number((value * 0.88).toFixed(2));
      high = Number((value * 1.12).toFixed(2));
      methodNote = `Taxa binomial/Poisson calibrada (0 <= N=${num} <= D=${denom}; taxa = 100000*N/D).`;
      break;
    }
    case 'APS_COVERAGE_PCT': {
      const denom = Math.max(10_000, Math.round(popScale));
      const num = Math.max(0, Math.min(denom, Math.round(denom * (0.58 + u1 * 0.28))));
      value = Number(((num / denom) * 100).toFixed(2));
      low = Number(Math.max(0, value - 5.5).toFixed(2));
      high = Number(Math.min(100, value + 5.5).toFixed(2));
      methodNote = `Proporção Beta-Binomial limitada em [0,100]% (0 <= N=${num} <= D=${denom}).`;
      break;
    }
    case 'CNES_ESTABELECIMENTOS_SUS': {
      value = Math.max(1, Math.round((popScale / 18_000) * (0.75 + u1 * 0.5)));
      low = Math.max(1, Math.round(value * 0.85));
      high = Math.round(value * 1.15);
      methodNote = `Contagem discreta calibrada ao porte populacional (${popScale} hab.).`;
      break;
    }
    case 'WAIT_QUEUE_AVG_DAYS': {
      value = Number((18 + u1 * 48).toFixed(1));
      low = Number(Math.max(1, value - 8).toFixed(1));
      high = Number((value + 10).toFixed(1));
      methodNote = 'Tempo de espera em fila regulada (distribuição positiva limitada, calibrada por porte).';
      break;
    }
    case 'QUEUE_STOCK_BALANCE': {
      // Strict stock-flow identity: fila_{t+1} = fila_t + entradas - atendimentos - saidas >= 0
      const filaT = Math.round(Math.max(40, (popScale / 1000) * (0.8 + u1 * 0.6)));
      const entradas = Math.round(filaT * (0.28 + u2 * 0.14));
      const maxSaidaTotal = filaT + entradas;
      const atendimentos = Math.min(maxSaidaTotal, Math.round(entradas * (0.78 + u3 * 0.25)));
      const saidas = Math.min(maxSaidaTotal - atendimentos, Math.round(entradas * 0.05));
      const filaNext = Math.max(0, filaT + entradas - atendimentos - saidas);
      value = filaNext;
      low = Math.max(0, Math.round(filaNext * 0.85));
      high = Math.round(filaNext * 1.15);
      methodNote = `Balanço estoque-fluxo validado: fila_t+1 (${filaNext}) = fila_t (${filaT}) + entradas (${entradas}) - atendimentos (${atendimentos}) - saídas (${saidas}) >= 0.`;
      break;
    }
    case 'OCCUPANCY_PCT': {
      const leitosTotais = Math.max(20, Math.round((popScale / 1000) * 1.9));
      const leitosOcupados = Math.max(0, Math.min(leitosTotais, Math.round(leitosTotais * (0.71 + u1 * 0.2))));
      value = Number(((leitosOcupados / leitosTotais) * 100).toFixed(2));
      low = Number(Math.max(0, value - 6).toFixed(2));
      high = Number(Math.min(100, value + 6).toFixed(2));
      methodNote = `Taxa de ocupação limitada em [0,100]% (0 <= N=${leitosOcupados} <= D=${leitosTotais} leitos).`;
      break;
    }
    case 'DESPESA_ASPS_LIQUIDADA': {
      const perCapita = 780 + u1 * 480;
      value = Number((popScale * perCapita).toFixed(2));
      low = Number((value * 0.9).toFixed(2));
      high = Number((value * 1.1).toFixed(2));
      methodNote = `Estimativa orçamentária ASPS (MI14) calibrada ao porte populacional (${popScale} hab., ~R$ ${perCapita.toFixed(0)}/hab).`;
      break;
    }
    case 'DESPESA_ASPS_PAGA': {
      const perCapita = 740 + u1 * 450;
      value = Number((popScale * perCapita).toFixed(2));
      low = Number((value * 0.9).toFixed(2));
      high = Number((value * 1.1).toFixed(2));
      methodNote = `Estimativa de fluxo pago/caixa ASPS (MI15, separada de MI14 por AX06) calibrada ao porte (${popScale} hab.).`;
      break;
    }
    case 'IPCA_INDICE': {
      value = Number((6950 + u1 * 280).toFixed(2));
      low = Number((value * 0.98).toFixed(2));
      high = Number((value * 1.02).toFixed(2));
      methodNote = 'Índice contínuo positivo sintético (fallback quando SIDRA 1737 indisponível).';
      break;
    }
    case 'UNIT_COST_PROCEDURE': {
      value = Number((1850 + u1 * 1200).toFixed(2));
      low = Number((value * 0.85).toFixed(2));
      high = Number((value * 1.15).toFixed(2));
      methodNote = 'Custo econômico unitário paramétrico (distinto de repasse SIGTAP por AX06).';
      break;
    }
    case 'EQUITY_WORST_STRATUM_GAP': {
      value = Number((-2.5 + u1 * 6.5).toFixed(2));
      low = Number((value - 2.0).toFixed(2));
      high = Number((value + 2.0).toFixed(2));
      methodNote = 'Diferencial assinado de equidade no estrato mais vulnerável (MI17).';
      break;
    }
    default: {
      // Never fabricate generic SCOPE_*_IND for unknown variable IDs
      return null;
    }
  }

  const now = new Date().toISOString();
  const cellId = `SYN-${params.spec.matrix_id}-${params.spec.variable_id}-${params.spec.territory_code}-${params.spec.reference_period}-${params.seed}`;
  const specHash = sha256Canonical({
    spec_key: params.spec.spec_key,
    seed: params.seed,
    variable_kind: params.spec.variable_kind,
    popScale,
  });

  return {
    cell_id: cellId,
    version: 1,
    entity_id: params.spec.entity_key,
    matrix_id: params.spec.matrix_id,
    variable_id: params.spec.variable_id,
    variable_name: params.spec.variable_name,
    value,
    unit: params.spec.unit_id,
    period: params.period.canonical_period,
    territory: params.spec.territory_name,
    stratum: params.spec.stratum_id,
    layer: 'ANALYSIS_READY',
    valid_from: params.period.valid_from,
    valid_to: params.period.valid_to,
    system_from: now,
    system_to: null,
    epistemic_state: 'ESTIMADO',
    operational_status: 'PASS',
    satya_operational_status: 'PROCESSADO',
    data_nature: 'SINTÉTICO',
    observation_mask: 0,
    value_defined_mask: 1,
    admissibility_mask: 1,
    missing_reason: null,
    satya_axes: {
      epistemic_state: 'ESTIMADO',
      operational_status: 'PROCESSADO',
      source_access: 'INACESSÍVEL',
      origin: 'INFORMAÇÃO_INFERIDA_PELO_SISTEMA',
      semantics: 'SEMANTICAMENTE_VALIDADO',
      consistency: 'CONSISTENTE',
    },
    provenance: {
      id: `PROV-${cellId}`,
      origin: 'SINTÉTICO',
      originLabel: getOriginDisplayLabel('SINTÉTICO'),
      whyNotReal: params.reasonNotReal,
      realSourceAttempted: params.spec.dataset_priority.join(', ') || 'Sem API pública aberta cadastrada para esta variável',
      realAccessStatus: 'ACCESS_FAILED',
      realAccessTimestamp: now,
      generationOrImputationMethod: `Fallback sintético contextualizado (${params.spec.variable_kind}) — ${methodNote}`,
      methodReference: 'MISUS-AUTO-DATA-1.0 §09 / UNECE-ONS Synthetic Protocol (reprodutível por SHA-256 + seed)',
      parametersAndSeed: `seed=${params.seed}; spec_key=${params.spec.spec_key}; pop_context=${popScale}`,
      modelAssumptions: 'Simulação controlada sem microdados individuais reais; risco de revelação de atributo/identidade exige avaliação formal caso recalibrada sobre microdados reais.',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: `[${low}, ${high}] ${params.spec.unit_id}`,
      imputationRatioPct: 0,
      syntheticRatioPct: 100,
      sensitivitySummary: `Faixa de sensibilidade paramétrica declarada: [${low}, ${high}] ${params.spec.unit_id}.`,
      epistemicState: 'ESTIMADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: `MISUS-SYN-CONTEXT-2.0 @ ${now}`,
      lineagePath: [
        'REQUIRED_CELL_SPEC',
        params.spec.spec_key,
        'KEY_LEVEL_GAP_G_SYNTH',
        `SYN_CONTEXT_${params.spec.variable_kind}`,
      ],
      allowedUses: [
        'Preenchimento explícito de lacuna admissível sob política HÍBRIDA/AUTOMÁTICA',
        'Teste estrutural, análise de sensibilidade e demonstração metodológica',
      ],
      prohibitedUses: [
        'Apresentação como dado oficial observado do SUS',
        'Substituição de célula real oficial já disponível',
        'Decisão clínica, orçamentária ou institucional vinculante',
      ],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      ancestryStats: {
        totalAncestors: 1,
        realCount: 0,
        syntheticCount: 1,
        imputedCount: 0,
        hybridCount: 0,
        realRatioPct: 0,
        syntheticRatioPct: 100,
        imputationRatioPct: 0,
        originBreakdownMethod: 'DIRECT_CELL_ANCESTRY',
      },
      syntheticRunId: `SYNRUN-${specHash.slice(0, 12)}`,
      syntheticSpecSha256: specHash,
    },
    lineage_ids: [params.spec.spec_key, `SYN_SEED_${params.seed}`, specHash.slice(0, 16)],
    uncertainty_low: low,
    uncertainty_high: high,
  };
}

/**
 * Key-level resolution Q = Q_real ⊔ Q_synth ⊔ Q_block (AUTO-12, AUTO-13, AUTO-14, AUTO-16, AUTO-19, AUTO-20, AUTO-21).
 */
export function resolveRequiredCellsByKey(params: {
  specs: RequiredCellSpec[];
  period: PeriodNormalization;
  orchestrationPolicy: OrchestrationPolicy;
  realCellsPool: MISUSDataCell[];
  priorSyntheticCells?: MISUSDataCell[];
  seed: number;
}): {
  resolvedCells: MISUSDataCell[];
  realCells: MISUSDataCell[];
  syntheticCells: MISUSDataCell[];
  blockedSpecs: RequiredCellSpec[];
  supersededPriorSyntheticIds: string[];
  coverageBreakdown: CoverageBreakdown;
} {
  const realByMatrixVar = new Map<string, MISUSDataCell>();
  for (const c of params.realCellsPool) {
    if (c.data_nature !== 'REAL' || c.revoked) continue;
    const key = `${c.matrix_id}::${c.variable_id}`;
    if (!realByMatrixVar.has(key)) {
      realByMatrixVar.set(key, c);
    }
  }

  const priorSynthByMatrixVar = new Map<string, MISUSDataCell>();
  for (const c of params.priorSyntheticCells ?? []) {
    if (c.data_nature !== 'SINTÉTICO') continue;
    priorSynthByMatrixVar.set(`${c.matrix_id}::${c.variable_id}`, c);
  }

  // Extract real population context if observed (used only to calibrate synthetic gap scale without copying microdata)
  const popCell = realByMatrixVar.get('MI06::POP_TOTAL');
  const realPopContext = typeof popCell?.value === 'number' && popCell.value > 0 ? popCell.value : null;

  const realCells: MISUSDataCell[] = [];
  const syntheticCells: MISUSDataCell[] = [];
  const blockedSpecs: RequiredCellSpec[] = [];
  const supersededPriorSyntheticIds: string[] = [];
  const entries: KeyResolutionEntry[] = [];

  for (const spec of params.specs) {
    const mvKey = `${spec.matrix_id}::${spec.variable_id}`;
    const matchedReal = params.orchestrationPolicy === 'SYNTHETIC_ISOLATED' ? null : (realByMatrixVar.get(mvKey) ?? null);

    if (matchedReal) {
      const priorSynth = priorSynthByMatrixVar.get(mvKey);
      if (priorSynth) {
        supersededPriorSyntheticIds.push(priorSynth.cell_id);
      }
      realCells.push(matchedReal);
      entries.push({
        spec_key: spec.spec_key,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_REAL',
        cell_id: matchedReal.cell_id,
        dataset_id: spec.dataset_priority[0] ?? null,
        reason: priorSynth
          ? `Célula real oficial observada substituiu estimativa sintética anterior (${priorSynth.cell_id}).`
          : 'Célula real oficial observada ingerida e preservada com prioridade absoluta.',
        superseded_prior_synthetic_id: priorSynth?.cell_id ?? null,
      });
      continue;
    }

    // Key is missing in real sources — check orchestration policy & synthesizability
    if (params.orchestrationPolicy === 'STRICT_REAL') {
      blockedSpecs.push(spec);
      entries.push({
        spec_key: spec.spec_key,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_BLOCK',
        cell_id: null,
        dataset_id: spec.dataset_priority[0] ?? null,
        reason: 'Modo REAL estrito bloqueou síntese para chave sem dado oficial observado (AUTO-13 / NC05).',
      });
      continue;
    }

    if (!spec.synthesizable || NON_SYNTHESIZABLE_MATRICES.has(spec.matrix_id)) {
      blockedSpecs.push(spec);
      entries.push({
        spec_key: spec.spec_key,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_BLOCK',
        cell_id: null,
        dataset_id: spec.dataset_priority[0] ?? null,
        reason: spec.non_synthesizable_reason ?? `Chave da matriz ${spec.matrix_id} é não sintetizável (AUTO-14).`,
      });
      continue;
    }

    const reasonNotReal =
      params.orchestrationPolicy === 'SYNTHETIC_ISOLATED'
        ? 'Execução em modo SINTÉTICO isolado solicitado explicitamente pelo usuário (sem acesso externo).'
        : spec.dataset_priority.length > 0
          ? `Lacuna real na chave ${spec.spec_key} após consulta às fontes prioritárias (${spec.dataset_priority.join(', ')}); fallback sintético admissível aplicado exclusivamente à lacuna.`
          : `Sem API pública aberta cadastrada para ${spec.variable_id}; fallback sintético admissível aplicado exclusivamente à lacuna.`;

    const synthCell = synthesizeCellForSpec({
      spec,
      period: params.period,
      seed: params.seed,
      realPopulationContext: realPopContext,
      reasonNotReal,
    });

    if (!synthCell) {
      blockedSpecs.push(spec);
      entries.push({
        spec_key: spec.spec_key,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_BLOCK',
        cell_id: null,
        dataset_id: spec.dataset_priority[0] ?? null,
        reason: `Variável ${spec.variable_id} sem modelo sintético admissível registrado (proibido fabricar genérico SCOPE_*_IND).`,
      });
      continue;
    }

    syntheticCells.push(synthCell);
    entries.push({
      spec_key: spec.spec_key,
      matrix_id: spec.matrix_id,
      variable_id: spec.variable_id,
      bucket: 'Q_SYNTH',
      cell_id: synthCell.cell_id,
      dataset_id: null,
      reason: reasonNotReal,
    });
  }

  const total = params.specs.length;
  const realCount = realCells.length;
  const synthCount = syntheticCells.length;
  const blockCount = blockedSpecs.length;
  const pct = (n: number, d: number) => (d > 0 ? Number(((n / d) * 100).toFixed(2)) : 0);

  let effectiveNature: DataNature = 'REAL';
  if (realCount > 0 && synthCount > 0) effectiveNature = 'HÍBRIDO';
  else if (realCount === 0 && synthCount > 0) effectiveNature = 'SINTÉTICO';
  else effectiveNature = 'REAL';

  // Per-matrix coverage breakdown
  const matrixIds = Array.from(new Set(params.specs.map((s) => s.matrix_id)));
  const by_matrix = matrixIds.map((mId) => {
    const mEntries = entries.filter((e) => e.matrix_id === mId);
    const mt = mEntries.length;
    const mr = mEntries.filter((e) => e.bucket === 'Q_REAL').length;
    const ms = mEntries.filter((e) => e.bucket === 'Q_SYNTH').length;
    const mb = mEntries.filter((e) => e.bucket === 'Q_BLOCK').length;
    return {
      matrix_id: mId,
      total: mt,
      real: mr,
      synthetic: ms,
      blocked: mb,
      real_pct: pct(mr, mt),
      synthetic_pct: pct(ms, mt),
      blocked_pct: pct(mb, mt),
    };
  });

  return {
    resolvedCells: [...realCells, ...syntheticCells],
    realCells,
    syntheticCells,
    blockedSpecs,
    supersededPriorSyntheticIds,
    coverageBreakdown: {
      total_required_keys: total,
      real_keys_count: realCount,
      synthetic_keys_count: synthCount,
      blocked_keys_count: blockCount,
      cobertura_real_pct: pct(realCount, total),
      cobertura_sintetica_pct: pct(synthCount, total),
      lacunas_pct: pct(blockCount, total),
      effective_data_nature: effectiveNature,
      by_matrix,
      entries,
    },
  };
}
