/**
 * MISUS — Pure 24-Field Provenance Formatter (P17, §17.3 + NC10 P07)
 * Decoupled from JSX so tests can deterministically verify all 24 mandatory fields.
 */
import type { ProvenanceRecord } from '../../shared/contracts/misus.ts';

export interface ProvenanceFieldItem {
  index: number;
  key: string;
  label: string;
  value: string;
}

export function buildProvenance24Fields(provenance: ProvenanceRecord): ProvenanceFieldItem[] {
  const ancestrySummary = provenance.ancestryStats
    ? `método=${provenance.ancestryStats.originBreakdownMethod} (reais=${provenance.ancestryStats.realRatioPct}%, imputados=${provenance.ancestryStats.imputationRatioPct}%, sintéticos=${provenance.ancestryStats.syntheticRatioPct}%, ancestrais=${provenance.ancestryStats.totalAncestors})`
    : `Nó primário sem composição de múltiplos ancestrais (origem=${provenance.origin})`;

  const syntheticTrace =
    provenance.syntheticRunId || provenance.syntheticSpecSha256
      ? `Run=${provenance.syntheticRunId ?? '—'} · SpecSHA256=${provenance.syntheticSpecSha256 ? `${provenance.syntheticSpecSha256.slice(0, 16)}…` : '—'}`
      : 'Não aplicável (registro não oriundo de SyntheticRun formal)';

  const lineageText =
    provenance.lineagePath.length > 0 ? provenance.lineagePath.join(' → ') : 'Raiz sem predecessores registrados';
  const allowedText =
    provenance.allowedUses.length > 0 ? provenance.allowedUses.join('; ') : 'Uso exploratório restrito ao protótipo';
  const prohibitedText =
    provenance.prohibitedUses.length > 0 ? provenance.prohibitedUses.join('; ') : 'Decisão clínica ou orçamentária real';

  return [
    { index: 1, key: 'id', label: '1. ID de proveniência', value: provenance.id },
    { index: 2, key: 'origin', label: '2. Origem / Natureza', value: `${provenance.origin} (${provenance.originLabel})` },
    { index: 3, key: 'whyNotReal', label: '3. Motivo de não ser dado real', value: provenance.whyNotReal },
    { index: 4, key: 'realSourceAttempted', label: '4. Fonte real tentada', value: provenance.realSourceAttempted },
    { index: 5, key: 'realAccessStatus', label: '5. Status do acesso real', value: provenance.realAccessStatus },
    { index: 6, key: 'realAccessTimestamp', label: '6. Timestamp do acesso real', value: provenance.realAccessTimestamp },
    { index: 7, key: 'generationOrImputationMethod', label: '7. Método de geração / imputação', value: provenance.generationOrImputationMethod },
    { index: 8, key: 'methodReference', label: '8. Referência metodológica', value: provenance.methodReference },
    { index: 9, key: 'parametersAndSeed', label: '9. Parâmetros e semente (seed)', value: provenance.parametersAndSeed },
    { index: 10, key: 'modelAssumptions', label: '10. Premissas do modelo', value: provenance.modelAssumptions },
    { index: 11, key: 'missingnessMechanism', label: '11. Mecanismo de ausência', value: provenance.missingnessMechanism },
    { index: 12, key: 'uncertaintyAndInterval', label: '12. Incerteza e intervalo', value: provenance.uncertaintyAndInterval },
    { index: 13, key: 'imputationRatioPct', label: '13. Proporção imputada (%)', value: `${provenance.imputationRatioPct}%` },
    { index: 14, key: 'syntheticRatioPct', label: '14. Proporção sintética (%)', value: `${provenance.syntheticRatioPct}%` },
    { index: 15, key: 'sensitivitySummary', label: '15. Resumo de sensibilidade', value: provenance.sensitivitySummary },
    { index: 16, key: 'epistemicState', label: '16. Estado epistêmico', value: provenance.epistemicState },
    { index: 17, key: 'operationalStatus', label: '17. Status operacional', value: provenance.operationalStatus },
    { index: 18, key: 'versionAndTimestamp', label: '18. Versão e timestamp', value: provenance.versionAndTimestamp },
    { index: 19, key: 'lineagePath', label: '19. Linhagem (pipeline)', value: lineageText },
    { index: 20, key: 'allowedUses', label: '20. Usos permitidos', value: allowedText },
    { index: 21, key: 'prohibitedUses', label: '21. Usos proibidos', value: prohibitedText },
    { index: 22, key: 'ancestryStats', label: '22. Proveniência por ancestralidade (NC10)', value: ancestrySummary },
    { index: 23, key: 'syntheticTrace', label: '23. Rastreabilidade SyntheticRun / Spec', value: syntheticTrace },
    { index: 24, key: 'susDisclaimer', label: '24. Aviso institucional SUS', value: provenance.susDisclaimer },
  ];
}

export interface HumanProvenanceSection {
  key: string;
  question: string;
  answer: string;
}

function cleanHumanText(raw: string | undefined | null, fallback: string): string {
  if (!raw || !raw.trim()) return fallback;
  const cleaned = raw
    .replace(/\bDS-STN-SICONFI-RREO-SAUDE\b/g, 'SICONFI / Tesouro Nacional (saúde)')
    .replace(/\bDS-STN-SICONFI-ENTES\b/g, 'SICONFI / Tesouro Nacional (entes federativos)')
    .replace(/\bDS-MS-SIOPS-FNS\b/g, 'SIOPS / Fundo Nacional de Saúde')
    .replace(/\bDS-IBGE-POPULACAO-SIDRA\b/g, 'IBGE / Estimativas Populacionais')
    .replace(/\bDS-IBGE-IPCA-SIDRA\b/g, 'IBGE / IPCA')
    .replace(/\bDS-IBGE-MALHA-TERRITORIAL\b/g, 'IBGE / Divisão Territorial do Brasil')
    .replace(/\bDS-DATASUS-CNES\b/g, 'CNES / Ministério da Saúde')
    .replace(/\bDS-DATASUS-SIH\b/g, 'SIH-SUS / Ministério da Saúde')
    .replace(/\bDS-DATASUS-SIA\b/g, 'SIA-SUS / Ministério da Saúde')
    .replace(/\bDS-DATASUS-SIM\b/g, 'SIM / Ministério da Saúde')
    .replace(/\bDS-MS-SISAB-APS\b/g, 'SISAB / Atenção Primária à Saúde')
    .replace(/\bDS-[A-Z0-9-]+\b/g, 'base pública oficial')
    .replace(/\b(?:PROV|SYN|RUN|TASK|CHK|WIT|EV|CLM)-[A-Z0-9-]+\b/gi, '')
    .replace(/\b(?:MI(?:S)?-?\d{1,2}|F\d{1,2}|AX\d{1,2}|NC\d{1,2}|ED\d{1,2}|OBL-\d{1,2})\b/g, '')
    .replace(/\(\s*[A-Z]+(?:_[A-Z0-9]+)+\s*\)/g, '')
    .replace(/\b[A-Z]+(?:_[A-Z0-9]+){2,}\b/g, '')
    .replace(/\bFallback sintético contextualizado\b/gi, 'Estimativa simulada contextualizada ao território')
    .replace(/\bpolítica HÍBRIDA\/AUTOMÁTICA\b/gi, 'combinação de informações oficiais com simulações sinalizadas')
    .replace(/\bmodo SINTÉTICO isolado\b/gi, 'modo demonstrativo com informações simuladas')
    .replace(/\bSATYA\s*2\.0\b/gi, 'critérios de verificação')
    .replace(/\bSATYA\b/gi, 'critérios de verificação')
    .replace(/\brelease_global\s*[:=]\s*false\b/gi, 'uso restrito ao apoio analítico')
    .replace(/\bACCESS_FAILED\b/g, 'consulta indisponível no momento')
    .replace(/\bLIVE_VERIFIED\b/g, 'consulta realizada em fonte pública oficial')
    .replace(/\bCACHE_REUSED\b/g, 'informação oficial recente reutilizada')
    .replace(/\bUNASSESSED\b/g, 'não avaliado')
    .replace(/\bSyntheticRun\b/gi, 'simulação controlada')
    .replace(/\bPRNG\b/gi, 'geração controlada')
    .replace(
      /\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]\s*(R\$|%|[a-zA-Z/]+)?/g,
      (_, aStr: string, bStr: string, unit?: string) => {
        const a = Number(aStr);
        const b = Number(bStr);
        if (!Number.isFinite(a) || !Number.isFinite(b)) return _;
        const fmt = (n: number) =>
          n.toLocaleString('pt-BR', {
            minimumFractionDigits: unit === 'R$' ? 2 : 0,
            maximumFractionDigits: 2,
          });
        if (unit === 'R$') return `entre R$ ${fmt(a)} e R$ ${fmt(b)}`;
        if (unit === '%') return `entre ${fmt(a)}% e ${fmt(b)}%`;
        return unit ? `entre ${fmt(a)} e ${fmt(b)} ${unit}` : `entre ${fmt(a)} e ${fmt(b)}`;
      },
    )
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
  return cleaned || fallback;
}

function formatIsoDatePtBr(raw: string | undefined | null): string {
  if (!raw) return 'Período conforme o recorte selecionado na análise.';
  const isoMatch = raw.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    const [y, m, d] = isoMatch[1].split('-');
    return `Registrada ou consultada em ${d}/${m}/${y}.`;
  }
  return cleanHumanText(raw, 'Período conforme o recorte selecionado na análise.');
}

/**
 * Organiza a proveniência para leitura humana clara nas 7 perguntas essenciais (§14),
 * sem exibir hashes, códigos internos, JSON ou caminhos de pipeline.
 */
export function buildHumanProvenanceSections(provenance: ProvenanceRecord): HumanProvenanceSection[] {
  const originNatureMap: Record<ProvenanceRecord['origin'], string> = {
    REAL: 'Informação observada em fonte oficial pública.',
    'SINTÉTICO': 'Informação simulada exclusivamente para fins demonstrativos ou analíticos (não é registro real do SUS).',
    'HÍBRIDO': 'Combinação de informações reais de fontes oficiais com valores simulados ou estimados para lacunas sinalizadas.',
    IMPUTADO: 'Informação estimada por método estatístico para preencher lacunas de dados.',
  };

  const epistemicMap: Record<ProvenanceRecord['epistemicState'], string> = {
    OBSERVADO: 'Informação observada diretamente em fonte oficial.',
    CALCULADO: 'Valor calculado a partir de informações disponíveis.',
    ESTIMADO: 'Valor estimado a partir de método estatístico ou de preenchimento.',
    'NÃO_VERIFICADO': 'Informação ainda não verificada em fonte primária.',
    CONFLITANTE: 'Há divergência entre as fontes consultadas.',
    INSUFICIENTE: 'As informações disponíveis são insuficientes para conclusão.',
  };

  const sourceOrigin =
    provenance.origin === 'REAL'
      ? cleanHumanText(provenance.realSourceAttempted, 'Fonte pública oficial do setor saúde ou estatística nacional.')
      : `${cleanHumanText(provenance.realSourceAttempted, 'Fontes públicas oficiais do SUS')}. ${cleanHumanText(provenance.whyNotReal, 'Sem acesso direto aos microdados reais neste momento, utilizou-se referência simulada ou estimada devidamente sinalizada.')}`;

  const proportionsNote =
    provenance.ancestryStats && provenance.ancestryStats.totalAncestors > 0
      ? ` Composição dos dados utilizados: ${provenance.ancestryStats.realRatioPct}% de fontes oficiais, ${provenance.ancestryStats.imputationRatioPct}% estimados e ${provenance.ancestryStats.syntheticRatioPct}% simulados.`
      : provenance.syntheticRatioPct > 0 || provenance.imputationRatioPct > 0
        ? ` Proporção estimada: ${provenance.imputationRatioPct}%; proporção simulada: ${provenance.syntheticRatioPct}%.`
        : '';

  const howObtained = [
    cleanHumanText(provenance.generationOrImputationMethod, 'Coleta e organização padronizada de informações.'),
    provenance.modelAssumptions ? `Premissas adotadas: ${cleanHumanText(provenance.modelAssumptions, '')}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const limitations = [
    provenance.uncertaintyAndInterval
      ? `Margem de incerteza: ${cleanHumanText(provenance.uncertaintyAndInterval, 'não informada')}.`
      : '',
    provenance.sensitivitySummary
      ? `Sensibilidade: ${cleanHumanText(provenance.sensitivitySummary, '')}`
      : '',
  ]
    .filter(Boolean)
    .join(' ') || 'Os valores devem ser interpretados junto ao contexto territorial e verificados antes de qualquer decisão.';

  const allowedUses =
    provenance.allowedUses.length > 0
      ? provenance.allowedUses.map((u) => cleanHumanText(u, u)).join('; ')
      : 'Apoio analítico, exploração de cenários e compreensão de tendências no SUS.';

  const prohibitedUses =
    provenance.prohibitedUses.length > 0
      ? provenance.prohibitedUses.map((u) => cleanHumanText(u, u)).join('; ')
      : 'Uso como estatística oficial do SUS ou base única para decisões clínicas, administrativas ou orçamentárias.';

  return [
    {
      key: 'source',
      question: 'De onde veio esta informação?',
      answer: sourceOrigin,
    },
    {
      key: 'nature',
      question: 'A informação foi observada, estimada ou simulada?',
      answer: `${originNatureMap[provenance.origin]} ${epistemicMap[provenance.epistemicState]}${proportionsNote}`,
    },
    {
      key: 'period',
      question: 'A que período ela se refere?',
      answer: formatIsoDatePtBr(provenance.realAccessTimestamp || provenance.versionAndTimestamp),
    },
    {
      key: 'method',
      question: 'Como foi obtida?',
      answer: howObtained,
    },
    {
      key: 'limitations',
      question: 'Quais são suas limitações?',
      answer: limitations,
    },
    {
      key: 'allowed',
      question: 'Para quais finalidades pode ser utilizada?',
      answer: allowedUses,
    },
    {
      key: 'prohibited',
      question: 'Para quais finalidades não deve ser utilizada?',
      answer: prohibitedUses,
    },
  ];
}

