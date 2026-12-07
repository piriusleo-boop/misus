/**
 * MISUS — MathematicalKernel (ED11 — P11, NC13, §20, §21)
 * Domain-hardened mathematical & logical library faithful to SATYA 2.0 F01–F23:
 *  - Strict type & finiteness guards (never silently coerces floats, booleans, null, NaN, or strings — F04)
 *  - ExactRational (BigInt + exact decimal string parsing, zero silent Math.round)
 *  - Exact Bareiss & Leibniz determinants (strict safe integers, zero silent rounding) + rank/Ax=b consistency (F03)
 *  - Rectangularity & finiteness validated arithmetic matrix multiplication, Boolean & Ternary composition (F02)
 *  - Exact Combinatorics C(n,k), arrangements P(n,k), 2^n, 2^n−1 with safe caps (F02)
 *  - Relational Join Cardinality & N:N detection (F01/F02/MP09)
 *  - Ternary Logic {1, 0, ⊥} strict domain validation & exact bounds n+ <= N+ <= n+ + n? (F02/MP10)
 *  - Interval Arithmetic [lo, hi] with NaN/Infinity rejection, strict 0∉Y division block & F05 minimax guarantee
 *  - Numerical Calculus (F06/F08): handles a === b (integral = 0), a > b (sign flip), NEVER coerces odd n to Simpson
 *  - Economic SUS (F13): strict finiteness/horizon/cash validation, dominance quadrant BEFORE RCEI, ΔE=0 block
 *  - Hardened F04, F09, F11, F14, F15, F18, F19, F20, F21 operators + complete F01–F23 catalog
 */
import type {
  AnalyticalEnvelope,
  AnalyticalInterval,
  DataNature,
  FormulaExplanation,
  OutputKind,
  StructuredAnalyticalGap,
  TernaryValue,
} from '../../shared/contracts/misus.ts';

function assertFiniteNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F04): '${label}' exige número finito real (recebido ${String(value)} de tipo ${typeof value}).`,
    );
  }
}

function assertSafeInteger(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F04): '${label}' exige inteiro seguro exato (recebido ${String(value)}); arredondamento silencioso proibido.`,
    );
  }
}

function assertRectangularFiniteMatrix(M: unknown, label: string): asserts M is number[][] {
  if (!Array.isArray(M) || M.length === 0) {
    throw new Error(`DOMÍNIO BLOQUEADO (F02/F03): Matriz '${label}' deve ser não vazia.`);
  }
  const cols = Array.isArray(M[0]) ? M[0].length : 0;
  if (cols === 0) {
    throw new Error(`DOMÍNIO BLOQUEADO (F02/F03): Matriz '${label}' possui 0 colunas.`);
  }
  for (let i = 0; i < M.length; i++) {
    const row = M[i];
    if (!Array.isArray(row) || row.length !== cols) {
      throw new Error(
        `DOMÍNIO BLOQUEADO (F02/F03): Matriz '${label}' irregular (linha ${i} tem comprimento ${Array.isArray(row) ? row.length : 'inválido'}, esperado ${cols}).`,
      );
    }
    for (let j = 0; j < cols; j++) {
      assertFiniteNumber(row[j], `${label}[${i}][${j}]`);
    }
  }
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

/**
 * F04 — Exact rational arithmetic over ℤ × ℤ\{0}.
 * Strictly forbids silent rounding of floating-point numbers (NC13).
 */
export class ExactRational {
  public readonly num: bigint;
  public readonly den: bigint;

  constructor(num: bigint | number, den: bigint | number = 1n) {
    let n: bigint;
    let d: bigint;
    if (typeof num === 'bigint') {
      n = num;
    } else {
      assertSafeInteger(num, 'ExactRational.num');
      n = BigInt(num);
    }
    if (typeof den === 'bigint') {
      d = den;
    } else {
      assertSafeInteger(den, 'ExactRational.den');
      d = BigInt(den);
    }
    if (d === 0n) {
      throw new Error('DOMÍNIO BLOQUEADO (F04): Divisão por zero em ExactRational.');
    }
    const sign = d < 0n ? -1n : 1n;
    const g = gcdBigInt(n, d);
    this.num = (sign * n) / g;
    this.den = (sign * d) / g;
  }

  /** Parses an exact decimal literal string (e.g. "-12.345") without IEEE-754 float error (F04). */
  static fromDecimalString(raw: string): ExactRational {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    const m = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
    if (!m) {
      throw new Error(
        `DOMÍNIO BLOQUEADO (F04): Literal decimal inválido para ExactRational.fromDecimalString: '${String(raw)}'.`,
      );
    }
    const sign = m[1] === '-' ? -1n : 1n;
    const intPart = m[2];
    const fracPart = m[3] ?? '';
    const scale = 10n ** BigInt(fracPart.length);
    const digits = BigInt(`${intPart}${fracPart}`);
    return new ExactRational(sign * digits, scale);
  }

  add(o: ExactRational): ExactRational {
    return new ExactRational(this.num * o.den + o.num * this.den, this.den * o.den);
  }
  sub(o: ExactRational): ExactRational {
    return new ExactRational(this.num * o.den - o.num * this.den, this.den * o.den);
  }
  mul(o: ExactRational): ExactRational {
    return new ExactRational(this.num * o.num, this.den * o.den);
  }
  div(o: ExactRational): ExactRational {
    if (o.num === 0n) throw new Error('DOMÍNIO BLOQUEADO (F04): Divisão por zero em ExactRational.');
    return new ExactRational(this.num * o.den, this.den * o.num);
  }
  equals(o: ExactRational): boolean {
    return this.num === o.num && this.den === o.den;
  }
  toNumber(): number {
    return Number(this.num) / Number(this.den);
  }
  toString(): string {
    return this.den === 1n ? `${this.num}` : `${this.num}/${this.den}`;
  }
}

/**
 * F03 — Exact integer-preserving Bareiss determinant (BigInt).
 * Strictly validates squareness and safe integer entries (zero silent coercion).
 */
export function determinantBareiss(matrix: number[][]): bigint {
  assertRectangularFiniteMatrix(matrix, 'A');
  const n = matrix.length;
  if (matrix[0].length !== n) {
    throw new Error(`DOMÍNIO BLOQUEADO (F03): Matriz deve ser quadrada para determinante (${n}×${matrix[0].length}).`);
  }
  const M: bigint[][] = matrix.map((row, i) =>
    row.map((v, j) => {
      assertSafeInteger(v, `A[${i}][${j}] (Bareiss inteiro exato)`);
      return BigInt(v);
    }),
  );
  if (n === 1) return M[0][0];

  let sign = 1n;
  let prevPivot = 1n;
  for (let k = 0; k < n - 1; k++) {
    if (M[k][k] === 0n) {
      let swapRow = -1;
      for (let r = k + 1; r < n; r++) {
        if (M[r][k] !== 0n) {
          swapRow = r;
          break;
        }
      }
      if (swapRow === -1) return 0n;
      const tmp = M[k];
      M[k] = M[swapRow];
      M[swapRow] = tmp;
      sign = -sign;
    }
    const pivot = M[k][k];
    for (let i = k + 1; i < n; i++) {
      for (let j = k + 1; j < n; j++) {
        M[i][j] = (M[i][j] * pivot - M[i][k] * M[k][j]) / prevPivot;
      }
      M[i][k] = 0n;
    }
    prevPivot = pivot;
  }
  return sign * M[n - 1][n - 1];
}

/**
 * F03 — Exact Leibniz permutation expansion determinant (n <= 7) for independent cross-check against Bareiss.
 * Strictly requires safe integer entries (zero silent Math.round!).
 */
export function determinantLeibniz(matrix: number[][]): bigint {
  assertRectangularFiniteMatrix(matrix, 'A');
  const n = matrix.length;
  if (matrix[0].length !== n) {
    throw new Error(`DOMÍNIO BLOQUEADO (F03): Matriz deve ser quadrada para Leibniz (${n}×${matrix[0].length}).`);
  }
  if (n > 7) {
    throw new Error('DOMÍNIO BLOQUEADO (F03): Expansão de Leibniz restrita a n <= 7 por complexidade fatorial O(n!).');
  }
  const M: bigint[][] = matrix.map((row, i) =>
    row.map((v, j) => {
      assertSafeInteger(v, `A[${i}][${j}] (Leibniz exato)`);
      return BigInt(v);
    }),
  );
  const perm = Array.from({ length: n }, (_, i) => i);
  let total = 0n;

  function permute(start: number, parity: number): void {
    if (start === n) {
      let prod = parity % 2 === 0 ? 1n : -1n;
      for (let i = 0; i < n; i++) {
        prod *= M[i][perm[i]];
      }
      total += prod;
      return;
    }
    for (let i = start; i < n; i++) {
      [perm[start], perm[i]] = [perm[i], perm[start]];
      permute(start + 1, parity + (i === start ? 0 : 1));
      [perm[start], perm[i]] = [perm[i], perm[start]];
    }
  }
  permute(0, 0);
  return total;
}

export function reconcileDeterminant(matrix: number[][]): {
  bareiss: string;
  leibniz: string | null;
  reconciled: boolean;
  explanation: FormulaExplanation;
} {
  const b = determinantBareiss(matrix);
  const l = matrix.length <= 7 ? determinantLeibniz(matrix) : null;
  const reconciled = l === null ? true : b === l;
  return {
    bareiss: b.toString(),
    leibniz: l !== null ? l.toString() : null,
    reconciled,
    explanation: {
      formulaId: 'MATH-DET-RECONCILE',
      name: 'Determinante Exato (Bareiss × Leibniz)',
      expression: 'det(A) = Σ_{σ ∈ S_n} sgn(σ) ∏_{i=1}^n a_{i,σ(i)}  ≡  Algoritmo de Bareiss exato em ℤ',
      sourceRef: 'SATYA 2.0 F03 / MISUS_DATA §ED11 — MathematicalKernel',
      symbols: [
        { symbol: 'A', meaning: 'Matriz quadrada inteira n×n', unit: 'adimensional', domain: 'ℤ^{n×n}', valueUsed: `${matrix.length}×${matrix.length}` },
        { symbol: 'S_n', meaning: 'Grupo simétrico de todas as permutações de {1..n}', unit: 'conjunto', domain: '|S_n| = n!' },
        { symbol: 'sgn(σ)', meaning: 'Paridade da permutação (+1 par, -1 ímpar)', unit: 'adimensional', domain: '{-1, +1}' },
      ],
      steps: [
        `Ordem da matriz: n = ${matrix.length}.`,
        `Bareiss exato (divisão exata sem ponto flutuante): det_Bareiss(A) = ${b.toString()}.`,
        l !== null
          ? `Leibniz por permutações: det_Leibniz(A) = ${l.toString()}. Reconciliação: ${reconciled ? 'PASS (idênticos)' : 'FAIL'}.`
          : 'Ordem n > 7: verificação de Leibniz omitida por custo fatorial O(n!).',
      ],
      resultFormatted: b.toString(),
      errorBound: '0 (aritmética exata em BigInt, sem erro de arredondamento IEEE-754).',
      limitations: ['Entradas decimais devem ser convertidas em ExactRational antes de Bareiss inteiro.'],
    },
  };
}

/**
 * F03 — Exact Gaussian rank & linear system consistency Ax = b (rank(A) === rank([A|b])).
 */
export function analyzeLinearSystemConsistency(
  A: number[][],
  b: number[],
  tolerance = 1e-10,
): {
  rankA: number;
  rankAugmented: number;
  unknowns: number;
  consistent: boolean;
  uniqueSolution: boolean;
  solution: number[] | null;
  residualInfNorm: number | null;
} {
  assertRectangularFiniteMatrix(A, 'A');
  assertFiniteNumber(tolerance, 'tolerance');
  if (tolerance < 0) {
    throw new Error('DOMÍNIO BLOQUEADO (F03): tolerância de posto numérico deve ser >= 0.');
  }
  if (!Array.isArray(b) || b.length !== A.length) {
    throw new Error(`DOMÍNIO BLOQUEADO (F03): vetor b (len=${Array.isArray(b) ? b.length : 'inválido'}) incompatível com linhas de A (${A.length}).`);
  }
  b.forEach((v, i) => assertFiniteNumber(v, `b[${i}]`));

  const m = A.length;
  const n = A[0].length;
  const computeRank = (mat: number[][]): number => {
    const rows = mat.length;
    const cols = mat[0].length;
    const M = mat.map((r) => [...r]);
    let rank = 0;
    for (let col = 0; col < cols && rank < rows; col++) {
      let pivotRow = rank;
      let maxAbs = Math.abs(M[rank][col]);
      for (let r = rank + 1; r < rows; r++) {
        const av = Math.abs(M[r][col]);
        if (av > maxAbs) {
          maxAbs = av;
          pivotRow = r;
        }
      }
      if (maxAbs <= tolerance) continue;
      [M[rank], M[pivotRow]] = [M[pivotRow], M[rank]];
      const pivotVal = M[rank][col];
      for (let r = rank + 1; r < rows; r++) {
        const factor = M[r][col] / pivotVal;
        for (let c = col; c < cols; c++) {
          M[r][c] -= factor * M[rank][c];
        }
      }
      rank++;
    }
    return rank;
  };

  const augmented = A.map((row, i) => [...row, b[i]]);
  const rankA = computeRank(A);
  const rankAugmented = computeRank(augmented);
  const consistent = rankA === rankAugmented;
  const uniqueSolution = consistent && rankA === n;

  let solution: number[] | null = null;
  let residualInfNorm: number | null = null;

  if (uniqueSolution && m >= n) {
    // Solve via RREF on augmented matrix
    const M = augmented.map((r) => [...r]);
    let row = 0;
    for (let col = 0; col < n && row < m; col++) {
      let pivotRow = row;
      for (let r = row + 1; r < m; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) pivotRow = r;
      }
      if (Math.abs(M[pivotRow][col]) <= tolerance) continue;
      [M[row], M[pivotRow]] = [M[pivotRow], M[row]];
      const pv = M[row][col];
      for (let c = col; c <= n; c++) M[row][c] /= pv;
      for (let r = 0; r < m; r++) {
        if (r === row) continue;
        const f = M[r][col];
        for (let c = col; c <= n; c++) M[r][c] -= f * M[row][c];
      }
      row++;
    }
    solution = Array.from({ length: n }, (_, i) => M[i][n]);
    let maxRes = 0;
    for (let i = 0; i < m; i++) {
      let ax = 0;
      for (let j = 0; j < n; j++) ax += A[i][j] * solution[j];
      maxRes = Math.max(maxRes, Math.abs(b[i] - ax));
    }
    residualInfNorm = maxRes;
  }

  return {
    rankA,
    rankAugmented,
    unknowns: n,
    consistent,
    uniqueSolution,
    solution,
    residualInfNorm,
  };
}

/**
 * F02 — Arithmetic matrix multiplication vs Boolean composition (strictly rectangular & finite)
 */
export function multiplyMatricesArithmetic(A: number[][], B: number[][]): number[][] {
  assertRectangularFiniteMatrix(A, 'A');
  assertRectangularFiniteMatrix(B, 'B');
  if (A[0].length !== B.length) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F02): Dimensões incompatíveis para multiplicação aritmética A(${A.length}×${A[0].length}) × B(${B.length}×${B[0].length}).`,
    );
  }
  const m = A.length;
  const kDim = A[0].length;
  const n = B[0].length;
  const C: number[][] = Array.from({ length: m }, () => Array(n).fill(0));
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < kDim; k++) s += A[i][k] * B[k][j];
      C[i][j] = s;
    }
  }
  return C;
}

export function composeMatricesBoolean(A: number[][], B: number[][]): number[][] {
  assertRectangularFiniteMatrix(A, 'A');
  assertRectangularFiniteMatrix(B, 'B');
  if (A[0].length !== B.length) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F02): Dimensões incompatíveis para composição booleana A(${A.length}×${A[0].length}) ∘ B(${B.length}×${B[0].length}).`,
    );
  }
  const m = A.length;
  const kDim = A[0].length;
  const n = B[0].length;
  const C: number[][] = Array.from({ length: m }, () => Array(n).fill(0));
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      let found = 0;
      for (let k = 0; k < kDim; k++) {
        if (A[i][k] !== 0 && B[k][j] !== 0) {
          found = 1;
          break;
        }
      }
      C[i][j] = found;
    }
  }
  return C;
}

/**
 * F02 — Ternary relational composition A ∘_3 B over {1, 0, ⊥}
 * A confirmed path (1 ∧ 1) proves existence (1); otherwise any unknown path propagates '⊥'.
 */
export function composeMatricesTernary(A: TernaryValue[][], B: TernaryValue[][]): TernaryValue[][] {
  if (!Array.isArray(A) || A.length === 0 || !Array.isArray(B) || B.length === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (F02): Matrizes ternárias devem ser não vazias.');
  }
  const colsA = A[0].length;
  const colsB = B[0].length;
  if (colsA === 0 || colsB === 0 || colsA !== B.length) {
    throw new Error('DOMÍNIO BLOQUEADO (F02): Dimensões incompatíveis para composição ternária.');
  }
  for (const row of A) {
    if (row.length !== colsA) throw new Error('DOMÍNIO BLOQUEADO (F02): Matriz ternária A irregular.');
    for (const v of row) assertTernaryValue(v);
  }
  for (const row of B) {
    if (row.length !== colsB) throw new Error('DOMÍNIO BLOQUEADO (F02): Matriz ternária B irregular.');
    for (const v of row) assertTernaryValue(v);
  }

  return A.map((rowA) =>
    Array.from({ length: colsB }, (_, j) => {
      let acc: TernaryValue = 0;
      for (let k = 0; k < colsA; k++) {
        acc = ternaryOr(acc, ternaryAnd(rowA[k], B[k][j]));
      }
      return acc;
    }),
  );
}

/**
 * F02 — Exact Combinatorics (BigInt) with safe domain cap
 */
const MAX_COMBINATORICS_N = 1024;

export function combinationsExact(n: number, k: number): {
  cnk: string;
  arrangementsPnk: string;
  subsetsTotal: string;
  nonEmptySubsets: string;
  explanation: FormulaExplanation;
} {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(k) || n < 0 || k < 0 || k > n) {
    throw new Error(`DOMÍNIO BLOQUEADO (F02): C(n,k) requer inteiros seguros com 0 ≤ k ≤ n (recebido n=${n}, k=${k}).`);
  }
  if (n > MAX_COMBINATORICS_N) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F02): n=${n} excede o limite seguro de enumeração exata (${MAX_COMBINATORICS_N}).`,
    );
  }
  const kk = Math.min(k, n - k);
  let num = 1n;
  let den = 1n;
  for (let i = 1; i <= kk; i++) {
    num *= BigInt(n - kk + i);
    den *= BigInt(i);
  }
  const cnk = num / den;
  let pnk = 1n;
  for (let i = 0; i < k; i++) {
    pnk *= BigInt(n - i);
  }
  const pow2 = 1n << BigInt(n);
  const nonEmpty = pow2 - 1n;

  return {
    cnk: cnk.toString(),
    arrangementsPnk: pnk.toString(),
    subsetsTotal: pow2.toString(),
    nonEmptySubsets: nonEmpty.toString(),
    explanation: {
      formulaId: 'MATH-COMBINATORICS',
      name: 'Combinatória Exata: C(n,k), P(n,k), 2^n e 2^n − 1',
      expression: 'C(n,k) = n! / (k!(n−k)!);  P(n,k) = n!/(n−k)!;  |𝒫(S)| = 2^n;  |𝒫(S) \\ {∅}| = 2^n − 1',
      sourceRef: 'SATYA 2.0 F02 / MISUS_DATA §ED11 — Combinatória de cruzamentos',
      symbols: [
        { symbol: 'n', meaning: 'Número total de elementos/matrizes', unit: 'unidades', domain: `0 ≤ n ≤ ${MAX_COMBINATORICS_N}`, valueUsed: String(n) },
        { symbol: 'k', meaning: 'Tamanho do subconjunto selecionado', unit: 'unidades', domain: '0 ≤ k ≤ n', valueUsed: String(k) },
        { symbol: 'C(n,k)', meaning: 'Coeficiente binomial exato', unit: 'combinações', domain: 'ℤ_{≥1}', valueUsed: cnk.toString() },
      ],
      steps: [
        `C(${n}, ${k}) = ${cnk.toString()} | P(${n}, ${k}) = ${pnk.toString()} em aritmética BigInt exata.`,
        `Total de subconjuntos 2^${n} = ${pow2.toString()}.`,
        `Subconjuntos não vazios 2^${n} − 1 = ${nonEmpty.toString()}.`,
      ],
      resultFormatted: `C(${n},${k}) = ${cnk.toString()} | 2^n = ${pow2.toString()} | 2^n−1 = ${nonEmpty.toString()}`,
      errorBound: '0 (exato em BigInt).',
      limitations: ['Para n=20 matrizes, 2^20−1 = 1.048.575 combinações não vazias; exige seleção dirigida via rotas R-A..R-T.'],
    },
  };
}

/**
 * F01/F02 — Relational Join Cardinality & N:N Detection (MP09)
 */
export function analyzeRelationalJoin(
  leftKeys: string[],
  rightKeys: string[],
): {
  cardinality: '1:1' | '1:N' | 'N:1' | 'N:N';
  manyToManyDetected: boolean;
  outputRowCount: number;
  unmatchedLeft: number;
  unmatchedRight: number;
  status: 'PASS' | 'FAIL';
  warning: string;
} {
  const leftCounts = new Map<string, number>();
  const rightCounts = new Map<string, number>();
  for (const k of leftKeys) leftCounts.set(k, (leftCounts.get(k) ?? 0) + 1);
  for (const k of rightKeys) rightCounts.set(k, (rightCounts.get(k) ?? 0) + 1);

  let leftDup = false;
  let rightDup = false;
  let outputRowCount = 0;
  let unmatchedLeft = 0;
  let unmatchedRight = 0;

  for (const [k, lc] of leftCounts.entries()) {
    const rc = rightCounts.get(k) ?? 0;
    if (rc === 0) {
      unmatchedLeft += lc;
    } else {
      if (lc > 1) leftDup = true;
      if (rc > 1) rightDup = true;
      outputRowCount += lc * rc;
    }
  }
  for (const [k, rc] of rightCounts.entries()) {
    if (!leftCounts.has(k)) unmatchedRight += rc;
  }

  const cardinality: '1:1' | '1:N' | 'N:1' | 'N:N' =
    leftDup && rightDup ? 'N:N' : rightDup ? '1:N' : leftDup ? 'N:1' : '1:1';
  const manyToManyDetected = cardinality === 'N:N';

  return {
    cardinality,
    manyToManyDetected,
    outputRowCount,
    unmatchedLeft,
    unmatchedRight,
    status: manyToManyDetected ? 'FAIL' : 'PASS',
    warning: manyToManyDetected
      ? `BLOQUEIO MP09 (N:N): Junção produz multiplicação cartesiana (${outputRowCount} linhas). Agregue ou especifique chave composta antes de cruzar.`
      : `Junção ${cardinality} válida (${outputRowCount} linhas resultantes).`,
  };
}

/**
 * F02 — Ternary Logic {1, 0, ⊥} and Exact Bounds n+ <= N+ <= n+ + n? (MP10)
 */
function assertTernaryValue(v: unknown): asserts v is TernaryValue {
  if (v !== 1 && v !== 0 && v !== '⊥') {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F02/F04): Valor ternário inválido '${String(v)}'; domínio fechado estrito é {1, 0, '⊥'}.`,
    );
  }
}

export function ternaryAnd(a: TernaryValue, b: TernaryValue): TernaryValue {
  assertTernaryValue(a);
  assertTernaryValue(b);
  if (a === 0 || b === 0) return 0;
  if (a === 1 && b === 1) return 1;
  return '⊥';
}

export function ternaryOr(a: TernaryValue, b: TernaryValue): TernaryValue {
  assertTernaryValue(a);
  assertTernaryValue(b);
  if (a === 1 || b === 1) return 1;
  if (a === 0 && b === 0) return 0;
  return '⊥';
}

export function ternaryNot(a: TernaryValue): TernaryValue {
  assertTernaryValue(a);
  if (a === 1) return 0;
  if (a === 0) return 1;
  return '⊥';
}

export function evaluateTernaryBounds(values: TernaryValue[]): {
  nPositive: number;
  nZero: number;
  nUnknown: number;
  total: number;
  lowerBoundNPlus: number;
  upperBoundNPlus: number;
  inequalityStatement: string;
  explanation: FormulaExplanation;
} {
  if (!Array.isArray(values)) {
    throw new Error('DOMÍNIO BLOQUEADO (F02): evaluateTernaryBounds exige vetor de valores em {1, 0, ⊥}.');
  }
  let nPositive = 0;
  let nZero = 0;
  let nUnknown = 0;
  for (const v of values) {
    assertTernaryValue(v);
    if (v === 1) nPositive++;
    else if (v === 0) nZero++;
    else nUnknown++;
  }
  const lowerBoundNPlus = nPositive;
  const upperBoundNPlus = nPositive + nUnknown;

  return {
    nPositive,
    nZero,
    nUnknown,
    total: values.length,
    lowerBoundNPlus,
    upperBoundNPlus,
    inequalityStatement: `${lowerBoundNPlus} ≤ N+ ≤ ${upperBoundNPlus} (n+ = ${nPositive}, n0 = ${nZero}, n? = ${nUnknown})`,
    explanation: {
      formulaId: 'LOGIC-TERNARY-BOUNDS',
      name: 'Predicados Ternários {1, 0, ⊥} e Limites Exatos de Contagem',
      expression: 'n+ ≤ N+ ≤ n+ + n?, onde n+ = |{i : v_i = 1}| e n? = |{i : v_i = ⊥}|',
      sourceRef: 'SATYA 2.0 F02 & MISUS §15 — Lógica Ternária',
      symbols: [
        { symbol: '1', meaning: 'Predicado verdadeiro observado', unit: 'booleano estendido', domain: '{1, 0, ⊥}', valueUsed: `${nPositive} casos` },
        { symbol: '0', meaning: 'Predicado falso observado', unit: 'booleano estendido', domain: '{1, 0, ⊥}', valueUsed: `${nZero} casos` },
        { symbol: '⊥', meaning: 'Indeterminado / ausente (nunca convertido em 0)', unit: 'booleano estendido', domain: '{1, 0, ⊥}', valueUsed: `${nUnknown} casos` },
        { symbol: 'N+', meaning: 'Verdadeiro total populacional desconhecido', unit: 'contagem', domain: '[n+, n+ + n?]' },
      ],
      steps: [
        `Contagens exatas sobre ${values.length} registros: n+ = ${nPositive}, n0 = ${nZero}, n? = ${nUnknown}.`,
        `Limite inferior (todos os ⊥ fossem 0): ${lowerBoundNPlus}.`,
        `Limite superior (todos os ⊥ fossem 1): ${upperBoundNPlus}.`,
      ],
      resultFormatted: `${lowerBoundNPlus} ≤ N+ ≤ ${upperBoundNPlus}`,
      errorBound: `Largura de indeterminação = ${nUnknown} unidades (${values.length > 0 ? ((nUnknown / values.length) * 100).toFixed(1) : '0.0'}%).`,
      limitations: ['Indeterminações ⊥ não podem ser reduzidas sem coleta primária ou hipótese explícita de imputação.'],
    },
  };
}

/**
 * F05 — Interval Arithmetic [lo, hi] with strict finiteness, non-empty, & zero-division guards
 */
export interface ClosedInterval {
  lo: number;
  hi: number;
}

function assertValidInterval(iv: ClosedInterval, label: string): void {
  if (!iv || typeof iv !== 'object') {
    throw new Error(`DOMÍNIO BLOQUEADO (F05): Intervalo '${label}' ausente.`);
  }
  assertFiniteNumber(iv.lo, `${label}.lo`);
  assertFiniteNumber(iv.hi, `${label}.hi`);
  if (iv.lo > iv.hi) {
    throw new Error(`DOMÍNIO BLOQUEADO (F05): Intervalo '${label}' inválido ([${iv.lo}, ${iv.hi}]: lo > hi).`);
  }
}

export function intervalOp(
  a: ClosedInterval,
  b: ClosedInterval,
  op: 'ADD' | 'SUB' | 'MUL' | 'DIV',
): ClosedInterval {
  assertValidInterval(a, 'a');
  assertValidInterval(b, 'b');
  switch (op) {
    case 'ADD':
      return { lo: a.lo + b.lo, hi: a.hi + b.hi };
    case 'SUB':
      return { lo: a.lo - b.hi, hi: a.hi - b.lo };
    case 'MUL': {
      const p = [a.lo * b.lo, a.lo * b.hi, a.hi * b.lo, a.hi * b.hi];
      return { lo: Math.min(...p), hi: Math.max(...p) };
    }
    case 'DIV': {
      if (b.lo <= 0 && b.hi >= 0) {
        throw new Error('DOMÍNIO BLOQUEADO (F05): Divisão por intervalo contendo zero (0 ∈ [b_lo, b_hi]).');
      }
      return intervalOp(a, { lo: 1 / b.hi, hi: 1 / b.lo }, 'MUL');
    }
    default:
      throw new Error(`DOMÍNIO BLOQUEADO (F05): Operador intervalar desconhecido '${String(op)}'.`);
  }
}

/**
 * F05 — Minimax precision guarantee on Q = [l, u] for tolerance ε >= 0:
 * Exists point guaranteeing |a - x| <= ε iff u - l <= 2ε; minimax a* = (l+u)/2, max error (u-l)/2.
 */
export function evaluateIntervalMinimax(interval: ClosedInterval, epsilon: number): {
  precisionAchievable: boolean;
  minimaxPoint: number;
  maxAbsError: number;
  width: number;
} {
  assertValidInterval(interval, 'Q');
  assertFiniteNumber(epsilon, 'epsilon');
  if (epsilon < 0) {
    throw new Error('DOMÍNIO BLOQUEADO (F05): Tolerância ε deve satisfazer ε >= 0.');
  }
  const width = interval.hi - interval.lo;
  return {
    precisionAchievable: width <= 2 * epsilon,
    minimaxPoint: (interval.lo + interval.hi) / 2,
    maxAbsError: width / 2,
    width,
  };
}

/**
 * F06 & F08 — Central Difference & Quadrature (Midpoint, Trapezoid, Simpson 1/3)
 * Strict SATYA 2.0 F08 compliance:
 *  - a === b => integral = 0 without degenerate zero-step division
 *  - a > b => flips limits [b, a] and negates integral sign explicitly
 *  - Odd n => NEVER coerces n to n+1; Simpson returns null with explicit F08 block reason!
 */
export function numericalCalculusSuite(params: {
  fnName: 'QUADRATIC' | 'EXP_DECAY' | 'LOGISTIC';
  x0: number;
  h: number;
  a: number;
  b: number;
  n: number;
}): {
  derivativeApprox: number;
  derivativeExact: number;
  derivativeErrorAbs: number;
  midpoint: number;
  trapezoid: number;
  simpson: number | null;
  simpsonBlockedReason: string | null;
  simpsonErrorEst: number | null;
  orientationFlipped: boolean;
  degenerateZeroWidth: boolean;
  explanation: FormulaExplanation;
} {
  const { fnName, x0, h, a, b, n } = params;
  if (fnName !== 'QUADRATIC' && fnName !== 'EXP_DECAY' && fnName !== 'LOGISTIC') {
    throw new Error(`DOMÍNIO BLOQUEADO (F06/F08): Função desconhecida '${String(fnName)}'.`);
  }
  assertFiniteNumber(x0, 'x0');
  assertFiniteNumber(h, 'h');
  assertFiniteNumber(a, 'a');
  assertFiniteNumber(b, 'b');
  assertSafeInteger(n, 'n');
  if (h <= 0) throw new Error('DOMÍNIO BLOQUEADO (F06): Passo h deve ser estritamente positivo (h > 0).');
  if (n < 1 || n > 1_000_000) {
    throw new Error(`DOMÍNIO BLOQUEADO (F08): Número de subintervalos n deve ser inteiro em [1, 1000000] (recebido ${n}).`);
  }

  const f = (x: number): number => {
    if (fnName === 'QUADRATIC') return 0.5 * x * x + 2 * x + 1;
    if (fnName === 'EXP_DECAY') return Math.exp(-0.3 * x);
    return 1 / (1 + Math.exp(-x));
  };
  const dfExact = (x: number): number => {
    if (fnName === 'QUADRATIC') return x + 2;
    if (fnName === 'EXP_DECAY') return -0.3 * Math.exp(-0.3 * x);
    const s = f(x);
    return s * (1 - s);
  };

  const derivativeApprox = (f(x0 + h) - f(x0 - h)) / (2 * h);
  const derivativeExact = dfExact(x0);
  const derivativeErrorAbs = Math.abs(derivativeApprox - derivativeExact);

  const nIsEven = n % 2 === 0;
  const simpsonBlockedReason = nIsEven
    ? null
    : `DOMÍNIO BLOQUEADO (F08): Quadratura de Simpson 1/3 exige n par positivo (recebido n=${n}); coerção silenciosa proibida.`;

  // F08: a === b -> exact zero without degenerate step division
  if (a === b) {
    return {
      derivativeApprox,
      derivativeExact,
      derivativeErrorAbs,
      midpoint: 0,
      trapezoid: 0,
      simpson: nIsEven ? 0 : null,
      simpsonBlockedReason,
      simpsonErrorEst: nIsEven ? 0 : null,
      orientationFlipped: false,
      degenerateZeroWidth: true,
      explanation: {
        formulaId: 'MATH-CALCULUS-NUM',
        name: 'Diferença Central e Quadratura (F06/F08)',
        expression: "f'(x₀) ≈ [f(x₀+h) − f(x₀−h)] / (2h);  ∫_a^a f(x)dx = 0",
        sourceRef: 'SATYA 2.0 F06/F08 — Cálculo Numérico',
        symbols: [
          { symbol: 'x₀', meaning: 'Ponto de avaliação da derivada', unit: 'domínio', domain: 'ℝ', valueUsed: String(x0) },
          { symbol: 'h', meaning: 'Passo da diferença central', unit: 'domínio', domain: 'h > 0', valueUsed: String(h) },
          { symbol: '[a, b]', meaning: 'Intervalo degenerado a = b', unit: 'domínio', domain: 'a = b', valueUsed: `[${a}, ${b}]` },
        ],
        steps: [
          `Diferença central em x₀=${x0}: f'≈${derivativeApprox.toFixed(6)} (exata=${derivativeExact.toFixed(6)}, erro=${derivativeErrorAbs.toExponential(2)}).`,
          `F08: a = b = ${a} ⇒ integral exatamente 0 sem divisão por passo degenerado.`,
        ],
        resultFormatted: `f'(${x0})=${derivativeApprox.toFixed(6)} | ∫=0`,
        errorBound: 'Integral exata = 0 para a = b (F08).',
        limitations: ['Intervalo de largura nula; não executa divisão por Δx=0.'],
      },
    };
  }

  // F08: a > b -> invert limits and flip sign explicitly
  const orientationFlipped = a > b;
  const lo = orientationFlipped ? b : a;
  const hi = orientationFlipped ? a : b;
  const sign = orientationFlipped ? -1 : 1;

  const step = (hi - lo) / n;
  let midpoint = 0;
  for (let i = 0; i < n; i++) {
    midpoint += f(lo + (i + 0.5) * step);
  }
  midpoint *= step * sign;

  let trapezoid = 0.5 * (f(lo) + f(hi));
  for (let i = 1; i < n; i++) {
    trapezoid += f(lo + i * step);
  }
  trapezoid *= step * sign;

  let simpson: number | null = null;
  let simpsonErrorEst: number | null = null;
  if (nIsEven) {
    let sVal = f(lo) + f(hi);
    for (let i = 1; i < n; i++) {
      sVal += (i % 2 === 0 ? 2 : 4) * f(lo + i * step);
    }
    simpson = sVal * (step / 3) * sign;

    // Only compute Richardson coarse-grid estimate if n/2 is ALSO a valid positive even integer (zero odd coercion!)
    if (n >= 4 && (n / 2) % 2 === 0) {
      const halfN = n / 2;
      const step2 = (hi - lo) / halfN;
      let sCoarse = f(lo) + f(hi);
      for (let i = 1; i < halfN; i++) {
        sCoarse += (i % 2 === 0 ? 2 : 4) * f(lo + i * step2);
      }
      sCoarse *= (step2 / 3) * sign;
      simpsonErrorEst = Math.abs(simpson - sCoarse) / 15;
    }
  }

  return {
    derivativeApprox,
    derivativeExact,
    derivativeErrorAbs,
    midpoint,
    trapezoid,
    simpson,
    simpsonBlockedReason,
    simpsonErrorEst,
    orientationFlipped,
    degenerateZeroWidth: false,
    explanation: {
      formulaId: 'MATH-CALCULUS-NUM',
      name: 'Diferença Central e Quadratura (Ponto Médio, Trapézio e Simpson)',
      expression: "f'(x₀) ≈ [f(x₀+h) − f(x₀−h)] / (2h);  ∫_a^b f(x)dx ≈ (Δx/3)[f(x₀) + 4Σf_ímpar + 2Σf_par + f(x_n)]",
      sourceRef: 'SATYA 2.0 F06/F08 / MISUS_DATA §ED11 — Cálculo Numérico com Cota de Erro',
      symbols: [
        { symbol: 'x₀', meaning: 'Ponto de avaliação da derivada', unit: 'domínio', domain: 'ℝ', valueUsed: String(x0) },
        { symbol: 'h', meaning: 'Passo da diferença central', unit: 'domínio', domain: 'h > 0', valueUsed: String(h) },
        { symbol: '[a, b]', meaning: 'Intervalo de integração', unit: 'domínio', domain: 'ℝ', valueUsed: `[${a}, ${b}]${orientationFlipped ? ' (invertido −∫_b^a)' : ''}` },
        { symbol: 'n', meaning: 'Número de subintervalos (par obrigatório para Simpson)', unit: 'subintervalos', domain: 'ℤ_{≥1}', valueUsed: String(n) },
      ],
      steps: [
        `Diferença central em x₀=${x0}: f'≈${derivativeApprox.toFixed(6)} (exata=${derivativeExact.toFixed(6)}, erro=${derivativeErrorAbs.toExponential(2)}).`,
        ...(orientationFlipped ? [`F08: a=${a} > b=${b}; limites invertidos para [${lo}, ${hi}] com sinal negativo.`] : []),
        `Ponto médio (n=${n}): ${midpoint.toFixed(6)}.`,
        `Trapézio (n=${n}): ${trapezoid.toFixed(6)}.`,
        simpson !== null
          ? `Simpson 1/3 (n=${n}): ${simpson.toFixed(6)}${simpsonErrorEst !== null ? ` (erro estimado Richardson ≈ ${simpsonErrorEst.toExponential(2)})` : ' (estimador Richardson requer n múltiplo de 4)'}.`
          : simpsonBlockedReason!,
      ],
      resultFormatted: `f'(${x0})=${derivativeApprox.toFixed(6)} | ${simpson !== null ? `Simpson=${simpson.toFixed(6)}` : `Trapézio=${trapezoid.toFixed(6)} (Simpson bloqueado: n ímpar)`}`,
      errorBound:
        simpson !== null && simpsonErrorEst !== null
          ? `Diferença central O(h²); Trapézio/Ponto Médio O(Δx²); Simpson O(Δx⁴) ≈ ${simpsonErrorEst.toExponential(2)}.`
          : 'Diferença central O(h²); Trapézio/Ponto Médio O(Δx²). Estimador Richardson não certificado sem n múltiplo de 4.',
      limitations: ['Requer regularidade (C² para trapézio/central; C⁴ para Simpson) no intervalo [a, b].'],
    },
  };
}

export type CostEffectivenessQuadrant =
  | 'DOMINANTE_SE' // ΔE > 0, ΔC < 0
  | 'DOMINADA_NW' // ΔE < 0, ΔC > 0
  | 'TRADE_OFF_NE' // ΔE > 0, ΔC >= 0
  | 'TRADE_OFF_SW' // ΔE < 0, ΔC <= 0
  | 'INDETERMINADO_DE_ZERO'; // ΔE === 0

/**
 * F13 — Economic SUS Formulas (C, VP, ΔC, ΔE, RCEI, BML, QALY, IO_t, S_{t+1}, d_r)
 * Strictly validates all numeric domains (zero silent horizon clamping), classifies quadrant/dominance BEFORE RCEI,
 * and blocks ΔE = 0 in RCEI (MP08 / F13).
 */
export function evaluateEconomicSUS(params: {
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
}): {
  deltaC: number;
  deltaE: number;
  dominanceQuadrant: CostEffectivenessQuadrant;
  rcei: number | null;
  rceiBlockedReason: string | null;
  bml: number;
  discountFactors: number[];
  presentValueDeltaC: number;
  cashTrajectory: number[];
  minCashBalance: number;
  cashVetoTriggered: boolean;
  budgetBalance: number;
  formulas: FormulaExplanation[];
} {
  assertFiniteNumber(params.costA, 'costA');
  assertFiniteNumber(params.costB, 'costB');
  assertFiniteNumber(params.effectA, 'effectA');
  assertFiniteNumber(params.effectB, 'effectB');
  assertFiniteNumber(params.thresholdLambda, 'thresholdLambda');
  assertFiniteNumber(params.discountRate, 'discountRate');
  assertSafeInteger(params.horizonYears, 'horizonYears');
  assertFiniteNumber(params.cashInitial, 'cashInitial');
  assertFiniteNumber(params.budgetAuthorized, 'budgetAuthorized');

  if (params.thresholdLambda < 0) {
    throw new Error('DOMÍNIO BLOQUEADO (F13): Limiar λ deve satisfazer λ >= 0.');
  }
  if (params.discountRate <= -1) {
    throw new Error('DOMÍNIO BLOQUEADO (F13): Taxa de desconto r deve satisfazer r > -1.');
  }
  if (params.horizonYears < 1 || params.horizonYears > 100) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F13): Horizonte temporal T deve ser inteiro em [1, 100] (recebido ${params.horizonYears}); coerção silenciosa proibida.`,
    );
  }
  if (!Array.isArray(params.cashInflows) || !Array.isArray(params.cashOutflows)) {
    throw new Error('DOMÍNIO BLOQUEADO (F13): cashInflows e cashOutflows devem ser vetores numéricos.');
  }
  params.cashInflows.forEach((v, i) => {
    assertFiniteNumber(v, `cashInflows[${i}]`);
    if (v < 0) throw new Error(`DOMÍNIO BLOQUEADO (F13/MI15): Entrada de caixa E_${i} negativa (${v}).`);
  });
  params.cashOutflows.forEach((v, i) => {
    assertFiniteNumber(v, `cashOutflows[${i}]`);
    if (v < 0) throw new Error(`DOMÍNIO BLOQUEADO (F13/MI15): Pagamento P_${i} negativo (${v}).`);
  });

  const deltaC = params.costB - params.costA;
  const deltaE = params.effectB - params.effectA;

  // F13: Classify quadrant and dominance BEFORE computing RCEI
  const dominanceQuadrant: CostEffectivenessQuadrant =
    deltaE === 0
      ? 'INDETERMINADO_DE_ZERO'
      : deltaE > 0 && deltaC < 0
        ? 'DOMINANTE_SE'
        : deltaE < 0 && deltaC > 0
          ? 'DOMINADA_NW'
          : deltaE > 0
            ? 'TRADE_OFF_NE'
            : 'TRADE_OFF_SW';

  let rcei: number | null = null;
  let rceiBlockedReason: string | null = null;
  if (deltaE === 0) {
    rceiBlockedReason = 'DOMÍNIO BLOQUEADO (MP08/F13): ΔE = 0 impede cálculo da RCEI (divisão por zero). Utilize custo-minimização ou BML.';
  } else {
    rcei = deltaC / deltaE;
  }

  const bml = params.thresholdLambda * deltaE - deltaC;

  const years = params.horizonYears;
  const discountFactors: number[] = [];
  let pvSum = 0;
  const annualDeltaC = deltaC / years;
  for (let t = 0; t < years; t++) {
    const dr = 1 / Math.pow(1 + params.discountRate, t);
    discountFactors.push(Number(dr.toFixed(6)));
    pvSum += annualDeltaC * dr;
  }

  // Cash flow S_{t+1} = S_t + E_t - P_t
  const periods = Math.max(params.cashInflows.length, params.cashOutflows.length);
  const cashTrajectory: number[] = [params.cashInitial];
  let curr = params.cashInitial;
  for (let t = 0; t < periods; t++) {
    const inflow = params.cashInflows[t] ?? 0;
    const outflow = params.cashOutflows[t] ?? 0;
    curr = curr + inflow - outflow;
    cashTrajectory.push(Number(curr.toFixed(2)));
  }
  const minCashBalance = Math.min(...cashTrajectory);
  const cashVetoTriggered = minCashBalance < 0;
  const budgetBalance = params.budgetAuthorized - Math.max(0, deltaC);

  const formulas: FormulaExplanation[] = [
    {
      formulaId: 'ECON-RCEI',
      name: 'Razão de Custo-Efetividade Incremental (RCEI) e Quadrante de Dominância',
      expression: 'RCEI = ΔC / ΔE = (C_B − C_A) / (E_B − E_A), válida somente para ΔE ≠ 0 (interpretar quadrante antes da razão — F13)',
      sourceRef: 'SATYA 2.0 F13 / MISUS §16 / CONITEC R01–R16',
      symbols: [
        { symbol: 'ΔC', meaning: 'Custo incremental entre alternativa B e comparador A', unit: 'R$', domain: 'ℝ', valueUsed: `R$ ${deltaC.toLocaleString('pt-BR')}` },
        { symbol: 'ΔE', meaning: 'Efetividade incremental (ex.: QALY ganho)', unit: 'QALY', domain: 'ℝ \\ {0}', valueUsed: `${deltaE}` },
        { symbol: 'Quadrante', meaning: 'Dominância custo-efetividade prévia à razão (F13)', unit: 'classe', domain: 'SE/NW/NE/SW/ΔE=0', valueUsed: dominanceQuadrant },
        { symbol: 'RCEI', meaning: 'Custo por unidade adicional de efetividade', unit: 'R$/QALY', domain: 'ℝ (se ΔE ≠ 0)', valueUsed: rcei !== null ? `R$ ${rcei.toFixed(2)}/QALY` : 'BLOQUEADO (ΔE=0)' },
      ],
      steps: [
        `ΔC = ${params.costB} − ${params.costA} = ${deltaC}.`,
        `ΔE = ${params.effectB} − ${params.effectA} = ${deltaE}.`,
        `Classificação de quadrante (F13): ${dominanceQuadrant}.`,
        rcei !== null ? `RCEI = ${deltaC} / ${deltaE} = ${rcei.toFixed(2)} R$/QALY.` : rceiBlockedReason!,
      ],
      resultFormatted: rcei !== null ? `R$ ${rcei.toFixed(2)} / QALY (${dominanceQuadrant})` : 'BLOQUEADO (ΔE = 0)',
      errorBound: 'Exato em aritmética de ponto flutuante duplo; sensível à incerteza dos parâmetros.',
      limitations: ['RCEI favorável não substitui restrição de caixa (MI15), orçamento (MI14) ou capacidade (MI08).'],
    },
    {
      formulaId: 'ECON-BML',
      name: 'Benefício Monetário Líquido (BML) e Valor Presente (VP)',
      expression: 'BML = λ · ΔE − ΔC;   VP = Σ_{t=0}^{T-1} (C_t · d_r(t)),  d_r(t) = 1 / (1 + r)^t',
      sourceRef: 'SATYA 2.0 F13 / MISUS §16 / CONITEC',
      symbols: [
        { symbol: 'λ', meaning: 'Limiar de disposição a pagar de referência', unit: 'R$/QALY', domain: 'λ ≥ 0', valueUsed: `R$ ${params.thresholdLambda.toLocaleString('pt-BR')}` },
        { symbol: 'r', meaning: 'Taxa anual de desconto (padrão CONITEC: 5% a.a.)', unit: 'fração/ano', domain: 'r > -1', valueUsed: `${(params.discountRate * 100).toFixed(1)}%` },
        { symbol: 'T', meaning: 'Horizonte temporal', unit: 'anos', domain: 'ℤ_{≥1}', valueUsed: `${years}` },
      ],
      steps: [
        `BML = ${params.thresholdLambda} × ${deltaE} − ${deltaC} = R$ ${bml.toFixed(2)}.`,
        `Fatores de desconto d_r(t): [${discountFactors.join(', ')}].`,
        `Valor Presente do fluxo anualizado ΔC: R$ ${pvSum.toFixed(2)}.`,
      ],
      resultFormatted: `BML = R$ ${bml.toFixed(2)} | VP(ΔC) = R$ ${pvSum.toFixed(2)}`,
      errorBound: 'Determinístico dado λ e r; requer análise de sensibilidade em MI17.',
      limitations: ['Limiar λ é parâmetro de referência decisória e não autorização orçamentária automática.'],
    },
    {
      formulaId: 'ECON-CAIXA',
      name: 'Equação de Conservação de Fluxo de Caixa (MI15)',
      expression: 'S_{t+1} = S_t + E_t − P_t,   Veto material se ∃t : S_t < 0',
      sourceRef: 'MISUS AX09 / MI15 / LVCRETIVS:M10',
      symbols: [
        { symbol: 'S_t', meaning: 'Saldo de caixa vinculado no início do período t', unit: 'R$', domain: 'S_t ≥ 0 para viabilidade', valueUsed: `${params.cashInitial}` },
        { symbol: 'E_t', meaning: 'Entradas efetivas de caixa no período t', unit: 'R$', domain: 'ℝ_{≥0}' },
        { symbol: 'P_t', meaning: 'Pagamentos exigíveis no período t', unit: 'R$', domain: 'ℝ_{≥0}' },
      ],
      steps: [
        `Trajetória de caixa S_t: [${cashTrajectory.join(' → ')}].`,
        `Saldo mínimo de caixa: ${minCashBalance.toFixed(2)} | Saldo orçamentário MI14: ${budgetBalance.toFixed(2)}.`,
        cashVetoTriggered
          ? 'VETO ATIVADO: ruptura de caixa detectada (S_t < 0), não compensável por saldo orçamentário positivo.'
          : 'Liquidez preservada (S_t ≥ 0 em todos os períodos).',
      ],
      resultFormatted: `min(S_t) = ${minCashBalance.toFixed(2)} (${cashVetoTriggered ? 'VETO DE CAIXA' : 'PASS'})`,
      errorBound: 'Identidade contábil exata de estoque-fluxo.',
      limitations: ['Pressupõe efetivação tempestiva das entradas E_t conforme calendário vinculado.'],
    },
  ];

  return {
    deltaC,
    deltaE,
    dominanceQuadrant,
    rcei,
    rceiBlockedReason,
    bml,
    discountFactors,
    presentValueDeltaC: Number(pvSum.toFixed(2)),
    cashTrajectory,
    minCashBalance,
    cashVetoTriggered,
    budgetBalance,
    formulas,
  };
}

/**
 * F04 — Domain-hardened scalar operations (ln, sqrt, div) rejecting booleans/null/NaN/domain violations
 */
export function evaluateDomainSafeScalar(params: {
  op: 'LN' | 'SQRT' | 'DIV';
  x: unknown;
  y?: unknown;
}): { value: number; domainChecked: string } {
  assertFiniteNumber(params.x, 'x');
  if (params.op === 'LN') {
    if (params.x <= 0) {
      throw new Error(`DOMÍNIO BLOQUEADO (F04): ln(x) exige x > 0 adimensional (recebido ${params.x}).`);
    }
    return { value: Math.log(params.x), domainChecked: 'x > 0' };
  }
  if (params.op === 'SQRT') {
    if (params.x < 0) {
      throw new Error(`DOMÍNIO BLOQUEADO (F04): √x exige x >= 0 (recebido ${params.x}).`);
    }
    return { value: Math.sqrt(params.x), domainChecked: 'x >= 0' };
  }
  if (params.op === 'DIV') {
    assertFiniteNumber(params.y, 'y');
    if (params.y === 0) {
      throw new Error('DOMÍNIO BLOQUEADO (F04): Divisão por zero (y = 0).');
    }
    return { value: params.x / params.y, domainChecked: 'y ≠ 0' };
  }
  throw new Error(`DOMÍNIO BLOQUEADO (F04): Operação escalar desconhecida '${String(params.op)}'.`);
}

/**
 * F09 — Geometric & Alternating Series Convergence with exact tail bounds
 */
export function evaluateGeometricSeries(a: number, r: number, N: number): {
  partialSum: number;
  infiniteSum: number;
  tailBoundAbs: number;
} {
  assertFiniteNumber(a, 'a');
  assertFiniteNumber(r, 'r');
  assertSafeInteger(N, 'N');
  if (N < 0) throw new Error('DOMÍNIO BLOQUEADO (F09): N deve ser inteiro >= 0.');
  if (Math.abs(r) >= 1) {
    throw new Error(`DOMÍNIO BLOQUEADO (F09): Série geométrica exige |r| < 1 para convergência (recebido r=${r}).`);
  }
  const infiniteSum = a / (1 - r);
  const partialSum = N === 0 ? 0 : (a * (1 - Math.pow(r, N))) / (1 - r);
  const tailBoundAbs = (Math.abs(a) * Math.pow(Math.abs(r), N)) / (1 - Math.abs(r));
  return { partialSum, infiniteSum, tailBoundAbs };
}

/**
 * F11 — Descriptive statistics with strict domain guards (n >= 1 for mean, n >= 2 for sample variance, x0 != 0 for relative change)
 */
export function evaluateDescriptiveStats(values: number[]): {
  n: number;
  mean: number;
  sampleVariance: number;
  sampleSd: number;
  standardErrorMean: number;
} {
  if (!Array.isArray(values) || values.length < 2) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (F11): Variância amostral s² = Σ(x_i−x̄)²/(n−1) exige n ≥ 2 (recebido n=${Array.isArray(values) ? values.length : 0}).`,
    );
  }
  values.forEach((v, i) => assertFiniteNumber(v, `values[${i}]`));
  const n = values.length;
  const mean = values.reduce((acc, v) => acc + v, 0) / n;
  const ss = values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0);
  const sampleVariance = ss / (n - 1);
  const sampleSd = Math.sqrt(sampleVariance);
  return {
    n,
    mean,
    sampleVariance,
    sampleSd,
    standardErrorMean: sampleSd / Math.sqrt(n),
  };
}

/**
 * F14 & F15 — Probability (Bayes) & Information (Shannon Entropy H, TV, KL, JS) with strict boundary guards
 */
export function evaluateBayesPosterior(pEGivenH: number, pH: number, pE: number): number {
  assertFiniteNumber(pEGivenH, 'P(E|H)');
  assertFiniteNumber(pH, 'P(H)');
  assertFiniteNumber(pE, 'P(E)');
  if (pEGivenH < 0 || pEGivenH > 1 || pH < 0 || pH > 1 || pE <= 0 || pE > 1) {
    throw new Error('DOMÍNIO BLOQUEADO (F14): Bayes exige P(E|H), P(H) ∈ [0,1] e denominador P(E) ∈ (0,1].');
  }
  const post = (pEGivenH * pH) / pE;
  if (post > 1 + 1e-12) {
    throw new Error(`DOMÍNIO BLOQUEADO (F14): Inconsistência probabilística — P(E|H)P(H) > P(E) (posterior=${post}).`);
  }
  return Math.min(1, post);
}

export function evaluateInformationMetrics(p: number[], q?: number[]): {
  entropyH: number;
  maxEntropyLnK: number;
  normalizedEntropy: number | null;
  totalVariation: number | null;
  klDivergence: number | null;
  jsDivergence: number | null;
} {
  if (!Array.isArray(p) || p.length === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (F15): Distribuição p deve ser não vazia.');
  }
  let sumP = 0;
  for (let i = 0; i < p.length; i++) {
    assertFiniteNumber(p[i], `p[${i}]`);
    if (p[i] < 0) throw new Error(`DOMÍNIO BLOQUEADO (F15): Probabilidade negativa em p[${i}]=${p[i]}.`);
    sumP += p[i];
  }
  if (Math.abs(sumP - 1) > 1e-6) {
    throw new Error(`DOMÍNIO BLOQUEADO (F15): Distribuição p não normalizada (Σp_i = ${sumP.toFixed(6)} ≠ 1).`);
  }

  let entropyH = 0;
  for (const pi of p) {
    if (pi > 0) entropyH -= pi * Math.log(pi); // 0 ln 0 = 0
  }
  const k = p.length;
  const maxEntropyLnK = Math.log(k);
  // F15: k = 1 => H = 0, NEVER divide by ln(1) = 0!
  const normalizedEntropy = k === 1 ? null : entropyH / maxEntropyLnK;

  if (q === undefined) {
    return {
      entropyH,
      maxEntropyLnK,
      normalizedEntropy,
      totalVariation: null,
      klDivergence: null,
      jsDivergence: null,
    };
  }

  if (!Array.isArray(q) || q.length !== p.length) {
    throw new Error('DOMÍNIO BLOQUEADO (F15): Distribuição q deve ter a mesma partição/comprimento que p.');
  }
  let sumQ = 0;
  for (let i = 0; i < q.length; i++) {
    assertFiniteNumber(q[i], `q[${i}]`);
    if (q[i] < 0) throw new Error(`DOMÍNIO BLOQUEADO (F15): Probabilidade negativa em q[${i}]=${q[i]}.`);
    sumQ += q[i];
  }
  if (Math.abs(sumQ - 1) > 1e-6) {
    throw new Error(`DOMÍNIO BLOQUEADO (F15): Distribuição q não normalizada (Σq_i = ${sumQ.toFixed(6)} ≠ 1).`);
  }

  let tv = 0;
  let kl = 0;
  let js = 0;
  for (let i = 0; i < k; i++) {
    tv += 0.5 * Math.abs(p[i] - q[i]);
    if (p[i] > 0) {
      if (q[i] === 0) {
        kl = Number.POSITIVE_INFINITY;
      } else if (Number.isFinite(kl)) {
        kl += p[i] * Math.log(p[i] / q[i]);
      }
    }
    const m = 0.5 * (p[i] + q[i]);
    if (p[i] > 0) js += 0.5 * p[i] * Math.log(p[i] / m);
    if (q[i] > 0) js += 0.5 * q[i] * Math.log(q[i] / m);
  }

  return {
    entropyH,
    maxEntropyLnK,
    normalizedEntropy,
    totalVariation: tv,
    klDivergence: kl,
    jsDivergence: js,
  };
}

/**
 * F18 & F19 — Selective Failure Control (R_sel, C > 0) & Exact Zero-Error Upper Bound U = 1 - δ^(1/m)
 */
export function evaluateSelectiveFailureControl(params: {
  pErrorBase: number;
  aPassGivenError: number;
  bPassGivenClean: number;
}): {
  coverageC: number;
  selectiveRiskRsel: number;
  incidentRiskRinc: number;
  improvesOverBaseRate: boolean;
} {
  const { pErrorBase: p, aPassGivenError: a, bPassGivenClean: b } = params;
  assertFiniteNumber(p, 'p');
  assertFiniteNumber(a, 'a');
  assertFiniteNumber(b, 'b');
  if (p <= 0 || p >= 1) {
    throw new Error(`DOMÍNIO BLOQUEADO (F18): Taxa base p exige 0 < p < 1 (recebido ${p}).`);
  }
  if (a < 0 || a > 1 || b < 0 || b > 1) {
    throw new Error('DOMÍNIO BLOQUEADO (F18): Condicionais a e b devem estar em [0, 1].');
  }
  const coverageC = p * a + (1 - p) * b;
  if (coverageC <= 0) {
    throw new Error('DOMÍNIO BLOQUEADO (F18): Cobertura C = 0 torna risco seletivo R_sel indefinido (nunca zero).');
  }
  const incidentRiskRinc = p * a;
  const selectiveRiskRsel = incidentRiskRinc / coverageC;
  return {
    coverageC,
    selectiveRiskRsel,
    incidentRiskRinc,
    improvesOverBaseRate: a < b,
  };
}

export function evaluateZeroErrorUpperBoundF19(mReleased: number, delta: number): {
  upperBoundU: number;
  zeroErrorDoesNotProveZeroRisk: true;
} {
  assertSafeInteger(mReleased, 'mReleased');
  assertFiniteNumber(delta, 'delta');
  if (mReleased <= 0) {
    throw new Error('DOMÍNIO BLOQUEADO (F19): m = 0 não é estimável nem certificável.');
  }
  if (delta <= 0 || delta >= 1) {
    throw new Error('DOMÍNIO BLOQUEADO (F19): Nível δ exige 0 < δ < 1.');
  }
  return {
    upperBoundU: 1 - Math.pow(delta, 1 / mReleased),
    zeroErrorDoesNotProveZeroRisk: true,
  };
}

/**
 * F20 — Discrete Markov finite-horizon reachability u^(h) with strict stochastic-matrix validation
 */
export function evaluateMarkovReachability(
  P: number[][],
  failureStates: number[],
  horizonH: number,
): { reachabilityVector: number[]; horizonH: number } {
  assertRectangularFiniteMatrix(P, 'P');
  const n = P.length;
  if (P[0].length !== n) {
    throw new Error('DOMÍNIO BLOQUEADO (F20): Matriz de transição P deve ser quadrada.');
  }
  assertSafeInteger(horizonH, 'horizonH');
  if (horizonH < 0 || horizonH > 10_000) {
    throw new Error('DOMÍNIO BLOQUEADO (F20): Horizonte h deve ser inteiro em [0, 10000].');
  }
  for (let i = 0; i < n; i++) {
    let rowSum = 0;
    for (let j = 0; j < n; j++) {
      if (P[i][j] < 0) {
        throw new Error(`DOMÍNIO BLOQUEADO (F20): P[${i}][${j}] = ${P[i][j]} < 0.`);
      }
      rowSum += P[i][j];
    }
    if (Math.abs(rowSum - 1) > 1e-6) {
      throw new Error(`DOMÍNIO BLOQUEADO (F20): Linha ${i} de P não é estocástica (Σ_j P_ij = ${rowSum.toFixed(6)} ≠ 1).`);
    }
  }
  const failSet = new Set<number>();
  for (const s of failureStates) {
    assertSafeInteger(s, 'failureState');
    if (s < 0 || s >= n) {
      throw new Error(`DOMÍNIO BLOQUEADO (F20): Estado de falha ${s} fora de [0, ${n - 1}].`);
    }
    failSet.add(s);
  }
  let u: number[] = Array.from({ length: n }, (_, i) => (failSet.has(i) ? 1 : 0));
  for (let step = 0; step < horizonH; step++) {
    const next: number[] = Array.from({ length: n }, (_, i) => {
      if (failSet.has(i)) return 1;
      let sum = 0;
      for (let j = 0; j < n; j++) sum += P[i][j] * u[j];
      return sum;
    });
    u = next;
  }
  return { reachabilityVector: u, horizonH };
}

/**
 * F21 — Farkas Infeasibility Certificate verifier for Ax <= b:
 * Checks y >= 0, A^T y = 0 (within tol), and b^T y < 0.
 */
export function verifyFarkasInfeasibilityCertificate(
  A: number[][],
  b: number[],
  y: number[],
  tolerance = 1e-9,
): {
  certificateValid: boolean;
  yNonNegative: boolean;
  aTransposeYInfNorm: number;
  bDotY: number;
} {
  assertRectangularFiniteMatrix(A, 'A');
  const m = A.length;
  const n = A[0].length;
  if (!Array.isArray(b) || b.length !== m) {
    throw new Error('DOMÍNIO BLOQUEADO (F21): Dimensão de b incompatível com A.');
  }
  if (!Array.isArray(y) || y.length !== m) {
    throw new Error('DOMÍNIO BLOQUEADO (F21): Dimensão de y incompatível com A.');
  }
  b.forEach((v, i) => assertFiniteNumber(v, `b[${i}]`));
  y.forEach((v, i) => assertFiniteNumber(v, `y[${i}]`));

  const yNonNegative = y.every((v) => v >= -tolerance);
  let aTransposeYInfNorm = 0;
  for (let j = 0; j < n; j++) {
    let s = 0;
    for (let i = 0; i < m; i++) s += A[i][j] * y[i];
    aTransposeYInfNorm = Math.max(aTransposeYInfNorm, Math.abs(s));
  }
  let bDotY = 0;
  for (let i = 0; i < m; i++) bDotY += b[i] * y[i];

  const certificateValid = yNonNegative && aTransposeYInfNorm <= tolerance && bDotY < -tolerance;
  return {
    certificateValid,
    yNonNegative,
    aTransposeYInfNorm,
    bDotY,
  };
}

export interface MathFamilyCatalogEntry {
  id: string;
  name: string;
  implementedBy: string;
  domainGuards: string[];
}

/** Authoritative mapping of SATYA 2.0 F01–F23 families to hardened runtime implementations */
export const F01_F23_MATHEMATICAL_CATALOG: MathFamilyCatalogEntry[] = [
  { id: 'F01', name: 'Identidade, contagem e integração', implementedBy: 'analyzeRelationalJoin + TransformationEngine (TR02/TR03/TR07)', domainGuards: ['denominador |U| > 0', 'detecção N:N', 'chaves válidas'] },
  { id: 'F02', name: 'Cruzamento formal', implementedBy: 'multiplyMatricesArithmetic + composeMatricesBoolean + composeMatricesTernary + combinationsExact + evaluateTernaryBounds', domainGuards: ['matrizes retangulares finitas', 'domínio ternário {1,0,⊥}', '0 ≤ k ≤ n'] },
  { id: 'F03', name: 'Álgebra linear', implementedBy: 'determinantBareiss + determinantLeibniz + reconcileDeterminant + analyzeLinearSystemConsistency', domainGuards: ['matriz quadrada inteira segura', 'n ≤ 7 para Leibniz', 'rank(A)=rank([A|b])'] },
  { id: 'F04', name: 'Dimensão e domínio', implementedBy: 'ExactRational + evaluateDomainSafeScalar', domainGuards: ['zero coerção silenciosa de float/NaN/bool', 'divisão por zero bloqueada', 'ln(x>0)', 'sqrt(x>=0)'] },
  { id: 'F05', name: 'Aritmética intervalar e orçamento de erro', implementedBy: 'intervalOp + evaluateIntervalMinimax', domainGuards: ['lo ≤ hi finitos', 'bloqueio 0 ∈ [b_lo,b_hi] em DIV', 'ε >= 0'] },
  { id: 'F06', name: 'Derivada, sensibilidade e diferenciação', implementedBy: 'numericalCalculusSuite', domainGuards: ['h > 0 finito', 'x0 finito'] },
  { id: 'F07', name: 'Taylor, Lipschitz e condição', implementedBy: 'numericalCalculusSuite (cotas O(h²)/O(Δx⁴))', domainGuards: ['regularidade C²/C⁴ declarada'] },
  { id: 'F08', name: 'Integrais e quadratura', implementedBy: 'numericalCalculusSuite', domainGuards: ['a=b → 0 sem divisão por Δx=0', 'a>b inverte limites e sinal', 'Simpson bloqueia n ímpar'] },
  { id: 'F09', name: 'Séries, limites e convergência', implementedBy: 'evaluateGeometricSeries', domainGuards: ['|r| < 1', 'N inteiro >= 0'] },
  { id: 'F10', name: 'Dinâmica, balanço e estabilidade', implementedBy: 'evaluateEconomicSUS (S_{t+1}=S_t+E_t−P_t)', domainGuards: ['E_t, P_t >= 0', 'conservação estoque-fluxo'] },
  { id: 'F11', name: 'Estatística descritiva e inferência', implementedBy: 'evaluateDescriptiveStats + OECDCompositeEngine', domainGuards: ['n >= 2 para variância amostral', 'entradas finitas'] },
  { id: 'F12', name: 'Causalidade', implementedBy: 'SATYAKernel (distinção associação vs causalidade / MI04–MI05)', domainGuards: ['proíbe inferência causal sem identificação'] },
  { id: 'F13', name: 'Economia, finanças, recursos e impactos', implementedBy: 'evaluateEconomicSUS', domainGuards: ['ΔE ≠ 0 para RCEI', 'quadrante antes da razão', 'r > -1', 'λ >= 0', 'horizonte inteiro em [1,100]'] },
  { id: 'F14', name: 'Probabilidade e calibração', implementedBy: 'evaluateBayesPosterior', domainGuards: ['P ∈ [0,1]', 'P(E) > 0', 'consistência P(E|H)P(H) ≤ P(E)'] },
  { id: 'F15', name: 'Informação e estabilidade', implementedBy: 'evaluateInformationMetrics', domainGuards: ['Σp_i = 1, p_i ≥ 0', 'k=1 não divide por ln(1)=0', 'KL = +∞ se p_i>0, q_i=0'] },
  { id: 'F16', name: 'Identificabilidade e mundos admissíveis', implementedBy: 'analyzeLinearSystemConsistency + SATYAKernel', domainGuards: ['distinção solução única vs subdeterminado'] },
  { id: 'F17', name: 'Decisão sob risco e abstenção', implementedBy: 'ScenarioOptimizer + SATYAKernel (abstenção fail-closed)', domainGuards: ['custos não-negativos', 'abstenção quando vetos/insuficiência'] },
  { id: 'F18', name: 'Controle seletivo de falhas', implementedBy: 'evaluateSelectiveFailureControl', domainGuards: ['0 < p < 1', 'C > 0 (C=0 indefinido, nunca 0)', 'a < b'] },
  { id: 'F19', name: 'Garantias estatísticas condicionais e amostra', implementedBy: 'evaluateZeroErrorUpperBoundF19', domainGuards: ['m >= 1 inteiro', '0 < δ < 1', 'zero erros não prova risco zero'] },
  { id: 'F20', name: 'Sistemas, processos e alcançabilidade', implementedBy: 'evaluateMarkovReachability', domainGuards: ['P_ij >= 0', 'Σ_j P_ij = 1', 'h inteiro >= 0'] },
  { id: 'F21', name: 'Otimização com restrições rígidas', implementedBy: 'verifyFarkasInfeasibilityCertificate + evaluateScenariosPlans', domainGuards: ['y >= 0, Aᵀy=0, bᵀy<0', 'vetos rígidos não-compensatórios'] },
  { id: 'F22', name: 'Álgebra de autorização', implementedBy: 'SATYAKernel.VerificationGate', domainGuards: ['a_r, v_r, V_r(w_r), J_r(j_r)', 'produto binário sem compensação'] },
  { id: 'F23', name: 'Dependências e revogação', implementedBy: 'SATYAKernel.RevocationEngine', domainGuards: ['DAG 9 classes', 'suporte AND/OR', 'bloqueio de exportação'] },
];

/* ============================================================================
 * SEÇÃO 10: RECUPERAÇÃO MATEMÁTICA SOB DADOS PARCIAIS E ENVELOPES TIPADOS
 * Zero coerção silenciosa de null/undefined/boolean/NaN/Infinity (T01–T08, T33, T37).
 * ============================================================================ */

export function isStrictlyFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function classifyInvalidNumericInput(v: unknown): 'MISSING' | 'TYPE_ERROR' | 'VALID' {
  if (v === null || v === undefined) return 'MISSING';
  if (typeof v === 'number' && Number.isFinite(v)) return 'VALID';
  return 'TYPE_ERROR';
}

function deriveEnvelopeOrigin(natures: Array<DataNature | undefined>): {
  dataNature: DataNature | 'NONE';
  derivedFromSimulation: boolean;
} {
  const present = natures.filter((n): n is DataNature => Boolean(n));
  if (present.length === 0) return { dataNature: 'NONE', derivedFromSimulation: false };
  const hasReal = present.includes('REAL');
  const hasSynth = present.includes('SINTÉTICO') || present.includes('HÍBRIDO');
  const hasImputed = present.includes('IMPUTADO');
  if (hasReal && (hasSynth || hasImputed)) {
    return { dataNature: 'HÍBRIDO', derivedFromSimulation: hasSynth };
  }
  if (hasSynth) {
    return { dataNature: 'SINTÉTICO', derivedFromSimulation: true };
  }
  if (hasImputed) {
    return { dataNature: 'IMPUTADO', derivedFromSimulation: false };
  }
  return { dataNature: 'REAL', derivedFromSimulation: false };
}

export interface PartialSumItemInput {
  id: string;
  value: unknown;
  lowerBound?: number | null;
  upperBound?: number | null;
  dataNature?: DataNature;
  cellId?: string;
}

/**
 * T01, T02, T03, T04 + Regressão de subtotal negativo:
 * - Completo -> EXACT_VALUE
 * - Parcial com cotas finitas por parcela ausente -> INTERVAL_BOUND [S_obs + Σ lo, S_obs + Σ hi]
 * - Parcial sob domínio explicitamente não negativo (nonNegativeDomain=true e observados >= 0) -> ONE_SIDED_BOUND [S_obs, +∞)
 * - Parcial com domínio irrestrito / assinado (ou valor negativo) -> PARTIAL_SUBSET_VALUE (S_obs), NUNCA T >= S_obs!
 * - Zero coerção de boolean/NaN/Infinity/string (T37).
 */
export function evaluatePartialSumEnvelope(params: {
  targetId?: string;
  label?: string;
  items: PartialSumItemInput[];
  unit: string;
  nonNegativeDomain?: boolean;
  expectedCount?: number | null;
}): AnalyticalEnvelope & { observedSubtotal: number | null; typeErrors: string[] } {
  const targetId = params.targetId ?? 'MATH::PARTIAL_SUM';
  const label = params.label ?? 'Soma agregada com preservação de lacunas';
  const typeErrors: string[] = [];
  const validItems: Array<PartialSumItemInput & { num: number }> = [];
  const missingItems: PartialSumItemInput[] = [];
  const gaps: StructuredAnalyticalGap[] = [];

  for (const item of params.items) {
    const cls = classifyInvalidNumericInput(item.value);
    if (cls === 'VALID') {
      validItems.push({ ...item, num: item.value as number });
    } else if (cls === 'MISSING') {
      missingItems.push(item);
      gaps.push({
        gapCode: 'MISSING_ADDEND',
        targetId: `${targetId}::${item.id}`,
        reason: `Parcela '${item.id}' ausente (null/⊥); não convertida em zero.`,
        impact: 'Impede soma total pontual sem cotas documentadas.',
        recommendedAction: 'Fornecer valor verificado ou cotas válidas para a parcela ausente.',
        recommendedDatasetIds: [],
      });
    } else {
      typeErrors.push(`Parcela '${item.id}' contém tipo não numérico admissível (${typeof item.value}:${String(item.value)}).`);
      gaps.push({
        gapCode: 'TYPE_COERCION_BLOCKED',
        targetId: `${targetId}::${item.id}`,
        reason: `Valor inválido em '${item.id}' (${String(item.value)}) rejeitado sem coerção silenciosa.`,
        impact: 'Entrada inválida excluída e sinalizada como erro de domínio/tipo.',
        recommendedAction: 'Corrigir o tipo da entrada antes de recalcular.',
        recommendedDatasetIds: [],
      });
    }
  }

  const denominatorKnown =
    params.expectedCount !== undefined ? params.expectedCount !== null && params.expectedCount > 0 : params.items.length > 0;
  const expectedTotal =
    params.expectedCount !== undefined && params.expectedCount !== null ? params.expectedCount : params.items.length;

  const observedCount = validItems.filter((i) => (i.dataNature ?? 'REAL') === 'REAL').length;
  const simulatedCount = validItems.filter((i) => i.dataNature === 'SINTÉTICO' || i.dataNature === 'HÍBRIDO').length;
  const extraUnlistedMissing =
    denominatorKnown && expectedTotal > params.items.length ? expectedTotal - params.items.length : 0;
  const totalMissing = missingItems.length + typeErrors.length + extraUnlistedMissing;
  const coveragePct =
    denominatorKnown && expectedTotal > 0 ? Number(((validItems.length / expectedTotal) * 100).toFixed(2)) : null;
  const origin = deriveEnvelopeOrigin(validItems.map((i) => i.dataNature ?? 'REAL'));

  if (typeErrors.length > 0) {
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'BLOCKED',
      value: null,
      observedSubtotal: null,
      typeErrors,
      unit: params.unit,
      interval: null,
      epistemicState: 'NÃO_VERIFICADO',
      operationalStatus: 'FAIL',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: totalMissing,
      coverageDenominatorKnown: denominatorKnown,
      coveragePct,
      assumptions: [],
      domainConditions: ['Exigido número finito em cada parcela admissível (sem coerção de bool/NaN/Infinity/string).'],
      limitations: typeErrors,
      gaps,
      sourceCellIds: validItems.map((i) => i.cellId ?? i.id),
      provenanceSummary: 'Bloqueado por erro de tipo em entrada numérica.',
      formulaUsed: 'S = Σ x_i (bloqueio estrito de tipo)',
      errorCode: 'TYPE_COERCION_BLOCKED',
    };
  }

  if (validItems.length === 0) {
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'GAP_DECLARATION',
      value: null,
      observedSubtotal: null,
      typeErrors: [],
      unit: params.unit,
      interval: null,
      epistemicState: 'INSUFICIENTE',
      operationalStatus: 'INSUFFICIENT',
      dataNature: 'NONE',
      derivedFromSimulation: false,
      coverageObserved: 0,
      coverageSimulated: 0,
      coverageMissing: totalMissing,
      coverageDenominatorKnown: denominatorKnown,
      coveragePct,
      assumptions: [],
      domainConditions: [],
      limitations: ['Nenhuma parcela válida disponível; lacuna preservada sem substituição por zero.'],
      gaps,
      sourceCellIds: [],
      provenanceSummary: 'Sem base admissível para soma.',
      formulaUsed: 'S = ⊥',
      errorCode: null,
    };
  }

  const sObs = Number(validItems.reduce((acc, i) => acc + i.num, 0).toPrecision(12));
  const hasNegativeObserved = validItems.some((i) => i.num < 0);

  if (params.nonNegativeDomain === true && hasNegativeObserved) {
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'BLOCKED',
      value: null,
      observedSubtotal: sObs,
      typeErrors: [],
      unit: params.unit,
      interval: null,
      epistemicState: 'CONFLITANTE',
      operationalStatus: 'FAIL',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: totalMissing,
      coverageDenominatorKnown: denominatorKnown,
      coveragePct,
      assumptions: [],
      domainConditions: ['Domínio não negativo declarado (x_i >= 0), mas há parcela negativa observada.'],
      limitations: ['Incompatibilidade entre domínio não negativo declarado e valor observado negativo; cota T >= S_obs proibida.'],
      gaps,
      sourceCellIds: validItems.map((i) => i.cellId ?? i.id),
      provenanceSummary: 'Violação de domínio não negativo.',
      formulaUsed: 'x_i >= 0 violado',
      errorCode: 'DOMAIN_NON_NEGATIVE_VIOLATION',
    };
  }

  // Complete exact sum
  if (totalMissing === 0 && denominatorKnown) {
    const interval: AnalyticalInterval = {
      lower: sObs,
      upper: sObs,
      lowerClosed: true,
      upperClosed: true,
      unit: params.unit,
      basis: 'Soma exata sobre todas as parcelas esperadas',
    };
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'EXACT_VALUE',
      value: sObs,
      observedSubtotal: sObs,
      typeErrors: [],
      unit: params.unit,
      interval,
      epistemicState: origin.derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
      operationalStatus: 'PASS',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: 0,
      coverageDenominatorKnown: true,
      coveragePct: 100,
      assumptions: [],
      domainConditions: params.nonNegativeDomain ? ['x_i >= 0'] : ['x_i ∈ R'],
      limitations: [],
      gaps: [],
      sourceCellIds: validItems.map((i) => i.cellId ?? i.id),
      provenanceSummary: `Soma exata com ${validItems.length}/${expectedTotal} parcelas válidas.`,
      formulaUsed: 'S = Σ_{i=1}^n x_i',
      errorCode: null,
    };
  }

  // Partial sum with finite documented bounds for every missing item (and no unlisted unknown missing)
  const allMissingBounded =
    extraUnlistedMissing === 0 &&
    missingItems.length > 0 &&
    missingItems.every(
      (m) =>
        isStrictlyFiniteNumber(m.lowerBound) &&
        isStrictlyFiniteNumber(m.upperBound) &&
        m.lowerBound <= m.upperBound,
    );

  if (allMissingBounded) {
    const loMissing = missingItems.reduce((acc, m) => acc + (m.lowerBound as number), 0);
    const hiMissing = missingItems.reduce((acc, m) => acc + (m.upperBound as number), 0);
    const lower = Number((sObs + loMissing).toPrecision(12));
    const upper = Number((sObs + hiMissing).toPrecision(12));
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'INTERVAL_BOUND',
      value: sObs,
      observedSubtotal: sObs,
      typeErrors: [],
      unit: params.unit,
      interval: {
        lower,
        upper,
        lowerClosed: true,
        upperClosed: true,
        unit: params.unit,
        basis: 'Intervalo exato construído a partir do subtotal observado e cotas documentadas por parcela ausente',
      },
      epistemicState: origin.derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
      operationalStatus: 'PASS',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: totalMissing,
      coverageDenominatorKnown: denominatorKnown,
      coveragePct,
      assumptions: ['Cotas [l_j, u_j] documentadas aplicadas exclusivamente às parcelas ausentes.'],
      domainConditions: params.nonNegativeDomain ? ['x_i >= 0'] : ['l_j <= x_j <= u_j'],
      limitations: [
        `Total pontual não identificado (${totalMissing} parcela(s) ausente(s)); subtotal observado = ${sObs} ${params.unit}, intervalo garantido = [${lower}, ${upper}] ${params.unit}.`,
      ],
      gaps,
      sourceCellIds: validItems.map((i) => i.cellId ?? i.id),
      provenanceSummary: `Subtotal observado (${validItems.length} parcela(s)) + cotas documentadas para ${missingItems.length} lacuna(s).`,
      formulaUsed: 'T ∈ [S_obs + Σ l_j, S_obs + Σ u_j]',
      errorCode: null,
    };
  }

  // Partial sum under explicit non-negative domain -> one-sided lower bound T >= S_obs
  if (params.nonNegativeDomain === true) {
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'ONE_SIDED_BOUND',
      value: sObs,
      observedSubtotal: sObs,
      typeErrors: [],
      unit: params.unit,
      interval: {
        lower: sObs,
        upper: null,
        lowerClosed: true,
        upperClosed: false,
        unit: params.unit,
        basis: 'Cota inferior exata T >= S_obs sob domínio explicitamente não negativo (x_i >= 0)',
      },
      epistemicState: origin.derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
      operationalStatus: 'PASS',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: totalMissing,
      coverageDenominatorKnown: denominatorKnown,
      coveragePct,
      assumptions: ['Domínio não negativo (x_i >= 0) explicitamente válido para as parcelas ausentes.'],
      domainConditions: ['x_i >= 0'],
      limitations: [
        `Cobertura parcial (${validItems.length}${denominatorKnown ? `/${expectedTotal}` : ''}); não representa total completo, apenas subtotal observado e cota inferior T >= ${sObs} ${params.unit}.`,
      ],
      gaps,
      sourceCellIds: validItems.map((i) => i.cellId ?? i.id),
      provenanceSummary: `Subtotal observado com cota inferior T >= ${sObs} ${params.unit} (${totalMissing} lacuna(s)).`,
      formulaUsed: 'T >= S_obs (x_i >= 0)',
      errorCode: null,
    };
  }

  // Unrestricted / signed domain -> observed subtotal ONLY (NEVER T >= S_obs!)
  return {
    targetId,
    targetKind: 'MATRIX_METRIC',
    label,
    outputKind: 'PARTIAL_SUBSET_VALUE',
    value: sObs,
    observedSubtotal: sObs,
    typeErrors: [],
    unit: params.unit,
    interval: null,
    epistemicState: origin.derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
    operationalStatus: 'PASS',
    dataNature: origin.dataNature,
    derivedFromSimulation: origin.derivedFromSimulation,
    coverageObserved: observedCount,
    coverageSimulated: simulatedCount,
    coverageMissing: totalMissing,
    coverageDenominatorKnown: denominatorKnown,
    coveragePct,
    assumptions: [],
    domainConditions: ['x_i ∈ R (sinal irrestrito — cota T >= S_obs não se aplica)'],
    limitations: [
      `Subtotal restrito ao subconjunto observado (${validItems.length}${denominatorKnown ? `/${expectedTotal}` : ''}); parcelas ausentes podem ser negativas ou positivas, impedindo cota unilateral ou total completo.`,
    ],
    gaps,
    sourceCellIds: validItems.map((i) => i.cellId ?? i.id),
    provenanceSummary: `Subtotal observado em subconjunto (${validItems.length} parcelas; ${totalMissing} ausentes).`,
    formulaUsed: 'S_obs = Σ_{i ∈ Obs} x_i (subconjunto observado; sem cota para o total)',
    errorCode: null,
  };
}

export interface MatchedRatePairInput {
  id: string;
  numerator: unknown;
  denominator: unknown;
  numLower?: number | null;
  numUpper?: number | null;
  denLower?: number | null;
  denUpper?: number | null;
  dataNature?: DataNature;
  cellId?: string;
}

/**
 * T05, T06, T07 — Taxa/proporção sobre pares pareados ou intervalo exato com bloqueio de 0 ∈ [D_lo, D_hi].
 */
export function evaluateMatchedPairRate(params: {
  targetId?: string;
  label?: string;
  pairs: MatchedRatePairInput[];
  scale?: number;
  unit: string;
  isProportion?: boolean;
}): AnalyticalEnvelope & { matchedPairsCount: number; excludedUnmatchedIds: string[] } {
  const targetId = params.targetId ?? 'MATH::MATCHED_RATE';
  const label = params.label ?? 'Taxa agregada sobre pares válidos';
  const scale = params.scale ?? 1;
  if (!isStrictlyFiniteNumber(scale) || scale <= 0) {
    throw new Error('DOMÍNIO BLOQUEADO: scale deve ser número finito > 0.');
  }

  const matched: Array<MatchedRatePairInput & { num: number; den: number }> = [];
  const unmatched: MatchedRatePairInput[] = [];
  const excludedUnmatchedIds: string[] = [];
  const gaps: StructuredAnalyticalGap[] = [];
  const typeErrors: string[] = [];

  for (const p of params.pairs) {
    const nCls = classifyInvalidNumericInput(p.numerator);
    const dCls = classifyInvalidNumericInput(p.denominator);
    if (nCls === 'TYPE_ERROR' || dCls === 'TYPE_ERROR') {
      typeErrors.push(`Par '${p.id}' contém tipo não numérico inválido em numerador ou denominador.`);
      continue;
    }
    if (nCls === 'VALID' && dCls === 'VALID') {
      const num = p.numerator as number;
      const den = p.denominator as number;
      if (den <= 0 || (params.isProportion && (num < 0 || num > den))) {
        gaps.push({
          gapCode: 'INVALID_RATIO_DOMAIN',
          targetId: `${targetId}::${p.id}`,
          reason: `Par '${p.id}' violou domínio de razão/proporção (N=${num}, D=${den}).`,
          impact: 'Par excluído para evitar divisão inválida ou proporção fora de [0,1].',
          recommendedAction: 'Verificar numerador e denominador da unidade.',
          recommendedDatasetIds: [],
        });
        excludedUnmatchedIds.push(p.id);
        continue;
      }
      matched.push({ ...p, num, den });
    } else {
      unmatched.push(p);
      excludedUnmatchedIds.push(p.id);
      gaps.push({
        gapCode: 'UNMATCHED_RATIO_PAIR',
        targetId: `${targetId}::${p.id}`,
        reason: `Par '${p.id}' incompleto (numerador=${nCls}, denominador=${dCls}); excluído da taxa pareada sem coerção para zero.`,
        impact: 'Impede cálculo exato da taxa global; preserva taxa do subconjunto pareado ou intervalo.',
        recommendedAction: 'Completar numerador e denominador pareados para a unidade.',
        recommendedDatasetIds: [],
      });
    }
  }

  const totalPairs = params.pairs.length;
  const origin = deriveEnvelopeOrigin(matched.map((m) => m.dataNature ?? 'REAL'));
  const observedCount = matched.filter((m) => (m.dataNature ?? 'REAL') === 'REAL').length;
  const simulatedCount = matched.filter((m) => m.dataNature === 'SINTÉTICO' || m.dataNature === 'HÍBRIDO').length;
  const coveragePct = totalPairs > 0 ? Number(((matched.length / totalPairs) * 100).toFixed(2)) : null;

  if (typeErrors.length > 0) {
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'BLOCKED',
      value: null,
      matchedPairsCount: matched.length,
      excludedUnmatchedIds,
      unit: params.unit,
      interval: null,
      epistemicState: 'NÃO_VERIFICADO',
      operationalStatus: 'FAIL',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: totalPairs - matched.length,
      coverageDenominatorKnown: totalPairs > 0,
      coveragePct,
      assumptions: [],
      domainConditions: ['Numerador e denominador devem ser números finitos (sem coerção).'],
      limitations: typeErrors,
      gaps,
      sourceCellIds: matched.map((m) => m.cellId ?? m.id),
      provenanceSummary: 'Bloqueado por erro de tipo.',
      formulaUsed: 'R = scale * (Σ N) / (Σ D)',
      errorCode: 'TYPE_COERCION_BLOCKED',
    };
  }

  const sumN = matched.reduce((a, m) => a + m.num, 0);
  const sumD = matched.reduce((a, m) => a + m.den, 0);

  // Check if all unmatched items carry documented bounds for interval ratio (T06 / T07)
  const allUnmatchedBounded =
    unmatched.length > 0 &&
    unmatched.every(
      (u) =>
        isStrictlyFiniteNumber(u.numLower) &&
        isStrictlyFiniteNumber(u.numUpper) &&
        isStrictlyFiniteNumber(u.denLower) &&
        isStrictlyFiniteNumber(u.denUpper) &&
        u.numLower <= u.numUpper &&
        u.denLower <= u.denUpper,
    );

  if (allUnmatchedBounded) {
    const nLo = sumN + unmatched.reduce((a, u) => a + (u.numLower as number), 0);
    const nHi = sumN + unmatched.reduce((a, u) => a + (u.numUpper as number), 0);
    const dLo = sumD + unmatched.reduce((a, u) => a + (u.denLower as number), 0);
    const dHi = sumD + unmatched.reduce((a, u) => a + (u.denUpper as number), 0);

    // T07: block division when 0 ∈ [dLo, dHi]
    if (dLo <= 0 && dHi >= 0) {
      return {
        targetId,
        targetKind: 'MATRIX_METRIC',
        label,
        outputKind: 'BLOCKED',
        value: matched.length > 0 && sumD > 0 ? Number(((scale * sumN) / sumD).toPrecision(10)) : null,
        matchedPairsCount: matched.length,
        excludedUnmatchedIds,
        unit: params.unit,
        interval: null,
        epistemicState: 'INSUFICIENTE',
        operationalStatus: 'FAIL',
        dataNature: origin.dataNature,
        derivedFromSimulation: origin.derivedFromSimulation,
        coverageObserved: observedCount,
        coverageSimulated: simulatedCount,
        coverageMissing: totalPairs - matched.length,
        coverageDenominatorKnown: totalPairs > 0,
        coveragePct,
        assumptions: [],
        domainConditions: [`Denominador intervalar [${dLo}, ${dHi}] contém zero; divisão intervalar bloqueada (F05).`],
        limitations: ['0 ∈ [D_lo, D_hi]: intervalo de razão bloqueado para evitar divisão por zero.'],
        gaps,
        sourceCellIds: matched.map((m) => m.cellId ?? m.id),
        provenanceSummary: 'Divisão intervalar bloqueada por zero no intervalo do denominador.',
        formulaUsed: '[N_lo, N_hi] / [D_lo, D_hi] bloqueado (0 ∈ [D_lo, D_hi])',
        errorCode: 'ZERO_IN_DENOMINATOR_INTERVAL',
      };
    }

    const ratioIv = intervalOp({ lo: scale * nLo, hi: scale * nHi }, { lo: dLo, hi: dHi }, 'DIV');
    const matchedRate = matched.length > 0 && sumD > 0 ? Number(((scale * sumN) / sumD).toPrecision(10)) : null;
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'INTERVAL_BOUND',
      value: matchedRate,
      matchedPairsCount: matched.length,
      excludedUnmatchedIds,
      unit: params.unit,
      interval: {
        lower: Number(ratioIv.lo.toPrecision(10)),
        upper: Number(ratioIv.hi.toPrecision(10)),
        lowerClosed: true,
        upperClosed: true,
        unit: params.unit,
        basis: 'Razão intervalar exata com cotas documentadas para numerador e denominador ausentes',
      },
      epistemicState: origin.derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
      operationalStatus: 'PASS',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: totalPairs - matched.length,
      coverageDenominatorKnown: totalPairs > 0,
      coveragePct,
      assumptions: ['Cotas documentadas aplicadas a pares não pareados; 0 ∉ [D_lo, D_hi].'],
      domainConditions: [`D ∈ [${dLo}, ${dHi}], 0 ∉ [D_lo, D_hi]`],
      limitations: [`${unmatched.length} par(es) ausente(s) representados pelo intervalo garantido.`],
      gaps,
      sourceCellIds: matched.map((m) => m.cellId ?? m.id),
      provenanceSummary: `Razão intervalar sobre ${matched.length} par(es) observados + ${unmatched.length} par(es) com cotas.`,
      formulaUsed: 'scale · [Σ N_lo, Σ N_hi] / [Σ D_lo, Σ D_hi]',
      errorCode: null,
    };
  }

  if (matched.length === 0 || sumD <= 0) {
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'GAP_DECLARATION',
      value: null,
      matchedPairsCount: 0,
      excludedUnmatchedIds,
      unit: params.unit,
      interval: null,
      epistemicState: 'INSUFICIENTE',
      operationalStatus: 'INSUFFICIENT',
      dataNature: 'NONE',
      derivedFromSimulation: false,
      coverageObserved: 0,
      coverageSimulated: 0,
      coverageMissing: totalPairs,
      coverageDenominatorKnown: totalPairs > 0,
      coveragePct,
      assumptions: [],
      domainConditions: ['Exigido ao menos um par (numerador, denominador > 0) completo.'],
      limitations: ['Nenhum par completo válido para calcular taxa/proporção.'],
      gaps,
      sourceCellIds: [],
      provenanceSummary: 'Sem pares completos admissíveis.',
      formulaUsed: 'R = ⊥',
      errorCode: null,
    };
  }

  const rateVal = Number(((scale * sumN) / sumD).toPrecision(10));
  const isExact = matched.length === totalPairs;
  return {
    targetId,
    targetKind: 'MATRIX_METRIC',
    label,
    outputKind: isExact ? 'EXACT_VALUE' : 'PARTIAL_SUBSET_VALUE',
    value: rateVal,
    matchedPairsCount: matched.length,
    excludedUnmatchedIds,
    unit: params.unit,
    interval: isExact
      ? { lower: rateVal, upper: rateVal, lowerClosed: true, upperClosed: true, unit: params.unit, basis: 'Taxa exata' }
      : null,
    epistemicState: origin.derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
    operationalStatus: 'PASS',
    dataNature: origin.dataNature,
    derivedFromSimulation: origin.derivedFromSimulation,
    coverageObserved: observedCount,
    coverageSimulated: simulatedCount,
    coverageMissing: totalPairs - matched.length,
    coverageDenominatorKnown: totalPairs > 0,
    coveragePct,
    assumptions: [],
    domainConditions: ['Somente pares com numerador e denominador válidos simultaneamente (D > 0).'],
    limitations: isExact
      ? []
      : [
          `Taxa calculada apenas no subconjunto pareado (${matched.length}/${totalPairs}); ${excludedUnmatchedIds.length} unidade(s) sem par completo excluída(s) sem mistura de denominadores.`,
        ],
    gaps,
    sourceCellIds: matched.map((m) => m.cellId ?? m.id),
    provenanceSummary: isExact
      ? `Taxa exata sobre ${matched.length}/${totalPairs} pares.`
      : `Taxa no subconjunto pareado (${matched.length}/${totalPairs}); excluídos: ${excludedUnmatchedIds.join(', ')}.`,
    formulaUsed: 'R_pareado = scale · (Σ_{i ∈ P} N_i) / (Σ_{i ∈ P} D_i)',
    errorCode: null,
  };
}

/**
 * Média em subconjunto observado e média ponderada sem renormalização silenciosa de pesos ausentes.
 */
export function evaluateSubsetAndWeightedMean(params: {
  targetId?: string;
  label?: string;
  items: Array<{ id: string; value: unknown; weight?: unknown; dataNature?: DataNature }>;
  unit: string;
  weighted?: boolean;
}): AnalyticalEnvelope & { missingWeightMass: number | null; renormalizedWeights: false } {
  const targetId = params.targetId ?? 'MATH::SUBSET_MEAN';
  const label = params.label ?? (params.weighted ? 'Média ponderada sob dados parciais' : 'Média em subconjunto observado');
  const valid: Array<{ id: string; v: number; w: number; dataNature?: DataNature }> = [];
  const gaps: StructuredAnalyticalGap[] = [];
  let missingWeightMass = 0;

  for (const item of params.items) {
    const vCls = classifyInvalidNumericInput(item.value);
    const wCls = params.weighted ? classifyInvalidNumericInput(item.weight) : 'VALID';
    const wVal = params.weighted ? (wCls === 'VALID' ? (item.weight as number) : null) : 1;
    if (vCls === 'VALID' && wVal !== null && wVal > 0) {
      valid.push({ id: item.id, v: item.value as number, w: wVal, dataNature: item.dataNature });
    } else {
      if (params.weighted && isStrictlyFiniteNumber(item.weight) && item.weight > 0) {
        missingWeightMass += item.weight;
      }
      gaps.push({
        gapCode: 'MISSING_MEAN_ELEMENT',
        targetId: `${targetId}::${item.id}`,
        reason: `Item '${item.id}' ausente ou com peso inválido; não substituído por zero.`,
        impact: params.weighted
          ? 'Impede média ponderada completa sem renormalização silenciosa de pesos.'
          : 'Restringe média ao subconjunto observado.',
        recommendedAction: 'Completar valor e peso da unidade faltante.',
        recommendedDatasetIds: [],
      });
    }
  }

  const total = params.items.length;
  const origin = deriveEnvelopeOrigin(valid.map((x) => x.dataNature ?? 'REAL'));
  const observedCount = valid.filter((x) => (x.dataNature ?? 'REAL') === 'REAL').length;
  const simulatedCount = valid.filter((x) => x.dataNature === 'SINTÉTICO' || x.dataNature === 'HÍBRIDO').length;
  const coveragePct = total > 0 ? Number(((valid.length / total) * 100).toFixed(2)) : null;

  if (valid.length === 0) {
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'GAP_DECLARATION',
      value: null,
      missingWeightMass: params.weighted ? missingWeightMass : null,
      renormalizedWeights: false,
      unit: params.unit,
      interval: null,
      epistemicState: 'INSUFICIENTE',
      operationalStatus: 'INSUFFICIENT',
      dataNature: 'NONE',
      derivedFromSimulation: false,
      coverageObserved: 0,
      coverageSimulated: 0,
      coverageMissing: total,
      coverageDenominatorKnown: total > 0,
      coveragePct,
      assumptions: [],
      domainConditions: [],
      limitations: ['Nenhum valor válido disponível.'],
      gaps,
      sourceCellIds: [],
      provenanceSummary: 'Sem base admissível.',
      formulaUsed: 'x̄ = ⊥',
      errorCode: null,
    };
  }

  if (params.weighted && valid.length < total) {
    // Never silently renormalize weights when part of the weighted support is missing!
    const partialWeightedSum = valid.reduce((a, x) => a + x.v * x.w, 0);
    return {
      targetId,
      targetKind: 'MATRIX_METRIC',
      label,
      outputKind: 'GAP_DECLARATION',
      value: null,
      missingWeightMass: Number(missingWeightMass.toPrecision(10)),
      renormalizedWeights: false,
      unit: params.unit,
      interval: null,
      epistemicState: 'INSUFICIENTE',
      operationalStatus: 'INSUFFICIENT',
      dataNature: origin.dataNature,
      derivedFromSimulation: origin.derivedFromSimulation,
      coverageObserved: observedCount,
      coverageSimulated: simulatedCount,
      coverageMissing: total - valid.length,
      coverageDenominatorKnown: total > 0,
      coveragePct,
      assumptions: [],
      domainConditions: ['Proibida renormalização silenciosa de pesos quando há parcelas ausentes.'],
      limitations: [
        `Média ponderada bloqueada por lacuna de massa de peso (${missingWeightMass.toFixed(4)}); soma ponderada observada = ${partialWeightedSum.toFixed(4)} sem renormalizar pesos.`,
      ],
      gaps,
      sourceCellIds: valid.map((x) => x.id),
      provenanceSummary: `Pesos ausentes preservados sem renormalização (${valid.length}/${total} itens).`,
      formulaUsed: 'Σ w_i x_i / Σ w_i (sem renormalização silenciosa)',
      errorCode: null,
    };
  }

  const weightSum = valid.reduce((a, x) => a + x.w, 0);
  const meanVal = Number((valid.reduce((a, x) => a + x.v * x.w, 0) / weightSum).toPrecision(10));
  const isExact = valid.length === total;
  return {
    targetId,
    targetKind: 'MATRIX_METRIC',
    label,
    outputKind: isExact ? 'EXACT_VALUE' : 'PARTIAL_SUBSET_VALUE',
    value: meanVal,
    missingWeightMass: params.weighted ? 0 : null,
    renormalizedWeights: false,
    unit: params.unit,
    interval: isExact
      ? { lower: meanVal, upper: meanVal, lowerClosed: true, upperClosed: true, unit: params.unit, basis: 'Média exata' }
      : null,
    epistemicState: origin.derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
    operationalStatus: 'PASS',
    dataNature: origin.dataNature,
    derivedFromSimulation: origin.derivedFromSimulation,
    coverageObserved: observedCount,
    coverageSimulated: simulatedCount,
    coverageMissing: total - valid.length,
    coverageDenominatorKnown: total > 0,
    coveragePct,
    assumptions: [],
    domainConditions: ['Apenas valores finitos válidos incluídos.'],
    limitations: isExact ? [] : [`Média restrita ao subconjunto observado (${valid.length}/${total}).`],
    gaps,
    sourceCellIds: valid.map((x) => x.id),
    provenanceSummary: isExact
      ? `Média exata sobre ${valid.length}/${total} itens.`
      : `Média no subconjunto observado (${valid.length}/${total} itens).`,
    formulaUsed: params.weighted ? 'Σ w_i x_i / Σ w_i' : '(1/n_obs) Σ x_i',
    errorCode: null,
  };
}

/**
 * T08, T33 — Margem de restrição / déficit inevitável: M = Capacidade - Reserva - Demanda.
 * Se M_hi < 0 -> déficit inevitável comprovado mesmo com intervalos/dados parciais.
 */
export function evaluateConstraintMargin(params: {
  targetId?: string;
  label?: string;
  capacity: number | { lo: number; hi: number };
  demand: number | { lo: number; hi: number };
  reserve?: number | { lo: number; hi: number };
  unit: string;
  dataNature?: DataNature;
}): AnalyticalEnvelope & { deficitConfirmed: boolean; feasible: boolean | null } {
  const toIv = (x: number | { lo: number; hi: number }, name: string): { lo: number; hi: number } => {
    if (typeof x === 'number') {
      assertFiniteNumber(x, name);
      return { lo: x, hi: x };
    }
    assertFiniteNumber(x.lo, `${name}.lo`);
    assertFiniteNumber(x.hi, `${name}.hi`);
    if (x.lo > x.hi) throw new Error(`DOMÍNIO BLOQUEADO: ${name}.lo > ${name}.hi.`);
    return { lo: x.lo, hi: x.hi };
  };

  const cap = toIv(params.capacity, 'capacity');
  const dem = toIv(params.demand, 'demand');
  const res = toIv(params.reserve ?? 0, 'reserve');

  const marginLo = Number((cap.lo - res.hi - dem.hi).toPrecision(10));
  const marginHi = Number((cap.hi - res.lo - dem.lo).toPrecision(10));
  const isPoint = marginLo === marginHi;
  const deficitConfirmed = marginHi < 0;
  const feasible: boolean | null = deficitConfirmed ? false : marginLo >= 0 ? true : null;

  const nat = params.dataNature ?? 'REAL';
  const derivedFromSimulation = nat === 'SINTÉTICO' || nat === 'HÍBRIDO';
  const outputKind: OutputKind = isPoint ? 'EXACT_VALUE' : 'INTERVAL_BOUND';

  return {
    targetId: params.targetId ?? 'MATH::CONSTRAINT_MARGIN',
    targetKind: 'MATRIX_METRIC',
    label: params.label ?? 'Margem de restrição (Capacidade − Reserva − Demanda)',
    outputKind,
    value: isPoint ? marginLo : null,
    deficitConfirmed,
    feasible,
    unit: params.unit,
    interval: {
      lower: marginLo,
      upper: marginHi,
      lowerClosed: true,
      upperClosed: true,
      unit: params.unit,
      basis: 'Aritmética intervalar exata para M = C − R − D',
    },
    epistemicState: feasible === null ? 'INSUFICIENTE' : derivedFromSimulation ? 'ESTIMADO' : 'CALCULADO',
    operationalStatus: deficitConfirmed ? 'FAIL' : feasible === true ? 'PASS' : 'INSUFFICIENT',
    dataNature: nat,
    derivedFromSimulation,
    coverageObserved: nat === 'REAL' ? 1 : 0,
    coverageSimulated: derivedFromSimulation ? 1 : 0,
    coverageMissing: 0,
    coverageDenominatorKnown: true,
    coveragePct: 100,
    assumptions: [],
    domainConditions: ['M = C − R − D; déficit inevitável se max(M) < 0.'],
    limitations:
      feasible === null
        ? [`Margem cruza zero ([${marginLo}, ${marginHi}] ${params.unit}); viabilidade indeterminada sob a incerteza atual.`]
        : [],
    gaps: [],
    sourceCellIds: [],
    provenanceSummary: deficitConfirmed
      ? `Déficit inevitável confirmado: margem máxima ${marginHi} ${params.unit} < 0.`
      : feasible === true
        ? `Restrição satisfeita: margem mínima ${marginLo} ${params.unit} >= 0.`
        : `Viabilidade indeterminada: margem em [${marginLo}, ${marginHi}] ${params.unit}.`,
    formulaUsed: 'M = C − R − D',
    errorCode: null,
  };
}

/**
 * Balanço estoque-fluxo de filas (MI07): Q_{t+1} = Q_t + E_t - A_t - S_t (>= 0).
 * Resolve exatamente quando há 1 incógnita; abstém/declara lacuna quando há >= 2 incógnitas.
 */
export function evaluateQueueBalanceEquation(params: {
  qStart?: number | null;
  entries?: number | null;
  served?: number | null;
  exits?: number | null;
  qEnd?: number | null;
  unit?: string;
}): {
  solvedVariable: string | null;
  solvedValue: number | null;
  consistent: boolean | null;
  residual: number | null;
  outputKind: OutputKind;
  reason: string;
} {
  const vars: Array<{ key: 'qStart' | 'entries' | 'served' | 'exits' | 'qEnd'; val: unknown }> = [
    { key: 'qStart', val: params.qStart ?? null },
    { key: 'entries', val: params.entries ?? null },
    { key: 'served', val: params.served ?? null },
    { key: 'exits', val: params.exits ?? null },
    { key: 'qEnd', val: params.qEnd ?? null },
  ];
  for (const v of vars) {
    const cls = classifyInvalidNumericInput(v.val);
    if (cls === 'TYPE_ERROR') {
      return {
        solvedVariable: null,
        solvedValue: null,
        consistent: false,
        residual: null,
        outputKind: 'BLOCKED',
        reason: `Tipo inválido em ${v.key} no balanço de fila.`,
      };
    }
    if (cls === 'VALID' && (v.val as number) < 0) {
      return {
        solvedVariable: null,
        solvedValue: null,
        consistent: false,
        residual: null,
        outputKind: 'BLOCKED',
        reason: `Valor negativo (${v.val}) em ${v.key} viola não negatividade do balanço de fila.`,
      };
    }
  }
  const missing = vars.filter((v) => v.val === null);
  if (missing.length === 0) {
    const expected = (params.qStart as number) + (params.entries as number) - (params.served as number) - (params.exits as number);
    const residual = Number(((params.qEnd as number) - expected).toPrecision(10));
    const consistent = Math.abs(residual) <= 1e-6;
    return {
      solvedVariable: null,
      solvedValue: params.qEnd as number,
      consistent,
      residual,
      outputKind: consistent ? 'EXACT_VALUE' : 'BLOCKED',
      reason: consistent
        ? 'Conservação estoque-fluxo de fila verificada exatamente.'
        : `Inconsistência de conservação de fila: resíduo = ${residual}.`,
    };
  }
  if (missing.length > 1) {
    return {
      solvedVariable: null,
      solvedValue: null,
      consistent: null,
      residual: null,
      outputKind: 'GAP_DECLARATION',
      reason: `Balanço subdeterminado com ${missing.length} incógnitas (${missing.map((m) => m.key).join(', ')}); nenhum valor pontual fabricado.`,
    };
  }
  const unk = missing[0]!.key;
  let solved = 0;
  if (unk === 'qEnd') solved = (params.qStart as number) + (params.entries as number) - (params.served as number) - (params.exits as number);
  else if (unk === 'qStart') solved = (params.qEnd as number) - (params.entries as number) + (params.served as number) + (params.exits as number);
  else if (unk === 'entries') solved = (params.qEnd as number) - (params.qStart as number) + (params.served as number) + (params.exits as number);
  else if (unk === 'served') solved = (params.qStart as number) + (params.entries as number) - (params.exits as number) - (params.qEnd as number);
  else solved = (params.qStart as number) + (params.entries as number) - (params.served as number) - (params.qEnd as number);

  solved = Number(solved.toPrecision(10));
  if (solved < -1e-9) {
    return {
      solvedVariable: unk,
      solvedValue: null,
      consistent: false,
      residual: solved,
      outputKind: 'BLOCKED',
      reason: `Solução algébrica única para ${unk} resultou negativa (${solved}), violando domínio >= 0.`,
    };
  }
  return {
    solvedVariable: unk,
    solvedValue: Math.max(0, solved),
    consistent: true,
    residual: 0,
    outputKind: 'EXACT_VALUE',
    reason: `Incógnita única '${unk}' recuperada exatamente por conservação estoque-fluxo.`,
  };
}

/**
 * F16 — Identificabilidade linear de funcional c^T x sob Ax = b:
 * c^T x é unicamente identificável sse Ax = b é consistente e c ∈ row(A).
 */
export function evaluateLinearIdentifiability(
  A: number[][],
  b: number[],
  c: number[],
): {
  identifiable: boolean;
  inconsistentSystem: boolean;
  value: number | null;
  outputKind: OutputKind;
  reason: string;
} {
  assertRectangularFiniteMatrix(A, 'A');
  const m = A.length;
  const n = A[0]!.length;
  if (!Array.isArray(b) || b.length !== m || !Array.isArray(c) || c.length !== n) {
    throw new Error('DOMÍNIO BLOQUEADO (F16): Dimensões incompatíveis entre A, b e c.');
  }
  b.forEach((v, i) => assertFiniteNumber(v, `b[${i}]`));
  c.forEach((v, i) => assertFiniteNumber(v, `c[${i}]`));

  const consistency = analyzeLinearSystemConsistency(A, b);
  if (!consistency.consistent) {
    return {
      identifiable: false,
      inconsistentSystem: true,
      value: null,
      outputKind: 'BLOCKED',
      reason: 'Sistema Ax = b inconsistente; nenhum funcional c^T x é identificável.',
    };
  }

  // Test if c ∈ row(A) by checking rank(A) === rank([A; c^T]) and solving A^T λ = c
  const aTranspose: number[][] = Array.from({ length: n }, (_, j) =>
    Array.from({ length: m }, (_, i) => A[i]![j]!),
  );
  const dualCheck = analyzeLinearSystemConsistency(aTranspose, c);
  if (!dualCheck.consistent) {
    return {
      identifiable: false,
      inconsistentSystem: false,
      value: null,
      outputKind: 'GAP_DECLARATION',
      reason: 'Funcional c^T x não pertence ao espaço-linha de A (c ∉ row(A)); valor não identificável unicamente.',
    };
  }

  // Compute one particular solution λ to A^T λ = c via Gaussian elimination -> c^T x = λ^T b
  const aug = aTranspose.map((row, r) => [...row, c[r]!]);
  const tol = 1e-10;
  const pivotCols: number[] = [];
  let rowIdx = 0;
  for (let col = 0; col < m && rowIdx < n; col++) {
    let best = rowIdx;
    for (let r = rowIdx + 1; r < n; r++) {
      if (Math.abs(aug[r]![col]!) > Math.abs(aug[best]![col]!)) best = r;
    }
    if (Math.abs(aug[best]![col]!) <= tol) continue;
    [aug[rowIdx], aug[best]] = [aug[best]!, aug[rowIdx]!];
    const piv = aug[rowIdx]![col]!;
    for (let k = col; k <= m; k++) aug[rowIdx]![k]! /= piv;
    for (let r = 0; r < n; r++) {
      if (r === rowIdx) continue;
      const factor = aug[r]![col]!;
      if (Math.abs(factor) <= tol) continue;
      for (let k = col; k <= m; k++) aug[r]![k]! -= factor * aug[rowIdx]![k]!;
    }
    pivotCols.push(col);
    rowIdx++;
  }
  const lambda = new Array<number>(m).fill(0);
  for (let i = 0; i < pivotCols.length; i++) {
    lambda[pivotCols[i]!] = aug[i]![m]!;
  }
  const value = Number(lambda.reduce((acc, l, i) => acc + l * b[i]!, 0).toPrecision(10));
  return {
    identifiable: true,
    inconsistentSystem: false,
    value,
    outputKind: 'EXACT_VALUE',
    reason: 'Funcional c^T x ∈ row(A) identificado unicamente sob Ax = b.',
  };
}

/**
 * Comparação segura: base zero preserva Δ absoluto e bloqueia Δ% sem divisão por zero.
 */
export function evaluateSafeComparison(params: {
  current: unknown;
  baseline: unknown;
  unit: string;
}): {
  absoluteDiff: number | null;
  relativeDiffPct: number | null;
  outputKind: OutputKind;
  reason: string;
} {
  if (!isStrictlyFiniteNumber(params.current) || !isStrictlyFiniteNumber(params.baseline)) {
    return {
      absoluteDiff: null,
      relativeDiffPct: null,
      outputKind: 'GAP_DECLARATION',
      reason: 'Valores finitos ausentes para comparação.',
    };
  }
  const absoluteDiff = Number((params.current - params.baseline).toPrecision(10));
  if (params.baseline === 0) {
    return {
      absoluteDiff,
      relativeDiffPct: null,
      outputKind: 'PARTIAL_SUBSET_VALUE',
      reason: `Diferença absoluta calculada (${absoluteDiff} ${params.unit}); variação percentual indefinida porque o valor de referência é zero.`,
    };
  }
  const relativeDiffPct = Number((((params.current - params.baseline) / Math.abs(params.baseline)) * 100).toPrecision(10));
  return {
    absoluteDiff,
    relativeDiffPct,
    outputKind: 'EXACT_VALUE',
    reason: 'Comparação absoluta e relativa calculada exatamente.',
  };
}
