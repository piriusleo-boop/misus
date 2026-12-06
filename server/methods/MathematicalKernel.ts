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
import type { FormulaExplanation, TernaryValue } from '../../shared/contracts/misus.ts';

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
