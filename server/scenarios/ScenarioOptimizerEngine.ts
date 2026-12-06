/**
 * MISUS — ED13 ScenarioOptimizer Engine (P13 / NC06, §23, §24)
 *
 * Enforces:
 *  1. Complete non-compensatory evaluation of ALL 12 institutional axioms AX01–AX12 individually.
 *  2. Strict isolation of demo fixtures for Plans A–G (NC06): NEVER injects demo fixtures into REAL mode;
 *     rejects any plan marked isIsolatedDemoFixture inside REAL runs fail-closed.
 *  3. Mandatory Ω0 (prudential zero-new-resources scenario) comparison alongside any expansion run.
 *  4. Mandatory examination of Plan A (reference) & Plan G (contingency/escalation) per MISUS §14.
 *  5. Explicit infeasibility certificate when feasible set X_seg = ∅ (AX12 — never fabricates a viable plan).
 *  6. Pareto frontier computed strictly over admissible plans (X_seg), never over vetoed plans.
 */

import {
  AXIOM_IDS,
  getOriginDisplayLabel,
  MANDATORY_SUS_DISCLAIMER,
  type AxiomId,
  type AxiomVetoVerdict,
  type DataNature,
  type ProvenanceRecord,
  type ScenarioEvaluationResult,
  type ScenarioInfeasibilityCertificate,
  type ScenarioPlanSpec,
  type ScenarioPortfolioReport,
} from '../../shared/contracts/misus.ts';
import {
  DEFAULT_SCENARIO_PLANS,
  ISOLATED_DEMO_FIXTURE_ID,
} from '../../shared/registry/catalogs.ts';
import { computeProvenanceAncestryStats } from '../data/SyntheticDataProtocol.ts';

export class ScenarioFixtureIsolationError extends Error {
  public readonly code = 'NC06_FIXTURE_ISOLATION_VIOLATION';
  constructor(message: string) {
    super(message);
    this.name = 'ScenarioFixtureIsolationError';
  }
}

/**
 * Isolated Demo Scenario Fixture getter (returns a deep clone so callers can never mutate the fixture).
 */
export function getIsolatedDemoScenarioFixture(): {
  fixtureId: string;
  dataNature: 'SINTÉTICO';
  warning: string;
  plans: ScenarioPlanSpec[];
} {
  return {
    fixtureId: ISOLATED_DEMO_FIXTURE_ID,
    dataNature: 'SINTÉTICO',
    warning:
      'FIXTURE DEMONSTRATIVA ISOLADA (NC06 / §24): Planos A–G sintéticos destinados exclusivamente a testes de vetos não-compensatórios AX01–AX12. Uso estritamente proibido em modo REAL ou decisão institucional.',
    plans: DEFAULT_SCENARIO_PLANS.map((p) => ({
      ...p,
      lineageRefs: p.lineageRefs ? [...p.lineageRefs] : [],
      stratumDeltas: p.stratumDeltas ? p.stratumDeltas.map((s) => ({ ...s })) : undefined,
      isIsolatedDemoFixture: true,
      fixtureId: ISOLATED_DEMO_FIXTURE_ID,
    })),
  };
}

export interface EvaluateScenariosParams {
  plans?: ScenarioPlanSpec[];
  lambdaThreshold?: number;
  omega0Only?: boolean;
  dataNature: DataNature;
  seed?: number;
  parentProvenances?: ProvenanceRecord[];
  /** Explicit opt-in for isolated demo fixture in SINTÉTICO/HÍBRIDO mode (ALWAYS forbidden in REAL mode). */
  useIsolatedDemoFixture?: boolean;
  /** Optional strict enforcement of Livro II §16 governance contract (AX04/AX05) for custom user plans; defaults to true. */
  enforceGovernanceContract?: boolean;
}

function isFiniteMetric(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Evaluates all 12 axioms AX01–AX12 individually for a single plan (non-compensatory).
 */
function evaluatePlanAxioms(
  p: ScenarioPlanSpec,
  ctx: {
    omega0Only: boolean;
    dataNature: DataNature;
    isDemoFixture: boolean;
    enforceGovernanceContract: boolean;
  },
): {
  verdicts: AxiomVetoVerdict[];
  vetos: string[];
  failedAxiomIds: AxiomId[];
} {
  const numericOk =
    isFiniteMetric(p.careFloorDelta) &&
    isFiniteMetric(p.capacityHoursMargin) &&
    isFiniteMetric(p.budgetBalance) &&
    isFiniteMetric(p.cashFlowMin) &&
    isFiniteMetric(p.equityLossWorstGroup) &&
    isFiniteMetric(p.incrementalCost) &&
    isFiniteMetric(p.incrementalQaly);

  // AX01 — Escassez permanente (Ω0)
  const ax01Pass = !(ctx.omega0Only && p.requiresNewResources);
  const ax01Reason = ax01Pass
    ? ctx.omega0Only
      ? 'Compatível com cenário prudencial Ω0 (sem novos recursos).'
      : p.requiresNewResources
        ? 'Exige novos recursos (admissível apenas fora de Ω0 mediante comprovação).'
        : 'Não exige novos recursos.'
    : 'VETO AX01 (Ω0): Plano exige novos recursos em cenário prudencial sem novos recursos.';

  // AX02 — Saturação prudencial (capacidade física/humana)
  const ax02Pass = isFiniteMetric(p.capacityHoursMargin) && p.capacityHoursMargin >= 0 && p.assumedUnverifiedSlack !== true;
  const ax02Reason = ax02Pass
    ? `Margem de capacidade segura verificada (${p.capacityHoursMargin} h ≥ 0).`
    : p.assumedUnverifiedSlack === true
      ? 'VETO AX02 (Saturação prudencial): Plano presume folga utilizável sem liberação segura comprovada.'
      : `VETO AX02/MI08 (Capacidade): Margem física/humana negativa (${p.capacityHoursMargin} h).`;

  // AX03 — Não desassistência
  const ax03Pass = isFiniteMetric(p.careFloorDelta) && p.careFloorDelta >= 0 && p.hidesInitialDeficit !== true;
  const ax03Reason = ax03Pass
    ? `Piso assistencial protegido (Δ=${p.careFloorDelta >= 0 ? '+' : ''}${p.careFloorDelta}%).`
    : p.hidesInitialDeficit === true
      ? 'VETO AX03 (Não desassistência): Plano oculta déficit assistencial pré-existente.'
      : `VETO AX03 (Não desassistência): Queda de ${p.careFloorDelta}% abaixo do piso assistencial de referência.`;

  // AX04 — Custo de oportunidade
  const needsOppCost = p.incrementalCost !== 0 || p.requiresNewResources;
  const hasOppCostNote = typeof p.opportunityCostNote === 'string' && p.opportunityCostNote.trim().length > 0;
  const ax04Pass = !ctx.enforceGovernanceContract || !needsOppCost || hasOppCostNote;
  const ax04Reason = ax04Pass
    ? hasOppCostNote
      ? `Custo de oportunidade explicitado: ${p.opportunityCostNote!.trim()}`
      : 'Linha de base sem alocação incremental adicional.'
    : 'VETO AX04 (Custo de oportunidade): Plano consome ou realoca recursos sem declarar uso sacrificado (opportunityCostNote).';

  // AX05 — Alternativas, responsáveis, gatilhos e reversibilidade (Livro II §16)
  const missingGovFields: string[] = [];
  if (!p.responsibleAuthority || !p.responsibleAuthority.trim()) missingGovFields.push('responsibleAuthority');
  if (!p.observableTrigger || !p.observableTrigger.trim()) missingGovFields.push('observableTrigger');
  if (!p.reversibilityPlan || !p.reversibilityPlan.trim()) missingGovFields.push('reversibilityPlan');
  const ax05Pass = !ctx.enforceGovernanceContract || missingGovFields.length === 0;
  const ax05Reason = ax05Pass
    ? 'Responsável, gatilho observável e plano de reversibilidade/contingência declarados.'
    : `VETO AX05 (Alternativas/Reversibilidade): Campos obrigatórios ausentes (${missingGovFields.join(', ')}).`;

  // AX07 — Integridade científica
  const ax07Pass =
    numericOk &&
    p.scientificEvidenceStatus !== 'UNVERIFIED_CLAIM_AS_FACT' &&
    !(ctx.dataNature === 'REAL' && ctx.isDemoFixture);
  const ax07Reason = ax07Pass
    ? 'Integridade numérica e separação epistêmica preservadas.'
    : !numericOk
      ? 'VETO AX07 (Integridade científica): Parâmetro numérico não-finito (NaN/Infinity) detectado.'
      : p.scientificEvidenceStatus === 'UNVERIFIED_CLAIM_AS_FACT'
        ? 'VETO AX07 (Integridade científica): Plano promove hipótese não verificada a fato empírico.'
        : 'VETO AX07 (Integridade científica): Contaminação de modo REAL por fixture sintética.';

  // AX08 — Equidade e multiescala (proibido ocultar perda de estrato na média agregada)
  const failingStrata = (p.stratumDeltas ?? []).filter((s) => !isFiniteMetric(s.delta) || s.delta < 0);
  const ax08Pass =
    isFiniteMetric(p.equityLossWorstGroup) && p.equityLossWorstGroup >= 0 && failingStrata.length === 0;
  const ax08Reason = ax08Pass
    ? `Sem perda distributiva em estratos protegidos (pior grupo: ${p.equityLossWorstGroup}%).`
    : failingStrata.length > 0
      ? `VETO AX08 (Equidade multiescala): Perda em estrato protegido (${failingStrata.map((s) => `${s.stratum}: ${s.delta}%`).join(', ')}) não compensável por ganho agregado.`
      : `VETO AX08 (Equidade): Perda distributiva de ${p.equityLossWorstGroup}% em estrato vulnerável.`;

  // AX09 — Separação econômica e fiscal (orçamento ≠ caixa ≠ SIGTAP ≠ custo econômico)
  const ax09Reasons: string[] = [];
  if (!isFiniteMetric(p.budgetBalance) || p.budgetBalance < 0) {
    ax09Reasons.push(`VETO AX09/MI14 (Orçamento): Saldo de dotação negativo (${p.budgetBalance}).`);
  }
  if (!isFiniteMetric(p.cashFlowMin) || p.cashFlowMin < 0) {
    ax09Reasons.push(
      `VETO AX09/AX06/MI15 (Caixa): Saldo mínimo de caixa negativo (${p.cashFlowMin}), não compensável por saldo orçamentário (${p.budgetBalance >= 0 ? '+' : ''}${p.budgetBalance}).`,
    );
  }
  if (p.conflatesBudgetWithCash === true) {
    ax09Reasons.push('VETO AX09 (Separação fiscal): Plano confunde dotação orçamentária com liquidez de caixa.');
  }
  if (p.conflatesSigtapWithCost === true) {
    ax09Reasons.push('VETO AX09 (Separação econômica): Plano trata tabela SIGTAP/preço como custo econômico integral.');
  }
  const ax09Pass = ax09Reasons.length === 0;
  const ax09Reason = ax09Pass
    ? `Separação fiscal/econômica satisfeita (orçamento=${p.budgetBalance}, caixa mínimo=${p.cashFlowMin}).`
    : ax09Reasons.join(' | ');

  // AX10 — Rastreabilidade e revisão (linhagem & revogação F23)
  const ax10Pass = p.revokedUpstream !== true;
  const ax10Reason = ax10Pass
    ? `Linhagem ativa sem revogação F23 (${p.lineageRefs?.length ?? 0} referência(s)).`
    : 'VETO AX10 (Rastreabilidade/F23): Premissa ou evidência ancestral revogada — plano bloqueado até revalidação.';

  // AX11 — Prudência prospectiva (expectativa ≠ recurso disponível)
  const ax11Reasons: string[] = [];
  if (p.reliesOnUnverifiedProductivityGain === true) {
    ax11Reasons.push('VETO AX11 (Prudência prospectiva): Plano depende de ganho de produtividade não comprovado como recurso disponível.');
  }
  if (p.reliesOnUnconfirmedRevenue === true) {
    ax11Reasons.push('VETO AX11 (Prudência prospectiva): Plano contabiliza receita/repasse futuro não confirmado como liquidez atual.');
  }
  const ax11Pass = ax11Reasons.length === 0;
  const ax11Reason = ax11Pass
    ? 'Sem dependência de ganhos prospectivos ou receitas não confirmadas.'
    : ax11Reasons.join(' | ');

  // AX12 — Autoridade e escalonamento (revisão humana obrigatória; release_global = false)
  const ax12Pass = p.claimsAutonomousRelease !== true && p.humanReviewBypassed !== true;
  const ax12Reason = ax12Pass
    ? 'Submetido à revisão humana qualificada (release_global = false).'
    : 'VETO AX12 (Autoridade e escalonamento): Tentativa de liberação autônoma ou supressão de revisão humana bloqueada.';

  // AX06 — Não compensação (conjunction guard across all other material vetos)
  const otherFailures = [
    !ax01Pass && 'AX01',
    !ax02Pass && 'AX02',
    !ax03Pass && 'AX03',
    !ax04Pass && 'AX04',
    !ax05Pass && 'AX05',
    !ax07Pass && 'AX07',
    !ax08Pass && 'AX08',
    !ax09Pass && 'AX09',
    !ax10Pass && 'AX10',
    !ax11Pass && 'AX11',
    !ax12Pass && 'AX12',
  ].filter(Boolean) as AxiomId[];

  const ax06Pass = otherFailures.length === 0;
  const ax06Reason = ax06Pass
    ? 'Nenhum veto material ativo — regra de não-compensação satisfeita.'
    : `VETO AX06 (Não compensação): ${otherFailures.length} veto(s) material(is) ativo(s) (${otherFailures.join(', ')}) não podem ser compensados por economia fiscal, saldo orçamentário ou RCEI/BML favorável.`;

  const verdicts: AxiomVetoVerdict[] = [
    { axiomId: 'AX01', name: 'Escassez permanente (Ω0)', passed: ax01Pass, blocking: !ax01Pass, reason: ax01Reason, evidenceField: 'requiresNewResources / omega0Only' },
    { axiomId: 'AX02', name: 'Saturação prudencial', passed: ax02Pass, blocking: !ax02Pass, reason: ax02Reason, evidenceField: 'capacityHoursMargin / assumedUnverifiedSlack' },
    { axiomId: 'AX03', name: 'Não desassistência', passed: ax03Pass, blocking: !ax03Pass, reason: ax03Reason, evidenceField: 'careFloorDelta / hidesInitialDeficit' },
    { axiomId: 'AX04', name: 'Custo de oportunidade', passed: ax04Pass, blocking: !ax04Pass, reason: ax04Reason, evidenceField: 'opportunityCostNote' },
    { axiomId: 'AX05', name: 'Alternativas e reversibilidade', passed: ax05Pass, blocking: !ax05Pass, reason: ax05Reason, evidenceField: 'responsibleAuthority / observableTrigger / reversibilityPlan' },
    { axiomId: 'AX06', name: 'Não compensação', passed: ax06Pass, blocking: !ax06Pass, reason: ax06Reason, evidenceField: 'conjunction(AX01..AX12)' },
    { axiomId: 'AX07', name: 'Integridade científica', passed: ax07Pass, blocking: !ax07Pass, reason: ax07Reason, evidenceField: 'scientificEvidenceStatus / finiteness' },
    { axiomId: 'AX08', name: 'Equidade e multiescala', passed: ax08Pass, blocking: !ax08Pass, reason: ax08Reason, evidenceField: 'equityLossWorstGroup / stratumDeltas' },
    { axiomId: 'AX09', name: 'Separação econômica e fiscal', passed: ax09Pass, blocking: !ax09Pass, reason: ax09Reason, evidenceField: 'budgetBalance / cashFlowMin / conflationFlags' },
    { axiomId: 'AX10', name: 'Rastreabilidade e revisão', passed: ax10Pass, blocking: !ax10Pass, reason: ax10Reason, evidenceField: 'revokedUpstream / lineageRefs' },
    { axiomId: 'AX11', name: 'Prudência prospectiva', passed: ax11Pass, blocking: !ax11Pass, reason: ax11Reason, evidenceField: 'reliesOnUnverifiedProductivityGain / reliesOnUnconfirmedRevenue' },
    { axiomId: 'AX12', name: 'Autoridade e escalonamento', passed: ax12Pass, blocking: !ax12Pass, reason: ax12Reason, evidenceField: 'claimsAutonomousRelease / humanReviewBypassed' },
  ];

  // Collect concise non-redundant human-readable vetos (including individual AX09 sub-vetos)
  const vetos: string[] = [];
  for (const v of verdicts) {
    if (!v.passed) {
      if (v.axiomId === 'AX09') {
        vetos.push(...ax09Reasons);
      } else if (v.axiomId === 'AX11') {
        vetos.push(...ax11Reasons);
      } else {
        vetos.push(v.reason);
      }
    }
  }

  const failedAxiomIds = verdicts.filter((v) => !v.passed).map((v) => v.axiomId);
  return { verdicts, vetos, failedAxiomIds };
}

/**
 * Resolves input plans with strict NC06 fixture isolation.
 */
function resolvePlansWithFixtureIsolation(params: EvaluateScenariosParams): {
  plans: ScenarioPlanSpec[];
  usedDemoFixture: boolean;
  fixtureId: string | null;
} {
  const hasCustomPlans = Array.isArray(params.plans) && params.plans.length > 0;

  // Hard NC06 isolation: REAL mode can NEVER load or accept isolated demo fixtures!
  if (params.dataNature === 'REAL') {
    if (params.useIsolatedDemoFixture === true) {
      throw new ScenarioFixtureIsolationError(
        'ISOLAMENTO BLOQUEADO (NC06 / §24): Fixture demonstrativa isolada (Planos A–G) é estritamente proibida em modo REAL.',
      );
    }
    if (!hasCustomPlans) {
      throw new ScenarioFixtureIsolationError(
        'ISOLAMENTO BLOQUEADO (NC06 / §24): Modo REAL exige planos oficiais fornecidos explicitamente — fallback silencioso para fixture demonstrativa Planos A–G bloqueado fail-closed.',
      );
    }
    if (params.plans!.some((p) => p.isIsolatedDemoFixture === true || p.fixtureId === ISOLATED_DEMO_FIXTURE_ID)) {
      throw new ScenarioFixtureIsolationError(
        'ISOLAMENTO BLOQUEADO (NC06 / §24): Plano marcado como fixture demonstrativa isolada detectado em execução REAL.',
      );
    }
    return { plans: params.plans!, usedDemoFixture: false, fixtureId: null };
  }

  // Non-REAL mode (SINTÉTICO / HÍBRIDO / IMPUTADO)
  if (hasCustomPlans) {
    const anyDemo = params.plans!.some((p) => p.isIsolatedDemoFixture === true);
    const detectedFixtureId = params.plans!.find((p) => p.fixtureId)?.fixtureId ?? (anyDemo ? ISOLATED_DEMO_FIXTURE_ID : null);
    return { plans: params.plans!, usedDemoFixture: anyDemo, fixtureId: detectedFixtureId };
  }

  if (params.useIsolatedDemoFixture === false) {
    throw new ScenarioFixtureIsolationError(
      'ISOLAMENTO BLOQUEADO (NC06 / §24): Nenhum plano fornecido e useIsolatedDemoFixture=false — forneça planos ou autorize explicitamente a fixture demonstrativa isolada.',
    );
  }

  const fixture = getIsolatedDemoScenarioFixture();
  return { plans: fixture.plans, usedDemoFixture: true, fixtureId: fixture.fixtureId };
}

/**
 * ScenarioOptimizer (ED13): Evaluates Plans A–G enforcing ALL 12 axioms AX01–AX12
 * non-compensatorily and computing the Pareto-efficient admissible frontier.
 */
export function evaluateScenariosPlans(params: EvaluateScenariosParams): ScenarioEvaluationResult[] {
  const { plans, usedDemoFixture, fixtureId } = resolvePlansWithFixtureIsolation(params);
  const lambda = params.lambdaThreshold ?? 40000;
  if (!Number.isFinite(lambda) || lambda < 0) {
    throw new Error(`DOMÍNIO BLOQUEADO (ED13): Limiar λ (${String(lambda)}) deve ser número finito ≥ 0.`);
  }
  const seed = params.seed ?? 20260401;
  const now = new Date().toISOString();
  const omega0Only = Boolean(params.omega0Only);
  // Enforce full governance contract (AX04/AX05) by default; custom plans without optional metadata can be explicitly tested against AX04/AX05!
  const enforceGovernanceContract = params.enforceGovernanceContract ?? true;

  const ancestry =
    params.parentProvenances && params.parentProvenances.length > 0
      ? computeProvenanceAncestryStats(params.parentProvenances)
      : null;

  const derivedImputationRatioPct = ancestry ? ancestry.imputationRatioPct : 0;
  const derivedSyntheticRatioPct = ancestry
    ? ancestry.syntheticRatioPct
    : params.dataNature === 'REAL' && !usedDemoFixture
      ? 0
      : 100;

  const evaluated = plans.map((p): ScenarioEvaluationResult => {
    const planIsDemo = usedDemoFixture || p.isIsolatedDemoFixture === true;
    const planFixtureId = p.fixtureId ?? (planIsDemo ? fixtureId ?? ISOLATED_DEMO_FIXTURE_ID : null);

    const { verdicts, vetos, failedAxiomIds } = evaluatePlanAxioms(p, {
      omega0Only,
      dataNature: params.dataNature,
      isDemoFixture: planIsDemo,
      enforceGovernanceContract,
    });

    const admissible = failedAxiomIds.length === 0;
    const icer =
      isFiniteMetric(p.incrementalCost) && isFiniteMetric(p.incrementalQaly) && p.incrementalQaly !== 0
        ? Number((p.incrementalCost / p.incrementalQaly).toFixed(2))
        : null;
    const nmb =
      isFiniteMetric(p.incrementalCost) && isFiniteMetric(p.incrementalQaly)
        ? Number((lambda * p.incrementalQaly - p.incrementalCost).toFixed(2))
        : null;

    const prov: ProvenanceRecord = {
      id: `PROV-SCEN-${p.planId}-${seed}`,
      origin: params.dataNature,
      originLabel: getOriginDisplayLabel(params.dataNature),
      whyNotReal:
        params.dataNature === 'REAL' && !planIsDemo
          ? 'Avaliado sobre parâmetros oficiais informados explicitamente pelo usuário (sem fixture demonstrativa).'
          : ancestry
            ? `Avaliação de carteira sob ancestralidade medida (${ancestry.realRatioPct}% real / ${ancestry.syntheticRatioPct}% sintético / ${ancestry.imputationRatioPct}% imputado).`
            : `Fixture demonstrativa isolada (${planFixtureId}) de carteira Planos A–G para verificação de vetos não-compensatórios AX01–AX12 (NC06).`,
      realSourceAttempted: 'SICONFI / SIOPS / CNES (candidatas não pactuadas)',
      realAccessStatus: params.dataNature === 'REAL' && !planIsDemo ? 'ACCESS_DIRECT_STRUCTURED' : 'INDIRECT',
      realAccessTimestamp: now,
      generationOrImputationMethod: 'ScenarioOptimizer ED13 — Vetos Não-Compensatórios AX01–AX12 + Fronteira de Pareto',
      methodReference: 'MISUS AX01–AX12 (§23–§24) & Livro II §16 Planos A–G',
      parametersAndSeed: `λ=${lambda} R$/QALY; Ω0=${String(omega0Only)}; fixture=${planFixtureId ?? 'NONE'}; seed=${seed}`,
      modelAssumptions:
        'Todos os 12 axiomas AX01–AX12 são avaliados individualmente como vetos rígidos não compensatórios; fronteira de Pareto restrita a X_seg.',
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: 'Avaliação determinística sob restrições rígidas e comparação obrigatória com Ω0',
      imputationRatioPct: derivedImputationRatioPct,
      syntheticRatioPct: derivedSyntheticRatioPct,
      sensitivitySummary:
        'Nenhum ganho fiscal, saldo orçamentário positivo ou RCEI favorável pode compensar qualquer veto AX01–AX12 (AX06).',
      epistemicState: params.dataNature === 'REAL' && !planIsDemo ? 'CALCULADO' : 'ESTIMADO',
      operationalStatus: admissible ? 'PASS' : 'FAIL',
      versionAndTimestamp: `SCEN-OPT-3.0-P13 @ ${now}`,
      lineagePath: [
        ...(p.lineageRefs ?? []),
        'MI12_ALTERNATIVES',
        'MI17_SCENARIOS',
        'MI18_DECISION_VETO',
      ],
      allowedUses: ['Análise de admissibilidade de carteira', 'Verificação de vetos não-compensatórios AX01–AX12'],
      prohibitedUses: ['Execução orçamentária oficial sem aprovação humana qualificada e dados primários (release_global=false)'],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
      ancestryStats: ancestry ?? {
        totalAncestors: 1,
        realCount: derivedSyntheticRatioPct === 0 ? 1 : 0,
        syntheticCount: derivedSyntheticRatioPct > 0 ? 1 : 0,
        imputedCount: 0,
        hybridCount: 0,
        realRatioPct: 100 - derivedSyntheticRatioPct,
        syntheticRatioPct: derivedSyntheticRatioPct,
        imputationRatioPct: 0,
        originBreakdownMethod: 'DIRECT_CELL_ANCESTRY',
      },
    };

    return {
      planId: p.planId,
      name: p.name,
      description: p.description,
      admissible,
      paretoEfficient: false,
      vetos,
      axiomVerdicts: verdicts,
      failedAxiomIds,
      isDemoFixture: planIsDemo,
      fixtureId: planFixtureId,
      governanceContract: {
        responsibleAuthority: p.responsibleAuthority?.trim() || null,
        observableTrigger: p.observableTrigger?.trim() || null,
        horizonLabel: p.horizonLabel?.trim() || null,
        reversibilityPlan: p.reversibilityPlan?.trim() || null,
        opportunityCostNote: p.opportunityCostNote?.trim() || null,
      },
      metrics: {
        careFloorDelta: p.careFloorDelta,
        capacityHoursMargin: p.capacityHoursMargin,
        budgetBalance: p.budgetBalance,
        cashFlowMin: p.cashFlowMin,
        equityLossWorstGroup: p.equityLossWorstGroup,
        incrementalCost: p.incrementalCost,
        incrementalQaly: p.incrementalQaly,
        icer,
        nmb,
      },
      epistemicState: params.dataNature === 'REAL' && !planIsDemo ? 'CALCULADO' : 'ESTIMADO',
      operationalStatus: admissible ? 'PASS' : 'FAIL',
      provenance: prov,
    };
  });

  // Pareto frontier strictly among admissible plans X_seg
  // Objectives: maximize careFloorDelta, maximize incrementalQaly, minimize incrementalCost
  const admissibleList = evaluated.filter((e) => e.admissible);
  for (const cand of admissibleList) {
    const dominated = admissibleList.some(
      (other) =>
        other.planId !== cand.planId &&
        other.metrics.careFloorDelta >= cand.metrics.careFloorDelta &&
        other.metrics.incrementalQaly >= cand.metrics.incrementalQaly &&
        other.metrics.incrementalCost <= cand.metrics.incrementalCost &&
        (other.metrics.careFloorDelta > cand.metrics.careFloorDelta ||
          other.metrics.incrementalQaly > cand.metrics.incrementalQaly ||
          other.metrics.incrementalCost < cand.metrics.incrementalCost),
    );
    cand.paretoEfficient = !dominated;
  }

  return evaluated;
}

/**
 * Full portfolio evaluation (ED13 — P13 / NC06, §23, §24):
 * - Evaluates requested scenario AND always computes Ω0 comparison (MISUS §14.1: expansion never replaces Ω0).
 * - Checks mandatory examination of Plan A (reference) & Plan G (contingency/escalation) per MISUS §14.
 * - Emits formal ScenarioInfeasibilityCertificate when X_seg = ∅ (MISUS §7.6 / AX12).
 * - Reports explicit fixtureIsolation status and keeps releaseGlobal = false.
 */
export function evaluateScenarioPortfolio(params: EvaluateScenariosParams): ScenarioPortfolioReport {
  const now = new Date().toISOString();
  const lambda = params.lambdaThreshold ?? 40000;
  const omega0Only = Boolean(params.omega0Only);

  const evaluated = evaluateScenariosPlans(params);

  // Always compute Ω0 benchmark comparison alongside any non-Ω0 run (MISUS §14.1)
  const omega0Evaluated = omega0Only
    ? evaluated
    : evaluateScenariosPlans({ ...params, omega0Only: true });

  const admissiblePlanIds = evaluated.filter((p) => p.admissible).map((p) => p.planId);
  const paretoFrontierPlanIds = evaluated.filter((p) => p.admissible && p.paretoEfficient).map((p) => p.planId);
  const vetoedPlanIds = evaluated.filter((p) => !p.admissible).map((p) => p.planId);
  const feasibleSetEmpty = admissiblePlanIds.length === 0;

  let infeasibilityCertificate: ScenarioInfeasibilityCertificate | null = null;
  if (feasibleSetEmpty) {
    const failedSet = new Set<AxiomId>();
    for (const p of evaluated) {
      for (const ax of p.failedAxiomIds) failedSet.add(ax);
    }
    infeasibilityCertificate = {
      certified: true,
      reason:
        'CONJUNTO ADMISSÍVEL VAZIO (X_seg = ∅): Nenhum plano examinado satisfez simultaneamente os 12 vetos não-compensatórios AX01–AX12. Proibido fabricar alternativa viável — escalonamento institucional humano obrigatório (AX12 / §7.6).',
      failedAxiomsAcrossAllPlans: AXIOM_IDS.filter((id) => failedSet.has(id)),
      escalationRequired: true,
      humanDecisionMandated: true,
    };
  }

  const planAExamined = evaluated.some((p) => p.planId === 'A');
  const planGExamined = evaluated.some((p) => p.planId === 'G');
  const mandatoryComplete = planAExamined && planGExamined;
  const mandatoryWarning = mandatoryComplete
    ? null
    : `EXAME INCOMPLETO (§14): ${!planAExamined ? 'Plano A (referência)' : ''}${!planAExamined && !planGExamined ? ' e ' : ''}${!planGExamined ? 'Plano G (contingência/escalonamento)' : ''} ausente(s) da carteira examinada.`;

  const usedDemoFixture = evaluated.some((p) => p.isDemoFixture);
  const fixtureId = evaluated.find((p) => p.fixtureId)?.fixtureId ?? null;

  const omega0AdmissiblePlanIds = omega0Evaluated.filter((p) => p.admissible).map((p) => p.planId);

  return {
    evaluatedAt: now,
    dataNature: params.dataNature,
    omega0Only,
    lambdaThreshold: lambda,
    plans: evaluated,
    admissiblePlanIds,
    paretoFrontierPlanIds,
    vetoedPlanIds,
    feasibleSetEmpty,
    infeasibilityCertificate,
    omega0Comparison: {
      evaluated: true,
      omega0AdmissiblePlanIds,
      omega0FeasibleSetEmpty: omega0AdmissiblePlanIds.length === 0,
      note: omega0Only
        ? 'Execução direta sob cenário prudencial Ω0 (zero recursos novos).'
        : 'Cenário prudencial Ω0 executado em paralelo: expansão com novos recursos jamais substitui o exame obrigatório de Ω0 (§14.1).',
    },
    mandatoryPlansCheck: {
      planAExamined,
      planGExamined,
      complete: mandatoryComplete,
      warning: mandatoryWarning,
    },
    fixtureIsolation: {
      usedDemoFixture,
      fixtureId,
      realContaminationBlocked: true,
      warning: usedDemoFixture
        ? `FIXTURE DEMONSTRATIVA ISOLADA EM USO (${fixtureId}): resultados são sintéticos e não constituem avaliação real do SUS.`
        : null,
    },
    releaseGlobal: false,
  };
}
