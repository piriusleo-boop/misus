/**
 * MISUS — OECD/JRC Composite Indicators Engine (§10, S01–S10)
 * Implements: Missingness analysis, IMP00/IMP01/IMP04/IMP09 (Rubin's Rules MI),
 * Pearson correlation matrix, Cronbach's alpha, PCA (Jacobi eigendecomposition),
 * Min-Max & Z-Score normalization, Equal/Custom/PCA weighting,
 * Linear (A03), Geometric (A04 with D05 positivity guard), and MCA Condorcet–Kemeny–Young–Levenglick (A05),
 * rank-shift sensitivity analysis, MAE/RMSE, and mandatory non-removable provenance propagation.
 */
import type {
  DataNature,
  FormulaExplanation,
  OECDCompositeInput,
  OECDCompositeResult,
  ProvenanceRecord,
} from '../../shared/contracts/misus.ts';
import {
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
} from '../../shared/contracts/misus.ts';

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

function stdSample(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const v = arr.reduce((acc, x) => acc + (x - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(v);
}

function pearsonCorrelation(x: number[], y: number[]): number {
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
  if (dx === 0 || dy === 0) return 0;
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
 * Condorcet–Kemeny–Young–Levenglick (A05) non-compensatory outranking
 */
function computeMCACondorcet(matrix: number[][], weights: number[]): number[] {
  const n = matrix.length;
  const k = weights.length;
  // Pairwise outranking matrix e[i][j] = sum of weights where unit i >= unit j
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
  // Net Condorcet/Copeland-weighted strength normalized to [0, 1]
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

export function computeOECDComposite(input: OECDCompositeInput): OECDCompositeResult {
  const nUnits = input.units.length;
  const nInd = input.indicators.length;
  if (nUnits < 2 || nInd < 2) {
    throw new Error('OCDE/JRC requer ao menos 2 unidades e 2 indicadores.');
  }

  const totalCellsCount = nUnits * nInd;
  let missingCellsCount = 0;
  for (let i = 0; i < nUnits; i++) {
    for (let j = 0; j < nInd; j++) {
      if (input.matrix[i]?.[j] === null || input.matrix[i]?.[j] === undefined) {
        missingCellsCount++;
      }
    }
  }

  const seed = input.seed ?? 20260401;
  const rand = mulberry32(seed);
  const caveatsTriggered: string[] = [];

  // Working copy after S03 imputation
  const working: Array<Array<number | null>> = input.matrix.map((r) => [...r]);
  let imputationApplied = 'IMP00 — Sem imputação (ausências preservadas)';
  let rubinSummary: OECDCompositeResult['rubinSummary'] | undefined;
  let didImpute = false;

  if (missingCellsCount > 0 && input.imputation !== 'NONE') {
    didImpute = true;
    const colObs: number[][] = Array.from({ length: nInd }, (_, j) =>
      input.matrix.map((r) => r[j]).filter((v): v is number => v !== null && v !== undefined),
    );
    const colMeans = colObs.map((arr) => (arr.length > 0 ? mean(arr) : 0));
    const colStds = colObs.map((arr) => stdSample(arr));

    if (input.imputation === 'MEAN') {
      imputationApplied = 'IMP04 — Imputação pela média incondicional (ressalva D15: subestima variância)';
      caveatsTriggered.push('D15: Substituição pela média reduz a variância amostral; realizar análise de sensibilidade.');
      for (let i = 0; i < nUnits; i++) {
        for (let j = 0; j < nInd; j++) {
          if (working[i][j] === null) working[i][j] = Number(colMeans[j].toFixed(4));
        }
      }
    } else if (input.imputation === 'HOT_DECK') {
      imputationApplied = 'IMP01 — Hot Deck por doador observado mais próximo (distância euclidiana nas covariáveis observadas)';
      for (let i = 0; i < nUnits; i++) {
        for (let j = 0; j < nInd; j++) {
          if (working[i][j] === null) {
            let bestDonor = -1;
            let bestDist = Number.POSITIVE_INFINITY;
            for (let d = 0; d < nUnits; d++) {
              if (d === i || input.matrix[d][j] === null) continue;
              let dist = 0;
              let shared = 0;
              for (let c = 0; c < nInd; c++) {
                if (c !== j && input.matrix[i][c] !== null && input.matrix[d][c] !== null) {
                  dist += Math.pow((input.matrix[i][c]! - input.matrix[d][c]!) / (colStds[c] || 1), 2);
                  shared++;
                }
              }
              const score = shared > 0 ? dist / shared : Number.POSITIVE_INFINITY;
              if (score < bestDist) {
                bestDist = score;
                bestDonor = d;
              }
            }
            working[i][j] = bestDonor >= 0 ? input.matrix[bestDonor][j]! : colMeans[j];
          }
        }
      }
    } else if (input.imputation === 'MULTIPLE_IMPUTATION') {
      const m = 5;
      imputationApplied = `IMP09 — Imputação Múltipla (M=${m} conjuntos plausíveis, regras de Rubin, seed=${seed})`;
      const imputedSets: number[][][] = [];
      const setOverallMeans: number[] = [];
      const setWithinVars: number[] = [];

      for (let rep = 0; rep < m; rep++) {
        const mat = input.matrix.map((r) => [...r]) as number[][];
        for (let i = 0; i < nUnits; i++) {
          for (let j = 0; j < nInd; j++) {
            if (input.matrix[i][j] === null) {
              const draw = colMeans[j] + boxMuller(rand) * Math.max(colStds[j] * 0.65, 1e-3);
              mat[i][j] = Number(draw.toFixed(4));
            }
          }
        }
        imputedSets.push(mat);
        const flat = mat.flat();
        setOverallMeans.push(mean(flat));
        const s = stdSample(flat);
        setWithinVars.push((s * s) / flat.length);
      }

      // Rubin's pooling rules
      const thetaBar = mean(setOverallMeans);
      const U = mean(setWithinVars);
      const B = setOverallMeans.reduce((acc, q) => acc + (q - thetaBar) ** 2, 0) / (m - 1);
      const T = U + (1 + 1 / m) * B;
      const fmi = T > 0 ? ((1 + 1 / m) * B) / T : 0;

      rubinSummary = {
        m,
        pooledMean: Number(thetaBar.toFixed(4)),
        withinVarianceU: Number(U.toFixed(6)),
        betweenVarianceB: Number(B.toFixed(6)),
        totalVarianceT: Number(T.toFixed(6)),
        fractionMissingInfo: Number(fmi.toFixed(4)),
      };

      for (let i = 0; i < nUnits; i++) {
        for (let j = 0; j < nInd; j++) {
          if (working[i][j] === null) {
            const avg = mean(imputedSets.map((s) => s[i][j]));
            working[i][j] = Number(avg.toFixed(4));
          }
        }
      }
    }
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

  // Identify complete rows for multivariate analysis S04
  const completeRowIndices = working
    .map((r, idx) => (r.every((v) => v !== null) ? idx : -1))
    .filter((idx) => idx >= 0);

  const completeMat = completeRowIndices.map((idx) => working[idx] as number[]);

  // Polarity-adjusted columns for S04/S05
  const orientedWorking: Array<Array<number | null>> = working.map((row) =>
    row.map((val, j) => (val === null ? null : val * input.indicators[j].polarity)),
  );
  const orientedComplete = completeRowIndices.map((idx) => orientedWorking[idx] as number[]);

  // Correlation matrix & Cronbach's alpha
  const correlationMatrix: number[][] = Array.from({ length: nInd }, () => Array(nInd).fill(0));
  let cronbachAlpha: number | null = null;
  let pcaEigenvalues: number[] = [];
  let pcaVarianceExplainedPct: number[] = [];
  let pcaWeights: number[] = Array(nInd).fill(1 / nInd);

  if (orientedComplete.length >= 2) {
    const cols = Array.from({ length: nInd }, (_, j) => orientedComplete.map((r) => r[j]));
    for (let i = 0; i < nInd; i++) {
      for (let j = 0; j < nInd; j++) {
        correlationMatrix[i][j] = i === j ? 1 : Number(pearsonCorrelation(cols[i], cols[j]).toFixed(4));
      }
    }

    // Standardized Cronbach's alpha
    const avgCorrSum =
      correlationMatrix.reduce((acc, row, i) => acc + row.reduce((a, v, j) => (i === j ? a : a + v), 0), 0) /
      (nInd * (nInd - 1));
    const denom = 1 + (nInd - 1) * avgCorrSum;
    cronbachAlpha = denom !== 0 ? Number(((nInd * avgCorrSum) / denom).toFixed(4)) : null;

    // PCA on correlation matrix
    const eigen = jacobiEigen(correlationMatrix);
    pcaEigenvalues = eigen.eigenvalues;
    const sumEig = pcaEigenvalues.reduce((a, b) => a + b, 0) || 1;
    pcaVarianceExplainedPct = pcaEigenvalues.map((e) => Number(((e / sumEig) * 100).toFixed(2)));
    // First principal component squared loadings as PCA weights (normalized)
    const v0 = eigen.eigenvectors[0] ?? Array(nInd).fill(1 / Math.sqrt(nInd));
    const sq = v0.map((v) => v * v);
    const sqSum = sq.reduce((a, b) => a + b, 0) || 1;
    pcaWeights = sq.map((v) => Number((v / sqSum).toFixed(6)));
    caveatsTriggered.push('D09: Pesos PCA baseados nas cargas quadráticas do 1º componente principal (autovetores unitários sobre matriz de correlação).');
  }

  // S05 Normalization
  const normalizedMatrix: Array<Array<number | null>> = Array.from({ length: nUnits }, () =>
    Array(nInd).fill(null),
  );
  for (let j = 0; j < nInd; j++) {
    const obsVals = orientedWorking.map((r) => r[j]).filter((v): v is number => v !== null);
    if (obsVals.length === 0) continue;
    const minV = Math.min(...obsVals);
    const maxV = Math.max(...obsVals);
    const mV = mean(obsVals);
    const sV = stdSample(obsVals);

    for (let i = 0; i < nUnits; i++) {
      const v = orientedWorking[i][j];
      if (v === null) {
        normalizedMatrix[i][j] = null;
      } else if (input.normalization === 'MIN_MAX') {
        const range = maxV - minV;
        normalizedMatrix[i][j] = range === 0 ? 0.5 : Number(((v - minV) / range).toFixed(6));
      } else {
        normalizedMatrix[i][j] = sV === 0 ? 0 : Number(((v - mV) / sV).toFixed(6));
      }
    }
  }

  // S06 Weighting
  let weightsUsed: number[];
  if (input.weighting === 'PCA') {
    weightsUsed = pcaWeights;
  } else if (input.weighting === 'CUSTOM') {
    const rawW = input.indicators.map((ind) => Math.max(0, ind.weight ?? 1));
    const sumW = rawW.reduce((a, b) => a + b, 0) || 1;
    weightsUsed = rawW.map((w) => Number((w / sumW).toFixed(6)));
  } else {
    weightsUsed = Array(nInd).fill(Number((1 / nInd).toFixed(6)));
  }

  // Compute all 3 aggregations (Linear, Geometric, MCA) for S07 sensitivity comparison
  const linearScores: Array<number | null> = normalizedMatrix.map((row) => {
    if (row.some((v) => v === null)) return null;
    const s = (row as number[]).reduce((acc, v, j) => acc + v * weightsUsed[j], 0);
    return Number(s.toFixed(6));
  });

  // Geometric aggregation with OCDE Caveat D05 check (strict positivity required)
  let geomHasZeroOrNeg = false;
  const geometricScores: Array<number | null> = normalizedMatrix.map((row) => {
    if (row.some((v) => v === null)) return null;
    const nums = row as number[];
    if (nums.some((v) => v <= 0)) {
      geomHasZeroOrNeg = true;
      return null;
    }
    const prod = nums.reduce((acc, v, j) => acc * Math.pow(v, weightsUsed[j]), 1);
    return Number(prod.toFixed(6));
  });
  if (geomHasZeroOrNeg) {
    caveatsTriggered.push(
      'D05: Agregação geométrica (A04) bloqueada para linhas com valor ≤ 0 (ex.: mínimo = 0 no Min-Max ou Z-score negativo), preservando rigor de domínio.',
    );
  }

  const mcaComplete = completeMat.length >= 2 ? computeMCACondorcet(orientedComplete, weightsUsed) : [];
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

  const primaryRanks = ranksFromScores(primaryScores);
  const linearRanks = ranksFromScores(linearScores);
  const mcaRanks = ranksFromScores(mcaScores);

  const imputationRatioPct = Number(((missingCellsCount / totalCellsCount) * 100).toFixed(2));
  const syntheticRatioPct = input.dataNature === 'SINTÉTICO' ? 100 : input.dataNature === 'HÍBRIDO' ? 50 : 0;

  const makeProvenance = (unitName?: string): ProvenanceRecord => ({
    id: `PROV-OCDE-${seed}-${unitName ?? 'ALL'}`,
    origin: resultingNature,
    originLabel: getOriginDisplayLabel(resultingNature),
    whyNotReal:
      resultingNature === 'REAL'
        ? 'Indicador calculado integralmente sobre valores observados fornecidos sem imputação.'
        : `Contém ${imputationRatioPct}% de células imputadas e/ou ${syntheticRatioPct}% de dados sintéticos sob metodologia OCDE/JRC.`,
    realSourceAttempted: input.sourceNote || 'Entrada tabular do usuário / fixture delimitada',
    realAccessStatus: resultingNature === 'REAL' ? 'ACCESS_DIRECT_STRUCTURED' : 'ACCESS_PARTIAL',
    realAccessTimestamp: new Date().toISOString(),
    generationOrImputationMethod: `${imputationApplied}; Normalização=${input.normalization}; Ponderação=${input.weighting}; Agregação=${input.aggregation}`,
    methodReference: 'OCDE/JRC Handbook on Constructing Composite Indicators (S01–S10)',
    parametersAndSeed: `seed=${seed}; weights=[${weightsUsed.map((w) => w.toFixed(3)).join(', ')}]`,
    modelAssumptions: 'Polaridade declarada por indicador; independência condicional de ausência sob método selecionado.',
    missingnessMechanism: missingCellsCount > 0 ? 'MAR' : 'UNASSESSED',
    uncertaintyAndInterval: rubinSummary
      ? `Rubin MI (M=${rubinSummary.m}): variância total T=${rubinSummary.totalVarianceT}, FMI=${rubinSummary.fractionMissingInfo}`
      : 'Sensibilidade medida pelo deslocamento de postos entre A03 (Linear) e A05 (MCA Condorcet).',
    imputationRatioPct,
    syntheticRatioPct,
    sensitivitySummary: `Comparação A03 Linear × A04 Geométrica × A05 MCA executada sobre ${nUnits} unidades.`,
    epistemicState: resultingNature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
    operationalStatus: primaryScores.some((s) => s !== null) ? 'PASS' : 'INSUFFICIENT',
    versionAndTimestamp: `OCDE-ENGINE-1.0 @ ${new Date().toISOString()}`,
    lineagePath: ['RAW_MATRIX', `S03:${input.imputation}`, `S05:${input.normalization}`, `S06:${input.weighting}/${input.aggregation}`],
    allowedUses: ['Análise comparativa exploratória', 'Estudo de sensibilidade metodológica', 'Ensino e auditoria MISUS'],
    prohibitedUses: ['Decisão clínica individual', 'Alocação orçamentária oficial sem dados primários verificados', 'Compensação de vetos materiais (AX06)'],
    susDisclaimer: MANDATORY_SUS_DISCLAIMER,
  });

  const scores = input.units.map((unit, i) => {
    const rLin = linearRanks[i];
    const rMca = mcaRanks[i];
    const rankShift = rLin !== null && rMca !== null ? Math.abs(rLin - rMca) : 0;
    return {
      unit,
      score: primaryScores[i],
      rank: primaryRanks[i],
      linearScore: linearScores[i],
      geometricScore: geometricScores[i],
      mcaScore: mcaScores[i],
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
        { symbol: 'λ_k', meaning: 'Autovalores da matriz de correlação R', unit: 'variância', domain: 'λ_k ≥ 0', valueUsed: `[${pcaEigenvalues.join(', ')}]` },
      ],
      steps: [
        `Matriz de correlação ${nInd}×${nInd} computada sobre ${orientedComplete.length} unidades completas.`,
        `Alfa de Cronbach padronizado α = ${cronbachAlpha ?? 'N/A'}.`,
        `Variância explicada por componente principal: [${pcaVarianceExplainedPct.map((v) => `${v}%`).join(', ')}].`,
      ],
      resultFormatted: `α = ${cronbachAlpha ?? 'N/A'} | PC1 = ${pcaVarianceExplainedPct[0] ?? 0}%`,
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
            ? 'CI_c = ∏_{q=1}^Q (I_{q,c})^{w_q},  I_{q,c} > 0'
            : 'MCA_c = (1/(N−1)) Σ_{j≠c} Σ_{q: x_{q,c} > x_{q,j}} w_q',
      sourceRef: 'OCDE/JRC Handbook §6–§7 (A03, A04, A05)',
      symbols: [
        { symbol: 'w_q', meaning: 'Peso normalizado do indicador q (Σw_q = 1)', unit: 'peso', domain: '[0, 1]', valueUsed: `[${weightsUsed.map((w) => w.toFixed(3)).join(', ')}]` },
        { symbol: 'I_{q,c}', meaning: 'Indicador normalizado da unidade c', unit: 'escala normalizada', domain: input.aggregation === 'GEOMETRIC' ? 'ℝ_{>0}' : 'ℝ' },
      ],
      steps: [
        `Normalização: ${input.normalization}; Ponderação: ${input.weighting}; Regra: ${input.aggregation}.`,
        `Células ausentes: ${missingCellsCount}/${totalCellsCount} (${imputationRatioPct}%).`,
        `Deslocamento máximo de posto entre Linear (A03) e MCA Condorcet (A05): ${Math.max(0, ...scores.map((s) => s.rankShiftSensitivity))} posições.`,
      ],
      resultFormatted: `Unidades avaliadas: ${nUnits} | Ressalvas: ${caveatsTriggered.length}`,
      errorBound: rubinSummary ? `Variância total Rubin T = ${rubinSummary.totalVarianceT}` : 'Incerteza avaliada por rank-shift inter-métodos.',
      limitations: ['Agregação linear é totalmente compensatória; verificar sempre perfis desagregados (S08) e AX06.'],
    },
  ];

  return {
    status: primaryScores.some((s) => s !== null) ? 'PASS' : 'INSUFFICIENT',
    epistemicState: resultingNature === 'REAL' ? 'CALCULADO' : 'ESTIMADO',
    dataNature: resultingNature,
    missingCellsCount,
    totalCellsCount,
    imputationApplied,
    rubinSummary,
    cronbachAlpha,
    correlationMatrix,
    pcaEigenvalues,
    pcaVarianceExplainedPct,
    weightsUsed,
    normalizedMatrix,
    scores,
    caveatsTriggered,
    formulas,
    provenance: makeProvenance(),
  };
}
