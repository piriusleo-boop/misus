/**
 * MISUS — ED12 ScientificRouter & Institutional Methods Engine (P12 / NC19, §22)
 *
 * Implements strict fail-closed separation between:
 *  - TESTADO (executable deterministic routines verified by automated unit tests)
 *  - IMPLEMENTADO (executable routines awaiting test confirmation)
 *  - CATALOGADO (documented protocol methods NOT executable in this prototype — blocked fail-closed)
 *  - BLOQUEADO_LACUNA_CORPUS (explicitly preserved corpus gaps — unconditionally blocked)
 *
 * Zero namespace collision: every method is uniquely identified by (namespace, methodId, version).
 * Never inflates CATALOGADO items into executable/implemented coverage.
 * Never fabricates numbers or silently degrades a blocked method into an alternative heuristic.
 */

import {
  MATRIX_IDS,
  METHOD_MATURITY_STATUSES,
  SCIENTIFIC_ROUTING_PURPOSES,
  type MatrixId,
  type MethodMaturityStatus,
  type OECDCompositeInput,
  type ScientificMethodCatalogSummary,
  type ScientificMethodExecutionResult,
  type ScientificMethodRoutingRequest,
  type ScientificMethodRoutingResult,
  type ScientificMethodSpec,
  type ScientificRoutingPurpose,
} from '../../shared/contracts/misus.ts';
import { LVCRETIVS_CONTROLS } from '../../shared/registry/catalogs.ts';
import { computeOECDComposite } from '../indicators/OECDCompositeEngine.ts';

// ---------------------------------------------------------------------------
// Strict numeric & domain guards (zero silent coercion)
// ---------------------------------------------------------------------------

function assertFinite(v: unknown, label: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new Error(`DOMÍNIO BLOQUEADO (ED12): '${label}' deve ser número finito (recebido: ${String(v)}).`);
  }
  return v;
}

function assertNonNegativeInt(v: unknown, label: string): number {
  const n = assertFinite(v, label);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`DOMÍNIO BLOQUEADO (ED12): '${label}' deve ser inteiro não-negativo (recebido: ${n}).`);
  }
  return n;
}

function assertProbability(v: unknown, label: string): number {
  const p = assertFinite(v, label);
  if (p < 0 || p > 1) {
    throw new Error(`DOMÍNIO BLOQUEADO (ED12): '${label}' deve estar em [0, 1] (recebido: ${p}).`);
  }
  return p;
}

function assertPositive(v: unknown, label: string): number {
  const n = assertFinite(v, label);
  if (n <= 0) {
    throw new Error(`DOMÍNIO BLOQUEADO (ED12): '${label}' deve ser estritamente positivo (> 0) (recebido: ${n}).`);
  }
  return n;
}

// ---------------------------------------------------------------------------
// Canonical Namespaced Scientific & Institutional Methods Catalog (§22 / NC19)
// ---------------------------------------------------------------------------

export const SCIENTIFIC_METHOD_CATALOG: readonly ScientificMethodSpec[] = [
  // ===================== EPIDEMIOLOGY & DIAGNOSTIC =====================
  {
    methodId: 'EPI:EFFECT_MEASURES',
    namespace: 'EPI',
    domain: 'EPIDEMIOLOGY_DIAGNOSTIC',
    name: 'Medidas de Efeito Epidemiológico (RR, DR, OR, NNT/NNH)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.3 (MI05)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI05', 'MI02', 'MI16'],
    purposes: ['EVALUATE_INTERVENTION', 'DESCRIBE_NEED'],
    requiredInputs: ['p1 (risco no grupo exposto/intervenção)', 'p0 (risco no comparador)'],
    prerequisites: [
      'Mesmo universo, período de seguimento e definição de desfecho entre intervenção e comparador.',
      'Probabilidades p1, p0 ∈ [0, 1] válidas.',
    ],
    prohibitions: [
      'Proibido converter OR em RR por identidade.',
      'Proibido calcular NNT/NNH quando DR = 0.',
      'Diferença de risco observacional sem identificação causal não prova causalidade.',
    ],
    testIds: ['P12-EPI-EFFECT'],
  },
  {
    methodId: 'EPI:DIAGNOSTIC_ACCURACY',
    namespace: 'EPI',
    domain: 'EPIDEMIOLOGY_DIAGNOSTIC',
    name: 'Acurácia Diagnóstica 2×2 (Se, Sp, VPP, VPN, LR+, LR−, Bayes VPP(π))',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.3 & §13.1 (MI05)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI05', 'MI02'],
    purposes: ['DIAGNOSTIC_ACCURACY'],
    requiredInputs: ['vp', 'fp', 'fn', 'vn', 'prevalence? (opcional π ∈ [0,1])'],
    prerequisites: [
      'Padrão de referência definido e limiar do teste índice fixado.',
      'Contagens inteiras não-negativas (VP, FP, FN, VN).',
    ],
    prohibitions: [
      'Acurácia diagnóstica não equivale a benefício clínico.',
      'Denominador zero bloqueia a razão pertinente (retorna null, jamais Infinity/NaN).',
    ],
    testIds: ['P12-EPI-DIAG'],
  },
  {
    methodId: 'EPI:COVERAGE_TARGETING',
    namespace: 'EPI',
    domain: 'EPIDEMIOLOGY_DIAGNOSTIC',
    name: 'Cobertura de Elegíveis e Erros de Focalização (Inclusão/Exclusão)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.1 & §13.1 (MI06/MI10)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI06', 'MI10', 'MI19'],
    purposes: ['DESCRIBE_NEED', 'EQUITY_ANALYSIS'],
    requiredInputs: ['eligibleCount (|E|)', 'attendedCount (|A|)', 'eligibleAndAttendedCount (|E∩A|)'],
    prerequisites: [
      'Universo, chaves, período e critérios de elegibilidade harmonizados.',
      '|E| > 0 e |E∩A| ≤ min(|E|, |A|).',
    ],
    prohibitions: [
      'Elegibilidade desconhecida jamais é convertida em inelegibilidade.',
      'Quocientes de cobertura/focalização não são escores compostos de qualidade.',
      'Não usar produção de procedimentos como denominador populacional.',
    ],
    testIds: ['P12-EPI-COVERAGE'],
  },
  {
    methodId: 'EPI:EQUITY_CONTRAST',
    namespace: 'EPI',
    domain: 'EPIDEMIOLOGY_DIAGNOSTIC',
    name: 'Contrastes Distributivos de Equidade (CIPI:F61 Diferença & F62 Razão)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.10 F61–F62 & §13.1 (MI06/MI10/MI19)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI06', 'MI10', 'MI19'],
    purposes: ['EQUITY_ANALYSIS', 'DESCRIBE_NEED'],
    requiredInputs: ['groupValue (I_g)', 'referenceValue (I_h)', 'scale (RATIO | INTERVAL)'],
    prerequisites: [
      'Mesmo indicador, definição, período e denominadores comparáveis.',
      'Razão R_{g,h} exige escala de razão e I_h ≠ 0.',
    ],
    prohibitions: [
      'Razão próxima de 1 não prova equidade substantiva.',
      'Não atribuir pesos arbitrários a grupos vulneráveis.',
      'Não é índice oficial único de equidade.',
    ],
    testIds: ['P12-EPI-EQUITY'],
  },
  {
    methodId: 'EPI:INVERSE_VARIANCE_META',
    namespace: 'EPI',
    domain: 'EPIDEMIOLOGY_DIAGNOSTIC',
    name: 'Síntese por Variância Inversa (Efeito Fixo & DerSimonian–Laird Aleatório)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.3 (MI05)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI05', 'MI16'],
    purposes: ['EVALUATE_INTERVENTION'],
    requiredInputs: ['studies: Array<{ id, effect, variance }> (k ≥ 2, v_i > 0)'],
    prerequisites: [
      'Mesmo estimando clínico/epidemiológico e independência entre estudos verificada.',
      'Todas as variâncias v_i > 0.',
    ],
    prohibitions: [
      'Não misturar estudos dependentes/coortes duplicadas sem modelo hierárquico.',
      'Não combinar escalas incompatíveis (ex.: OR e RR crus).',
    ],
    testIds: ['P12-EPI-META'],
  },
  {
    methodId: 'EPI:HSROC_BIVARIATE',
    namespace: 'EPI',
    domain: 'EPIDEMIOLOGY_DIAGNOSTIC',
    name: 'Meta-análise Diagnóstica Bivariada / HSROC',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §13 (PIRO / HSROC)',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI05'],
    purposes: ['DIAGNOSTIC_ACCURACY'],
    requiredInputs: ['Estudos 2×2 múltiplos + otimizador ML/REML hierárquico'],
    prerequisites: ['Motor estatístico ML/REML bivariado (ex.: R mada/lme4) não instalado localmente.'],
    prohibitions: ['Proibido aproximar HSROC por média aritmética simples de sensibilidade e especificidade.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: otimizador hierárquico bivariado/HSROC não está implementado neste protótipo.',
  },

  // ===================== CAUSAL & ECONOMETRICS (F52–F60) =====================
  {
    methodId: 'CAUSAL:F52_RCT_DIFF_MEANS',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F52 — Diferença de Médias em Experimento Randomizado (ATE / ITT)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F52 & §7.3',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI05', 'MI19'],
    purposes: ['CAUSAL_POLICY_EFFECT', 'EVALUATE_INTERVENTION'],
    requiredInputs: ['treatedValues: number[]', 'controlValues: number[]', 'randomized: true', 'estimand'],
    prerequisites: [
      'Atribuição aleatória efetivamente documentada (randomized = true).',
      'Definição explícita de ITT vs efeito do tratamento recebido.',
      'n_treated ≥ 2 e n_control ≥ 2.',
    ],
    prohibitions: [
      'Proibido rotular diferença de médias observacional (randomized = false) como ATE causal.',
    ],
    testIds: ['P12-CAUSAL-F52'],
  },
  {
    methodId: 'CAUSAL:F53_DID_2X2',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F53 — Diferenças-em-Diferenças Canônico 2×2 (DiD)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F53 & §7.3 / SATYA F12',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI05', 'MI19'],
    purposes: ['CAUSAL_POLICY_EFFECT'],
    requiredInputs: [
      'treatedPreMean',
      'treatedPostMean',
      'controlPreMean',
      'controlPostMean',
      'parallelTrendsDeclared: true',
      'noAnticipationDeclared: true',
      'staggeredAdoption: false',
    ],
    prerequisites: [
      'Dois grupos e dois períodos (adoção escalonada explicitamente ausente: staggeredAdoption = false).',
      'Hipótese de tendências paralelas contrafactuais declarada e avaliável.',
      'Ausência de antecipação e estabilidade composicional declaradas.',
    ],
    prohibitions: [
      'Proibido aplicar DiD 2×2 canônico a adoção escalonada com efeitos heterogêneos.',
      'Proibido inferir causalidade sem declaração explícita de tendências paralelas.',
    ],
    testIds: ['P12-CAUSAL-F53'],
  },
  {
    methodId: 'CAUSAL:F56_WALD_IV',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F56 — Variável Instrumental Binária (Estimador de Wald / LATE)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F56 & §7.3',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI05', 'MI19'],
    purposes: ['CAUSAL_POLICY_EFFECT'],
    requiredInputs: [
      'yZ1Mean',
      'yZ0Mean',
      'dZ1Mean',
      'dZ0Mean',
      'relevanceDeclared: true',
      'exclusionDeclared: true',
      'monotonicityDeclared: true',
    ],
    prerequisites: [
      'Primeiro estágio não-nulo: E[D|Z=1] − E[D|Z=0] ≠ 0.',
      'Relevância, restrição de exclusão e monotonicidade explicitamente declaradas.',
    ],
    prohibitions: [
      'Proibido dividir por primeiro estágio nulo (denominador = 0).',
      'Proibido generalizar LATE em aderentes (compliers) como ATE populacional universal.',
    ],
    testIds: ['P12-CAUSAL-F56'],
  },
  {
    methodId: 'CAUSAL:F54_PROPENSITY_MATCHING',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F54 — Pareamento e Escore de Propensão (PSM / IPW)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F54',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI05', 'MI19'],
    purposes: ['CAUSAL_POLICY_EFFECT'],
    requiredInputs: ['Microdados individuais (D, X, Y) + modelo de escore + diagnóstico de equilíbrio e sobreposição'],
    prerequisites: ['Estimador logístico/GBM e verificador de equilíbrio de covariáveis não implementados.'],
    prohibitions: ['Não garante controle de confundimento não observado.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: pareamento/escore de propensão requer microdados e diagnóstico completo de equilíbrio não implementados.',
  },
  {
    methodId: 'CAUSAL:F55_REGRESSION_OLS',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F55 — Regressão Multivariada com Diagnósticos de Modelo',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F55',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI05', 'MI19'],
    purposes: ['CAUSAL_POLICY_EFFECT', 'DESCRIBE_NEED'],
    requiredInputs: ['Matriz de desenho X, desfecho Y, especificação de erros clusterizados e diagnósticos residuais'],
    prerequisites: ['Pipeline econométrico completo com diagnósticos de especificação/dependência não implementado.'],
    prohibitions: ['Coeficiente condicional é associação, jamais efeito causal sem estratégia de identificação.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: regressão multivariada com diagnósticos completos não está implementada.',
  },
  {
    methodId: 'CAUSAL:F57_SHARP_RD',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F57 — Regressão Descontínua (Sharp / Fuzzy RD)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F57',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI05', 'MI19'],
    purposes: ['CAUSAL_POLICY_EFFECT'],
    requiredInputs: ['Variável de ordenamento X, limiar c, seleção de bandwidth ótimo e teste de manipulação McCrary'],
    prerequisites: ['Estimador polinomial local com bandwidth ótimo e teste de continuidade não implementados.'],
    prohibitions: ['Efeito é estritamente local no limiar c; proibida extrapolação populacional global.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: regressão descontínua local com seleção de bandwidth não está implementada.',
  },
  {
    methodId: 'CAUSAL:F58_DEA_CRS',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F58 — Análise Envoltória de Dados (DEA CRS/VRS orientado a insumos)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F58 & Anexo A10',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI08', 'MI13', 'MI19'],
    purposes: ['ECONOMIC_EVALUATION'],
    requiredInputs: ['DMUs homogêneas, matrizes de insumos x_ij ≥ 0 (ao menos um positivo per A10) e produtos y_rj ≥ 0'],
    prerequisites: ['Solver de programação linear certificado não instalado (A10 exige θ ≥ 0 e insumo positivo pertinente).'],
    prohibitions: [
      'Eficiência relativa à fronteira observada não equivale a efeito causal, custo-efetividade ou qualidade clínica.',
    ],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: solver LP certificado para DEA CRS/VRS (com guarda A10) não está implementado.',
  },
  {
    methodId: 'CAUSAL:F59_KMEANS',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F59 — Agrupamento K-means com Seleção de K e Estabilidade',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F59',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI06', 'MI19'],
    purposes: ['DESCRIBE_NEED'],
    requiredInputs: ['Vetores numéricos padronizados, critério de seleção de K, seed e protocolo de estabilidade'],
    prerequisites: ['Rotina de clusterização com auditoria de estabilidade não implementada.'],
    prohibitions: ['Clusters são construção algorítmica, não entidades naturais nem explicações causais.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: agrupamento K-means com teste de estabilidade não está implementado.',
  },
  {
    methodId: 'CAUSAL:F60_ABM_QUALITATIVE',
    namespace: 'CAUSAL',
    domain: 'CAUSAL_ECONOMETRICS',
    name: 'F60 — Simulação Baseada em Agentes (ABM), Levantamentos & Métodos Qualitativos/Mistos',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §3.9 F60',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI04', 'MI17', 'MI19'],
    purposes: ['INSTITUTIONAL_GOVERNANCE', 'MECHANISM_AUDIT'],
    requiredInputs: ['Regras de transição/agentes calibradas ou protocolo qualitativo/triangulação documentado'],
    prerequisites: ['Contrato metodológico específico; não existe equação universal para métodos qualitativos ou ABM.'],
    prohibitions: ['Proibido converter categorias narrativas em escores numéricos arbitrários.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: contrato qualitativo/misto e simulação ABM exigem especificação e motor próprios.',
  },

  // ===================== CONITEC / ATS =====================
  {
    methodId: 'CONITEC:MICROCOSTING_EPISODE',
    namespace: 'CONITEC',
    domain: 'CONITEC_ATS',
    name: 'CONITEC D02 — Microcusteio SUS (Episódio, TDABC, Rateio Conservativo, Depreciação/CAE)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.4 & §8.2 (D02 Microcusteio 2021)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI13', 'MI08', 'MI11'],
    purposes: ['ECONOMIC_EVALUATION'],
    requiredInputs: [
      'items: Array<{ name, quantity, unitCost }>',
      'optional tdabc: { resourceCost, productiveCapacity, timeConsumed }',
      'optional poolAllocation: { poolCost, drivers: number[] }',
      'optional assetCapitalization: { v0, vr, lifeYears, discountRate, method: LINEAR | EAC }',
    ],
    prerequisites: [
      'Moeda, ano-base e perspectiva SUS explícitos.',
      'Capacidade produtiva > 0 (TDABC), Σ drivers > 0 (rateio), vida útil L > 0 e taxa r > −1.',
    ],
    prohibitions: [
      'Não confundir preço de compra, tabela SIGTAP, repasse, despesa ou custo econômico.',
      'Proibido somar investimento integral e custo anual equivalente (CAE) do mesmo ativo no mesmo cálculo.',
    ],
    testIds: ['P12-CONITEC-MICROCOSTING'],
  },
  {
    methodId: 'CONITEC:AIO_BUDGET_IMPACT',
    namespace: 'CONITEC',
    domain: 'CONITEC_ATS',
    name: 'CONITEC D03 — Análise de Impacto Orçamentário (AIO Anual)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.5 & §8.2 (D03 AIO 2012)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI14', 'MI16', 'MI17'],
    purposes: ['BUDGET_IMPACT', 'ECONOMIC_EVALUATION'],
    requiredInputs: ['years: Array<{ year, eligiblePopulation, diffusionNew, unitCostNew, unitCostRef }>'],
    prerequisites: [
      'População elegível ≥ 0, taxa de difusão ∈ [0, 1], custos unitários ≥ 0.',
      'AIO não aplica taxa de desconto automaticamente (distinta de AES).',
    ],
    prohibitions: [
      'Proibido confundir AIO anual com avaliação de custo-efetividade (AES/RCEI) ou com liquidez mensal de caixa (MI15).',
    ],
    testIds: ['P12-CONITEC-AIO'],
  },
  {
    methodId: 'CONITEC:QALY_DISCRETE',
    namespace: 'CONITEC',
    domain: 'CONITEC_ATS',
    name: 'CONITEC P34–P37 — Acumulação Discreta de QALY & Conversão Taxa→Probabilidade',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.5 & §8.2 (MI16)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI16', 'MI05'],
    purposes: ['ECONOMIC_EVALUATION'],
    requiredInputs: [
      'cycles: Array<{ cycle, occupancy, utility, survivalProb? }>',
      'cycleLengthYears',
      'utilityAlreadyEmbedsMortality: boolean',
      'applySurvivalWeighting: boolean',
      'optional constantHazardRate',
    ],
    prerequisites: [
      'Duração do ciclo > 0, ocupação ∈ [0, 1], utilidade finita.',
      'Se utilityAlreadyEmbedsMortality = true, applySurvivalWeighting DEVE ser false (impede dupla contagem de óbito).',
    ],
    prohibitions: [
      'Proibido multiplicar probabilidade de sobrevida S(t) quando a utilidade já incorpora óbito.',
      'Não presumir equivalência automática entre QALY e DALY.',
    ],
    testIds: ['P12-CONITEC-QALY'],
  },
  {
    methodId: 'CONITEC:D01_D08_PROFILES',
    namespace: 'CONITEC',
    domain: 'CONITEC_ATS',
    name: 'Perfis Editoriais CONITEC D01–D08 e Regras de Reconhecimento R01–R16',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §8.2 (Edições históricas 2012–2026)',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI05', 'MI13', 'MI14', 'MI16', 'MI18'],
    purposes: ['ECONOMIC_EVALUATION', 'EVALUATE_INTERVENTION'],
    requiredInputs: ['Documento oficial vigente da diretriz CONITEC específica'],
    prerequisites: ['Revalidação externa de vigência normativa dos perfis históricos D01–D08.'],
    prohibitions: ['Valores históricos de taxa/limiar citados nos anexos não são parâmetros universais vigentes.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: perfis editoriais históricos D01–D08 exigem conferência do documento oficial vigente.',
  },
  {
    methodId: 'CONITEC:GRADE_AMSTAR2',
    namespace: 'CONITEC',
    domain: 'CONITEC_ATS',
    name: 'CONITEC D07 — Certeza da Evidência (GRADE) & Qualidade de Revisões (AMSTAR 2)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §7.3, §8.2 (D07) & §13',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI05', 'MI18'],
    purposes: ['EVALUATE_INTERVENTION'],
    requiredInputs: ['Avaliação por domínio crítico com julgamento humano qualificado por desfecho'],
    prerequisites: ['Cotejo dos critérios oficiais GRADE / AMSTAR 2 e adjudicação humana independente.'],
    prohibitions: ['Proibido converter escalas ordinais GRADE/AMSTAR 2 em escore numérico de verdade.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: GRADE e AMSTAR 2 exigem julgamento ordinal humano por desfecho/domínio, nunca escore automático.',
  },

  // ===================== CIPI / TDM / MAPP =====================
  {
    methodId: 'CIPI:P01_P17_M01_M32',
    namespace: 'CIPI',
    domain: 'CIPI_TDM_MAPP',
    name: 'CIPI — Análise Institucional (3 Is, P01–P17, M01–M32, F01–F70)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §8.1 & Capítulo 9',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI03', 'MI09', 'MI12'],
    purposes: ['INSTITUTIONAL_GOVERNANCE'],
    requiredInputs: ['Evidência documental de competências, instrumentos normativos, atores e pactuações CIT/CIB/CIR'],
    prerequisites: ['Mapeamento documental primário sem atribuição de intenções não observadas.'],
    prohibitions: ['Proibido atribuir pesos cardinais fictícios de poder aos atores institucionais.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: contratos institucionais CIPI (M01–M32) são roteiros documentais, sem motor automatizado de ponderação.',
  },
  {
    methodId: 'TDM:THEORY_OF_CHANGE',
    namespace: 'TDM',
    domain: 'CIPI_TDM_MAPP',
    name: 'TDM — Teoria da Mudança (TDM-01 a TDM-05)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §8.1 (MI04)',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI04', 'MI05', 'MI19'],
    purposes: ['MECHANISM_AUDIT', 'INSTITUTIONAL_GOVERNANCE'],
    requiredInputs: ['Cadeia explícita de problema, insumos, atividades, resultados, impacto, premissas e hipóteses rivais'],
    prerequisites: ['Vinculação de cada elo causal a evidência empírica ou marcação NÃO_VERIFICADO.'],
    prohibitions: ['Elos da teoria da mudança são hipóteses, jamais causa comprovada por si sós.'],
    testIds: [],
    blockingNote: 'Método CATALOGADO apenas: TDM-01..05 opera como contrato estruturado de hipóteses causais em MI04.',
  },
  {
    methodId: 'MAPP:EVALUABILITY_RUBRIC',
    namespace: 'MAPP',
    domain: 'CIPI_TDM_MAPP',
    name: 'MAPP ex ante — Rubrica e Pontuação de Maturidade Avaliativa (MAPP-01 a MAPP-10)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §8.1 & §13.2 (Anexo A01 §7.7 / Quadro 59)',
    maturity: 'BLOQUEADO_LACUNA_CORPUS',
    executable: false,
    targetMatrices: ['MI19'],
    purposes: ['MATURITY_ASSESSMENT'],
    requiredInputs: ['Manual original MAPP com tabela de fronteiras inequívoca e pesos oficiais completos'],
    prerequisites: [
      'Resolução das lacunas preservadas em MAPP-05, MAPP-08 e MAPP-10.',
      'Esclarecimento das fronteiras estritas b=0,5, i=0,5 e a=0,25 e da faixa sem fórmula no Quadro 59 (A01).',
    ],
    prohibitions: [
      'Proibido preencher lacunas do Quadro 59 ou converter ausência de pesos/TRI em peso igual.',
      'Maturidade avaliativa não mede capacidade instalada, eficiência clínica, autorização fiscal ou continuidade.',
    ],
    testIds: [],
    blockingNote:
      'BLOQUEADO POR LACUNA PRESERVADA NO CORPUS (§13.2): MAPP-05/08/10, fronteiras ambíguas b=0,5/i=0,5/a=0,25 e faixa sem fórmula no Quadro 59 exigem cotejo do manual original.',
  },

  // ===================== NAYA & LVCRETIVS =====================
  {
    methodId: 'NAYA:B1_B7_HEPTAVALENT',
    namespace: 'NAYA',
    domain: 'NAYA_LVCRETIVS',
    name: 'NAYA — Predicação Heptavalente Contextual (B1–B7)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §6 (B1–B7; sem B0)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI01', 'MI03', 'MI04', 'MI18', 'MI20'],
    purposes: ['MECHANISM_AUDIT', 'INSTITUTIONAL_GOVERNANCE'],
    requiredInputs: [
      'targetId',
      'perspectives: Array<{ perspective, mark: A | N | E, condition, disjointFromOthers, hasSupport }>',
    ],
    prerequisites: [
      'Conjunto não-vazio de marcas dentre {A, N, E} (7 subconjuntos não-vazios; não existe B0).',
      'Para pluralidade válida {A, N} (B3), exigir mesmo alvo, comparabilidade, suporte e condições distintas/disjuntas.',
    ],
    prohibitions: [
      'Não existe B0.',
      'Proibido somar ou multiplicar rótulos NAYA como números.',
      'Proibido disfarçar conflito real no mesmo referente/condição como pluralidade válida B3.',
    ],
    testIds: ['P12-NAYA-B1B7'],
  },
  {
    methodId: 'NAYA:NY01_NY22_LENSES',
    namespace: 'NAYA',
    domain: 'NAYA_LVCRETIVS',
    name: 'NAYA — Lentes e Regras Estendidas (NY01–NY22, R01–R30, G01–G13)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §6 & §6.1',
    maturity: 'BLOQUEADO_LACUNA_CORPUS',
    executable: false,
    targetMatrices: ['MI01', 'MI20'],
    purposes: ['MECHANISM_AUDIT'],
    requiredInputs: ['Definição autenticada integral de NY01–NY22, R01–R30 e G01–G13'],
    prerequisites: ['Incorporação do documento primário autenticado ausente no corpus recebido.'],
    prohibitions: ['Proibido reconstruir NY01–NY22 por memória ou inventar equivalências com matrizes.'],
    testIds: [],
    blockingNote:
      'BLOQUEADO POR LACUNA PRESERVADA NO CORPUS (§6 / §6.1): definições integrais de NY01–NY22, R01–R30 e G01–G13 não constam do corpus recebido.',
  },
  {
    methodId: 'LVCRETIVS:M01_M15_CONTROLS',
    namespace: 'LVCRETIVS',
    domain: 'NAYA_LVCRETIVS',
    name: 'LVCRETIVS — Auditoria de Controles de Mecanismo e Fenômeno (M01–M15)',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §9 (LVCRETIVS:M01–M15)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI01', 'MI02', 'MI03', 'MI04', 'MI05', 'MI06', 'MI07', 'MI08', 'MI10', 'MI11', 'MI14', 'MI15', 'MI17', 'MI18', 'MI19', 'MI20'],
    purposes: ['MECHANISM_AUDIT', 'DESCRIBE_NEED', 'EVALUATE_INTERVENTION'],
    requiredInputs: ['targetMatrices: MatrixId[]', 'verifiedControls: Record<string, { witnessRef, note }>'],
    prerequisites: ['Cada controle aplicável às matrizes selecionadas exige testemunho explícito ou permanece NÃO_VERIFICADO.'],
    prohibitions: [
      'Hipótese concorrente não é explicação identificada.',
      'Não confundir LVCRETIVS:M01 com CIPI:M01.',
    ],
    testIds: ['P12-LVCRETIVS-M01M15'],
  },
  {
    methodId: 'LVCRETIVS:N00_N19_L01_L20',
    namespace: 'LVCRETIVS',
    domain: 'NAYA_LVCRETIVS',
    name: 'VITANDA / LVCRETIVS — Controles Estendidos N00–N19 e L01–L20',
    version: '1.0',
    corpusReference: 'MISUS Protocolo Geral §6.1',
    maturity: 'BLOQUEADO_LACUNA_CORPUS',
    executable: false,
    targetMatrices: ['MI04', 'MI20'],
    purposes: ['MECHANISM_AUDIT'],
    requiredInputs: ['Formulação completa autenticada de N00–N19 e L01–L20'],
    prerequisites: ['Disponibilização da norma primária completa ausente no corpus recebido.'],
    prohibitions: ['Proibido presumir implementação ou reconstruir N00–N19 / L01–L20 por memória.'],
    testIds: [],
    blockingNote:
      'BLOQUEADO POR LACUNA PRESERVADA NO CORPUS (§6.1): formulações completas de N00–N19 e L01–L20 não constam do corpus recebido.',
  },

  // ===================== OCDE / JRC COMPOSITE =====================
  {
    methodId: 'OCDE:S01_S10_PIPELINE',
    namespace: 'OCDE',
    domain: 'OCDE_JRC_COMPOSITE',
    name: 'OCDE/JRC — Motor Executável de Indicadores Compostos (IMP00/04/09, W01/02/CUSTOM, A03/04/05)',
    version: '1.0',
    corpusReference: 'OCDE_Metodologia S01–S10 (P08 / NC12)',
    maturity: 'TESTADO',
    executable: true,
    targetMatrices: ['MI06', 'MI19'],
    purposes: ['COMPOSITE_INDICATOR'],
    requiredInputs: ['OECDCompositeInput (units, indicators, normalization, imputation, weighting, aggregation)'],
    prerequisites: [
      'Validação de amplitude/variância não-nula, imputação múltipla de Rubin sobre M análises completas e pesos estritos.',
      'Indicador composto não substitui vetos não-compensatórios nem substitui decomposição S08.',
    ],
    prohibitions: [
      'Proibido aplicar agregação geométrica A04 sobre valores ≤ 0 sem guarda explícita (D05).',
      'Proibido mascarar déficit de estrato na média agregada.',
    ],
    testIds: ['P08-OCDE-S01S10', 'P12-OCDE-DELEGATE'],
  },
  {
    methodId: 'OCDE:CATALOG_UNIMPLEMENTED_METHODS',
    namespace: 'OCDE',
    domain: 'OCDE_JRC_COMPOSITE',
    name: 'OCDE/JRC — Métodos Catalogados Não Executáveis (IMP01–03/05–08/10, W03–W09, A01–A02, D14)',
    version: '1.0',
    corpusReference: 'OCDE_Metodologia S03/S06 & Ressalva D14',
    maturity: 'CATALOGADO',
    executable: false,
    targetMatrices: ['MI06', 'MI19'],
    purposes: ['COMPOSITE_INDICATOR'],
    requiredInputs: ['Implementação específica + tabelas externas documentadas (AHP RI, Sobol, SEM, redes bayesianas)'],
    prerequisites: ['Implementação de rotinas específicas e parâmetros externos documentados (ressalva D14).'],
    prohibitions: ['Proibido fingir execução de AHP/DEA/BOD/UCM/BAP/CA/MCMC degradando silenciosamente para pesos iguais.'],
    testIds: [],
    blockingNote:
      'Método CATALOGADO apenas: IMP01–03/05–08/10, W03–W09 (DEA/BOD/UCM/BAP/AHP/CA) e A01–A02 não estão implementados neste protótipo (ver D14).',
  },
];

const METHOD_INDEX = new Map<string, ScientificMethodSpec>(
  SCIENTIFIC_METHOD_CATALOG.map((m) => [m.methodId, m]),
);

// ---------------------------------------------------------------------------
// Catalog Inspection (strictly honest — never counts CATALOGADO as implemented)
// ---------------------------------------------------------------------------

export function getScientificMethodCatalog(): ScientificMethodCatalogSummary {
  const byMaturity: Record<MethodMaturityStatus, number> = {
    CATALOGADO: 0,
    IMPLEMENTADO: 0,
    TESTADO: 0,
    BLOQUEADO_LACUNA_CORPUS: 0,
  };

  for (const m of SCIENTIFIC_METHOD_CATALOG) {
    if (!METHOD_MATURITY_STATUSES.includes(m.maturity)) {
      throw new Error(`Status de maturidade inválido em catálogo ED12: ${String(m.maturity)}`);
    }
    byMaturity[m.maturity] += 1;
  }

  const totalMethods = SCIENTIFIC_METHOD_CATALOG.length;
  const executableCount = byMaturity.IMPLEMENTADO + byMaturity.TESTADO;
  const catalogOnlyCount = byMaturity.CATALOGADO;
  const blockedByCorpusGapCount = byMaturity.BLOQUEADO_LACUNA_CORPUS;
  const executableRatioPct = totalMethods > 0 ? Number(((executableCount / totalMethods) * 100).toFixed(2)) : 0;

  return {
    totalMethods,
    byMaturity,
    executableCount,
    catalogOnlyCount,
    blockedByCorpusGapCount,
    executableRatioPct,
    methods: SCIENTIFIC_METHOD_CATALOG.map((m) => ({
      ...m,
      targetMatrices: [...m.targetMatrices],
      purposes: [...m.purposes],
      requiredInputs: [...m.requiredInputs],
      prerequisites: [...m.prerequisites],
      prohibitions: [...m.prohibitions],
      testIds: [...m.testIds],
    })),
    honestyStatement: `Separação estrita (§22 / NC19): ${executableCount}/${totalMethods} métodos (${executableRatioPct}%) são executáveis (TESTADO=${byMaturity.TESTADO}, IMPLEMENTADO=${byMaturity.IMPLEMENTADO}); ${catalogOnlyCount} são apenas CATALOGADO e ${blockedByCorpusGapCount} são BLOQUEADO_LACUNA_CORPUS — ambos bloqueados fail-closed em tentativa de execução. Maturidade técnica não implica eficácia empírica nem release_global.`,
  };
}

export function getScientificMethodSpec(methodId: string): ScientificMethodSpec | null {
  return METHOD_INDEX.get(methodId) ?? null;
}

// ---------------------------------------------------------------------------
// ROUTE_METHOD (§13) — Question & Purpose Driven Method Routing
// ---------------------------------------------------------------------------

export function routeScientificMethods(request: ScientificMethodRoutingRequest): ScientificMethodRoutingResult {
  if (!request.question || request.question.trim().length < 5) {
    throw new Error('ROTEAMENTO BLOQUEADO (ED12): Pergunta analítica explícita (≥ 5 caracteres) é obrigatória.');
  }
  if (!SCIENTIFIC_ROUTING_PURPOSES.includes(request.purpose)) {
    throw new Error(`ROTEAMENTO BLOQUEADO (ED12): Finalidade '${String(request.purpose)}' fora do conjunto fechado §13.`);
  }
  const targetMatrices = (request.targetMatrices ?? []).filter((m): m is MatrixId =>
    (MATRIX_IDS as readonly string[]).includes(m),
  );
  const designType = request.designType ?? 'UNKNOWN';
  const estimand = request.estimand?.trim() || 'ESTIMANDO_NÃO_DECLARADO (exige especificação antes de inferência)';

  const matching = SCIENTIFIC_METHOD_CATALOG.filter((m) => {
    const matchesPurpose = m.purposes.includes(request.purpose);
    const matchesMatrix =
      targetMatrices.length === 0 || m.targetMatrices.some((tm) => targetMatrices.includes(tm));
    return matchesPurpose && matchesMatrix;
  });

  const executableMethods: ScientificMethodSpec[] = [];
  const catalogOnlyMethods: ScientificMethodSpec[] = [];
  const blockedByCorpusGapMethods: ScientificMethodSpec[] = [];
  const excludedIncompatibleMethods: Array<{ methodId: string; name: string; reason: string }> = [];
  const warnings: string[] = [];

  for (const m of matching) {
    // Design-based incompatibility guards (MISUS §13)
    if (m.methodId === 'CAUSAL:F52_RCT_DIFF_MEANS' && designType !== 'EXPERIMENTAL' && designType !== 'UNKNOWN') {
      excludedIncompatibleMethods.push({
        methodId: m.methodId,
        name: m.name,
        reason: `Incompatível com desenho '${designType}': F52 exige atribuição aleatória experimental (MISUS §7.3).`,
      });
      continue;
    }
    if (
      (m.namespace === 'CAUSAL' || m.methodId === 'EPI:EFFECT_MEASURES') &&
      designType === 'ADMINISTRATIVE_SERIES' &&
      request.purpose === 'CAUSAL_POLICY_EFFECT'
    ) {
      warnings.push(
        `ALERTA CAUSAL (§13): Desenho '${designType}' (série administrativa isolada) não identifica efeito causal automaticamente — exige estratégia explícita de identificação e pressupostos verificáveis.`,
      );
    }

    if (m.maturity === 'TESTADO' || m.maturity === 'IMPLEMENTADO') {
      executableMethods.push(m);
    } else if (m.maturity === 'CATALOGADO') {
      catalogOnlyMethods.push(m);
    } else {
      blockedByCorpusGapMethods.push(m);
    }
  }

  // Explicit incompatible exclusions for common domain confusions
  if (request.purpose === 'DESCRIBE_NEED') {
    const did = METHOD_INDEX.get('CAUSAL:F53_DID_2X2')!;
    excludedIncompatibleMethods.push({
      methodId: did.methodId,
      name: did.name,
      reason: 'Finalidade descritiva não deve acionar inferência causal automática sem estimando contrafactual.',
    });
  }
  if (request.purpose === 'BUDGET_IMPACT') {
    const rct = METHOD_INDEX.get('CAUSAL:F52_RCT_DIFF_MEANS')!;
    excludedIncompatibleMethods.push({
      methodId: rct.methodId,
      name: rct.name,
      reason: 'AIO projeta dispêndio orçamentário anual incremental (D03), distinto de ensaio clínico ou avaliação econômica AES.',
    });
  }
  if (request.purpose === 'ECONOMIC_EVALUATION') {
    const mapp = METHOD_INDEX.get('MAPP:EVALUABILITY_RUBRIC')!;
    excludedIncompatibleMethods.push({
      methodId: mapp.methodId,
      name: mapp.name,
      reason: 'Maturidade avaliativa (MAPP) não mede eficiência clínica, custo-efetividade, capacidade ou liquidez (§13.2).',
    });
  }

  if (!request.estimand || request.estimand.trim().length === 0) {
    warnings.push('Estimando não declarado explicitamente na requisição de roteamento — obrigatório antes de executar inferência.');
  }
  if (blockedByCorpusGapMethods.length > 0) {
    warnings.push(
      `${blockedByCorpusGapMethods.length} método(s) aplicável(is) está(ão) bloqueado(s) por lacuna preservada no corpus e não será(ão) simulado(s).`,
    );
  }

  const prerequisitesChecklist = Array.from(
    new Set([...executableMethods, ...catalogOnlyMethods, ...blockedByCorpusGapMethods].flatMap((m) => m.prerequisites)),
  );

  return {
    routeVersion: 'ROUTE_METHOD-1.0',
    purpose: request.purpose,
    question: request.question,
    estimand,
    designType,
    executableMethods,
    catalogOnlyMethods,
    blockedByCorpusGapMethods,
    excludedIncompatibleMethods,
    prerequisitesChecklist,
    warnings,
    honestSummary: `Roteamento para finalidade '${request.purpose}': ${executableMethods.length} executável(is), ${catalogOnlyMethods.length} apenas CATALOGADO (bloqueados na execução), ${blockedByCorpusGapMethods.length} BLOQUEADO_LACUNA_CORPUS e ${excludedIncompatibleMethods.length} excluído(s) por incompatibilidade metodológica.`,
  };
}

// ---------------------------------------------------------------------------
// Individual Hardened Scientific Method Implementations
// ---------------------------------------------------------------------------

/** 1. EPI:EFFECT_MEASURES — RR, DR, OR, NNT/NNH (MISUS §7.3) */
function runEffectMeasures(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const p1 = assertProbability(payload.p1, 'p1');
  const p0 = assertProbability(payload.p0, 'p0');

  const dr = p1 - p0;
  const rr = p0 > 0 ? p1 / p0 : null;
  const rrBlockedReason = p0 === 0 ? 'RR indefinido: risco no comparador p0 = 0 (denominador nulo).' : null;

  let or: number | null = null;
  let orBlockedReason: string | null = null;
  if (p0 === 0 || p0 === 1 || p1 === 1) {
    orBlockedReason = 'OR indefinido na fronteira p0 ∈ {0, 1} ou p1 = 1 (odds zero ou infinito).';
  } else {
    const odds1 = p1 / (1 - p1);
    const odds0 = p0 / (1 - p0);
    or = odds1 / odds0;
  }

  const nntOrNnh = dr !== 0 ? 1 / Math.abs(dr) : null;
  const nntLabel = dr < 0 ? 'NNT (redução de risco)' : dr > 0 ? 'NNH (aumento de risco)' : 'INDEFINIDO (DR = 0)';

  return {
    formulaUsed: 'RR = p1/p0; DR = p1 − p0; OR = [p1/(1−p1)] / [p0/(1−p0)]; NNT/NNH = 1/|DR| (DR ≠ 0)',
    output: {
      p1,
      p0,
      riskDifferenceDR: dr,
      riskRatioRR: rr,
      rrBlockedReason,
      oddsRatioOR: or,
      orBlockedReason,
      orEqualsRrProhibited: true,
      nntOrNnh,
      nntDirection: nntLabel,
    },
    assumptions: [
      'Mesmo universo elegível, horizonte temporal e definição de desfecho entre intervenção e comparador.',
    ],
    caveats: [
      'OR e RR são medidas distintas; proibido converter OR em RR por identidade (§7.3).',
      'Diferença ou razão de riscos em dados observacionais não implica efeito causal sem identificação.',
    ],
  };
}

/** 2. EPI:DIAGNOSTIC_ACCURACY — 2×2 Se, Sp, VPP, VPN, LR+, LR-, Bayes VPP(π) (MISUS §7.3 & §13.1) */
function runDiagnosticAccuracy(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const vp = assertNonNegativeInt(payload.vp, 'vp');
  const fp = assertNonNegativeInt(payload.fp, 'fp');
  const fn = assertNonNegativeInt(payload.fn, 'fn');
  const vn = assertNonNegativeInt(payload.vn, 'vn');
  const total = vp + fp + fn + vn;
  if (total === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (EPI:DIAGNOSTIC_ACCURACY): Tabela 2×2 totalmente vazia (VP+FP+FN+VN = 0).');
  }

  const se = vp + fn > 0 ? vp / (vp + fn) : null;
  const sp = vn + fp > 0 ? vn / (vn + fp) : null;
  const vppSample = vp + fp > 0 ? vp / (vp + fp) : null;
  const vpnSample = vn + fn > 0 ? vn / (vn + fn) : null;
  const accuracy = (vp + vn) / total;
  const samplePrevalence = (vp + fn) / total;

  const lrPositive = se !== null && sp !== null && 1 - sp > 0 ? se / (1 - sp) : null;
  const lrNegative = se !== null && sp !== null && sp > 0 ? (1 - se) / sp : null;

  let bayesVpp: number | null = null;
  let bayesVpn: number | null = null;
  let prevalenceUsed: number | null = null;
  if (payload.prevalence !== undefined && payload.prevalence !== null) {
    const pi = assertProbability(payload.prevalence, 'prevalence');
    prevalenceUsed = pi;
    if (se !== null && sp !== null) {
      const denomVpp = se * pi + (1 - sp) * (1 - pi);
      bayesVpp = denomVpp > 0 ? (se * pi) / denomVpp : null;
      const denomVpn = sp * (1 - pi) + (1 - se) * pi;
      bayesVpn = denomVpn > 0 ? (sp * (1 - pi)) / denomVpn : null;
    }
  }

  return {
    formulaUsed: 'Se=VP/(VP+FN), Sp=VN/(VN+FP), VPP=VP/(VP+FP), VPN=VN/(VN+FN), VPP(π)=Se·π/[Se·π+(1−Sp)(1−π)]',
    output: {
      counts: { vp, fp, fn, vn, total },
      sensitivity: se,
      specificity: sp,
      vppSample,
      vpnSample,
      accuracy,
      samplePrevalence,
      lrPositive,
      lrNegative,
      prevalenceUsed,
      bayesVpp,
      bayesVpn,
    },
    assumptions: [
      'Padrão de referência válido e limiar de positividade do teste índice previamente fixado.',
    ],
    caveats: [
      'Acurácia diagnóstica não equivale a benefício clínico ou efetividade assistencial (§13.1).',
      'Valores preditivos dependem criticamente da prevalência populacional π.',
    ],
  };
}

/** 3. EPI:COVERAGE_TARGETING — Coverage, Undue Inclusion & Exclusion Error (MISUS §7.1 & §13.1) */
function runCoverageTargeting(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const eligibleCount = assertNonNegativeInt(payload.eligibleCount, 'eligibleCount');
  const attendedCount = assertNonNegativeInt(payload.attendedCount, 'attendedCount');
  const intersection = assertNonNegativeInt(payload.eligibleAndAttendedCount, 'eligibleAndAttendedCount');

  if (eligibleCount === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (EPI:COVERAGE_TARGETING): Denominador de elegíveis |E| deve ser > 0.');
  }
  if (intersection > eligibleCount || intersection > attendedCount) {
    throw new Error(
      `DOMÍNIO BLOQUEADO (EPI:COVERAGE_TARGETING): |E∩A| (${intersection}) não pode exceder |E| (${eligibleCount}) nem |A| (${attendedCount}).`,
    );
  }

  const coverage = intersection / eligibleCount;
  const exclusionCount = eligibleCount - intersection;
  const exclusionRate = exclusionCount / eligibleCount;
  const undueInclusionCount = attendedCount - intersection;
  const undueInclusionRate = attendedCount > 0 ? undueInclusionCount / attendedCount : null;

  return {
    formulaUsed: 'C = |E∩A|/|E|; Exclusão = |E\\A|/|E|; Inclusão indevida = |A\\E|/|A|',
    output: {
      eligibleCount,
      attendedCount,
      eligibleAndAttendedCount: intersection,
      coverage,
      exclusionCount,
      exclusionRate,
      undueInclusionCount,
      undueInclusionRate,
    },
    assumptions: [
      'Universo, período, território, chaves individuais e critérios de elegibilidade harmonizados.',
    ],
    caveats: [
      'Elegibilidade desconhecida não equivale a inelegibilidade (§7.1).',
      'Cobertura e erros de focalização têm interpretação própria e não são escores compostos de qualidade.',
    ],
  };
}

/** 4. EPI:EQUITY_CONTRAST — F61 Difference & F62 Ratio (MISUS §3.10) */
function runEquityContrast(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const ig = assertFinite(payload.groupValue, 'groupValue');
  const ih = assertFinite(payload.referenceValue, 'referenceValue');
  const scale = payload.scale === 'INTERVAL' ? 'INTERVAL' : 'RATIO';
  const unit = typeof payload.unit === 'string' && payload.unit.trim() ? payload.unit.trim() : 'unidade_do_indicador';

  const differenceF61 = ig - ih;
  let ratioF62: number | null = null;
  let ratioBlockedReason: string | null = null;
  if (scale !== 'RATIO') {
    ratioBlockedReason = 'F62 bloqueada: razão R_{g,h} exige escala de razão (escala informada: INTERVAL).';
  } else if (ih === 0) {
    ratioBlockedReason = 'F62 bloqueada: denominador de referência I_h = 0.';
  } else if (ig < 0 || ih < 0) {
    ratioBlockedReason = 'F62 bloqueada: razão em escala de razão exige valores não-negativos.';
  } else {
    ratioF62 = ig / ih;
  }

  return {
    formulaUsed: 'F61: D_{g,h} = I_g − I_h; F62: R_{g,h} = I_g / I_h (I_h ≠ 0, escala de razão)',
    output: {
      groupValue: ig,
      referenceValue: ih,
      unit,
      scale,
      differenceF61,
      ratioF62,
      ratioBlockedReason,
    },
    assumptions: [
      'Mesmo indicador, período, definição e denominadores comparáveis entre os grupos g e h.',
    ],
    caveats: [
      'Diferença entre percentuais é expressa em pontos percentuais; não é efeito causal.',
      'Razão próxima de 1 não prova equidade substantiva (§3.10 F62).',
      'F61–F62 não constituem índice oficial único de equidade.',
    ],
  };
}

/** 5. EPI:INVERSE_VARIANCE_META — Fixed + DerSimonian–Laird Random Effects (MISUS §7.3) */
function runInverseVarianceMeta(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const studies = payload.studies;
  if (!Array.isArray(studies) || studies.length < 2) {
    throw new Error('DOMÍNIO BLOQUEADO (EPI:INVERSE_VARIANCE_META): São necessários ao menos 2 estudos com efeito e variância > 0.');
  }

  const parsed = studies.map((s, idx) => {
    const rec = s as Record<string, unknown>;
    const id = typeof rec?.id === 'string' && rec.id.trim() ? rec.id.trim() : `S${idx + 1}`;
    const effect = assertFinite(rec?.effect, `studies[${idx}].effect`);
    const variance = assertPositive(rec?.variance, `studies[${idx}].variance`);
    return { id, effect, variance };
  });

  const wFixed = parsed.map((s) => 1 / s.variance);
  const sumW = wFixed.reduce((a, b) => a + b, 0);
  const thetaFixed = parsed.reduce((acc, s, i) => acc + wFixed[i] * s.effect, 0) / sumW;
  const seFixed = Math.sqrt(1 / sumW);

  const Q = parsed.reduce((acc, s, i) => acc + wFixed[i] * (s.effect - thetaFixed) ** 2, 0);
  const df = parsed.length - 1;
  const sumW2 = wFixed.reduce((a, b) => a + b * b, 0);
  const C = sumW - sumW2 / sumW;
  const tau2 = C > 0 ? Math.max(0, (Q - df) / C) : 0;
  const i2Pct = Q > 0 ? Math.max(0, ((Q - df) / Q) * 100) : 0;

  const wRandom = parsed.map((s) => 1 / (s.variance + tau2));
  const sumWRandom = wRandom.reduce((a, b) => a + b, 0);
  const thetaRandom = parsed.reduce((acc, s, i) => acc + wRandom[i] * s.effect, 0) / sumWRandom;
  const seRandom = Math.sqrt(1 / sumWRandom);

  return {
    formulaUsed: 'θ̂_FE = Σ(θ_i/v_i)/Σ(1/v_i); τ²_DL = max(0,(Q−df)/C); θ̂_RE = Σ(θ_i/(v_i+τ²))/Σ(1/(v_i+τ²))',
    output: {
      studyCount: parsed.length,
      fixedEffect: {
        estimate: thetaFixed,
        se: seFixed,
        ci95: [thetaFixed - 1.96 * seFixed, thetaFixed + 1.96 * seFixed],
      },
      randomEffectsDL: {
        estimate: thetaRandom,
        se: seRandom,
        ci95: [thetaRandom - 1.96 * seRandom, thetaRandom + 1.96 * seRandom],
        tau2,
      },
      heterogeneity: {
        cochranQ: Q,
        df,
        iSquaredPct: i2Pct,
      },
    },
    assumptions: [
      'Estudos independentes sobre o mesmo estimando em escala aditiva compatível (ex.: log-RR, log-OR ou diferença de médias).',
    ],
    caveats: [
      'Não elimina risco de viés primário, viés de publicação ou duplicação de coortes.',
      'IC95% usa aproximação normal assintótica; para k pequeno com alta heterogeneidade, preferir Hartung–Knapp.',
    ],
  };
}

/** 6. CAUSAL:F52_RCT_DIFF_MEANS — Experimental Difference in Means */
function runF52RctDiffMeans(payload: Record<string, unknown>): {
  blockedPrerequisite?: string;
  formulaUsed: string;
  output: Record<string, unknown> | null;
  assumptions: string[];
  caveats: string[];
} {
  if (payload.randomized !== true) {
    return {
      blockedPrerequisite:
        'PRÉ-REQUISITO BLOQUEADO (CAUSAL:F52): Atribuição aleatória (randomized=true) não declarada. Proibido rotular diferença observacional de médias como efeito causal ATE (§3.9 F52).',
      formulaUsed: 'τ̂ = Ȳ_{Z=1} − Ȳ_{Z=0}',
      output: null,
      assumptions: [],
      caveats: ['Reclassificar como contraste descritivo ou adotar estratégia de identificação observacional válida.'],
    };
  }
  const estimand = typeof payload.estimand === 'string' && payload.estimand.trim() ? payload.estimand.trim() : null;
  if (!estimand) {
    return {
      blockedPrerequisite:
        'PRÉ-REQUISITO BLOQUEADO (CAUSAL:F52): Estimando explícito (ex.: ITT ou per-protocol) obrigatório.',
      formulaUsed: 'τ̂ = Ȳ_{Z=1} − Ȳ_{Z=0}',
      output: null,
      assumptions: [],
      caveats: [],
    };
  }
  if (!Array.isArray(payload.treatedValues) || !Array.isArray(payload.controlValues)) {
    throw new Error('DOMÍNIO BLOQUEADO (CAUSAL:F52): treatedValues e controlValues devem ser vetores numéricos.');
  }
  const tVals = payload.treatedValues.map((v, i) => assertFinite(v, `treatedValues[${i}]`));
  const cVals = payload.controlValues.map((v, i) => assertFinite(v, `controlValues[${i}]`));
  if (tVals.length < 2 || cVals.length < 2) {
    throw new Error('DOMÍNIO BLOQUEADO (CAUSAL:F52): Necessário n_treated ≥ 2 e n_control ≥ 2 para variância amostral.');
  }

  const mean = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const sampleVar = (arr: number[], m: number) =>
    arr.reduce((acc, x) => acc + (x - m) ** 2, 0) / (arr.length - 1);

  const meanT = mean(tVals);
  const meanC = mean(cVals);
  const varT = sampleVar(tVals, meanT);
  const varC = sampleVar(cVals, meanC);
  const tauHat = meanT - meanC;
  const seWelch = Math.sqrt(varT / tVals.length + varC / cVals.length);

  return {
    formulaUsed: 'τ̂ = Ȳ_{Z=1} − Ȳ_{Z=0}; SE_Welch = √(s_1²/n_1 + s_0²/n_0)',
    output: {
      estimand,
      nTreated: tVals.length,
      nControl: cVals.length,
      meanTreated: meanT,
      meanControl: meanC,
      tauHat,
      seWelch,
      ci95Approx: [tauHat - 1.96 * seWelch, tauHat + 1.96 * seWelch],
    },
    assumptions: [
      'Randomização válida, consistência (SUTVA), ausência de interferência não modelada e controle de perdas.',
    ],
    caveats: [
      'Aproximação de IC95% assume normalidade assintótica; para clusters ou amostras pequenas, aplicar inferência apropriada.',
    ],
  };
}

/** 7. CAUSAL:F53_DID_2X2 — Canonical 2×2 Differences-in-Differences */
function runF53Did2x2(payload: Record<string, unknown>): {
  blockedPrerequisite?: string;
  formulaUsed: string;
  output: Record<string, unknown> | null;
  assumptions: string[];
  caveats: string[];
} {
  if (payload.staggeredAdoption === true) {
    return {
      blockedPrerequisite:
        'PRÉ-REQUISITO BLOQUEADO (CAUSAL:F53): Adoção escalonada (staggeredAdoption=true) viola o estimador 2×2 canônico (requer estimador robusto a heterogeneidade temporal, ex.: Callaway–Sant’Anna / Sun–Abraham).',
      formulaUsed: 'τ̂_DiD = (Ȳ_{T,pós} − Ȳ_{T,pré}) − (Ȳ_{C,pós} − Ȳ_{C,pré})',
      output: null,
      assumptions: [],
      caveats: [],
    };
  }
  if (payload.parallelTrendsDeclared !== true || payload.noAnticipationDeclared !== true) {
    return {
      blockedPrerequisite:
        'PRÉ-REQUISITO BLOQUEADO (CAUSAL:F53): Declaração explícita de tendências paralelas (parallelTrendsDeclared=true) e ausência de antecipação (noAnticipationDeclared=true) é obrigatória.',
      formulaUsed: 'τ̂_DiD = (Ȳ_{T,pós} − Ȳ_{T,pré}) − (Ȳ_{C,pós} − Ȳ_{C,pré})',
      output: null,
      assumptions: [],
      caveats: [],
    };
  }

  const tPre = assertFinite(payload.treatedPreMean, 'treatedPreMean');
  const tPost = assertFinite(payload.treatedPostMean, 'treatedPostMean');
  const cPre = assertFinite(payload.controlPreMean, 'controlPreMean');
  const cPost = assertFinite(payload.controlPostMean, 'controlPostMean');

  const deltaTreated = tPost - tPre;
  const deltaControl = cPost - cPre;
  const tauDid = deltaTreated - deltaControl;

  return {
    formulaUsed: 'τ̂_DiD = (Ȳ_{T,pós} − Ȳ_{T,pré}) − (Ȳ_{C,pós} − Ȳ_{C,pré})',
    output: {
      treatedPreMean: tPre,
      treatedPostMean: tPost,
      controlPreMean: cPre,
      controlPostMean: cPost,
      deltaTreated,
      deltaControl,
      tauDid,
      estimand: 'ATT (2×2 canonical under parallel trends)',
    },
    assumptions: [
      'Tendências paralelas contrafactuais declaradas (não provadas automaticamente pelo cálculo).',
      'Ausência de antecipação, estabilidade composicional e ausência de interferência material entre T e C.',
    ],
    caveats: [
      'Inferência estatística exige erro-padrão compatível com agrupamento/correlação serial.',
      'Sobrevivência de tendências pré-tratamento não demonstra tendências paralelas pós-tratamento.',
    ],
  };
}

/** 8. CAUSAL:F56_WALD_IV — Binary Instrument Wald Estimator (LATE) */
function runF56WaldIv(payload: Record<string, unknown>): {
  blockedPrerequisite?: string;
  formulaUsed: string;
  output: Record<string, unknown> | null;
  assumptions: string[];
  caveats: string[];
} {
  if (
    payload.relevanceDeclared !== true ||
    payload.exclusionDeclared !== true ||
    payload.monotonicityDeclared !== true
  ) {
    return {
      blockedPrerequisite:
        'PRÉ-REQUISITO BLOQUEADO (CAUSAL:F56): Relevância, restrição de exclusão e monotonicidade devem ser explicitamente declaradas para interpretação LATE.',
      formulaUsed: 'τ̂_IV = [E(Y|Z=1) − E(Y|Z=0)] / [E(D|Z=1) − E(D|Z=0)]',
      output: null,
      assumptions: [],
      caveats: [],
    };
  }

  const y1 = assertFinite(payload.yZ1Mean, 'yZ1Mean');
  const y0 = assertFinite(payload.yZ0Mean, 'yZ0Mean');
  const d1 = assertFinite(payload.dZ1Mean, 'dZ1Mean');
  const d0 = assertFinite(payload.dZ0Mean, 'dZ0Mean');

  const reducedForm = y1 - y0;
  const firstStage = d1 - d0;
  if (Math.abs(firstStage) === 0) {
    throw new Error(
      'DOMÍNIO BLOQUEADO (CAUSAL:F56): Primeiro estágio nulo (E[D|Z=1] − E[D|Z=0] = 0); instrumento irrelevante bloqueia estimador de Wald.',
    );
  }
  const tauIv = reducedForm / firstStage;
  const weakInstrumentWarning =
    Math.abs(firstStage) < 0.05
      ? `ALERTA INSTRUMENTO FRACO: |ΔD| = ${Math.abs(firstStage).toFixed(4)} < 0,05; razão de Wald altamente instável.`
      : null;

  return {
    formulaUsed: 'τ̂_IV = [Ȳ_{Z=1} − Ȳ_{Z=0}] / [D̄_{Z=1} − D̄_{Z=0}]',
    output: {
      reducedFormITT: reducedForm,
      firstStageDeltaD: firstStage,
      tauIvLate: tauIv,
      estimand: 'LATE (efeito local em aderentes/compliers — NÃO é ATE universal)',
      weakInstrumentWarning,
    },
    assumptions: [
      'Independência do instrumento Z, restrição de exclusão, relevância (primeiro estágio ≠ 0) e monotonicidade (sem defiers).',
    ],
    caveats: [
      'Identifica efeito local em aderentes (LATE); proibido extrapolar automaticamente para ATE populacional (§3.9 F56).',
      ...(weakInstrumentWarning ? [weakInstrumentWarning] : []),
    ],
  };
}

/** 9. CONITEC:MICROCOSTING_EPISODE — Episode cost, TDABC, conservative pool allocation, depreciation/EAC */
function runConitecMicrocosting(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  if (payload.sumFullCapexAndAnnualized === true) {
    throw new Error(
      'DOMÍNIO BLOQUEADO (CONITEC:MICROCOSTING): Proibido somar investimento integral e anualização (CAE) do mesmo ativo no mesmo cálculo (§7.4).',
    );
  }
  const items = payload.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (CONITEC:MICROCOSTING): Lista não-vazia de itens { name, quantity, unitCost } obrigatória.');
  }

  let episodeCost = 0;
  const itemBreakdown = items.map((it, idx) => {
    const rec = it as Record<string, unknown>;
    const name = typeof rec?.name === 'string' && rec.name.trim() ? rec.name.trim() : `ITEM_${idx + 1}`;
    const q = assertFinite(rec?.quantity, `items[${idx}].quantity`);
    const v = assertFinite(rec?.unitCost, `items[${idx}].unitCost`);
    if (q < 0 || v < 0) {
      throw new Error(`DOMÍNIO BLOQUEADO (CONITEC:MICROCOSTING): Quantidade (${q}) e custo unitário (${v}) devem ser ≥ 0.`);
    }
    const subtotal = q * v;
    episodeCost += subtotal;
    return { name, quantity: q, unitCost: v, subtotal };
  });

  let tdabcOut: Record<string, unknown> | null = null;
  if (payload.tdabc && typeof payload.tdabc === 'object') {
    const t = payload.tdabc as Record<string, unknown>;
    const resourceCost = assertFinite(t.resourceCost, 'tdabc.resourceCost');
    const productiveCapacity = assertPositive(t.productiveCapacity, 'tdabc.productiveCapacity');
    const timeConsumed = assertFinite(t.timeConsumed, 'tdabc.timeConsumed');
    if (resourceCost < 0 || timeConsumed < 0) {
      throw new Error('DOMÍNIO BLOQUEADO (CONITEC:MICROCOSTING): resourceCost e timeConsumed devem ser ≥ 0.');
    }
    const ccr = resourceCost / productiveCapacity;
    tdabcOut = { ccr, timeConsumed, allocatedCost: ccr * timeConsumed };
  }

  let poolOut: Record<string, unknown> | null = null;
  if (payload.poolAllocation && typeof payload.poolAllocation === 'object') {
    const p = payload.poolAllocation as Record<string, unknown>;
    const poolCost = assertFinite(p.poolCost, 'poolAllocation.poolCost');
    if (poolCost < 0) throw new Error('DOMÍNIO BLOQUEADO: poolCost deve ser ≥ 0.');
    if (!Array.isArray(p.drivers) || p.drivers.length === 0) {
      throw new Error('DOMÍNIO BLOQUEADO: poolAllocation.drivers deve ser vetor não-vazio.');
    }
    const drivers = p.drivers.map((d, idx) => {
      const val = assertFinite(d, `poolAllocation.drivers[${idx}]`);
      if (val < 0) throw new Error(`DOMÍNIO BLOQUEADO: driver[${idx}] = ${val} < 0.`);
      return val;
    });
    const sumD = drivers.reduce((a, b) => a + b, 0);
    if (sumD <= 0) {
      throw new Error('DOMÍNIO BLOQUEADO (CONITEC:MICROCOSTING): Soma dos direcionadores de rateio Σ d_j deve ser > 0.');
    }
    const allocations = drivers.map((d) => (poolCost * d) / sumD);
    const sumAlloc = allocations.reduce((a, b) => a + b, 0);
    poolOut = {
      poolCost,
      allocations,
      sumAllocated: sumAlloc,
      conservationResidual: Math.abs(sumAlloc - poolCost),
      conservationPassed: Math.abs(sumAlloc - poolCost) < 1e-9,
    };
  }

  let capOut: Record<string, unknown> | null = null;
  if (payload.assetCapitalization && typeof payload.assetCapitalization === 'object') {
    const a = payload.assetCapitalization as Record<string, unknown>;
    const v0 = assertFinite(a.v0, 'assetCapitalization.v0');
    const vr = assertFinite(a.vr, 'assetCapitalization.vr');
    const L = assertPositive(a.lifeYears, 'assetCapitalization.lifeYears');
    const r = assertFinite(a.discountRate, 'assetCapitalization.discountRate');
    if (v0 < 0 || vr < 0) throw new Error('DOMÍNIO BLOQUEADO: v0 e vr devem ser ≥ 0.');
    if (r <= -1) throw new Error('DOMÍNIO BLOQUEADO: taxa de desconto r deve ser > −1.');
    const method = a.method === 'LINEAR' ? 'LINEAR' : 'EAC';
    const linearDepreciation = (v0 - vr) / L;
    const eac =
      Math.abs(r) < 1e-12
        ? (v0 - vr) / L
        : ((v0 - vr / (1 + r) ** L) * r) / (1 - (1 + r) ** -L);
    capOut = {
      selectedMethod: method,
      selectedAnnualCost: method === 'LINEAR' ? linearDepreciation : eac,
      linearDepreciationAlternative: linearDepreciation,
      eacAlternative: eac,
      mutuallyExclusiveNote: 'Depreciação linear e CAE são métodos alternativos (não aditivos entre si nem com o investimento integral).',
    };
  }

  return {
    formulaUsed: 'C_e = Σ q_er·v_r; CCR = C_rec/K_prod; C_i = C_pool·d_i/Σd_j; CAE = (V0−VR/(1+r)^L)·r/[1−(1+r)^−L]',
    output: {
      currency: typeof payload.currency === 'string' ? payload.currency : 'BRL',
      baseYear: typeof payload.baseYear === 'number' ? payload.baseYear : null,
      perspective: typeof payload.perspective === 'string' ? payload.perspective : 'SUS',
      episodeCost,
      itemBreakdown,
      tdabc: tdabcOut,
      poolAllocation: poolOut,
      assetCapitalization: capOut,
    },
    assumptions: [
      'Unidades físicas e custos unitários harmonizados na mesma moeda, ano-base e perspectiva SUS.',
    ],
    caveats: [
      'Tabela SIGTAP e preço de compra não se confundem com custo econômico real (§7.4).',
    ],
  };
}

/** 10. CONITEC:AIO_BUDGET_IMPACT — Annual Incremental Budget Impact (D03) */
function runConitecAio(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const years = payload.years;
  if (!Array.isArray(years) || years.length === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (CONITEC:AIO): Lista não-vazia de anos (years) é obrigatória.');
  }

  let totalIncremental = 0;
  let totalNewScenario = 0;
  let totalRefScenario = 0;

  const yearlyBreakdown = years.map((y, idx) => {
    const rec = y as Record<string, unknown>;
    const year = assertNonNegativeInt(rec?.year ?? idx + 1, `years[${idx}].year`);
    const eligiblePopulation = assertFinite(rec?.eligiblePopulation, `years[${idx}].eligiblePopulation`);
    const diffusionNew = assertProbability(rec?.diffusionNew, `years[${idx}].diffusionNew`);
    const unitCostNew = assertFinite(rec?.unitCostNew, `years[${idx}].unitCostNew`);
    const unitCostRef = assertFinite(rec?.unitCostRef, `years[${idx}].unitCostRef`);
    if (eligiblePopulation < 0 || unitCostNew < 0 || unitCostRef < 0) {
      throw new Error(`DOMÍNIO BLOQUEADO (CONITEC:AIO): População e custos unitários no ano ${year} devem ser ≥ 0.`);
    }
    const costRef = eligiblePopulation * unitCostRef;
    const costNewScenario =
      eligiblePopulation * diffusionNew * unitCostNew +
      eligiblePopulation * (1 - diffusionNew) * unitCostRef;
    const aioIncremental = costNewScenario - costRef;

    totalRefScenario += costRef;
    totalNewScenario += costNewScenario;
    totalIncremental += aioIncremental;

    return { year, eligiblePopulation, diffusionNew, costRef, costNewScenario, aioIncremental };
  });

  return {
    formulaUsed: 'AIO_t = C_{novo,t} − C_{ref,t} = Pop_t · difusão_t · (c_{novo,t} − c_{ref,t}) [sem desconto automático]',
    output: {
      horizonYears: yearlyBreakdown.length,
      discounted: false,
      yearlyBreakdown,
      totalRefScenario,
      totalNewScenario,
      totalIncrementalAio: totalIncremental,
    },
    assumptions: [
      'AIO anual calculada sem taxa de desconto automática conforme diretriz D03 (§7.5).',
      'Mix de difusão complementar (1 − difusão_t) permanece no comparador de referência.',
    ],
    caveats: [
      'AIO anual é distinta de avaliação econômica (AES/RCEI) e não comprova liquidez mensal de caixa (MI15).',
    ],
  };
}

/** 11. CONITEC:QALY_DISCRETE — Discrete QALY accumulation & constant hazard conversion */
function runConitecQaly(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const utilityAlreadyEmbedsMortality = Boolean(payload.utilityAlreadyEmbedsMortality);
  const applySurvivalWeighting = Boolean(payload.applySurvivalWeighting);
  if (utilityAlreadyEmbedsMortality && applySurvivalWeighting) {
    throw new Error(
      'DOMÍNIO BLOQUEADO (CONITEC:QALY): Dupla contagem de mortalidade — se utilidade já incorpora óbito, proibido multiplicar novamente por S(t) (§7.5).',
    );
  }
  const cycleLengthYears = assertPositive(payload.cycleLengthYears, 'cycleLengthYears');
  const halfCycleCorrection = Boolean(payload.halfCycleCorrection);
  const cycles = payload.cycles;
  if (!Array.isArray(cycles) || cycles.length === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (CONITEC:QALY): Lista não-vazia de ciclos obrigatória.');
  }

  let totalQaly = 0;
  const breakdown = cycles.map((c, idx) => {
    const rec = c as Record<string, unknown>;
    const occupancy = assertProbability(rec?.occupancy, `cycles[${idx}].occupancy`);
    const utility = assertFinite(rec?.utility, `cycles[${idx}].utility`);
    if (utility > 1 || utility < -1) {
      throw new Error(`DOMÍNIO BLOQUEADO (CONITEC:QALY): Utilidade ${utility} fora do domínio plausível [−1, 1].`);
    }
    const survivalWeight = applySurvivalWeighting
      ? assertProbability(rec?.survivalProb, `cycles[${idx}].survivalProb`)
      : 1;
    const hccFactor = halfCycleCorrection && (idx === 0 || idx === cycles.length - 1) ? 0.5 : 1;
    const cycleQaly = occupancy * survivalWeight * utility * cycleLengthYears * hccFactor;
    totalQaly += cycleQaly;
    return { cycle: rec?.cycle ?? idx, occupancy, survivalWeight, utility, hccFactor, cycleQaly };
  });

  let hazardToProb: { rate: number; dt: number; probability: number } | null = null;
  if (payload.constantHazardRate !== undefined && payload.constantHazardRate !== null) {
    const h = assertFinite(payload.constantHazardRate, 'constantHazardRate');
    if (h < 0) throw new Error('DOMÍNIO BLOQUEADO (CONITEC:QALY): Taxa de risco constante h deve ser ≥ 0.');
    hazardToProb = { rate: h, dt: cycleLengthYears, probability: 1 - Math.exp(-h * cycleLengthYears) };
  }

  return {
    formulaUsed: 'QALY = Σ_t occ_t · S_t · u_t · Δt · hcc_t; p = 1 − exp(−h·Δt)',
    output: {
      cycleLengthYears,
      halfCycleCorrection,
      utilityAlreadyEmbedsMortality,
      applySurvivalWeighting,
      totalQaly,
      breakdown,
      hazardToProb,
    },
    assumptions: [
      'Tempo expresso em anos; estados, transições e eventos sem dupla contagem.',
    ],
    caveats: [
      'QALY não é automaticamente igual ou convertível em DALY (§7.5).',
    ],
  };
}

/** 12. NAYA:B1_B7_HEPTAVALENT — 7 non-empty subsets of {A, N, E}, no B0, B3 disjointness check */
const NAYA_SUBSET_LABELS: Record<string, { code: string; label: string }> = {
  A: { code: 'B1', label: '{A} — Afirmação contextual sob condição delimitada' },
  N: { code: 'B2', label: '{N} — Negação contextual sob condição delimitada' },
  'A,N': { code: 'B3', label: '{A, N} — Pluralidade condicional (somente sob condições distintas e disjuntas)' },
  E: { code: 'B4', label: '{E} — Indeterminação preservada (⊥ / inexpressível sob evidência atual)' },
  'A,E': { code: 'B5', label: '{A, E} — Afirmação parcial com lacuna preservada' },
  'N,E': { code: 'B6', label: '{N, E} — Negação parcial com lacuna preservada' },
  'A,N,E': { code: 'B7', label: '{A, N, E} — Pluralidade condicional sob escopos disjuntos com lacuna preservada' },
};

function runNayaHeptavalent(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const targetId = typeof payload.targetId === 'string' && payload.targetId.trim() ? payload.targetId.trim() : null;
  if (!targetId) {
    throw new Error('DOMÍNIO BLOQUEADO (NAYA): targetId obrigatório (mesmo referente alvo).');
  }
  const perspectives = payload.perspectives;
  if (!Array.isArray(perspectives) || perspectives.length === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (NAYA): Conjunto vazio proibido — não existe B0 (§6).');
  }

  const parsed = perspectives.map((p, idx) => {
    const rec = p as Record<string, unknown>;
    const mark = rec?.mark;
    if (mark !== 'A' && mark !== 'N' && mark !== 'E') {
      throw new Error(`DOMÍNIO BLOQUEADO (NAYA): Marca inválida '${String(mark)}' na perspectiva ${idx} (permitidas: A, N, E).`);
    }
    const condition = typeof rec?.condition === 'string' ? rec.condition.trim() : '';
    const perspective = typeof rec?.perspective === 'string' ? rec.perspective.trim() : `P${idx + 1}`;
    return {
      perspective,
      mark: mark as 'A' | 'N' | 'E',
      condition,
      disjointFromOthers: Boolean(rec?.disjointFromOthers),
      hasSupport: Boolean(rec?.hasSupport),
      grammarExpressibilityTested:
        rec?.grammarExpressibilityTested !== undefined ? Boolean(rec.grammarExpressibilityTested) : true,
      fromUnknownData: Boolean(rec?.fromUnknownData),
    };
  });

  // Never emit B0 or classify unsupported marks as valid B1–B7
  const supportedPerspectives = parsed.filter((p) => p.hasSupport);
  if (supportedPerspectives.length === 0) {
    return {
      formulaUsed: 'P(target) ∈ 2^{A,N,E} \\ {∅} (sem B0; requer suporte explícito)',
      output: {
        targetId,
        subsetMarks: [],
        nayaCode: null,
        nayaLabel: 'Sem classificação NAYA: nenhuma perspectiva possui suporte verificável (proibido emitir B0 ou B4 por desconhecimento).',
        epistemicState: 'NÃO_VERIFICADO',
        b3ConflictDetected: false,
        b3ConflictReason: null,
        unsupportedBlocked: true,
        arithmeticOperationsProhibited: true,
        perspectivesEvaluated: parsed.length,
      },
      assumptions: ['Ausência de suporte não gera B0 nem B4.'],
      caveats: ['Rótulos NAYA exigem suporte e condição explícitos (§6).'],
    };
  }

  // Guard against converting unknown/missing data into B4 ({E}) without grammar expressibility test (Seção 12)
  const invalidEPerspective = parsed.find(
    (p) => p.mark === 'E' && (p.fromUnknownData || !p.grammarExpressibilityTested || !p.hasSupport),
  );
  if (invalidEPerspective) {
    return {
      formulaUsed: 'P(target) ∈ 2^{A,N,E} \\ {∅} (B4–B7 exigem teste explícito de expressibilidade na gramática, nunca desconhecimento)',
      output: {
        targetId,
        subsetMarks: [],
        nayaCode: null,
        nayaLabel:
          'Bloqueado (NAYA): desconhecido ou ausência de dados não pode ser convertido automaticamente em B4 ({E}) sem teste explícito de expressibilidade.',
        epistemicState: 'INSUFICIENTE',
        b3ConflictDetected: false,
        b3ConflictReason: null,
        unknownToB4Blocked: true,
        arithmeticOperationsProhibited: true,
        perspectivesEvaluated: parsed.length,
      },
      assumptions: ['Lacuna de dados/desconhecimento permanece como INSUFICIENTE (⊥), distinta de inexpressibilidade gramatical B4.'],
      caveats: ['Proibido converter falta de dados em B4–B7 (Seção 12).'],
    };
  }

  const marks = new Set<'A' | 'N' | 'E'>(parsed.map((p) => p.mark));
  const hasA = marks.has('A');
  const hasN = marks.has('N');

  // B3 rule: {A, N} is ONLY valid plurality when all A/N perspectives carry explicit support AND distinct/disjoint conditions!
  let b3ConflictDetected = false;
  let b3ConflictReason: string | null = null;
  if (hasA && hasN) {
    const anPerspectives = parsed.filter((p) => p.mark === 'A' || p.mark === 'N');
    const missingSupport = anPerspectives.some((p) => !p.hasSupport);
    const missingCondition = anPerspectives.some((p) => p.condition.length === 0);
    const conditions = anPerspectives.map((p) => p.condition.toLowerCase());
    const duplicateCondition = new Set(conditions).size < conditions.length;
    const notDisjoint = anPerspectives.some((p) => !p.disjointFromOthers);

    if (missingSupport || missingCondition || duplicateCondition || notDisjoint) {
      b3ConflictDetected = true;
      b3ConflictReason =
        'CONFLITO REAL DETECTADO (B3): {A} e {N} sobre o mesmo alvo sem condições distintas/disjuntas ou sem suporte — proibido disfarçar contradição como pluralidade válida.';
    }
  }

  const orderedKey = (['A', 'N', 'E'] as const).filter((m) => marks.has(m)).join(',');
  const classification = NAYA_SUBSET_LABELS[orderedKey];

  return {
    formulaUsed: 'P(target) ∈ 2^{A,N,E} \\ {∅} (7 subconjuntos B1–B7; B0 inexistente; B3 exige condições disjuntas)',
    output: {
      targetId,
      subsetMarks: orderedKey.split(','),
      nayaCode: b3ConflictDetected ? 'CONFLITO_REAL_B3' : classification.code,
      nayaLabel: b3ConflictDetected ? b3ConflictReason : classification.label,
      epistemicState: b3ConflictDetected ? 'CONFLITANTE' : 'CALCULADO',
      b3ConflictDetected,
      b3ConflictReason,
      arithmeticOperationsProhibited: true,
      perspectivesEvaluated: parsed.length,
    },
    assumptions: [
      'Três marcas A, N, E geram sete subconjuntos não-vazios (B1–B7), não sete valores numéricos de verdade.',
    ],
    caveats: [
      'Rótulos NAYA não são somáveis nem multiplicáveis como números (§6).',
      'Lentes estendidas NY01–NY22 permanecem bloqueadas por lacuna preservada no corpus.',
    ],
  };
}

/** 13. LVCRETIVS:M01_M15_CONTROLS — Deterministic mechanism & phenomenon control audit */
function runLvcretivsControls(payload: Record<string, unknown>): {
  formulaUsed: string;
  output: Record<string, unknown>;
  assumptions: string[];
  caveats: string[];
} {
  const rawMatrices = Array.isArray(payload.targetMatrices) ? payload.targetMatrices : [];
  const targetMatrices = rawMatrices.filter((m): m is MatrixId => (MATRIX_IDS as readonly string[]).includes(String(m)));
  if (targetMatrices.length === 0) {
    throw new Error('DOMÍNIO BLOQUEADO (LVCRETIVS): Informar ao menos uma matriz alvo válida (MI01–MI20).');
  }
  const verifiedMap =
    payload.verifiedControls && typeof payload.verifiedControls === 'object'
      ? (payload.verifiedControls as Record<string, { witnessRef?: string; note?: string }>)
      : {};

  const applicableControls = LVCRETIVS_CONTROLS.filter((ctrl) =>
    targetMatrices.some((mi) => {
      const num = mi.replace('MI', '');
      return ctrl.focus.includes(mi) || ctrl.focus.includes(`/${num}`);
    }),
  );

  const evaluations = applicableControls.map((ctrl) => {
    const entry = verifiedMap[ctrl.id];
    const hasWitness = Boolean(entry && typeof entry.witnessRef === 'string' && entry.witnessRef.trim().length > 0);
    return {
      controlId: `LVCRETIVS:${ctrl.id}`,
      name: ctrl.name,
      focus: ctrl.focus,
      status: hasWitness ? 'VERIFICADO_COM_TESTEMUNHO' : 'NÃO_VERIFICADO',
      witnessRef: hasWitness ? entry!.witnessRef!.trim() : null,
      note: entry?.note ?? null,
    };
  });

  const verifiedCount = evaluations.filter((e) => e.status === 'VERIFICADO_COM_TESTEMUNHO').length;

  return {
    formulaUsed: 'Cobertura_LVCRETIVS = |{c ∈ M01–M15 aplicáveis : testemunho(c) válido}| / |aplicáveis|',
    output: {
      targetMatrices,
      applicableCount: evaluations.length,
      verifiedCount,
      unverifiedCount: evaluations.length - verifiedCount,
      allApplicableVerified: evaluations.length > 0 && verifiedCount === evaluations.length,
      evaluations,
    },
    assumptions: [
      'Apenas controles com testemunho explícito (witnessRef) recebem estado verificado; demais permanecem NÃO_VERIFICADO.',
    ],
    caveats: [
      'Hipótese concorrente não é explicação identificada (§9).',
      'Controles estendidos VITANDA/LVCRETIVS N00–N19 e L01–L20 permanecem bloqueados por lacuna preservada no corpus (§6.1).',
    ],
  };
}

// ---------------------------------------------------------------------------
// Central Fail-Closed Dispatcher (ED12 ScientificRouter)
// ---------------------------------------------------------------------------

export function executeScientificMethod(
  methodId: string,
  payload: Record<string, unknown> = {},
): ScientificMethodExecutionResult {
  const now = new Date().toISOString();
  const spec = METHOD_INDEX.get(methodId);

  if (!spec) {
    return {
      methodId,
      namespace: 'EPI',
      domain: 'EPIDEMIOLOGY_DIAGNOSTIC',
      maturity: 'CATALOGADO',
      executed: false,
      status: 'BLOCKED_DOMAIN_ERROR',
      epistemicState: 'NÃO_VERIFICADO',
      formulaUsed: 'NONE',
      output: null,
      assumptions: [],
      caveats: [],
      blockedReason: `MÉTODO DESCONHECIDO (ED12): '${methodId}' não consta no catálogo fechado de métodos científicos/institucionais.`,
      unblockRequirements: ['Selecionar um methodId válido via GET /api/methods/catalog.'],
      executedAt: now,
    };
  }

  // Strict fail-closed gate for CATALOGADO methods
  if (spec.maturity === 'CATALOGADO') {
    return {
      methodId: spec.methodId,
      namespace: spec.namespace,
      domain: spec.domain,
      maturity: spec.maturity,
      executed: false,
      status: 'BLOCKED_CATALOG_ONLY',
      epistemicState: 'NÃO_VERIFICADO',
      formulaUsed: 'BLOCKED_NOT_IMPLEMENTED',
      output: null,
      assumptions: [],
      caveats: [...spec.prohibitions],
      blockedReason:
        spec.blockingNote ??
        `EXECUÇÃO BLOQUEADA (NC19): Método '${spec.methodId}' está apenas CATALOGADO e não possui implementação executável verificada.`,
      unblockRequirements: [
        'Implementar rotina determinística auditável com testes unitários e validação de pré-requisitos.',
        ...spec.prerequisites,
      ],
      executedAt: now,
    };
  }

  // Strict fail-closed gate for BLOQUEADO_LACUNA_CORPUS methods
  if (spec.maturity === 'BLOQUEADO_LACUNA_CORPUS') {
    return {
      methodId: spec.methodId,
      namespace: spec.namespace,
      domain: spec.domain,
      maturity: spec.maturity,
      executed: false,
      status: 'BLOCKED_CORPUS_GAP',
      epistemicState: 'NÃO_VERIFICADO',
      formulaUsed: 'BLOCKED_CORPUS_GAP',
      output: null,
      assumptions: [],
      caveats: [...spec.prohibitions],
      blockedReason:
        spec.blockingNote ??
        `EXECUÇÃO BLOQUEADA POR LACUNA NO CORPUS (NC19): '${spec.methodId}' exige fonte normativa primária ausente no corpus.`,
      unblockRequirements: [...spec.prerequisites],
      executedAt: now,
    };
  }

  try {
    if (spec.methodId === 'OCDE:S01_S10_PIPELINE') {
      const oecdRes = computeOECDComposite(payload as unknown as OECDCompositeInput);
      return {
        methodId: spec.methodId,
        namespace: spec.namespace,
        domain: spec.domain,
        maturity: spec.maturity,
        executed: true,
        status: 'PASS',
        epistemicState: 'CALCULADO',
        formulaUsed: 'OCDE/JRC Handbook S01–S10 (Rubin MI + PCA/Cronbach + MinMax/ZScore + LIN/GME/MCA)',
        output: oecdRes as unknown as Record<string, unknown>,
        assumptions: [...spec.prerequisites],
        caveats: [...spec.prohibitions],
        executedAt: now,
      };
    }

    let res: {
      blockedPrerequisite?: string;
      formulaUsed: string;
      output: Record<string, unknown> | null;
      assumptions: string[];
      caveats: string[];
    };

    switch (spec.methodId) {
      case 'EPI:EFFECT_MEASURES':
        res = runEffectMeasures(payload);
        break;
      case 'EPI:DIAGNOSTIC_ACCURACY':
        res = runDiagnosticAccuracy(payload);
        break;
      case 'EPI:COVERAGE_TARGETING':
        res = runCoverageTargeting(payload);
        break;
      case 'EPI:EQUITY_CONTRAST':
        res = runEquityContrast(payload);
        break;
      case 'EPI:INVERSE_VARIANCE_META':
        res = runInverseVarianceMeta(payload);
        break;
      case 'CAUSAL:F52_RCT_DIFF_MEANS':
        res = runF52RctDiffMeans(payload);
        break;
      case 'CAUSAL:F53_DID_2X2':
        res = runF53Did2x2(payload);
        break;
      case 'CAUSAL:F56_WALD_IV':
        res = runF56WaldIv(payload);
        break;
      case 'CONITEC:MICROCOSTING_EPISODE':
        res = runConitecMicrocosting(payload);
        break;
      case 'CONITEC:AIO_BUDGET_IMPACT':
        res = runConitecAio(payload);
        break;
      case 'CONITEC:QALY_DISCRETE':
        res = runConitecQaly(payload);
        break;
      case 'NAYA:B1_B7_HEPTAVALENT':
        res = runNayaHeptavalent(payload);
        break;
      case 'LVCRETIVS:M01_M15_CONTROLS':
        res = runLvcretivsControls(payload);
        break;
      default:
        throw new Error(`Despachante ED12 sem manipulador para '${spec.methodId}'.`);
    }

    if (res.blockedPrerequisite) {
      return {
        methodId: spec.methodId,
        namespace: spec.namespace,
        domain: spec.domain,
        maturity: spec.maturity,
        executed: false,
        status: 'BLOCKED_PREREQUISITE',
        epistemicState: 'INSUFICIENTE',
        formulaUsed: res.formulaUsed,
        output: null,
        assumptions: res.assumptions,
        caveats: res.caveats,
        blockedReason: res.blockedPrerequisite,
        unblockRequirements: [...spec.prerequisites],
        executedAt: now,
      };
    }

    return {
      methodId: spec.methodId,
      namespace: spec.namespace,
      domain: spec.domain,
      maturity: spec.maturity,
      executed: true,
      status: 'PASS',
      epistemicState: 'CALCULADO',
      formulaUsed: res.formulaUsed,
      output: res.output,
      assumptions: res.assumptions,
      caveats: res.caveats,
      executedAt: now,
    };
  } catch (err: unknown) {
    return {
      methodId: spec.methodId,
      namespace: spec.namespace,
      domain: spec.domain,
      maturity: spec.maturity,
      executed: false,
      status: 'BLOCKED_DOMAIN_ERROR',
      epistemicState: 'INSUFICIENTE',
      formulaUsed: 'BLOCKED_DOMAIN_ERROR',
      output: null,
      assumptions: [],
      caveats: [...spec.prohibitions],
      blockedReason: err instanceof Error ? err.message : 'Erro de domínio em método científico (ED12).',
      unblockRequirements: [...spec.requiredInputs],
      executedAt: now,
    };
  }
}
