/**
 * MISUS — OECD/JRC Composite Indicators Engine (§16, S01–S10, NC12)
 * Implements:
 *  - Strict input/matrix/polarity/weight validation (S02, S06-A) — zero silent clamping or NaN coercion
 *  - Honest missingness mechanism ('UNASSESSED' default unless empirically declared — never fabricated 'MAR')
 *  - IMP00 / IMP01 (Hot Deck) / IMP04 (Mean) / IMP09 (True Rubin's Rules MI over M separate complete-data analyses)
 *  - S04: Pearson correlation matrix, Cronbach's alpha (guarded on Var(S_total) = 0), Jacobi PCA
 *  - S05: Min-Max (N03) with zero-range block (never substitutes 0.5) & Z-Score (N02) with zero-SD block (never substitutes 0)
 *  - S06-B: Linear (A03), numerically stable exp(Σ w log I) Geometric (A04 with strict D05 positivity guard),
 *           and non-compensatory MCA Condorcet–Kemeny–Young–Levenglick (A05)
 *  - S07: Rank-shift sensitivity, MAE/RMSE, and ancestry-derived non-removable provenance (NC10).
 */
import type {
  DataNature,
  FormulaExplanation,
  MissingnessType,
  OECDCompositeInput,
  OECDCompositeResult,
  OECDNormalizationBlock,
  OECDRubinUnitPooling,
  OECDWeightValidation,
  ProvenanceAncestryStats,
  ProvenanceRecord,
} from '../../shared/contracts/misus.ts';
import {
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
} from '../../shared/contracts/misus.ts';

const VALID_MISSINGNESS_MECHANISMS: readonly MissingnessType[] = ['MCAR', 'MAR', 'MNAR', 'UNASSESSED'];
import {
  computeCellNatureAncestry,
  computeProvenanceAncestryStats,
} from '../data/SyntheticDataProtocol.ts';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boxMuller(rand: () => number): number {
  const u1 = Math.max(1e-12, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function computeMAE(observed: number[], predicted: number[]): number {
  if (observed.length === 0 || observed.length !== predicted.length) {
    throw new Error('Vetores de tamanho incompatível ou vazios para MAE.');
  }
  const sum = observed.reduce((acc, y, i) => acc + Math.abs(y - predicted[i]), 0);
  return sum / observed.length;
}

export function computeRMSE(observed: number[], predicted: number[]): number {
  if (observed.length === 0 || observed.length !== predicted.length) {
    throw new Error('Vetores de tamanho incompatível ou vazios para RMSE.');
  }
  const sum = observed.reduce((acc, y, i) => acc + Math.pow(y - predicted[i], 2), 0);
  return Math.sqrt(sum / observed.length);
}

function mean(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function varianceSample(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return arr.reduce((acc, x) => acc + (x - m) ** 2, 0) / (arr.length - 1);
}

function stdSample(arr: number[]): number {
  return Math.sqrt(varianceSample(arr));
}

function pearsonCorrelation(x: number[], y: number[]): number | null {
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < x.length; i++) {
    const ax = x[i] - mx;
    const ay = y[i] - my;
    num += ax * ay;
    dx += ax * ax;
    dy += ay * ay;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

/**
 * Symmetric Jacobi Eigenvalue Decomposition for PCA on correlation matrix
 */
function jacobiEigen(matrix: number[][]): { eigenvalues: number[]; eigenvectors: number[][] } {
  const n = matrix.length;
  const A = matrix.map((r) => [...r]);
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  );

  for (let iter = 0; iter < 60 * n * n; iter++) {
    let p = 0;
    let q = 1;
    let maxOff = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(A[i][j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-10) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < n; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
    }
    for (let r = 0; r < n; r++) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  const pairs = Array.from({ length: n }, (_, i) => ({
    val: Math.max(0, A[i][i]),
    vec: V.map((row) => row[i]),
  })).sort((a, b) => b.val - a.val);

  return {
    eigenvalues: pairs.map((p) => Number(p.val.toFixed(6))),
    eigenvectors: pairs.map((p) => p.vec),
  };
}

/**
 * Condorcet–Kemeny–Young–Levenglick (A05) non-compensatory outranking.
 * Preserves e_jj = 0 and e_jk + e_kj = 1 for all pairs j != k.
 */
function computeMCACondorcet(matrix: number[][], weights: number[]): number[] {
  const n = matrix.length;
  const k = weights.length;
  const outrank: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      let wSum = 0;
      for (let c = 0; c < k; c++) {
        if (matrix[i][c] > matrix[j][c]) wSum += weights[c];
        else if (matrix[i][c] === matrix[j][c]) wSum += 0.5 * weights[c];
      }
      outrank[i][j] = wSum;
    }
  }
  return outrank.map((row, i) => {
    const s = row.reduce((acc, v, j) => (i === j ? acc : acc + v), 0);
    return n > 1 ? Number((s / (n - 1)).toFixed(6)) : 0;
  });
}

function ranksFromScores(scores: Array<number | null>): Array<number | null> {
  const valid = scores
    .map((s, idx) => ({ s, idx }))
    .filter((x): x is { s: number; idx: number } => x.s !== null)
    .sort((a, b) => b.s - a.s);
  const ranks: Array<number | null> = Array(scores.length).fill(null);
  valid.forEach((item, pos) => {
    ranks[item.idx] = pos + 1;
  });
  return ranks;
}

interface SingleAnalysisOutput {
  completeRowIndices: number[];
  correlationMatrix: number[][];
  cronbachAlpha: number | null;
  pcaEigenvalues: number[];
  pcaVarianceExplainedPct: number[];
  weightsUsed: number[];
  weightsValidation: OECDWeightValidation;
  normalizedMatrix: Array<Array<number | null>>;
  normalizationBlockedIndicators: OECDNormalizationBlock[];
  linearScores: Array<number | null>;
  geometricScores: Array<number | null>;
  mcaScores: Array<number | null>;
  primaryScores: Array<number | null>;
  primaryRanks: Array<number | null>;
  linearRanks: Array<number | null>;
  mcaRanks: Array<number | null>;
  caveats: string[];
}

/**
 * Validates and normalizes CUSTOM or EQUAL weights strictly (S06-A, NC12).
 * Never clamps negative weights, never defaults missing custom weights to 1, never allows sum <= 0.
 */
function validateStaticWeights(input: OECDCompositeInput): {
  weights: number[];
  validation: OECDWeightValidation;
} {
  const nInd = input.indicators.length;
  if (input.weighting === 'EQUAL') {
    const w = Array(nInd).fill(1 / nInd);
    const rounded = w.map((x) => Number(x.toFixed(6)));
    return {
      weights: rounded,
      validation: {
        method: 'EQUAL',
        valid: true,
        rawSum: 1,
        normalizedSum: Number(rounded.reduce((a, b) => a + b, 0).toFixed(6)),
        rescaled: false,
        issues: [],
      },
    };
  }

  if (input.weighting === 'CUSTOM') {
    const issues: string[] = [];
    const rawW: number[] = [];
    for (const ind of input.indicators) {
      if (ind.weight === undefined || ind.weight === null) {
        issues.push(`Indicador '${ind.id}': peso obrigatório em ponderação CUSTOM.`);
        continue;
      }
      if (typeof ind.weight !== 'number' || !Number.isFinite(ind.weight)) {
        issues.push(`Indicador '${ind.id}': peso inválido/não finito (${String(ind.weight)}).`);
        continue;
      }
      if (ind.weight < 0) {
        issues.push(`Indicador '${ind.id}': peso negativo proibido (${ind.weight}).`);
        continue;
      }
      rawW.push(ind.weight);
    }

    if (issues.length > 0) {
      throw new Error(`S06/NC12 — Validação de pesos CUSTOM falhou: ${issues.join(' | ')}`);
    }

    const rawSum = rawW.reduce((a, b) => a + b, 0);
    if (!Number.isFinite(rawSum) || rawSum <= 0) {
      throw new Error('S06/NC12 — Soma dos pesos CUSTOM deve ser estritamente positiva (Σw_q > 0).');
    }

    const rescaled = Math.abs(rawSum - 1) > 1e-6;
    const normalized = rawW.map((w) => w / rawSum);
    const rounded = normalized.map((w) => Number(w.toFixed(6)));
    // Adjust final element by rounding residual (≤ 1e-5) so Σw_q = 1.000000 cleanly
    const sumBeforeAdj = rounded.reduce((a, b) => a + b, 0);
    const residual = Number((1 - sumBeforeAdj).toFixed(6));
    if (Math.abs(residual) > 0 && Math.abs(residual) < 1e-4) {
      const maxIdx = rounded.reduce((best, val, idx, arr) => (val > arr[best] ? idx : best), 0);
      rounded[maxIdx] = Number((rounded[maxIdx] + residual).toFixed(6));
    }

    return {
      weights: rounded,
      validation: {
        method: 'CUSTOM',
        valid: true,
        rawSum: Number(rawSum.toFixed(6)),
        normalizedSum: Number(rounded.reduce((a, b) => a + b, 0).toFixed(6)),
        rescaled,
        issues: rescaled
          ? [`Pesos CUSTOM reescalonados proporcionalmente de Σ=${rawSum.toFixed(4)} para Σ=1.0000.`]
          : [],
      },
    };
  }

  // PCA weights computed later inside runSingleCompleteAnalysis
  return {
    weights: [],
    validation: {
      method: 'PCA',
      valid: false,
      rawSum: 0,
      normalizedSum: 0,
      rescaled: false,
      issues: [],
    },
  };
}

/**
 * Pure single complete-data pipeline (S04 -> S05 -> S06 -> S06-B -> S07 ranks).
 * Called once for IMP00/IMP01/IMP04, and M separate times for Rubin MI (IMP09).
 */
function runSingleCompleteAnalysis(
  working: Array<Array<number | null>>,
  input: OECDCompositeInput,
  staticWeights: { weights: number[]; validation: OECDWeightValidation },
): SingleAnalysisOutput {
  const nUnits = input.units.length;
  const nInd = input.indicators.length;
  const caveats: string[] = [];

  const completeRowIndices = working
    .map((r, idx) => (r.every((v) => v !== null) ? idx : -1))
    .filter((idx) => idx >= 0);

  const orientedWorking: Array<Array<number | null>> = working.map((row) =>
    row.map((val, j) => (val === null ? null : val * input.indicators[j].polarity)),
  );
  const orientedComplete = completeRowIndices.map((idx) => orientedWorking[idx] as number[]);

  // S04: Correlation matrix, Cronbach's alpha (eq. 18), and Jacobi PCA
  const correlationMatrix: number[][] = Array.from({ length: nInd }, () => Array(nInd).fill(0));
  let cronbachAlpha: number | null = null;
  let pcaEigenvalues: number[] = [];
  let pcaVarianceExplainedPct: number[] = [];
  let pcaWeights: number[] = [];
  let pcaValid = false;
  const zeroVarianceCols: number[] = [];

  if (orientedComplete.length >= 2) {
    const cols = Array.from({ length: nInd }, (_, j) => orientedComplete.map((r) => r[j]));
    for (let j = 0; j < nInd; j++) {
      if (varianceSample(cols[j]) === 0) zeroVarianceCols.push(j);
    }

    if (zeroVarianceCols.length > 0) {
      const names = zeroVarianceCols.map((j) => input.indicators[j].id).join(', ');
      caveats.push(
        `S04: Variância amostral nula detectada no(s) indicador(es) [${names}] — correlação de Pearson e PCA sobre correlação ficam indefinidos para coluna constante.`,
      );
    }

    for (let i = 0; i < nInd; i++) {
      for (let j = 0; j < nInd; j++) {
        if (i === j) {
          correlationMatrix[i][j] = zeroVarianceCols.includes(i) ? 0 : 1;
        } else {
          const r = pearsonCorrelation(cols[i], cols[j]);
          correlationMatrix[i][j] = r === null ? 0 : Number(r.toFixed(4));
        }
      }
    }

    // Cronbach's alpha (OCDE eq. 18) guarded on Var(S_total) = 0 and constant columns
    const itemVars = cols.map((col) => varianceSample(col));
    const sumItemVars = itemVars.reduce((a, b) => a + b, 0);
    const totalScores = orientedComplete.map((row) => row.reduce((a, b) => a + b, 0));
    const totalVar = varianceSample(totalScores);

    if (zeroVarianceCols.length === 0 && totalVar > 0 && sumItemVars > 0) {
      // Standardized Cronbach's alpha (when scales differ) matching OCDE §6.3
      const avgCorrSum =
        correlationMatrix.reduce((acc, row, i) => acc + row.reduce((a, v, j) => (i === j ? a : a + v), 0), 0) /
        (nInd * (nInd - 1));
      const denom = 1 + (nInd - 1) * avgCorrSum;
      cronbachAlpha = Math.abs(denom) > 1e-12 ? Number(((nInd * avgCorrSum) / denom).toFixed(4)) : null;
    } else {
      cronbachAlpha = null;
      caveats.push(
        'S04 (§6.3): Alfa de Cronbach não calculado (variância total nula ou indicador constante com variância zero).',
      );
    }

    // PCA on correlation matrix (only valid when no zero-variance columns)
    if (zeroVarianceCols.length === 0) {
      const eigen = jacobiEigen(correlationMatrix);
      pcaEigenvalues = eigen.eigenvalues;
      const sumEig = pcaEigenvalues.reduce((a, b) => a + b, 0);
      if (sumEig > 0) {
        pcaVarianceExplainedPct = pcaEigenvalues.map((e) => Number(((e / sumEig) * 100).toFixed(2)));
        const v0 = eigen.eigenvectors[0] ?? Array(nInd).fill(1 / Math.sqrt(nInd));
        const sq = v0.map((v) => v * v);
        const sqSum = sq.reduce((a, b) => a + b, 0);
        if (sqSum > 0) {
          pcaWeights = sq.map((v) => Number((v / sqSum).toFixed(6)));
          pcaValid = true;
          caveats.push(
            'D09: Pesos PCA baseados nas cargas quadráticas do 1º componente principal (autovetores unitários sobre matriz de correlação).',
          );
        }
      }
    }
  }

  // S05: Normalization with STRICT zero-range (N03) and zero-SD (N02) blocking (NC12)
  const normalizedMatrix: Array<Array<number | null>> = Array.from({ length: nUnits }, () =>
    Array(nInd).fill(null),
  );
  const normalizationBlockedIndicators: OECDNormalizationBlock[] = [];

  for (let j = 0; j < nInd; j++) {
    const ind = input.indicators[j];
    const obsVals = orientedWorking.map((r) => r[j]).filter((v): v is number => v !== null);
    if (obsVals.length === 0) {
      const msg = `S05: Indicador '${ind.id}' (${ind.name}) está 100% ausente — normalização bloqueada.`;
      normalizationBlockedIndicators.push({
        indicatorId: ind.id,
        indicatorName: ind.name,
        method: input.normalization,
        reason: 'ALL_MISSING',
        message: msg,
      });
      caveats.push(msg);
      continue;
    }

    const minV = Math.min(...obsVals);
    const maxV = Math.max(...obsVals);
    const mV = mean(obsVals);
    const sV = stdSample(obsVals);

    if (input.normalization === 'MIN_MAX') {
      const range = maxV - minV;
      if (range === 0) {
        const msg = `S05/N03: Amplitude nula (M = m = ${minV}) no indicador '${ind.id}' (${ind.name}) — normalização Min-Max bloqueada (não substituída por 0.5).`;
        normalizationBlockedIndicators.push({
          indicatorId: ind.id,
          indicatorName: ind.name,
          method: 'MIN_MAX',
          reason: 'ZERO_RANGE',
          message: msg,
        });
        caveats.push(msg);
        continue;
      }
      for (let i = 0; i < nUnits; i++) {
        const v = orientedWorking[i][j];
        normalizedMatrix[i][j] = v === null ? null : Number(((v - minV) / range).toFixed(6));
      }
    } else {
      // Z_SCORE (N02): requires s > 0
      if (sV === 0) {
        const msg = `S05/N02: Desvio-padrão nulo (s = 0) no indicador '${ind.id}' (${ind.name}) — normalização Z-score bloqueada (não substituída por 0).`;
        normalizationBlockedIndicators.push({
          indicatorId: ind.id,
          indicatorName: ind.name,
          method: 'Z_SCORE',
          reason: 'ZERO_STD',
          message: msg,
        });
        caveats.push(msg);
        continue;
      }
      for (let i = 0; i < nUnits; i++) {
        const v = orientedWorking[i][j];
        normalizedMatrix[i][j] = v === null ? null : Number(((v - mV) / sV).toFixed(6));
      }
    }
  }

  // S06-A: Resolve weights strictly
  let weightsUsed: number[];
  let weightsValidation: OECDWeightValidation;

  if (input.weighting === 'PCA') {
    if (pcaValid) {
      const normSum = Number(pcaWeights.reduce((a, b) => a + b, 0).toFixed(6));
      weightsUsed = pcaWeights;
      weightsValidation = {
        method: 'PCA',
        valid: true,
        rawSum: normSum,
        normalizedSum: normSum,
        rescaled: false,
        issues: [],
      };
    } else {
      weightsUsed = [];
      weightsValidation = {
        method: 'PCA',
        valid: false,
        rawSum: 0,
        normalizedSum: 0,
        rescaled: false,
        issues: ['Ponderação PCA bloqueada: requer ≥ 2 linhas completas e variância positiva em todos os indicadores.'],
      };
      caveats.push(
        'S06/W02: Ponderação PCA bloqueada (amostra completa insuficiente ou coluna de variância nula; nenhum fallback silencioso para pesos iguais aplicado).',
      );
    }
  } else {
    weightsUsed = staticWeights.weights;
    weightsValidation = staticWeights.validation;
    if (weightsValidation.rescaled) {
      caveats.push(`S06: ${weightsValidation.issues[0]}`);
    }
  }

  // S06-B: Compute Linear (A03), Geometric (A04), and MCA Condorcet (A05)
  const canAggregate = weightsValidation.valid && weightsUsed.length === nInd;

  const linearScores: Array<number | null> = normalizedMatrix.map((row) => {
    if (!canAggregate || row.some((v) => v === null)) return null;
    const s = (row as number[]).reduce((acc, v, j) => acc + v * weightsUsed[j], 0);
    return Number(s.toFixed(6));
  });

  // Geometric aggregation (A04) using numerically stable exp(Σ w_q log(I_qc)) with strict D05 positivity check
  let geomHasZeroOrNeg = false;
  const geometricScores: Array<number | null> = normalizedMatrix.map((row) => {
    if (!canAggregate || row.some((v) => v === null)) return null;
    const nums = row as number[];
    if (nums.some((v) => v <= 0)) {
      geomHasZeroOrNeg = true;
      return null;
    }
    const logSum = nums.reduce((acc, v, j) => acc + weightsUsed[j] * Math.log(v), 0);
    return Number(Math.exp(logSum).toFixed(6));
  });
  if (geomHasZeroOrNeg) {
    caveats.push(
      'D05: Agregação geométrica (A04) bloqueada para linhas com valor ≤ 0 (ex.: mínimo = 0 no Min-Max ou Z-score negativo), sem inserção de epsilon oculto.',
    );
  }

  // MCA Condorcet (A05) operates directly on oriented ordinal/cardinal complete rows (invariant to monotonic normalization)
  const mcaComplete =
    canAggregate && orientedComplete.length >= 2 ? computeMCACondorcet(orientedComplete, weightsUsed) : [];
  const mcaScores: Array<number | null> = Array(nUnits).fill(null);
  completeRowIndices.forEach((rowIdx, pos) => {
    mcaScores[rowIdx] = mcaComplete[pos] ?? null;
  });

  const primaryScores =
    input.aggregation === 'GEOMETRIC'
      ? geometricScores
      : input.aggregation === 'MCA_CONDORCET'
        ? mcaScores
        : linearScores;

  return {
    completeRowIndices,
    correlationMatrix,
    cronbachAlpha,
    pcaEigenvalues,
    pcaVarianceExplainedPct,
    weightsUsed,
    weightsValidation,
    normalizedMatrix,
    normalizationBlockedIndicators,
    linearScores,
    geometricScores,
    mcaScores,
    primaryScores,
    primaryRanks: ranksFromScores(primaryScores),
    linearRanks: ranksFromScores(linearScores),
    mcaRanks: ranksFromScores(mcaScores),
    caveats,
  };
}

export function computeOECDComposite(input: OECDCompositeInput): OECDCompositeResult {
  const nUnits = input.units.length;
  const nInd = input.indicators.length;
  if (nUnits < 2 || nInd < 2) {
    throw new Error('OCDE/JRC requer ao menos 2 unidades e 2 indicadores.');
  }
  if (!Array.isArray(input.matrix) || input.matrix.length !== nUnits) {
    throw new Error(`Matriz OCDE incompatível: esperado ${nUnits} linhas (unidades), obtido ${input.matrix?.length ?? 0}.`);
  }
  for (let i = 0; i < nUnits; i++) {
    const row = input.matrix[i];
    if (!Array.isArray(row) || row.length !== nInd) {
      throw new Error(`Linha ${i} da matriz OCDE incompatível: esperado ${nInd} colunas.`);
    }
    for (let j = 0; j < nInd; j++) {
      const v = row[j];
      if (v !== null && v !== undefined && (typeof v !== 'number' || !Number.isFinite(v))) {
        throw new Error(`Valor não finito na célula [${i},${j}] da matriz OCDE (${String(v)}).`);
      }
    }
  }
  for (const ind of input.indicators) {
    if (ind.polarity !== 1 && ind.polarity !== -1) {
      throw new Error(`Indicador '${ind.id}': polaridade deve ser estritamente +1 ou -1.`);
    }
  }

  // Strict S06-A static weight validation BEFORE running any pipeline
  const staticWeights = validateStaticWeights(input);

  // Honest missingness mechanism (NC12): ALWAYS defaults to 'UNASSESSED' unless explicitly declared
  const missingnessMechanismUsed: MissingnessType =
    input.missingnessMechanism && VALID_MISSINGNESS_MECHANISMS.includes(input.missingnessMechanism)
      ? input.missingnessMechanism
      : 'UNASSESSED';

  const totalCellsCount = nUnits * nInd;
  let missingCellsCount = 0;
  for (let i = 0; i < nUnits; i++) {
    for (let j = 0; j < nInd; j++) {
      if (input.matrix[i][j] === null || input.matrix[i][j] === undefined) {
        missingCellsCount++;
      }
    }
  }

  const seed = input.seed ?? 20260401;
  const rand = mulberry32(seed);
  const caveatsTriggered: string[] = [];

  if (missingCellsCount > 0 && missingnessMechanismUsed === 'UNASSESSED') {
    caveatsTriggered.push(
      'S03/NC12: Mecanismo de ausência não avaliado empiricamente (UNASSESSED); não assumir MCAR/MAR automaticamente.',
    );
  } else if (missingCellsCount > 0 && missingnessMechanismUsed === 'MNAR') {
    caveatsTriggered.push(
      'S03: Mecanismo MNAR declarado — imputação padrão não modela ausência não ignorável; exige modelagem/sensibilidade específica.',
    );
  }

  let imputationApplied = 'IMP00 — Sem imputação (ausências preservadas)';
  let rubinSummary: OECDCompositeResult['rubinSummary'] | undefined;
  let didImpute = false;
  let finalAnalysis: SingleAnalysisOutput;

  if (missingCellsCount > 0 && input.imputation === 'MULTIPLE_IMPUTATION') {
    // True Rubin Multiple Imputation (IMP09, §5.5 eqs. 8–13):
    // 1. Generate M complete plausible datasets X_1, ..., X_M
    // 2. Execute the FULL S04->S05->S06->S06-B pipeline SEPARATELY on each X_k
    // 3. Pool the M complete-data composite score estimates & variances via Rubin's Rules!
    const m = input.imputationM !== undefined ? Math.floor(input.imputationM) : 5;
    if (!Number.isInteger(m) || m < 2) {
      throw new Error('S03/IMP09: imputationM deve ser inteiro ≥ 2 para aplicação das Regras de Rubin.');
    }

    const colObs: number[][] = Array.from({ length: nInd }, (_, j) =>
      input.matrix.map((r) => r[j]).filter((v): v is number => v !== null && v !== undefined),
    );
    const allMissingCols = colObs
      .map((arr, j) => (arr.length === 0 ? input.indicators[j].id : null))
      .filter((x): x is string => x !== null);
    if (allMissingCols.length > 0) {
      throw new Error(
        `S03/IMP09: Não é possível imputar indicador(es) 100% ausente(s) [${allMissingCols.join(', ')}].`,
      );
    }

    const colMeans = colObs.map((arr) => mean(arr));
    const colStds = colObs.map((arr) => stdSample(arr));

    didImpute = true;
    imputationApplied = `IMP09 — Imputação Múltipla de Rubin (M=${m} análises completas separadas, seed=${seed})`;

    const datasetAnalyses: SingleAnalysisOutput[] = [];
    const datasetEstimates: number[] = [];
    const datasetWithinVars: number[] = [];

    for (let rep = 0; rep < m; rep++) {
      const mat: Array<Array<number | null>> = input.matrix.map((r) => [...r]);
      for (let i = 0; i < nUnits; i++) {
        for (let j = 0; j < nInd; j++) {
          if (mat[i][j] === null || mat[i][j] === undefined) {
            // Posterior predictive draw around observed column moments (preserves zero-SD if observed column is constant)
            const sigmaDraw = colStds[j] > 0 ? colStds[j] * Math.sqrt(1 + 1 / colObs[j].length) : 0;
            const draw = colMeans[j] + boxMuller(rand) * sigmaDraw;
            mat[i][j] = Number(draw.toFixed(6));
          }
        }
      }

      const analysisK = runSingleCompleteAnalysis(mat, input, staticWeights);
      datasetAnalyses.push(analysisK);

      // Scalar composite estimator e_k and complete-data sampling variance U_k on this dataset's composite scores
      const validPrimary = analysisK.primaryScores.filter((v): v is number => v !== null);
      if (validPrimary.length >= 2) {
        datasetEstimates.push(mean(validPrimary));
        datasetWithinVars.push(varianceSample(validPrimary) / validPrimary.length);
      } else if (validPrimary.length === 1) {
        datasetEstimates.push(validPrimary[0]);
        datasetWithinVars.push(0);
      }
    }

    // Pool per-unit composite scores & rank distributions across the M separate analyses
    const perUnitPooling: OECDRubinUnitPooling[] = input.units.map((unit, uIdx) => {
      const unitScores = datasetAnalyses
        .map((a) => a.primaryScores[uIdx])
        .filter((v): v is number => v !== null);
      const unitRanks = datasetAnalyses
        .map((a) => a.primaryRanks[uIdx])
        .filter((v): v is number => v !== null);
      const rankDist: Record<number, number> = {};
      for (const r of unitRanks) {
        rankDist[r] = (rankDist[r] ?? 0) + 1;
      }
      return {
        unit,
        pooledScore: unitScores.length > 0 ? Number(mean(unitScores).toFixed(6)) : null,
        betweenVarB: unitScores.length >= 2 ? Number(varianceSample(unitScores).toFixed(6)) : null,
        minScore: unitScores.length > 0 ? Math.min(...unitScores) : null,
        maxScore: unitScores.length > 0 ? Math.max(...unitScores) : null,
        minRank: unitRanks.length > 0 ? Math.min(...unitRanks) : null,
        maxRank: unitRanks.length > 0 ? Math.max(...unitRanks) : null,
        rankDistribution: rankDist,
      };
    });

    // Rubin's scalar pooling rules on the M complete-data composite score estimators (eqs. 8–13)
    const thetaBar = datasetEstimates.length > 0 ? mean(datasetEstimates) : 0;
    const U = datasetWithinVars.length > 0 ? mean(datasetWithinVars) : 0;
    const B = datasetEstimates.length >= 2 ? varianceSample(datasetEstimates) : 0;
    const T = U + (1 + 1 / m) * B;
    const r = U > 0 ? ((1 + 1 / m) * B) / U : null;
    const fmi = T > 0 ? ((1 + 1 / m) * B) / T : 0;
    const nu = r !== null && r > 0 ? (m - 1) * Math.pow(1 + 1 / r, 2) : null;

    rubinSummary = {
      m,
      pooledMean: Number(thetaBar.toFixed(6)),
      withinVarianceU: Number(U.toFixed(6)),
      betweenVarianceB: Number(B.toFixed(6)),
      totalVarianceT: Number(T.toFixed(6)),
      fractionMissingInfo: Number(fmi.toFixed(4)),
      relativeIncreaseVarianceR: r !== null ? Number(r.toFixed(6)) : null,
      degreesOfFreedomNu: nu !== null ? Number(nu.toFixed(4)) : null,
      completedDatasetsCount: m,
      analysisMode: 'M_SEPARATE_COMPLETE_ANALYSES',
      perUnitPooling,
    };

    if (input.aggregation === 'MCA_CONDORCET') {
      caveatsTriggered.push(
        'S03/§5.5: Em MCA/ranques não lineares, reporta-se a distribuição de postos nas M análises completas (perUnitPooling.rankDistribution) além do escore médio.',
      );
    }

    // Pool normalized matrices, linear/geometric/MCA scores, correlation, eigenvalues, and weights across M analyses
    const poolScalarArray = (arrays: Array<Array<number | null>>): Array<number | null> =>
      Array.from({ length: nUnits }, (_, i) => {
        const vals = arrays.map((a) => a[i]).filter((v): v is number => v !== null);
        return vals.length === arrays.length ? Number(mean(vals).toFixed(6)) : null;
      });

    const pooledLinear = poolScalarArray(datasetAnalyses.map((a) => a.linearScores));
    const pooledGeom = poolScalarArray(datasetAnalyses.map((a) => a.geometricScores));
    const pooledMca = poolScalarArray(datasetAnalyses.map((a) => a.mcaScores));
    const pooledPrimary = perUnitPooling.map((u) => u.pooledScore);

    const pooledNormalized: Array<Array<number | null>> = Array.from({ length: nUnits }, (_, i) =>
      Array.from({ length: nInd }, (_, j) => {
        const vals = datasetAnalyses.map((a) => a.normalizedMatrix[i][j]).filter((v): v is number => v !== null);
        return vals.length === m ? Number(mean(vals).toFixed(6)) : null;
      }),
    );

    const pooledCorr: number[][] = Array.from({ length: nInd }, (_, i) =>
      Array.from({ length: nInd }, (_, j) =>
        Number(mean(datasetAnalyses.map((a) => a.correlationMatrix[i][j])).toFixed(4)),
      ),
    );
    const validAlphas = datasetAnalyses.map((a) => a.cronbachAlpha).filter((v): v is number => v !== null);
    const pooledAlpha = validAlphas.length === m ? Number(mean(validAlphas).toFixed(4)) : null;

    const firstValidEig = datasetAnalyses.every((a) => a.pcaEigenvalues.length === nInd);
    const pooledEig = firstValidEig
      ? Array.from({ length: nInd }, (_, j) =>
          Number(mean(datasetAnalyses.map((a) => a.pcaEigenvalues[j])).toFixed(6)),
        )
      : [];
    const pooledVarPct = firstValidEig
      ? Array.from({ length: nInd }, (_, j) =>
          Number(mean(datasetAnalyses.map((a) => a.pcaVarianceExplainedPct[j])).toFixed(2)),
        )
      : [];

    const allWeightsValid = datasetAnalyses.every((a) => a.weightsValidation.valid && a.weightsUsed.length === nInd);
    const pooledWeights = allWeightsValid
      ? Array.from({ length: nInd }, (_, j) =>
          Number(mean(datasetAnalyses.map((a) => a.weightsUsed[j])).toFixed(6)),
        )
      : [];

    const uniqueBlocked = new Map<string, OECDNormalizationBlock>();
    const uniqueCaveats = new Set<string>();
    for (const a of datasetAnalyses) {
      for (const b of a.normalizationBlockedIndicators) uniqueBlocked.set(`${b.indicatorId}:${b.reason}`, b);
      for (const c of a.caveats) uniqueCaveats.add(c);
    }

    finalAnalysis = {
      completeRowIndices: Array.from({ length: nUnits }, (_, i) => i),
      correlationMatrix: pooledCorr,
      cronbachAlpha: pooledAlpha,
      pcaEigenvalues: pooledEig,
      pcaVarianceExplainedPct: pooledVarPct,
      weightsUsed: pooledWeights,
      weightsValidation: allWeightsValid
        ? datasetAnalyses[0].weightsValidation
        : datasetAnalyses.find((a) => !a.weightsValidation.valid)!.weightsValidation,
      normalizedMatrix: pooledNormalized,
      normalizationBlockedIndicators: Array.from(uniqueBlocked.values()),
      linearScores: pooledLinear,
      geometricScores: pooledGeom,
      mcaScores: pooledMca,
      primaryScores: pooledPrimary,
      primaryRanks: ranksFromScores(pooledPrimary),
      linearRanks: ranksFromScores(pooledLinear),
      mcaRanks: ranksFromScores(pooledMca),
      caveats: Array.from(uniqueCaveats),
    };
  } else {
    const working: Array<Array<number | null>> = input.matrix.map((r) => [...r]);

    if (missingCellsCount > 0 && input.imputation !== 'NONE') {
      const colObs: number[][] = Array.from({ length: nInd }, (_, j) =>
        input.matrix.map((r) => r[j]).filter((v): v is number => v !== null && v !== undefined),
      );
      const allMissingCols = colObs
        .map((arr, j) => (arr.length === 0 ? input.indicators[j].id : null))
        .filter((x): x is string => x !== null);
      if (allMissingCols.length > 0) {
        throw new Error(
          `S03: Não é possível imputar indicador(es) 100% ausente(s) [${allMissingCols.join(', ')}].`,
        );
      }

      didImpute = true;
      const colMeans = colObs.map((arr) => mean(arr));
      const colStds = colObs.map((arr) => stdSample(arr));

      if (input.imputation === 'MEAN') {
        imputationApplied = 'IMP04 — Imputação pela média incondicional (ressalva D15: subestima variância)';
        caveatsTriggered.push('D15: Substituição pela média reduz a variância amostral; realizar análise de sensibilidade.');
        for (let i = 0; i < nUnits; i++) {
          for (let j = 0; j < nInd; j++) {
            if (working[i][j] === null || working[i][j] === undefined) {
              working[i][j] = Number(colMeans[j].toFixed(4));
            }
          }
        }
      } else if (input.imputation === 'HOT_DECK') {
        imputationApplied =
          'IMP01 — Hot Deck por doador observado mais próximo (distância euclidiana nas covariáveis observadas)';
        for (let i = 0; i < nUnits; i++) {
          for (let j = 0; j < nInd; j++) {
            if (working[i][j] === null || working[i][j] === undefined) {
              let bestDonor = -1;
              let bestDist = Number.POSITIVE_INFINITY;
              for (let d = 0; d < nUnits; d++) {
                if (d === i || input.matrix[d][j] === null || input.matrix[d][j] === undefined) continue;
                let dist = 0;
                let shared = 0;
                for (let c = 0; c < nInd; c++) {
                  if (
                    c !== j &&
                    input.matrix[i][c] !== null &&
                    input.matrix[i][c] !== undefined &&
                    input.matrix[d][c] !== null &&
                    input.matrix[d][c] !== undefined
                  ) {
                    const scale = colStds[c] > 0 ? colStds[c] : 1;
                    dist += Math.pow((input.matrix[i][c]! - input.matrix[d][c]!) / scale, 2);
                    shared++;
                  }
                }
                const score = shared > 0 ? dist / shared : Number.POSITIVE_INFINITY;
                if (score < bestDist) {
                  bestDist = score;
                  bestDonor = d;
                }
              }
              working[i][j] = bestDonor >= 0 ? input.matrix[bestDonor][j]! : Number(colMeans[j].toFixed(4));
            }
          }
        }
      }
    }

    finalAnalysis = runSingleCompleteAnalysis(working, input, staticWeights);
  }

  for (const c of finalAnalysis.caveats) {
    if (!caveatsTriggered.includes(c)) caveatsTriggered.push(c);
  }

  // Determine resulting DataNature (propagation rule: never downgrade synthetic/imputed to REAL)
  const resultingNature: DataNature =
    input.dataNature === 'SINTÉTICO'
      ? 'SINTÉTICO'
      : input.dataNature === 'HÍBRIDO' || (input.dataNature === 'REAL' && didImpute)
        ? 'HÍBRIDO'
        : didImpute
          ? 'IMPUTADO'
          : input.dataNature;

  let imputationRatioPct = Number(((missingCellsCount / totalCellsCount) * 100).toFixed(2));
  let syntheticRatioPct: number;
  let ancestryStats: ProvenanceAncestryStats;

  if (
    Array.isArray(input.cellNatures) &&
    input.cellNatures.length === nUnits &&
    input.cellNatures.every((row) => Array.isArray(row) && row.length === nInd)
  ) {
    const flatNatures: DataNature[] = [];
    for (let i = 0; i < nUnits; i++) {
      for (let j = 0; j < nInd; j++) {
        if (input.matrix[i][j] === null && input.imputation !== 'NONE') {
          flatNatures.push('IMPUTADO');
        } else {
          flatNatures.push(input.cellNatures[i][j]);
        }
      }
    }
    ancestryStats = computeCellNatureAncestry(flatNatures);
    syntheticRatioPct = ancestryStats.syntheticRatioPct;
    imputationRatioPct = ancestryStats.imputationRatioPct;
  } else if (Array.isArray(input.parentProvenances) && input.parentProvenances.length > 0) {
    const parentStats = computeProvenanceAncestryStats(input.parentProvenances);
    syntheticRatioPct = parentStats.syntheticRatioPct;
    imputationRatioPct = Math.max(imputationRatioPct, parentStats.imputationRatioPct);
    ancestryStats = {
      ...parentStats,
      imputationRatioPct,
      realRatioPct: Number(Math.max(0, 100 - syntheticRatioPct - imputationRatioPct).toFixed(2)),
    };
  } else if (input.dataNature === 'SINTÉTICO') {
    const nonImputedSynthetic = Math.max(0, totalCellsCount - (input.imputation !== 'NONE' ? missingCellsCount : 0));
    syntheticRatioPct = Number(((nonImputedSynthetic / totalCellsCount) * 100).toFixed(2));
    ancestryStats = {
      totalAncestors: totalCellsCount,
      realCount: 0,
      syntheticCount: nonImputedSynthetic,
      imputedCount: input.imputation !== 'NONE' ? missingCellsCount : 0,
      hybridCount: 0,
      realRatioPct: 0,
      syntheticRatioPct,
      imputationRatioPct: input.imputation !== 'NONE' ? imputationRatioPct : 0,
      originBreakdownMethod: 'DIRECT_CELL_ANCESTRY',
    };
  } else if (input.dataNature === 'REAL') {
    const imputedCount = input.imputation !== 'NONE' ? missingCellsCount : 0;
    const realCount = Math.max(0, totalCellsCount - imputedCount);
    syntheticRatioPct = 0;
    imputationRatioPct = Number(((imputedCount / totalCellsCount) * 100).toFixed(2));
    ancestryStats = {
      totalAncestors: totalCellsCount,
      realCount,
      syntheticCount: 0,
      imputedCount,
      hybridCount: 0,
      realRatioPct: Number(((realCount / totalCellsCount) * 100).toFixed(2)),
      syntheticRatioPct: 0,
      imputationRatioPct,
      originBreakdownMethod: 'DIRECT_CELL_ANCESTRY',
    };
  } else if (input.dataNature === 'IMPUTADO') {
    syntheticRatioPct = 0;
    imputationRatioPct = 100;
    ancestryStats = {
      totalAncestors: totalCellsCount,
      realCount: 0,
      syntheticCount: 0,
      imputedCount: totalCellsCount,
      hybridCount: 0,
      realRatioPct: 0,
      syntheticRatioPct: 0,
      imputationRatioPct: 100,
      originBreakdownMethod: 'DIRECT_CELL_ANCESTRY',
    };
  } else {
    if (missingCellsCount === 0) {
      throw new Error(
        'NC10: dataNature="HÍBRIDO" sem células ausentes exige cellNatures ou parentProvenances para cálculo real de ancestralidade (percentual arbitrário de 50% proibido).',
      );
    }
    const imputedCount = input.imputation !== 'NONE' ? missingCellsCount : 0;
    const observedCount = Math.max(0, totalCellsCount - imputedCount);
    syntheticRatioPct = 0;
    imputationRatioPct = Number(((imputedCount / totalCellsCount) * 100).toFixed(2));
    ancestryStats = {
      totalAncestors: totalCellsCount,
      realCount: observedCount,
      syntheticCount: 0,
      imputedCount,
      hybridCount: 0,
      realRatioPct: Number(((observedCount / totalCellsCount) * 100).toFixed(2)),
      syntheticRatioPct: 0,
      imputationRatioPct,
      originBreakdownMethod: 'DIRECT_CELL_ANCESTRY',
    };
  }

  const hasBlockedNormalization = finalAnalysis.normalizationBlockedIndicators.length > 0;
  const hasAnyPrimaryScore = finalAnalysis.primaryScores.some((s) => s !== null);
  const overallStatus: OECDCompositeResult['status'] =
    finalAnalysis.weightsValidation.valid && !hasBlockedNormalization && hasAnyPrimaryScore
      ? 'PASS'
      : 'INSUFFICIENT';

  const makeProvenance = (unitName?: string): ProvenanceRecord => ({
    id: `PROV-OCDE-${seed}-${unitName ?? 'ALL'}`,
    origin: resultingNature,
    originLabel: getOriginDisplayLabel(resultingNature),
    whyNotReal:
      resultingNature === 'REAL'
        ? 'Indicador calculado integralmente sobre valores observados fornecidos sem imputação.'
        : `Ancestralidade medida (${ancestryStats.originBreakdownMethod}): ${ancestryStats.realRatioPct}% real, ${imputationRatioPct}% imputado, ${syntheticRatioPct}% sintético sob metodologia OCDE/JRC.`,
    realSourceAttempted: input.sourceNote || 'Entrada tabular do usuário / fixture delimitada',
    realAccessStatus: resultingNature === 'REAL' ? 'ACCESS_DIRECT_STRUCTURED' : 'ACCESS_PARTIAL',
    realAccessTimestamp: new Date().toISOString(),
    generationOrImputationMethod: `${imputationApplied}; Normalização=${input.normalization}; Ponderação=${input.weighting}; Agregação=${input.aggregation}`,
    methodReference: 'OCDE/JRC Handbook on Constructing Composite Indicators (S01–S10)',
    parametersAndSeed: `seed=${seed}; weights=[${finalAnalysis.weightsUsed.map((w) => w.toFixed(3)).join(', ')}]`,
    modelAssumptions: `Polaridade declarada por indicador; mecanismo de ausência=${missingnessMechanismUsed}.`,
    missingnessMechanism: missingnessMechanismUsed,
    uncertaintyAndInterval: rubinSummary
      ? `Rubin MI (${rubinSummary.completedDatasetsCount} análises completas): θ̄=${rubinSummary.pooledMean}, Ū=${rubinSummary.withinVarianceU}, B=${rubinSummary.betweenVarianceB}, T=${rubinSummary.totalVarianceT}, FMI=${rubinSummary.fractionMissingInfo}`
      : 'Sensibilidade medida pelo deslocamento de postos entre A03 (Linear) e A05 (MCA Condorcet).',
    imputationRatioPct,
    syntheticRatioPct,
    sensitivitySummary: `Comparação A03 Linear × A04 Geométrica × A05 MCA executada sobre ${nUnits} unidades.`,
    epistemicState: overallStatus === 'INSUFFICIENT' ? 'INSUFICIENTE' : resultingNature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
    operationalStatus: overallStatus,
    versionAndTimestamp: `OCDE-ENGINE-3.0 @ ${new Date().toISOString()}`,
    lineagePath: ['RAW_MATRIX', `S03:${input.imputation}`, `S05:${input.normalization}`, `S06:${input.weighting}/${input.aggregation}`],
    allowedUses: ['Análise comparativa exploratória', 'Estudo de sensibilidade metodológica', 'Ensino e auditoria MISUS'],
    prohibitedUses: [
      'Decisão clínica individual',
      'Alocação orçamentária oficial sem dados primários verificados',
      'Compensação de vetos materiais (AX06)',
    ],
    susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    ancestryStats,
  });

  const scores = input.units.map((unit, i) => {
    const rLin = finalAnalysis.linearRanks[i];
    const rMca = finalAnalysis.mcaRanks[i];
    const rankShift = rLin !== null && rMca !== null ? Math.abs(rLin - rMca) : 0;
    return {
      unit,
      score: finalAnalysis.primaryScores[i],
      rank: finalAnalysis.primaryRanks[i],
      linearScore: finalAnalysis.linearScores[i],
      geometricScore: finalAnalysis.geometricScores[i],
      mcaScore: finalAnalysis.mcaScores[i],
      rankShiftSensitivity: rankShift,
      provenance: makeProvenance(unit),
    };
  });

  const formulas: FormulaExplanation[] = [
    {
      formulaId: 'OCDE-S04-CRONBACH',
      name: 'Alfa de Cronbach Padronizado e PCA (S04)',
      expression: 'α = (Q · r̄) / [1 + (Q − 1) · r̄];   R · v_k = λ_k · v_k',
      sourceRef: 'OCDE/JRC Handbook §4 (S04)',
      symbols: [
        { symbol: 'Q', meaning: 'Número de indicadores componentes', unit: 'indicadores', domain: 'Q ≥ 2', valueUsed: String(nInd) },
        { symbol: 'r̄', meaning: 'Média das correlações de Pearson fora da diagonal', unit: 'adimensional', domain: '[-1, 1]' },
        { symbol: 'λ_k', meaning: 'Autovalores da matriz de correlação R', unit: 'variância', domain: 'λ_k ≥ 0', valueUsed: `[${finalAnalysis.pcaEigenvalues.join(', ')}]` },
      ],
      steps: [
        `Matriz de correlação ${nInd}×${nInd} computada sobre ${finalAnalysis.completeRowIndices.length} unidades completas.`,
        `Alfa de Cronbach padronizado α = ${finalAnalysis.cronbachAlpha ?? 'N/A (bloqueado ou variância nula)'}.`,
        `Variância explicada por componente principal: [${finalAnalysis.pcaVarianceExplainedPct.map((v) => `${v}%`).join(', ')}].`,
      ],
      resultFormatted: `α = ${finalAnalysis.cronbachAlpha ?? 'N/A'} | PC1 = ${finalAnalysis.pcaVarianceExplainedPct[0] ?? 0}%`,
      errorBound: 'Tolerância de diagonalização de Jacobi < 10⁻¹⁰.',
      limitations: ['Alta consistência interna (α) não prova validade teórica nem substitui S01.'],
    },
    {
      formulaId: 'OCDE-S06-AGG',
      name: `Agregação ${input.aggregation} (S06) e Sensibilidade (S07)`,
      expression:
        input.aggregation === 'LINEAR'
          ? 'CI_c = Σ_{q=1}^Q w_q · I_{q,c}'
          : input.aggregation === 'GEOMETRIC'
            ? 'CI_c = exp(Σ_{q=1}^Q w_q · ln(I_{q,c})),  I_{q,c} > 0'
            : 'MCA_c = (1/(N−1)) Σ_{j≠c} Σ_{q: x_{q,c} > x_{q,j}} w_q',
      sourceRef: 'OCDE/JRC Handbook §6–§7 (A03, A04, A05)',
      symbols: [
        { symbol: 'w_q', meaning: 'Peso normalizado do indicador q (Σw_q = 1)', unit: 'peso', domain: '[0, 1]', valueUsed: `[${finalAnalysis.weightsUsed.map((w) => w.toFixed(3)).join(', ')}]` },
        { symbol: 'I_{q,c}', meaning: 'Indicador normalizado da unidade c', unit: 'escala normalizada', domain: input.aggregation === 'GEOMETRIC' ? 'ℝ_{>0}' : 'ℝ' },
      ],
      steps: [
        `Normalização: ${input.normalization}; Ponderação: ${input.weighting}; Regra: ${input.aggregation}.`,
        `Células ausentes: ${missingCellsCount}/${totalCellsCount} (${imputationRatioPct}%); mecanismo=${missingnessMechanismUsed}.`,
        `Indicadores bloqueados na normalização (amplitude/SD nula): ${finalAnalysis.normalizationBlockedIndicators.length}.`,
        `Deslocamento máximo de posto entre Linear (A03) e MCA Condorcet (A05): ${Math.max(0, ...scores.map((s) => s.rankShiftSensitivity))} posições.`,
      ],
      resultFormatted: `Status: ${overallStatus} | Unidades: ${nUnits} | Ressalvas: ${caveatsTriggered.length}`,
      errorBound: rubinSummary
        ? `Rubin MI (${rubinSummary.m} análises): T = ${rubinSummary.totalVarianceT}, r = ${rubinSummary.relativeIncreaseVarianceR ?? 'N/A'}, ν = ${rubinSummary.degreesOfFreedomNu ?? 'N/A'}`
        : 'Incerteza avaliada por rank-shift inter-métodos.',
      limitations: ['Agregação linear é totalmente compensatória; verificar sempre perfis desagregados (S08) e AX06.'],
    },
  ];

  return {
    status: overallStatus,
    epistemicState: overallStatus === 'INSUFFICIENT' ? 'INSUFICIENTE' : resultingNature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
    dataNature: resultingNature,
    missingCellsCount,
    totalCellsCount,
    missingnessMechanismUsed,
    imputationApplied,
    rubinSummary,
    normalizationBlockedIndicators: finalAnalysis.normalizationBlockedIndicators,
    weightsValidation: finalAnalysis.weightsValidation,
    cronbachAlpha: finalAnalysis.cronbachAlpha,
    correlationMatrix: finalAnalysis.correlationMatrix,
    pcaEigenvalues: finalAnalysis.pcaEigenvalues,
    pcaVarianceExplainedPct: finalAnalysis.pcaVarianceExplainedPct,
    weightsUsed: finalAnalysis.weightsUsed,
    normalizedMatrix: finalAnalysis.normalizedMatrix,
    scores,
    caveatsTriggered,
    formulas,
    provenance: makeProvenance(),
  };
}
