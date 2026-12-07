/**
 * MISUS — MetaMatrixEngine (ED10 — P10, NC07, §19 + Seções 08/09 Continuidade Analítica)
 * Pure, deterministic implementation of:
 *  - Complete 20×20 directed non-symmetric Metamatrix K (400 cells, diagonal ≠ I)
 *  - Operator-aware dispatch (SEMANTIC_DICTIONARY for MI01, PROVENANCE_GOVERNANCE for MI20,
 *    ARITHMETIC_COMPOSE, CONSERVATION_CHECK, RELATIONAL_JOIN, SELF_TRANSFORM, UNCONTRACTED_STOP)
 *  - Short-circuit on K01 failure (never emitting bogus K02–K08 failures for uncontracted pairs)
 *  - Factorized Compat_r(a, b) = ∧_{k ∈ J_r} pass_k(a, b) with structured reasonCodes & witnesses
 *  - Dimensional signature K06 validation & documented grain aggregation K07 support
 *  - Real server verifiers in K08 (scopeBinding + synthetic execution registry)
 *  - Partition-level join reconciliation J = J_valid + J_rejected + J_unknown + J_cardinality_blocked
 *  - Conservative N:N bridge-weight validation (Σ_j W_ji = 1)
 *  - Contracted chain inspection (without fabricating direct contracts)
 *  - Hyperedge H1–H5 simultaneous mandatory-input and non-compensatory veto evaluation
 */
import type {
  BridgeWeightEntry,
  CompatFactorId,
  CompatFactorResult,
  CompatReasonCode,
  CompatREvaluationResult,
  FactorEvaluationState,
  HyperedgeEvaluationResult,
  HyperedgeId,
  HyperedgeMatrixInput,
  HyperedgeSpec,
  InterfaceContract,
  MatrixId,
  MetamatrixCrossingResult,
  MetamatrixGrid20x20,
  MetamatrixGridCell,
  MetamatrixJoinAnalysis,
  MISUSDataCell,
  OperationalStatus,
  PartitionJoinReconciliation,
} from '../../shared/contracts/misus.ts';
import { HYPEREDGE_IDS, MATRIX_IDS } from '../../shared/contracts/misus.ts';
import {
  HYPEREDGES_H,
  INTERFACE_CONTRACTS_K,
  MATRICES_MI,
} from '../../shared/registry/catalogs.ts';
import {
  serverScopeReceiptVerifier,
  verifySyntheticCellExecution,
} from '../data/RequirementPlanner.ts';
import { analyzeRelationalJoin } from '../methods/MathematicalKernel.ts';
import { isValidMatrixId } from './MatrixContractEngine.ts';

const HYPEREDGE_ID_SET = new Set<string>(HYPEREDGE_IDS);

export function isValidHyperedgeId(id: string): id is HyperedgeId {
  return HYPEREDGE_ID_SET.has(id);
}

const EXPLICIT_CONTRACT_MAP = new Map<string, InterfaceContract>(
  INTERFACE_CONTRACTS_K.map((c) => [`${c.from}->${c.to}`, c]),
);

const MATRIX_NEIGHBORHOOD_MAP = new Map<MatrixId, Set<string>>(
  MATRICES_MI.filter((m) => isValidMatrixId(m.id)).map((m) => [
    m.id as MatrixId,
    new Set(m.connectedMatrices),
  ]),
);

function buildSyntheticDiagonalContract(matrixId: MatrixId): InterfaceContract {
  return {
    id: `K_DIAG_${matrixId.slice(2)}_${matrixId.slice(2)}`,
    from: matrixId,
    to: matrixId,
    route: 'R-T',
    operatorType: 'SELF_TRANSFORM',
    description: `Autoconsistência, reconciliação interna de grão e checagem de invariantes de ${matrixId} (diagonal ≠ identidade).`,
    compatibilityRule: `Chaves primárias íntegras, sem duplicatas espúrias e unidades homogêneas dentro de ${matrixId}.`,
    nonSymmetricReason: 'Operador de autotransformação/reconciliação interna (diagonal ≠ I).',
    vetoCondition: `Violação de conservação interna ou chave duplicada em ${matrixId}.`,
  };
}

function buildTransversalContract(from: MatrixId, to: MatrixId): InterfaceContract {
  if (from === 'MI01') {
    return {
      id: `K_TR_01_${to.slice(2)}`,
      from,
      to,
      route: 'R-T',
      operatorType: 'GOVERNANCE_AUDIT',
      description: `Governança semântica transversal MI01 → ${to}: dicionário de conceitos, unidades, versões e chaves canônicas.`,
      compatibilityRule: `Definições, unidades e chaves territoriais/temporais de ${to} conformes ao dicionário MI01.`,
      nonSymmetricReason: `MI01 fixa o dicionário semântico de ${to}; ${to} não redefine MI01.`,
      vetoCondition: `Chave, unidade ou domínio semântico divergente em ${to}.`,
    };
  }
  if (to === 'MI20') {
    return {
      id: `K_TR_${from.slice(2)}_20`,
      from,
      to,
      route: 'R-T',
      operatorType: 'GOVERNANCE_AUDIT',
      description: `Registro transversal de proveniência ${from} → MI20: trilha de acesso, evidência e linhagem.`,
      compatibilityRule: `Toda célula/claim de ${from} vinculada a ACCESS_RECORD e EVIDENCE_LEDGER em MI20.`,
      nonSymmetricReason: `Artefatos de ${from} são auditados em MI20; MI20 propaga revogação F23 de volta.`,
      vetoCondition: `Artefato em ${from} sem âncora de proveniência ou com evidência revogada.`,
    };
  }
  // from === 'MI20'
  return {
    id: `K_TR_20_${to.slice(2)}`,
    from,
    to,
    route: 'R-T',
    operatorType: 'GOVERNANCE_AUDIT',
    description: `Propagação transversal de revogação F23 e auditoria MI20 → ${to}.`,
    compatibilityRule: `Estado de revogação e versão propagados no DAG de MI20 para ${to}.`,
    nonSymmetricReason: `MI20 invalida descendentes em ${to} via F23; ${to} não cancela revogação de MI20.`,
    vetoCondition: `Artefato ativo em ${to} dependente de raiz revogada em MI20.`,
  };
}

/**
 * Resolves the authoritative cell (from -> to) inside the 20×20 directed Metamatrix K.
 */
export function resolveMetamatrixCell(from: MatrixId, to: MatrixId): {
  gridCell: MetamatrixGridCell;
  contract: InterfaceContract | null;
} {
  const explicit = EXPLICIT_CONTRACT_MAP.get(`${from}->${to}`) ?? null;
  const reverseExplicit = EXPLICIT_CONTRACT_MAP.get(`${to}->${from}`) ?? null;
  const isDiagonal = from === to;

  if (isDiagonal) {
    const diagContract = explicit ?? buildSyntheticDiagonalContract(from);
    return {
      contract: diagContract,
      gridCell: {
        from,
        to,
        status: 'SELF_TRANSFORM',
        executable: true,
        isDiagonal: true,
        diagonalIsIdentity: false,
        contractId: diagContract.id,
        route: diagContract.route,
        operatorType: 'SELF_TRANSFORM',
        reverseExists: true,
        nonSymmetricConfirmed: true,
        description: diagContract.description,
      },
    };
  }

  if (explicit) {
    return {
      contract: explicit,
      gridCell: {
        from,
        to,
        status: 'CONTRACTED',
        executable: true,
        isDiagonal: false,
        diagonalIsIdentity: false,
        contractId: explicit.id,
        route: explicit.route,
        operatorType: explicit.operatorType,
        reverseExists: Boolean(reverseExplicit),
        nonSymmetricConfirmed: !reverseExplicit,
        description: explicit.description,
      },
    };
  }

  // Transversal governance & provenance edges (MI01 -> MI_j, MI_i -> MI20, MI20 -> MI_j)
  if (from === 'MI01' || to === 'MI20' || from === 'MI20') {
    const trContract = buildTransversalContract(from, to);
    const reverseIsTransversal = to === 'MI01' || from === 'MI20' || to === 'MI20';
    return {
      contract: trContract,
      gridCell: {
        from,
        to,
        status: 'TRANSVERSAL_CONTRACTED',
        executable: true,
        isDiagonal: false,
        diagonalIsIdentity: false,
        contractId: trContract.id,
        route: 'R-T',
        operatorType: trContract.operatorType,
        reverseExists:
          Boolean(reverseExplicit) ||
          (from === 'MI20' && to !== 'MI01') ||
          (to === 'MI20' && from !== 'MI01'),
        nonSymmetricConfirmed: !reverseIsTransversal || from !== to,
        description: trContract.description,
      },
    };
  }

  // §10.1 Candidate neighborhood: declared neighbor without instantiated directed contract (not auto-executable!)
  const isCandidateNeighbor = Boolean(MATRIX_NEIGHBORHOOD_MAP.get(from)?.has(to));
  if (isCandidateNeighbor) {
    return {
      contract: null,
      gridCell: {
        from,
        to,
        status: 'CANDIDATE_NEIGHBORHOOD',
        executable: false,
        isDiagonal: false,
        diagonalIsIdentity: false,
        contractId: null,
        route: null,
        operatorType: 'UNCONTRACTED',
        reverseExists: Boolean(reverseExplicit),
        nonSymmetricConfirmed: true,
        description: `Vizinhança candidata (§10.1) ${from} → ${to} sem contrato dirigido instanciado; execução automática bloqueada (§10.3).`,
      },
    };
  }

  return {
    contract: null,
    gridCell: {
      from,
      to,
      status: 'FORBIDDEN_UNCONTRACTED',
      executable: false,
      isDiagonal: false,
      diagonalIsIdentity: false,
      contractId: null,
      route: null,
      operatorType: 'UNCONTRACTED',
      reverseExists: Boolean(reverseExplicit),
      nonSymmetricConfirmed: true,
      description: `Par ${from} → ${to} sem contrato dirigido nem vizinhança §10.1; cruzamento direto proibido.`,
    },
  };
}

/**
 * Inspects whether a contracted multi-hop directed chain exists from `from` to `to`
 * using ONLY explicit directed contracts in INTERFACE_CONTRACTS_K (never creating a direct contract — T16).
 */
export function findContractedChain(
  from: MatrixId,
  to: MatrixId,
  maxHops = 3,
): {
  found: boolean;
  path: MatrixId[];
  contractIds: string[];
  isIndirectChain: true;
  createsDirectContract: false;
} {
  if (from === to || maxHops < 2) {
    return { found: false, path: [], contractIds: [], isIndirectChain: true, createsDirectContract: false };
  }
  const adj = new Map<MatrixId, Array<{ to: MatrixId; contractId: string }>>();
  for (const c of INTERFACE_CONTRACTS_K) {
    if (!isValidMatrixId(c.from) || !isValidMatrixId(c.to) || c.from === c.to) continue;
    const list = adj.get(c.from) ?? [];
    list.push({ to: c.to, contractId: c.id });
    adj.set(c.from, list);
  }

  const queue: Array<{ node: MatrixId; path: MatrixId[]; contractIds: string[] }> = [
    { node: from, path: [from], contractIds: [] },
  ];
  const visited = new Set<string>([`${from}:0`]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const hops = current.contractIds.length;
    if (hops >= maxHops) continue;
    for (const edge of adj.get(current.node) ?? []) {
      if (current.path.includes(edge.to)) continue;
      const nextPath = [...current.path, edge.to];
      const nextContracts = [...current.contractIds, edge.contractId];
      if (edge.to === to && nextContracts.length >= 2) {
        return {
          found: true,
          path: nextPath,
          contractIds: nextContracts,
          isIndirectChain: true,
          createsDirectContract: false,
        };
      }
      const stateKey = `${edge.to}:${nextContracts.length}`;
      if (!visited.has(stateKey)) {
        visited.add(stateKey);
        queue.push({ node: edge.to, path: nextPath, contractIds: nextContracts });
      }
    }
  }

  return { found: false, path: [], contractIds: [], isIndirectChain: true, createsDirectContract: false };
}

/**
 * Builds the complete 20×20 directed Metamatrix K (400 cells, diagonal ≠ I).
 */
export function buildMetamatrixGrid20x20(): MetamatrixGrid20x20 {
  const cells: MetamatrixGridCell[] = [];
  let contractedCount = 0;
  let transversalContractedCount = 0;
  let candidateNeighborhoodCount = 0;
  let forbiddenUncontractedCount = 0;
  let asymmetricContractedPairsCount = 0;

  for (const from of MATRIX_IDS) {
    for (const to of MATRIX_IDS) {
      const { gridCell } = resolveMetamatrixCell(from, to);
      cells.push(gridCell);
      if (gridCell.status === 'CONTRACTED') {
        contractedCount += 1;
        if (gridCell.nonSymmetricConfirmed) {
          asymmetricContractedPairsCount += 1;
        }
      } else if (gridCell.status === 'TRANSVERSAL_CONTRACTED') {
        transversalContractedCount += 1;
      } else if (gridCell.status === 'CANDIDATE_NEIGHBORHOOD') {
        candidateNeighborhoodCount += 1;
      } else if (gridCell.status === 'FORBIDDEN_UNCONTRACTED') {
        forbiddenUncontractedCount += 1;
      }
    }
  }

  return {
    dimension: 20,
    totalCells: 400,
    diagonalCount: 20,
    diagonalIsIdentity: false,
    contractedCount,
    transversalContractedCount,
    candidateNeighborhoodCount,
    forbiddenUncontractedCount,
    asymmetricContractedPairsCount,
    cells,
  };
}

/**
 * Validates conservative bridge-table weights W_ji for N:N crossings (MISUS_Protocolo_Geral line 433):
 * Every weight must be finite >= 0 and Σ_j W_ji = 1 (±1e-6) for every overlapping source key i.
 */
export function validateConservativeBridgeWeights(
  bridgeWeights: BridgeWeightEntry[] | undefined,
  overlappingKeys: string[],
): { valid: boolean; reason: string } {
  if (!Array.isArray(bridgeWeights) || bridgeWeights.length === 0) {
    return { valid: false, reason: 'Tabela-ponte conservativa ausente.' };
  }
  const sumsBySource = new Map<string, number>();
  for (const entry of bridgeWeights) {
    if (!entry.fromKey || !entry.toKey) {
      return { valid: false, reason: 'Entrada de tabela-ponte sem fromKey ou toKey.' };
    }
    if (!Number.isFinite(entry.weight) || entry.weight < 0) {
      return {
        valid: false,
        reason: `Peso inválido (${entry.weight}) na ponte ${entry.fromKey}→${entry.toKey}: exigido w >= 0 finito.`,
      };
    }
    sumsBySource.set(entry.fromKey, (sumsBySource.get(entry.fromKey) ?? 0) + entry.weight);
  }
  for (const key of overlappingKeys) {
    const sum = sumsBySource.get(key);
    if (sum === undefined) {
      return { valid: false, reason: `Chave de origem '${key}' sem pesos conservativos na tabela-ponte.` };
    }
    if (Math.abs(sum - 1) > 1e-6) {
      return {
        valid: false,
        reason: `Tabela-ponte não conservativa para '${key}': Σ_j W_ji = ${sum.toFixed(6)} ≠ 1.`,
      };
    }
  }
  return {
    valid: true,
    reason: `Tabela-ponte conservativa validada (Σ_j W_ji = 1) para ${overlappingKeys.length} chave(s).`,
  };
}

export interface DirectedCrossingInput {
  fromMatrix: string;
  toMatrix: string;
  leftKeys?: string[];
  rightKeys?: string[];
  leftCells?: MISUSDataCell[];
  rightCells?: MISUSDataCell[];
  periodFrom?: string;
  periodTo?: string;
  territoryFrom?: string;
  territoryTo?: string;
  unitFrom?: string;
  unitTo?: string;
  currencyFrom?: string;
  currencyTo?: string;
  priceBaseYearFrom?: number;
  priceBaseYearTo?: number;
  universeFrom?: string;
  universeTo?: string;
  bridgeWeights?: BridgeWeightEntry[];
  allowPeriodBridge?: boolean;
  allowTerritoryBridge?: boolean;
  allowGrainAggregation?: boolean;
  grainBridgeDocumented?: string;
  strictFactualMode?: boolean;
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean;
  verifySyntheticCell?: (cell: MISUSDataCell) => boolean;
}

type UnitFamily =
  | 'MONETARY'
  | 'MONETARY_PER_UNIT'
  | 'TIME'
  | 'RATIO_OR_PCT'
  | 'COUNT'
  | 'OTHER';

function classifyUnitFamily(rawUnit: string): UnitFamily {
  const u = rawUnit.trim().toLowerCase();
  if (/r\$\s*\/|brl\s*\/|reais\s*\//.test(u)) return 'MONETARY_PER_UNIT';
  if (/^(r\$|brl|reais|r\$\s*mil|r\$\s*milh)/.test(u) || u === 'r$') return 'MONETARY';
  if (/(dia|dias|hora|horas|m[eê]s|meses|ano|anos|minuto|minutos)/.test(u)) return 'TIME';
  if (/(%|pct|percent|taxa|propor|\/\s*100|\/\s*1\.?000|por\s+100)/.test(u)) return 'RATIO_OR_PCT';
  if (/(hab|pessoa|leito|unidade|caso|fte|procedimento|equipe|vaga|item|itens|atendimento|[óo]bito|usu[áa]rio|paciente|exame|consulta)/.test(u)) {
    return 'COUNT';
  }
  return 'OTHER';
}

/**
 * Dimensional signature compatibility check for K06 (T13):
 * - ARITHMETIC_COMPOSE (e.g. quantity × unit_cost) accepts COUNT × MONETARY_PER_UNIT -> MONETARY
 *   and TIME × MONETARY_PER_UNIT -> MONETARY, while rejecting nonsensical TIME + MONETARY.
 * - CONSERVATION_CHECK / MI14->MI15 / MI13->MI14 / MI13->MI16 require compatible dimensional families.
 */
export function evaluateUnitCompatibility(params: {
  uFrom?: string;
  uTo?: string;
  operatorType?: InterfaceContract['operatorType'];
  fromMatrix: string;
  toMatrix: string;
  hasMaterialQuantitativeCells: boolean;
  strictFactual: boolean;
}): {
  applicable: boolean;
  pass: 0 | 1;
  reasonCode: CompatReasonCode;
  witness: string;
} {
  const uFrom = params.uFrom?.trim() || '';
  const uTo = params.uTo?.trim() || '';
  const strictUnitCrossing =
    params.operatorType === 'CONSERVATION_CHECK' ||
    (params.fromMatrix === 'MI14' && params.toMatrix === 'MI15') ||
    (params.fromMatrix === 'MI13' && params.toMatrix === 'MI14') ||
    (params.fromMatrix === 'MI13' && params.toMatrix === 'MI16');
  const arithmeticCrossing = params.operatorType === 'ARITHMETIC_COMPOSE';

  if (params.strictFactual && params.hasMaterialQuantitativeCells && (strictUnitCrossing || arithmeticCrossing)) {
    if (!uFrom || !uTo) {
      return {
        applicable: true,
        pass: 0,
        reasonCode: 'K06_UNIT_MISSING',
        witness: `Unidade de medida ausente em cruzamento quantitativo ${params.fromMatrix}→${params.toMatrix} (origem='${uFrom || 'AUSENTE'}', destino='${uTo || 'AUSENTE'}').`,
      };
    }
  }

  if (!uFrom || !uTo) {
    return {
      applicable: false,
      pass: 1,
      reasonCode: 'OK',
      witness: 'Unidades não divergentes ou não exigidas neste exercício algébrico.',
    };
  }

  const famFrom = classifyUnitFamily(uFrom);
  const famTo = classifyUnitFamily(uTo);

  if (uFrom.toLowerCase() === uTo.toLowerCase() || (famFrom === famTo && famFrom !== 'OTHER')) {
    return {
      applicable: strictUnitCrossing || arithmeticCrossing || true,
      pass: 1,
      reasonCode: 'OK',
      witness: `Assinatura dimensional compatível (${uFrom} ↔ ${uTo}).`,
    };
  }

  if (arithmeticCrossing) {
    const validProduct =
      (famFrom === 'COUNT' && (famTo === 'MONETARY_PER_UNIT' || famTo === 'MONETARY')) ||
      (famFrom === 'TIME' && famTo === 'MONETARY_PER_UNIT') ||
      (famFrom === 'MONETARY_PER_UNIT' && (famTo === 'COUNT' || famTo === 'TIME' || famTo === 'MONETARY')) ||
      (famFrom === 'COUNT' && famTo === 'RATIO_OR_PCT') ||
      (famFrom === 'RATIO_OR_PCT' && (famTo === 'COUNT' || famTo === 'MONETARY'));
    if (validProduct) {
      return {
        applicable: true,
        pass: 1,
        reasonCode: 'OK',
        witness: `Composição dimensional aritmética válida (${uFrom} × ${uTo}) no operador ${params.operatorType}.`,
      };
    }
    return {
      applicable: true,
      pass: 0,
      reasonCode: 'K06_UNIT_INCOMPATIBLE',
      witness: `Assinatura dimensional incompatível em ${params.fromMatrix}→${params.toMatrix}: '${uFrom}' (${famFrom}) × '${uTo}' (${famTo}).`,
    };
  }

  if (strictUnitCrossing) {
    return {
      applicable: true,
      pass: 0,
      reasonCode: 'K06_UNIT_INCOMPATIBLE',
      witness: `Unidades incompatíveis no cruzamento ${params.fromMatrix}→${params.toMatrix}: '${uFrom}' ≠ '${uTo}'.`,
    };
  }

  // Relational joins across different matrices (e.g. MI07 dias vs MI10 %, MI08 leitos vs MI09 FTE) are relationally valid when units are explicit
  return {
    applicable: true,
    pass: 1,
    reasonCode: 'OK',
    witness: `Unidades explícitas preservadas sem soma heterogênea (${uFrom} ↔ ${uTo}).`,
  };
}

function hasVerifiedScopeBinding(
  cell: MISUSDataCell,
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean,
): boolean {
  const sb = cell.scopeBinding;
  if (!sb) return false;
  if (
    typeof sb.territoryId !== 'string' ||
    sb.territoryId.trim().length === 0 ||
    typeof sb.period !== 'string' ||
    sb.period.trim().length === 0 ||
    typeof sb.grain !== 'string' ||
    sb.grain.trim().length === 0 ||
    typeof sb.receiptRef !== 'string' ||
    sb.receiptRef.trim().length < 8
  ) {
    return false;
  }
  if (verifyScopeReceipt && !verifyScopeReceipt(cell)) {
    return false;
  }
  return true;
}

function hasVerifiedSyntheticSpecMeta(
  cell: MISUSDataCell,
  strictFactual: boolean,
  verifySyntheticCell?: (cell: MISUSDataCell) => boolean,
): boolean {
  if (cell.data_nature !== 'SINTÉTICO') return false;
  if (cell.observation_mask !== 0) return false;
  const m = cell.syntheticSpecMeta;
  if (!m) return false;
  if (
    typeof m.spec_key !== 'string' ||
    m.spec_key.trim().length === 0 ||
    typeof m.territory_id !== 'string' ||
    m.territory_id.trim().length === 0 ||
    typeof m.reference_period !== 'string' ||
    m.reference_period.trim().length === 0 ||
    typeof m.grain !== 'string' ||
    m.grain.trim().length === 0 ||
    typeof m.stratum_id !== 'string' ||
    m.stratum_id.trim().length === 0 ||
    typeof m.measure_definition_version !== 'string' ||
    m.measure_definition_version.trim().length === 0
  ) {
    return false;
  }
  if (cell.entity_id !== m.territory_id || cell.period !== m.reference_period || cell.stratum !== m.stratum_id) {
    return false;
  }
  if (!Array.isArray(cell.lineage_ids) || !cell.lineage_ids.includes(m.spec_key)) {
    return false;
  }
  if (!cell.provenance?.syntheticRunId || !cell.provenance?.syntheticSpecSha256) {
    return false;
  }
  if (strictFactual) {
    const check = verifySyntheticCell ?? verifySyntheticCellExecution;
    if (!check(cell)) {
      return false;
    }
  }
  return true;
}

/**
 * Extracts a canonical relational row key from a cell NEVER falling back to cell_id (P05 / P07.2 / WV19).
 * - REAL cells derive key strictly from verified `scopeBinding`.
 * - SINTÉTICO cells derive key strictly from verified `syntheticSpecMeta` / `RequiredCellSpec` lineage (never forging `scopeBinding`).
 * - Both origins produce the exact same canonical key shape: `${territoryId}::${period}::${grain}::${stratum}`.
 */
export function extractRelationalKeyFromCell(
  cell: MISUSDataCell,
  strictFactualMode: boolean,
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean,
  verifySyntheticCell?: (cell: MISUSDataCell) => boolean,
): string {
  const effectiveReceiptVerifier =
    verifyScopeReceipt ??
    (strictFactualMode
      ? (c: MISUSDataCell) => Boolean(c.scopeBinding && serverScopeReceiptVerifier(c.scopeBinding, c))
      : undefined);

  if (cell.data_nature === 'REAL') {
    if (strictFactualMode) {
      if (!hasVerifiedScopeBinding(cell, effectiveReceiptVerifier)) {
        return '';
      }
      const sb = cell.scopeBinding!;
      return `${sb.territoryId.trim()}::${sb.period.trim()}::${sb.grain.trim()}::${(cell.stratum || 'GERAL').trim()}`;
    }
    if (cell.scopeBinding && cell.scopeBinding.territoryId && cell.scopeBinding.period && cell.scopeBinding.grain) {
      return `${cell.scopeBinding.territoryId.trim()}::${cell.scopeBinding.period.trim()}::${cell.scopeBinding.grain.trim()}::${(cell.stratum || 'GERAL').trim()}`;
    }
    const explicitEntity = (cell.entity_id || '').trim();
    if (explicitEntity.length > 0 && explicitEntity !== cell.cell_id) {
      return explicitEntity;
    }
    return '';
  }

  if (cell.data_nature === 'SINTÉTICO') {
    if (hasVerifiedSyntheticSpecMeta(cell, strictFactualMode, verifySyntheticCell)) {
      const m = cell.syntheticSpecMeta!;
      return `${m.territory_id.trim()}::${m.reference_period.trim()}::${m.grain.trim()}::${m.stratum_id.trim()}`;
    }
    if (strictFactualMode) {
      return '';
    }
    const explicitEntity = (cell.entity_id || '').trim();
    if (explicitEntity.length > 0 && explicitEntity !== cell.cell_id) {
      return explicitEntity;
    }
    return '';
  }

  if (cell.scopeBinding && cell.scopeBinding.territoryId && cell.scopeBinding.period && cell.scopeBinding.grain) {
    if (strictFactualMode && !hasVerifiedScopeBinding(cell, effectiveReceiptVerifier)) {
      return '';
    }
    return `${cell.scopeBinding.territoryId.trim()}::${cell.scopeBinding.period.trim()}::${cell.scopeBinding.grain.trim()}::${(cell.stratum || 'GERAL').trim()}`;
  }
  if (!strictFactualMode) {
    const explicitEntity = (cell.entity_id || '').trim();
    if (explicitEntity.length > 0 && explicitEntity !== cell.cell_id) {
      return explicitEntity;
    }
  }
  return '';
}

function deriveRelationalKeysFromCells(
  cells: MISUSDataCell[] | undefined,
  strictFactualMode: boolean,
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean,
  verifySyntheticCell?: (cell: MISUSDataCell) => boolean,
): string[] {
  if (!Array.isArray(cells) || cells.length === 0) return [];
  const seenVarKey = new Set<string>();
  const distinctWideRowKeys = new Set<string>();
  const extraFanoutKeys: string[] = [];

  for (const c of cells) {
    const key = extractRelationalKeyFromCell(c, strictFactualMode, verifyScopeReceipt, verifySyntheticCell);
    if (!key) continue;
    const varId = (c.variable_id || 'VAR').trim();
    const vk = `${varId}::${key}`;
    if (seenVarKey.has(vk)) {
      extraFanoutKeys.push(key);
    } else {
      seenVarKey.add(vk);
      distinctWideRowKeys.add(key);
    }
  }

  return [...Array.from(distinctWideRowKeys), ...extraFanoutKeys];
}

function extractDistinctMetaSet(
  cells: MISUSDataCell[] | undefined,
  field: 'period' | 'territory' | 'unit' | 'grain',
): string[] {
  if (!Array.isArray(cells) || cells.length === 0) return [];
  return Array.from(
    new Set(
      cells
        .map((c) => {
          if (field === 'territory') {
            return c.scopeBinding?.territoryId ?? c.syntheticSpecMeta?.territory_id ?? c.territory;
          }
          if (field === 'period') {
            return c.scopeBinding?.period ?? c.syntheticSpecMeta?.reference_period ?? c.period;
          }
          if (field === 'grain') {
            return c.scopeBinding?.grain ?? c.syntheticSpecMeta?.grain;
          }
          return c.unit;
        })
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0),
    ),
  ).sort();
}

function inferDistinctMeta(cells: MISUSDataCell[] | undefined, field: 'period' | 'territory' | 'unit'): string | undefined {
  const vals = extractDistinctMetaSet(cells, field);
  return vals.length === 1 ? vals[0] : vals.length > 1 ? vals.join('|') : undefined;
}

function inferDistinctGrain(cells: MISUSDataCell[] | undefined): string | undefined {
  const vals = extractDistinctMetaSet(cells, 'grain');
  return vals.length === 1 ? vals[0] : vals.length > 1 ? vals.join('|') : undefined;
}

function makeNaFactor(
  factorId: CompatFactorId,
  name: string,
  applicabilityReason: string,
  reasonCode: CompatReasonCode,
  witness: string,
): CompatFactorResult {
  return {
    factorId,
    name,
    pass: 1,
    applicable: false,
    evaluationState: 'NA_VERIFIED',
    applicabilityReason,
    reasonCode,
    witness,
  };
}

function buildCellValidationIssue(
  cell: MISUSDataCell,
  expectedMatrix: string,
  duplicateIdSet: Set<string>,
  strictFactual: boolean,
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean,
  verifySyntheticCell?: (cell: MISUSDataCell) => boolean,
): { reasonCode: CompatReasonCode; reason: string } | null {
  if (duplicateIdSet.has(cell.cell_id)) {
    return { reasonCode: 'K03_DUPLICATE_KEY_CONFLICT', reason: `cell_id duplicado (${cell.cell_id})` };
  }
  if (cell.matrix_id !== expectedMatrix) {
    return {
      reasonCode: 'K08_EPISTEMIC_INADMISSIBLE',
      reason: `matrix_id divergente (${cell.matrix_id} ≠ ${expectedMatrix})`,
    };
  }
  if (cell.revoked) {
    return { reasonCode: 'K08_REVOKED_OR_INVALID_CELL', reason: `célula revogada (${cell.cell_id})` };
  }
  if (cell.admissibility_mask === 0) {
    return { reasonCode: 'K08_EPISTEMIC_INADMISSIBLE', reason: `célula inadmissível (${cell.cell_id})` };
  }
  if (
    cell.value_defined_mask === 0 ||
    cell.value === null ||
    (typeof cell.value === 'number' && !Number.isFinite(cell.value))
  ) {
    return { reasonCode: 'K08_EPISTEMIC_INADMISSIBLE', reason: `célula indefinida/nula (${cell.cell_id})` };
  }
  if (strictFactual && cell.data_nature === 'REAL' && !hasVerifiedScopeBinding(cell, verifyScopeReceipt)) {
    return {
      reasonCode: 'K08_SCOPE_UNVERIFIED',
      reason: `REAL sem scopeBinding/recibo verificado (${cell.cell_id})`,
    };
  }
  if (
    strictFactual &&
    cell.data_nature === 'SINTÉTICO' &&
    !hasVerifiedSyntheticSpecMeta(cell, strictFactual, verifySyntheticCell)
  ) {
    return {
      reasonCode: 'K08_SYNTHETIC_UNVERIFIED',
      reason: `SINTÉTICO sem execução sintética verificada (${cell.cell_id})`,
    };
  }
  return null;
}

/**
 * Evaluates full factorized Compat_r(a, b) = ∧_{k ∈ J_r} pass_k(a, b) and executes a directed crossing K(from -> to).
 * Operator-aware, short-circuiting on K01, and partition-preserving on valid subsets.
 */
export function executeDirectedCrossing(params: DirectedCrossingInput): MetamatrixCrossingResult {
  const blockers: string[] = [];
  const factors: CompatFactorResult[] = [];
  const strictFactual = Boolean(params.strictFactualMode);
  const effectiveReceiptVerifier =
    params.verifyScopeReceipt ??
    (strictFactual
      ? (cell: MISUSDataCell) => Boolean(cell.scopeBinding && serverScopeReceiptVerifier(cell.scopeBinding, cell))
      : undefined);

  const fromValid = isValidMatrixId(params.fromMatrix);
  const toValid = isValidMatrixId(params.toMatrix);

  const resolved =
    fromValid && toValid ? resolveMetamatrixCell(params.fromMatrix as MatrixId, params.toMatrix as MatrixId) : null;
  const contract = resolved?.contract ?? null;
  const gridCell = resolved?.gridCell ?? null;

  const matchingHyperedges = HYPEREDGES_H.filter(
    (h) => h.matrices.includes(params.fromMatrix) && h.matrices.includes(params.toMatrix),
  );

  // Factor K01: Valid matrix IDs & executable directed contract in 20×20 K
  const k01Pass: 0 | 1 = fromValid && toValid && Boolean(gridCell?.executable && contract) ? 1 : 0;
  const k01ReasonCode: CompatReasonCode =
    k01Pass === 1
      ? 'OK'
      : gridCell?.status === 'CANDIDATE_NEIGHBORHOOD'
        ? 'K01_CANDIDATE_NOT_ACTIVE'
        : 'K01_NOT_CONTRACTED';
  const k01Witness = !fromValid || !toValid
    ? `Matriz fora do catálogo MI01–MI20 (origem='${params.fromMatrix}', destino='${params.toMatrix}').`
    : k01Pass === 1
      ? `Contrato dirigido executável ${contract!.id} (${gridCell!.status}, operador=${contract!.operatorType}).`
      : `Sem contrato dirigido executável para ${params.fromMatrix} → ${params.toMatrix} (${gridCell?.status ?? 'INVÁLIDO'}).`;
  factors.push({
    factorId: 'K01_DIRECTED_CONTRACT',
    name: 'Contrato dirigido executável em K (20×20)',
    pass: k01Pass,
    applicable: true,
    evaluationState: k01Pass === 1 ? 'TRUE' : 'FALSE',
    reasonCode: k01ReasonCode,
    witness: k01Witness,
  });

  // SHORT-CIRCUIT ON K01 FAILURE (T17 / T29): NEVER emit bogus downstream K02–K08 failures!
  if (k01Pass === 0) {
    blockers.push(k01Witness);
    const naMsg = 'Não aplicável: relação sem contrato dirigido executável em K (K01).';
    factors.push(
      makeNaFactor('K02_KEYS_EXPLICIT', 'Chaves explícitas fornecidas (NC07/P07)', 'K01_NOT_CONTRACTED', 'NA_K01_NOT_CONTRACTED', naMsg),
      makeNaFactor('K03_CARDINALITY_VALID', 'Cardinalidade de junção e guarda N:N (MP09)', 'K01_NOT_CONTRACTED', 'NA_K01_NOT_CONTRACTED', naMsg),
      makeNaFactor('K04_PERIOD_ALIGNED', 'Alinhamento de competência/período', 'K01_NOT_CONTRACTED', 'NA_K01_NOT_CONTRACTED', naMsg),
      makeNaFactor('K05_TERRITORY_ALIGNED', 'Alinhamento territorial / versão IBGE', 'K01_NOT_CONTRACTED', 'NA_K01_NOT_CONTRACTED', naMsg),
      makeNaFactor('K06_UNIT_COMPATIBLE', 'Compatibilidade dimensional, moeda e ano-base', 'K01_NOT_CONTRACTED', 'NA_K01_NOT_CONTRACTED', naMsg),
      makeNaFactor('K07_UNIVERSE_GRANULARITY', 'Compatibilidade de universo e granularidade', 'K01_NOT_CONTRACTED', 'NA_K01_NOT_CONTRACTED', naMsg),
      makeNaFactor('K08_EPISTEMIC_ADMISSIBILITY', 'Admissibilidade epistêmica, máscaras e ausência de revogação F23', 'K01_NOT_CONTRACTED', 'NA_K01_NOT_CONTRACTED', naMsg),
    );
    const compatR: CompatREvaluationResult = {
      compatValue: 0,
      status: 'FAIL',
      factors,
      failedFactors: ['K01_DIRECTED_CONTRACT'],
      pureJoinPairsJ: 0,
      compatibleJoinPairsJr: 0,
      bridgeTableValidated: false,
      blockers,
      reasonCode: k01ReasonCode,
    };
    return {
      fromMatrix: params.fromMatrix,
      toMatrix: params.toMatrix,
      contractFound: false,
      contract: null,
      gridCell,
      symmetryCheck: {
        isDiagonal: params.fromMatrix === params.toMatrix,
        diagonalIsIdentity: false,
        reverseContractExists: Boolean(gridCell?.reverseExists),
        nonSymmetricConfirmed: Boolean(gridCell?.nonSymmetricConfirmed),
      },
      hyperedges: matchingHyperedges,
      compatR,
      compatResult: `BLOQUEADO (Compat_r = 0: K01_DIRECTED_CONTRACT)`,
      status: 'FAIL',
      blockers,
      joinAnalysis: null,
      operatorDispatched: 'UNCONTRACTED_STOP',
      partialExecution: false,
      reasonCode: k01ReasonCode,
    };
  }

  const leftList = params.leftCells ?? [];
  const rightList = params.rightCells ?? [];

  // OPERATOR DISPATCH A: Semantic Dictionary Governance MI01 -> MI_j (T14)
  if (params.fromMatrix === 'MI01' && params.toMatrix !== 'MI01') {
    const naSemantic = 'Operador semântico transversal (MI01): valida dicionário, unidades e versões sem exigir junção territorial com linhas em MI01.';
    factors.push(
      makeNaFactor('K02_KEYS_EXPLICIT', 'Chaves relacionais territoriais', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naSemantic),
      makeNaFactor('K03_CARDINALITY_VALID', 'Cardinalidade de junção relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naSemantic),
      makeNaFactor('K04_PERIOD_ALIGNED', 'Alinhamento de período relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naSemantic),
      makeNaFactor('K05_TERRITORY_ALIGNED', 'Alinhamento territorial relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naSemantic),
    );

    const targetQuantCells = rightList.filter((c) => typeof c.value === 'number');
    const missingUnitCells = targetQuantCells.filter((c) => !c.unit || c.unit.trim().length === 0);
    const k06Pass: 0 | 1 = missingUnitCells.length === 0 ? 1 : 0;
    const k06Witness =
      rightList.length === 0
        ? `Contrato semântico de ${params.toMatrix} catalogado em MI01 (sem células numéricas para validar unidade).`
        : k06Pass === 1
          ? `Todas as ${targetQuantCells.length} célula(s) quantitativa(s) de ${params.toMatrix} possuem unidade declarada conforme MI01.`
          : `${missingUnitCells.length} célula(s) em ${params.toMatrix} sem unidade declarada no dicionário MI01.`;
    factors.push({
      factorId: 'K06_UNIT_COMPATIBLE',
      name: 'Validação de unidade e domínio no dicionário MI01',
      pass: k06Pass,
      applicable: targetQuantCells.length > 0,
      evaluationState: targetQuantCells.length === 0 ? 'NA_VERIFIED' : k06Pass === 1 ? 'TRUE' : 'FALSE',
      applicabilityReason: targetQuantCells.length === 0 ? 'NO_TARGET_QUANT_CELLS' : null,
      reasonCode: k06Pass === 1 ? 'OK' : 'K06_UNIT_MISSING',
      witness: k06Witness,
    });
    if (k06Pass === 0) blockers.push(k06Witness);

    factors.push(
      makeNaFactor('K07_UNIVERSE_GRANULARITY', 'Granularidade de junção relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naSemantic),
    );

    const dupRightIds = new Set<string>();
    const seenIds = new Set<string>();
    for (const c of rightList) {
      if (seenIds.has(c.cell_id)) dupRightIds.add(c.cell_id);
      seenIds.add(c.cell_id);
    }
    const semIssues: string[] = [];
    for (const c of rightList) {
      if (!c.variable_id || !c.variable_name) {
        semIssues.push(`célula ${c.cell_id} sem definição semântica de variável`);
      }
      const iss = buildCellValidationIssue(
        c,
        params.toMatrix,
        dupRightIds,
        strictFactual,
        effectiveReceiptVerifier,
        params.verifySyntheticCell,
      );
      if (iss) semIssues.push(iss.reason);
    }

    const k08Pass: 0 | 1 = semIssues.length === 0 ? 1 : 0;
    const k08Witness =
      rightList.length === 0
        ? `Dicionário semântico MI01 → ${params.toMatrix} verificado no catálogo (0 células em ${params.toMatrix}).`
        : k08Pass === 1
          ? `${rightList.length} célula(s) de ${params.toMatrix} conformes ao contrato semântico MI01 e admissíveis.`
          : `Inconsistência semântica/epistêmica em ${params.toMatrix}: ${semIssues.join('; ')}.`;
    factors.push({
      factorId: 'K08_EPISTEMIC_ADMISSIBILITY',
      name: 'Conformidade semântica, versão e admissibilidade epistêmica',
      pass: k08Pass,
      applicable: true,
      evaluationState: k08Pass === 1 ? 'TRUE' : 'FALSE',
      reasonCode: k08Pass === 1 ? 'OK' : 'SEMANTIC_CONTRACT_INCOMPLETE',
      witness: k08Witness,
    });
    if (k08Pass === 0) blockers.push(k08Witness);

    const failedFactors = factors.filter((f) => f.pass === 0).map((f) => f.factorId);
    const compatValue: 0 | 1 = failedFactors.length === 0 ? 1 : 0;
    const status: OperationalStatus = compatValue === 1 ? 'PASS' : 'FAIL';
    const reasonCode: CompatReasonCode =
      compatValue === 1 ? 'OK' : k06Pass === 0 ? 'K06_UNIT_MISSING' : 'SEMANTIC_CONTRACT_INCOMPLETE';

    return {
      fromMatrix: params.fromMatrix,
      toMatrix: params.toMatrix,
      contractFound: true,
      contract,
      gridCell,
      symmetryCheck: {
        isDiagonal: false,
        diagonalIsIdentity: false,
        reverseContractExists: Boolean(gridCell?.reverseExists),
        nonSymmetricConfirmed: Boolean(gridCell?.nonSymmetricConfirmed),
      },
      hyperedges: matchingHyperedges,
      compatR: {
        compatValue,
        status,
        factors,
        failedFactors,
        pureJoinPairsJ: 0,
        compatibleJoinPairsJr: 0,
        bridgeTableValidated: false,
        blockers,
        reasonCode,
      },
      compatResult:
        compatValue === 1
          ? 'COMPATÍVEL (Governança Semântica MI01 verificada)'
          : `BLOQUEADO (Governança Semântica MI01: ${failedFactors.join(', ')})`,
      status,
      blockers,
      joinAnalysis: null,
      operatorDispatched: 'SEMANTIC_DICTIONARY',
      partialExecution: false,
      reasonCode,
    };
  }

  // OPERATOR DISPATCH B: Provenance & F23 Governance MI_i -> MI20 and MI20 -> MI_j (T15, T20)
  if ((params.fromMatrix === 'MI20' || params.toMatrix === 'MI20') && params.fromMatrix !== params.toMatrix) {
    const auditedMatrix = params.fromMatrix === 'MI20' ? params.toMatrix : params.fromMatrix;
    const auditedCells = params.fromMatrix === 'MI20' ? rightList : leftList;
    const naProv = 'Operador de governança e proveniência (MI20): audita recibos, linhagem e revogação F23 sem exigir junção territorial com linhas numéricas em MI20.';
    factors.push(
      makeNaFactor('K02_KEYS_EXPLICIT', 'Chaves relacionais territoriais', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naProv),
      makeNaFactor('K03_CARDINALITY_VALID', 'Cardinalidade de junção relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naProv),
      makeNaFactor('K04_PERIOD_ALIGNED', 'Alinhamento de período relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naProv),
      makeNaFactor('K05_TERRITORY_ALIGNED', 'Alinhamento territorial relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naProv),
      makeNaFactor('K06_UNIT_COMPATIBLE', 'Compatibilidade dimensional numérica', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naProv),
      makeNaFactor('K07_UNIVERSE_GRANULARITY', 'Granularidade de junção relacional', 'NA_OPERATOR_NON_RELATIONAL', 'NA_OPERATOR_NON_RELATIONAL', naProv),
    );

    if (auditedCells.length === 0) {
      const gapMsg = `Nenhum artefato materializado em ${auditedMatrix} para auditoria de proveniência/F23 em MI20 (lacuna específica de cobertura, sem bloquear matrizes independentes).`;
      blockers.push(gapMsg);
      factors.push({
        factorId: 'K08_EPISTEMIC_ADMISSIBILITY',
        name: 'Trilha de proveniência, recibos e estado de revogação F23 (MI20)',
        pass: 0,
        applicable: true,
        evaluationState: 'UNKNOWN',
        reasonCode: 'PROVENANCE_GAP',
        witness: gapMsg,
      });
      return {
        fromMatrix: params.fromMatrix,
        toMatrix: params.toMatrix,
        contractFound: true,
        contract,
        gridCell,
        symmetryCheck: {
          isDiagonal: false,
          diagonalIsIdentity: false,
          reverseContractExists: Boolean(gridCell?.reverseExists),
          nonSymmetricConfirmed: Boolean(gridCell?.nonSymmetricConfirmed),
        },
        hyperedges: matchingHyperedges,
        compatR: {
          compatValue: 0,
          status: 'INSUFFICIENT',
          factors,
          failedFactors: ['K08_EPISTEMIC_ADMISSIBILITY'],
          pureJoinPairsJ: 0,
          compatibleJoinPairsJr: 0,
          bridgeTableValidated: false,
          blockers,
          reasonCode: 'PROVENANCE_GAP',
        },
        compatResult: 'INSUFICIENTE (Sem artefatos materializados para auditoria MI20)',
        status: 'INSUFFICIENT',
        blockers,
        joinAnalysis: null,
        operatorDispatched: 'PROVENANCE_GOVERNANCE',
        partialExecution: false,
        reasonCode: 'PROVENANCE_GAP',
      };
    }

    const dupIds = new Set<string>();
    const seen = new Set<string>();
    for (const c of auditedCells) {
      if (seen.has(c.cell_id)) dupIds.add(c.cell_id);
      seen.add(c.cell_id);
    }
    const provIssues: string[] = [];
    for (const c of auditedCells) {
      if (!c.provenance?.id || !c.provenance?.susDisclaimer) {
        provIssues.push(`célula ${c.cell_id} sem trilha de proveniência completa`);
      }
      const iss = buildCellValidationIssue(
        c,
        auditedMatrix,
        dupIds,
        strictFactual,
        effectiveReceiptVerifier,
        params.verifySyntheticCell,
      );
      if (iss) provIssues.push(iss.reason);
    }

    const k08Pass: 0 | 1 = provIssues.length === 0 ? 1 : 0;
    const k08ReasonCode: CompatReasonCode = k08Pass === 1 ? 'OK' : 'K08_REVOKED_OR_INVALID_CELL';
    const k08Witness =
      k08Pass === 1
        ? `Proveniência, recibos e integridade F23 verificados em ${auditedCells.length} artefato(s) de ${auditedMatrix} (sem exigir linhas numéricas em MI20).`
        : `Pendência de proveniência/F23 em ${auditedMatrix}: ${provIssues.join('; ')}.`;
    factors.push({
      factorId: 'K08_EPISTEMIC_ADMISSIBILITY',
      name: 'Trilha de proveniência, recibos e estado de revogação F23 (MI20)',
      pass: k08Pass,
      applicable: true,
      evaluationState: k08Pass === 1 ? 'TRUE' : 'FALSE',
      reasonCode: k08ReasonCode,
      witness: k08Witness,
    });
    if (k08Pass === 0) blockers.push(k08Witness);

    const failedFactors = factors.filter((f) => f.pass === 0).map((f) => f.factorId);
    const compatValue: 0 | 1 = failedFactors.length === 0 ? 1 : 0;
    const status: OperationalStatus = compatValue === 1 ? 'PASS' : 'FAIL';
    return {
      fromMatrix: params.fromMatrix,
      toMatrix: params.toMatrix,
      contractFound: true,
      contract,
      gridCell,
      symmetryCheck: {
        isDiagonal: false,
        diagonalIsIdentity: false,
        reverseContractExists: Boolean(gridCell?.reverseExists),
        nonSymmetricConfirmed: Boolean(gridCell?.nonSymmetricConfirmed),
      },
      hyperedges: matchingHyperedges,
      compatR: {
        compatValue,
        status,
        factors,
        failedFactors,
        pureJoinPairsJ: 0,
        compatibleJoinPairsJr: 0,
        bridgeTableValidated: false,
        blockers,
        reasonCode: k08ReasonCode,
      },
      compatResult:
        compatValue === 1
          ? 'COMPATÍVEL (Auditoria de Proveniência e F23 verificada)'
          : `BLOQUEADO (Proveniência MI20: ${failedFactors.join(', ')})`,
      status,
      blockers,
      joinAnalysis: null,
      operatorDispatched: 'PROVENANCE_GOVERNANCE',
      partialExecution: false,
      reasonCode: k08ReasonCode,
    };
  }

  // OPERATOR DISPATCH C: Relational / Arithmetic / Conservation / Boolean / Self-Transform
  const leftKeys = Array.isArray(params.leftKeys)
    ? params.leftKeys.map((k) => String(k).trim()).filter(Boolean)
    : deriveRelationalKeysFromCells(
        params.leftCells,
        strictFactual,
        effectiveReceiptVerifier,
        params.verifySyntheticCell,
      );
  const rightKeys = Array.isArray(params.rightKeys)
    ? params.rightKeys.map((k) => String(k).trim()).filter(Boolean)
    : deriveRelationalKeysFromCells(
        params.rightCells,
        strictFactual,
        effectiveReceiptVerifier,
        params.verifySyntheticCell,
      );

  // Factor K02: Explicit keys provided with side-specific diagnosis (never blaming both sides when only one is empty)
  const k02Pass: 0 | 1 = leftKeys.length > 0 && rightKeys.length > 0 ? 1 : 0;
  const k02ReasonCode: CompatReasonCode =
    k02Pass === 1
      ? 'OK'
      : leftKeys.length === 0 && rightKeys.length === 0
        ? 'K02_MISSING_BOTH_DATA'
        : leftKeys.length === 0
          ? 'K02_MISSING_LEFT_DATA'
          : 'K02_MISSING_RIGHT_DATA';
  const k02Witness =
    k02Pass === 1
      ? `Chaves relacionais explícitas verificadas: ${params.fromMatrix}=${leftKeys.length}, ${params.toMatrix}=${rightKeys.length}.`
      : k02ReasonCode === 'K02_MISSING_LEFT_DATA'
        ? `Ausência de dados/chaves relacionais verificáveis na origem ${params.fromMatrix} (destino ${params.toMatrix} possui ${rightKeys.length} chave(s)).`
        : k02ReasonCode === 'K02_MISSING_RIGHT_DATA'
          ? `Ausência de dados/chaves relacionais verificáveis no destino ${params.toMatrix} (origem ${params.fromMatrix} possui ${leftKeys.length} chave(s)).`
          : `Ausência de dados/chaves relacionais verificáveis em ${params.fromMatrix} e em ${params.toMatrix} (NC07/P07 fail-closed).`;
  factors.push({
    factorId: 'K02_KEYS_EXPLICIT',
    name: 'Chaves explícitas fornecidas (zero default demo keys / zero fallback cell_id — NC07/P07)',
    pass: k02Pass,
    applicable: true,
    evaluationState: k02Pass === 1 ? 'TRUE' : 'FALSE',
    reasonCode: k02ReasonCode,
    witness: k02Witness,
  });
  if (k02Pass === 0) blockers.push(k02Witness);

  // Relational join analysis & Factor K03: Cardinality & per-partition reconciliation (T10, T11)
  const joinAnalysis: MetamatrixJoinAnalysis =
    k02Pass === 1
      ? analyzeRelationalJoin(leftKeys, rightKeys)
      : {
          cardinality: 'EMPTY',
          manyToManyDetected: false,
          outputRowCount: 0,
          unmatchedLeft: leftKeys.length,
          unmatchedRight: rightKeys.length,
          status: 'FAIL',
          warning: 'Junção não executada: chaves explícitas de origem e/ou destino ausentes (NC07).',
        };

  const leftCountsByKey = new Map<string, number>();
  for (const k of leftKeys) leftCountsByKey.set(k, (leftCountsByKey.get(k) ?? 0) + 1);
  const rightCountsByKey = new Map<string, number>();
  for (const k of rightKeys) rightCountsByKey.set(k, (rightCountsByKey.get(k) ?? 0) + 1);

  const overlappingKeys = Array.from(leftCountsByKey.keys()).filter((k) => rightCountsByKey.has(k));
  const nnKeys = overlappingKeys.filter(
    (k) => (leftCountsByKey.get(k) ?? 0) > 1 && (rightCountsByKey.get(k) ?? 0) > 1,
  );
  const nonNnKeys = overlappingKeys.filter(
    (k) => !((leftCountsByKey.get(k) ?? 0) > 1 && (rightCountsByKey.get(k) ?? 0) > 1),
  );

  let bridgeTableValidated = false;
  let k03Pass: 0 | 1 = 0;
  let k03ReasonCode: CompatReasonCode = 'OK';
  let k03Witness = '';

  if (k02Pass === 0) {
    k03Pass = 0;
    k03ReasonCode = k02ReasonCode;
    k03Witness = 'Cardinalidade não verificável sem chaves explícitas.';
  } else if (joinAnalysis.outputRowCount === 0) {
    k03Pass = 0;
    k03ReasonCode = 'K02_NO_SHARED_KEYS';
    k03Witness = `Interseção vazia entre chaves de ${params.fromMatrix} e ${params.toMatrix} (0 pares compatíveis).`;
  } else if (joinAnalysis.manyToManyDetected) {
    const bridgeCheck = validateConservativeBridgeWeights(params.bridgeWeights, nnKeys.length > 0 ? nnKeys : overlappingKeys);
    bridgeTableValidated = bridgeCheck.valid;
    k03Pass = bridgeCheck.valid ? 1 : 0;
    k03ReasonCode = bridgeCheck.valid
      ? 'OK'
      : params.bridgeWeights && params.bridgeWeights.length > 0
        ? 'K03_BRIDGE_WEIGHTS_INVALID'
        : 'K03_CARDINALITY_NN_WITHOUT_BRIDGE';
    k03Witness = bridgeCheck.valid
      ? `Junção N:N autorizada via tabela-ponte conservativa: ${bridgeCheck.reason}`
      : `${joinAnalysis.warning} ${bridgeCheck.reason}`;
  } else {
    k03Pass = 1;
    k03ReasonCode = 'OK';
    k03Witness = `Cardinalidade ${joinAnalysis.cardinality} admissível (J=${joinAnalysis.outputRowCount} pares).`;
  }

  factors.push({
    factorId: 'K03_CARDINALITY_VALID',
    name: 'Cardinalidade de junção e guarda N:N (MP09)',
    pass: k03Pass,
    applicable: true,
    evaluationState: k03Pass === 1 ? 'TRUE' : 'FALSE',
    reasonCode: k03ReasonCode,
    witness: k03Witness,
  });
  if (k03Pass === 0) blockers.push(k03Witness);

  // Factor K04: Period alignment (supports multi-period partitions intersecting on exact period keys — T18!)
  const pFromSet = params.periodFrom ? [params.periodFrom] : extractDistinctMetaSet(params.leftCells, 'period');
  const pToSet = params.periodTo ? [params.periodTo] : extractDistinctMetaSet(params.rightCells, 'period');
  const pFrom = params.periodFrom ?? inferDistinctMeta(params.leftCells, 'period');
  const pTo = params.periodTo ?? inferDistinctMeta(params.rightCells, 'period');
  const sharedPeriods = pFromSet.filter((p) => pToSet.includes(p));
  const periodAsymmetricMissing = Boolean(pFrom) !== Boolean(pTo);
  const periodBothMissingInFactual = strictFactual && (!pFrom || !pTo);
  const periodApplicable = Boolean((pFrom && pTo) || periodAsymmetricMissing || periodBothMissingInFactual);
  const allowPeriodBridgeEffective = !strictFactual && Boolean(params.allowPeriodBridge);
  const periodsCompatibleByPartition =
    pFromSet.length > 0 &&
    pToSet.length > 0 &&
    (pFrom === pTo || (sharedPeriods.length > 0 && overlappingKeys.length > 0));
  const k04Pass: 0 | 1 =
    periodAsymmetricMissing || periodBothMissingInFactual
      ? 0
      : !periodApplicable || periodsCompatibleByPartition || allowPeriodBridgeEffective
        ? 1
        : 0;
  const k04Witness =
    periodAsymmetricMissing || periodBothMissingInFactual
      ? `Competência/período ausente em um ou ambos os lados do cruzamento (origem='${pFrom ?? 'AUSENTE'}', destino='${pTo ?? 'AUSENTE'}' — D14).`
      : !periodApplicable
        ? 'Período não divergente (exercício algébrico isolado de chaves).'
        : k04Pass === 1
          ? `Períodos compatíveis (${sharedPeriods.length > 0 ? sharedPeriods.join(', ') : `${pFrom} ↔ ${pTo}`}${allowPeriodBridgeEffective && !periodsCompatibleByPartition ? ' via ponte temporal explícita' : ''}).`
          : `Divergência de período sem ponte temporal verificada: origem='${pFrom}' ≠ destino='${pTo}'.`;
  factors.push({
    factorId: 'K04_PERIOD_ALIGNED',
    name: 'Alinhamento de competência/período',
    pass: k04Pass,
    applicable: periodApplicable,
    evaluationState: !periodApplicable ? 'NA_VERIFIED' : k04Pass === 1 ? 'TRUE' : 'FALSE',
    applicabilityReason: !periodApplicable ? 'ALGEBRAIC_KEY_ONLY' : null,
    reasonCode: k04Pass === 1 ? 'OK' : 'K04_PERIOD_MISMATCH',
    witness: k04Witness,
  });
  if (k04Pass === 0) blockers.push(k04Witness);

  // Factor K05: Territory alignment (supports multi-territory partitions intersecting on exact territory keys!)
  const tFromSet = params.territoryFrom ? [params.territoryFrom] : extractDistinctMetaSet(params.leftCells, 'territory');
  const tToSet = params.territoryTo ? [params.territoryTo] : extractDistinctMetaSet(params.rightCells, 'territory');
  const tFrom = params.territoryFrom ?? inferDistinctMeta(params.leftCells, 'territory');
  const tTo = params.territoryTo ?? inferDistinctMeta(params.rightCells, 'territory');
  const sharedTerritories = tFromSet.filter((t) => tToSet.includes(t));
  const territoryAsymmetricMissing = Boolean(tFrom) !== Boolean(tTo);
  const territoryBothMissingInFactual = strictFactual && (!tFrom || !tTo);
  const territoryApplicable = Boolean((tFrom && tTo) || territoryAsymmetricMissing || territoryBothMissingInFactual);
  const allowTerritoryBridgeEffective = !strictFactual && Boolean(params.allowTerritoryBridge);
  const territoriesCompatibleByPartition =
    tFromSet.length > 0 &&
    tToSet.length > 0 &&
    (tFrom === tTo || (sharedTerritories.length > 0 && overlappingKeys.length > 0));
  const k05Pass: 0 | 1 =
    territoryAsymmetricMissing || territoryBothMissingInFactual
      ? 0
      : !territoryApplicable || territoriesCompatibleByPartition || allowTerritoryBridgeEffective
        ? 1
        : 0;
  const k05Witness =
    territoryAsymmetricMissing || territoryBothMissingInFactual
      ? `Território ausente em um ou ambos os lados do cruzamento (origem='${tFrom ?? 'AUSENTE'}', destino='${tTo ?? 'AUSENTE'}' — D14).`
      : !territoryApplicable
        ? 'Território não divergente (exercício algébrico isolado de chaves).'
        : k05Pass === 1
          ? `Territórios compatíveis (${sharedTerritories.length > 0 ? sharedTerritories.join(', ') : `${tFrom} ↔ ${tTo}`}${allowTerritoryBridgeEffective && !territoriesCompatibleByPartition ? ' via tabela-ponte territorial' : ''}).`
          : `Divergência territorial sem tabela-ponte verificada (TR06): origem='${tFrom}' ≠ destino='${tTo}'.`;
  factors.push({
    factorId: 'K05_TERRITORY_ALIGNED',
    name: 'Alinhamento territorial / versão IBGE',
    pass: k05Pass,
    applicable: territoryApplicable,
    evaluationState: !territoryApplicable ? 'NA_VERIFIED' : k05Pass === 1 ? 'TRUE' : 'FALSE',
    applicabilityReason: !territoryApplicable ? 'ALGEBRAIC_KEY_ONLY' : null,
    reasonCode: k05Pass === 1 ? 'OK' : 'K05_TERRITORY_MISMATCH',
    witness: k05Witness,
  });
  if (k05Pass === 0) blockers.push(k05Witness);

  // Factor K06: Dimensional signature, unit, currency & price base-year compatibility (T13)
  const uFrom = params.unitFrom ?? inferDistinctMeta(params.leftCells, 'unit');
  const uTo = params.unitTo ?? inferDistinctMeta(params.rightCells, 'unit');
  const currencyConflict = Boolean(
    params.currencyFrom && params.currencyTo && params.currencyFrom !== params.currencyTo,
  );
  const baseYearConflict = Boolean(
    params.priceBaseYearFrom !== undefined &&
      params.priceBaseYearTo !== undefined &&
      params.priceBaseYearFrom !== params.priceBaseYearTo,
  );
  const hasMaterialQuantCells =
    leftList.some((c) => typeof c.value === 'number') || rightList.some((c) => typeof c.value === 'number');
  const unitEval = evaluateUnitCompatibility({
    uFrom,
    uTo,
    operatorType: contract?.operatorType,
    fromMatrix: params.fromMatrix,
    toMatrix: params.toMatrix,
    hasMaterialQuantitativeCells: hasMaterialQuantCells,
    strictFactual,
  });

  const k06Applicable = Boolean(currencyConflict || baseYearConflict || unitEval.applicable);
  const k06Pass: 0 | 1 = currencyConflict || baseYearConflict || unitEval.pass === 0 ? 0 : 1;
  const k06ReasonCode: CompatReasonCode = currencyConflict || baseYearConflict
    ? 'K06_UNIT_INCOMPATIBLE'
    : unitEval.reasonCode;
  const k06Witness = currencyConflict
    ? `Moedas incompatíveis sem conversão TR05: '${params.currencyFrom}' ≠ '${params.currencyTo}'.`
    : baseYearConflict
      ? `Anos-base monetários incompatíveis sem deflator: ${params.priceBaseYearFrom} ≠ ${params.priceBaseYearTo}.`
      : unitEval.witness;
  factors.push({
    factorId: 'K06_UNIT_COMPATIBLE',
    name: 'Compatibilidade dimensional, moeda e ano-base',
    pass: k06Pass,
    applicable: k06Applicable,
    evaluationState: !k06Applicable ? 'NA_VERIFIED' : k06Pass === 1 ? 'TRUE' : 'FALSE',
    applicabilityReason: !k06Applicable ? 'UNIT_NOT_REQUIRED' : null,
    reasonCode: k06ReasonCode,
    witness: k06Witness,
  });
  if (k06Pass === 0) blockers.push(k06Witness);

  // Factor K07: Universe / granularity alignment (supports documented aggregation/bridge without raw cell_id join — T12)
  const univFrom = params.universeFrom ?? inferDistinctGrain(params.leftCells);
  const univTo = params.universeTo ?? inferDistinctGrain(params.rightCells);
  const univAsymmetricMissing = Boolean(univFrom) !== Boolean(univTo);
  const univBothMissingInFactual = strictFactual && (!univFrom || !univTo);
  const univApplicable = Boolean((univFrom && univTo) || univAsymmetricMissing || univBothMissingInFactual);
  const grainBridgeApproved = Boolean(
    params.allowGrainAggregation &&
      typeof params.grainBridgeDocumented === 'string' &&
      params.grainBridgeDocumented.trim().length > 0,
  );
  const k07Pass: 0 | 1 =
    univAsymmetricMissing || univBothMissingInFactual
      ? 0
      : !univApplicable || univFrom === univTo || grainBridgeApproved
        ? 1
        : 0;
  const k07Witness =
    univAsymmetricMissing || univBothMissingInFactual
      ? `Universo/granularidade ausente em um ou ambos os lados do cruzamento (origem='${univFrom ?? 'AUSENTE'}', destino='${univTo ?? 'AUSENTE'}' — D14).`
      : !univApplicable
        ? 'Universo/grão não divergente (exercício algébrico isolado de chaves).'
        : univFrom === univTo
          ? `Universo/granularidade compatível (${univFrom}).`
          : grainBridgeApproved
            ? `Granularidades distintas harmonizadas por agregação/ponte documentada (${univFrom} → ${univTo}: ${params.grainBridgeDocumented}).`
            : `Universos ou granularidades incompatíveis sem agregação ou ponte documentada: '${univFrom}' ≠ '${univTo}'.`;
  factors.push({
    factorId: 'K07_UNIVERSE_GRANULARITY',
    name: 'Compatibilidade de universo e granularidade',
    pass: k07Pass,
    applicable: univApplicable,
    evaluationState: !univApplicable ? 'NA_VERIFIED' : k07Pass === 1 ? 'TRUE' : 'FALSE',
    applicabilityReason: !univApplicable ? 'ALGEBRAIC_KEY_ONLY' : null,
    reasonCode: k07Pass === 1 ? 'OK' : 'K07_UNIVERSE_OR_GRAIN_MISMATCH',
    witness: k07Witness,
  });
  if (k07Pass === 0) blockers.push(k07Witness);

  // Factor K08: Epistemic & F23 admissibility + real server receipt/synthetic verification + partition reconciliation (T09, T10, T26)
  const suppliedCells = [...leftList, ...rightList];
  const epistemicApplicable = suppliedCells.length > 0;

  const leftCellIdCounts = new Map<string, number>();
  for (const c of leftList) leftCellIdCounts.set(c.cell_id, (leftCellIdCounts.get(c.cell_id) ?? 0) + 1);
  const rightCellIdCounts = new Map<string, number>();
  for (const c of rightList) rightCellIdCounts.set(c.cell_id, (rightCellIdCounts.get(c.cell_id) ?? 0) + 1);
  const dupLeftIds = new Set(Array.from(leftCellIdCounts.entries()).filter(([, cnt]) => cnt > 1).map(([id]) => id));
  const dupRightIds = new Set(Array.from(rightCellIdCounts.entries()).filter(([, cnt]) => cnt > 1).map(([id]) => id));

  const k08Issues: Array<{ cell: MISUSDataCell; side: 'LEFT' | 'RIGHT'; reasonCode: CompatReasonCode; reason: string }> = [];
  for (const c of leftList) {
    const iss = buildCellValidationIssue(
      c,
      params.fromMatrix,
      dupLeftIds,
      strictFactual,
      effectiveReceiptVerifier,
      params.verifySyntheticCell,
    );
    if (iss) k08Issues.push({ cell: c, side: 'LEFT', ...iss });
  }
  for (const c of rightList) {
    const iss = buildCellValidationIssue(
      c,
      params.toMatrix,
      dupRightIds,
      strictFactual,
      effectiveReceiptVerifier,
      params.verifySyntheticCell,
    );
    if (iss) k08Issues.push({ cell: c, side: 'RIGHT', ...iss });
  }

  const k08Pass: 0 | 1 = k08Issues.length === 0 ? 1 : 0;
  const k08ReasonCode: CompatReasonCode = k08Pass === 1 ? 'OK' : k08Issues[0]!.reasonCode;
  const k08Witness = !epistemicApplicable
    ? 'Nenhuma célula material passada; admissibilidade epistêmica diferida às células.'
    : k08Pass === 1
      ? `${suppliedCells.length} célula(s) admissíveis, definidas, com recibos/execução verificados e não revogadas.`
      : `Bloqueio epistêmico/F23/K08: ${Array.from(new Set(k08Issues.map((i) => i.reason))).slice(0, 5).join('; ')}.`;
  factors.push({
    factorId: 'K08_EPISTEMIC_ADMISSIBILITY',
    name: 'Admissibilidade epistêmica, máscaras, integridade de célula e ausência de revogação F23',
    pass: k08Pass,
    applicable: epistemicApplicable,
    evaluationState: !epistemicApplicable ? 'NA_VERIFIED' : k08Pass === 1 ? 'TRUE' : 'FALSE',
    applicabilityReason: !epistemicApplicable ? 'NO_CELLS_PASSED' : null,
    reasonCode: k08ReasonCode,
    witness: k08Witness,
  });
  if (k08Pass === 0) blockers.push(k08Witness);

  // Partition-level join reconciliation: J = J_valid + J_rejected + J_unknown + J_cardinality_blocked (T10)
  const badPartitionKeys = new Map<string, { reason: string; reasonCode: CompatReasonCode }>();
  for (const iss of k08Issues) {
    const rawKey =
      iss.cell.scopeBinding
        ? `${iss.cell.scopeBinding.territoryId}::${iss.cell.scopeBinding.period}::${iss.cell.scopeBinding.grain}::${iss.cell.stratum || 'GERAL'}`
        : iss.cell.syntheticSpecMeta
          ? `${iss.cell.syntheticSpecMeta.territory_id}::${iss.cell.syntheticSpecMeta.reference_period}::${iss.cell.syntheticSpecMeta.grain}::${iss.cell.syntheticSpecMeta.stratum_id}`
          : iss.cell.entity_id || iss.cell.cell_id;
    badPartitionKeys.set(rawKey, { reason: iss.reason, reasonCode: iss.reasonCode });
  }

  let validPairsJValid = 0;
  let rejectedPairsJRejected = 0;
  let unknownPairsJUnknown = 0;
  let cardinalityBlockedPairsJCard = 0;
  const validPartitions: string[] = [];
  const quarantinedPartitions: Array<{ partitionKey: string; reason: string; reasonCode: CompatReasonCode }> = [];

  const nonKeyFactorsOk = k04Pass === 1 && k05Pass === 1 && k06Pass === 1 && k07Pass === 1;
  for (const key of overlappingKeys) {
    const pairCount = (leftCountsByKey.get(key) ?? 0) * (rightCountsByKey.get(key) ?? 0);
    const isKeyNN = (leftCountsByKey.get(key) ?? 0) > 1 && (rightCountsByKey.get(key) ?? 0) > 1;
    const badInfo = badPartitionKeys.get(key);

    if (badInfo) {
      rejectedPairsJRejected += pairCount;
      quarantinedPartitions.push({ partitionKey: key, reason: badInfo.reason, reasonCode: badInfo.reasonCode });
    } else if (isKeyNN && !bridgeTableValidated) {
      cardinalityBlockedPairsJCard += pairCount;
      quarantinedPartitions.push({
        partitionKey: key,
        reason: `Partição '${key}' bloqueada por cardinalidade N:N sem tabela-ponte conservativa.`,
        reasonCode: 'K03_CARDINALITY_NN_WITHOUT_BRIDGE',
      });
    } else if (!nonKeyFactorsOk) {
      unknownPairsJUnknown += pairCount;
      quarantinedPartitions.push({
        partitionKey: key,
        reason: `Partição '${key}' bloqueada por fator dimensional/escopo global (${factors.filter((f) => f.pass === 0).map((f) => f.factorId).join(', ')}).`,
        reasonCode: factors.find((f) => f.pass === 0)?.reasonCode ?? 'K07_UNIVERSE_OR_GRAIN_MISMATCH',
      });
    } else {
      validPairsJValid += pairCount;
      validPartitions.push(key);
    }
  }

  const totalPairsJ = joinAnalysis.outputRowCount;
  const reconciled =
    totalPairsJ ===
    validPairsJValid + rejectedPairsJRejected + unknownPairsJUnknown + cardinalityBlockedPairsJCard;

  const partitionReconciliation: PartitionJoinReconciliation = {
    totalPairsJ,
    validPairsJValid,
    rejectedPairsJRejected,
    unknownPairsJUnknown,
    cardinalityBlockedPairsJCard,
    validPartitions,
    quarantinedPartitions,
    reconciled,
  };

  // Conjunction Compat_r(a, b) = ∧_{k ∈ J_r} pass_k(a, b)
  const failedFactors: CompatFactorId[] = factors.filter((f) => f.pass === 0).map((f) => f.factorId);
  const compatValue: 0 | 1 = failedFactors.length === 0 ? 1 : 0;
  const partialExecution =
    compatValue === 0 &&
    validPairsJValid > 0 &&
    (rejectedPairsJRejected > 0 || cardinalityBlockedPairsJCard > 0);

  const status: OperationalStatus =
    compatValue === 1
      ? 'PASS'
      : failedFactors.includes('K02_KEYS_EXPLICIT') && !failedFactors.includes('K08_EPISTEMIC_ADMISSIBILITY')
        ? 'INSUFFICIENT'
        : 'FAIL';

  const primaryReasonCode: CompatReasonCode =
    compatValue === 1
      ? 'OK'
      : factors.find((f) => f.pass === 0)?.reasonCode ?? 'K08_EPISTEMIC_INADMISSIBLE';

  const compatR: CompatREvaluationResult = {
    compatValue,
    status,
    factors,
    failedFactors,
    pureJoinPairsJ: totalPairsJ,
    compatibleJoinPairsJr: compatValue === 1 ? totalPairsJ : partialExecution ? validPairsJValid : 0,
    bridgeTableValidated,
    blockers,
    reasonCode: primaryReasonCode,
    partitionReconciliation,
  };

  const operatorDispatched: MetamatrixCrossingResult['operatorDispatched'] =
    contract?.operatorType === 'ARITHMETIC_COMPOSE'
      ? 'ARITHMETIC_COMPOSE'
      : contract?.operatorType === 'CONSERVATION_CHECK'
        ? 'CONSERVATION_CHECK'
        : contract?.operatorType === 'BOOLEAN_COMPOSE'
          ? 'BOOLEAN_COMPOSE'
          : contract?.operatorType === 'SELF_TRANSFORM'
            ? 'SELF_TRANSFORM'
            : 'RELATIONAL_JOIN';

  return {
    fromMatrix: params.fromMatrix,
    toMatrix: params.toMatrix,
    contractFound: Boolean(contract),
    contract,
    gridCell,
    symmetryCheck: {
      isDiagonal: params.fromMatrix === params.toMatrix,
      diagonalIsIdentity: false,
      reverseContractExists: Boolean(gridCell?.reverseExists),
      nonSymmetricConfirmed: Boolean(gridCell?.nonSymmetricConfirmed),
    },
    hyperedges: matchingHyperedges,
    compatR,
    compatResult:
      compatValue === 1
        ? 'COMPATÍVEL (Compat_r = 1)'
        : partialExecution
          ? `PARCIALMENTE EXECUTADA (${validPairsJValid}/${totalPairsJ} pares válidos preservados; ${quarantinedPartitions.length} partição(ões) em quarentena)`
          : `BLOQUEADO (Compat_r = 0: ${failedFactors.join(', ')})`,
    status,
    blockers,
    joinAnalysis,
    operatorDispatched,
    partialExecution,
    reasonCode: primaryReasonCode,
  };
}

interface HyperedgeSchemaMetadata {
  requiredKeys: string[];
  method: string;
  conditions: string[];
  resultSchema: string[];
  failureModes: string[];
  dependencies: string[];
  directedPairs: Array<[MatrixId, MatrixId]>;
}

const HYPEREDGE_METADATA: Record<HyperedgeId, HyperedgeSchemaMetadata> = {
  H1: {
    requiredKeys: ['unit_id', 'resource_id', 'period'],
    method: 'SIMULTANEOUS_CAPACITY_CONSERVATION (Aq <= C - L - R)',
    conditions: [
      'MI08 (capacidade física), MI09 (horas habilitadas), MI11 (insumos) e MI10 (piso assistencial) presentes simultaneamente.',
      'Um recurso disponível não substitui déficit nos demais (AX02/AX06).',
    ],
    resultSchema: ['admissible', 'shared_keys', 'bottleneck_matrix', 'care_floor_preserved'],
    failureModes: ['MISSING_MANDATORY_MATRIX', 'EMPTY_KEY_INTERSECTION', 'CARE_FLOOR_BREACH', 'COMPAT_R_FAILED'],
    dependencies: ['MI01', 'MI20', 'AX02', 'AX03', 'AX06'],
    directedPairs: [
      ['MI08', 'MI09'],
      ['MI09', 'MI10'],
      ['MI11', 'MI10'],
    ],
  },
  H2: {
    requiredKeys: ['entity_id', 'funding_source', 'period'],
    method: 'ECONOMIC_BUDGET_CASH_SEPARATION (AX09)',
    conditions: [
      'MI08 (consumo físico), MI13 (custeio), MI14 (orçamento) e MI15 (fluxo de caixa) presentes simultaneamente.',
      'Saldo orçamentário positivo em MI14 nunca compensa ruptura de caixa S_{t+1} < 0 em MI15.',
    ],
    resultSchema: ['admissible', 'economic_cost_valid', 'budget_authorized', 'cash_liquid'],
    failureModes: ['MISSING_MANDATORY_MATRIX', 'NEGATIVE_CASHFLOW_VETO', 'BASE_YEAR_MISMATCH', 'COMPAT_R_FAILED'],
    dependencies: ['MI01', 'MI20', 'AX04', 'AX06', 'AX09'],
    directedPairs: [
      ['MI08', 'MI13'],
      ['MI13', 'MI14'],
      ['MI14', 'MI15'],
    ],
  },
  H3: {
    requiredKeys: ['territory', 'stratum', 'period'],
    method: 'EPIDEMIOLOGICAL_DEMOGRAPHIC_DEMAND_ALIGNMENT',
    conditions: [
      'MI02 (diagnóstico), MI06 (população/denominador), MI07 (demanda/filas) e MI10 (oferta/continuidade) alinhados no mesmo recorte.',
    ],
    resultSchema: ['admissible', 'denominator_aligned', 'queue_balance_valid', 'continuity_verified'],
    failureModes: ['MISSING_MANDATORY_MATRIX', 'TERRITORY_MISMATCH', 'PERIOD_MISMATCH', 'COMPAT_R_FAILED'],
    dependencies: ['MI01', 'MI20', 'AX03', 'AX08'],
    directedPairs: [
      ['MI02', 'MI06'],
      ['MI06', 'MI07'],
    ],
  },
  H4: {
    requiredKeys: ['alternative_id', 'comparator_id', 'horizon_years'],
    method: 'INCREMENTAL_ECONOMIC_UNCERTAINTY_COUPLING',
    conditions: [
      'MI05 (evidência), MI13 (custos), MI16 (avaliação econômica) e MI17 (incerteza/cenários) com comparador equivalente.',
    ],
    resultSchema: ['admissible', 'comparator_aligned', 'icer_domain_valid', 'uncertainty_propagated'],
    failureModes: ['MISSING_MANDATORY_MATRIX', 'ZERO_EFFECT_DELTA', 'COMPARATOR_DIVERGENCE', 'COMPAT_R_FAILED'],
    dependencies: ['MI01', 'MI20', 'AX04', 'AX07', 'AX11'],
    directedPairs: [
      ['MI05', 'MI16'],
      ['MI13', 'MI16'],
    ],
  },
  H5: {
    requiredKeys: ['alternative_id', 'scenario_id', 'period'],
    method: 'NON_COMPENSATORY_PORTFOLIO_ADMISSIBILITY (AX06)',
    conditions: [
      'MI12 (alternativas), MI17 (cenários com Ω0), MI18 (decisão), MI10 (piso assistencial) e MI15 (caixa) simultaneamente avaliadas.',
      'Qualquer violação de restrição rígida veta a alternativa sem compensação.',
    ],
    resultSchema: ['admissible', 'pareto_eligible', 'rigid_vetos', 'human_review_required'],
    failureModes: ['MISSING_MANDATORY_MATRIX', 'CARE_FLOOR_VETO', 'CASH_LIQUIDITY_VETO', 'COMPAT_R_FAILED'],
    dependencies: ['MI01', 'MI20', 'AX01', 'AX03', 'AX05', 'AX06', 'AX12'],
    directedPairs: [
      ['MI12', 'MI17'],
      ['MI17', 'MI18'],
      ['MI10', 'MI18'],
      ['MI15', 'MI18'],
    ],
  },
};

export function getHyperedgeSpec(hyperedgeId: string): HyperedgeSpec {
  const found = HYPEREDGES_H.find((h) => h.id === hyperedgeId);
  if (!found || !isValidHyperedgeId(hyperedgeId)) {
    throw new Error(
      `Hiperaresta '${hyperedgeId}' inválida: o catálogo MISUS define exatamente H1–H5 (§10.2, §19).`,
    );
  }
  return found;
}

/**
 * Evaluates a simultaneous Hyperedge H1–H5 enforcing mandatory presence of ALL participating matrices,
 * partitioned shared-key intersection (never collapsing multi-period cells to cells[0] — T18),
 * internal directed Compat_r checks, and non-compensatory vetos (§10.2, NC07).
 */
export function evaluateHyperedge(params: {
  hyperedgeId: string;
  inputsByMatrix: Partial<Record<MatrixId, HyperedgeMatrixInput>>;
  bridgeWeights?: BridgeWeightEntry[];
  strictFactualMode?: boolean;
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean;
  verifySyntheticCell?: (cell: MISUSDataCell) => boolean;
}): HyperedgeEvaluationResult {
  const spec = getHyperedgeSpec(params.hyperedgeId);
  const hid = spec.id as HyperedgeId;
  const meta = HYPEREDGE_METADATA[hid];
  const requiredMatrices = spec.matrices.filter(isValidMatrixId);
  const strictFactual = Boolean(params.strictFactualMode);

  const presentMatrices: MatrixId[] = [];
  const missingMatrices: MatrixId[] = [];
  const blockers: string[] = [];
  const vetos: string[] = [];

  for (const mi of requiredMatrices) {
    const inp = params.inputsByMatrix[mi];
    const hasKeys = Boolean(
      inp &&
        ((Array.isArray(inp.keys) && inp.keys.filter((k) => k.trim().length > 0).length > 0) ||
          (Array.isArray(inp.cells) && inp.cells.length > 0)),
    );
    if (hasKeys) {
      presentMatrices.push(mi);
    } else {
      missingMatrices.push(mi);
    }
  }

  if (missingMatrices.length > 0) {
    blockers.push(
      `Hiperaresta ${hid} bloqueada: matriz(es) obrigatória(s) simultânea(s) ausente(s) ou sem chaves: ${missingMatrices.join(', ')}.`,
    );
  }

  // Compute common key intersection across all present matrices (partition-aware)
  let sharedKeys: string[] = [];
  if (presentMatrices.length === requiredMatrices.length) {
    const keySets = requiredMatrices.map((mi) => {
      const inp = params.inputsByMatrix[mi]!;
      const raw =
        Array.isArray(inp.keys) && inp.keys.length > 0
          ? inp.keys.map((k) => k.trim()).filter(Boolean)
          : deriveRelationalKeysFromCells(
              inp.cells,
              strictFactual,
              params.verifyScopeReceipt,
              params.verifySyntheticCell,
            );
      return new Set(raw);
    });
    const first = Array.from(keySets[0] ?? []);
    sharedKeys = first.filter((k) => keySets.every((s) => s.has(k)));
    if (sharedKeys.length === 0) {
      blockers.push(
        `Hiperaresta ${hid} bloqueada: nenhuma chave simultânea em comum entre ${requiredMatrices.join(' ∩ ')}.`,
      );
    }
  }

  // Check explicit & cell-derived material vetos (non-compensatory AX06)
  for (const mi of presentMatrices) {
    const inp = params.inputsByMatrix[mi]!;
    if (inp.vetoTriggered) {
      vetos.push(
        `Veto material não-compensatório em ${mi} (${hid}): ${inp.vetoReason ?? spec.vetoRule}`,
      );
    }
    if (Array.isArray(inp.cells)) {
      if (mi === 'MI15') {
        const negCash = inp.cells.find((c) => typeof c.value === 'number' && c.value < 0);
        if (negCash) {
          vetos.push(
            `Veto de liquidez em MI15 (${hid}, AX09/AX06): célula '${negCash.cell_id}' registra saldo negativo (${negCash.value}). Orçamento positivo em MI14 não compensa ruptura de caixa.`,
          );
        }
      }
      if (mi === 'MI10') {
        const careFail = inp.cells.find((c) => c.operational_status === 'FAIL');
        if (careFail) {
          vetos.push(
            `Veto de não-desassistência em MI10 (${hid}, AX03/AX06): célula '${careFail.cell_id}' indica violação do piso assistencial protegido.`,
          );
        }
      }
    }
  }

  // Evaluate internal directed Compat_r crossings for all present pairs in the hyperedge
  const directedCrossingsChecked: HyperedgeEvaluationResult['directedCrossingsChecked'] = [];
  for (const [from, to] of meta.directedPairs) {
    const inpFrom = params.inputsByMatrix[from];
    const inpTo = params.inputsByMatrix[to];
    if (!inpFrom || !inpTo) continue;

    // When multi-period/multi-territory cells are supplied without explicit single period/territory overrides,
    // allow executeDirectedCrossing to inspect all cells by partition instead of collapsing to cells[0] (T18).
    const useCellsDirectly = Array.isArray(inpFrom.cells) && inpFrom.cells.length > 0 && Array.isArray(inpTo.cells) && inpTo.cells.length > 0;
    const crossing = executeDirectedCrossing({
      fromMatrix: from,
      toMatrix: to,
      leftKeys: Array.isArray(inpFrom.keys) && inpFrom.keys.length > 0 ? inpFrom.keys : undefined,
      rightKeys: Array.isArray(inpTo.keys) && inpTo.keys.length > 0 ? inpTo.keys : undefined,
      leftCells: inpFrom.cells,
      rightCells: inpTo.cells,
      periodFrom: useCellsDirectly ? undefined : inpFrom.period,
      periodTo: useCellsDirectly ? undefined : inpTo.period,
      territoryFrom: useCellsDirectly ? undefined : inpFrom.territory,
      territoryTo: useCellsDirectly ? undefined : inpTo.territory,
      unitFrom: useCellsDirectly ? undefined : inpFrom.unit,
      unitTo: useCellsDirectly ? undefined : inpTo.unit,
      universeFrom: useCellsDirectly ? undefined : inpFrom.universe,
      universeTo: useCellsDirectly ? undefined : inpTo.universe,
      bridgeWeights: params.bridgeWeights,
      strictFactualMode: strictFactual,
      verifyScopeReceipt: params.verifyScopeReceipt,
      verifySyntheticCell: params.verifySyntheticCell,
    });
    directedCrossingsChecked.push({
      from,
      to,
      compatValue: crossing.compatR.compatValue,
      status: crossing.status,
      blockers: crossing.blockers,
    });
    if (crossing.compatR.compatValue === 0) {
      blockers.push(
        `Compat_r(${from}→${to}) = 0 na hiperaresta ${hid}: ${crossing.blockers.join(' | ')}`,
      );
    }
  }

  const admissible = missingMatrices.length === 0 && blockers.length === 0 && vetos.length === 0;
  const status: OperationalStatus = admissible
    ? 'PASS'
    : missingMatrices.length > 0
      ? 'INSUFFICIENT'
      : 'FAIL';

  return {
    hyperedgeId: hid,
    name: spec.name,
    requiredMatrices,
    presentMatrices,
    missingMatrices,
    admissible,
    status,
    sharedKeys,
    sharedKeyCount: sharedKeys.length,
    directedCrossingsChecked,
    vetos,
    blockers,
    schemaSpec: {
      inputs: requiredMatrices,
      requiredKeys: meta.requiredKeys,
      method: meta.method,
      conditions: meta.conditions,
      resultSchema: meta.resultSchema,
      failureModes: meta.failureModes,
      dependencies: meta.dependencies,
    },
  };
}
