/**
 * MISUS — Camada de Linguagem Natural em Português do Brasil (§05–§15, §22)
 *
 * Responsabilidade exclusiva de apresentação e comunicação humana:
 * traduz estados epistêmicos, origens de dados, temas, dimensões de análise,
 * períodos, indicadores e alertas para português claro voltado à realidade do SUS,
 * SEM alterar identificadores internos, fórmulas, taxonomias fechadas ou contratos.
 */
import type {
  DataNature,
  EpistemicState,
  ExecutionMode,
  MatrixId,
  OrchestrationPolicy,
  ProfileId,
  TerritoryType,
} from '../../shared/contracts/misus.ts';

export type AuditAxisCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L';

/* ========================= §06 — ESTADOS EPISTÊMICOS E NATUREZA DOS DADOS ========================= */

export const EPISTEMIC_STATE_HUMAN: Record<
  EpistemicState,
  { short: string; full: string; symbol: string; tone: 'emerald' | 'blue' | 'amber' | 'slate' | 'rose' }
> = {
  OBSERVADO: {
    short: 'Observado em fonte oficial',
    full: 'Informação observada diretamente em fonte oficial',
    symbol: '●',
    tone: 'emerald',
  },
  CALCULADO: {
    short: 'Calculado a partir de dados disponíveis',
    full: 'Valor calculado a partir de informações disponíveis',
    symbol: '◆',
    tone: 'blue',
  },
  ESTIMADO: {
    short: 'Estimado por método estatístico',
    full: 'Valor estimado a partir de método estatístico ou de preenchimento',
    symbol: '▲',
    tone: 'amber',
  },
  'NÃO_VERIFICADO': {
    short: 'Não verificado',
    full: 'Informação não verificada',
    symbol: '○',
    tone: 'slate',
  },
  CONFLITANTE: {
    short: 'Divergência entre fontes',
    full: 'Informações divergentes entre fontes',
    symbol: '✕',
    tone: 'rose',
  },
  INSUFICIENTE: {
    short: 'Informações insuficientes',
    full: 'Informações insuficientes para conclusão',
    symbol: '◌',
    tone: 'slate',
  },
};

export const DATA_NATURE_HUMAN: Record<
  DataNature,
  {
    short: string;
    full: string;
    symbol: string;
    tone: 'emerald' | 'amber' | 'sky' | 'rose';
    notice: string;
  }
> = {
  REAL: {
    short: 'Informações reais de fontes oficiais',
    full: 'Informações reais obtidas de fontes oficiais',
    symbol: '●',
    tone: 'emerald',
    notice: 'Resultados construídos a partir de informações obtidas em fontes oficiais públicas.',
  },
  'SINTÉTICO': {
    short: 'Informações simuladas (uso demonstrativo)',
    full: 'Informações simuladas exclusivamente para fins demonstrativos ou analíticos',
    symbol: '◈',
    tone: 'amber',
    notice:
      'Atenção: esta análise utiliza informações simuladas para fins demonstrativos e não representa registros reais do SUS.',
  },
  'HÍBRIDO': {
    short: 'Informações oficiais e simuladas',
    full: 'Combinação de informações reais e informações simuladas ou estimadas',
    symbol: '◐',
    tone: 'sky',
    notice:
      'Esta análise combina informações obtidas de fontes oficiais com valores estimados ou simulados para preencher lacunas claramente identificadas.',
  },
  IMPUTADO: {
    short: 'Informações estimadas para lacunas',
    full: 'Informações estimadas para preencher lacunas nos dados',
    symbol: '▲',
    tone: 'rose',
    notice:
      'Esta análise contém valores estimados por método estatístico para preencher lacunas de informação, com incerteza sinalizada.',
  },
};

export function formatEpistemicStateHuman(state: EpistemicState | string): string {
  return EPISTEMIC_STATE_HUMAN[state as EpistemicState]?.full ?? 'Informação não verificada';
}

export function formatEpistemicStateShort(state: EpistemicState | string): string {
  return EPISTEMIC_STATE_HUMAN[state as EpistemicState]?.short ?? 'Não verificado';
}

export function formatDataNatureHuman(nature: DataNature | string): string {
  return DATA_NATURE_HUMAN[nature as DataNature]?.full ?? 'Origem das informações não informada';
}

export function formatDataNatureShort(nature: DataNature | string): string {
  return DATA_NATURE_HUMAN[nature as DataNature]?.short ?? 'Origem não definida';
}

export function formatDataNatureNotice(nature: DataNature | string): string {
  return (
    DATA_NATURE_HUMAN[nature as DataNature]?.notice ??
    'Os resultados apresentados destinam-se ao apoio analítico e exigem verificação humana antes de qualquer uso decisório.'
  );
}

/* ========================= TEMAS E DIMENSÕES EM PORTUGUÊS NATURAL ========================= */

export const MATRIX_HUMAN_NAMES: Record<MatrixId, string> = {
  MI01: 'Base jurídica e constitucional do SUS',
  MI02: 'Estrutura organizativa e governança',
  MI03: 'Comissões intergestores e pactuação federativa',
  MI04: 'Políticas de saúde e programas prioritários',
  MI05: 'Participação e controle social',
  MI06: 'Situação epidemiológica e saúde da população',
  MI07: 'Condições de vida e determinantes sociais',
  MI08: 'Rede física de serviços e infraestrutura',
  MI09: 'Profissionais e força de trabalho em saúde',
  MI10: 'Insumos, medicamentos e tecnologias',
  MI11: 'Sistemas de informação e registros em saúde',
  MI12: 'Atenção primária e acesso inicial',
  MI13: 'Atenção especializada, internações e filas',
  MI14: 'Orçamento, transferências e execução financeira',
  MI15: 'Gestão contábil, prestação de contas e conformidade',
  MI16: 'Avaliação de resultados e desempenho do sistema',
  MI17: 'Cooperação técnica, pesquisa e inovação',
  MI18: 'Riscos, emergências e vulnerabilidades sanitárias',
  MI19: 'Comunicação pública e transparência',
  MI20: 'Síntese institucional e visão integrada',
};

export function formatMatrixNameHuman(matrixId: MatrixId | string, fallbackName?: string): string {
  if (matrixId in MATRIX_HUMAN_NAMES) {
    return MATRIX_HUMAN_NAMES[matrixId as MatrixId];
  }
  return fallbackName ? cleanInternalCodes(fallbackName) : 'Dimensão de análise';
}

export const PROFILE_HUMAN_NAMES: Record<ProfileId, { title: string; subtitle: string }> = {
  'MIS-01': {
    title: 'Avaliação de políticas e programas de saúde',
    subtitle: 'Verifica a estrutura, cobertura e resultados das políticas públicas do SUS.',
  },
  'MIS-02': {
    title: 'Desigualdades regionais em saúde',
    subtitle: 'Compara condições de saúde, acesso e infraestrutura entre territórios.',
  },
  'MIS-03': {
    title: 'Financiamento e aplicação de recursos no SUS',
    subtitle: 'Analisa receitas, despesas em saúde, repasses federativos e cumprimento do piso constitucional.',
  },
  'MIS-04': {
    title: 'Capacidade da rede de serviços e leitos',
    subtitle: 'Examina estabelecimentos, leitos, equipamentos e cobertura de atendimento.',
  },
  'MIS-05': {
    title: 'Força de trabalho e profissionais de saúde',
    subtitle: 'Avalia disponibilidade, distribuição e suficiência das equipes de saúde.',
  },
  'MIS-06': {
    title: 'Atenção primária à saúde',
    subtitle: 'Acompanha a porta de entrada do SUS, equipes de saúde da família e cobertura populacional.',
  },
  'MIS-07': {
    title: 'Atenção especializada, exames e filas de espera',
    subtitle: 'Investiga tempos de espera, demanda reprimida e capacidade de média e alta complexidade.',
  },
  'MIS-08': {
    title: 'Situação epidemiológica e doenças prioritárias',
    subtitle: 'Reúne indicadores de mortalidade, internações e vigilância em saúde.',
  },
  'MIS-09': {
    title: 'Acesso a medicamentos e tecnologias em saúde',
    subtitle: 'Analisa disponibilidade de insumos, incorporação tecnológica e assistência farmacêutica.',
  },
  'MIS-10': {
    title: 'Governança federativa e pactuação no SUS',
    subtitle: 'Examina responsabilidades entre União, estados e municípios e espaços de decisão conjunta.',
  },
  'MIS-11': {
    title: 'Participação social e transparência',
    subtitle: 'Avalia conselhos de saúde, controle social e acesso público às informações.',
  },
  'MIS-12': {
    title: 'Diagnóstico integrado do SUS no território',
    subtitle: 'Reúne visão abrangente de saúde da população, rede assistencial, financiamento e alternativas de ação.',
  },
  'MIS-13': {
    title: 'Preparação para emergências e riscos sanitários',
    subtitle: 'Avalia capacidade de resposta a surtos, desastres e sobrecargas assistenciais.',
  },
  'MIS-14': {
    title: 'Qualidade das informações e registros de saúde',
    subtitle: 'Verifica cobertura, atualização e consistência das bases públicas de informação.',
  },
  'MIS-15': {
    title: 'Prestação de contas e conformidade na gestão',
    subtitle: 'Analisa transparência fiscal, relatórios de gestão e cumprimento de normas públicas.',
  },
  'MIS-16': {
    title: 'Comparação de alternativas e planejamento estratégico',
    subtitle: 'Compara caminhos possíveis de atuação considerando benefícios, riscos e limites legais.',
  },
};

export function formatProfileNameHuman(profileId: ProfileId | string, fallbackTitle?: string): string {
  if (profileId in PROFILE_HUMAN_NAMES) {
    return PROFILE_HUMAN_NAMES[profileId as ProfileId].title;
  }
  return fallbackTitle ? cleanInternalCodes(fallbackTitle) : 'Análise do SUS';
}

export function formatProfileSubtitleHuman(profileId: ProfileId | string, fallback?: string): string {
  if (profileId in PROFILE_HUMAN_NAMES) {
    return PROFILE_HUMAN_NAMES[profileId as ProfileId].subtitle;
  }
  return fallback ? cleanInternalCodes(fallback) : 'Análise estruturada de informações sobre o Sistema Único de Saúde.';
}

/* ========================= POLÍTICAS DE DADOS E MODOS ========================= */

export const MANDATORY_HYBRID_POLICY_LABEL =
  'Modo híbrido automático — informações oficiais priorizadas; informações simuladas complementam somente as lacunas admissíveis.';

export const ORCHESTRATION_POLICY_HUMAN: Record<
  OrchestrationPolicy,
  { label: string; description: string }
> = {
  AUTO_REAL_FIRST: {
    label: MANDATORY_HYBRID_POLICY_LABEL,
    description:
      'Prioriza informações públicas oficiais válidas para cada chave; onde houver lacuna com método interno admissível, complementa com simulação claramente rotulada e preserva como lacuna explícita os itens não sintetizáveis.',
  },
  STRICT_REAL: {
    label: 'Registro histórico: somente informações reais de fontes oficiais',
    description:
      'Política histórica anterior ao modo híbrido obrigatório. Novas análises utilizam automaticamente o modo híbrido.',
  },
  HYBRID_AUTHORIZED: {
    label: MANDATORY_HYBRID_POLICY_LABEL,
    description:
      'Utiliza dados oficiais onde existirem e preenche lacunas admissíveis com valores simulados claramente separados dos dados reais.',
  },
  SYNTHETIC_ISOLATED: {
    label: 'Registro histórico: análise demonstrativa com informações simuladas',
    description:
      'Política histórica anterior ao modo híbrido obrigatório. Novas análises utilizam automaticamente o modo híbrido.',
  },
};

export function formatOrchestrationPolicyHuman(policy?: OrchestrationPolicy | string): string {
  if (policy === 'AUTO_REAL_FIRST' || policy === 'HYBRID_AUTHORIZED' || !policy) {
    return MANDATORY_HYBRID_POLICY_LABEL;
  }
  if (policy in ORCHESTRATION_POLICY_HUMAN) {
    return ORCHESTRATION_POLICY_HUMAN[policy as OrchestrationPolicy].label;
  }
  return MANDATORY_HYBRID_POLICY_LABEL;
}

export function formatExecutionModeHuman(mode: ExecutionMode | string): string {
  switch (mode) {
    case 'REAL':
    case 'REAL_STRICT':
      return 'Somente informações reais de fontes oficiais';
    case 'HÍBRIDO':
    case 'HIBRIDO_AUTORIZADO':
      return MANDATORY_HYBRID_POLICY_LABEL;
    case 'SINTÉTICO':
    case 'SINTETICO_ISOLADO':
      return 'Análise demonstrativa com informações simuladas';
    default:
      return MANDATORY_HYBRID_POLICY_LABEL;
  }
}

/* ========================= TERRITÓRIOS, PERÍODOS E FONTES ========================= */

export function formatTerritoryTypeHuman(type: TerritoryType | string, uf?: string): string {
  switch (type) {
    case 'BRASIL':
      return 'País';
    case 'GRANDE_REGIAO':
      return 'Grande Região';
    case 'UF':
      return uf ? `Estado (${uf})` : 'Estado';
    case 'DISTRITO_FEDERAL':
      return 'Distrito Federal';
    case 'MUNICIPIO':
      return uf ? `Município (${uf})` : 'Município';
    case 'MACRORREGIAO_SAUDE':
      return uf ? `Macrorregião de Saúde (${uf})` : 'Macrorregião de Saúde';
    case 'REGIAO_SAUDE':
      return uf ? `Região de Saúde (${uf})` : 'Região de Saúde';
    case 'REGIAO_INTERMEDIARIA':
      return uf ? `Região Intermediária (${uf})` : 'Região Intermediária';
    case 'REGIAO_IMEDIATA':
      return uf ? `Região Imediata (${uf})` : 'Região Imediata';
    default:
      return 'Território';
  }
}

export function formatPeriodHuman(period: string | undefined | null): string {
  if (!period || !period.trim()) return 'Período mais recente disponível';
  const trimmed = period.trim();
  if (trimmed === 'LATEST_OFFICIAL') return 'Último período oficial disponível';
  const quarter = trimmed.match(/^(\d{4})-Q([1-4])$/i);
  if (quarter) return `${quarter[2]}º trimestre de ${quarter[1]}`;
  const bimester = trimmed.match(/^(\d{4})-B([1-6])$/i);
  if (bimester) return `${bimester[2]}º bimestre de ${bimester[1]}`;
  const month = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (month) {
    const months = [
      'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
      'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
    ];
    const idx = Number(month[2]) - 1;
    if (idx >= 0 && idx < 12) return `${months[idx]} de ${month[1]}`;
  }
  const range = trimmed.match(/^(\d{4})\s*-\s*(\d{4})$/);
  if (range) return `de ${range[1]} a ${range[2]}`;
  return trimmed;
}

export function formatAdapterStatusHuman(status: string): {
  label: string;
  tone: 'emerald' | 'amber' | 'slate';
} {
  switch (status) {
    case 'IMPLEMENTADO_LIVE':
      return { label: 'Consulta direta disponível', tone: 'emerald' };
    case 'CATALOGADO_PORTAL':
      return { label: 'Disponível em portal público oficial', tone: 'amber' };
    case 'REQUER_CREDENCIAL_INSTITUCIONAL':
    case 'RESTRITO_NAO_PACTUADO':
      return { label: 'Acesso institucional restrito', tone: 'slate' };
    default:
      return { label: 'Fonte oficial catalogada', tone: 'slate' };
  }
}

export function formatPeriodicityHuman(periodicity?: string | null): string {
  if (!periodicity) return 'Conforme publicação oficial';
  const map: Record<string, string> = {
    CONTINUOUS: 'Contínua',
    MONTHLY: 'Mensal',
    BIMONTHLY: 'Bimestral',
    QUARTERLY: 'Trimestral',
    ANNUAL: 'Anual',
    CENSUS: 'Censitária',
    EVENT_DRIVEN: 'Conforme ocorrência',
  };
  return map[periodicity] ?? 'Conforme publicação oficial';
}

export function formatSourceCategoryHuman(category?: string | null): string {
  if (!category) return 'Fonte pública oficial do SUS';
  const map: Record<string, string> = {
    TERRITORIO_DEMOGRAFIA: 'População e território',
    FINANCIAMENTO_ORCAMENTO: 'Financiamento e orçamento',
    REDE_ASSISTENCIAL: 'Rede de serviços e estabelecimentos',
    EPIDEMIOLOGIA_VIGILANCIA: 'Situação de saúde e vigilância',
    PRODUCAO_ATENDIMENTO: 'Atendimentos e internações',
    ATENCAO_PRIMARIA: 'Atenção primária à saúde',
    FORCA_TRABALHO: 'Profissionais de saúde',
    REGULACAO_FILAS: 'Regulação e filas de espera',
    CONTROLE_GOVERNANCA: 'Governança e transparência',
    MEDICAMENTOS_INSUMOS: 'Medicamentos e insumos',
    PUBLIC_API: 'Consulta pública automatizada',
    PUBLIC_PORTAL: 'Portal público oficial',
    RESTRICTED_INSTITUTIONAL: 'Acesso institucional restrito',
  };
  return map[category] ?? cleanInternalCodes(category.replace(/_/g, ' ').toLowerCase());
}

/* ========================= AUDITORIA / VERIFICAÇÃO EM PORTUGUÊS NATURAL ========================= */

export const AUDIT_AXIS_HUMAN: Record<
  AuditAxisCode,
  { title: string; description: string }
> = {
  A: {
    title: 'Identificação da origem de cada informação',
    description: 'Confirma se cada dado traz claramente de onde veio e se é oficial, estimado ou simulado.',
  },
  B: {
    title: 'Separação entre dados reais e simulados',
    description: 'Verifica se informações simuladas não foram misturadas nem apresentadas como dados reais do SUS.',
  },
  C: {
    title: 'Cálculo e consistência numérica',
    description: 'Confirma se os cálculos foram realizados corretamente com os valores informados.',
  },
  D: {
    title: 'Respeito às limitações das informações',
    description: 'Verifica se lacunas e incertezas foram reconhecidas sem invenção de números.',
  },
  E: {
    title: 'Uso correto das fontes oficiais',
    description: 'Confirma se as informações oficiais respeitam o território, o período e o conceito esperado.',
  },
  F: {
    title: 'Coerência entre diferentes dimensões do SUS',
    description: 'Verifica se os resultados de saúde, rede e orçamento são compatíveis entre si.',
  },
  G: {
    title: 'Validade legal e ética das alternativas',
    description: 'Confirma se alternativas com impedimentos constitucionais, legais ou de segurança foram bloqueadas.',
  },
  H: {
    title: 'Proteção contra afirmações sem base',
    description: 'Verifica se o texto final evita atribuir causas não comprovadas ou extrapolar os dados.',
  },
  I: {
    title: 'Transparência metodológica',
    description: 'Confirma se as fórmulas, critérios e premissas utilizados estão explicados com clareza.',
  },
  J: {
    title: 'Rastreabilidade dos registros',
    description: 'Verifica se os resultados podem ser conferidos e acompanhados ao longo do tempo.',
  },
  K: {
    title: 'Segurança e integridade das informações',
    description: 'Confirma a proteção contra alterações indevidas e uso fora das regras estabelecidas.',
  },
  L: {
    title: 'Necessidade de revisão humana',
    description: 'Garante que nenhum resultado seja tratado como decisão automática ou oficial do SUS.',
  },
};

export function formatAuditAxisHuman(axis: AuditAxisCode | string): {
  title: string;
  description: string;
} {
  if (axis in AUDIT_AXIS_HUMAN) {
    return AUDIT_AXIS_HUMAN[axis as AuditAxisCode];
  }
  return {
    title: 'Verificação de consistência',
    description: 'Critério interno de conferência dos resultados.',
  };
}

export function formatVerificationStatusHuman(status: string): {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
} {
  switch (status) {
    case 'VERIFICADO':
    case 'CONFORME':
    case 'PASS':
    case 'ELEGIVEL':
      return { label: 'Confirmado', tone: 'emerald' };
    case 'CONFORME_COM_RESSALVA':
    case 'PARCIAL':
    case 'ESTIMADO':
      return { label: 'Confirmado com ressalvas', tone: 'amber' };
    case 'INCOMPLETO':
    case 'NAO_VERIFICADO':
    case 'NÃO_VERIFICADO':
    case 'PENDENTE':
    case 'NOT_YET_RUN':
      return { label: 'Não pôde ser verificado', tone: 'slate' };
    case 'BLOQUEADO':
    case 'VETADO':
    case 'FALHA':
    case 'FAIL':
    case 'CONFLITANTE':
    case 'NAO_CONFORME':
      return { label: 'Impedimento ou divergência identificada', tone: 'rose' };
    default:
      return { label: 'Em verificação', tone: 'slate' };
  }
}

/* ========================= FORMATAÇÃO NUMÉRICA EM PORTUGUÊS (§11) ========================= */

export function formatNumberPtBr(value: number | string | null | undefined, unit?: string): string {
  if (value === null || value === undefined || value === '') {
    return 'Sem dado disponível';
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return cleanInternalCodes(value);
    }
    value = parsed;
  }
  if (!Number.isFinite(value)) {
    return 'Sem dado disponível';
  }

  const normalizedUnit = (unit ?? '').trim();
  const isCurrency =
    /^R\$/i.test(normalizedUnit) || /reais|brl/i.test(normalizedUnit);
  const isPercent = normalizedUnit === '%' || /percent|%/i.test(normalizedUnit);
  const isIntegerLike = Number.isInteger(value);

  const formattedNum = value.toLocaleString('pt-BR', {
    minimumFractionDigits: isCurrency ? 2 : isIntegerLike ? 0 : 1,
    maximumFractionDigits: isCurrency ? 2 : isIntegerLike ? 0 : 2,
  });

  if (isCurrency && !normalizedUnit.includes('/')) {
    return `R$ ${formattedNum}`;
  }
  if (isCurrency && normalizedUnit.includes('/')) {
    return `R$ ${formattedNum} ${normalizedUnit.replace(/^R\$\s*/i, '')}`.trim();
  }
  if (isPercent && normalizedUnit === '%') {
    return `${formattedNum}%`;
  }
  if (normalizedUnit) {
    return `${formattedNum} ${normalizedUnit}`;
  }
  return formattedNum;
}

/* ========================= LIMPEZA DE JARGÃO E MENSAGENS DE ERRO (§05, §15) ========================= */

/**
 * Remove identificadores técnicos de apresentação humana sem alterar valores numéricos ou fatos.
 */
export function cleanInternalCodes(text: string): string {
  if (!text) return '';
  let out = text;

  // Substitui códigos de matrizes por seus nomes naturais quando aparecerem isolados
  out = out.replace(/\b(MI(?:0[1-9]|1[0-9]|20))\b/g, (_, code: MatrixId) =>
    MATRIX_HUMAN_NAMES[code] ?? code,
  );
  // Substitui códigos de perfis
  out = out.replace(/\b(MIS-(?:0[1-9]|1[0-6]))\b/g, (_, code: ProfileId) =>
    PROFILE_HUMAN_NAMES[code]?.title ?? code,
  );
  // Substitui expressões técnicas de governança e modos por português natural
  out = out
    .replace(/\brelease_global\s*[:=]\s*false\b/gi, 'uso restrito ao apoio analítico (sem aprovação automática)')
    .replace(/\bGate\s*F22\s*[:=]\s*0\b/gi, 'verificação final pendente de revisão humana')
    .replace(/\bGate\s*F22\s*[:=]\s*1\b/gi, 'critérios de verificação atendidos')
    .replace(/\bAUTO_REAL_FIRST\b/g, 'prioridade para informações oficiais')
    .replace(/\bSTRICT_REAL\b/g, 'somente informações reais de fontes oficiais')
    .replace(/\bHYBRID_AUTHORIZED\b/g, 'combinação de informações oficiais e simuladas')
    .replace(/\bSYNTHETIC_ISOLATED\b/g, 'análise demonstrativa com informações simuladas')
    .replace(/\bREAL_STRICT\b/g, 'somente informações reais de fontes oficiais')
    .replace(/\bHIBRIDO_AUTORIZADO\b/g, 'combinação de informações oficiais e simuladas')
    .replace(/\bSINTETICO_ISOLADO\b/g, 'análise demonstrativa com informações simuladas')
    .replace(/\bCANDIDATA\s*[—–-]\s*NÃO PACTUADA\b/g, 'Instituição de referência (sem pactuação formal)')
    .replace(/\bSATYA\s*2\.0\b/gi, 'regras de transparência e verificação do sistema')
    .replace(/\bSATYA\s*IA\b/gi, 'regras de verificação do sistema')
    .replace(/\bSATYA\b/g, 'verificação do sistema')
    .replace(/\bΩ₀\b/g, 'restrição de orçamento neutro')
    .replace(/\b(?:NC\d{2}|ED\d{2}|OBL-\d{2}|AX\d{2}|TR\d{2}|F\d{2})\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();

  return out;
}

/**
 * Traduz notas técnicas de limitação emitidas pelo servidor para português natural voltado ao usuário do SUS.
 */
export function formatLimitationHuman(text: string): string {
  if (!text) return '';
  const lower = text.toLowerCase();
  if (lower.includes('síntese assistida') || lower.includes('auditoria pós-geração') || lower.includes('logits')) {
    return 'O texto explicativo passou por conferência automática frente aos dados da análise; todos os cálculos e restrições seguem regras fixas e verificáveis.';
  }
  if (lower.includes('checkpoint') || lower.includes('sha-256')) {
    return 'Registro de integridade desta consulta salvo internamente para conferência.';
  }
  if (lower.includes('modo determinístico') || lower.includes('fallback determinístico') || lower.includes('sem chave gemini')) {
    return 'Resumo redigido diretamente a partir das regras e números apurados na análise, sem auxílio de redação externa.';
  }
  if (lower.includes('orçamento de tokens') || lower.includes('limite de uso')) {
    return 'A redação assistida respeitou o limite operacional de uso; o resumo apresentado utiliza os resultados verificados.';
  }
  if (lower.includes('unsupported_numeric_claim') || lower.includes('sem vínculo no snapshot')) {
    return 'A redação automática inicial mencionou um número sem respaldo nos dados apurados e foi substituída por esta síntese conferida.';
  }
  if (lower.includes('prohibited_') || lower.includes('origin_mismatch') || lower.includes('missing_disclaimer')) {
    return 'A redação automática inicial deixou de cumprir uma regra obrigatória de transparência e foi substituída por esta síntese conferida.';
  }
  if (lower.includes('nenhum dado primário oficial')) {
    return 'Nenhum registro oficial de fonte primária do SUS foi utilizado nesta consulta.';
  }
  return cleanInternalCodes(text)
    .replace(/\b[A-Z][A-Z0-9_]{3,}:\s*/g, '')
    .replace(/\(\s*\/\s*§\d+\s*\)/g, '')
    .replace(/\b§\d+\b/g, '')
    .replace(/\bGemini\b/gi, 'assistente de redação')
    .replace(/\bbackend\b/gi, 'sistema')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Converte mensagens técnicas de erro em explicação humana clara e respeitosa (§15).
 */
export function sanitizeUserError(error: unknown, fallback?: string): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  const lower = raw.toLowerCase();

  if (!raw || /network|failed to fetch|econnrefused|timeout|abort/i.test(lower)) {
    return (
      fallback ??
      'Não foi possível concluir a consulta no momento porque o serviço de informações está temporariamente indisponível. Tente novamente em instantes.'
    );
  }
  if (/409|conflito|revogad|f23/i.test(lower)) {
    return 'Não foi possível gerar este relatório porque há uma informação revogada ou pendente de verificação que impede a exportação.';
  }
  if (/403|proibid|bloquead|bypass|release_global/i.test(lower)) {
    return 'Esta ação não pôde ser concluída pelas regras de segurança e integridade do sistema.';
  }
  if (/404|não encontrad/i.test(lower)) {
    return 'A informação ou análise solicitada não foi encontrada nesta sessão.';
  }
  if (/400|inválid|obrigatóri|selecione/i.test(lower)) {
    return 'Verifique os campos preenchidos (tema, território e período) e tente novamente.';
  }
  if (/500|internal|syntaxerror|typeerror|unexpected token|json/i.test(lower)) {
    return (
      fallback ??
      'Ocorreu uma instabilidade ao processar sua solicitação. Nenhuma informação foi alterada; tente novamente em instantes.'
    );
  }

  const cleaned = cleanInternalCodes(raw);
  return cleaned.length > 0 && cleaned.length < 240
    ? cleaned
    : (fallback ?? 'Não foi possível concluir esta etapa no momento. Tente novamente em instantes.');
}

/* ========================= TRADUÇÃO DETERMINÍSTICA DE BLOQUEIOS E FATORES K (P07.1) ========================= */

/**
 * Traduz motivos técnicos de ausência, bloqueio ou restrição de matrizes/cruzamentos
 * para português claro voltado ao usuário do SUS, sem ocultar falhas nem inventar aprovação.
 */
export function formatMatrixBlockHuman(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return '';
  const text = raw.trim();

  if (/n\s*=\s*0\s+células numéricas observadas|não há valores numéricos válidos/i.test(text)) {
    return 'Não há valores numéricos válidos para calcular este resultado no recorte escolhido.';
  }
  if (/K02_KEYS_EXPLICIT|chaves relacionais explícitas ausentes|zero default demo keys|sem chaves relacionais/i.test(text)) {
    return 'Não há informações suficientes para relacionar estas duas dimensões no mesmo recorte.';
  }
  if (/modo REAL estrito bloqueou síntese|STRICT_REAL bloqueou/i.test(text)) {
    return 'Nesta análise anterior, a ausência de informações oficiais impediu a complementação por simulação. Uma nova análise utilizará o modo híbrido obrigatório.';
  }
  if (/sem modelo sintético admissível|não sintetizável|jamais pode ser sintetizad|não pode ser sintetizad|sem modelo.*sintético/i.test(text)) {
    return 'Esta informação depende de registro, documento ou evidência verificável e não pode ser simulada.';
  }
  if (/modelo inexistente|não há.*modelo de simulação|sem modelo interno/i.test(text)) {
    return 'Não há um método de simulação disponível para este indicador.';
  }
  if (/K03|cardinalidade|fan-?out|N:N|M:N|muitos-para-muitos|duplicat/i.test(text)) {
    return 'A relação poderia contar o mesmo registro mais de uma vez e foi bloqueada por segurança.';
  }
  if (/K04|K05|período.*divergen|território.*divergen|recorte.*incompatív/i.test(text)) {
    return 'As informações referem-se a períodos ou territórios não comparáveis.';
  }
  if (/K06|unidades?.*incompatív|grandezas? diferentes|moeda/i.test(text)) {
    return 'As medidas não podem ser combinadas diretamente porque representam grandezas ou unidades diferentes.';
  }
  if (/K07|universo|grão.*diferent|granularidade/i.test(text)) {
    return 'As informações representam populações ou níveis de detalhe diferentes.';
  }
  if (/K08|scopeBinding|recibo.*inválid|origem.*inválid|não verificad.*especificaç/i.test(text)) {
    return 'Uma ou mais informações não passaram pela verificação necessária para esta relação.';
  }
  if (/sem contrato de cruzamento|fora da vizinhança contratada|não existe.*contrato/i.test(text)) {
    return 'Não existe uma regra validada para relacionar diretamente estas dimensões.';
  }
  if (/fora do escopo selecionado|dimensão não selecionada/i.test(text)) {
    return 'Esta dimensão não foi incluída no recorte selecionado para esta análise.';
  }
  if (/revogad|F23/i.test(text)) {
    return 'Este resultado precisa ser revisto porque uma informação utilizada foi substituída ou invalidada.';
  }
  if (/LOCAL_SNAPSHOT|acesso local|não houve atualização externa/i.test(text)) {
    return 'Esta análise utiliza as informações locais disponíveis; não houve atualização externa.';
  }
  if (/ACCESS_FAILED|falha ao consultar fonte|não foi possível obter a informação oficial/i.test(text)) {
    return 'Não foi possível obter a informação oficial nesta consulta.';
  }
  if (/release_global|revisão humana obrigatória/i.test(text)) {
    return 'Os resultados servem ao apoio analítico; não equivalem a uma decisão institucional aprovada.';
  }
  if (/D11|D12|alternativa B|RCEI|BML|faltam.*entradas|entradas insuficientes/i.test(text)) {
    return 'Ainda faltam informações necessárias para este cálculo.';
  }

  return formatLimitationHuman(text)
    .replace(/\(\s*§[^)]*\)/g, '')
    .replace(/\b(?:K0[1-8]_[A-Z_]+|K0[1-8]|NC\d{2}\/P\d{2}|AUTO-\d+|fail-closed|Q_REAL|Q_SYNTH|Q_BLOCK|Q_real|Q_synth|Q_block)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s*\)/g, '')
    .trim();
}

/**
 * Traduz recomendações de ação para português claro sem sugerir chaves computacionais.
 */
export function formatRecommendedActionHuman(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return '';
  const text = raw.trim();
  if (/homogeneidade dimensional|chaves explícitas|forneça chaves|NC07/i.test(text)) {
    return 'Consulte os dados disponíveis de cada dimensão ou selecione medidas com unidade, período e recorte compatíveis.';
  }
  return formatMatrixBlockHuman(text);
}

/**
 * Traduz um fator individual K01–K08 da Metamatriz K para apresentação humana clara (P07.1),
 * distinguindo explicitamente Atendido (pass=1), Impedimento (pass=0) e Não aplicável (applicable=false).
 */
export function formatCompatFactorHuman(factor: {
  factorId: string;
  name: string;
  pass: 0 | 1;
  applicable: boolean;
  witness: string;
}): {
  title: string;
  statusLabel: string;
  tone: 'emerald' | 'rose' | 'slate';
  explanation: string;
  action: string;
} {
  const titles: Record<string, string> = {
    K01: 'Contrato da relação',
    K02: 'Correspondência no recorte',
    K03: 'Proteção contra duplicidade',
    K04: 'Compatibilidade de período',
    K05: 'Compatibilidade territorial',
    K06: 'Compatibilidade de unidades',
    K07: 'Compatibilidade de população e detalhe',
    K08: 'Verificação de origem e validade',
  };

  const title = titles[factor.factorId] ?? 'Critério de compatibilidade';

  if (factor.applicable === false) {
    return {
      title,
      statusLabel: 'Não aplicável',
      tone: 'slate',
      explanation: 'Este critério não se aplica a esta relação.',
      action: '',
    };
  }

  if (factor.pass === 1) {
    switch (factor.factorId) {
      case 'K01':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'Existe regra validada para relacionar estas dimensões.',
          action: '',
        };
      case 'K02':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'Foram identificadas informações que podem ser relacionadas no recorte selecionado.',
          action: 'Os demais critérios de compatibilidade ainda precisam ser atendidos.',
        };
      case 'K03':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'A ligação preserva a contagem sem multiplicar registros indevidamente.',
          action: '',
        };
      case 'K04':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'Os períodos de referência são compatíveis para comparação.',
          action: '',
        };
      case 'K05':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'Os territórios analisados correspondem ao mesmo recorte.',
          action: '',
        };
      case 'K06':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'As grandezas e unidades de medida são compatíveis com a operação.',
          action: '',
        };
      case 'K07':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'As informações representam populações e níveis de detalhe compatíveis.',
          action: '',
        };
      case 'K08':
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'A origem, o recorte e a integridade das informações foram verificados.',
          action: '',
        };
      default:
        return {
          title,
          statusLabel: 'Atendido',
          tone: 'emerald',
          explanation: 'Critério de compatibilidade atendido para este recorte.',
          action: '',
        };
    }
  }

  // factor.pass === 0
  switch (factor.factorId) {
    case 'K01':
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: 'Não existe uma regra validada para relacionar diretamente estas dimensões.',
        action: 'Os resultados individuais permanecem disponíveis.',
      };
    case 'K02':
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: 'Não há informações suficientes para relacionar estas duas dimensões no mesmo recorte.',
        action: 'Consulte os dados disponíveis de cada dimensão. A relação será calculada se existirem informações compatíveis.',
      };
    case 'K03':
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: 'A relação poderia contar o mesmo registro mais de uma vez.',
        action: 'A comparação exige uma correspondência ou regra de distribuição validada.',
      };
    case 'K04':
    case 'K05':
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: 'As informações referem-se a períodos ou territórios não comparáveis.',
        action: 'Use o mesmo recorte ou uma correspondência validada.',
      };
    case 'K06':
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: 'As medidas não podem ser combinadas diretamente porque representam grandezas ou unidades diferentes.',
        action: 'Selecione medidas comparáveis.',
      };
    case 'K07':
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: 'As informações representam populações ou níveis de detalhe diferentes.',
        action: 'Selecione conjuntos comparáveis ou use uma agregação validada.',
      };
    case 'K08':
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: 'Uma ou mais informações não passaram pela verificação necessária para esta relação.',
        action: 'Consulte a origem, o recorte e a validade das informações.',
      };
    default:
      return {
        title,
        statusLabel: 'Impedimento',
        tone: 'rose',
        explanation: formatMatrixBlockHuman(factor.witness) || 'Critério de compatibilidade não atendido.',
        action: 'Consulte a origem e o recorte das informações.',
      };
  }
}

