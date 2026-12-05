/**
 * MISUS — MathematicalKernel (ED11) & Logical/Epistemological Operators (§14, §15)
 * Exact BigInt/Rational arithmetic, Bareiss & Leibniz determinants, matrix arithmetic vs boolean composition,
 * combinatorics, relational join cardinality & N:N detection, ternary logic {1, 0, ⊥} bounds,
 * central difference & quadrature (midpoint/trapezoid/Simpson) with error bounds,
 * interval arithmetic, economic SUS formulas (C, VP, ΔC, ΔE, RCEI, BML, QALY, IO_t, S_{t+1}, d_r),
 * and mandatory complete notation explanations.
 */
import type { FormulaExplanation, TernaryValue } from '../../shared/contracts/misus.ts';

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

export class ExactRational {
  public readonly num: bigint;
  public readonly den: bigint;

  constructor(num: bigint | number, den: bigint | number = 1n) {
    const n = typeof num === 'bigint' ? num : BigInt(Math.round(num));
    const d = typeof den === 'bigint' ? den : BigInt(Math.round(den));
    if (d === 0n) {
      throw new Error('DOMÍNIO BLOQUEADO: Divisão por zero em ExactRational.');
    }
    const sign = d < 0n ? -1n : 1n;
    const g = gcdBigInt(n, d);
    this.num = (sign * n) / g;
    this.den = (sign * d) / g;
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
    if (o.num === 0n) throw new Error('DOMÍNIO BLOQUEADO: Divisão por zero.');
    return new ExactRational(this.num * o.den, this.den * o.num);
  }
  toNumber(): number {
    return Number(this.num) / Number(this.den);
  }
  toString(): string {
    return this.den === 1n ? `${this.num}` : `${this.num}/${this.den}`;
  }
}

/**
 * Exact integer-preserving Bareiss determinant (BigInt)
 */
export function determinantBareiss(matrix: number[][]): bigint {
  const n = matrix.length;
  if (n === 0 || matrix.some((r) => r.length !== n)) {
    throw new Error('Matriz deve ser quadrada e não vazia para cálculo de determinante.');
  }
  const M: bigint[][] = matrix.map((row) =>
    row.map((v) => {
      if (!Number.isInteger(v)) {
        throw new Error('Bareiss inteiro exato requer entradas inteiras (converta racionais previamente).');
      }
      return BigInt(v);
    }),
  );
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
 * Exact Leibniz permutation expansion determinant (n <= 7) for independent cross-check against Bareiss
 */
export function determinantLeibniz(matrix: number[][]): bigint {
  const n = matrix.length;
  if (n === 0 || matrix.some((r) => r.length !== n)) {
    throw new Error('Matriz deve ser quadrada.');
  }
  if (n > 7) {
    throw new Error('Expansão de Leibniz restrita a n <= 7 por complexidade fatorial O(n!).');
  }
  const M = matrix.map((row) => row.map((v) => BigInt(Math.round(v))));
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
      sourceRef: 'MISUS_DATA §ED11 — MathematicalKernel',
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
      limitations: ['Entradas decimais devem ser convertidas em racionais antes de Bareiss inteiro.'],
    },
  };
}

/**
 * Arithmetic matrix multiplication vs Boolean composition
 */
export function multiplyMatricesArithmetic(A: number[][], B: number[][]): number[][] {
  if (A.length === 0 || B.length === 0 || A[0].length !== B.length) {
    throw new Error('Dimensões incompatíveis para multiplicação aritmética A × B.');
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
  if (A.length === 0 || B.length === 0 || A[0].length !== B.length) {
    throw new Error('Dimensões incompatíveis para composição booleana A ∘ B.');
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
 * Exact Combinatorics (BigInt)
 */
export function combinationsExact(n: number, k: number): {
  cnk: string;
  subsetsTotal: string;
  nonEmptySubsets: string;
  explanation: FormulaExplanation;
} {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) {
    throw new Error(`Domínio inválido para C(n,k): requer inteiros com 0 ≤ k ≤ n (recebido n=${n}, k=${k}).`);
  }
  const kk = Math.min(k, n - k);
  let num = 1n;
  let den = 1n;
  for (let i = 1; i <= kk; i++) {
    num *= BigInt(n - kk + i);
    den *= BigInt(i);
  }
  const cnk = num / den;
  const pow2 = 1n << BigInt(n);
  const nonEmpty = pow2 - 1n;

  return {
    cnk: cnk.toString(),
    subsetsTotal: pow2.toString(),
    nonEmptySubsets: nonEmpty.toString(),
    explanation: {
      formulaId: 'MATH-COMBINATORICS',
      name: 'Combinatória Exata: C(n,k), 2^n e 2^n − 1',
      expression: 'C(n,k) = n! / (k!(n−k)!);  |𝒫(S)| = 2^n;  |𝒫(S) \\ {∅}| = 2^n − 1',
      sourceRef: 'MISUS_DATA §ED11 — Combinatória de cruzamentos',
      symbols: [
        { symbol: 'n', meaning: 'Número total de elementos/matrizes', unit: 'unidades', domain: 'ℤ_{≥0}', valueUsed: String(n) },
        { symbol: 'k', meaning: 'Tamanho do subconjunto selecionado', unit: 'unidades', domain: '0 ≤ k ≤ n', valueUsed: String(k) },
        { symbol: 'C(n,k)', meaning: 'Coeficiente binomial exato', unit: 'combinações', domain: 'ℤ_{≥1}', valueUsed: cnk.toString() },
      ],
      steps: [
        `C(${n}, ${k}) calculado em aritmética BigInt exata = ${cnk.toString()}.`,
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
 * Relational Join Cardinality & N:N Detection (MP09)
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
 * Ternary Logic {1, 0, ⊥} and Exact Bounds n+ <= N+ <= n+ + n? (MP10)
 */
export function ternaryAnd(a: TernaryValue, b: TernaryValue): TernaryValue {
  if (a === 0 || b === 0) return 0;
  if (a === 1 && b === 1) return 1;
  return '⊥';
}

export function ternaryOr(a: TernaryValue, b: TernaryValue): TernaryValue {
  if (a === 1 || b === 1) return 1;
  if (a === 0 && b === 0) return 0;
  return '⊥';
}

export function ternaryNot(a: TernaryValue): TernaryValue {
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
  let nPositive = 0;
  let nZero = 0;
  let nUnknown = 0;
  for (const v of values) {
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
      sourceRef: 'SATYA 2.0 & MISUS §15 — Lógica Ternária',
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
 * Interval Arithmetic [lo, hi] with strict zero-division block
 */
export interface ClosedInterval {
  lo: number;
  hi: number;
}

export function intervalOp(
  a: ClosedInterval,
  b: ClosedInterval,
  op: 'ADD' | 'SUB' | 'MUL' | 'DIV',
): ClosedInterval {
  if (a.lo > a.hi || b.lo > b.hi) {
    throw new Error('Intervalo inválido: limite inferior maior que limite superior.');
  }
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
        throw new Error('DOMÍNIO BLOQUEADO: Divisão por intervalo contendo zero (0 ∈ [b_lo, b_hi]).');
      }
      return intervalOp(a, { lo: 1 / b.hi, hi: 1 / b.lo }, 'MUL');
    }
  }
}

/**
 * Central Difference & Quadrature (Midpoint, Trapezoid, Simpson) with Error Bounds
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
  simpson: number;
  simpsonErrorEst: number;
  explanation: FormulaExplanation;
} {
  const { fnName, x0, h, a, b } = params;
  const n = Math.max(2, params.n % 2 === 0 ? params.n : params.n + 1);
  if (h <= 0) throw new Error('Passo h deve ser estritamente positivo (h > 0).');
  if (b <= a) throw new Error('Intervalo de integração exige b > a.');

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

  const step = (b - a) / n;
  let midpoint = 0;
  for (let i = 0; i < n; i++) {
    midpoint += f(a + (i + 0.5) * step);
  }
  midpoint *= step;

  let trapezoid = 0.5 * (f(a) + f(b));
  for (let i = 1; i < n; i++) {
    trapezoid += f(a + i * step);
  }
  trapezoid *= step;

  let simpson = f(a) + f(b);
  for (let i = 1; i < n; i++) {
    simpson += (i % 2 === 0 ? 2 : 4) * f(a + i * step);
  }
  simpson *= step / 3;

  // Richardson-style comparison with n/2 for Simpson error estimate
  const halfN = Math.max(2, (n / 2) % 2 === 0 ? n / 2 : n / 2 + 1);
  const step2 = (b - a) / halfN;
  let simpsonCoarse = f(a) + f(b);
  for (let i = 1; i < halfN; i++) {
    simpsonCoarse += (i % 2 === 0 ? 2 : 4) * f(a + i * step2);
  }
  simpsonCoarse *= step2 / 3;
  const simpsonErrorEst = Math.abs(simpson - simpsonCoarse) / 15;

  return {
    derivativeApprox,
    derivativeExact,
    derivativeErrorAbs,
    midpoint,
    trapezoid,
    simpson,
    simpsonErrorEst,
    explanation: {
      formulaId: 'MATH-CALCULUS-NUM',
      name: 'Diferença Central e Quadratura (Ponto Médio, Trapézio e Simpson)',
      expression: "f'(x₀) ≈ [f(x₀+h) − f(x₀−h)] / (2h);  ∫_a^b f(x)dx ≈ (Δx/3)[f(x₀) + 4Σf_ímpar + 2Σf_par + f(x_n)]",
      sourceRef: 'MISUS_DATA §ED11 — Cálculo Numérico com Cota de Erro',
      symbols: [
        { symbol: 'x₀', meaning: 'Ponto de avaliação da derivada', unit: 'domínio', domain: 'ℝ', valueUsed: String(x0) },
        { symbol: 'h', meaning: 'Passo da diferença central', unit: 'domínio', domain: 'h > 0', valueUsed: String(h) },
        { symbol: '[a, b]', meaning: 'Intervalo fechado de integração', unit: 'domínio', domain: 'a < b', valueUsed: `[${a}, ${b}]` },
        { symbol: 'n', meaning: 'Número par de subintervalos (Simpson)', unit: 'subintervalos', domain: '2ℤ_{≥1}', valueUsed: String(n) },
      ],
      steps: [
        `Diferença central em x₀=${x0}: f'≈${derivativeApprox.toFixed(6)} (exata=${derivativeExact.toFixed(6)}, erro=${derivativeErrorAbs.toExponential(2)}).`,
        `Ponto médio (n=${n}): ${midpoint.toFixed(6)}.`,
        `Trapézio (n=${n}): ${trapezoid.toFixed(6)}.`,
        `Simpson (n=${n}): ${simpson.toFixed(6)} (erro estimado Richardson ≤ ${simpsonErrorEst.toExponential(2)}).`,
      ],
      resultFormatted: `f'(${x0})=${derivativeApprox.toFixed(6)} | Simpson=${simpson.toFixed(6)}`,
      errorBound: `Diferença central O(h²); Trapézio/Ponto Médio O(Δx²); Simpson O(Δx⁴) ≈ ${simpsonErrorEst.toExponential(2)}.`,
      limitations: ['Requer regularidade (C² para trapézio/central; C⁴ para Simpson) no intervalo [a, b].'],
    },
  };
}

/**
 * Economic SUS Formulas (C, VP, ΔC, ΔE, RCEI, BML, QALY, IO_t, S_{t+1}, d_r)
 * Strictly enforces domain constraints (blocks ΔE = 0 in RCEI — MP08!).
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
  if (params.discountRate <= -1) {
    throw new Error('DOMÍNIO BLOQUEADO: Taxa de desconto r deve satisfazer r > -1.');
  }
  const deltaC = params.costB - params.costA;
  const deltaE = params.effectB - params.effectA;
  let rcei: number | null = null;
  let rceiBlockedReason: string | null = null;
  if (deltaE === 0) {
    rceiBlockedReason = 'DOMÍNIO BLOQUEADO (MP08): ΔE = 0 impede cálculo da RCEI (divisão por zero). Utilize custo-minimização ou BML.';
  } else {
    rcei = deltaC / deltaE;
  }

  const bml = params.thresholdLambda * deltaE - deltaC;

  const years = Math.max(1, Math.min(30, Math.round(params.horizonYears)));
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
      name: 'Razão de Custo-Efetividade Incremental (RCEI)',
      expression: 'RCEI = ΔC / ΔE = (C_B − C_A) / (E_B − E_A), válida somente para ΔE ≠ 0',
      sourceRef: 'MISUS §16 / CONITEC R01–R16',
      symbols: [
        { symbol: 'ΔC', meaning: 'Custo incremental entre alternativa B e comparador A', unit: 'R$', domain: 'ℝ', valueUsed: `R$ ${deltaC.toLocaleString('pt-BR')}` },
        { symbol: 'ΔE', meaning: 'Efetividade incremental (ex.: QALY ganho)', unit: 'QALY', domain: 'ℝ \\ {0}', valueUsed: `${deltaE}` },
        { symbol: 'RCEI', meaning: 'Custo por unidade adicional de efetividade', unit: 'R$/QALY', domain: 'ℝ (se ΔE ≠ 0)', valueUsed: rcei !== null ? `R$ ${rcei.toFixed(2)}/QALY` : 'BLOQUEADO (ΔE=0)' },
      ],
      steps: [
        `ΔC = ${params.costB} − ${params.costA} = ${deltaC}.`,
        `ΔE = ${params.effectB} − ${params.effectA} = ${deltaE}.`,
        rcei !== null ? `RCEI = ${deltaC} / ${deltaE} = ${rcei.toFixed(2)} R$/QALY.` : rceiBlockedReason!,
      ],
      resultFormatted: rcei !== null ? `R$ ${rcei.toFixed(2)} / QALY` : 'BLOQUEADO (ΔE = 0)',
      errorBound: 'Exato em aritmética de ponto flutuante duplo; sensível à incerteza dos parâmetros.',
      limitations: ['RCEI favorável não substitui restrição de caixa (MI15), orçamento (MI14) ou capacidade (MI08).'],
    },
    {
      formulaId: 'ECON-BML',
      name: 'Benefício Monetário Líquido (BML) e Valor Presente (VP)',
      expression: 'BML = λ · ΔE − ΔC;   VP = Σ_{t=0}^{T-1} (C_t · d_r(t)),  d_r(t) = 1 / (1 + r)^t',
      sourceRef: 'MISUS §16 / CONITEC',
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
