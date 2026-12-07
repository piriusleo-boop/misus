/**
 * MISUS — MetaMatrixEngine (ED10 — P10, NC07, §19)
 * Pure, deterministic implementation of:
 *  - Complete 20×20 directed non-symmetric Metamatrix K (400 cells, diagonal ≠ I)
 *  - Factorized Compat_r(a, b) = ∧_{k ∈ J_r} pass_k(a, b) with explicit witnesses
 *  - Conservative N:N bridge-weight validation (Σ_j W_ji = 1)
 *  - Zero default demo keys (fail-closed NC07 when keys/cells are absent)
 *  - Hyperedge H1–H5 simultaneous mandatory-input and non-compensatory veto evaluation
 */
import type {
  BridgeWeightEntry,
  CompatFactorId,
  CompatFactorResult,
  CompatREvaluationResult,
  HyperedgeEvaluationResult,
  HyperedgeId,
  HyperedgeMatrixInput,
  HyperedgeSpec,
  InterfaceContract,
  MatrixId,
  MetamatrixCrossingResult,
  MetamatrixGrid20x20,
  MetamatrixGridCell,
  MISUSDataCell,
  OperationalStatus,
} from '../../shared/contracts/misus.ts';
import { HYPEREDGE_IDS, MATRIX_IDS } from '../../shared/contracts/misus.ts';
import {
  HYPEREDGES_H,
  INTERFACE_CONTRACTS_K,
  MATRICES_MI,
} from '../../shared/registry/catalogs.ts';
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
      operatorType: 'RELATIONAL_JOIN',
      description: `Governança semântica transversal MI01 → ${to}: dicionário de conceitos, unidades e chaves canônicas.`,
      compatibilityRule: `Definições, unidades e chaves territoriais/temporais de ${to} conformes a MI01.`,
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
        reverseExists: Boolean(reverseExplicit) || (from === 'MI20' && to !== 'MI01') || (to === 'MI20' && from !== 'MI01'),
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
  strictFactualMode?: boolean;
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean;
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

function hasVerifiedSyntheticSpecMeta(cell: MISUSDataCell): boolean {
  if (cell.data_nature !== 'SINTÉTICO') return false;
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
): string {
  if (cell.data_nature === 'REAL') {
    if (strictFactualMode) {
      if (!hasVerifiedScopeBinding(cell, verifyScopeReceipt)) {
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
    if (hasVerifiedSyntheticSpecMeta(cell)) {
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
    if (strictFactualMode && !hasVerifiedScopeBinding(cell, verifyScopeReceipt)) {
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
): string[] {
  if (!Array.isArray(cells) || cells.length === 0) return [];
  const seenVarKey = new Set<string>();
  const distinctWideRowKeys = new Set<string>();
  const extraFanoutKeys: string[] = [];

  for (const c of cells) {
    const key = extractRelationalKeyFromCell(c, strictFactualMode, verifyScopeReceipt);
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

function inferDistinctMeta(cells: MISUSDataCell[] | undefined, field: 'period' | 'territory' | 'unit'): string | undefined {
  if (!Array.isArray(cells) || cells.length === 0) return undefined;
  const vals = Array.from(
    new Set(
      cells
        .map((c) => {
          if (field === 'territory') {
            return c.scopeBinding?.territoryId ?? c.syntheticSpecMeta?.territory_id ?? c.territory;
          }
          if (field === 'period') {
            return c.scopeBinding?.period ?? c.syntheticSpecMeta?.reference_period ?? c.period;
          }
          return c[field];
        })
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0),
    ),
  );
  return vals.length === 1 ? vals[0] : vals.length > 1 ? vals.sort().join('|') : undefined;
}

function inferDistinctGrain(cells: MISUSDataCell[] | undefined): string | undefined {
  if (!Array.isArray(cells) || cells.length === 0) return undefined;
  const vals = Array.from(
    new Set(
      cells
        .map((c) => c.scopeBinding?.grain ?? c.syntheticSpecMeta?.grain)
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0),
    ),
  );
  return vals.length === 1 ? vals[0] : vals.length > 1 ? vals.sort().join('|') : undefined;
}

/**
 * Evaluates full factorized Compat_r(a, b) = ∧_{k ∈ J_r} pass_k(a, b) and executes a directed crossing K(from -> to).
 * Strict NC07, D14 & P07.2 compliance:
 *  - ZERO default demo keys are ever invented.
 *  - cell_id is NEVER used as a fallback relational join key.
 *  - Factual crossings fail closed on missing scope metadata, unverified REAL scopeBinding, duplicate cell_ids, or matrix_id mismatch.
 */
export function executeDirectedCrossing(params: DirectedCrossingInput): MetamatrixCrossingResult {
  const blockers: string[] = [];
  const factors: CompatFactorResult[] = [];
  const strictFactual = Boolean(params.strictFactualMode);

  const fromValid = isValidMatrixId(params.fromMatrix);
  const toValid = isValidMatrixId(params.toMatrix);

  const resolved =
    isValidMatrixId(params.fromMatrix) && isValidMatrixId(params.toMatrix)
      ? resolveMetamatrixCell(params.fromMatrix, params.toMatrix)
      : null;
  const contract = resolved?.contract ?? null;
  const gridCell = resolved?.gridCell ?? null;

  const matchingHyperedges = HYPEREDGES_H.filter(
    (h) => h.matrices.includes(params.fromMatrix) && h.matrices.includes(params.toMatrix),
  );

  // Extract explicit keys ONLY (from leftKeys/rightKeys or supplied cells via contract/scopeBinding — NEVER cell_id or default demo keys!)
  const leftKeys = Array.isArray(params.leftKeys)
    ? params.leftKeys.map((k) => String(k).trim()).filter(Boolean)
    : deriveRelationalKeysFromCells(params.leftCells, strictFactual, params.verifyScopeReceipt);
  const rightKeys = Array.isArray(params.rightKeys)
    ? params.rightKeys.map((k) => String(k).trim()).filter(Boolean)
    : deriveRelationalKeysFromCells(params.rightCells, strictFactual, params.verifyScopeReceipt);

  // Factor K01: Valid matrix IDs & executable directed contract in 20×20 K
  const k01Pass: 0 | 1 = fromValid && toValid && Boolean(gridCell?.executable && contract) ? 1 : 0;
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
    witness: k01Witness,
  });
  if (k01Pass === 0) blockers.push(k01Witness);

  // Factor K02: Explicit keys provided (NC07 & P07.2 — zero fabricated default demo keys, zero cell_id fallback!)
  const k02Pass: 0 | 1 = leftKeys.length > 0 && rightKeys.length > 0 ? 1 : 0;
  const k02Witness =
    k02Pass === 1
      ? `Chaves relacionais explícitas verificadas: esquerda=${leftKeys.length}, direita=${rightKeys.length}.`
      : `NC07/P07 fail-closed: chaves relacionais explícitas ausentes (esquerda=${leftKeys.length}, direita=${rightKeys.length}); fallback para cell_id e chaves demonstrativas padrão são proibidos.`;
  factors.push({
    factorId: 'K02_KEYS_EXPLICIT',
    name: 'Chaves explícitas fornecidas (zero default demo keys / zero fallback cell_id — NC07/P07)',
    pass: k02Pass,
    applicable: true,
    witness: k02Witness,
  });
  if (k02Pass === 0) blockers.push(k02Witness);

  // Relational join analysis & Factor K03: Cardinality & N:N conservative bridge guard
  const joinAnalysis: MetamatrixCrossingResult['joinAnalysis'] =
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

  const rightKeySet = new Set(rightKeys);
  const overlappingKeys = Array.from(new Set(leftKeys.filter((k) => rightKeySet.has(k))));
  let bridgeTableValidated = false;
  let k03Pass: 0 | 1 = 0;
  let k03Witness = '';

  if (k02Pass === 0) {
    k03Pass = 0;
    k03Witness = 'Cardinalidade não verificável sem chaves explícitas.';
  } else if (joinAnalysis.outputRowCount === 0) {
    k03Pass = 0;
    k03Witness = `Interseção vazia entre chaves de ${params.fromMatrix} e ${params.toMatrix} (0 pares compatíveis).`;
  } else if (joinAnalysis.manyToManyDetected) {
    const bridgeCheck = validateConservativeBridgeWeights(params.bridgeWeights, overlappingKeys);
    bridgeTableValidated = bridgeCheck.valid;
    k03Pass = bridgeCheck.valid ? 1 : 0;
    k03Witness = bridgeCheck.valid
      ? `Junção N:N autorizada via tabela-ponte conservativa: ${bridgeCheck.reason}`
      : `${joinAnalysis.warning} ${bridgeCheck.reason}`;
  } else {
    k03Pass = 1;
    k03Witness = `Cardinalidade ${joinAnalysis.cardinality} admissível (J=${joinAnalysis.outputRowCount} pares).`;
  }

  factors.push({
    factorId: 'K03_CARDINALITY_VALID',
    name: 'Cardinalidade de junção e guarda N:N (MP09)',
    pass: k03Pass,
    applicable: true,
    witness: k03Witness,
  });
  if (k03Pass === 0) blockers.push(k03Witness);

  // Factor K04: Period alignment (D14: in factual mode, missing period or unverified boolean bridge fails closed)
  const pFrom = params.periodFrom ?? inferDistinctMeta(params.leftCells, 'period');
  const pTo = params.periodTo ?? inferDistinctMeta(params.rightCells, 'period');
  const periodAsymmetricMissing = Boolean(pFrom) !== Boolean(pTo);
  const periodBothMissingInFactual = strictFactual && (!pFrom || !pTo);
  const periodApplicable = Boolean((pFrom && pTo) || periodAsymmetricMissing || periodBothMissingInFactual);
  const allowPeriodBridgeEffective = !strictFactual && Boolean(params.allowPeriodBridge);
  const k04Pass: 0 | 1 =
    periodAsymmetricMissing || periodBothMissingInFactual
      ? 0
      : !periodApplicable || pFrom === pTo || allowPeriodBridgeEffective
        ? 1
        : 0;
  const k04Witness =
    periodAsymmetricMissing || periodBothMissingInFactual
      ? `Competência/período ausente em um ou ambos os lados do cruzamento (origem='${pFrom ?? 'AUSENTE'}', destino='${pTo ?? 'AUSENTE'}' — D14).`
      : !periodApplicable
        ? 'Período não divergente (exercício algébrico isolado de chaves).'
        : k04Pass === 1
          ? `Períodos compatíveis (${pFrom} ↔ ${pTo}${allowPeriodBridgeEffective && pFrom !== pTo ? ' via ponte temporal explícita' : ''}).`
          : `Divergência de período sem ponte temporal verificada: origem='${pFrom}' ≠ destino='${pTo}'.`;
  factors.push({
    factorId: 'K04_PERIOD_ALIGNED',
    name: 'Alinhamento de competência/período',
    pass: k04Pass,
    applicable: periodApplicable,
    witness: k04Witness,
  });
  if (k04Pass === 0) blockers.push(k04Witness);

  // Factor K05: Territory version alignment (D14: in factual mode, missing territory or boolean bridge without table fails closed)
  const tFrom = params.territoryFrom ?? inferDistinctMeta(params.leftCells, 'territory');
  const tTo = params.territoryTo ?? inferDistinctMeta(params.rightCells, 'territory');
  const territoryAsymmetricMissing = Boolean(tFrom) !== Boolean(tTo);
  const territoryBothMissingInFactual = strictFactual && (!tFrom || !tTo);
  const territoryApplicable = Boolean((tFrom && tTo) || territoryAsymmetricMissing || territoryBothMissingInFactual);
  const allowTerritoryBridgeEffective = !strictFactual && Boolean(params.allowTerritoryBridge);
  const k05Pass: 0 | 1 =
    territoryAsymmetricMissing || territoryBothMissingInFactual
      ? 0
      : !territoryApplicable || tFrom === tTo || allowTerritoryBridgeEffective
        ? 1
        : 0;
  const k05Witness =
    territoryAsymmetricMissing || territoryBothMissingInFactual
      ? `Território ausente em um ou ambos os lados do cruzamento (origem='${tFrom ?? 'AUSENTE'}', destino='${tTo ?? 'AUSENTE'}' — D14).`
      : !territoryApplicable
        ? 'Território não divergente (exercício algébrico isolado de chaves).'
        : k05Pass === 1
          ? `Territórios compatíveis (${tFrom} ↔ ${tTo}${allowTerritoryBridgeEffective && tFrom !== tTo ? ' via tabela-ponte territorial' : ''}).`
          : `Divergência territorial sem tabela-ponte verificada (TR06): origem='${tFrom}' ≠ destino='${tTo}'.`;
  factors.push({
    factorId: 'K05_TERRITORY_ALIGNED',
    name: 'Alinhamento territorial / versão IBGE',
    pass: k05Pass,
    applicable: territoryApplicable,
    witness: k05Witness,
  });
  if (k05Pass === 0) blockers.push(k05Witness);

  // Factor K06: Unit / currency / price base-year compatibility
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
  // Same-dimension conservation/budget/cash crossings must not mix incompatible units
  const strictUnitCrossing =
    contract?.operatorType === 'CONSERVATION_CHECK' ||
    (params.fromMatrix === 'MI14' && params.toMatrix === 'MI15') ||
    (params.fromMatrix === 'MI13' && params.toMatrix === 'MI14') ||
    (params.fromMatrix === 'MI13' && params.toMatrix === 'MI16');
  const unitConflict = Boolean(strictUnitCrossing && uFrom && uTo && uFrom.toLowerCase() !== uTo.toLowerCase());
  const unitApplicable = Boolean(currencyConflict || baseYearConflict || (strictUnitCrossing && uFrom && uTo));
  const k06Pass: 0 | 1 = currencyConflict || baseYearConflict || unitConflict ? 0 : 1;
  const k06Witness = currencyConflict
    ? `Moedas incompatíveis sem conversão TR05: '${params.currencyFrom}' ≠ '${params.currencyTo}'.`
    : baseYearConflict
      ? `Anos-base monetários incompatíveis sem deflator: ${params.priceBaseYearFrom} ≠ ${params.priceBaseYearTo}.`
      : unitConflict
        ? `Unidades incompatíveis no cruzamento ${params.fromMatrix}→${params.toMatrix}: '${uFrom}' ≠ '${uTo}'.`
        : 'Unidades, moeda e ano-base compatíveis.';
  factors.push({
    factorId: 'K06_UNIT_COMPATIBLE',
    name: 'Compatibilidade dimensional, moeda e ano-base',
    pass: k06Pass,
    applicable: unitApplicable,
    witness: k06Witness,
  });
  if (k06Pass === 0) blockers.push(k06Witness);

  // Factor K07: Universe / granularity alignment (D14: in factual mode, missing or divergent grain fails closed)
  const univFrom = params.universeFrom ?? inferDistinctGrain(params.leftCells);
  const univTo = params.universeTo ?? inferDistinctGrain(params.rightCells);
  const univAsymmetricMissing = Boolean(univFrom) !== Boolean(univTo);
  const univBothMissingInFactual = strictFactual && (!univFrom || !univTo);
  const univApplicable = Boolean((univFrom && univTo) || univAsymmetricMissing || univBothMissingInFactual);
  const k07Pass: 0 | 1 =
    univAsymmetricMissing || univBothMissingInFactual
      ? 0
      : !univApplicable || univFrom === univTo
        ? 1
        : 0;
  const k07Witness =
    univAsymmetricMissing || univBothMissingInFactual
      ? `Universo/granularidade ausente em um ou ambos os lados do cruzamento (origem='${univFrom ?? 'AUSENTE'}', destino='${univTo ?? 'AUSENTE'}' — D14).`
      : !univApplicable
        ? 'Universo/grão não divergente (exercício algébrico isolado de chaves).'
        : k07Pass === 1
          ? `Universo/granularidade compatível (${univFrom}).`
          : `Universos ou granularidades incompatíveis: '${univFrom}' ≠ '${univTo}'.`;
  factors.push({
    factorId: 'K07_UNIVERSE_GRANULARITY',
    name: 'Compatibilidade de universo e granularidade',
    pass: k07Pass,
    applicable: univApplicable,
    witness: k07Witness,
  });
  if (k07Pass === 0) blockers.push(k07Witness);

  // Factor K08: Epistemic & F23 revocation admissibility + P07.2 input integrity (duplicate cell_id, matrix_id match, REAL scopeBinding)
  const leftList = params.leftCells ?? [];
  const rightList = params.rightCells ?? [];
  const suppliedCells = [...leftList, ...rightList];
  const epistemicApplicable = suppliedCells.length > 0;

  // Check duplicate cell_id within leftCells or within rightCells
  const leftCellIdCounts = new Map<string, number>();
  for (const c of leftList) {
    leftCellIdCounts.set(c.cell_id, (leftCellIdCounts.get(c.cell_id) ?? 0) + 1);
  }
  const rightCellIdCounts = new Map<string, number>();
  for (const c of rightList) {
    rightCellIdCounts.set(c.cell_id, (rightCellIdCounts.get(c.cell_id) ?? 0) + 1);
  }
  const duplicateCellIds = [
    ...Array.from(leftCellIdCounts.entries()).filter(([, cnt]) => cnt > 1).map(([id]) => id),
    ...Array.from(rightCellIdCounts.entries()).filter(([, cnt]) => cnt > 1).map(([id]) => id),
  ];

  // Check matrix_id alignment
  const mismatchedLeftMatrixCells = leftList.filter((c) => c.matrix_id !== params.fromMatrix);
  const mismatchedRightMatrixCells = rightList.filter((c) => c.matrix_id !== params.toMatrix);

  const revokedCells = suppliedCells.filter((c) => Boolean(c.revoked));
  const inadmissibleCells = suppliedCells.filter((c) => c.admissibility_mask === 0);
  const undefinedCells = suppliedCells.filter(
    (c) => c.value_defined_mask === 0 || c.value === null || (typeof c.value === 'number' && !Number.isFinite(c.value)),
  );
  const unverifiedRealScopeCells = strictFactual
    ? suppliedCells.filter((c) => c.data_nature === 'REAL' && !hasVerifiedScopeBinding(c, params.verifyScopeReceipt))
    : [];
  const unverifiedSyntheticSpecCells = strictFactual
    ? suppliedCells.filter((c) => c.data_nature === 'SINTÉTICO' && !hasVerifiedSyntheticSpecMeta(c))
    : [];

  const k08Pass: 0 | 1 =
    duplicateCellIds.length === 0 &&
    mismatchedLeftMatrixCells.length === 0 &&
    mismatchedRightMatrixCells.length === 0 &&
    revokedCells.length === 0 &&
    inadmissibleCells.length === 0 &&
    undefinedCells.length === 0 &&
    unverifiedRealScopeCells.length === 0 &&
    unverifiedSyntheticSpecCells.length === 0
      ? 1
      : 0;

  const k08FailureReasons: string[] = [];
  if (duplicateCellIds.length > 0) {
    k08FailureReasons.push(`cell_id duplicado=[${Array.from(new Set(duplicateCellIds)).join(', ')}]`);
  }
  if (mismatchedLeftMatrixCells.length > 0 || mismatchedRightMatrixCells.length > 0) {
    k08FailureReasons.push(
      `matrix_id divergente (esq=${mismatchedLeftMatrixCells.length}, dir=${mismatchedRightMatrixCells.length})`,
    );
  }
  if (revokedCells.length > 0) {
    k08FailureReasons.push(`revogadas=${revokedCells.length}`);
  }
  if (inadmissibleCells.length > 0) {
    k08FailureReasons.push(`inadmissíveis=${inadmissibleCells.length}`);
  }
  if (undefinedCells.length > 0) {
    k08FailureReasons.push(`indefinidas/nulas=${undefinedCells.length}`);
  }
  if (unverifiedRealScopeCells.length > 0) {
    k08FailureReasons.push(`REAL sem scopeBinding criptográfico verificável=${unverifiedRealScopeCells.length}`);
  }
  if (unverifiedSyntheticSpecCells.length > 0) {
    k08FailureReasons.push(`SINTÉTICO sem especificação vinculada verificável=${unverifiedSyntheticSpecCells.length}`);
  }

  const k08Witness = !epistemicApplicable
    ? 'Nenhuma célula material passada; admissibilidade epistêmica diferida às células.'
    : k08Pass === 1
      ? `${suppliedCells.length} célula(s) admissíveis, definidas, com matrix_id íntegro e não revogadas.`
      : `Bloqueio epistêmico/F23/P07: ${k08FailureReasons.join(', ')}.`;
  factors.push({
    factorId: 'K08_EPISTEMIC_ADMISSIBILITY',
    name: 'Admissibilidade epistêmica, máscaras, integridade de célula e ausência de revogação F23',
    pass: k08Pass,
    applicable: epistemicApplicable,
    witness: k08Witness,
  });
  if (k08Pass === 0) blockers.push(k08Witness);

  // Conjunction Compat_r(a, b) = ∧_{k ∈ J_r} pass_k(a, b)
  const failedFactors: CompatFactorId[] = factors.filter((f) => f.pass === 0).map((f) => f.factorId);
  const compatValue: 0 | 1 = failedFactors.length === 0 ? 1 : 0;
  const status: OperationalStatus =
    compatValue === 1
      ? 'PASS'
      : failedFactors.includes('K02_KEYS_EXPLICIT') && !failedFactors.includes('K08_EPISTEMIC_ADMISSIBILITY')
        ? 'INSUFFICIENT'
        : 'FAIL';

  const compatR: CompatREvaluationResult = {
    compatValue,
    status,
    factors,
    failedFactors,
    pureJoinPairsJ: joinAnalysis.outputRowCount,
    compatibleJoinPairsJr: compatValue === 1 ? joinAnalysis.outputRowCount : 0,
    bridgeTableValidated,
    blockers,
  };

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
        : `BLOQUEADO (Compat_r = 0: ${failedFactors.join(', ')})`,
    status,
    blockers,
    joinAnalysis,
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
 * shared-key intersection, internal directed Compat_r checks, and non-compensatory vetos (§10.2, NC07).
 */
export function evaluateHyperedge(params: {
  hyperedgeId: string;
  inputsByMatrix: Partial<Record<MatrixId, HyperedgeMatrixInput>>;
  bridgeWeights?: BridgeWeightEntry[];
  strictFactualMode?: boolean;
  verifyScopeReceipt?: (cell: MISUSDataCell) => boolean;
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

  // Compute common key intersection across all present matrices
  let sharedKeys: string[] = [];
  if (presentMatrices.length === requiredMatrices.length) {
    const keySets = requiredMatrices.map((mi) => {
      const inp = params.inputsByMatrix[mi]!;
      const raw =
        Array.isArray(inp.keys) && inp.keys.length > 0
          ? inp.keys.map((k) => k.trim()).filter(Boolean)
          : deriveRelationalKeysFromCells(inp.cells, strictFactual, params.verifyScopeReceipt);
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
    const crossing = executeDirectedCrossing({
      fromMatrix: from,
      toMatrix: to,
      leftKeys: Array.isArray(inpFrom.keys) && inpFrom.keys.length > 0 ? inpFrom.keys : undefined,
      rightKeys: Array.isArray(inpTo.keys) && inpTo.keys.length > 0 ? inpTo.keys : undefined,
      leftCells: inpFrom.cells,
      rightCells: inpTo.cells,
      periodFrom: inpFrom.period,
      periodTo: inpTo.period,
      territoryFrom: inpFrom.territory,
      territoryTo: inpTo.territory,
      unitFrom: inpFrom.unit,
      unitTo: inpTo.unit,
      universeFrom: inpFrom.universe,
      universeTo: inpTo.universe,
      bridgeWeights: params.bridgeWeights,
      strictFactualMode: strictFactual,
      verifyScopeReceipt: params.verifyScopeReceipt,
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
