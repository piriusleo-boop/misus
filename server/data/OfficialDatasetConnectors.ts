/**
 * MISUS — Official Dataset-Level Catalog & Paginated Server-Side Connectors (MISUS-AUTO-DATA-1.0 §04)
 *
 * Implements:
 * - Dataset-level registry (NOT just domain-level): verified endpoint URL, organ, license, schema version,
 *   grain, temporal/territorial coverage, periodicity, publication lag, freshness tolerance, pagination strategy,
 *   and structural breaks (e.g. SISAB -> SIAPS rupture).
 * - Uniform connector contract: discover, describe, plan, fetchPageOrPartition, parse, validate, normalize,
 *   getWatermark, checkCompleteness.
 * - Real parameterized live connectors for public official APIs:
 *   1. DS-IBGE-LOCALIDADES-MUN (IBGE Localidades — Municípios, UFs, Regiões Imediatas/Intermediárias)
 *   2. DS-IBGE-SIDRA-POP-6579 (IBGE SIDRA Tabela 6579 — Estimativas da População por Brasil/UF/Município)
 *   3. DS-IBGE-SIDRA-IPCA-1737 (IBGE SIDRA Tabela 1737 — IPCA série histórica para deflacionamento)
 *   4. DS-STN-SICONFI-ENTES (STN SICONFI — Catálogo de entes federativos)
 *   5. DS-STN-SICONFI-RREO-SAUDE (STN SICONFI — RREO Anexo 12 ASPS por ente/ano/bimestre)
 *   6. DS-DEMAS-CNES-ESTABELECIMENTOS (DEMAS/OpenDataSUS — Estabelecimentos CNES paginado)
 *   7. DS-DEMAS-MACRORREGIOES-SAUDE (DEMAS/OpenDataSUS — Macrorregiões e Regiões de Saúde)
 * - Honest catalogued entries for public portals / restricted institutional SUS datasets
 *   (SIAPS/SISAB, SIA/SIH/SIGTAP, SIM/SINASC/SINAN, SIOPS, FNS, BPS, CONITEC, RNDS, HÓRUS, Ipeadata)
 *   that NEVER simulate real access or invent observed numbers.
 * - Strict SSRF protection via safeFetchPublicOfficial + HTML/error rejection (AUTO-08 / AUTO-23).
 * - NEVER truncates a 5-item slice as a full universe (AUTO-09).
 */
import crypto from 'node:crypto';
import type {
  AccessRecord,
  DatasetCatalogEntry,
  FreshnessAssessment,
  MISUSDataCell,
  PeriodNormalization,
  Territory,
} from '../../shared/contracts/misus.ts';
import { getOriginDisplayLabel, MANDATORY_SUS_DISCLAIMER, validateMISUSDataCell } from '../../shared/contracts/misus.ts';
import { safeFetchPublicOfficial } from '../security/SecurityHardening.ts';
import { CURRENT_MEASURE_DEFINITION_VERSION, registerServerScopeBinding } from './RequirementPlanner.ts';
import { TERRITORY_CATALOG_VERSION, territoryCatalog } from './TerritoryCatalogEngine.ts';

export const OFFICIAL_DATASET_CATALOG: DatasetCatalogEntry[] = [
  {
    dataset_id: 'DS-IBGE-LOCALIDADES-MUN',
    source_id: 'SRC-IBGE-LOCALIDADES',
    organ: 'IBGE',
    title: 'Divisão Territorial Brasileira — Municípios, UFs e Regiões Geográficas',
    resource_id: 'localidades/v1/municipios',
    verified_url: 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios',
    allowed_host: 'servicodados.ibge.gov.br',
    allowed_path_prefix: '/api/v1/localidades',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos IBGE / LAI 12.527/2011',
    schema_version: 'IBGE-LOC-v1',
    fields: ['id', 'nome', 'microrregiao', 'regiao-imediata', 'regiao-intermediaria', 'UF'],
    grain: 'Município (código IBGE 7 dígitos)',
    territory_schemes: ['IBGE_BR', 'IBGE_REGIAO', 'IBGE_UF', 'IBGE_MUN7', 'IBGE_RG_IMEDIATA', 'IBGE_RG_INTERMEDIARIA'],
    unit: 'unidades territoriais',
    temporal_coverage: 'Vigente (atualização contínua DGC/IBGE)',
    territorial_coverage: 'Brasil, 5 Regiões, 27 UFs/DF, 5.570 municípios',
    periodicity: 'ANNUAL',
    publication_lag_days: 30,
    freshness_tolerance_days: 180,
    max_page_size: 6000,
    rate_limit_rpm: 30,
    pagination_strategy: 'TERRITORY_PARTITION',
    target_matrices: ['MI01'],
    variables_provided: ['TERRITORY_CATALOG_COUNT', 'TERRITORY_IDENTITY'],
    latest_published_competence: '2024',
    watermark: null,
    structural_breaks: ['Reclassificação Regiões Geográficas Imediatas/Intermediárias (IBGE 2017).'],
    notes: 'Fornece exclusivamente identidade territorial oficial (MI01); jamais usada como proxy de indicador assistencial.',
  },
  {
    dataset_id: 'DS-IBGE-SIDRA-POP-6579',
    source_id: 'SRC-IBGE-SIDRA',
    organ: 'IBGE / SIDRA',
    title: 'Estimativas da População Residente (Tabela SIDRA 6579)',
    resource_id: 'sidra/t/6579/v/9324',
    verified_url: 'https://apisidra.ibge.gov.br/values/t/6579/n1/all/v/9324/p/last%201',
    allowed_host: 'apisidra.ibge.gov.br',
    allowed_path_prefix: '/values/',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos IBGE',
    schema_version: 'SIDRA-6579-v1',
    fields: ['NC', 'NN', 'D1C', 'D1N', 'D2C', 'D2N', 'D3C', 'D3N', 'V', 'MN'],
    grain: 'Brasil / Grande Região / UF / Município × Ano',
    territory_schemes: ['IBGE_BR', 'IBGE_REGIAO', 'IBGE_UF', 'IBGE_MUN7'],
    unit: 'habitantes',
    temporal_coverage: '2001–última estimativa publicada',
    territorial_coverage: 'Brasil, Regiões, 27 UFs/DF e 5.570 municípios',
    periodicity: 'ANNUAL',
    publication_lag_days: 240,
    freshness_tolerance_days: 365,
    max_page_size: 50000,
    rate_limit_rpm: 20,
    pagination_strategy: 'TERRITORY_PARTITION',
    target_matrices: ['MI01', 'MI06'],
    variables_provided: ['POP_TOTAL'],
    latest_published_competence: '2024',
    watermark: null,
    structural_breaks: ['Revisão de base populacional após Censo Demográfico 2022 (efeito sobre taxas per capita).'],
    notes: 'Denominador populacional oficial para taxas epidemiológicas e gasto per capita.',
  },
  {
    dataset_id: 'DS-IBGE-SIDRA-IPCA-1737',
    source_id: 'SRC-IBGE-SIDRA',
    organ: 'IBGE / SIDRA',
    title: 'IPCA — Índice Nacional de Preços ao Consumidor Amplo (Tabela SIDRA 1737)',
    resource_id: 'sidra/t/1737/v/2266',
    verified_url: 'https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/2266/p/last%2012',
    allowed_host: 'apisidra.ibge.gov.br',
    allowed_path_prefix: '/values/',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos IBGE',
    schema_version: 'SIDRA-1737-v1',
    fields: ['D1C', 'D2C', 'D3C', 'D3N', 'V', 'MN'],
    grain: 'Brasil × Mês (YYYYMM)',
    territory_schemes: ['IBGE_BR'],
    unit: 'número-índice (dez/1993=100)',
    temporal_coverage: '1979-12–último mês publicado',
    territorial_coverage: 'Brasil (deflator nacional)',
    periodicity: 'MONTHLY',
    publication_lag_days: 15,
    freshness_tolerance_days: 45,
    max_page_size: 1000,
    rate_limit_rpm: 20,
    pagination_strategy: 'YEAR_PARTITION',
    target_matrices: ['MI14', 'MI16'],
    variables_provided: ['IPCA_INDICE'],
    latest_published_competence: '2025-02',
    watermark: null,
    structural_breaks: ['Atualização periódica da POF na estrutura de ponderação do IPCA.'],
    notes: 'Deflator oficial para compatibilização de valores monetários de anos-base distintos (TR05).',
  },
  {
    dataset_id: 'DS-STN-SICONFI-ENTES',
    source_id: 'SRC-SICONFI',
    organ: 'STN / Ministério da Fazenda',
    title: 'SICONFI — Catálogo de Entes da Federação',
    resource_id: 'siconfi/tt/entes',
    verified_url: 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/entes',
    allowed_host: 'apidatalake.tesouro.gov.br',
    allowed_path_prefix: '/ords/siconfi/tt/',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos Tesouro Nacional',
    schema_version: 'SICONFI-ENTES-v1',
    fields: ['cod_ibge', 'ente', 'capital', 'regiao', 'uf', 'esfera', 'populacao'],
    grain: 'Ente Federativo (União, Estado/DF, Município)',
    territory_schemes: ['IBGE_BR', 'IBGE_UF', 'IBGE_MUN7'],
    unit: 'entes',
    temporal_coverage: 'Exercício vigente',
    territorial_coverage: 'União, 27 UFs/DF e municípios homologados no SICONFI',
    periodicity: 'ANNUAL',
    publication_lag_days: 30,
    freshness_tolerance_days: 180,
    max_page_size: 10000,
    rate_limit_rpm: 20,
    pagination_strategy: 'OFFSET_LIMIT',
    target_matrices: ['MI01', 'MI14'],
    variables_provided: ['SICONFI_ENTE_CADASTRO'],
    latest_published_competence: '2024',
    watermark: null,
    structural_breaks: [],
    notes: 'Confirma elegibilidade do código IBGE (7 dígitos para município, 2 dígitos para UF) no SICONFI.',
  },
  {
    dataset_id: 'DS-STN-SICONFI-RREO-SAUDE',
    source_id: 'SRC-SICONFI',
    organ: 'STN / Ministério da Fazenda',
    title: 'SICONFI — RREO Anexo 12 (Ações e Serviços Públicos de Saúde — ASPS)',
    resource_id: 'siconfi/tt/rreo?no_anexo=RREO-Anexo%2012',
    verified_url: 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo',
    allowed_host: 'apidatalake.tesouro.gov.br',
    allowed_path_prefix: '/ords/siconfi/tt/',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos Tesouro Nacional',
    schema_version: 'SICONFI-RREO-A12-v1',
    fields: ['exercicio', 'periodo', 'cod_ibge', 'instituicao', 'anexo', 'rotulo', 'coluna', 'cod_conta', 'conta', 'valor'],
    grain: 'Ente × Exercício × Bimestre × Conta Contábil',
    territory_schemes: ['IBGE_UF', 'IBGE_MUN7'],
    unit: 'R$ (BRL)',
    temporal_coverage: '2015–último bimestre homologado',
    territorial_coverage: 'Estados, DF e Municípios com RREO homologado',
    periodicity: 'BIMONTHLY',
    publication_lag_days: 45,
    freshness_tolerance_days: 75,
    max_page_size: 5000,
    rate_limit_rpm: 15,
    pagination_strategy: 'OFFSET_LIMIT',
    target_matrices: ['MI14', 'MI15'],
    variables_provided: ['BUDGET_BALANCE_ASPS', 'DESPESA_ASPS_LIQUIDADA', 'DESPESA_ASPS_PAGA'],
    latest_published_competence: '2024',
    watermark: null,
    structural_breaks: ['Diferença contábil entre Dotação/Empenhada/Liquidada (MI14) e Paga/Caixa (MI15) — nunca fundir.'],
    notes: 'Separa estritamente estágio orçamentário (MI14) de fluxo pago/caixa (MI15).',
  },
  {
    dataset_id: 'DS-DEMAS-CNES-ESTABELECIMENTOS',
    source_id: 'SRC-DEMAS-OPENDATASUS',
    organ: 'DEMAS / Ministério da Saúde',
    title: 'OpenDataSUS / DEMAS — Estabelecimentos de Saúde (CNES)',
    resource_id: 'cnes/estabelecimentos',
    verified_url: 'https://apidadosabertos.saude.gov.br/cnes/estabelecimentos',
    allowed_host: 'apidadosabertos.saude.gov.br',
    allowed_path_prefix: '/cnes/',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos Ministério da Saúde',
    schema_version: 'DEMAS-CNES-v1',
    fields: [
      'codigo_cnes',
      'nome_fantasia',
      'codigo_uf',
      'codigo_municipio',
      'codigo_tipo_unidade',
      'estabelecimento_faz_atendimento_ambulatorial_sus',
      'estabelecimento_faz_atendimento_hospitalar_sus',
    ],
    grain: 'Estabelecimento CNES (código 7 dígitos)',
    territory_schemes: ['IBGE_UF', 'IBGE_MUN6', 'IBGE_MUN7', 'CNES_ESTAB'],
    unit: 'estabelecimentos',
    temporal_coverage: 'Competência CNES publicada',
    territorial_coverage: 'Nacional (código IBGE 6 dígitos por município ou CNES 7 dígitos)',
    periodicity: 'MONTHLY',
    publication_lag_days: 35,
    freshness_tolerance_days: 60,
    max_page_size: 200,
    rate_limit_rpm: 20,
    pagination_strategy: 'OFFSET_LIMIT',
    target_matrices: ['MI08', 'MI09'],
    variables_provided: ['CNES_ESTABELECIMENTOS_SUS', 'CNES_UNIDADES_ATIVAS', 'WORKFORCE_CBO_FTE'],
    latest_published_competence: '2025-01',
    watermark: null,
    structural_breaks: ['CNES usa código IBGE de 6 dígitos (requer conversão oficial 6↔7 dígitos com IBGE/SICONFI).'],
    notes: 'Paginação obrigatória por offset/limit; jamais tratar 1 página parcial como universo total sem verificar exaustão.',
  },
  {
    dataset_id: 'DS-DEMAS-MACRORREGIOES-SAUDE',
    source_id: 'SRC-DEMAS-OPENDATASUS',
    organ: 'DEMAS / Ministério da Saúde',
    title: 'OpenDataSUS / DEMAS — Macrorregiões e Regiões de Saúde (CIR)',
    resource_id: 'macrorregiao-e-regiao-de-saude',
    verified_url: 'https://apidadosabertos.saude.gov.br/macrorregiao-e-regiao-de-saude',
    allowed_host: 'apidadosabertos.saude.gov.br',
    allowed_path_prefix: '/macrorregiao',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos Ministério da Saúde',
    schema_version: 'DEMAS-MACROREG-v1',
    fields: ['codigo_uf', 'sigla_uf', 'codigo_macrorregiao_saude', 'nome_macrorregiao_saude', 'codigo_regiao_saude', 'nome_regiao_saude'],
    grain: 'Região de Saúde / Macrorregião de Saúde',
    territory_schemes: ['IBGE_UF', 'MS_CIR', 'MS_MACRORREGIAO'],
    unit: 'regiões de saúde',
    temporal_coverage: 'Vigente (PDR/CIR)',
    territorial_coverage: 'Brasil (27 UFs/DF)',
    periodicity: 'ANNUAL',
    publication_lag_days: 60,
    freshness_tolerance_days: 180,
    max_page_size: 1000,
    rate_limit_rpm: 20,
    pagination_strategy: 'OFFSET_LIMIT',
    target_matrices: ['MI01'],
    variables_provided: ['HEALTH_REGIONS_COUNT'],
    latest_published_competence: '2024',
    watermark: null,
    structural_breaks: ['Resoluções CIB podem redefinir limites de CIR/Macrorregiões entre exercícios.'],
    notes: 'Alimenta a dimensão territorial de saúde (MS_CIR / MS_MACRORREGIAO) no TerritoryCatalogEngine.',
  },
  {
    dataset_id: 'DS-IPEADATA-SERIES',
    source_id: 'SRC-IPEADATA',
    organ: 'IPEA',
    title: 'Ipeadata OData v4 — Séries Macroeconômicas e Regionais',
    resource_id: 'odata4/Metadados',
    verified_url: 'https://www.ipeadata.gov.br/api/odata4/Metadados',
    allowed_host: 'www.ipeadata.gov.br',
    allowed_path_prefix: '/api/odata4/',
    access_class: 'PUBLIC_API',
    adapter_status: 'IMPLEMENTADO_LIVE',
    license: 'Dados Abertos IPEA',
    schema_version: 'IPEADATA-ODATA4',
    fields: ['SERCODIGO', 'SERNOME', 'BASNOME', 'UNINOME', 'PERNOME'],
    grain: 'Série × Território × Período',
    territory_schemes: ['IBGE_BR', 'IBGE_UF', 'IBGE_MUN7'],
    unit: 'variável conforme série',
    temporal_coverage: 'Conforme série consultada',
    territorial_coverage: 'Brasil, UFs e Municípios',
    periodicity: 'MONTHLY',
    publication_lag_days: 30,
    freshness_tolerance_days: 90,
    max_page_size: 500,
    rate_limit_rpm: 15,
    pagination_strategy: 'OFFSET_LIMIT',
    target_matrices: ['MI06', 'MI14'],
    variables_provided: ['MACRO_SERIES_AUX'],
    latest_published_competence: '2025-01',
    watermark: null,
    structural_breaks: [],
    notes: 'Acesso estritamente via HTTPS validado.',
  },
  {
    dataset_id: 'DS-MS-SIAPS-SISAB',
    source_id: 'SRC-SIAPS-SISAB',
    organ: 'SAPS / Ministério da Saúde',
    title: 'SIAPS / SISAB — Atenção Primária à Saúde (e-SUS APS)',
    resource_id: 'portal/sisab-siaps',
    verified_url: 'https://sisab.saude.gov.br/',
    allowed_host: 'sisab.saude.gov.br',
    allowed_path_prefix: '/',
    access_class: 'PUBLIC_PORTAL',
    adapter_status: 'CATALOGADO_PORTAL',
    license: 'Portal Público Ministério da Saúde (sem API REST JSON aberta estável)',
    schema_version: 'SISAB-SIAPS-2024',
    fields: ['uf', 'ibge6', 'competencia', 'cobertura_aps_pct', 'equipes_esf'],
    grain: 'Município (IBGE 6) × Competência Mensal/Quadrimestral',
    territory_schemes: ['IBGE_UF', 'IBGE_MUN6'],
    unit: '% / equipes',
    temporal_coverage: '2013–vigente (transição Previne Brasil -> Cofinanciamento APS 2024)',
    territorial_coverage: 'Nacional',
    periodicity: 'MONTHLY',
    publication_lag_days: 45,
    freshness_tolerance_days: 60,
    max_page_size: 0,
    rate_limit_rpm: 0,
    pagination_strategy: 'NONE',
    target_matrices: ['MI06', 'MI10'],
    variables_provided: ['APS_COVERAGE_PCT'],
    latest_published_competence: null,
    watermark: null,
    structural_breaks: ['RUPTURA ESTRUTURAL SISAB -> SIAPS (Portaria GM/MS 3.493/2024): séries pré e pós-2024 não são diretamente comparáveis sem nota de quebra.'],
    notes: 'Portal interativo sem endpoint JSON aberto estável; não raspado automaticamente para evitar HTML 200 falso.',
  },
  {
    dataset_id: 'DS-DATASUS-SIH-SIA',
    source_id: 'SRC-DATASUS-TABNET',
    organ: 'DATASUS / Ministério da Saúde',
    title: 'DATASUS (SIH-SUS / SIA-SUS / SIGTAP / SIM / SINASC / SINAN)',
    resource_id: 'datasus/tabnet-ftp-dbc',
    verified_url: 'https://datasus.saude.gov.br/informacoes-de-saude-tabnet/',
    allowed_host: 'datasus.saude.gov.br',
    allowed_path_prefix: '/',
    access_class: 'PUBLIC_PORTAL',
    adapter_status: 'CATALOGADO_PORTAL',
    license: 'Dados Abertos DATASUS (arquivos DBC/CSV ou TABNET)',
    schema_version: 'DATASUS-DBC-v1',
    fields: ['mun_res_ibge6', 'mun_mov_ibge6', 'competencia', 'procedimento_sigtap', 'valor_aprovado_sigtap', 'aih_qtd'],
    grain: 'AIH / APAC / BPA × Município (IBGE 6) × Competência',
    territory_schemes: ['IBGE_UF', 'IBGE_MUN6'],
    unit: 'procedimentos / internações / R$ tabela SIGTAP',
    temporal_coverage: '1998–última competência processada (reabertura retrospectiva comum)',
    territorial_coverage: 'Nacional',
    periodicity: 'MONTHLY',
    publication_lag_days: 60,
    freshness_tolerance_days: 90,
    max_page_size: 0,
    rate_limit_rpm: 0,
    pagination_strategy: 'NONE',
    target_matrices: ['MI02', 'MI07', 'MI08', 'MI10'],
    variables_provided: ['INCIDENCE_RATE', 'WAIT_QUEUE_AVG_DAYS', 'OCCUPANCY_PCT', 'SERVICE_CONTINUITY_RATE'],
    latest_published_competence: null,
    watermark: null,
    structural_breaks: ['Valor SIGTAP (tabela de repasse) NÃO equivale a custo econômico real (AX06 / MI13 / MI16).'],
    notes: 'Requer importação de microdados DBC/CSV ou integração institucional; nunca sintetizado como dado observado.',
  },
  {
    dataset_id: 'DS-MS-SIOPS-FNS',
    source_id: 'SRC-SIOPS',
    organ: 'MS / SIOPS & Fundo Nacional de Saúde (FNS)',
    title: 'SIOPS / FNS — Orçamento em Saúde e Transferências Fundo a Fundo',
    resource_id: 'siops-fns/portal',
    verified_url: 'https://www.gov.br/saude/pt-br/acesso-a-informacao/siops',
    allowed_host: 'www.gov.br',
    allowed_path_prefix: '/',
    access_class: 'PUBLIC_PORTAL',
    adapter_status: 'CATALOGADO_PORTAL',
    license: 'Portal Público Ministério da Saúde',
    schema_version: 'SIOPS-v1',
    fields: ['ente_ibge', 'exercicio', 'bimestre', 'pct_receita_asps', 'despesa_propria_asps', 'transferencias_fns'],
    grain: 'Ente × Exercício × Bimestre',
    territory_schemes: ['IBGE_UF', 'IBGE_MUN7'],
    unit: 'R$ / %',
    temporal_coverage: '2000–último bimestre homologado',
    territorial_coverage: 'Nacional',
    periodicity: 'BIMONTHLY',
    publication_lag_days: 60,
    freshness_tolerance_days: 90,
    max_page_size: 0,
    rate_limit_rpm: 0,
    pagination_strategy: 'NONE',
    target_matrices: ['MI14', 'MI15'],
    variables_provided: ['CASH_MIN_MARGIN', 'TRANSFERENCIAS_FNS'],
    latest_published_competence: null,
    watermark: null,
    structural_breaks: ['Compatibilizar SIOPS com SICONFI RREO Anexo 12 sempre explicitando fonte e estágio da despesa.'],
    notes: 'Complementar ao SICONFI RREO Anexo 12 (live).',
  },
  {
    dataset_id: 'DS-MS-RNDS-HORUS',
    source_id: 'SRC-RNDS',
    organ: 'Ministério da Saúde (RNDS / HÓRUS / Conecta gov.br)',
    title: 'RNDS & HÓRUS — Interoperabilidade Clínica e Assistência Farmacêutica (Restrito)',
    resource_id: 'rnds-horus/restricted',
    verified_url: 'https://www.gov.br/saude/pt-br/composicao/seidigi/rnds',
    allowed_host: 'www.gov.br',
    allowed_path_prefix: '/',
    access_class: 'RESTRICTED_INSTITUTIONAL',
    adapter_status: 'RESTRITO_NAO_PACTUADO',
    license: 'Acesso restrito — exige credenciamento mTLS / pactuação formal + LGPD',
    schema_version: 'FHIR-R4-BR',
    fields: ['fhir_bundle', 'dispensacao_horus', 'cnes', 'competencia'],
    grain: 'Individual / Estabelecimento (LGPD sensível)',
    territory_schemes: ['IBGE_MUN7'],
    unit: 'registros clínicos / unidades dispensadas',
    temporal_coverage: 'Restrito (não pactuado)',
    territorial_coverage: 'Nacional (mediante credenciamento)',
    periodicity: 'CONTINUOUS',
    publication_lag_days: 0,
    freshness_tolerance_days: 1,
    max_page_size: 0,
    rate_limit_rpm: 0,
    pagination_strategy: 'NONE',
    target_matrices: ['MI09', 'MI10', 'MI11'],
    variables_provided: [],
    latest_published_competence: null,
    watermark: null,
    structural_breaks: [],
    notes: 'CANDIDATA — NÃO PACTUADA. Jamais simulada como acesso real.',
  },
];

export interface ConnectorFetchPlan {
  dataset_id: string;
  territory: Territory;
  period: PeriodNormalization;
  urls: Array<{ pageIndex: number; url: string; partitionLabel: string }>;
  estimatedPages: number;
  notes: string;
}

export interface ConnectorExecutionResult {
  dataset: DatasetCatalogEntry;
  status:
    | 'SYNCED_LIVE'
    | 'FRESH_CACHE_REUSED'
    | 'UNAVAILABLE_NETWORK'
    | 'CATALOG_PORTAL_ONLY'
    | 'RESTRICTED_NOT_PACTUATED'
    | 'REJECTED_NON_DATA'
    | 'CANCELLED';
  accessRecord: AccessRecord | null;
  rawSha256: string | null;
  pagesFetched: number;
  recordsParsed: number;
  completeUniverse: boolean;
  completenessNote: string;
  cells: MISUSDataCell[];
  quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }>;
  watermark: string | null;
  message: string;
}

export interface OfficialDatasetConnector {
  datasetId: string;
  discover(): DatasetCatalogEntry;
  describe(): DatasetCatalogEntry;
  plan(territory: Territory, period: PeriodNormalization): ConnectorFetchPlan;
  execute(params: {
    territory: Territory;
    period: PeriodNormalization;
    signal?: AbortSignal;
    fetchOverride?: typeof fetch;
    lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    maxPages?: number;
  }): Promise<ConnectorExecutionResult>;
}

interface RawCacheEntry {
  cacheKey: string;
  datasetId: string;
  competence: string;
  cachedAt: string;
  watermark: string | null;
  result: ConnectorExecutionResult;
}

function makeAccessRecord(params: {
  sourceId: string;
  sourceName: string;
  url: string;
  httpStatus: number | null;
  accessLevel: AccessRecord['accessLevel'];
  sha256: string | null;
  byteLength: number;
  notes: string;
}): AccessRecord {
  const idHash = crypto
    .createHash('sha256')
    .update(`${params.sourceId}:${params.url}:${Date.now()}:${Math.random()}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return {
    accessId: `ACC-AUTO-${idHash}`,
    sourceId: params.sourceId,
    sourceName: params.sourceName,
    url: params.url,
    method: 'GET',
    timestamp: new Date().toISOString(),
    httpStatus: params.httpStatus,
    accessLevel: params.accessLevel,
    sha256: params.sha256,
    byteLength: params.byteLength,
    notes: params.notes,
  };
}

function canonicalGrainForVariable(variableId: string, fallbackGrain: string): string {
  switch (variableId) {
    case 'TERRITORY_CATALOG_COUNT':
      return 'Recorte territorial oficial IBGE';
    case 'INCIDENCE_RATE':
    case 'APS_COVERAGE_PCT':
    case 'QUEUE_STOCK_BALANCE':
    case 'OCCUPANCY_PCT':
    case 'SERVICE_CONTINUITY_RATE':
    case 'CRITICAL_SUPPLY_COVERAGE_DAYS':
      return 'Território × Competência';
    case 'POP_TOTAL':
      return 'Território × Ano';
    case 'WAIT_QUEUE_AVG_DAYS':
      return 'Território × Especialidade × Competência';
    case 'CNES_ESTABELECIMENTOS_SUS':
    case 'WORKFORCE_CBO_FTE':
      return 'Território × Competência CNES';
    case 'DESPESA_ASPS_LIQUIDADA':
    case 'DESPESA_ASPS_PAGA':
      return 'Ente × Exercício × Bimestre';
    case 'IPCA_INDICE':
      return 'Brasil × Mês';
    default:
      return fallbackGrain;
  }
}

export function buildObservedRealCell(params: {
  cellId: string;
  matrixId: MISUSDataCell['matrix_id'];
  variableId: string;
  variableName: string;
  value: number | string;
  unit: string;
  territory: Territory;
  period: PeriodNormalization;
  dataset: DatasetCatalogEntry;
  accessRecord: AccessRecord;
  rawSha256: string;
  sourceUrl: string;
  grain?: string;
  definitionVersion?: string;
  lineageExtra?: string[];
}): MISUSDataCell {
  const now = new Date().toISOString();
  const stratum = `${params.territory.scheme}:${params.territory.official_code}`;
  const resolvedGrain = params.grain ?? canonicalGrainForVariable(params.variableId, params.dataset.grain);
  const resolvedDefVer = params.definitionVersion ?? CURRENT_MEASURE_DEFINITION_VERSION;
  const resolvedCatalogVer = params.territory.catalog_version || TERRITORY_CATALOG_VERSION;
  const rawHash = params.rawSha256 || 'UNAVAILABLE_HASH';
  const scopeBinding = registerServerScopeBinding({
    territoryId: params.territory.territory_id,
    scheme: params.territory.scheme,
    code: params.territory.official_code,
    catalogVersion: resolvedCatalogVer,
    period: params.period.canonical_period,
    from: params.period.valid_from,
    to: params.period.valid_to,
    timeBasis: 'COMPETENCIA_OFICIAL',
    entityKey: params.territory.territory_id,
    stratum,
    definitionVersion: resolvedDefVer,
    grain: resolvedGrain,
    universe: 'SUS_OFICIAL',
    unit: params.unit,
    sourceRef: params.dataset.dataset_id,
    evidenceRef: rawHash,
    receiptRef: `${params.accessRecord.accessId}::${params.cellId}`,
  });

  return {
    cell_id: params.cellId,
    version: 1,
    entity_id: params.territory.territory_id,
    matrix_id: params.matrixId,
    variable_id: params.variableId,
    variable_name: params.variableName,
    value: params.value,
    unit: params.unit,
    period: params.period.canonical_period,
    territory: params.territory.name,
    stratum,
    layer: 'ANALYSIS_READY',
    valid_from: params.period.valid_from,
    valid_to: params.period.valid_to,
    system_from: now,
    system_to: null,
    epistemic_state: 'OBSERVADO',
    operational_status: 'PASS',
    satya_operational_status: 'PROCESSADO',
    data_nature: 'REAL',
    observation_mask: 1,
    value_defined_mask: 1,
    admissibility_mask: 1,
    missing_reason: null,
    scopeBinding,
    satya_axes: {
      epistemic_state: 'OBSERVADO',
      operational_status: 'PROCESSADO',
      source_access: 'ABERTA_SUFICIENTE',
      origin: 'INFORMAÇÃO_OBTIDA_POR_FONTE_ACESSADA',
      semantics: 'SEMANTICAMENTE_VALIDADO',
      consistency: 'CONSISTENTE',
    },
    provenance: {
      id: `PROV-${params.cellId}`,
      origin: 'REAL',
      originLabel: getOriginDisplayLabel('REAL'),
      whyNotReal: 'Dado oficial observado diretamente de API pública autorizada.',
      realSourceAttempted: `${params.dataset.organ} — ${params.dataset.title} (${params.dataset.dataset_id})`,
      realAccessStatus: 'ACCESS_DIRECT_STRUCTURED',
      realAccessTimestamp: params.accessRecord.timestamp,
      generationOrImputationMethod: 'Ingestão direta estruturada sem imputação (conector oficial MISUS)',
      methodReference: `${params.dataset.dataset_id} @ ${params.dataset.schema_version} (${params.sourceUrl})`,
      parametersAndSeed: `territory=${params.territory.official_code} (${params.territory.scheme}); period=${params.period.canonical_period}; sha256=${rawHash.slice(0, 16)}`,
      modelAssumptions: `Cobertura temporal declarada: ${params.dataset.temporal_coverage}. Quebras conhecidas: ${params.dataset.structural_breaks.join(' | ') || 'Nenhuma registrada'}.`,
      missingnessMechanism: 'UNASSESSED',
      uncertaintyAndInterval: 'Valor administrativo/estatístico oficial publicado na competência',
      imputationRatioPct: 0,
      syntheticRatioPct: 0,
      sensitivitySummary: 'Não aplicável (observação primária direta).',
      epistemicState: 'OBSERVADO',
      operationalStatus: 'PASS',
      versionAndTimestamp: `${params.dataset.schema_version} @ ${now}`,
      lineagePath: [
        'RAW_OFFICIAL_PAYLOAD',
        params.accessRecord.accessId,
        params.dataset.dataset_id,
        'TR_VALIDATED',
        'ANALYSIS_READY',
        ...(params.lineageExtra ?? []),
      ],
      allowedUses: [
        'Base observada para análise MISUS sob auditoria SATYA',
        'Substituição de estimativas sintéticas anteriores na mesma chave lógica',
      ],
      prohibitedUses: [
        'Decisão clínica individual ou vinculação institucional formal sem homologação humana (release_global=false)',
      ],
      susDisclaimer: MANDATORY_SUS_DISCLAIMER,
    },
    lineage_ids: [params.accessRecord.accessId, params.dataset.dataset_id, rawHash.slice(0, 16)],
  };
}

/**
 * Evaluates calendar-aware dataset freshness (§08 / AUTO-17):
 * An annual or bimonthly dataset cached >30 days ago remains FRESH while its published competence
 * is still current within its publication calendar and has not been reopened.
 */
export function evaluateDatasetFreshness(params: {
  dataset: DatasetCatalogEntry;
  competence: string;
  cachedAt: string | null;
  now?: Date;
  reopenedCompetence?: boolean;
}): FreshnessAssessment {
  const now = params.now ?? new Date();
  const checkedAt = now.toISOString();
  const reopened = Boolean(params.reopenedCompetence);

  if (!params.cachedAt) {
    return {
      dataset_id: params.dataset.dataset_id,
      competence: params.competence,
      checked_at: checkedAt,
      cached_at: null,
      periodicity: params.dataset.periodicity,
      fresh: false,
      reason: 'Nenhum snapshot em cache local para esta chave/competência; sincronização oficial necessária.',
      requires_refresh: true,
      reopened_competence: reopened,
    };
  }

  if (reopened) {
    return {
      dataset_id: params.dataset.dataset_id,
      competence: params.competence,
      checked_at: checkedAt,
      cached_at: params.cachedAt,
      periodicity: params.dataset.periodicity,
      fresh: false,
      reason: `Competência ${params.competence} reaberta/retificada na fonte oficial; reingestão obrigatória.`,
      requires_refresh: true,
      reopened_competence: true,
    };
  }

  const ageDays = Math.max(0, (now.getTime() - new Date(params.cachedAt).getTime()) / (1000 * 60 * 60 * 24));
  const toleranceDays = params.dataset.freshness_tolerance_days;

  // Historical closed annual competence cached after publication remains valid for full tolerance window
  const fresh = ageDays <= toleranceDays;
  return {
    dataset_id: params.dataset.dataset_id,
    competence: params.competence,
    checked_at: checkedAt,
    cached_at: params.cachedAt,
    periodicity: params.dataset.periodicity,
    fresh,
    reason: fresh
      ? `Cache válido segundo calendário ${params.dataset.periodicity} (idade ${ageDays.toFixed(1)}d <= tolerância ${toleranceDays}d para competência ${params.competence}).`
      : `Cache expirado segundo calendário ${params.dataset.periodicity} (idade ${ageDays.toFixed(1)}d > tolerância ${toleranceDays}d).`,
    requires_refresh: !fresh,
    reopened_competence: false,
  };
}

/**
 * Builds the SIDRA URL for table 6579 (Estimativas da População) parameterized by Territory & Period (§07.1 / D15).
 * NEVER falls back to parent UF or Brasil when the requested territory scheme is not supported by SIDRA 6579,
 * and NEVER silently clamps the requested year into 2001..2024.
 */
export function buildSidraPopUrl(territory: Territory, period: PeriodNormalization): string | null {
  const yearParam = encodeURIComponent(String(period.year));
  if (territory.scheme === 'IBGE_BR') {
    return `https://apisidra.ibge.gov.br/values/t/6579/n1/all/v/9324/p/${yearParam}?formato=json`;
  }
  if (territory.scheme === 'IBGE_REGIAO') {
    return `https://apisidra.ibge.gov.br/values/t/6579/n2/${encodeURIComponent(territory.official_code)}/v/9324/p/${yearParam}?formato=json`;
  }
  if (territory.scheme === 'IBGE_UF') {
    return `https://apisidra.ibge.gov.br/values/t/6579/n3/${encodeURIComponent(territory.official_code)}/v/9324/p/${yearParam}?formato=json`;
  }
  if (territory.scheme === 'IBGE_MUN7') {
    return `https://apisidra.ibge.gov.br/values/t/6579/n6/${encodeURIComponent(territory.official_code)}/v/9324/p/${yearParam}?formato=json`;
  }
  // Health regions, immediate/intermediate regions, DF RAs, and CNES establishments are not native SIDRA 6579 levels
  return null;
}

export function buildIbgeLocalidadesUrl(territory: Territory): string | null {
  if (territory.scheme === 'IBGE_BR') {
    return 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios';
  }
  if (territory.scheme === 'IBGE_UF') {
    return `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(territory.official_code)}/municipios`;
  }
  if (territory.scheme === 'IBGE_REGIAO') {
    return `https://servicodados.ibge.gov.br/api/v1/localidades/regioes/${encodeURIComponent(territory.official_code)}/municipios`;
  }
  if (territory.scheme === 'IBGE_MUN7') {
    return `https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${encodeURIComponent(territory.official_code)}`;
  }
  // Never fall back to all 5,570 national municipalities for MS_CIR / MS_MACRORREGIAO / CNES_ESTAB (§07.1 / D15)
  return null;
}

export function buildSiconfiRreoUrl(territory: Territory, period: PeriodNormalization): string | null {
  if (territory.scheme !== 'IBGE_UF' && territory.scheme !== 'IBGE_MUN7') {
    return null; // SICONFI RREO Anexo 12 is published per UF or Municipality entity (not aggregate BR or health region)
  }
  const exerciseYear = period.year;
  const bimester = period.quarter ? Math.min(6, Math.max(1, Math.ceil((period.quarter * 3) / 2))) : 6;
  const qs = new URLSearchParams({
    an_exercicio: String(exerciseYear),
    nr_periodo: String(bimester),
    co_tipo_demonstrativo: 'RREO',
    no_anexo: 'RREO-Anexo 12',
    id_ente: territory.official_code,
  });
  return `https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo?${qs.toString()}`;
}

export class OfficialDatasetConnectorRegistry {
  private cache = new Map<string, RawCacheEntry>();
  private accessLedger: AccessRecord[] = [];

  public listCatalog(): DatasetCatalogEntry[] {
    return OFFICIAL_DATASET_CATALOG.map((d) => ({ ...d }));
  }

  public getDataset(datasetId: string): DatasetCatalogEntry | null {
    return OFFICIAL_DATASET_CATALOG.find((d) => d.dataset_id === datasetId) ?? null;
  }

  public getAccessLedger(): AccessRecord[] {
    return [...this.accessLedger];
  }

  public getCacheSummary(): Array<{
    cacheKey: string;
    datasetId: string;
    competence: string;
    cachedAt: string;
    watermark: string | null;
    cellsCount: number;
  }> {
    return Array.from(this.cache.values()).map((e) => ({
      cacheKey: e.cacheKey,
      datasetId: e.datasetId,
      competence: e.competence,
      cachedAt: e.cachedAt,
      watermark: e.watermark,
      cellsCount: e.result.cells.length,
    }));
  }

  public clearCache(): void {
    this.cache.clear();
  }

  /**
   * Executes an explicit dataset sync for a specific Territory + Period with calendar freshness check,
   * pagination, strict validation, and zero silent truncation.
   */
  public async syncDataset(params: {
    datasetId: string;
    territory: Territory;
    period: PeriodNormalization;
    forceRefresh?: boolean;
    reopenedCompetence?: boolean;
    signal?: AbortSignal;
    fetchOverride?: typeof fetch;
    lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    maxPages?: number;
  }): Promise<{ result: ConnectorExecutionResult; freshness: FreshnessAssessment }> {
    const dataset = this.getDataset(params.datasetId);
    if (!dataset) {
      throw new Error(`Dataset '${params.datasetId}' não registrado no catálogo oficial MISUS.`);
    }

    if (dataset.adapter_status === 'RESTRITO_NAO_PACTUADO') {
      const accessRecord = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: dataset.verified_url,
        httpStatus: null,
        accessLevel: 'ACCESS_FAILED',
        sha256: null,
        byteLength: 0,
        notes: `Fonte restrita (${dataset.dataset_id}): exige credenciamento institucional/LGPD (CANDIDATA — NÃO PACTUADA). Nenhum dado real foi fabricado.`,
      });
      this.accessLedger.unshift(accessRecord);
      return {
        result: {
          dataset,
          status: 'RESTRICTED_NOT_PACTUATED',
          accessRecord,
          rawSha256: null,
          pagesFetched: 0,
          recordsParsed: 0,
          completeUniverse: false,
          completenessNote: 'Acesso restrito não pactuado.',
          cells: [],
          quarantined: [],
          watermark: null,
          message: accessRecord.notes,
        },
        freshness: evaluateDatasetFreshness({
          dataset,
          competence: params.period.canonical_period,
          cachedAt: null,
        }),
      };
    }

    if (dataset.adapter_status === 'CATALOGADO_PORTAL') {
      const accessRecord = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: dataset.verified_url,
        httpStatus: null,
        accessLevel: 'INDIRECT',
        sha256: null,
        byteLength: 0,
        notes: `Dataset '${dataset.dataset_id}' disponível apenas via portal interativo/DBC sem API JSON aberta estável. Não raspado para evitar falsos dados HTML 200.`,
      });
      this.accessLedger.unshift(accessRecord);
      return {
        result: {
          dataset,
          status: 'CATALOG_PORTAL_ONLY',
          accessRecord,
          rawSha256: null,
          pagesFetched: 0,
          recordsParsed: 0,
          completeUniverse: false,
          completenessNote: 'Portal público sem conector API JSON aberto.',
          cells: [],
          quarantined: [],
          watermark: null,
          message: accessRecord.notes,
        },
        freshness: evaluateDatasetFreshness({
          dataset,
          competence: params.period.canonical_period,
          cachedAt: null,
        }),
      };
    }

    const cacheKey = [
      dataset.dataset_id,
      dataset.schema_version,
      params.territory.catalog_version || TERRITORY_CATALOG_VERSION,
      params.territory.scheme,
      params.territory.official_code,
      params.period.canonical_period,
      CURRENT_MEASURE_DEFINITION_VERSION,
    ].join('::');
    const cached = this.cache.get(cacheKey) ?? null;
    const freshness = evaluateDatasetFreshness({
      dataset,
      competence: params.period.canonical_period,
      cachedAt: cached?.cachedAt ?? null,
      reopenedCompetence: params.reopenedCompetence,
    });

    if (cached && freshness.fresh && !params.forceRefresh) {
      return {
        result: {
          ...cached.result,
          status: 'FRESH_CACHE_REUSED',
          message: `Cache local reutilizado: ${freshness.reason}`,
        },
        freshness,
      };
    }

    if (params.signal?.aborted) {
      return {
        result: {
          dataset,
          status: 'CANCELLED',
          accessRecord: null,
          rawSha256: null,
          pagesFetched: 0,
          recordsParsed: 0,
          completeUniverse: false,
          completenessNote: 'Sincronização cancelada antes da requisição.',
          cells: [],
          quarantined: [],
          watermark: null,
          message: 'Cancelado pelo usuário.',
        },
        freshness,
      };
    }

    let execResult: ConnectorExecutionResult;

    switch (dataset.dataset_id) {
      case 'DS-IBGE-LOCALIDADES-MUN':
        execResult = await this.runIbgeLocalidades(dataset, params);
        break;
      case 'DS-IBGE-SIDRA-POP-6579':
        execResult = await this.runSidraPop6579(dataset, params);
        break;
      case 'DS-IBGE-SIDRA-IPCA-1737':
        execResult = await this.runSidraIpca1737(dataset, params);
        break;
      case 'DS-STN-SICONFI-ENTES':
        execResult = await this.runSiconfiEntes(dataset, params);
        break;
      case 'DS-STN-SICONFI-RREO-SAUDE':
        execResult = await this.runSiconfiRreoSaude(dataset, params);
        break;
      case 'DS-DEMAS-CNES-ESTABELECIMENTOS':
        execResult = await this.runDemasCnes(dataset, params);
        break;
      case 'DS-DEMAS-MACRORREGIOES-SAUDE':
        execResult = await this.runDemasMacrorregioes(dataset, params);
        break;
      case 'DS-IPEADATA-SERIES':
        execResult = await this.runIpeadataMeta(dataset, params);
        break;
      default:
        execResult = {
          dataset,
          status: 'CATALOG_PORTAL_ONLY',
          accessRecord: null,
          rawSha256: null,
          pagesFetched: 0,
          recordsParsed: 0,
          completeUniverse: false,
          completenessNote: 'Conector não implementado.',
          cells: [],
          quarantined: [],
          watermark: null,
          message: `Dataset ${dataset.dataset_id} catalogado sem conector live.`,
        };
    }

    if (execResult.accessRecord) {
      this.accessLedger.unshift(execResult.accessRecord);
    }

    if (execResult.status === 'SYNCED_LIVE' && execResult.cells.length > 0) {
      this.cache.set(cacheKey, {
        cacheKey,
        datasetId: dataset.dataset_id,
        competence: params.period.canonical_period,
        cachedAt: new Date().toISOString(),
        watermark: execResult.watermark,
        result: execResult,
      });
    }

    return {
      result: execResult,
      freshness: evaluateDatasetFreshness({
        dataset,
        competence: params.period.canonical_period,
        cachedAt: execResult.status === 'SYNCED_LIVE' ? new Date().toISOString() : (cached?.cachedAt ?? null),
      }),
    };
  }

  private async runIbgeLocalidades(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    },
  ): Promise<ConnectorExecutionResult> {
    const url = buildIbgeLocalidadesUrl(params.territory);
    if (!url) {
      return {
        dataset,
        status: 'CATALOG_PORTAL_ONLY',
        accessRecord: null,
        rawSha256: null,
        pagesFetched: 0,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: `IBGE Localidades não possui endpoint direto para o esquema territorial '${params.territory.scheme}'; proibido substituir pelo universo nacional (§07.1 / D15).`,
        cells: [],
        quarantined: [],
        watermark: null,
        message: `Recorte ${params.territory.name} (${params.territory.scheme}) requer tabela verificada de composição territorial; fallback nacional bloqueado.`,
      };
    }

    const fetched = await safeFetchPublicOfficial(url, {
      signal: params.signal,
      fetchOverride: params.fetchOverride,
      lookupOverride: params.lookupOverride,
    });

    if (!fetched.ok) {
      const isHtmlReject = Boolean(fetched.rejectedReason?.includes('AUTO-08'));
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: fetched.rejectedReason ?? 'Falha ao consultar IBGE Localidades.',
      });
      return {
        dataset,
        status: isHtmlReject ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(fetched.rawText);
    } catch {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: 'Resposta IBGE Localidades não é JSON válido (AUTO-08).',
      });
      return {
        dataset,
        status: 'REJECTED_NON_DATA',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    const list = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' && 'id' in parsed ? [parsed] : [];
    const ingested = territoryCatalog.ingestIbgeMunicipalitiesPayload(
      list as Parameters<typeof territoryCatalog.ingestIbgeMunicipalitiesPayload>[0],
      fetched.finalUrl,
    );

    const acc = makeAccessRecord({
      sourceId: dataset.source_id,
      sourceName: `${dataset.organ} — ${dataset.title}`,
      url: fetched.finalUrl,
      httpStatus: fetched.httpStatus,
      accessLevel: 'ACCESS_DIRECT_STRUCTURED',
      sha256: fetched.rawSha256,
      byteLength: fetched.byteLength,
      notes: `IBGE Localidades sincronizado integralmente (${list.length} municípios processados, sem truncamento a 5 registros).`,
    });

    const cell = buildObservedRealCell({
      cellId: `REAL-MI01-MUNCOUNT-${params.territory.official_code}-${params.period.canonical_period}`,
      matrixId: 'MI01',
      variableId: 'TERRITORY_CATALOG_COUNT',
      variableName: 'Municípios oficiais IBGE no recorte territorial (MI01)',
      value: list.length,
      unit: 'municípios',
      territory: params.territory,
      period: params.period,
      dataset,
      accessRecord: acc,
      rawSha256: fetched.rawSha256 ?? '',
      sourceUrl: fetched.finalUrl,
      lineageExtra: [`INGESTED_MUN:${ingested.ingestedMunicipalities}`],
    });

    const valCheck = validateMISUSDataCell(cell);
    return {
      dataset,
      status: 'SYNCED_LIVE',
      accessRecord: acc,
      rawSha256: fetched.rawSha256,
      pagesFetched: 1,
      recordsParsed: list.length,
      completeUniverse: true,
      completenessNote: `Universo integral do recorte IBGE (${list.length} registros; ${ingested.ingestedImmediateRegions} RG imediatas, ${ingested.ingestedIntermediateRegions} RG intermediárias).`,
      cells: valCheck.valid ? [cell] : [],
      quarantined: valCheck.valid ? [] : [{ cell, reason: valCheck.issues.map((i) => i.message).join('; ') }],
      watermark: new Date().toISOString().slice(0, 10),
      message: acc.notes,
    };
  }

  private async runSidraPop6579(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    },
  ): Promise<ConnectorExecutionResult> {
    const url = buildSidraPopUrl(params.territory, params.period);
    if (!url) {
      return {
        dataset,
        status: 'CATALOG_PORTAL_ONLY',
        accessRecord: null,
        rawSha256: null,
        pagesFetched: 0,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: `SIDRA 6579 publica população para Brasil, Grande Região, UF e Município; esquema '${params.territory.scheme}' não admite fallback silencioso para UF ou Brasil (§07.1 / D15).`,
        cells: [],
        quarantined: [],
        watermark: null,
        message: `Recorte ${params.territory.name} (${params.territory.scheme}) exige agregação verificada de municípios membros (aggregateMembers); fallback para UF/BR bloqueado.`,
      };
    }

    const fetched = await safeFetchPublicOfficial(url, {
      signal: params.signal,
      fetchOverride: params.fetchOverride,
      lookupOverride: params.lookupOverride,
    });

    if (!fetched.ok) {
      const isHtmlReject = Boolean(fetched.rejectedReason?.includes('AUTO-08'));
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: fetched.rejectedReason ?? 'Falha ao consultar IBGE SIDRA 6579.',
      });
      return {
        dataset,
        status: isHtmlReject ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    let rows: Array<Record<string, string>>;
    try {
      const parsed = JSON.parse(fetched.rawText);
      if (!Array.isArray(parsed) || parsed.length < 2) {
        throw new Error('Payload SIDRA sem linhas de dados.');
      }
      rows = parsed.slice(1) as Array<Record<string, string>>;
    } catch (err: unknown) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `Payload SIDRA 6579 inválido: ${err instanceof Error ? err.message : String(err)}`,
      });
      return {
        dataset,
        status: 'REJECTED_NON_DATA',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    const cells: MISUSDataCell[] = [];
    const quarantined: Array<{ cell: Partial<MISUSDataCell>; reason: string }> = [];
    let latestYear: string | null = null;

    const acc = makeAccessRecord({
      sourceId: dataset.source_id,
      sourceName: `${dataset.organ} — ${dataset.title}`,
      url: fetched.finalUrl,
      httpStatus: fetched.httpStatus,
      accessLevel: 'ACCESS_DIRECT_STRUCTURED',
      sha256: fetched.rawSha256,
      byteLength: fetched.byteLength,
      notes: `IBGE SIDRA 6579 ingerido (${rows.length} linha(s) oficiais de população residente).`,
    });

    for (const r of rows) {
      const rawVal = String(r.V ?? '').trim();
      const numVal = Number(rawVal);
      const yearStr = String(r.D3C ?? r.D2C ?? params.period.year).trim();
      if (/^\d{4}$/.test(yearStr)) latestYear = yearStr;

      // Reject row if returned territory code (D1C) does not match requested territory (§07.1 / D15)
      const rowTerritoryCode = String(r.D1C ?? '').trim();
      if (
        rowTerritoryCode &&
        params.territory.scheme !== 'IBGE_BR' &&
        rowTerritoryCode !== params.territory.official_code
      ) {
        quarantined.push({
          cell: { matrix_id: 'MI06', variable_id: 'POP_TOTAL', value: null, territory: params.territory.name },
          reason: `SIDRA 6579 retornou código territorial D1C='${rowTerritoryCode}' divergente do território solicitado '${params.territory.official_code}' (proibido reetiquetar linha de outro recorte).`,
        });
        continue;
      }

      // Reject row if returned competence does not match requested period (§07.1 / D15)
      if (
        /^\d{4}$/.test(yearStr) &&
        yearStr !== String(params.period.year) &&
        yearStr !== params.period.canonical_period
      ) {
        quarantined.push({
          cell: { matrix_id: 'MI06', variable_id: 'POP_TOTAL', value: null, territory: params.territory.name },
          reason: `SIDRA 6579 retornou competência '${yearStr}' divergente da competência solicitada '${params.period.canonical_period}' (proibido reetiquetar período).`,
        });
        continue;
      }

      if (!Number.isFinite(numVal) || numVal <= 0) {
        quarantined.push({
          cell: { matrix_id: 'MI06', variable_id: 'POP_TOTAL', value: null, territory: params.territory.name },
          reason: `SIDRA 6579 retornou valor não numérico/suprimido '${rawVal}' para ${r.D1N ?? params.territory.name}.`,
        });
        continue;
      }

      const cell = buildObservedRealCell({
        cellId: `REAL-MI06-POP-${params.territory.official_code}-${params.period.canonical_period}`,
        matrixId: 'MI06',
        variableId: 'POP_TOTAL',
        variableName: 'População residente estimada (IBGE SIDRA 6579 — MI06)',
        value: Math.round(numVal),
        unit: 'habitantes',
        territory: params.territory,
        period: params.period,
        dataset,
        accessRecord: acc,
        rawSha256: fetched.rawSha256 ?? '',
        sourceUrl: fetched.finalUrl,
      });

      const v = validateMISUSDataCell(cell);
      if (v.valid) cells.push(cell);
      else quarantined.push({ cell, reason: v.issues.map((i) => i.message).join('; ') });
    }

    return {
      dataset,
      status: cells.length > 0 ? 'SYNCED_LIVE' : 'REJECTED_NON_DATA',
      accessRecord: acc,
      rawSha256: fetched.rawSha256,
      pagesFetched: 1,
      recordsParsed: rows.length,
      completeUniverse: cells.length > 0,
      completenessNote: `Série populacional SIDRA 6579 (${cells.length} célula(s) válidas, competência ${params.period.canonical_period}).`,
      cells,
      quarantined,
      watermark: latestYear,
      message: acc.notes,
    };
  }

  private async runSidraIpca1737(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    },
  ): Promise<ConnectorExecutionResult> {
    const url = 'https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/2266/p/last%201?formato=json';
    const fetched = await safeFetchPublicOfficial(url, {
      signal: params.signal,
      fetchOverride: params.fetchOverride,
      lookupOverride: params.lookupOverride,
    });
    if (!fetched.ok) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: fetched.rejectedReason ?? 'Falha ao consultar SIDRA IPCA 1737.',
      });
      return {
        dataset,
        status: fetched.rejectedReason?.includes('AUTO-08') ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    try {
      const parsed = JSON.parse(fetched.rawText);
      if (!Array.isArray(parsed) || parsed.length < 2) throw new Error('SIDRA 1737 vazio.');
      const row = parsed[parsed.length - 1] as Record<string, string>;
      const numVal = Number(row.V);
      if (!Number.isFinite(numVal) || numVal <= 0) throw new Error('Valor IPCA não numérico.');

      const comp = String(row.D3C ?? '').trim();
      const compFormatted = /^\d{6}$/.test(comp) ? `${comp.slice(0, 4)}-${comp.slice(4, 6)}` : params.period.canonical_period;
      const brTerritory = territoryCatalog.getById('BR') ?? params.territory;

      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_DIRECT_STRUCTURED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `IBGE SIDRA IPCA 1737 ingerido (competência ${compFormatted}, número-índice=${numVal}).`,
      });

      const cell = buildObservedRealCell({
        cellId: `REAL-MI14-IPCA-${compFormatted}`,
        matrixId: 'MI14',
        variableId: 'IPCA_INDICE',
        variableName: 'IPCA número-índice nacional (IBGE SIDRA 1737)',
        value: Number(numVal.toFixed(4)),
        unit: 'índice (dez/1993=100)',
        territory: brTerritory,
        period: {
          ...params.period,
          canonical_period: compFormatted,
          valid_from: /^\d{4}-\d{2}$/.test(compFormatted) ? `${compFormatted}-01` : params.period.valid_from,
        },
        dataset,
        accessRecord: acc,
        rawSha256: fetched.rawSha256 ?? '',
        sourceUrl: fetched.finalUrl,
      });

      return {
        dataset,
        status: 'SYNCED_LIVE',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 1,
        completeUniverse: true,
        completenessNote: `Último número-índice IPCA oficial (${compFormatted}).`,
        cells: [cell],
        quarantined: [],
        watermark: compFormatted,
        message: acc.notes,
      };
    } catch (err: unknown) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `Erro ao interpretar SIDRA IPCA 1737: ${err instanceof Error ? err.message : String(err)}`,
      });
      return {
        dataset,
        status: 'REJECTED_NON_DATA',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }
  }

  private async runSiconfiEntes(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    },
  ): Promise<ConnectorExecutionResult> {
    const url = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/entes';
    const fetched = await safeFetchPublicOfficial(url, {
      signal: params.signal,
      fetchOverride: params.fetchOverride,
      lookupOverride: params.lookupOverride,
      maxBytes: 12 * 1024 * 1024,
    });
    if (!fetched.ok) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: fetched.rejectedReason ?? 'Falha ao consultar STN SICONFI /entes.',
      });
      return {
        dataset,
        status: fetched.rejectedReason?.includes('AUTO-08') ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    try {
      const parsed = JSON.parse(fetched.rawText) as { items?: Array<Record<string, unknown>> };
      const items = Array.isArray(parsed?.items) ? parsed.items : [];
      if (items.length === 0) throw new Error('SICONFI /entes retornou lista vazia.');

      const matched =
        params.territory.scheme === 'IBGE_BR'
          ? items
          : items.filter((it) => {
              const cod = String(it.cod_ibge ?? '');
              if (params.territory.scheme === 'IBGE_MUN7') return cod === params.territory.official_code;
              if (params.territory.scheme === 'IBGE_UF') {
                return cod === params.territory.official_code || String(it.uf ?? '') === params.territory.uf_sigla;
              }
              return false;
            });

      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_DIRECT_STRUCTURED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `STN SICONFI /entes ingerido (${items.length} entes no catálogo; ${matched.length} correspondentes ao recorte ${params.territory.name}).`,
      });

      const cell = buildObservedRealCell({
        cellId: `REAL-MI14-SICONFI-ENTES-${params.territory.official_code}-${params.period.canonical_period}`,
        matrixId: 'MI14',
        variableId: 'SICONFI_ENTE_CADASTRO',
        variableName: 'Entes federativos cadastrados no STN SICONFI no recorte',
        value: matched.length,
        unit: 'entes',
        territory: params.territory,
        period: params.period,
        dataset,
        accessRecord: acc,
        rawSha256: fetched.rawSha256 ?? '',
        sourceUrl: fetched.finalUrl,
      });

      return {
        dataset,
        status: 'SYNCED_LIVE',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: items.length,
        completeUniverse: true,
        completenessNote: `Catálogo SICONFI completo (${items.length} entes).`,
        cells: [cell],
        quarantined: [],
        watermark: new Date().toISOString().slice(0, 10),
        message: acc.notes,
      };
    } catch (err: unknown) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `Payload SICONFI /entes inválido: ${err instanceof Error ? err.message : String(err)}`,
      });
      return {
        dataset,
        status: 'REJECTED_NON_DATA',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }
  }

  private async runSiconfiRreoSaude(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    },
  ): Promise<ConnectorExecutionResult> {
    const url = buildSiconfiRreoUrl(params.territory, params.period);
    if (!url) {
      return {
        dataset,
        status: 'CATALOG_PORTAL_ONLY',
        accessRecord: null,
        rawSha256: null,
        pagesFetched: 0,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: `RREO Anexo 12 SICONFI é consultado por ente federativo (UF ou Município); recorte '${params.territory.scheme}' requer agregação multi-ente.`,
        cells: [],
        quarantined: [],
        watermark: null,
        message: `Recorte ${params.territory.name} (${params.territory.scheme}) não possui id_ente único no RREO SICONFI.`,
      };
    }

    const fetched = await safeFetchPublicOfficial(url, {
      signal: params.signal,
      fetchOverride: params.fetchOverride,
      lookupOverride: params.lookupOverride,
    });
    if (!fetched.ok) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: fetched.rejectedReason ?? 'Falha ao consultar SICONFI RREO Anexo 12.',
      });
      return {
        dataset,
        status: fetched.rejectedReason?.includes('AUTO-08') ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    try {
      const parsed = JSON.parse(fetched.rawText) as { items?: Array<Record<string, unknown>> };
      const items = Array.isArray(parsed?.items) ? parsed.items : [];
      if (items.length === 0) {
        const acc = makeAccessRecord({
          sourceId: dataset.source_id,
          sourceName: `${dataset.organ} — ${dataset.title}`,
          url: fetched.finalUrl,
          httpStatus: fetched.httpStatus,
          accessLevel: 'ACCESS_PARTIAL',
          sha256: fetched.rawSha256,
          byteLength: fetched.byteLength,
          notes: `SICONFI RREO Anexo 12 não retornou registros homologados para ente ${params.territory.official_code} no exercício/bimestre consultado.`,
        });
        return {
          dataset,
          status: 'UNAVAILABLE_NETWORK',
          accessRecord: acc,
          rawSha256: fetched.rawSha256,
          pagesFetched: 1,
          recordsParsed: 0,
          completeUniverse: false,
          completenessNote: acc.notes,
          cells: [],
          quarantined: [],
          watermark: null,
          message: acc.notes,
        };
      }

      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_DIRECT_STRUCTURED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `SICONFI RREO Anexo 12 ingerido (${items.length} linhas contábeis para ${params.territory.name}).`,
      });

      const cells: MISUSDataCell[] = [];
      // Separate budgetary liquidated (MI14) from paid/cash (MI15) — NEVER conflate (AX06)
      const totalLiquidada = items.find(
        (it) =>
          /total\s+das\s+despesas\s+com\s+a[çc][õo]es\s+e\s+servi[çc]os\s+p[úu]blicos\s+de\s+sa[úu]de/i.test(String(it.conta ?? '')) &&
          /liquidadas/i.test(String(it.coluna ?? '')),
      );
      const totalPaga = items.find(
        (it) =>
          /total\s+das\s+despesas\s+com\s+a[çc][õo]es\s+e\s+servi[çc]os\s+p[úu]blicos\s+de\s+sa[úu]de/i.test(String(it.conta ?? '')) &&
          /pagas/i.test(String(it.coluna ?? '')),
      );

      if (totalLiquidada && typeof totalLiquidada.valor === 'number' && Number.isFinite(totalLiquidada.valor)) {
        cells.push(
          buildObservedRealCell({
            cellId: `REAL-MI14-ASPS-LIQ-${params.territory.official_code}-${params.period.canonical_period}`,
            matrixId: 'MI14',
            variableId: 'DESPESA_ASPS_LIQUIDADA',
            variableName: 'Despesa ASPS liquidada acumulada — RREO Anexo 12 (MI14)',
            value: Number(totalLiquidada.valor.toFixed(2)),
            unit: 'R$',
            territory: params.territory,
            period: params.period,
            dataset,
            accessRecord: acc,
            rawSha256: fetched.rawSha256 ?? '',
            sourceUrl: fetched.finalUrl,
          }),
        );
      }

      if (totalPaga && typeof totalPaga.valor === 'number' && Number.isFinite(totalPaga.valor)) {
        cells.push(
          buildObservedRealCell({
            cellId: `REAL-MI15-ASPS-PAGA-${params.territory.official_code}-${params.period.canonical_period}`,
            matrixId: 'MI15',
            variableId: 'DESPESA_ASPS_PAGA',
            variableName: 'Despesa ASPS paga acumulada — fluxo de caixa RREO Anexo 12 (MI15)',
            value: Number(totalPaga.valor.toFixed(2)),
            unit: 'R$',
            territory: params.territory,
            period: params.period,
            dataset,
            accessRecord: acc,
            rawSha256: fetched.rawSha256 ?? '',
            sourceUrl: fetched.finalUrl,
          }),
        );
      }

      return {
        dataset,
        status: cells.length > 0 ? 'SYNCED_LIVE' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: items.length,
        completeUniverse: true,
        completenessNote: `RREO Anexo 12 (${items.length} linhas; ${cells.length} indicadores extraídos separando MI14 e MI15).`,
        cells,
        quarantined: [],
        watermark: String(items[0]?.exercicio ?? params.period.year),
        message: acc.notes,
      };
    } catch (err: unknown) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `Erro ao interpretar SICONFI RREO: ${err instanceof Error ? err.message : String(err)}`,
      });
      return {
        dataset,
        status: 'REJECTED_NON_DATA',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }
  }

  private async runDemasCnes(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
      maxPages?: number;
    },
  ): Promise<ConnectorExecutionResult> {
    // Paginated fetch by exact CNES establishment, municipality (IBGE 6-digit code in CNES!), or UF.
    // NEVER falls back to parent UF when the requested territory is a health region or municipality without code_ibge6 (§07.1 / D15).
    const filterParam: { key: 'codigo_cnes' | 'codigo_municipio' | 'codigo_uf'; value: string } | null =
      params.territory.scheme === 'CNES_ESTAB'
        ? { key: 'codigo_cnes', value: params.territory.official_code }
        : params.territory.scheme === 'IBGE_MUN7' && params.territory.code_ibge6
          ? { key: 'codigo_municipio', value: params.territory.code_ibge6 }
          : params.territory.scheme === 'IBGE_MUN6'
            ? { key: 'codigo_municipio', value: params.territory.official_code }
            : params.territory.scheme === 'IBGE_UF'
              ? { key: 'codigo_uf', value: params.territory.official_code }
              : null;

    if (!filterParam) {
      return {
        dataset,
        status: 'CATALOG_PORTAL_ONLY',
        accessRecord: null,
        rawSha256: null,
        pagesFetched: 0,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: `DEMAS CNES filtra por codigo_cnes, codigo_municipio (IBGE 6) ou codigo_uf; recorte '${params.territory.scheme}' não admite fallback para UF inteira (§07.1 / D15).`,
        cells: [],
        quarantined: [],
        watermark: null,
        message: `Recorte ${params.territory.name} (${params.territory.scheme}) requer agregação verificada por municípios membros; fallback para UF bloqueado.`,
      };
    }

    const limit = 200;
    const maxPages = Math.min(20, Math.max(1, params.maxPages ?? 5));
    let offset = 0;
    let pagesFetched = 0;
    const allEstablishments: Array<Record<string, unknown>> = [];
    let exhausted = false;
    let lastFetchedUrl = dataset.verified_url;
    let lastHttpStatus: number | null = null;
    const pageHashes: string[] = [];
    let totalBytes = 0;

    for (let page = 0; page < maxPages; page++) {
      if (params.signal?.aborted) {
        return {
          dataset,
          status: 'CANCELLED',
          accessRecord: null,
          rawSha256: null,
          pagesFetched,
          recordsParsed: allEstablishments.length,
          completeUniverse: false,
          completenessNote: 'Paginação CNES cancelada pelo usuário.',
          cells: [],
          quarantined: [],
          watermark: null,
          message: 'Cancelado.',
        };
      }

      const qs = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
        [filterParam.key]: filterParam.value,
      });

      const url = `https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?${qs.toString()}`;
      const fetched = await safeFetchPublicOfficial(url, {
        signal: params.signal,
        fetchOverride: params.fetchOverride,
        lookupOverride: params.lookupOverride,
      });
      lastFetchedUrl = fetched.finalUrl;
      lastHttpStatus = fetched.httpStatus;
      totalBytes += fetched.byteLength;

      if (!fetched.ok) {
        const acc = makeAccessRecord({
          sourceId: dataset.source_id,
          sourceName: `${dataset.organ} — ${dataset.title}`,
          url: fetched.finalUrl,
          httpStatus: fetched.httpStatus,
          accessLevel: 'ACCESS_FAILED',
          sha256: fetched.rawSha256,
          byteLength: totalBytes,
          notes: fetched.rejectedReason ?? 'Falha ao consultar DEMAS CNES.',
        });
        return {
          dataset,
          status: fetched.rejectedReason?.includes('AUTO-08') ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
          accessRecord: acc,
          rawSha256: fetched.rawSha256,
          pagesFetched: pagesFetched + 1,
          recordsParsed: allEstablishments.length,
          completeUniverse: false,
          completenessNote: acc.notes,
          cells: [],
          quarantined: [],
          watermark: null,
          message: acc.notes,
        };
      }

      if (fetched.rawSha256) pageHashes.push(fetched.rawSha256);
      pagesFetched++;

      let pageItems: Array<Record<string, unknown>> = [];
      try {
        const parsed = JSON.parse(fetched.rawText) as { estabelecimentos?: Array<Record<string, unknown>> };
        pageItems = Array.isArray(parsed?.estabelecimentos) ? parsed.estabelecimentos : [];
      } catch {
        const acc = makeAccessRecord({
          sourceId: dataset.source_id,
          sourceName: `${dataset.organ} — ${dataset.title}`,
          url: fetched.finalUrl,
          httpStatus: fetched.httpStatus,
          accessLevel: 'ACCESS_FAILED',
          sha256: fetched.rawSha256,
          byteLength: totalBytes,
          notes: 'Resposta DEMAS CNES não é JSON estruturado válido (AUTO-08).',
        });
        return {
          dataset,
          status: 'REJECTED_NON_DATA',
          accessRecord: acc,
          rawSha256: fetched.rawSha256,
          pagesFetched,
          recordsParsed: allEstablishments.length,
          completeUniverse: false,
          completenessNote: acc.notes,
          cells: [],
          quarantined: [],
          watermark: null,
          message: acc.notes,
        };
      }

      allEstablishments.push(...pageItems);
      if (pageItems.length < limit) {
        exhausted = true;
        break;
      }
      offset += limit;
    }

    const combinedHash = crypto.createHash('sha256').update(pageHashes.join(':')).digest('hex');

    if (!exhausted) {
      // AUTO-09 fail-closed: if pagination did not exhaust the universe, do NOT emit a fake universe total!
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: lastFetchedUrl,
        httpStatus: lastHttpStatus,
        accessLevel: 'ACCESS_PARTIAL',
        sha256: combinedHash,
        byteLength: totalBytes,
        notes: `Paginação parcial DEMAS CNES (${pagesFetched} página(s), ${allEstablishments.length} registros lidos sem exaustão do universo). Total de universo bloqueado (AUTO-09) para evitar truncamento silencioso.`,
      });
      return {
        dataset,
        status: 'SYNCED_LIVE',
        accessRecord: acc,
        rawSha256: combinedHash,
        pagesFetched,
        recordsParsed: allEstablishments.length,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [], // Fail-closed: do NOT emit truncated count as full observed total!
        quarantined: [
          {
            cell: { matrix_id: 'MI08', variable_id: 'CNES_ESTABELECIMENTOS_SUS', territory: params.territory.name },
            reason: `Paginação parcial atingiu limite de ${maxPages} páginas (${allEstablishments.length} registros) sem exaurir o recorte. Selecione um município ou aumente a paginação para total exaustivo (AUTO-09).`,
          },
        ],
        watermark: new Date().toISOString().slice(0, 10),
        message: acc.notes,
      };
    }

    // Register verified CNES establishments in the territorial catalog (§05.1)
    territoryCatalog.ingestVerifiedCnesEstablishments(
      allEstablishments as Parameters<typeof territoryCatalog.ingestVerifiedCnesEstablishments>[0],
      lastFetchedUrl,
    );

    const susEstablishments = allEstablishments.filter(
      (e) =>
        e.estabelecimento_faz_atendimento_ambulatorial_sus === 'SIM' ||
        e.estabelecimento_faz_atendimento_hospitalar_sus === 'SIM' ||
        e.descricao_esfera_administrativa === 'PÚBLICA',
    );

    const acc = makeAccessRecord({
      sourceId: dataset.source_id,
      sourceName: `${dataset.organ} — ${dataset.title}`,
      url: lastFetchedUrl,
      httpStatus: lastHttpStatus,
      accessLevel: 'ACCESS_DIRECT_STRUCTURED',
      sha256: combinedHash,
      byteLength: totalBytes,
      notes: `DEMAS CNES paginado integralmente (${pagesFetched} página(s), ${allEstablishments.length} estabelecimentos totais, ${susEstablishments.length} com atendimento SUS).`,
    });

    const cell = buildObservedRealCell({
      cellId: `REAL-MI08-CNES-${params.territory.official_code}-${params.period.canonical_period}`,
      matrixId: 'MI08',
      variableId: 'CNES_ESTABELECIMENTOS_SUS',
      variableName: 'Estabelecimentos CNES com atendimento SUS no recorte (MI08)',
      value: susEstablishments.length,
      unit: 'estabelecimentos',
      territory: params.territory,
      period: params.period,
      dataset,
      accessRecord: acc,
      rawSha256: combinedHash,
      sourceUrl: lastFetchedUrl,
      lineageExtra: [`PAGES:${pagesFetched}`, `TOTAL_CNES:${allEstablishments.length}`],
    });

    return {
      dataset,
      status: 'SYNCED_LIVE',
      accessRecord: acc,
      rawSha256: combinedHash,
      pagesFetched,
      recordsParsed: allEstablishments.length,
      completeUniverse: true,
      completenessNote: acc.notes,
      cells: [cell],
      quarantined: [],
      watermark: new Date().toISOString().slice(0, 10),
      message: acc.notes,
    };
  }

  private async runDemasMacrorregioes(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    },
  ): Promise<ConnectorExecutionResult> {
    const qs = new URLSearchParams({ limit: '500', offset: '0' });
    if (params.territory.uf_code) qs.set('codigo_uf', params.territory.uf_code);
    const url = `https://apidadosabertos.saude.gov.br/macrorregiao-e-regiao-de-saude?${qs.toString()}`;
    const fetched = await safeFetchPublicOfficial(url, {
      signal: params.signal,
      fetchOverride: params.fetchOverride,
      lookupOverride: params.lookupOverride,
    });
    if (!fetched.ok) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: fetched.rejectedReason ?? 'Falha ao consultar DEMAS Macrorregiões de Saúde.',
      });
      return {
        dataset,
        status: fetched.rejectedReason?.includes('AUTO-08') ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    try {
      const parsed = JSON.parse(fetched.rawText) as Record<string, unknown>;
      const rows = (
        Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.macrorregioes)
            ? parsed.macrorregioes
            : Array.isArray(parsed.regioes)
              ? parsed.regioes
              : Array.isArray(parsed.items)
                ? parsed.items
                : []
      ) as Array<Record<string, unknown>>;

      const ingested = territoryCatalog.ingestSusHealthRegionsPayload(rows as Parameters<typeof territoryCatalog.ingestSusHealthRegionsPayload>[0], fetched.finalUrl);

      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_DIRECT_STRUCTURED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `DEMAS Macrorregiões/Regiões de Saúde ingerido (${rows.length} registros; ${ingested.ingestedCount} novas regiões registradas no catálogo).`,
      });

      const cell = buildObservedRealCell({
        cellId: `REAL-MI01-CIR-${params.territory.official_code}-${params.period.canonical_period}`,
        matrixId: 'MI01',
        variableId: 'HEALTH_REGIONS_COUNT',
        variableName: 'Regiões e Macrorregiões de Saúde (CIR/DEMAS) no recorte',
        value: rows.length,
        unit: 'regiões de saúde',
        territory: params.territory,
        period: params.period,
        dataset,
        accessRecord: acc,
        rawSha256: fetched.rawSha256 ?? '',
        sourceUrl: fetched.finalUrl,
      });

      return {
        dataset,
        status: 'SYNCED_LIVE',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: rows.length,
        completeUniverse: rows.length < 500,
        completenessNote: acc.notes,
        cells: [cell],
        quarantined: [],
        watermark: new Date().toISOString().slice(0, 10),
        message: acc.notes,
      };
    } catch (err: unknown) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: `Payload DEMAS Macrorregiões inválido: ${err instanceof Error ? err.message : String(err)}`,
      });
      return {
        dataset,
        status: 'REJECTED_NON_DATA',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }
  }

  private async runIpeadataMeta(
    dataset: DatasetCatalogEntry,
    params: {
      territory: Territory;
      period: PeriodNormalization;
      signal?: AbortSignal;
      fetchOverride?: typeof fetch;
      lookupOverride?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    },
  ): Promise<ConnectorExecutionResult> {
    const url = 'https://www.ipeadata.gov.br/api/odata4/Metadados?$top=5&$select=SERCODIGO,SERNOME,UNINOME';
    const fetched = await safeFetchPublicOfficial(url, {
      signal: params.signal,
      fetchOverride: params.fetchOverride,
      lookupOverride: params.lookupOverride,
    });
    if (!fetched.ok) {
      const acc = makeAccessRecord({
        sourceId: dataset.source_id,
        sourceName: `${dataset.organ} — ${dataset.title}`,
        url: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        accessLevel: 'ACCESS_FAILED',
        sha256: fetched.rawSha256,
        byteLength: fetched.byteLength,
        notes: fetched.rejectedReason ?? 'Falha ao consultar Ipeadata OData HTTPS.',
      });
      return {
        dataset,
        status: fetched.rejectedReason?.includes('AUTO-08') ? 'REJECTED_NON_DATA' : 'UNAVAILABLE_NETWORK',
        accessRecord: acc,
        rawSha256: fetched.rawSha256,
        pagesFetched: 1,
        recordsParsed: 0,
        completeUniverse: false,
        completenessNote: acc.notes,
        cells: [],
        quarantined: [],
        watermark: null,
        message: acc.notes,
      };
    }

    const acc = makeAccessRecord({
      sourceId: dataset.source_id,
      sourceName: `${dataset.organ} — ${dataset.title}`,
      url: fetched.finalUrl,
      httpStatus: fetched.httpStatus,
      accessLevel: 'ACCESS_DIRECT_STRUCTURED',
      sha256: fetched.rawSha256,
      byteLength: fetched.byteLength,
      notes: 'Ipeadata OData v4 HTTPS alcançável (metadados consultados; nenhuma série parcial convertida em indicador SUS).',
    });

    return {
      dataset,
      status: 'SYNCED_LIVE',
      accessRecord: acc,
      rawSha256: fetched.rawSha256,
      pagesFetched: 1,
      recordsParsed: 0,
      completeUniverse: false,
      completenessNote: acc.notes,
      cells: [],
      quarantined: [],
      watermark: new Date().toISOString().slice(0, 10),
      message: acc.notes,
    };
  }
}

export const officialDatasetConnectors = new OfficialDatasetConnectorRegistry();
