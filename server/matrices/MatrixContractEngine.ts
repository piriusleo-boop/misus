/**
 * MISUS — MatrixContractEngine (ED09 MatrixBuilder — P09, §17, §18)
 * Authoritative typed contracts for the exact 20 institutional matrices (MI01–MI20)
 * and the exact 16 institutional profiles (MIS-01–MIS-16), per MISUS_DATA §9, §9.1, §9.2
 * and MISUS_Protocolo_Geral.
 *
 * Strict invariants enforced fail-closed:
 *  1. Exactly 20 matrices (MI01–MI20); no 21st matrix is permitted.
 *  2. Exactly 16 institutional profiles (MIS-01–MIS-16); unknown profiles fail closed.
 *  3. Only MI01 and MI20 are transversal matrices.
 *  4. All 10 transversal columns and 6 context keys are audited on instantiated cells.
 *  5. Indispensable / non-imputable fields cannot be resolved by silent imputation.
 *  6. Non-fusion rules (e.g., MIS-11 Economic vs MIS-12 Budget/Cash, AX09) are enforced explicitly.
 */
import type {
  CatalogIntegrityAuditResult,
  MatrixCellValidationIssue,
  MatrixFieldSpec,
  MatrixId,
  MatrixInstanceBuildResult,
  MatrixTypedContract,
  MISUSDataCell,
  OperationalStatus,
  ProfileId,
  ProfileRoutingValidationResult,
  ProfileTypedContract,
  RouteId,
} from '../../shared/contracts/misus.ts';
import {
  MATRIX_IDS,
  PROFILE_IDS,
  REQUIRED_MATRIX_CONTEXT_KEYS,
  ROUTE_IDS,
  TRANSVERSAL_MATRIX_COLUMNS,
  validateMISUSDataCell,
} from '../../shared/contracts/misus.ts';
import { MATRICES_MI, PROFILES_MIS, ROUTES_METAMATRIX } from '../../shared/registry/catalogs.ts';

export const MATRIX_CONTRACT_VERSION = 'MISUS-MATRIX-CONTRACT-2.0.0' as const;

const MATRIX_ID_SET = new Set<string>(MATRIX_IDS);
const PROFILE_ID_SET = new Set<string>(PROFILE_IDS);
const ROUTE_ID_SET = new Set<string>(ROUTE_IDS);

export function isValidMatrixId(id: string): id is MatrixId {
  return MATRIX_ID_SET.has(id);
}

export function isValidProfileId(id: string): id is ProfileId {
  return PROFILE_ID_SET.has(id);
}

export function isValidRouteId(id: string): id is RouteId {
  return ROUTE_ID_SET.has(id);
}

interface MatrixContractExtension {
  rowGrainKeys: string[];
  primaryKey: string[];
  typedFields: MatrixFieldSpec[];
  outputArtifact: string;
  satyaRequirements: string[];
  allowSignedValues: boolean;
  strictPercentageBounds?: boolean;
  nonImputableFields: string[];
}

const MATRIX_EXTENSIONS: Record<MatrixId, MatrixContractExtension> = {
  MI01: {
    rowGrainKeys: ['object_id', 'variable_id', 'version'],
    primaryKey: ['object_id', 'variable_id', 'version'],
    outputArtifact: 'ConceptMapping',
    satyaRequirements: ['S01', 'S04', 'S05', 'S11'],
    allowSignedValues: false,
    nonImputableFields: ['concept_id', 'primary_key', 'unit_canonical', 'territory_version'],
    typedFields: [
      { id: 'concept_id', label: 'Conceito canônico', type: 'string', unit: 'código', nullable: false, indispensable: true },
      { id: 'unit_canonical', label: 'Unidade canônica', type: 'string', unit: 'SI/SUS', nullable: false, indispensable: true },
      { id: 'domain_spec', label: 'Domínio tipado', type: 'string', unit: 'esquema', nullable: false, indispensable: true },
      { id: 'primary_key', label: 'Chave primária', type: 'string', unit: 'chave', nullable: false, indispensable: true },
      { id: 'territory_version', label: 'Versão territorial', type: 'string', unit: 'IBGE/SUS', nullable: false, indispensable: true },
    ],
  },
  MI02: {
    rowGrainKeys: ['condition_id', 'stratum', 'territory', 'period'],
    primaryKey: ['condition_id', 'stratum', 'territory', 'period'],
    outputArtifact: 'ProblemProfile',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S08'],
    allowSignedValues: false,
    nonImputableFields: ['events_count', 'denominator_population', 'case_definition'],
    typedFields: [
      { id: 'events_count', label: 'Eventos observados', type: 'integer', unit: 'casos', nullable: false, indispensable: true, nonNegative: true },
      { id: 'persons_affected', label: 'Pessoas únicas', type: 'integer', unit: 'pessoas', nullable: true, indispensable: false, nonNegative: true },
      { id: 'exposure_time', label: 'Exposição', type: 'number', unit: 'pessoas-ano', nullable: true, indispensable: false, nonNegative: true },
      { id: 'denominator_population', label: 'Denominador populacional', type: 'integer', unit: 'habitantes', nullable: false, indispensable: true, nonNegative: true },
      { id: 'case_definition', label: 'Definição de caso (CID/protocolo)', type: 'string', unit: 'código', nullable: false, indispensable: true },
    ],
  },
  MI03: {
    rowGrainKeys: ['actor_id', 'competence_id', 'instrument_id', 'effective_period'],
    primaryKey: ['actor_id', 'competence_id', 'instrument_id', 'effective_period'],
    outputArtifact: 'GovernanceMatrix',
    satyaRequirements: ['S01', 'S04', 'S05', 'S09', 'S11'],
    allowSignedValues: false,
    nonImputableFields: ['legal_competence', 'normative_instrument', 'federative_entity'],
    typedFields: [
      { id: 'federative_entity', label: 'Ente / instituição', type: 'string', unit: 'ente', nullable: false, indispensable: true },
      { id: 'legal_competence', label: 'Competência normativa', type: 'string', unit: 'norma', nullable: false, indispensable: true },
      { id: 'normative_instrument', label: 'Instrumento vigente', type: 'string', unit: 'portaria/lei', nullable: false, indispensable: true },
      { id: 'documented_position', label: 'Posição documentada (sem peso cardinal fictício)', type: 'string', unit: 'registro', nullable: true, indispensable: false },
    ],
  },
  MI04: {
    rowGrainKeys: ['action_id', 'condition_id', 'outcome_id'],
    primaryKey: ['action_id', 'condition_id', 'outcome_id'],
    outputArtifact: 'TheoryGraph',
    satyaRequirements: ['S01', 'S04', 'S07', 'S08', 'S11'],
    allowSignedValues: false,
    nonImputableFields: ['mechanism_link', 'falsifier_criterion', 'rival_hypothesis'],
    typedFields: [
      { id: 'mechanism_link', label: 'Elo / mecanismo causal proposto', type: 'string', unit: 'grafo', nullable: false, indispensable: true },
      { id: 'premise_condition', label: 'Premissa necessária', type: 'string', unit: 'condição', nullable: false, indispensable: true },
      { id: 'rival_hypothesis', label: 'Hipótese rival', type: 'string', unit: 'hipótese', nullable: false, indispensable: true },
      { id: 'falsifier_criterion', label: 'Critério falseador', type: 'string', unit: 'teste', nullable: false, indispensable: true },
    ],
  },
  MI05: {
    rowGrainKeys: ['study_id', 'population', 'intervention', 'comparator', 'outcome', 'followup'],
    primaryKey: ['study_id', 'population', 'intervention', 'comparator', 'outcome', 'followup'],
    outputArtifact: 'EvidenceProfile',
    satyaRequirements: ['S01', 'S04', 'S05', 'S07', 'S08'],
    allowSignedValues: true,
    nonImputableFields: ['study_design', 'comparator_id', 'bias_risk', 'sus_applicability'],
    typedFields: [
      { id: 'study_design', label: 'Desenho do estudo', type: 'enum', unit: 'classe', nullable: false, indispensable: true, enumValues: ['ECR', 'COORTE', 'CASO_CONTROLE', 'REVISAO_SISTEMATICA', 'ACURACIA', 'OBSERVACIONAL'] },
      { id: 'effect_estimate', label: 'Estimativa de efeito', type: 'number', unit: 'efeito', nullable: true, indispensable: false, allowNegative: true },
      { id: 'comparator_id', label: 'Comparador SUS', type: 'string', unit: 'código', nullable: false, indispensable: true },
      { id: 'bias_risk', label: 'Risco de viés', type: 'enum', unit: 'GRADE', nullable: false, indispensable: true, enumValues: ['BAIXO', 'MODERADO', 'ALTO', 'CRITICO', 'INDETERMINADO'] },
      { id: 'sus_applicability', label: 'Aplicabilidade ao SUS', type: 'enum', unit: 'classe', nullable: false, indispensable: true, enumValues: ['DIRETA', 'PARCIAL', 'INDIRETA', 'INAPLICAVEL'] },
    ],
  },
  MI06: {
    rowGrainKeys: ['territory', 'stratum', 'period'],
    primaryKey: ['territory', 'stratum', 'period'],
    outputArtifact: 'EquityProfile',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S08', 'S09'],
    allowSignedValues: false,
    strictPercentageBounds: true,
    nonImputableFields: ['universe_population', 'eligible_population', 'denominator'],
    typedFields: [
      { id: 'universe_population', label: 'Universo populacional', type: 'integer', unit: 'habitantes', nullable: false, indispensable: true, nonNegative: true },
      { id: 'eligible_population', label: 'População elegível', type: 'integer', unit: 'habitantes', nullable: false, indispensable: true, nonNegative: true },
      { id: 'served_population', label: 'Atendidos', type: 'integer', unit: 'pessoas', nullable: true, indispensable: false, nonNegative: true },
      { id: 'denominator', label: 'Denominador territorial', type: 'integer', unit: 'habitantes', nullable: false, indispensable: true, nonNegative: true },
      { id: 'access_barrier_index', label: 'Barreira de acesso', type: 'number', unit: 'índice', nullable: true, indispensable: false, nonNegative: true },
    ],
  },
  MI07: {
    rowGrainKeys: ['service_id', 'stratum', 'period'],
    primaryKey: ['service_id', 'stratum', 'period'],
    outputArtifact: 'DemandProfile',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S08'],
    allowSignedValues: false,
    nonImputableFields: ['queue_entries', 'queue_stock', 'service_completions'],
    typedFields: [
      { id: 'queue_entries', label: 'Entradas na fila', type: 'integer', unit: 'solicitações', nullable: false, indispensable: true, nonNegative: true },
      { id: 'queue_stock', label: 'Estoque de fila', type: 'integer', unit: 'pacientes', nullable: false, indispensable: true, nonNegative: true },
      { id: 'service_completions', label: 'Atendimentos realizados', type: 'integer', unit: 'procedimentos', nullable: false, indispensable: true, nonNegative: true },
      { id: 'queue_exits_other', label: 'Outras saídas / desistências', type: 'integer', unit: 'pacientes', nullable: true, indispensable: false, nonNegative: true },
      { id: 'median_wait_days', label: 'Tempo de espera', type: 'number', unit: 'dias', nullable: true, indispensable: false, nonNegative: true },
    ],
  },
  MI08: {
    rowGrainKeys: ['unit_id', 'resource_id', 'period'],
    primaryKey: ['unit_id', 'resource_id', 'period'],
    outputArtifact: 'CapacityVector',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S09'],
    allowSignedValues: false,
    nonImputableFields: ['safe_capacity', 'current_load', 'safety_reserve'],
    typedFields: [
      { id: 'safe_capacity', label: 'Capacidade segura efetiva', type: 'number', unit: 'horas/leitos', nullable: false, indispensable: true, nonNegative: true },
      { id: 'current_load', label: 'Carga ocupada', type: 'number', unit: 'horas/leitos', nullable: false, indispensable: true, nonNegative: true },
      { id: 'safety_reserve', label: 'Reserva prudencial (AX02)', type: 'number', unit: 'horas/leitos', nullable: false, indispensable: true, nonNegative: true },
      { id: 'unit_consumption', label: 'Consumo unitário por atendimento', type: 'number', unit: 'unidade/atend.', nullable: true, indispensable: false, nonNegative: true },
    ],
  },
  MI09: {
    rowGrainKeys: ['team_or_link_id', 'unit_id', 'period'],
    primaryKey: ['team_or_link_id', 'unit_id', 'period'],
    outputArtifact: 'WorkforceVector',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S09'],
    allowSignedValues: false,
    nonImputableFields: ['productive_hours', 'credential_qualification', 'simultaneity_schedule'],
    typedFields: [
      { id: 'credential_qualification', label: 'Habilitação técnica', type: 'string', unit: 'CBO/registro', nullable: false, indispensable: true },
      { id: 'productive_hours', label: 'Horas produtivas efetivas', type: 'number', unit: 'horas', nullable: false, indispensable: true, nonNegative: true },
      { id: 'simultaneity_schedule', label: 'Simultaneidade de escala', type: 'boolean', unit: 'booleano', nullable: false, indispensable: true },
      { id: 'workforce_load', label: 'Carga alocada', type: 'number', unit: 'horas', nullable: true, indispensable: false, nonNegative: true },
    ],
  },
  MI10: {
    rowGrainKeys: ['service_id', 'group_id', 'territory', 'period'],
    primaryKey: ['service_id', 'group_id', 'territory', 'period'],
    outputArtifact: 'ContinuityVector',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S08', 'S09'],
    allowSignedValues: false,
    strictPercentageBounds: true,
    nonImputableFields: ['protected_care_floor', 'effective_supply', 'continuity_rate_pct'],
    typedFields: [
      { id: 'effective_supply', label: 'Oferta efetiva', type: 'number', unit: 'atendimentos', nullable: false, indispensable: true, nonNegative: true },
      { id: 'protected_care_floor', label: 'Piso assistencial protegido (AX03)', type: 'number', unit: '%', nullable: false, indispensable: true, minValue: 0, maxValue: 100 },
      { id: 'continuity_rate_pct', label: 'Continuidade assistencial', type: 'ratio', unit: '%', nullable: false, indispensable: true, minValue: 0, maxValue: 100 },
      { id: 'delay_days', label: 'Atraso médio assistencial', type: 'number', unit: 'dias', nullable: true, indispensable: false, nonNegative: true },
    ],
  },
  MI11: {
    rowGrainKeys: ['item_id', 'location_id', 'batch_period'],
    primaryKey: ['item_id', 'location_id', 'batch_period'],
    outputArtifact: 'SupplyBalance',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S09'],
    allowSignedValues: false,
    nonImputableFields: ['stock_on_hand', 'period_demand', 'expiration_loss', 'lead_time_days'],
    typedFields: [
      { id: 'stock_on_hand', label: 'Estoque físico válido', type: 'number', unit: 'unidades', nullable: false, indispensable: true, nonNegative: true },
      { id: 'period_demand', label: 'Demanda de consumo', type: 'number', unit: 'unidades', nullable: false, indispensable: true, nonNegative: true },
      { id: 'scheduled_delivery', label: 'Entregas contratadas', type: 'number', unit: 'unidades', nullable: true, indispensable: false, nonNegative: true },
      { id: 'expiration_loss', label: 'Perdas / validade', type: 'number', unit: 'unidades', nullable: false, indispensable: true, nonNegative: true },
      { id: 'lead_time_days', label: 'Prazo de reposição', type: 'number', unit: 'dias', nullable: false, indispensable: true, nonNegative: true },
    ],
  },
  MI12: {
    rowGrainKeys: ['alternative_id', 'risk_id', 'trigger_id'],
    primaryKey: ['alternative_id', 'risk_id', 'trigger_id'],
    outputArtifact: 'AlternativePortfolio',
    satyaRequirements: ['S01', 'S04', 'S05', 'S09', 'S11'],
    allowSignedValues: false,
    nonImputableFields: ['reference_baseline_flag', 'contingency_plan', 'reversibility_class'],
    typedFields: [
      { id: 'reference_baseline_flag', label: 'Plano de referência preservado (AX05)', type: 'boolean', unit: 'booleano', nullable: false, indispensable: true },
      { id: 'responsible_owner', label: 'Responsável institucional', type: 'string', unit: 'órgão', nullable: false, indispensable: true },
      { id: 'contingency_plan', label: 'Plano de contingência', type: 'string', unit: 'protocolo', nullable: false, indispensable: true },
      { id: 'reversibility_class', label: 'Reversibilidade operacional', type: 'enum', unit: 'classe', nullable: false, indispensable: true, enumValues: ['REVERSIVEL', 'PARCIALMENTE_REVERSIVEL', 'IRREVERSIVEL'] },
    ],
  },
  MI13: {
    rowGrainKeys: ['activity_id', 'resource_id', 'price_base_year'],
    primaryKey: ['activity_id', 'resource_id', 'price_base_year'],
    outputArtifact: 'CostVector',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S09'],
    allowSignedValues: false,
    nonImputableFields: ['physical_quantity', 'unit_economic_cost', 'price_base_year', 'cost_perspective'],
    typedFields: [
      { id: 'physical_quantity', label: 'Quantidade física consumida', type: 'number', unit: 'unidades físicas', nullable: false, indispensable: true, nonNegative: true },
      { id: 'unit_economic_cost', label: 'Custo unitário econômico (não confundir com tarifa SIGTAP)', type: 'currency', unit: 'R$', nullable: false, indispensable: true, nonNegative: true },
      { id: 'price_base_year', label: 'Ano-base de preços', type: 'integer', unit: 'ano', nullable: false, indispensable: true, minValue: 1990, maxValue: 2100 },
      { id: 'cost_perspective', label: 'Perspectiva econômica', type: 'enum', unit: 'classe', nullable: false, indispensable: true, enumValues: ['SUS_PAGADOR', 'SOCIEDADE', 'UNIDADE_PRESTADORA'] },
    ],
  },
  MI14: {
    rowGrainKeys: ['entity_id', 'funding_source', 'budget_line', 'obligation_id', 'fiscal_year'],
    primaryKey: ['entity_id', 'funding_source', 'budget_line', 'obligation_id', 'fiscal_year'],
    outputArtifact: 'BudgetLedger',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S09', 'S11'],
    allowSignedValues: false,
    nonImputableFields: ['authorized_budget', 'earmark_rule', 'prior_commitment'],
    typedFields: [
      { id: 'authorized_budget', label: 'Dotação orçamentária autorizada', type: 'currency', unit: 'R$', nullable: false, indispensable: true, nonNegative: true },
      { id: 'earmark_rule', label: 'Vinculação de fonte', type: 'string', unit: 'fonte', nullable: false, indispensable: true },
      { id: 'prior_commitment', label: 'Empenhos / compromissos prévios', type: 'currency', unit: 'R$', nullable: false, indispensable: true, nonNegative: true },
      { id: 'available_authorization', label: 'Saldo autorizável (não equivale a caixa)', type: 'currency', unit: 'R$', nullable: true, indispensable: false, nonNegative: true },
    ],
  },
  MI15: {
    rowGrainKeys: ['entity_id', 'funding_source', 'obligation_id', 'period'],
    primaryKey: ['entity_id', 'funding_source', 'obligation_id', 'period'],
    outputArtifact: 'CashflowLedger',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S09', 'S11'],
    allowSignedValues: true, // Saldo S_{t+1} pode ficar negativo e dispara veto AX09/AX06!
    nonImputableFields: ['opening_cash_balance', 'cash_inflows', 'scheduled_payments'],
    typedFields: [
      { id: 'opening_cash_balance', label: 'Saldo inicial S_t', type: 'currency', unit: 'R$', nullable: false, indispensable: true, allowNegative: true },
      { id: 'cash_inflows', label: 'Ingressos efetivos E_t', type: 'currency', unit: 'R$', nullable: false, indispensable: true, nonNegative: true },
      { id: 'scheduled_payments', label: 'Pagamentos P_t', type: 'currency', unit: 'R$', nullable: false, indispensable: true, nonNegative: true },
      { id: 'closing_cash_balance', label: 'Saldo final S_{t+1} (negativo = veto de liquidez)', type: 'currency', unit: 'R$', nullable: true, indispensable: false, allowNegative: true },
    ],
  },
  MI16: {
    rowGrainKeys: ['alternative_id', 'comparator_id', 'horizon_years', 'outcome_id'],
    primaryKey: ['alternative_id', 'comparator_id', 'horizon_years', 'outcome_id'],
    outputArtifact: 'EconomicEval',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09'],
    allowSignedValues: true, // ΔC, ΔE, BML podem ser negativos
    nonImputableFields: ['incremental_cost', 'incremental_effect', 'discount_rate'],
    typedFields: [
      { id: 'incremental_cost', label: 'Custo incremental (ΔC)', type: 'currency', unit: 'R$', nullable: false, indispensable: true, allowNegative: true },
      { id: 'incremental_effect', label: 'Efetividade incremental (ΔE)', type: 'number', unit: 'QALY/desfecho', nullable: false, indispensable: true, allowNegative: true },
      { id: 'discount_rate', label: 'Taxa de desconto anual', type: 'ratio', unit: 'proporção', nullable: false, indispensable: true, minValue: 0, maxValue: 1 },
      { id: 'icer_value', label: 'RCEI (ΔC/ΔE, indefinido se ΔE = 0)', type: 'currency', unit: 'R$/QALY', nullable: true, indispensable: false, allowNegative: true },
      { id: 'nmb_value', label: 'Benefício Monetário Líquido (BML)', type: 'currency', unit: 'R$', nullable: true, indispensable: false, allowNegative: true },
    ],
  },
  MI17: {
    rowGrainKeys: ['scenario_id', 'parameter_id', 'period'],
    primaryKey: ['scenario_id', 'parameter_id', 'period'],
    outputArtifact: 'ScenarioEnvelope',
    satyaRequirements: ['S01', 'S04', 'S05', 'S07', 'S08', 'S11'],
    allowSignedValues: true,
    nonImputableFields: ['lower_bound', 'upper_bound', 'omega0_included'],
    typedFields: [
      { id: 'lower_bound', label: 'Limite inferior do intervalo', type: 'number', unit: 'parâmetro', nullable: false, indispensable: true, allowNegative: true },
      { id: 'upper_bound', label: 'Limite superior do intervalo', type: 'number', unit: 'parâmetro', nullable: false, indispensable: true, allowNegative: true },
      { id: 'omega0_included', label: 'Cenário sem novos recursos (Ω0) incluído', type: 'boolean', unit: 'booleano', nullable: false, indispensable: true },
      { id: 'probability_justification', label: 'Justificativa empírica de distribuição (se usada)', type: 'string', unit: 'evidência', nullable: true, indispensable: false },
    ],
  },
  MI18: {
    rowGrainKeys: ['portfolio_id', 'scenario_id', 'constraint_id'],
    primaryKey: ['portfolio_id', 'scenario_id', 'constraint_id'],
    outputArtifact: 'DecisionDossier',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S08', 'S09', 'S11'],
    allowSignedValues: true,
    nonImputableFields: ['admissibility_flag', 'gate_f22_certificate', 'human_review_required'],
    typedFields: [
      { id: 'admissibility_flag', label: 'Admissibilidade sob restrições rígidas', type: 'boolean', unit: 'booleano', nullable: false, indispensable: true },
      { id: 'pareto_efficient', label: 'Fronteira de Pareto (sem compensação de vetos)', type: 'boolean', unit: 'booleano', nullable: true, indispensable: false },
      { id: 'gate_f22_certificate', label: 'Certificado Gate F22', type: 'string', unit: 'recibo', nullable: false, indispensable: true },
      { id: 'human_review_required', label: 'Revisão humana institucional obrigatória (AX12)', type: 'boolean', unit: 'booleano', nullable: false, indispensable: true },
    ],
  },
  MI19: {
    rowGrainKeys: ['indicator_id', 'population_id', 'period'],
    primaryKey: ['indicator_id', 'population_id', 'period'],
    outputArtifact: 'MonitoringSeries',
    satyaRequirements: ['S01', 'S04', 'S05', 'S06', 'S08', 'S11'],
    allowSignedValues: true,
    nonImputableFields: ['formula_spec', 'numerator', 'denominator', 'reopen_trigger'],
    typedFields: [
      { id: 'formula_spec', label: 'Fórmula declarada', type: 'string', unit: 'expressão', nullable: false, indispensable: true },
      { id: 'numerator', label: 'Numerador', type: 'number', unit: 'valor', nullable: false, indispensable: true, allowNegative: true },
      { id: 'denominator', label: 'Denominador (> 0 quando razão)', type: 'number', unit: 'valor', nullable: false, indispensable: true, nonNegative: true },
      { id: 'mapp_rubric_ref', label: 'Referência rubrica MAPP-01..10', type: 'string', unit: 'código', nullable: true, indispensable: false },
      { id: 'reopen_trigger', label: 'Gatilho objetivo de reabertura', type: 'string', unit: 'regra', nullable: false, indispensable: true },
    ],
  },
  MI20: {
    rowGrainKeys: ['source_id', 'access_id', 'claim_id', 'version'],
    primaryKey: ['source_id', 'access_id', 'claim_id', 'version'],
    outputArtifact: 'ProvenanceGraph',
    satyaRequirements: ['S01', 'S04', 'S05', 'S09', 'S11'],
    allowSignedValues: false,
    nonImputableFields: ['access_anchor', 'evidence_id', 'origin_tag', 'revocation_status'],
    typedFields: [
      { id: 'access_anchor', label: 'Âncora de acesso (ACCESS_RECORD)', type: 'string', unit: 'ID', nullable: false, indispensable: true },
      { id: 'evidence_id', label: 'Registro de evidência (EVIDENCE_LEDGER)', type: 'string', unit: 'ID', nullable: false, indispensable: true },
      { id: 'origin_tag', label: 'Marcação de origem não-removível', type: 'enum', unit: 'classe', nullable: false, indispensable: true, enumValues: ['REAL', 'SINTÉTICO', 'HÍBRIDO', 'IMPUTADO'] },
      { id: 'revocation_status', label: 'Estado de revogação F23', type: 'enum', unit: 'status', nullable: false, indispensable: true, enumValues: ['ATIVO', 'REVOGADO', 'EM_REVALIDACAO'] },
    ],
  },
};

const MATRIX_SPEC_BY_ID = new Map(MATRICES_MI.map((m) => [m.id, m]));

export const MATRIX_TYPED_CONTRACTS: Record<MatrixId, MatrixTypedContract> = MATRIX_IDS.reduce(
  (acc, matrixId) => {
    const base = MATRIX_SPEC_BY_ID.get(matrixId);
    const ext = MATRIX_EXTENSIONS[matrixId];
    if (!base) {
      throw new Error(`Falha de integridade: matriz ${matrixId} ausente em MATRICES_MI.`);
    }
    acc[matrixId] = {
      id: matrixId,
      codeNumber: base.codeNumber,
      name: base.name,
      grain: base.grain,
      rowGrainKeys: ext.rowGrainKeys,
      primaryKey: ext.primaryKey,
      typedFields: ext.typedFields,
      requiredContext: REQUIRED_MATRIX_CONTEXT_KEYS,
      transversalColumns: TRANSVERSAL_MATRIX_COLUMNS,
      outputArtifact: ext.outputArtifact,
      satyaRequirements: ext.satyaRequirements,
      allowSignedValues: ext.allowSignedValues,
      strictPercentageBounds: ext.strictPercentageBounds,
      nonImputableFields: ext.nonImputableFields,
      connectedMatrices: base.connectedMatrices.filter(isValidMatrixId),
      transversal: base.transversal,
      profiles: base.profiles.filter(isValidProfileId),
      methods: [...base.methods],
      blockers: [...base.blockers],
    };
    return acc;
  },
  {} as Record<MatrixId, MatrixTypedContract>,
);

interface ProfileContractExtension {
  primaryMatrices: MatrixId[];
  supportingMatrices: MatrixId[];
  defaultRouteId: RouteId;
  requiredInputs: string[];
  expectedOutputs: string[];
  mandatoryAxioms: string[];
  separationRules: string[];
  blockerRules: string[];
  cannotFuseWithProfiles?: ProfileId[];
}

const PROFILE_EXTENSIONS: Record<ProfileId, ProfileContractExtension> = {
  'MIS-01': {
    primaryMatrices: ['MI06'],
    supportingMatrices: ['MI01'],
    defaultRouteId: 'R-A',
    requiredInputs: ['território IBGE versionado', 'estratos demográficos', 'denominadores populacionais'],
    expectedOutputs: ['população-alvo', 'composição etária/territorial', 'denominadores de cobertura'],
    mandatoryAxioms: ['AX07', 'AX08', 'AX10'],
    separationRules: ['Separar universo censitário/IBGE de cadastro assistencial ativo.'],
    blockerRules: ['Universo ou versão territorial incompatíveis bloqueiam cálculo de taxas e cobertura.'],
  },
  'MIS-02': {
    primaryMatrices: ['MI02'],
    supportingMatrices: ['MI06'],
    defaultRouteId: 'R-A',
    requiredInputs: ['definição de caso CID', 'eventos/óbitos', 'denominador populacional MI06'],
    expectedOutputs: ['incidência', 'prevalência', 'carga de doença', 'estratificação de risco'],
    mandatoryAxioms: ['AX07', 'AX08', 'AX10'],
    separationRules: ['Não confundir casos notificados com incidência real sem auditoria de sub-registro (M09).'],
    blockerRules: ['Sub-registro não auditado ou denominador ausente bloqueiam estimativas epidemiológicas.'],
  },
  'MIS-03': {
    primaryMatrices: ['MI07', 'MI08', 'MI10'],
    supportingMatrices: ['MI06', 'MI09'],
    defaultRouteId: 'R-A',
    requiredInputs: ['entradas e estoque de fila', 'capacidade segura', 'pisos assistenciais protegidos'],
    expectedOutputs: ['demanda e filas', 'necessidade não atendida', 'continuidade assistencial'],
    mandatoryAxioms: ['AX02', 'AX03', 'AX06', 'AX08'],
    separationRules: ['Não confundir produção realizada com demanda reprimida ou necessidade real.'],
    blockerRules: ['Queda abaixo do piso assistencial em qualquer grupo dispara veto não-compensatório (AX03/AX06).'],
  },
  'MIS-04': {
    primaryMatrices: ['MI09'],
    supportingMatrices: ['MI08'],
    defaultRouteId: 'R-B',
    requiredInputs: ['habilitação profissional/CBO', 'escalas simultâneas', 'horas produtivas efetivas'],
    expectedOutputs: ['horas efetivas disponíveis', 'verificação de simultaneidade operacional'],
    mandatoryAxioms: ['AX02', 'AX03', 'AX10'],
    separationRules: ['Não usar contagem bruta de CPFs/vínculos como horas produtivas simultâneas.'],
    blockerRules: ['Dupla alocação ou falta de habilitação técnica bloqueiam capacidade projetada (H1).'],
  },
  'MIS-05': {
    primaryMatrices: ['MI08'],
    supportingMatrices: ['MI11'],
    defaultRouteId: 'R-B',
    requiredInputs: ['inventário de leitos/salas/equipamentos', 'status de manutenção', 'reserva de segurança'],
    expectedOutputs: ['capacidade física segura', 'gargalos de infraestrutura'],
    mandatoryAxioms: ['AX02', 'AX03', 'AX10'],
    separationRules: ['Separar capacidade nominal instalada de capacidade operacional segura com reserva (AX02).'],
    blockerRules: ['Equipamento inoperante ou sem manutenção não pode ser contado como capacidade ativa.'],
  },
  'MIS-06': {
    primaryMatrices: ['MI11'],
    supportingMatrices: ['MI15'],
    defaultRouteId: 'R-B',
    requiredInputs: ['saldo físico por lote', 'validade e perdas', 'prazo de reposição e cronograma financeiro'],
    expectedOutputs: ['balanço físico de insumos', 'dias de cobertura', 'risco de ruptura'],
    mandatoryAxioms: ['AX02', 'AX03', 'AX09'],
    separationRules: ['Separar estoque contábil nominal de estoque físico válido e tempestivo.'],
    blockerRules: ['Ruptura de estoque ou omissão de validade/perdas bloqueiam oferta dependente (H1).'],
  },
  'MIS-07': {
    primaryMatrices: ['MI05'],
    supportingMatrices: ['MI04'],
    defaultRouteId: 'R-C',
    requiredInputs: ['pergunta PICO/estimando', 'estudos e comparadores', 'avaliação de viés e aplicabilidade'],
    expectedOutputs: ['perfil de evidência GRADE', 'aplicabilidade ao SUS', 'contraevidências'],
    mandatoryAxioms: ['AX07', 'AX10'],
    separationRules: ['Não tratar evidência observacional/indireta como identificação causal direta.'],
    blockerRules: ['Comparador inadequado ao SUS ou ausência de avaliação de viés bloqueiam síntese causal.'],
  },
  'MIS-08': {
    primaryMatrices: ['MI05'],
    supportingMatrices: ['MI02'],
    defaultRouteId: 'R-C',
    requiredInputs: ['teste índice e limiar', 'padrão-ouro de referência', 'matriz VP/FP/FN/VN'],
    expectedOutputs: ['sensibilidade/especificidade', 'valores preditivos sob prevalência SUS', 'fluxo diagnóstico'],
    mandatoryAxioms: ['AX07', 'AX10'],
    separationRules: ['Separar acurácia analítica do teste de impacto clínico em desfecho final.'],
    blockerRules: ['Ausência de padrão-ouro ou limiar não especificado bloqueiam avaliação diagnóstica.'],
  },
  'MIS-09': {
    primaryMatrices: ['MI16'],
    supportingMatrices: ['MI05'],
    defaultRouteId: 'R-F',
    requiredInputs: ['estados de saúde', 'instrumento validado de utilidade', 'horizonte temporal'],
    expectedOutputs: ['utilidades validadas', 'QALY/desfecho ajustado com incerteza'],
    mandatoryAxioms: ['AX07', 'AX08', 'AX10'],
    separationRules: ['Separar medida de utilidade (QoL) de capacidade de pagamento ou prioridade orçamentária.'],
    blockerRules: ['Utilidade sem instrumento validado ou sem transparência de valoração é bloqueada.'],
  },
  'MIS-10': {
    primaryMatrices: ['MI13'],
    supportingMatrices: ['MI08'],
    defaultRouteId: 'R-E',
    requiredInputs: ['consumo físico unitário (MI08)', 'custos unitários no ano-base', 'perspectiva de custeio'],
    expectedOutputs: ['vetor de microcusteio', 'custo incremental e custo de oportunidade (AX04)'],
    mandatoryAxioms: ['AX04', 'AX09', 'AX10'],
    separationRules: ['Não confundir tabela de remuneração SIGTAP/preço com custo econômico real de recursos (AX09).'],
    blockerRules: ['Ano-base ausente, mistura de perspectivas ou ausência de unidade física bloqueiam o custeio.'],
  },
  'MIS-11': {
    primaryMatrices: ['MI16'],
    supportingMatrices: ['MI13', 'MI17'],
    defaultRouteId: 'R-F',
    requiredInputs: ['custos econômicos MI13', 'efetividade comparativa MI05', 'taxa de desconto e horizonte'],
    expectedOutputs: ['ΔC, ΔE, RCEI/ICER, BML/NMB', 'fronteira de eficiência', 'análise de sensibilidade MI17'],
    mandatoryAxioms: ['AX04', 'AX06', 'AX07', 'AX09'],
    separationRules: [
      'Não fundir avaliação econômica (MIS-11 / MI16) com dotação orçamentária (MI14) ou disponibilidade de caixa (MI15).',
      'RCEI favorável jamais compensa veto físico (MI08), assistencial (MI10) ou de caixa (MI15) (AX06).',
    ],
    blockerRules: ['Comparador irrelevante ou divisão por zero (ΔE = 0) bloqueiam RCEI.'],
    cannotFuseWithProfiles: ['MIS-12'],
  },
  'MIS-12': {
    primaryMatrices: ['MI14', 'MI15'],
    supportingMatrices: ['MI16'],
    defaultRouteId: 'R-E',
    requiredInputs: ['dotações e vinculações por fonte (MI14)', 'saldos, ingressos e pagamentos por período (MI15)'],
    expectedOutputs: ['impacto orçamentário IO_t', 'fluxo de caixa temporal S_{t+1}', 'sustentabilidade fiscal'],
    mandatoryAxioms: ['AX01', 'AX02', 'AX06', 'AX09', 'AX11'],
    separationRules: [
      'Não fundir o perfil econômico (MIS-11) ao orçamento (MI14) ou ao caixa (MI15).',
      'Separar estritamente autorização orçamentária (MI14) de liquidez temporal de caixa (MI15) (AX09).',
    ],
    blockerRules: ['Recurso vinculado usado fora do objeto ou saldo de caixa S_{t+1} < 0 bloqueiam aprovação (AX06/AX09).'],
    cannotFuseWithProfiles: ['MIS-11'],
  },
  'MIS-13': {
    primaryMatrices: ['MI03'],
    supportingMatrices: ['MI01', 'MI20'],
    defaultRouteId: 'R-D',
    requiredInputs: ['mapa federativo de competências', 'instrumentos normativos vigentes', 'trilha de governança'],
    expectedOutputs: ['matriz CIPI de governança', 'responsabilidades e condicionantes legais'],
    mandatoryAxioms: ['AX10', 'AX12'],
    separationRules: ['Não atribuir pesos políticos cardinais inventados nem inferir intenções ocultas de atores.'],
    blockerRules: ['Ausência de competência legal verificada ou pactuação interfederativa requerida bloqueiam execução.'],
  },
  'MIS-14': {
    primaryMatrices: ['MI06', 'MI10'],
    supportingMatrices: ['MI02'],
    defaultRouteId: 'R-A',
    requiredInputs: ['estratos vulneráveis e territórios (MI06)', 'oferta e barreiras por grupo (MI10)'],
    expectedOutputs: ['mapa de desigualdades distributivas', 'verificação de perdas em subgrupos vulneráveis'],
    mandatoryAxioms: ['AX03', 'AX06', 'AX08'],
    separationRules: ['Médias agregadas jamais podem ocultar perda em território ou subgrupo vulnerável (AX08).'],
    blockerRules: ['Perda distributiva no pior estrato ou violação de piso em subgrupo bloqueiam a alternativa.'],
  },
  'MIS-15': {
    primaryMatrices: ['MI17', 'MI12', 'MI19'],
    supportingMatrices: ['MI05'],
    defaultRouteId: 'R-G',
    requiredInputs: ['cenário prudencial Ω0 sem novos recursos', 'intervalos de incerteza', 'gatilhos MAPP/monitoramento'],
    expectedOutputs: ['envelope de robustez', 'carteira de contingências', 'sinais e gatilhos de revisão'],
    mandatoryAxioms: ['AX01', 'AX05', 'AX07', 'AX11'],
    separationRules: ['Expectativa de ganho, produtividade ou repasse futuro não equivale a recurso disponível (AX11).'],
    blockerRules: ['Omissão de Ω0 ou uso de distribuição probabilística sem base empírica bloqueiam a prospecção.'],
  },
  'MIS-16': {
    primaryMatrices: ['MI18', 'MI12', 'MI20'],
    supportingMatrices: ['MI10', 'MI14', 'MI15', 'MI17'],
    defaultRouteId: 'R-G',
    requiredInputs: ['carteira de alternativas MI12', 'vetos rígidos MI08/MI10/MI14/MI15', 'certificado Gate F22'],
    expectedOutputs: ['conjunto admissível não-compensatório', 'fronteira de Pareto', 'dossiê para revisão humana'],
    mandatoryAxioms: ['AX05', 'AX06', 'AX10', 'AX12'],
    separationRules: ['Ranking cardinal compensatório é proibido; dissenso e inviabilidade permanecem explícitos (AX06/AX12).'],
    blockerRules: ['Qualquer restrição rígida violada ou Gate F22 = 0 bloqueia aprovação; revisão humana é obrigatória.'],
  },
};

const PROFILE_SPEC_BY_ID = new Map(PROFILES_MIS.map((p) => [p.id, p]));

export const PROFILE_TYPED_CONTRACTS: Record<ProfileId, ProfileTypedContract> = PROFILE_IDS.reduce(
  (acc, profileId) => {
    const base = PROFILE_SPEC_BY_ID.get(profileId);
    const ext = PROFILE_EXTENSIONS[profileId];
    if (!base) {
      throw new Error(`Falha de integridade: perfil ${profileId} ausente em PROFILES_MIS.`);
    }
    acc[profileId] = {
      id: profileId,
      name: base.name,
      primaryMatrices: ext.primaryMatrices,
      supportingMatrices: ext.supportingMatrices,
      transversalMatrices: ['MI01', 'MI20'] as const,
      defaultRouteId: ext.defaultRouteId,
      grain: base.grain,
      requiredInputs: ext.requiredInputs,
      expectedOutputs: ext.expectedOutputs,
      mandatoryAxioms: ext.mandatoryAxioms,
      separationRules: ext.separationRules,
      blockerRules: ext.blockerRules,
      cannotFuseWithProfiles: ext.cannotFuseWithProfiles,
    };
    return acc;
  },
  {} as Record<ProfileId, ProfileTypedContract>,
);

/**
 * Returns the typed contract for a valid MI01–MI20 matrix, failing closed on any unknown ID (e.g., MI21).
 */
export function getMatrixContract(matrixId: string): MatrixTypedContract {
  if (!isValidMatrixId(matrixId)) {
    throw new Error(
      `Contrato de matriz inválido (${matrixId}): o catálogo MISUS possui exatamente 20 matrizes fechadas (MI01–MI20); nenhuma 21ª matriz é admitida (§17).`,
    );
  }
  return MATRIX_TYPED_CONTRACTS[matrixId];
}

export function getAllMatrixContracts(): MatrixTypedContract[] {
  return MATRIX_IDS.map((id) => MATRIX_TYPED_CONTRACTS[id]);
}

/**
 * Returns the typed contract for a valid MIS-01–MIS-16 profile, failing closed on any unknown ID (e.g., MIS-17).
 */
export function getProfileContract(profileId: string): ProfileTypedContract {
  if (!isValidProfileId(profileId)) {
    throw new Error(
      `Contrato de perfil institucional inválido (${profileId}): o catálogo MISUS possui exatamente 16 perfis fechados (MIS-01–MIS-16) (§18).`,
    );
  }
  return PROFILE_TYPED_CONTRACTS[profileId];
}

export function getAllProfileContracts(): ProfileTypedContract[] {
  return PROFILE_IDS.map((id) => PROFILE_TYPED_CONTRACTS[id]);
}

/**
 * Evaluates transversal completeness of a MISUSDataCell against the 10 mandatory transversal columns (§9).
 */
function checkCellTransversalColumns(cell: MISUSDataCell): {
  presentCount: number;
  missingColumns: string[];
} {
  const missing: string[] = [];
  if (typeof cell.version !== 'number' || cell.version < 1) missing.push('version');
  if (!cell.provenance || !cell.provenance.methodReference) missing.push('evidence');
  if (!cell.data_nature || !cell.provenance?.originLabel) missing.push('origin');
  if (!cell.provenance?.realAccessStatus) missing.push('access');
  if (!cell.epistemic_state) missing.push('epistemic_state');
  if (
    cell.observation_mask === undefined ||
    cell.value_defined_mask === undefined ||
    cell.admissibility_mask === undefined
  ) {
    missing.push('masks');
  }
  if (cell.value === null && !cell.missing_reason) missing.push('error');
  if (!cell.provenance?.uncertaintyAndInterval) missing.push('uncertainty');
  if (!Array.isArray(cell.lineage_ids)) missing.push('dependencies');
  if (!cell.provenance?.id) missing.push('responsible');

  return {
    presentCount: TRANSVERSAL_MATRIX_COLUMNS.length - missing.length,
    missingColumns: missing,
  };
}

/**
 * Validates cells against a specific typed matrix contract (MI01–MI20) and builds an auditable MatrixInstanceBuildResult.
 * Enforces:
 *  - Exact 20-matrix membership (MI01–MI20)
 *  - Cell contract schema (3 masks, provenance, bitemporal timestamps)
 *  - Transversal column completeness (10 mandatory columns)
 *  - Non-negativity for unsigned matrices (while allowing signed balances in MI15/MI16/MI17/MI18/MI19/MI05)
 *  - [0, 100] bounds for percentage fields in bounded matrices (e.g., MI10, MI06)
 *  - Prohibition of silent imputation on indispensable/non-imputable fields (§9.2)
 *  - Blocking when an indispensable field cell is missing/undefined
 */
export function buildTypedMatrixInstance(
  matrixId: string,
  cells: MISUSDataCell[],
  options?: { checkDeclaredFields?: boolean },
): MatrixInstanceBuildResult {
  const contract = getMatrixContract(matrixId);
  const issues: MatrixCellValidationIssue[] = [];
  const missingIndispensableSet = new Set<string>();
  let activeCells = 0;
  let blockedCells = 0;
  let transversalScoreSum = 0;

  const nonImputableSet = new Set(contract.nonImputableFields.map((f) => f.toLowerCase()));
  const fieldById = new Map(contract.typedFields.map((f) => [f.id.toLowerCase(), f]));

  for (const cell of cells) {
    let cellBlocked = false;

    if (cell.matrix_id !== contract.id) {
      cellBlocked = true;
      issues.push({
        cellId: cell.cell_id,
        matrixId: cell.matrix_id,
        code: 'MATRIX_ID_MISMATCH',
        severity: 'ERROR',
        message: `Célula ${cell.cell_id} declara matrix_id='${cell.matrix_id}', incompatível com o contrato ${contract.id}.`,
      });
    }

    const baseValidation = validateMISUSDataCell(cell);
    if (!baseValidation.valid) {
      cellBlocked = true;
      issues.push({
        cellId: cell.cell_id,
        matrixId: cell.matrix_id,
        code: 'CELL_CONTRACT_INVALID',
        severity: 'ERROR',
        message: `Célula ${cell.cell_id} falhou no contrato universal ED04: ${baseValidation.issues.map((i) => i.message).join(' | ')}`,
      });
    }

    const transversalCheck = checkCellTransversalColumns(cell);
    transversalScoreSum += transversalCheck.presentCount / TRANSVERSAL_MATRIX_COLUMNS.length;
    if (transversalCheck.missingColumns.length > 0) {
      cellBlocked = true;
      issues.push({
        cellId: cell.cell_id,
        matrixId: cell.matrix_id,
        code: 'MISSING_TRANSVERSAL_COLUMN',
        severity: 'ERROR',
        message: `Célula ${cell.cell_id} sem coluna(s) transversal(is) obrigatória(s) (§9): ${transversalCheck.missingColumns.join(', ')}.`,
      });
    }

    const varKey = (cell.variable_id ?? '').toLowerCase();
    const matchedField = fieldById.get(varKey);
    const isNonImputable = nonImputableSet.has(varKey) || Boolean(matchedField?.indispensable);

    // Block silent imputation on indispensable/non-imputable fields (§9.2)
    if (isNonImputable && cell.data_nature === 'IMPUTADO') {
      cellBlocked = true;
      issues.push({
        cellId: cell.cell_id,
        matrixId: cell.matrix_id,
        code: 'SILENT_IMPUTATION_ON_INDISPENSABLE',
        severity: 'ERROR',
        message: `Campo indispensável '${cell.variable_id}' em ${contract.id} não pode ser resolvido por imputação (§9.2).`,
      });
    }

    // Block missing value on an indispensable field
    if (isNonImputable && (cell.value === null || cell.value === undefined || cell.value_defined_mask === 0)) {
      cellBlocked = true;
      missingIndispensableSet.add(cell.variable_id);
      issues.push({
        cellId: cell.cell_id,
        matrixId: cell.matrix_id,
        code: 'MISSING_INDISPENSABLE_FIELD',
        severity: 'ERROR',
        message: `Campo indispensável '${cell.variable_id}' ausente/indefinido em ${contract.id}; operações dependentes devem ser bloqueadas (§9.2).`,
      });
    }

    // Domain bounds checks on numeric values
    if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
      const forbidNegative = matchedField
        ? Boolean(matchedField.nonNegative && !matchedField.allowNegative)
        : !contract.allowSignedValues;

      if (forbidNegative && cell.value < 0) {
        cellBlocked = true;
        issues.push({
          cellId: cell.cell_id,
          matrixId: cell.matrix_id,
          code: 'NEGATIVE_VALUE_FORBIDDEN',
          severity: 'ERROR',
          message: `Valor negativo (${cell.value}) proibido para '${cell.variable_id}' no contrato ${contract.id} (${contract.outputArtifact}).`,
        });
      }

      const isPctUnit = typeof cell.unit === 'string' && cell.unit.trim() === '%';
      const minBound = matchedField?.minValue ?? (contract.strictPercentageBounds && isPctUnit ? 0 : undefined);
      const maxBound = matchedField?.maxValue ?? (contract.strictPercentageBounds && isPctUnit ? 100 : undefined);

      if (
        (minBound !== undefined && cell.value < minBound) ||
        (maxBound !== undefined && cell.value > maxBound)
      ) {
        cellBlocked = true;
        issues.push({
          cellId: cell.cell_id,
          matrixId: cell.matrix_id,
          code: 'VALUE_OUT_OF_RANGE',
          severity: 'ERROR',
          message: `Valor ${cell.value} (${cell.unit}) fora do domínio [${minBound ?? '-∞'}, ${maxBound ?? '+∞'}] para '${cell.variable_id}' em ${contract.id}.`,
        });
      }
    }

    if (cell.revoked || cell.admissibility_mask === 0) {
      cellBlocked = true;
    }

    if (cellBlocked) {
      blockedCells += 1;
    } else {
      activeCells += 1;
    }
  }

  if (options?.checkDeclaredFields) {
    const presentVars = new Set(cells.map((c) => (c.variable_id ?? '').toLowerCase()));
    for (const field of contract.typedFields) {
      if (field.indispensable && !presentVars.has(field.id.toLowerCase())) {
        missingIndispensableSet.add(field.id);
        issues.push({
          cellId: `SCHEMA:${contract.id}:${field.id}`,
          matrixId: contract.id,
          code: 'MISSING_INDISPENSABLE_FIELD',
          severity: 'ERROR',
          message: `Campo indispensável '${field.id}' (${field.label}) não fornecido para instância completa de ${contract.id}.`,
        });
      }
    }
  }

  const hasErrors = issues.some((i) => i.severity === 'ERROR');
  const operationalStatus: OperationalStatus = hasErrors
    ? missingIndispensableSet.size > 0
      ? 'INSUFFICIENT'
      : 'FAIL'
    : 'PASS';

  const transversalCompletenessPct =
    cells.length === 0 ? 100 : Number(((transversalScoreSum / cells.length) * 100).toFixed(2));

  return {
    matrixId: contract.id,
    outputArtifact: contract.outputArtifact,
    contractVersion: MATRIX_CONTRACT_VERSION,
    valid: !hasErrors,
    operationalStatus,
    totalCells: cells.length,
    activeCells,
    blockedCells,
    missingIndispensableFields: Array.from(missingIndispensableSet),
    transversalCompletenessPct,
    issues,
    cells,
  };
}

/**
 * Validates institutional profile routing (MIS-01–MIS-16) and separation/non-fusion rules (§9.1, §18).
 * Fails closed on unknown profile IDs, invalid route IDs, unknown matrix IDs, or forbidden profile fusions (MIS-11 + MIS-12).
 */
export function validateProfileContract(params: {
  profileId: string;
  routeId?: string;
  targetMatrices?: string[];
  fusedWithProfileIds?: string[];
}): ProfileRoutingValidationResult {
  const blockers: string[] = [];
  const separationWarnings: string[] = [];

  if (!isValidProfileId(params.profileId)) {
    return {
      valid: false,
      profileId: params.profileId,
      resolvedProfile: null,
      effectiveRouteId: null,
      requiredMatrices: [],
      missingPrimaryMatrices: [],
      separationWarnings: [],
      blockers: [
        `Perfil institucional '${params.profileId}' inválido: apenas MIS-01–MIS-16 são reconhecidos (§18).`,
      ],
    };
  }

  const profile = PROFILE_TYPED_CONTRACTS[params.profileId];
  let effectiveRouteId: RouteId | null = profile.defaultRouteId;

  if (params.routeId !== undefined) {
    if (!isValidRouteId(params.routeId)) {
      blockers.push(`Rota metamatricial '${params.routeId}' inválida (permitidas: ${ROUTE_IDS.join(', ')}).`);
      effectiveRouteId = null;
    } else {
      effectiveRouteId = params.routeId;
    }
  }

  // Enforce explicit non-fusion rules (e.g., MIS-11 Economic cannot be fused with MIS-12 Budget/Cash)
  if (Array.isArray(params.fusedWithProfileIds) && profile.cannotFuseWithProfiles) {
    for (const otherId of params.fusedWithProfileIds) {
      if (isValidProfileId(otherId) && profile.cannotFuseWithProfiles.includes(otherId)) {
        blockers.push(
          `Violação de separação normativa (§9.1 / AX09): perfil ${profile.id} (${profile.name}) não pode ser fundido com ${otherId} (${PROFILE_TYPED_CONTRACTS[otherId].name}).`,
        );
      }
    }
  }

  const requiredMatrices: MatrixId[] = Array.from(
    new Set<MatrixId>([...profile.primaryMatrices, ...profile.transversalMatrices]),
  );

  let missingPrimaryMatrices: MatrixId[] = [];
  if (Array.isArray(params.targetMatrices)) {
    for (const m of params.targetMatrices) {
      if (!isValidMatrixId(m)) {
        blockers.push(
          `Matriz alvo '${m}' fora do catálogo fechado MI01–MI20 (§17: nenhuma 21ª matriz é admitida).`,
        );
      }
    }
    const targetSet = new Set(params.targetMatrices);
    missingPrimaryMatrices = profile.primaryMatrices.filter((m) => !targetSet.has(m));
    if (missingPrimaryMatrices.length > 0) {
      separationWarnings.push(
        `Matriz(es) primária(s) do perfil ${profile.id} ausente(s) no recorte alvo: ${missingPrimaryMatrices.join(', ')}.`,
      );
    }

    // Warn if MIS-11 mixes MI14/MI15 without explicit MIS-12 separation note
    if (profile.id === 'MIS-11' && (targetSet.has('MI14') || targetSet.has('MI15'))) {
      separationWarnings.push(
        'Atenção AX09 (§9.1): perfil econômico MIS-11 inclui matriz fiscal/caixa (MI14/MI15); manter avaliação econômica estritamente separada de dotação e caixa.',
      );
    }
  }

  return {
    valid: blockers.length === 0,
    profileId: profile.id,
    resolvedProfile: profile,
    effectiveRouteId,
    requiredMatrices,
    missingPrimaryMatrices,
    separationWarnings,
    blockers,
  };
}

/**
 * Full deterministic integrity audit of the 20 matrices (MI01–MI20) and 16 institutional profiles (MIS-01–MIS-16).
 */
export function auditCatalogIntegrity(): CatalogIntegrityAuditResult {
  const issues: string[] = [];

  const matrixIdsInCatalog = MATRICES_MI.map((m) => m.id);
  const bijectionMatricesOk =
    MATRICES_MI.length === 20 &&
    MATRIX_IDS.length === 20 &&
    MATRIX_IDS.every((id) => matrixIdsInCatalog.includes(id)) &&
    matrixIdsInCatalog.every(isValidMatrixId);
  if (!bijectionMatricesOk) {
    issues.push(`Bijeção MI01–MI20 violada (MATRICES_MI=${MATRICES_MI.length}, MATRIX_IDS=${MATRIX_IDS.length}).`);
  }

  const profileIdsInCatalog = PROFILES_MIS.map((p) => p.id);
  const bijectionProfilesOk =
    PROFILES_MIS.length === 16 &&
    PROFILE_IDS.length === 16 &&
    PROFILE_IDS.every((id) => profileIdsInCatalog.includes(id)) &&
    profileIdsInCatalog.every(isValidProfileId);
  if (!bijectionProfilesOk) {
    issues.push(`Bijeção MIS-01–MIS-16 violada (PROFILES_MIS=${PROFILES_MIS.length}, PROFILE_IDS=${PROFILE_IDS.length}).`);
  }

  const transversalMatrices = MATRICES_MI.filter((m) => m.transversal).map((m) => m.id).sort();
  const transversalOnlyMI01MI20 =
    transversalMatrices.length === 2 &&
    transversalMatrices[0] === 'MI01' &&
    transversalMatrices[1] === 'MI20';
  if (!transversalOnlyMI01MI20) {
    issues.push(`Matrizes transversais devem ser apenas MI01 e MI20 (encontrado: ${transversalMatrices.join(', ')}).`);
  }

  let allProfileMatricesValid = true;
  for (const p of PROFILES_MIS) {
    for (const m of p.matrices) {
      if (!isValidMatrixId(m)) {
        allProfileMatricesValid = false;
        issues.push(`Perfil ${p.id} referencia matriz inválida '${m}'.`);
      }
    }
  }

  let allMatrixProfilesValid = true;
  let allNeighborhoodsValid = true;
  for (const m of MATRICES_MI) {
    for (const p of m.profiles) {
      if (!isValidProfileId(p)) {
        allMatrixProfilesValid = false;
        issues.push(`Matriz ${m.id} referencia perfil inválido '${p}'.`);
      }
    }
    for (const nb of m.connectedMatrices) {
      if (!isValidMatrixId(nb)) {
        allNeighborhoodsValid = false;
        issues.push(`Matriz ${m.id} referencia vizinha inválida '${nb}'.`);
      }
    }
  }

  const mis11 = PROFILE_TYPED_CONTRACTS['MIS-11'];
  const mis12 = PROFILE_TYPED_CONTRACTS['MIS-12'];
  const nonFusionRulesPresent =
    Boolean(mis11.cannotFuseWithProfiles?.includes('MIS-12')) &&
    Boolean(mis12.cannotFuseWithProfiles?.includes('MIS-11'));
  if (!nonFusionRulesPresent) {
    issues.push('Regra de não-fusão entre MIS-11 (Econômica) e MIS-12 (Orçamentária/Caixa) ausente.');
  }

  return {
    valid: issues.length === 0,
    matrixCount: MATRICES_MI.length,
    profileCount: PROFILES_MIS.length,
    routeCount: ROUTES_METAMATRIX.length,
    bijectionMatricesOk,
    bijectionProfilesOk,
    transversalOnlyMI01MI20,
    allProfileMatricesValid,
    allMatrixProfilesValid,
    allNeighborhoodsValid,
    nonFusionRulesPresent,
    issues,
  };
}
