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
  DataAccessMode,
  DataAcquisitionOutcome,
  DataNature,
  KeyResolutionEntry,
  MISUSDataCell,
  MatrixId,
  OrchestrationPolicy,
  PeriodNormalization,
  RequiredCellSpec,
  SourceAccessLevel,
  SyncDatasetOutcome,
  Territory,
  VariableDataKind,
} from '../../shared/contracts/misus.ts';
import {
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
  MISUS_ANALYSIS_POLICY,
} from '../../shared/contracts/misus.ts';
import type {
  ReceiptVerifier,
  ScopeBinding,
  ScopeContext,
  ScopedCell,
  ScopeKey,
} from '../../shared/contracts/territorialScope.ts';
import { cellIssue, logicalKey, resolveObserved } from '../../shared/contracts/territorialScope.ts';
import { TERRITORY_CATALOG_VERSION } from './TerritoryCatalogEngine.ts';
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

export const CURRENT_MEASURE_DEFINITION_VERSION = 'MISUS-VAR-2025.2';

/**
 * Server-side registry of verified scope receipts.
 * Rejects forged client-supplied scopeBindings whose receiptRef was not issued by the server (§08.1).
 */
const serverIssuedReceipts = new Map<string, ScopeBinding>();

export function registerServerScopeBinding(binding: ScopeBinding): ScopeBinding {
  const registered: ScopeBinding = { ...binding };
  serverIssuedReceipts.set(registered.receiptRef, registered);
  return registered;
}

export const serverScopeReceiptVerifier: ReceiptVerifier = (
  binding: ScopeBinding,
  cell: ScopedCell,
): boolean => {
  if (!binding || !binding.receiptRef || !cell) return false;
  const stored = serverIssuedReceipts.get(binding.receiptRef);
  if (!stored) return false;
  return (
    stored.territoryId === binding.territoryId &&
    stored.scheme === binding.scheme &&
    stored.code === binding.code &&
    stored.catalogVersion === binding.catalogVersion &&
    stored.period === binding.period &&
    stored.from === binding.from &&
    stored.to === binding.to &&
    stored.timeBasis === binding.timeBasis &&
    stored.entityKey === binding.entityKey &&
    stored.stratum === binding.stratum &&
    stored.definitionVersion === binding.definitionVersion &&
    stored.grain === binding.grain &&
    stored.universe === binding.universe &&
    stored.unit === binding.unit &&
    stored.sourceRef === binding.sourceRef &&
    stored.evidenceRef === binding.evidenceRef &&
    stored.receiptRef === binding.receiptRef
  );
};

/**
 * Server-side registry of verified synthetic cells produced by authorized generators.
 * Rejects self-declared client/fixture syntheticSpecMeta without real server synthetic execution (T26).
 */
interface VerifiedSyntheticRecord {
  cellId: string;
  specKey: string;
  territoryId: string;
  referencePeriod: string;
  stratumId: string;
  grain: string;
  unitId: string;
  measureDefinitionVersion: string;
  syntheticRunId: string;
  syntheticSpecSha256: string;
}

const serverVerifiedSyntheticCells = new Map<string, VerifiedSyntheticRecord>();

export function registerVerifiedSyntheticCell(cell: MISUSDataCell): void {
  const m = cell.syntheticSpecMeta;
  const runId = cell.provenance?.syntheticRunId;
  const specSha = cell.provenance?.syntheticSpecSha256;
  if (!m || !runId || !specSha || !cell.cell_id) return;
  serverVerifiedSyntheticCells.set(cell.cell_id, {
    cellId: cell.cell_id,
    specKey: m.spec_key,
    territoryId: m.territory_id,
    referencePeriod: m.reference_period,
    stratumId: m.stratum_id,
    grain: m.grain,
    unitId: m.unit_id,
    measureDefinitionVersion: m.measure_definition_version,
    syntheticRunId: runId,
    syntheticSpecSha256: specSha,
  });
}

export function verifySyntheticCellExecution(cell: MISUSDataCell): boolean {
  if (!cell || cell.data_nature !== 'SINTÉTICO' || cell.observation_mask !== 0 || cell.revoked) {
    return false;
  }
  const m = cell.syntheticSpecMeta;
  const runId = cell.provenance?.syntheticRunId;
  const specSha = cell.provenance?.syntheticSpecSha256;
  if (!m || !runId || !specSha) return false;
  const stored = serverVerifiedSyntheticCells.get(cell.cell_id);
  if (!stored) return false;
  return (
    stored.specKey === m.spec_key &&
    stored.territoryId === m.territory_id &&
    stored.referencePeriod === m.reference_period &&
    stored.stratumId === m.stratum_id &&
    stored.grain === m.grain &&
    stored.unitId === m.unit_id &&
    stored.measureDefinitionVersion === m.measure_definition_version &&
    stored.syntheticRunId === runId &&
    stored.syntheticSpecSha256 === specSha
  );
}

/**
 * Normalizes a user/system period expression into strict ISO `valid_from` / `valid_to` (§05.3 / D08).
 * - Never produces malformed dates like `2026-Q1-01`.
 * - Never falls back silently to `2024` or extracts embedded years from malformed strings.
 * - Never silently swaps inverted ranges (`inicio > fim`).
 */
export function normalizePeriodInterval(
  rawInput: string | null | undefined,
  options?: { verifiedLatestPeriod?: string | null },
): PeriodNormalization {
  const raw = String(rawInput ?? '').trim();

  if (!raw) {
    throw new Error(
      'Competência inválida. Informe AAAA, AAAA-MM, AAAA-Qn, AAAA-Bn ou intervalo AAAA-AAAA.',
    );
  }

  if (raw.toUpperCase() === 'LATEST_OFFICIAL' || raw.toLowerCase() === 'ultimo_oficial') {
    const verified = String(options?.verifiedLatestPeriod ?? '').trim();
    if (!verified || verified.toUpperCase() === 'LATEST_OFFICIAL') {
      throw new Error(
        'Competência LATEST_OFFICIAL não pode ser assumida sem metadados locais verificados para as fontes requeridas. Informe AAAA, AAAA-MM, AAAA-Qn, AAAA-Bn ou intervalo AAAA-AAAA.',
      );
    }
    const resolved = normalizePeriodInterval(verified);
    return {
      ...resolved,
      raw_input: raw,
      resolved_latest_official: true,
      notes: `Competência comum verificada em metadados locais das fontes requeridas (${resolved.canonical_period}).`,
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

  // Range of years: YYYY-YYYY (fails closed if start > end)
  const rangeMatch = /^(\d{4})\s*[-–/]\s*(\d{4})$/.exec(raw);
  if (rangeMatch) {
    const y1 = Number(rangeMatch[1]);
    const y2 = Number(rangeMatch[2]);
    if (y1 > y2) {
      throw new Error(
        `Competência inválida ('${raw}'): o ano inicial (${y1}) não pode ser maior que o ano final (${y2}).`,
      );
    }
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

  throw new Error(
    'Competência inválida. Informe AAAA, AAAA-MM, AAAA-Qn, AAAA-Bn ou intervalo AAAA-AAAA.',
  );
}

/**
 * Resolves a common verified competence ONLY when all required datasets declare the same non-null
 * `latest_published_competence` in local verified metadata (§05.3).
 */
export function resolveLatestVerifiedPeriodFromMetadata(
  requiredDatasetIds: string[],
  catalogEntries: Array<{ dataset_id: string; latest_published_competence: string | null }>,
): PeriodNormalization {
  if (requiredDatasetIds.length === 0) {
    throw new Error(
      'Nenhuma fonte com competência verificada disponível localmente; informe a competência explicitamente.',
    );
  }
  const byId = new Map(catalogEntries.map((d) => [d.dataset_id, d.latest_published_competence]));
  const competences = new Set<string>();
  for (const dsId of requiredDatasetIds) {
    const comp = byId.get(dsId);
    if (!comp) {
      throw new Error(
        `Fonte requerida '${dsId}' não possui última competência verificada em metadados locais; informe a competência explicitamente.`,
      );
    }
    competences.add(comp);
  }
  if (competences.size !== 1) {
    throw new Error(
      `As fontes requeridas possuem competências publicadas distintas (${Array.from(competences).join(', ')}); informe a competência explicitamente.`,
    );
  }
  const [commonComp] = Array.from(competences);
  return normalizePeriodInterval('LATEST_OFFICIAL', { verifiedLatestPeriod: commonComp });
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

export const MATRIX_REQUIRED_VARIABLES: VariableTemplate[] = [
  // MI01 — Governança, Estado, Território & População-Alvo (NUNCA sintetizável)
  {
    matrix_id: 'MI01',
    variable_id: 'TERRITORY_CATALOG_COUNT',
    variable_name: 'Municípios oficiais IBGE no recorte territorial (MI01)',
    unit_id: 'municípios',
    grain: 'Recorte territorial oficial IBGE',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI01 (identidade territorial, códigos IBGE e vigência) jamais pode ser sintetizada (§05 / §09 / AUTO-14).',
    formula_consumers: ['TERRITORY_SCOPE'],
    dataset_priority: ['DS-IBGE-LOCALIDADES-MUN', 'DS-DEMAS-MACRORREGIOES-SAUDE'],
  },
  // MI02 — Epidemiologia, Carga de Doença & Determinantes (§06.1 / §06.2)
  {
    matrix_id: 'MI02',
    variable_id: 'INCIDENCE_RATE',
    variable_name: 'Taxa de incidência de agravo prioritário por 100 mil hab. (MI02)',
    unit_id: 'casos/100k hab',
    grain: 'Território × Competência',
    variable_kind: 'PROPORTION_OR_RATE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  // MI03 — Política, Direito, Normas & Competências (NUNCA sintetizável)
  {
    matrix_id: 'MI03',
    variable_id: 'NORMATIVE_MANDATE_REF',
    variable_name: 'Competência normativa e pactuação federativa verificada (MI03)',
    unit_id: 'norma verificada',
    grain: 'Ente / Ato normativo',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI03 (leis, portarias, resoluções e pactuações) jamais pode ser sintetizada (§09 / AUTO-14).',
    formula_consumers: ['GOVERNANCE_CHECK'],
    dataset_priority: [],
  },
  // MI04 — Intervenção, Programa, Tecnologia & Desenho Operacional (§06.1)
  {
    matrix_id: 'MI04',
    variable_id: 'PROGRAM_OPERATIONAL_SPEC',
    variable_name: 'Especificação operacional verificada do programa, serviço ou tecnologia (MI04)',
    unit_id: 'especificação técnica',
    grain: 'Intervenção × Território',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI04 exige especificação formal verificada do programa, serviço, ação ou tecnologia em análise (§06.1).',
    formula_consumers: ['PROGRAM_DESIGN_VALIDATOR'],
    dataset_priority: [],
  },
  // MI05 — Evidência Científica, Efetividade, Segurança & Qualidade (NUNCA sintetizável)
  {
    matrix_id: 'MI05',
    variable_id: 'CLINICAL_EVIDENCE_DOSSIER',
    variable_name: 'Evidência científica / parecer CONITEC verificado (MI05)',
    unit_id: 'estudo/parecer',
    grain: 'Tecnologia × Desfecho',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI05 (estudos, citações, pareceres CONITEC) jamais pode ser sintetizada (§09 / AUTO-14).',
    formula_consumers: ['EVIDENCE_VALIDATOR'],
    dataset_priority: [],
  },
  // MI06 — Cobertura, Acesso, Equidade & Subgrupos (§06.1 / §06.2)
  {
    matrix_id: 'MI06',
    variable_id: 'POP_TOTAL',
    variable_name: 'População residente estimada (IBGE SIDRA 6579 — MI06)',
    unit_id: 'habitantes',
    grain: 'Território × Ano',
    variable_kind: 'DISCRETE_COUNT',
    synthesizable: true,
    formula_consumers: ['ECONOMIC_SUS', 'OECD_COMPOSITE'],
    dataset_priority: ['DS-IBGE-SIDRA-POP-6579'],
  },
  {
    matrix_id: 'MI06',
    variable_id: 'APS_COVERAGE_PCT',
    variable_name: 'Cobertura estimada de Atenção Primária à Saúde (e-SUS APS — MI06)',
    unit_id: '%',
    grain: 'Território × Competência',
    variable_kind: 'PROPORTION_OR_RATE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-MS-SIAPS-SISAB'],
  },
  {
    matrix_id: 'MI06',
    variable_id: 'EQUITY_WORST_STRATUM_GAP',
    variable_name: 'Hiato assistencial e de cobertura no estrato mais vulnerável (MI06)',
    unit_id: 'p.p.',
    grain: 'Território × Estrato',
    variable_kind: 'SIGNED_MONETARY_BALANCE',
    synthesizable: true,
    formula_consumers: ['SCENARIO_OPTIMIZER', 'OECD_COMPOSITE'],
    dataset_priority: [],
  },
  // MI07 — Demanda, Fila, Tempo de Espera & Regulação Assistencial (§06.1 / §06.2)
  {
    matrix_id: 'MI07',
    variable_id: 'WAIT_QUEUE_AVG_DAYS',
    variable_name: 'Tempo médio estimado de espera em fila regulada (MI07)',
    unit_id: 'dias',
    grain: 'Território × Especialidade × Competência',
    variable_kind: 'STOCK_FLOW_QUEUE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE', 'SCENARIO_OPTIMIZER'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  {
    matrix_id: 'MI07',
    variable_id: 'QUEUE_STOCK_BALANCE',
    variable_name:
      'Estoque regulado de fila (balanço fila_t+1 = fila_t + entradas - atendimentos - saídas >= 0 — MI07)',
    unit_id: 'solicitações',
    grain: 'Território × Competência',
    variable_kind: 'STOCK_FLOW_QUEUE',
    synthesizable: true,
    formula_consumers: ['SCENARIO_OPTIMIZER'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  // MI08 — Capacidade Instalada, Rede Física, Leitos & Equipamentos (§06.1 / §06.2)
  {
    matrix_id: 'MI08',
    variable_id: 'CNES_ESTABELECIMENTOS_SUS',
    variable_name: 'Estabelecimentos CNES com atendimento SUS no recorte (MI08)',
    unit_id: 'estabelecimentos',
    grain: 'Território × Competência CNES',
    variable_kind: 'DISCRETE_COUNT',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DEMAS-CNES-ESTABELECIMENTOS'],
  },
  {
    matrix_id: 'MI08',
    variable_id: 'OCCUPANCY_PCT',
    variable_name: 'Taxa de ocupação operacional de leitos SUS (MI08)',
    unit_id: '%',
    grain: 'Território × Competência',
    variable_kind: 'PROPORTION_OR_RATE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  // MI09 — Força de Trabalho, Equipes, Produtividade & Governança do Trabalho (§06.1)
  {
    matrix_id: 'MI09',
    variable_id: 'WORKFORCE_CBO_FTE',
    variable_name: 'Equipes e força de trabalho em saúde equivalente (CBO/CNES — MI09)',
    unit_id: 'profissionais FTE',
    grain: 'Território × Competência CNES',
    variable_kind: 'DISCRETE_COUNT',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DEMAS-CNES-ESTABELECIMENTOS'],
  },
  // MI10 — Operação, Fluxo Assistencial, Continuidade & Resolutividade (§06.1)
  {
    matrix_id: 'MI10',
    variable_id: 'SERVICE_CONTINUITY_RATE',
    variable_name: 'Taxa de continuidade e resolutividade assistencial na rede (MI10)',
    unit_id: '%',
    grain: 'Território × Competência',
    variable_kind: 'PROPORTION_OR_RATE',
    synthesizable: true,
    formula_consumers: ['OECD_COMPOSITE'],
    dataset_priority: ['DS-DATASUS-SIH-SIA'],
  },
  // MI11 — Insumos Críticos, Medicamentos, Dispositivos, Sangue & Logística (§06.1)
  {
    matrix_id: 'MI11',
    variable_id: 'CRITICAL_SUPPLY_COVERAGE_DAYS',
    variable_name: 'Cobertura de estoque regulador de insumos e medicamentos essenciais (MI11)',
    unit_id: 'dias de cobertura',
    grain: 'Território × Competência',
    variable_kind: 'CONTINUOUS_POSITIVE',
    synthesizable: true,
    formula_consumers: [],
    dataset_priority: [],
  },
  // MI12 — Alternativas, Vulnerabilidades, Riscos, Contingência & Judicialização (§06.1)
  {
    matrix_id: 'MI12',
    variable_id: 'CONTINGENCY_RISK_DOSSIER',
    variable_name: 'Registro verificado de alternativas, riscos operacionais e contingência (MI12)',
    unit_id: 'plano/registro',
    grain: 'Território × Risco',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI12 exige registro verificado de alternativas, contingência ou demandas judiciais do recorte (§06.1).',
    formula_consumers: [],
    dataset_priority: [],
  },
  // MI13 — Custos Unitários, Estrutura de Custos & Valoração de Recursos (§06.1 / §06.2)
  {
    matrix_id: 'MI13',
    variable_id: 'UNIT_COST_PROCEDURE',
    variable_name: 'Custo econômico unitário de referência do procedimento (distinto de repasse SIGTAP — MI13)',
    unit_id: 'R$',
    grain: 'Procedimento × Território × Exercício',
    variable_kind: 'CONTINUOUS_POSITIVE',
    synthesizable: true,
    formula_consumers: ['ECONOMIC_SUS'],
    dataset_priority: [],
  },
  // MI14 — Orçamento, Financiamento, Fontes, Blocos & Sustentabilidade Fiscal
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
  // MI15 — Fluxo de Caixa, Cronograma Financeiro, Liquidez & Restos a Pagar (separado de MI14 por AX06)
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
  // MI16 — Avaliação Econômica Completa (CEA/CUA/CBA/CMA & Impacto Orçamentário) (§06.1 / §07.3)
  {
    matrix_id: 'MI16',
    variable_id: 'ECONOMIC_INCREMENTAL_INPUT_SPEC',
    variable_name: 'Parâmetros comparativos validados de custo-efetividade e impacto orçamentário (MI16)',
    unit_id: 'dossiê ATS/CONITEC',
    grain: 'Tecnologia × Comparador × Território',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI16 exige parâmetros econômicos comparativos completos (custo e efetividade do comparador e limiar) validados (§06.1 / §07.3).',
    formula_consumers: ['ECONOMIC_SUS'],
    dataset_priority: [],
  },
  // MI17 — Cenários, Incerteza, Sensibilidade & Robustez (§06.1 / §07.4)
  {
    matrix_id: 'MI17',
    variable_id: 'SCENARIO_UNCERTAINTY_SPEC',
    variable_name: 'Parametrização verificada de cenários, incerteza e análise de sensibilidade (MI17)',
    unit_id: 'especificação de cenários',
    grain: 'Território × Cenário × Competência',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI17 exige cenários parametrizados com dados completos do recorte ou modo sintético isolado explícito (§06.1 / §07.4).',
    formula_consumers: ['SCENARIO_OPTIMIZER'],
    dataset_priority: [],
  },
  // MI18 — Critérios de Decisão, Priorização, Admissibilidade & Trade-offs (§06.1)
  {
    matrix_id: 'MI18',
    variable_id: 'DECISION_ADMISSIBILITY_CRITERIA',
    variable_name: 'Critérios normativos e limiares pactuados de priorização e admissibilidade (MI18)',
    unit_id: 'regra decisória',
    grain: 'Instância × Decisão',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI18 exige matriz normativa de critérios e limiares pactuados para priorização (§06.1).',
    formula_consumers: [],
    dataset_priority: [],
  },
  // MI19 — Implementação, Monitoramento, Indicadores, Metas & Gatilhos de Revisão (§06.1)
  {
    matrix_id: 'MI19',
    variable_id: 'MONITORING_TARGET_STATUS',
    variable_name: 'Metas pactuadas, série de monitoramento e gatilhos de revisão (MI19)',
    unit_id: 'meta/indicador',
    grain: 'Território × Indicador × Competência',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI19 exige metas pactuadas e série observada para verificação de gatilhos de revisão (§06.1).',
    formula_consumers: [],
    dataset_priority: [],
  },
  // MI20 — Auditoria, Rastreabilidade, Logs, Recibos, Segurança & Conformidade (NUNCA sintetizável)
  {
    matrix_id: 'MI20',
    variable_id: 'AUDIT_RECEIPT_INTEGRITY',
    variable_name: 'Recibo criptográfico de auditoria SATYA/ED16 (MI20)',
    unit_id: 'recibo SHA-256',
    grain: 'Tarefa × Artefato',
    variable_kind: 'IDENTITY_OR_NORM',
    synthesizable: false,
    non_synthesizable_reason:
      'MI20 (recibos de acesso, logs e certificados SATYA) jamais pode ser sintetizada (§09 / AUTO-14).',
    formula_consumers: ['SATYA_VERIFICATION_GATE'],
    dataset_priority: [],
  },
];

export function specToScopeKey(spec: RequiredCellSpec): ScopeKey {
  return {
    matrix_id: spec.matrix_id,
    variable_id: spec.variable_id,
    territory_id: spec.territory_id,
    territory_scheme: spec.territory_scheme,
    territory_code: spec.territory_code,
    reference_period: spec.reference_period,
    entity_key: spec.entity_key,
    stratum_id: spec.stratum_id,
    measure_definition_version: spec.measure_definition_version,
    unit_id: spec.unit_id,
    grain: spec.grain,
  };
}

export function makeSpecKey(
  matrixId: string,
  variableId: string,
  territoryScheme: string,
  territoryCode: string,
  period: string,
  territoryId?: string,
  grain?: string,
  unit?: string,
  stratum?: string,
  definitionVersion = CURRENT_MEASURE_DEFINITION_VERSION,
): string {
  if (territoryId && grain && unit && stratum) {
    return logicalKey({
      matrix_id: matrixId,
      variable_id: variableId,
      territory_id: territoryId,
      territory_scheme: territoryScheme,
      territory_code: territoryCode,
      reference_period: period,
      entity_key: territoryId,
      stratum_id: stratum,
      measure_definition_version: definitionVersion,
      unit_id: unit,
      grain,
    });
  }
  return `${matrixId}::${variableId}::${territoryScheme}:${territoryCode}::${period}`;
}

/**
 * Compiles key-level RequiredCellSpec[] from selected targetMatrices, territories, periods, strata, and optional variableIds.
 * Every requested matrix in MI01..MI20 produces at least one explicit RequiredCellSpec (§06.1 / D10 / P05).
 */
export function compileRequiredCellSpecs(params: {
  targetMatrices: MatrixId[];
  territory?: Territory;
  period?: PeriodNormalization;
  territories?: Territory[];
  periods?: PeriodNormalization[];
  strata?: string[];
  variableIds?: string[];
}): RequiredCellSpec[] {
  const matrixSet = new Set<MatrixId>(params.targetMatrices);
  const variableFilter =
    params.variableIds && params.variableIds.length > 0 ? new Set(params.variableIds) : null;
  const territoriesList =
    params.territories && params.territories.length > 0
      ? params.territories
      : params.territory
        ? [params.territory]
        : [];
  const periodsList =
    params.periods && params.periods.length > 0
      ? params.periods
      : params.period
        ? [params.period]
        : [];
  const strataList =
    params.strata && params.strata.length > 0 ? params.strata : ['DEFAULT'];

  const specs: RequiredCellSpec[] = [];
  const seenKeys = new Set<string>();

  for (const terr of territoriesList) {
    for (const per of periodsList) {
      for (const rawStratum of strataList) {
        const baseStratum = `${terr.scheme}:${terr.official_code}`;
        const stratumId =
          rawStratum === 'DEFAULT' || rawStratum === baseStratum || rawStratum === 'GERAL'
            ? baseStratum
            : `${baseStratum}:${rawStratum}`;

        for (const tpl of MATRIX_REQUIRED_VARIABLES) {
          if (!matrixSet.has(tpl.matrix_id)) continue;
          if (variableFilter && !variableFilter.has(tpl.variable_id)) continue;

          const nonSynth = NON_SYNTHESIZABLE_MATRICES.has(tpl.matrix_id) || !tpl.synthesizable;
          const defVer = CURRENT_MEASURE_DEFINITION_VERSION;
          const key = logicalKey({
            matrix_id: tpl.matrix_id,
            variable_id: tpl.variable_id,
            territory_id: terr.territory_id,
            territory_scheme: terr.scheme,
            territory_code: terr.official_code,
            reference_period: per.canonical_period,
            entity_key: terr.territory_id,
            stratum_id: stratumId,
            measure_definition_version: defVer,
            unit_id: tpl.unit_id,
            grain: tpl.grain,
          });
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);

          specs.push({
            spec_key: key,
            matrix_id: tpl.matrix_id,
            variable_id: tpl.variable_id,
            variable_name: tpl.variable_name,
            territory_scheme: terr.scheme,
            territory_id: terr.territory_id,
            territory_code: terr.official_code,
            territory_name: terr.name,
            reference_period: per.canonical_period,
            stratum_id: stratumId,
            entity_key: terr.territory_id,
            measure_definition_version: defVer,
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
      }
    }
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
  dataAccess?: DataAccessMode;
  realAttempted?: boolean;
  realAccessStatus?: SourceAccessLevel;
  realSourceAttempted?: string;
  realAccessTimestamp?: string | null;
  acquisitionOutcome?: DataAcquisitionOutcome;
}): MISUSDataCell | null {
  if (!params.spec.synthesizable || NON_SYNTHESIZABLE_MATRICES.has(params.spec.matrix_id)) {
    return null;
  }

  const u1 = deterministicUnit(params.seed, `${params.spec.spec_key}:1`);
  const u2 = deterministicUnit(params.seed, `${params.spec.spec_key}:2`);
  const u3 = deterministicUnit(params.seed, `${params.spec.spec_key}:3`);
  const hasRealPop = Boolean(params.realPopulationContext && params.realPopulationContext > 0);
  const popScale = hasRealPop ? params.realPopulationContext! : 500_000;
  const popPremiseLabel = hasRealPop
    ? `porte populacional oficial de referência (${popScale} hab.)`
    : 'premissa hipotética de simulação (500.000 hab., não representa população oficial do território)';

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
      methodNote = 'Diferencial assinado de equidade no estrato mais vulnerável (MI06).';
      break;
    }
    case 'WORKFORCE_CBO_FTE': {
      value = Math.max(2, Math.round((popScale / 1_200) * (0.85 + u1 * 0.35)));
      low = Math.max(1, Math.round(value * 0.88));
      high = Math.round(value * 1.12);
      methodNote = `Contagem discreta de força de trabalho FTE calibrada ao porte (${popScale} hab. — MI09).`;
      break;
    }
    case 'SERVICE_CONTINUITY_RATE': {
      const denom = Math.max(1_000, Math.round(popScale * 0.25));
      const num = Math.max(0, Math.min(denom, Math.round(denom * (0.64 + u1 * 0.24))));
      value = Number(((num / denom) * 100).toFixed(2));
      low = Number(Math.max(0, value - 5.0).toFixed(2));
      high = Number(Math.min(100, value + 5.0).toFixed(2));
      methodNote = `Taxa de continuidade assistencial limitada em [0,100]% (0 <= N=${num} <= D=${denom} — MI10).`;
      break;
    }
    case 'CRITICAL_SUPPLY_COVERAGE_DAYS': {
      value = Number((22 + u1 * 38).toFixed(1));
      low = Number(Math.max(5, value - 7).toFixed(1));
      high = Number((value + 9).toFixed(1));
      methodNote = 'Cobertura contínua positiva de estoque regulador de insumos essenciais em dias (MI11).';
      break;
    }
    default: {
      // Never fabricate generic SCOPE_*_IND for unknown variable IDs
      return null;
    }
  }

  const now = new Date().toISOString();
  const methodVersion = 'MISUS-SYN-CONTEXT-2.0';
  const logicalKeyHash = sha256Canonical({
    spec_key: params.spec.spec_key,
    matrix_id: params.spec.matrix_id,
    variable_id: params.spec.variable_id,
    territory_id: params.spec.territory_id,
    territory_scheme: params.spec.territory_scheme,
    territory_code: params.spec.territory_code,
    reference_period: params.spec.reference_period,
    stratum_id: params.spec.stratum_id,
    unit_id: params.spec.unit_id,
    grain: params.spec.grain,
    measure_definition_version: params.spec.measure_definition_version,
  });
  const specHash = sha256Canonical({
    spec_key: params.spec.spec_key,
    seed: params.seed,
    variable_kind: params.spec.variable_kind,
    popScale,
    popScaleSource: hasRealPop ? 'REAL_POP_CONTEXT' : 'SIMULATION_PREMISE_500K',
    measure_definition_version: params.spec.measure_definition_version,
    method_version: methodVersion,
  });
  const cellId = `SYN-${params.spec.matrix_id}-${params.spec.variable_id}-${logicalKeyHash.slice(0, 10)}-${specHash.slice(0, 8)}`;

  const effectiveRealAttempted = Boolean(params.realAttempted);
  const effectiveOutcome: DataAcquisitionOutcome =
    params.acquisitionOutcome ??
    (params.dataAccess === 'LOCAL_SNAPSHOT'
      ? 'LOCAL_NO_MATCH'
      : effectiveRealAttempted
        ? 'ACCESS_FAILED'
        : 'NOT_QUERIED');
  const effectiveRealAccessStatus: SourceAccessLevel =
    params.realAccessStatus ??
    (effectiveOutcome === 'ACCESS_FAILED' ? 'ACCESS_FAILED' : 'INDIRECT');
  const effectiveRealAccessTimestamp = effectiveRealAttempted
    ? (params.realAccessTimestamp && params.realAccessTimestamp.trim().length > 0
        ? params.realAccessTimestamp
        : 'SEM_TIMESTAMP_EXTERNO_VERIFICADO')
    : 'NÃO_CONSULTADO';
  const effectiveSatyaSourceAccess =
    effectiveOutcome === 'ACCESS_FAILED'
      ? ('INACESSÍVEL' as const)
      : effectiveOutcome === 'QUERIED_ZERO_MATCHES' || effectiveOutcome === 'PARTIAL'
        ? ('ABERTA_PARCIAL' as const)
        : ('NÃO_ACESSADA' as const);
  const effectiveRealSourceAttempted =
    params.realSourceAttempted ??
    (params.dataAccess === 'LOCAL_SNAPSHOT'
      ? 'Base local verificada (nenhuma consulta externa realizada)'
      : !effectiveRealAttempted
        ? 'Nenhuma consulta externa realizada para esta chave'
        : params.spec.dataset_priority.join(', ') || 'Sem API pública aberta cadastrada para esta variável');

  const syntheticCell: MISUSDataCell = {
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
    syntheticSpecMeta: {
      spec_key: params.spec.spec_key,
      territory_id: params.spec.territory_id,
      territory_scheme: params.spec.territory_scheme,
      reference_period: params.spec.reference_period,
      grain: params.spec.grain,
      stratum_id: params.spec.stratum_id,
      measure_definition_version: params.spec.measure_definition_version,
      unit_id: params.spec.unit_id,
    },
    satya_axes: {
      epistemic_state: 'ESTIMADO',
      operational_status: 'PROCESSADO',
      source_access: effectiveSatyaSourceAccess,
      origin: 'INFORMAÇÃO_INFERIDA_PELO_SISTEMA',
      semantics: 'SEMANTICAMENTE_VALIDADO',
      consistency: 'CONSISTENTE',
    },
    provenance: {
      id: `PROV-${cellId}`,
      origin: 'SINTÉTICO',
      originLabel: getOriginDisplayLabel('SINTÉTICO'),
      whyNotReal: params.reasonNotReal,
      realSourceAttempted: effectiveRealSourceAttempted,
      realAccessStatus: effectiveRealAccessStatus,
      realAccessTimestamp: effectiveRealAccessTimestamp,
      generationOrImputationMethod: `Simulação paramétrica determinística (${params.spec.variable_kind}) — ${methodNote}`,
      methodReference: 'MISUS-AUTO-DATA-1.0 §09 / UNECE-ONS Synthetic Protocol (reprodutível por SHA-256 + seed)',
      parametersAndSeed: `seed=${params.seed}; spec_key=${params.spec.spec_key}; grain=${params.spec.grain}; stratum=${params.spec.stratum_id}; def_ver=${params.spec.measure_definition_version}; pop_context=${popScale} (${hasRealPop ? 'oficial' : 'premissa_simulacao'})`,
      modelAssumptions: `Simulação paramétrica determinística sem microdados individuais reais (${popPremiseLabel}); faixas paramétricas declaradas não constituem intervalo de confiança empírico nem efeito causal.`,
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: `Faixa paramétrica [${low}, ${high}] ${params.spec.unit_id} (não é IC empírico)`,
      imputationRatioPct: 0,
      syntheticRatioPct: 100,
      sensitivitySummary: `Faixa paramétrica declarada: [${low}, ${high}] ${params.spec.unit_id} (sem calibração empírica territorial).`,
      epistemicState: 'ESTIMADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: `${methodVersion} @ ${now}`,
      lineagePath: [
        'REQUIRED_CELL_SPEC',
        params.spec.spec_key,
        `LOGICAL_KEY_HASH_${logicalKeyHash.slice(0, 12)}`,
        'KEY_LEVEL_GAP_G_SYNTH',
        `SYN_CONTEXT_${params.spec.variable_kind}`,
      ],
      allowedUses: [
        'Preenchimento explícito de lacuna admissível sob política híbrida automática (AUTO_REAL_FIRST)',
        'Teste estrutural, análise de sensibilidade e exploração metodológica',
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
  registerVerifiedSyntheticCell(syntheticCell);
  return syntheticCell;
}

/**
 * Full-key resolution Q = Q_real ⊔ Q_synth ⊔ Q_block (§08.2 / D16 / Annex A):
 * Uses `resolveObserved` and `logicalKey` so cells from another territory, period, scheme, unit, grain,
 * definitionVersion, or with unverified/forged `scopeBinding` are NEVER matched.
 */
export function resolveRequiredCellsByKey(params: {
  specs: RequiredCellSpec[];
  period: PeriodNormalization;
  orchestrationPolicy: OrchestrationPolicy;
  realCellsPool: MISUSDataCell[];
  priorSyntheticCells?: MISUSDataCell[];
  seed: number;
  catalogVersion?: string;
  receiptVerifier?: ReceiptVerifier;
  dataAccess?: DataAccessMode;
  syncOutcomes?: SyncDatasetOutcome[];
}): {
  resolvedCells: MISUSDataCell[];
  realCells: MISUSDataCell[];
  syntheticCells: MISUSDataCell[];
  blockedSpecs: RequiredCellSpec[];
  supersededPriorSyntheticIds: string[];
  coverageBreakdown: CoverageBreakdown;
} {
  const verifier = params.receiptVerifier ?? serverScopeReceiptVerifier;
  const catalogVersion = params.catalogVersion ?? TERRITORY_CATALOG_VERSION;

  const realByLogicalKey = new Map<string, MISUSDataCell>();
  const periodByCanonical = new Map<string, PeriodNormalization>();
  periodByCanonical.set(params.period.canonical_period, params.period);

  const getPeriodNorm = (refPeriod: string): PeriodNormalization => {
    const existing = periodByCanonical.get(refPeriod);
    if (existing) return existing;
    try {
      const norm = normalizePeriodInterval(refPeriod);
      periodByCanonical.set(refPeriod, norm);
      return norm;
    } catch {
      return params.period;
    }
  };

  if (params.orchestrationPolicy !== 'SYNTHETIC_ISOLATED') {
    const specsByPartition = new Map<string, RequiredCellSpec[]>();
    for (const s of params.specs) {
      const partKey = `${s.territory_id}::${s.reference_period}`;
      const list = specsByPartition.get(partKey) ?? [];
      list.push(s);
      specsByPartition.set(partKey, list);
    }

    for (const partSpecs of specsByPartition.values()) {
      const s0 = partSpecs[0];
      const pNorm = getPeriodNorm(s0.reference_period);
      const scopeContext: ScopeContext = {
        territoryId: s0.territory_id,
        catalogVersion,
        period: pNorm.canonical_period,
        from: pNorm.valid_from,
        to: pNorm.valid_to,
      };
      const partKeys = partSpecs.map(specToScopeKey);
      const partObs = resolveObserved(partKeys, params.realCellsPool, scopeContext, verifier);
      for (const row of partObs.rows) {
        if (row.cell) {
          realByLogicalKey.set(row.specKey, row.cell);
        }
      }
    }
  }

  // Index prior synthetic cells strictly by full logical key (P03.2: never collapse distinct strata/definitions/grains)
  const priorSynthByLogicalKey = new Map<string, MISUSDataCell>();
  for (const spec of params.specs) {
    const k = logicalKey(specToScopeKey(spec));
    const matchPrior = (params.priorSyntheticCells ?? []).find((c) => {
      if (c.data_nature !== 'SINTÉTICO' || c.revoked) return false;
      if (c.syntheticSpecMeta) {
        return (
          c.syntheticSpecMeta.spec_key === k &&
          c.syntheticSpecMeta.measure_definition_version === spec.measure_definition_version &&
          c.syntheticSpecMeta.stratum_id === spec.stratum_id &&
          c.syntheticSpecMeta.grain === spec.grain
        );
      }
      // Legacy synthetic cells can only match if they explicitly preserved the full canonical spec_key in lineage_ids
      return Array.isArray(c.lineage_ids) && c.lineage_ids.includes(k);
    });
    if (matchPrior) {
      priorSynthByLogicalKey.set(k, matchPrior);
    }
  }

  const realCells: MISUSDataCell[] = [];
  const syntheticCells: MISUSDataCell[] = [];
  const blockedSpecs: RequiredCellSpec[] = [];
  const supersededPriorSyntheticIds: string[] = [];
  const entries: KeyResolutionEntry[] = [];

  for (const spec of params.specs) {
    const specKey = logicalKey(specToScopeKey(spec));
    const matchedReal =
      params.orchestrationPolicy === 'SYNTHETIC_ISOLATED' ? null : (realByLogicalKey.get(specKey) ?? null);

    const pNormForSpec = getPeriodNorm(spec.reference_period);
    const matchingOutcomes = (params.syncOutcomes ?? []).filter(
      (o) =>
        spec.dataset_priority.includes(o.dataset_id) &&
        (!o.competence ||
          o.competence === spec.reference_period ||
          o.competence === pNormForSpec.canonical_period),
    );
    const executedExternalOutcomes = matchingOutcomes.filter(
      (o) =>
        o.status !== 'CANCELLED' &&
        o.status !== 'CATALOG_PORTAL_ONLY' &&
        o.status !== 'RESTRICTED_NOT_PACTUATED',
    );
    const attemptedExternalForSpec =
      params.dataAccess === 'AUTHORIZED_REFRESH' &&
      spec.dataset_priority.length > 0 &&
      executedExternalOutcomes.length > 0;
    const latestExternalTimestamp =
      executedExternalOutcomes
        .map((o) => o.access_record?.timestamp ?? null)
        .filter((ts): ts is string => Boolean(ts))
        .sort()
        .pop() ?? null;

    if (matchedReal) {
      const priorSynth = priorSynthByLogicalKey.get(specKey);
      if (priorSynth) {
        supersededPriorSyntheticIds.push(priorSynth.cell_id);
      }
      const realOutcome: DataAcquisitionOutcome = executedExternalOutcomes.some(
        (o) => o.status === 'FRESH_CACHE_REUSED',
      )
        ? 'FRESH_CACHE_REAL'
        : 'VERIFIED_REAL';
      realCells.push(matchedReal);
      entries.push({
        spec_key: specKey,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_REAL',
        cell_id: matchedReal.cell_id,
        dataset_id: matchedReal.scopeBinding?.sourceRef ?? spec.dataset_priority[0] ?? null,
        reason: priorSynth
          ? `Célula real oficial observada com escopo verificado substituiu estimativa sintética anterior (${priorSynth.cell_id}).`
          : 'Célula real oficial observada com escopo territorial e temporal verificado.',
        superseded_prior_synthetic_id: priorSynth?.cell_id ?? null,
        acquisition_outcome: realOutcome,
        external_attempted: attemptedExternalForSpec,
        external_attempt_timestamp: latestExternalTimestamp,
      });
      continue;
    }

    // Check if a candidate cell existed for this matrix+variable in realCellsPool but was rejected for scope mismatch
    const specScopeContext: ScopeContext = {
      territoryId: spec.territory_id,
      catalogVersion,
      period: pNormForSpec.canonical_period,
      from: pNormForSpec.valid_from,
      to: pNormForSpec.valid_to,
    };
    const candidateMismatch = params.realCellsPool.find(
      (c) => c.matrix_id === spec.matrix_id && c.variable_id === spec.variable_id,
    );
    let scopeRejectionNote = '';
    if (candidateMismatch) {
      if (!candidateMismatch.scopeBinding) {
        scopeRejectionNote = ` (candidata ${candidateMismatch.cell_id} rejeitada: MISSING_SCOPE_BINDING)`;
      } else {
        const issue = cellIssue(candidateMismatch, specScopeContext, verifier);
        scopeRejectionNote = ` (candidata ${candidateMismatch.cell_id} rejeitada por escopo: ${issue ?? 'SCOPE_KEY_MISMATCH'})`;
      }
    }

    // Classify exact acquisition outcome without ever falsely claiming external attempt or ACCESS_FAILED on 0-row success (T21, T22)
    let acquisitionOutcome: DataAcquisitionOutcome;
    if (candidateMismatch) {
      acquisitionOutcome = 'REJECTED_SCOPE_MISMATCH';
    } else if (params.dataAccess === 'LOCAL_SNAPSHOT') {
      acquisitionOutcome = 'LOCAL_NO_MATCH';
    } else if (matchingOutcomes.length === 0) {
      acquisitionOutcome = 'NOT_QUERIED';
    } else if (
      executedExternalOutcomes.some(
        (o) => o.status === 'SYNCED_LIVE' || o.status === 'FRESH_CACHE_REUSED',
      )
    ) {
      acquisitionOutcome = 'QUERIED_ZERO_MATCHES';
    } else if (
      executedExternalOutcomes.some(
        (o) => o.status === 'UNAVAILABLE_NETWORK' || o.status === 'REJECTED_NON_DATA',
      )
    ) {
      acquisitionOutcome = 'ACCESS_FAILED';
    } else if (matchingOutcomes.every((o) => o.status === 'CATALOG_PORTAL_ONLY')) {
      acquisitionOutcome = 'CATALOG_PORTAL_ONLY';
    } else if (matchingOutcomes.every((o) => o.status === 'RESTRICTED_NOT_PACTUATED')) {
      acquisitionOutcome = 'RESTRICTED_NOT_PACTUATED';
    } else {
      acquisitionOutcome = 'NOT_QUERIED';
    }

    if (params.orchestrationPolicy === 'STRICT_REAL') {
      blockedSpecs.push(spec);
      entries.push({
        spec_key: specKey,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_BLOCK',
        cell_id: null,
        dataset_id: spec.dataset_priority[0] ?? null,
        reason: `Modo REAL estrito bloqueou síntese para chave sem dado oficial observado no escopo exato${scopeRejectionNote} (AUTO-13 / NC05).`,
        acquisition_outcome: acquisitionOutcome,
        external_attempted: attemptedExternalForSpec,
        external_attempt_timestamp: latestExternalTimestamp,
      });
      continue;
    }

    if (!spec.synthesizable || NON_SYNTHESIZABLE_MATRICES.has(spec.matrix_id)) {
      blockedSpecs.push(spec);
      entries.push({
        spec_key: specKey,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_BLOCK',
        cell_id: null,
        dataset_id: spec.dataset_priority[0] ?? null,
        reason: `${spec.non_synthesizable_reason ?? `Chave da matriz ${spec.matrix_id} é não sintetizável (AUTO-14).`}${scopeRejectionNote}`,
        acquisition_outcome: acquisitionOutcome,
        external_attempted: attemptedExternalForSpec,
        external_attempt_timestamp: latestExternalTimestamp,
      });
      continue;
    }

    // Extract real population context ONLY if matched for the exact current territory/period logicalKey (§08.2)
    const popSpecForPartition = params.specs.find(
      (s) =>
        s.matrix_id === 'MI06' &&
        s.variable_id === 'POP_TOTAL' &&
        s.territory_id === spec.territory_id &&
        s.reference_period === spec.reference_period,
    );
    const popCellForPartition = popSpecForPartition
      ? realByLogicalKey.get(logicalKey(specToScopeKey(popSpecForPartition)))
      : undefined;
    const realPopContext =
      typeof popCellForPartition?.value === 'number' && popCellForPartition.value > 0
        ? popCellForPartition.value
        : null;

    const specAccessStatus: SourceAccessLevel =
      acquisitionOutcome === 'ACCESS_FAILED' ? 'ACCESS_FAILED' : 'INDIRECT';

    const consultedDatasets = Array.from(new Set(executedExternalOutcomes.map((o) => o.dataset_id)));
    const specSourceAttempted =
      params.dataAccess === 'LOCAL_SNAPSHOT'
        ? 'Base local verificada (nenhuma consulta externa realizada)'
        : attemptedExternalForSpec
          ? consultedDatasets.join(', ')
          : spec.dataset_priority.length > 0
            ? `Fontes catalogadas não consultadas nesta execução (${spec.dataset_priority.join(', ')})`
            : 'Sem API pública aberta cadastrada para esta variável';

    const humanSpecLabel = `${spec.variable_name} (${spec.territory_name}, ${spec.reference_period})`;
    const reasonNotReal =
      params.orchestrationPolicy === 'SYNTHETIC_ISOLATED'
        ? 'Execução em modo SINTÉTICO isolado solicitado em verificação controlada (sem acesso externo).'
        : acquisitionOutcome === 'LOCAL_NO_MATCH'
          ? `Informação oficial ausente na base local verificada para ${humanSpecLabel}${scopeRejectionNote}; nenhuma consulta externa foi realizada e o complemento simulado admissível foi aplicado apenas à lacuna.`
          : acquisitionOutcome === 'QUERIED_ZERO_MATCHES'
            ? `Consulta externa concluída com sucesso (${consultedDatasets.join(', ')}) sem registros correspondentes para ${humanSpecLabel}${scopeRejectionNote}; complemento simulado admissível aplicado exclusivamente à lacuna.`
            : acquisitionOutcome === 'ACCESS_FAILED'
              ? `Falha ou indisponibilidade no acesso externo autorizado às fontes (${consultedDatasets.join(', ')}) para ${humanSpecLabel}${scopeRejectionNote}; complemento simulado admissível aplicado exclusivamente à lacuna.`
              : acquisitionOutcome === 'REJECTED_SCOPE_MISMATCH'
                ? `Candidata real rejeitada por divergência de escopo/recibo para ${humanSpecLabel}${scopeRejectionNote}; complemento simulado admissível aplicado exclusivamente à lacuna.`
                : `Nenhuma consulta externa executada para ${humanSpecLabel} (${acquisitionOutcome})${scopeRejectionNote}; complemento simulado admissível aplicado exclusivamente à lacuna.`;

    const synthCell = synthesizeCellForSpec({
      spec,
      period: pNormForSpec,
      seed: params.seed,
      realPopulationContext: realPopContext,
      reasonNotReal,
      dataAccess: params.dataAccess,
      realAttempted: attemptedExternalForSpec,
      realAccessStatus: specAccessStatus,
      realSourceAttempted: specSourceAttempted,
      realAccessTimestamp: latestExternalTimestamp,
      acquisitionOutcome,
    });

    if (!synthCell) {
      blockedSpecs.push(spec);
      entries.push({
        spec_key: specKey,
        matrix_id: spec.matrix_id,
        variable_id: spec.variable_id,
        bucket: 'Q_BLOCK',
        cell_id: null,
        dataset_id: spec.dataset_priority[0] ?? null,
        reason: `Variável ${spec.variable_id} sem modelo sintético admissível registrado (proibido fabricar genérico SCOPE_*_IND).`,
        acquisition_outcome: acquisitionOutcome,
        external_attempted: attemptedExternalForSpec,
        external_attempt_timestamp: latestExternalTimestamp,
      });
      continue;
    }

    syntheticCells.push(synthCell);
    entries.push({
      spec_key: specKey,
      matrix_id: spec.matrix_id,
      variable_id: spec.variable_id,
      bucket: 'Q_SYNTH',
      cell_id: synthCell.cell_id,
      dataset_id: null,
      reason: reasonNotReal,
      acquisition_outcome: acquisitionOutcome,
      external_attempted: attemptedExternalForSpec,
      external_attempt_timestamp: latestExternalTimestamp,
    });
  }

  const total = params.specs.length;
  const realCount = realCells.length;
  const synthCount = syntheticCells.length;
  const blockCount = blockedSpecs.length;
  const pct = (n: number, d: number) => (d > 0 ? Number(((n / d) * 100).toFixed(2)) : 0);

  const hasAdmissibleData = realCount + synthCount > 0;
  let effectiveNature: DataNature = 'REAL';
  if (realCount > 0 && synthCount > 0) effectiveNature = 'HÍBRIDO';
  else if (realCount === 0 && synthCount > 0) effectiveNature = 'SINTÉTICO';
  else effectiveNature = 'REAL';

  const effectiveOriginStatus: DataNature | 'SEM_BASE_ADMISSIVEL' = !hasAdmissibleData
    ? 'SEM_BASE_ADMISSIVEL'
    : effectiveNature;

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
      denominator_known: total > 0,
      has_admissible_data: hasAdmissibleData,
      effective_origin_status: effectiveOriginStatus,
      cobertura_real_pct_nullable: total > 0 ? pct(realCount, total) : null,
      cobertura_sintetica_pct_nullable: total > 0 ? pct(synthCount, total) : null,
      lacunas_pct_nullable: total > 0 ? pct(blockCount, total) : null,
      by_matrix,
      entries,
    },
  };
}

/**
 * Operational facade enforcing the mandatory hybrid policy (AUTO_REAL_FIRST) for all new analyses (P01 / P02.2).
 */
export function resolveRequiredCellsByKeyOperational(params: {
  specs: RequiredCellSpec[];
  period: PeriodNormalization;
  realCellsPool: MISUSDataCell[];
  priorSyntheticCells?: MISUSDataCell[];
  seed: number;
  catalogVersion?: string;
  receiptVerifier?: ReceiptVerifier;
  dataAccess?: DataAccessMode;
  syncOutcomes?: SyncDatasetOutcome[];
}) {
  return resolveRequiredCellsByKey({
    ...params,
    orchestrationPolicy: MISUS_ANALYSIS_POLICY,
  });
}
