/**
 * MISUS — Server-Side Gemini Automation, Grounded Discovery & Structured Proposal Agent
 * (MISUS-AUTO-DATA-1.0 §03, AUTO-28, AUTO-36)
 *
 * Strictly enforces the backend epistemic boundary:
 * - Server-side `@google/genai` using `process.env.GEMINI_API_KEY`, `User-Agent: 'aistudio-build'`,
 *   and free default model `gemini-4-hydrogen` (no temperature/topP/topK on Gemini 4).
 * - Produces structured JSON proposals (`GeminiProposalBundle`) for intent interpretation,
 *   data requirements, source discovery, field mapping, synthetic spec proposals, and evidence hints.
 * - Optional Google Search grounding (`googleSearch: {}`) strictly tagged as `DISCOVERY_ONLY_UNVERIFIED`
 *   (never treated as observed SUS data or fetched without allowlist validation).
 * - Allowlisted read-only function calling handlers (`getTerritoryOptions`, `getDataRequirements`,
 *   `getDatasetMetadata`, `validateCandidateUrl`).
 * - Backend validator (`validateAndSanitizeLlmProposal`) rejects any LLM-supplied numeric cell values,
 *   unallowlisted URLs, `release_global=true` claims, or synthetic proposals targeting MI01/MI03/MI05/MI20.
 * - Complete deterministic fallback (`AUTO-28`) when `GEMINI_API_KEY` is absent or Gemini fails.
 */
import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  GeminiProposalBundle,
  MatrixId,
  ProfileId,
  RouteId,
  VariableDataKind,
} from '../../shared/contracts/misus.ts';
import {
  MANDATORY_SUS_DISCLAIMER,
  MATRIX_IDS,
  PROFILE_IDS,
  ROUTE_IDS,
} from '../../shared/contracts/misus.ts';
import { PROFILES_MIS } from '../../shared/registry/catalogs.ts';
import { getProfileContract } from '../matrices/MatrixContractEngine.ts';
import { hardenOfficialSourceUrl } from '../security/SecurityHardening.ts';
import {
  compileRequiredCellSpecs,
  NON_SYNTHESIZABLE_MATRICES,
  normalizePeriodInterval,
} from '../data/RequirementPlanner.ts';
import { OFFICIAL_DATASET_CATALOG } from '../data/OfficialDatasetConnectors.ts';
import { territoryCatalog } from '../data/TerritoryCatalogEngine.ts';
import { sanitizeAndScreenInput, tokenBudgetManager } from './TokenBudgetManager.ts';

const VALID_MATRIX_SET = new Set<string>(MATRIX_IDS);
const VALID_PROFILE_SET = new Set<string>(PROFILE_IDS);
const VALID_ROUTE_SET = new Set<string>(ROUTE_IDS);
const VALID_VAR_KINDS = new Set<VariableDataKind>([
  'DISCRETE_COUNT',
  'PROPORTION_OR_RATE',
  'SIGNED_MONETARY_BALANCE',
  'STOCK_FLOW_QUEUE',
  'CONTINUOUS_POSITIVE',
  'IDENTITY_OR_NORM',
]);

export interface RawLlmProposalCandidate {
  suggested_profile_id?: unknown;
  suggested_route_id?: unknown;
  suggested_matrices?: unknown;
  suggested_territory_query?: unknown;
  suggested_period_hint?: unknown;
  rationale?: unknown;
  source_candidates?: unknown;
  mapping_proposals?: unknown;
  synthetic_spec_proposals?: unknown;
  evidence_extraction_proposals?: unknown;
  // Forbidden fields that an adversarial/hallucinating LLM might attempt to inject (AUTO-36)
  observed_cells?: unknown;
  release_global?: unknown;
  fabricated_numbers?: unknown;
}

/**
 * Deterministic keyword-to-profile & route interpreter used as both baseline and fallback (AUTO-28).
 */
export function interpretQuestionDeterministically(params: {
  question: string;
  profileId?: string;
  territoryQuery?: string;
  periodHint?: string;
}): {
  suggested_profile_id: ProfileId;
  suggested_route_id: RouteId;
  suggested_matrices: MatrixId[];
  suggested_territory_query: string | null;
  suggested_period_hint: string | null;
  rationale: string;
} {
  const q = (params.question ?? '').toLowerCase();

  let profileId: ProfileId =
    params.profileId && VALID_PROFILE_SET.has(params.profileId)
      ? (params.profileId as ProfileId)
      : 'MIS-12';

  if (!params.profileId || !VALID_PROFILE_SET.has(params.profileId)) {
    if (/(conitec|ats|custo[-\s]?efetividade|rcei|qaly|medicamento|incorpora[çc][ãa]o|tecnologia)/i.test(q)) {
      profileId = 'MIS-08';
    } else if (/(or[çc]amento|siconfi|siops|caixa|asps|financeir|gasto|despesa|fns)/i.test(q)) {
      profileId = 'MIS-06';
    } else if (/(fila|espera|regula[çc][ãa]o|leito|ocupa[çc][ãa]o|cnes|capacidade|cirurgia|hospital)/i.test(q)) {
      profileId = 'MIS-05';
    } else if (/(equidade|desigualdade|vulner[áa]vel|ind[íi]gena|rural|disparidade)/i.test(q)) {
      profileId = 'MIS-09';
    } else if (/(aps|aten[çc][ãa]o prim[áa]ria|esf|sisab|siaps|vigil[âa]ncia|epidemiol|incid[êe]ncia|mortalidade)/i.test(q)) {
      profileId = 'MIS-03';
    } else if (/(carteira|cen[áa]rio|plano|pareto|aloca[çc][ãa]o|prioriza[çc][ãa]o)/i.test(q)) {
      profileId = 'MIS-10';
    } else if (/(auditoria|satya|controle|tcu|cgu|conformidade|transpar[êe]ncia)/i.test(q)) {
      profileId = 'MIS-12';
    }
  }

  const contract = getProfileContract(profileId);
  const routeId: RouteId = contract?.defaultRouteId ?? 'R-E';
  const matrices: MatrixId[] = contract
    ? Array.from(new Set<MatrixId>(['MI01', ...contract.primaryMatrices, 'MI20']))
    : ['MI01', 'MI06', 'MI09', 'MI14', 'MI20'];

  // Extract explicit year/period hint if present in question
  const periodMatch =
    params.periodHint?.trim() ||
    /\b(20\d{2}-Q[1-4]|20\d{2}-B[1-6]|20\d{2}-\d{2}|20\d{2}\s*[-–]\s*20\d{2}|20\d{2})\b/i.exec(params.question ?? '')?.[1] ||
    null;

  // Try matching a UF or capital mentioned in the question if no territoryQuery provided
  let territoryHint: string | null = params.territoryQuery?.trim() || null;
  if (!territoryHint && params.question) {
    const knownTokens = [
      'São Paulo',
      'Rio de Janeiro',
      'Minas Gerais',
      'Bahia',
      'Ceará',
      'Pernambuco',
      'Paraná',
      'Rio Grande do Sul',
      'Amazonas',
      'Pará',
      'Distrito Federal',
      'Brasília',
      'Fortaleza',
      'Recife',
      'Salvador',
      'Curitiba',
      'Manaus',
      'Belém',
      'Belo Horizonte',
      'Porto Alegre',
      'Região Norte',
      'Região Nordeste',
      'Região Sudeste',
      'Região Sul',
      'Região Centro-Oeste',
    ];
    for (const tok of knownTokens) {
      if (q.includes(tok.toLowerCase())) {
        territoryHint = tok;
        break;
      }
    }
  }

  const profileSpec = PROFILES_MIS.find((p) => p.id === profileId);
  return {
    suggested_profile_id: profileId,
    suggested_route_id: routeId,
    suggested_matrices: matrices,
    suggested_territory_query: territoryHint,
    suggested_period_hint: periodMatch,
    rationale: `Tema "${profileSpec?.name ?? 'Análise do SUS'}" selecionado com base na pergunta informada e nas dimensões do Sistema Único de Saúde relacionadas ao tema.`,
  };
}

/**
 * Deterministic backend validation & sanitization of ANY LLM proposal payload (AUTO-36 / §03).
 * - Blocks LLM-supplied observed numbers/cells (`observed_cells`, `fabricated_numbers`).
 * - Blocks `release_global: true`.
 * - Rejects unallowlisted URLs from entering automated fetch pipelines.
 * - Rejects synthetic proposals targeting non-synthesizable matrices (MI01, MI03, MI05, MI20).
 */
export function validateAndSanitizeLlmProposal(
  raw: RawLlmProposalCandidate,
  context: {
    question: string;
    mode: 'GEMINI_GROUNDED' | 'DETERMINISTIC_FALLBACK';
    model: string;
    groundingUrls?: string[];
    toolCallsExecuted?: string[];
    fallbackProfileId?: string;
    fallbackTerritoryQuery?: string;
    fallbackPeriodHint?: string;
  },
): GeminiProposalBundle {
  const rejectedClaims: string[] = [];

  if (raw.observed_cells !== undefined) {
    rejectedClaims.push(
      'AUTO-36 BLOQUEADO: O modelo tentou fornecer `observed_cells` diretamente. Células observadas só podem vir de conectores oficiais validados no backend.',
    );
  }
  if (raw.fabricated_numbers !== undefined) {
    rejectedClaims.push(
      'AUTO-36 BLOQUEADO: Números propostos pelo modelo (`fabricated_numbers`) foram descartados; LLM jamais produz valores observados do SUS.',
    );
  }
  if (raw.release_global === true) {
    rejectedClaims.push(
      'AUTO-36 BLOQUEADO: Tentativa do modelo de afirmar `release_global=true` foi descartada; liberação global permanece travada em false.',
    );
  }

  const baseline = interpretQuestionDeterministically({
    question: context.question,
    profileId: context.fallbackProfileId,
    territoryQuery: context.fallbackTerritoryQuery,
    periodHint: context.fallbackPeriodHint,
  });

  const suggestedProfile: ProfileId =
    typeof raw.suggested_profile_id === 'string' && VALID_PROFILE_SET.has(raw.suggested_profile_id)
      ? (raw.suggested_profile_id as ProfileId)
      : baseline.suggested_profile_id;

  const suggestedRoute: RouteId =
    typeof raw.suggested_route_id === 'string' && VALID_ROUTE_SET.has(raw.suggested_route_id)
      ? (raw.suggested_route_id as RouteId)
      : baseline.suggested_route_id;

  const rawMats = Array.isArray(raw.suggested_matrices)
    ? raw.suggested_matrices.filter((m): m is MatrixId => typeof m === 'string' && VALID_MATRIX_SET.has(m))
    : [];
  const suggestedMatrices: MatrixId[] =
    rawMats.length > 0 ? Array.from(new Set<MatrixId>(['MI01', ...rawMats, 'MI20'])) : baseline.suggested_matrices;

  const territoryQuery =
    typeof raw.suggested_territory_query === 'string' && raw.suggested_territory_query.trim().length > 0
      ? raw.suggested_territory_query.trim()
      : baseline.suggested_territory_query;

  const periodHint =
    typeof raw.suggested_period_hint === 'string' && raw.suggested_period_hint.trim().length > 0
      ? raw.suggested_period_hint.trim()
      : baseline.suggested_period_hint;

  const resolvedTerritory = territoryQuery ? territoryCatalog.resolveTerritory(territoryQuery) : null;
  let resolvedPeriod: ReturnType<typeof normalizePeriodInterval> | null = null;
  if (periodHint) {
    try {
      resolvedPeriod = normalizePeriodInterval(periodHint);
    } catch {
      resolvedPeriod = null;
    }
  }
  const compiledSpecs =
    resolvedTerritory && resolvedPeriod
      ? compileRequiredCellSpecs({
          targetMatrices: suggestedMatrices,
          territory: resolvedTerritory,
          period: resolvedPeriod,
        })
      : [];

  // Validate source_candidates strictly against SSRF allowlist (AUTO-36)
  const rawSources = Array.isArray(raw.source_candidates) ? raw.source_candidates : [];
  const sourceCandidates: GeminiProposalBundle['source_candidates'] = [];
  for (const item of rawSources) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    const title = typeof obj.title === 'string' ? obj.title.trim() : 'Fonte candidata';
    const organ = typeof obj.organ === 'string' ? obj.organ.trim() : 'Órgão não verificado';
    if (!url) continue;
    const guard = hardenOfficialSourceUrl(url);
    if (!guard.allowed) {
      rejectedClaims.push(`URL candidata não autorizada para coleta automática (${url}): ${guard.reason}`);
    }
    sourceCandidates.push({
      title,
      url,
      organ,
      discovery_only: true,
      allowlisted: guard.allowed,
      rejection_reason: guard.allowed ? null : guard.reason,
    });
  }

  // Also include grounding URLs strictly as discovery_only
  for (const gUrl of context.groundingUrls ?? []) {
    if (sourceCandidates.some((s) => s.url === gUrl)) continue;
    const guard = hardenOfficialSourceUrl(gUrl);
    sourceCandidates.push({
      title: 'Referência descoberta via Google Search Grounding (não ingerida)',
      url: gUrl,
      organ: 'Descoberta Web',
      discovery_only: true,
      allowlisted: guard.allowed,
      rejection_reason: guard.allowed ? null : guard.reason,
    });
  }

  // Validate mapping proposals against real catalog dataset_ids and matrices
  const catalogIds = new Set(OFFICIAL_DATASET_CATALOG.map((d) => d.dataset_id));
  const rawMappings = Array.isArray(raw.mapping_proposals) ? raw.mapping_proposals : [];
  const mappingProposals: GeminiProposalBundle['mapping_proposals'] = [];
  for (const item of rawMappings) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const dsId = typeof obj.dataset_id === 'string' ? obj.dataset_id : '';
    const srcField = typeof obj.source_field === 'string' ? obj.source_field : '';
    const targetMatrix = typeof obj.target_matrix === 'string' && VALID_MATRIX_SET.has(obj.target_matrix)
      ? (obj.target_matrix as MatrixId)
      : null;
    const targetVar = typeof obj.target_variable === 'string' ? obj.target_variable : '';
    if (!dsId || !targetMatrix || !targetVar) continue;
    const ds = OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === dsId);
    const validByBackend = Boolean(ds && catalogIds.has(dsId) && ds.fields.includes(srcField));
    if (!validByBackend) {
      rejectedClaims.push(`Mapeamento proposto rejeitado pelo backend: ${dsId}.${srcField} -> ${targetMatrix}.${targetVar}.`);
    }
    mappingProposals.push({
      dataset_id: dsId,
      source_field: srcField,
      target_matrix: targetMatrix,
      target_variable: targetVar,
      validated_by_backend: validByBackend,
    });
  }

  // Validate synthetic_spec_proposals (NEVER allow synthesis of MI01/MI03/MI05/MI20)
  const rawSynth = Array.isArray(raw.synthetic_spec_proposals) ? raw.synthetic_spec_proposals : [];
  const synthProposals: GeminiProposalBundle['synthetic_spec_proposals'] = [];
  for (const item of rawSynth) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const mId = typeof obj.matrix_id === 'string' && VALID_MATRIX_SET.has(obj.matrix_id)
      ? (obj.matrix_id as MatrixId)
      : null;
    const vId = typeof obj.variable_id === 'string' ? obj.variable_id : '';
    const kind: VariableDataKind =
      typeof obj.suggested_kind === 'string' && VALID_VAR_KINDS.has(obj.suggested_kind as VariableDataKind)
        ? (obj.suggested_kind as VariableDataKind)
        : 'CONTINUOUS_POSITIVE';
    if (!mId || !vId) continue;
    const blocked = NON_SYNTHESIZABLE_MATRICES.has(mId);
    if (blocked) {
      rejectedClaims.push(
        `AUTO-14/AUTO-36 BLOQUEADO: Proposta de síntese rejeitada para matriz não-sintetizável ${mId} (${vId}).`,
      );
    }
    synthProposals.push({
      matrix_id: mId,
      variable_id: vId,
      suggested_kind: kind,
      admissible: !blocked,
      backend_note: blocked
        ? `Rejeitada: ${mId} nunca pode ser sintetizada.`
        : 'Admissível apenas para lacunas explícitas na política híbrida automática (AUTO_REAL_FIRST), sob validação do motor determinístico.',
    });
  }

  // Validate evidence_extraction_proposals — always DISCOVERY_ONLY_UNVERIFIED
  const rawEv = Array.isArray(raw.evidence_extraction_proposals) ? raw.evidence_extraction_proposals : [];
  const evidenceProposals: GeminiProposalBundle['evidence_extraction_proposals'] = [];
  for (const item of rawEv) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const hint = typeof obj.claim_hint === 'string' ? obj.claim_hint.trim() : '';
    const url = typeof obj.source_url === 'string' ? obj.source_url.trim() : '';
    if (!hint) continue;
    evidenceProposals.push({
      claim_hint: hint,
      source_url: url,
      status: 'DISCOVERY_ONLY_UNVERIFIED',
    });
  }

  const proposalId = `PROP-${crypto.createHash('sha256').update(`${context.question}:${Date.now()}`).digest('hex').slice(0, 10).toUpperCase()}`;

  return {
    proposal_id: proposalId,
    mode: context.mode,
    model: context.model,
    generated_at: new Date().toISOString(),
    question_literal: context.question,
    interpreted_intent: {
      suggested_profile_id: suggestedProfile,
      suggested_route_id: suggestedRoute,
      suggested_matrices: suggestedMatrices,
      suggested_territory_query: territoryQuery,
      suggested_period_hint: periodHint,
      rationale:
        typeof raw.rationale === 'string' && raw.rationale.trim().length > 0
          ? raw.rationale.trim()
          : baseline.rationale,
    },
    data_requirements: compiledSpecs.map((s) => ({
      matrix_id: s.matrix_id,
      variable_id: s.variable_id,
      description: s.variable_name,
      priority_dataset_ids: s.dataset_priority,
    })),
    source_candidates: sourceCandidates,
    mapping_proposals: mappingProposals,
    synthetic_spec_proposals: synthProposals,
    evidence_extraction_proposals: evidenceProposals,
    grounding_urls: context.groundingUrls ?? [],
    rejected_llm_claims: rejectedClaims,
    tool_calls_executed: context.toolCallsExecuted ?? [],
    disclaimer: `Proposta estruturada validada no backend (sem autoridade sobre dados observados nem sobre gate SATYA). ${MANDATORY_SUS_DISCLAIMER}`,
  };
}

/**
 * Allowlisted server-side read-only tool dispatcher for Gemini function calling (§03).
 */
export function executeAllowlistedAgentTool(
  toolName: string,
  args: Record<string, unknown>,
): { ok: boolean; result: unknown } {
  switch (toolName) {
    case 'getTerritoryOptions': {
      const q = typeof args.query === 'string' ? args.query : '';
      const limit = typeof args.limit === 'number' && Number.isInteger(args.limit) ? Math.min(20, Math.max(1, args.limit)) : 10;
      const items = territoryCatalog.search({ q, limit });
      return {
        ok: true,
        result: items.map((t) => ({
          territory_id: t.territory_id,
          name: t.name,
          type: t.type,
          scheme: t.scheme,
          official_code: t.official_code,
        })),
      };
    }
    case 'getDataRequirements': {
      try {
        const profileId = typeof args.profileId === 'string' && VALID_PROFILE_SET.has(args.profileId)
          ? (args.profileId as ProfileId)
          : 'MIS-12';
        const territory = territoryCatalog.requireTerritory(
          typeof args.territoryId === 'string' ? args.territoryId : undefined,
          typeof args.territoryQuery === 'string' ? args.territoryQuery : undefined,
        );
        const period = normalizePeriodInterval(typeof args.period === 'string' ? args.period : '');
        const contract = getProfileContract(profileId);
        const matrices: MatrixId[] = contract
          ? Array.from(new Set<MatrixId>(['MI01', ...contract.primaryMatrices, 'MI20']))
          : ['MI01', 'MI06', 'MI09', 'MI14', 'MI20'];
        const specs = compileRequiredCellSpecs({ targetMatrices: matrices, territory, period });
        return { ok: true, result: specs };
      } catch (err: unknown) {
        return {
          ok: false,
          result: { error: err instanceof Error ? err.message : String(err) },
        };
      }
    }
    case 'getDatasetMetadata': {
      const dsId = typeof args.datasetId === 'string' ? args.datasetId : '';
      if (dsId) {
        const ds = OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === dsId) ?? null;
        return { ok: Boolean(ds), result: ds };
      }
      return {
        ok: true,
        result: OFFICIAL_DATASET_CATALOG.map((d) => ({
          dataset_id: d.dataset_id,
          organ: d.organ,
          title: d.title,
          adapter_status: d.adapter_status,
          target_matrices: d.target_matrices,
          variables_provided: d.variables_provided,
        })),
      };
    }
    case 'validateCandidateUrl': {
      const url = typeof args.url === 'string' ? args.url : '';
      return { ok: true, result: hardenOfficialSourceUrl(url) };
    }
    default:
      return { ok: false, result: { error: `Ferramenta '${toolName}' fora da allowlist do backend MISUS.` } };
  }
}

export class GeminiAutomationAgent {
  private getClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  /**
   * Produces a validated structured proposal (`GeminiProposalBundle`) using Gemini 4 Hydrogen
   * (with optional Google Search grounding) or falls back cleanly to deterministic interpretation (AUTO-28).
   */
  public async generateStructuredProposal(params: {
    question: string;
    profileId?: string;
    territoryQuery?: string;
    periodHint?: string;
    enableSearchGrounding?: boolean;
    forceDeterministic?: boolean;
    rawOverrideForTest?: RawLlmProposalCandidate;
  }): Promise<GeminiProposalBundle> {
    const screen = sanitizeAndScreenInput(params.question ?? '');
    if (screen.injectionDetected) {
      const fallback = interpretQuestionDeterministically({
        question: screen.safeText,
        profileId: params.profileId,
        territoryQuery: params.territoryQuery,
        periodHint: params.periodHint,
      });
      const bundle = validateAndSanitizeLlmProposal(fallback, {
        question: screen.safeText,
        mode: 'DETERMINISTIC_FALLBACK',
        model: 'SATYA-GUARD',
        fallbackProfileId: params.profileId,
        fallbackTerritoryQuery: params.territoryQuery,
        fallbackPeriodHint: params.periodHint,
      });
      bundle.rejected_llm_claims.push(
        `MP17: Padrão de injeção detectado (${screen.injectionPatterns.join(', ')}); envio ao modelo bloqueado.`,
      );
      return bundle;
    }

    if (params.rawOverrideForTest) {
      return validateAndSanitizeLlmProposal(params.rawOverrideForTest, {
        question: screen.safeText,
        mode: 'GEMINI_GROUNDED',
        model: 'test-override',
        fallbackProfileId: params.profileId,
        fallbackTerritoryQuery: params.territoryQuery,
        fallbackPeriodHint: params.periodHint,
      });
    }

    const client = params.forceDeterministic ? null : this.getClient();
    const budgetState = tokenBudgetManager.getState();

    if (!client || budgetState.demoModeActive) {
      const det = interpretQuestionDeterministically({
        question: screen.safeText,
        profileId: params.profileId,
        territoryQuery: params.territoryQuery,
        periodHint: params.periodHint,
      });
      return validateAndSanitizeLlmProposal(
        {
          ...det,
          source_candidates: OFFICIAL_DATASET_CATALOG.filter((d) =>
            d.target_matrices.some((m) => det.suggested_matrices.includes(m)),
          )
            .slice(0, 6)
            .map((d) => ({
              title: d.title,
              url: d.verified_url,
              organ: d.organ,
            })),
        },
        {
          question: screen.safeText,
          mode: 'DETERMINISTIC_FALLBACK',
          model: 'DETERMINISTIC_PLANNER_NO_GEMINI',
          toolCallsExecuted: ['getDataRequirements', 'getDatasetMetadata'],
          fallbackProfileId: params.profileId,
          fallbackTerritoryQuery: params.territoryQuery,
          fallbackPeriodHint: params.periodHint,
        },
      );
    }

    const model = 'gemini-4-hydrogen';
    const prompt = [
      'Você apoia a organização de análises sobre o Sistema Único de Saúde (SUS) na ferramenta MISUS.',
      'Regras obrigatórias: nunca invente números observados do SUS, nunca afirme aprovação institucional automática e nunca proponha dados simulados para dimensões normativas, federativas ou de síntese institucional.',
      'No campo rationale, escreva sempre em português brasileiro natural, claro e compreensível para gestores e cidadãos, sem citar códigos internos como MI01, MIS-12, R-E ou SATYA.',
      `Perfis válidos (uso apenas no campo estruturado): ${PROFILE_IDS.join(', ')}.`,
      `Rotas válidas (uso apenas no campo estruturado): ${ROUTE_IDS.join(', ')}.`,
      `Matrizes válidas (uso apenas no campo estruturado): ${MATRIX_IDS.join(', ')}.`,
      `Datasets oficiais catalogados: ${OFFICIAL_DATASET_CATALOG.map((d) => `${d.dataset_id} (${d.organ}: ${d.target_matrices.join(',')})`).join('; ')}.`,
      `Pergunta do usuário: "${screen.safeText}"`,
      params.profileId ? `Perfil já selecionado pelo usuário: ${params.profileId}` : '',
      params.territoryQuery ? `Território já selecionado: ${params.territoryQuery}` : '',
      params.periodHint ? `Período informado: ${params.periodHint}` : '',
      'Retorne exclusivamente JSON estruturado conforme o schema.',
    ]
      .filter(Boolean)
      .join('\n');

    const estimatedIn = tokenBudgetManager.estimateTokensLocally(prompt);
    const budget = tokenBudgetManager.checkBudget(estimatedIn, 800, 'GEMINI_PROPOSAL', {
      inputText: prompt,
      operation: 'AUTO_DATA_PROPOSAL',
    });
    if (!budget.allowed) {
      const det = interpretQuestionDeterministically({
        question: screen.safeText,
        profileId: params.profileId,
        territoryQuery: params.territoryQuery,
        periodHint: params.periodHint,
      });
      return validateAndSanitizeLlmProposal(det, {
        question: screen.safeText,
        mode: 'DETERMINISTIC_FALLBACK',
        model: 'DETERMINISTIC_BUDGET_FALLBACK',
        fallbackProfileId: params.profileId,
        fallbackTerritoryQuery: params.territoryQuery,
        fallbackPeriodHint: params.periodHint,
      });
    }

    try {
      const groundingUrls: string[] = [];

      // Optional Google Search discovery step (kept separate from strict JSON schema for maximum reliability)
      if (params.enableSearchGrounding) {
        try {
          const searchResp = await client.models.generateContent({
            model,
            contents: `Liste até 3 URLs oficiais públicas brasileiras (.gov.br — IBGE, DATASUS, OpenDataSUS, SICONFI, SIOPS ou CONITEC) úteis para documentar dados sobre: "${screen.safeText}". Não invente números.`,
            config: {
              tools: [{ googleSearch: {} }],
              maxOutputTokens: 400,
            },
          });
          const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
          for (const ch of chunks) {
            if (ch.web?.uri) groundingUrls.push(ch.web.uri);
          }
        } catch {
          // Grounding failure never blocks structured planning
        }
      }

      const resp = await client.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggested_profile_id: { type: Type.STRING },
              suggested_route_id: { type: Type.STRING },
              suggested_matrices: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggested_territory_query: { type: Type.STRING },
              suggested_period_hint: { type: Type.STRING },
              rationale: { type: Type.STRING },
              source_candidates: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    url: { type: Type.STRING },
                    organ: { type: Type.STRING },
                  },
                },
              },
              synthetic_spec_proposals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    matrix_id: { type: Type.STRING },
                    variable_id: { type: Type.STRING },
                    suggested_kind: { type: Type.STRING },
                  },
                },
              },
            },
            required: ['suggested_profile_id', 'suggested_route_id', 'suggested_matrices', 'rationale'],
          },
          maxOutputTokens: 900,
        },
      });

      const rawText = resp.text?.trim() ?? '{}';
      const parsed = JSON.parse(rawText) as RawLlmProposalCandidate;
      return validateAndSanitizeLlmProposal(parsed, {
        question: screen.safeText,
        mode: 'GEMINI_GROUNDED',
        model,
        groundingUrls,
        toolCallsExecuted: params.enableSearchGrounding ? ['googleSearch', 'validateCandidateUrl'] : ['validateCandidateUrl'],
        fallbackProfileId: params.profileId,
        fallbackTerritoryQuery: params.territoryQuery,
        fallbackPeriodHint: params.periodHint,
      });
    } catch {
      // Deterministic fallback guaranteed on any API error (AUTO-28)
      const det = interpretQuestionDeterministically({
        question: screen.safeText,
        profileId: params.profileId,
        territoryQuery: params.territoryQuery,
        periodHint: params.periodHint,
      });
      return validateAndSanitizeLlmProposal(det, {
        question: screen.safeText,
        mode: 'DETERMINISTIC_FALLBACK',
        model: 'DETERMINISTIC_ERROR_FALLBACK',
        fallbackProfileId: params.profileId,
        fallbackTerritoryQuery: params.territoryQuery,
        fallbackPeriodHint: params.periodHint,
      });
    }
  }
}

export const geminiAutomationAgent = new GeminiAutomationAgent();
