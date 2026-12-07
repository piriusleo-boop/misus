# MISUS — PATCH AUTOCONTIDO DE EXPLORAÇÃO ANALÍTICA E WEB DATA VISUALIZATION

**Edição 1.0 · 07/12/2026 · comando dirigido ao Google AI Studio e ao Gemini.**

Natureza: especificação de patch de atualização e correção, com contratos, alterações por componente, algoritmos, regras de interface, critérios de aceitação e orquestração. Não é um diff aplicado, uma execução do aplicativo, uma homologação, nem comprovação de resultados do SUS. Nenhum dado empírico é criado por este documento.

# INÍCIO DO COMANDO DO PATCH

## P00 — Ordem direta, escopo fechado e autorização

GOOGLE AI STUDIO E GEMINI: LEIAM INTEGRALMENTE ESTE COMANDO ANTES DE ALTERAR O MISUS. APLIQUEM TODAS AS SUAS SEÇÕES CUMULATIVAMENTE. EXECUTEM SOMENTE AS ALTERAÇÕES EXPRESSAMENTE DEFINIDAS NESTE DOCUMENTO. NÃO IMPLEMENTEM, EXECUTEM, FAÇAM, CRIEM, REMOVAM, PUBLIQUEM OU ALTEREM O QUE NÃO ESTIVER EXPLICITAMENTE AUTORIZADO. NÃO INTERPRETEM O PEDIDO COMO AUTORIZAÇÃO PARA RECONSTRUIR O SISTEMA, TROCAR SUA ARQUITETURA OU ACRESCENTAR FUNCIONALIDADES INDEPENDENTES.

Finalidade única: transformar integralmente a experiência analítica existente do MISUS em uma aplicação web de visualização e análise de dados, com seleção simples e completa de campos, cruzamento granular de informações, apresentação de todas as matrizes resultantes admissíveis e da metamatriz, e relatório analítico interativo ao clicar em qualquer célula. A atualização abrange as camadas de interface, catálogo, contrato, planejamento, cálculo, resultados, visualização, proveniência e testes estritamente necessários para que esse fluxo funcione de ponta a ponta; não apenas alterações de CSS ou produção de um painel demonstrativo.

A autorização é para executar o patch mediante uma ação consciente do usuário no ambiente de edição, não para iniciar análises, sincronizações, chamadas de IA ou operações externas automaticamente. Durante o uso do aplicativo, selecionar campos, abrir telas, paginar listas, alternar visualizações, consultar relatórios já produzidos e clicar em células devem ser operações passivas em relação a fontes externas e motores analíticos. Só o botão de análise confirmado executa o plano analítico delimitado. Só os controles explícitos de atualização autorizam a atualização correspondente. Não utilizar o nome de uma ferramenta ou serviço de visualização como instrução para instalar uma integração. O requisito Web Data Visualization é funcional e transversal ao MISUS, não a criação de um segundo aplicativo.

Preservar React, TypeScript, Vite, Express, componentes, contratos, rotas, motores, armazenamento, estilos institucionais, catálogo, corpus e dependências existentes. Reutilizar a infraestrutura efetivamente presente. É autorizada a criação somente dos componentes e contratos auxiliares especificados nas seções P02–P13, caso não exista equivalente; preferir ampliar o equivalente em vez de duplicá-lo. Não instalar bibliotecas novas, alterar credenciais, acrescentar fontes externas, coletar dados pessoais, inventar endpoints de terceiros, migrar dados históricos sem regra, excluir arquivos, criar backups no código, alterar políticas de segurança, trocar modelos, publicar ou implantar o sistema. Não alterar áreas não relacionadas à jornada analítica. Não modificar os documentos normativos do corpus, nem os resultados dos testes antigos para acomodar regressões.

Preservar SATYA, MISUS–DATA, os gates e as regras do PRAMANA: identidade, semântica, tipos, escopo, acesso real, evidência, origem, validação matemática, contraste, dependências, revisão humana, F22, F23, A–L, NC01–NC20 e isolamento REAL/SINTÉTICO/HÍBRIDO. Proibido converter dado ausente em zero, registro em pessoa, correlação em causa, preço SIGTAP em custo, catálogo em evidência, chave sintática em identidade, compatibilidade em execução, resultado local em homologação. Os estados epistemológicos e demais eixos fechados existentes não serão ampliados. As palavras de estado de interface descritas aqui são propriedades operacionais de visualização, não estados de verdade.

## P01 — Baseline e correções que motivam o patch

Usar os símbolos existentes, verificando a assinatura real antes de editar. Este quadro é diagnóstico do texto inspecionado na elaboração, não prova de que a instalação em execução seja idêntica. O commit de referência é `6f1a2caee562d10f80a8261262cd153b5ea16f44` da branch `main`. Não depender de qualquer serviço externo ou documento adicional para interpretar este comando.

| Componente existente | Situação identificada no código | Correção obrigatória |
|---|---|---|
| `src/pages/AutoWorkspacePages.tsx` — `AnalisarSusWorkspace`, aproximadamente linhas 73–281, 315–585 | Perfil único pré-selecionado MIS-12; finalidade única; um território; cinco atalhos temporais e texto livre; matrizes explícitas recebidas de navegação/proposta, sem seletor geral de variáveis | Seletor completo, hierárquico, multi-seleção quando adequada, sem escopo silencioso, prévia passiva e validação de seleção |
| `src/components/TerritorySelector.tsx` — `loadLocalCatalog` | Solicita `limit:80` | Paginar, pesquisar e selecionar todos os registros elegíveis, sem reduzir universo ao primeiro lote |
| `server/data/TerritoryCatalogEngine.ts` — `search`, linhas 810–869 | Limite de 200 e retorno `list.slice(0, limit)` sem cursor | Paginação estável, filtros combinados e total verificável do catálogo local; não declarar completude nacional por contagem isolada |
| `src/App.tsx` — `handleAnalyzeMatrixInScope`, `handleTaskCreated` | Passa `[matrixId]` por navegação e resultados em áreas separadas | Um contexto de seleção e uma visão analítica sincronizada entre entrada, matrizes, metamatriz e relatório |
| `src/lib/api.ts` — `runAutomatedAnalysis`, `syncOfficialData` | Contrato centrado em perfil, território e período singulares e `explicitMatrices`; não propaga seleção granular | Acrescentar contrato tipado versionado, preservar adaptador legado; incluir `routeId` quando selecionado, não perdê-lo no cliente |
| `server/data/AutoDataOrchestrator.ts` — `runAutomatedAnalysis` | Seleciona perfil com fallback MIS-12, deriva rota e matriz; filtra IDs inválidos; chama `compileRequiredCellSpecs` apenas para território/período únicos | Validar IDs estritamente, compilar seleção granular e dependências explícitas, sem fallback silencioso |
| `server/data/RequirementPlanner.ts` — `MATRIX_REQUIRED_VARIABLES`, `compileRequiredCellSpecs` | Itera templates por matriz; `stratum_id` e `entity_key` são vinculados ao recorte territorial, não contemplando todas as dimensões tipadas de cada objeto | Catálogo de campos e bindings por grão, distinguir template, coluna tipada e medida executável; compilar chaves exatas e registrar lacunas |
| `server/matrices/SelectiveExecutionPlanner.ts` — `planSelectiveExecution` | Inclui MI01/MI20, pode acrescentar matrizes a partir de células e módulos | Separar seleção do usuário, dependência necessária e campo meramente disponível; impedir expansão silenciosa |
| `server/matrices/MetaMatrixOrchestrator.ts`, aproximadamente linhas 1004–1120 | Resumos por matriz; `relationships` percorre apenas `targetMatrices[i]` e `targetMatrices[i+1]`; declara compatível por coincidência textual de território e período | Enumerar pares dirigidos de matrizes em escopo, avaliar contrato e todos os gates pertinentes; guardar resultados e testemunhos reais |
| `server/matrices/MetaMatrixEngine.ts` — `resolveMetamatrixCell`, `buildMetamatrixGrid20x20`, `executeDirectedCrossing` | Já modela grade dirigida completa; interface executável recebe chaves/células, com fallback para `entity_id || cell_id` | Usar classificação do servidor, não confundir contrato com resultado; no ramo factual derivar chave de contrato, nunca fallback de ID de célula |
| `server.ts` — rotas de matrizes, metamatriz e automação | Já expõe grade e cruzamento com tarefa; o ramo factual necessita validação estrita de escopo, recibo, unicidade, natureza e vínculo | Centralizar seleção e resolução em serviço compartilhado, nunca aceitar valor ou prova autodeclarados |
| `src/pages/MatrixAndMetaPages.tsx` — `MatrizesPage`, `MetamatrizPage`, `CruzamentosPage` | Grade visual usa `INTERFACE_CONTRACTS_K`, pinta relações estáticas e abre painel textual; não vincula universalmente células ao resultado de cruzamento | Grade dinâmica oficial do motor, resultados vinculados ao plano, navegação para todas as matrizes e relatório de célula |
| `src/pages/AutoWorkspacePages.tsx` — `ResultadosUnificadosPage`; `src/components/ProvenanceTooltip.tsx`, `FormulaExplainer.tsx` | Valor e selo de origem em lugares separados; explicação de fórmula não necessariamente vinculada a cada célula | Toda célula clicável abre relatório unificado, usando valores, fórmulas, variáveis, cálculo, fonte, auditoria, bloqueio |
| `shared/contracts/misus.ts`, `shared/contracts/territorialScope.ts`, `shared/registry/catalogs.ts` | Contratos tipados, taxonomias, catálogos e chaves de escopo existentes | Fonte única de verdade; extensão aditiva, sem taxonomias paralelas, sem dados inventados |

O problema não é falta de uma grade de matrizes: o núcleo já possui catálogos, contratos, motores e visualizações. O problema a corrigir é a fragmentação entre o que é selecionável, planejável, executável, efetivamente resolvido e visualizável. Não substituir o núcleo por um chat que responde números.

## P02 — Jornada única da análise e arquitetura visual transversal

Criar (ou adaptar) `AnalysisSelectionPanel`, `AnalysisSelectionSummary`, `MatrixPreview`, `AnalysisVisualizationWorkspace`, `MatrixDataGrid`, `MetaMatrixGrid`, `CellAnalysisReport` como componentes reutilizáveis da jornada existente. Nomes são contratos de responsabilidade; manter nomes equivalentes existentes quando houver. Concentrar componentes compartilhados em `src/components/` e integrar às páginas existentes, sem duplicar a aplicação. Usar os estilos institucionais existentes, React e recursos web nativos (CSS, SVG, tabelas acessíveis) para visualizações; não exigir biblioteca adicional.

Fluxo de interação:

1. **Escolher campos para análise** — uma área única e organizada em grupos recolhíveis; busca global e busca em cada lista. Seleção por caixas de marcação, agrupamento e chips removíveis; listas longas paginadas/virtualizadas. A escolha de um perfil sugere matrizes, mas não substitui a decisão sobre campos. A seleção deve ser independente do tema quando semanticamente permitida.
2. **Conferir recorte** — resumo persistente de território(s), competências, matrizes, variáveis, dimensões, finalidade, fontes, métodos, dependências e modo de dados; deixar as escolhas obrigatórias vazias inicialmente; não assumir Brasil, 2024, MIS-12 ou rota R-E quando o usuário está no modo granular e ainda não escolheu. Pode manter padrão conservador de dados (`LOCAL_SNAPSHOT`, `STRICT_REAL`) identificado como política, não como escolha empírica.
3. **Prévia imediata das matrizes possíveis** — ao escolher ou retirar campos, recalcular exclusivamente o catálogo estrutural e as combinações candidatas a partir dos metadados locais. Mostrar as vinte matrizes, as selecionadas, as dependências obrigatórias, as sugeridas não incluídas e as fora do escopo; mostrar seus campos, dimensões e tipo de visualização. Mostrar também a metamatriz estrutural e o recorte direcionado; não gerar valores nem realizar análise nessa fase.
4. **Realizar análise** — botão único de execução do plano confirmado. Antes de executar, mostrar o universo de chaves, matrizes, relações e operações previstas, os bloqueios conhecidos e as consultas que o modo autorizado permitirá. Se o usuário modificar seleção após a confirmação, invalidar o plano anterior; não executar plano desatualizado. Não executar se obrigatório ausente. Permitir executar apenas a parte independente de um plano com lacunas, desde que o usuário veja quais partes ficarão bloqueadas. Reutilizar progresso/cancelamento e semântica de jobs existentes.
5. **Explorar resultados** — após conclusão, abrir diretamente a área de visualização vinculada à tarefa criada. Apresentar, no mesmo workspace, resumo quantitativo, todas as matrizes resultantes com filtros locais, metamatriz, relações contratadas e explicações por célula. A navegação entre matriz, gráfico e metamatriz não faz nova coleta, não muda o recorte, não gera outra tarefa e não chama Gemini.

Organização sugerida: em desktop, painel de campos recolhível à esquerda, área de trabalho à direita; em tela estreita, painel em seção recolhível acima dos resultados. Faixa superior com nome da análise, recorte, origem dos dados e seleção atual. Na área de trabalho, abas `Matrizes`, `Metamatriz` e `Visualizações`, compartilhando o mesmo contexto. Os resultados antigos e a seção de auditoria continuam acessíveis; não remover páginas ou funcionalidades. Exibir chips com nomes claros, contadores de itens e opção de limpar grupo. Permitir seleção por grupo, inclusive “todos os resultados deste filtro”, sem confundir com todos os itens já carregados; se a lista não estiver integralmente enumerada, seleção deve ser resolvida e congelada no servidor antes da confirmação. Não introduzir botões sem handler real. Todo elemento que representa uma célula deve ser acionável por teclado, toque e mouse.

Estados de apresentação do plano: não selecionado, selecionado, dependência necessária, sugestão pendente, em escopo, fora do escopo, aguardando dados, bloqueado, processado. Usar propriedades locais e os estados canônicos nas células; não criar um eixo epistemológico novo. Mostrar “sem dado”, “sem contrato”, “não avaliado”, “revogado”, “sintético” distintamente. Não usar a mesma cor/valor para ausência e zero; incluir texto e símbolos acessíveis, não depender só de cor.

## P03 — Catálogo integral de seleção e listas completas

Gerar as listas a partir dos catálogos e contratos canônicos existentes. O frontend NÃO manterá listas concorrentes de IDs. O servidor expõe metadados passivos com versão, origem, campos, dependências, disponibilidade e razão de indisponibilidade. O termo “todas as listas” significa: nenhum campo relevante do catálogo e esquema locais omitido, nenhuma paginação que torne item inalcançável, nenhuma medida implementada invisível, e nenhum valor externo não catalogado inventado. Um campo conceitual pode aparecer como selecionável para planejamento mesmo sem conector ou valor; nesse caso o resultado deve ficar explicitamente bloqueado e não ser convertido em dado. Não oferecer como dado disponível aquilo que só é previsto no protocolo.

### P03.1 — Listas institucionais mínimas (baseline observado; expandir apenas com itens efetivamente presentes no catálogo local)

**Todas as dimensões (20):**

| ID | Matriz |
|---|---|
| MI01 | Identidade e semântica |
| MI02 | Diagnóstico |
| MI03 | Contexto institucional |
| MI04 | Teoria do programa |
| MI05 | Evidência |
| MI06 | População, território e equidade |
| MI07 | Demanda e filas |
| MI08 | Capacidade |
| MI09 | Trabalho e competências |
| MI10 | Oferta e continuidade |
| MI11 | Insumos e logística |
| MI12 | Alternativas e vulnerabilidades |
| MI13 | Custo econômico |
| MI14 | Orçamento |
| MI15 | Fluxo financeiro |
| MI16 | Avaliação econômica |
| MI17 | Cenários e incerteza |
| MI18 | Decisão |
| MI19 | Monitoramento e avaliação |
| MI20 | Proveniência |

**Todos os perfis MIS (16):** MIS-01 Demográfica; MIS-02 Epidemiológica; MIS-03 Assistencial; MIS-04 Força de trabalho; MIS-05 Infraestrutura; MIS-06 Recursos e logística; MIS-07 Científica; MIS-08 Diagnóstica; MIS-09 Qualidade de vida; MIS-10 Microcusteio; MIS-11 Econômica; MIS-12 Orçamentária; MIS-13 Institucional; MIS-14 Equidade; MIS-15 Prospectiva; MIS-16 Decisória. Usar `PROFILES_MIS`, `PROFILE_TYPED_CONTRACTS` e regras de incompatibilidade/fusão. Perfil é atalho de seleção, não uma obrigação de escolher apenas um. Se múltiplos perfis forem selecionados, validar individualmente e aplicar separações exigidas, sem fundir automaticamente objetos não comparáveis. Preservar `profileId` legado quando uma única escolha for suficiente; não rotular conjunto múltiplo com um ID fictício.

**Todas as finalidades do contrato vigente (7):** `DIAGNOSTICO_SITUACIONAL`, `FORMULACAO_POLITICA_PROGRAMA`, `IMPLEMENTACAO_ORGANIZACAO_SERVICO`, `MONITORAMENTO_DESEMPENHO`, `AVALIACAO_IMPACTO_EFETIVIDADE`, `GESTAO_ALOCACAO_FINANCIAMENTO`, `REVISAO_REORGANIZACAO_REDE`. Usar rótulos em português. Finalidade única por plano, se exigida pelo motor; escolhas múltiplas só como planos independentes explicitamente selecionados, não como combinação implícita.

**Todas as rotas (8):** R-A diagnóstico, população, demanda e oferta; R-B capacidade, trabalho, insumos e oferta; R-C teoria, evidência, diagnóstico e monitoramento; R-D contexto, equidade e alternativas; R-E capacidade, custo, orçamento e caixa; R-F evidência, custo, avaliação econômica e incerteza; R-G alternativas, incerteza, decisão e continuidade; R-T identidade e proveniência transversais. Derivar nomes, ordem, critérios e dependências de `ROUTES_METAMATRIX`. R-T obrigatório como governança e rastreabilidade, não como cálculo quantitativo artificial. Demais rotas configuráveis no plano quando pertinentes.

**Todas as hiperarestas (5):** H1 Acoplamento Assistencial Simultâneo (MI08, MI09, MI11, MI10); H2 Acoplamento Econômico-Orçamentário-Financeiro (MI08, MI13, MI14, MI15); H3 Acoplamento Epidemiológico-Demográfico-Assistencial (MI02, MI06, MI07, MI10); H4 Acoplamento Científico-Econômico-Incerteza (MI05, MI13, MI16, MI17); H5 Acoplamento Decisório Não-Compensatório (MI12, MI17, MI18, MI10, MI15). Usar `HYPEREDGES_H` e suas condições conjuntas; não substituir por somas de relações binárias.

**Todos os tipos de território (11):** `BRASIL`, `GRANDE_REGIAO`, `UF`, `DISTRITO_FEDERAL`, `MUNICIPIO`, `REGIAO_IMEDIATA`, `REGIAO_INTERMEDIARIA`, `REGIAO_SAUDE`, `MACRORREGIAO_SAUDE`, `REGIAO_ADMINISTRATIVA_DF`, `ESTABELECIMENTO`. Expor os esquemas reais `IBGE_BR`, `IBGE_REGIAO`, `IBGE_UF`, `IBGE_MUN7`, `IBGE_MUN6`, `IBGE_RG_IMEDIATA`, `IBGE_RG_INTERMEDIARIA`, `MS_CIR`, `MS_MACRORREGIAO`, `DF_RA`, `CNES_ESTAB`. Usar IDs e versões; nunca inferir equivalência por nome ou prefixo. As hierarquias geográfica, administrativa, de saúde e de estabelecimento não são intercambiáveis. DF não deve ser convertido em município comum. Não fabricar municípios, regiões ou CNES ausentes.

**Tempo:** disponibilizar ano, mês/competência, bimestre, trimestre e intervalo com início/fim conforme `PeriodNormalization`; disponibilizar escolha de vários períodos e séries de competências efetivamente reconhecidas. Anual, trimestral, mensal, bimestral e intervalo são granularidades diferentes. Exibir competências verificadas por fonte e histórico local, mesmo quando não correspondem aos cinco atalhos existentes. Aceitar intervalo/customização somente após normalização e validação. Separar períodos solicitados de períodos disponíveis. Para fonte com fluxo acumulado, não somar bimestres cumulativos; não desdobrar total anual em meses fictícios. “Última competência” requer metadado verificado localmente, não o último ano do relógio. Para intervalo, detalhar competências componentes e lacunas; não pressupor série completa.

**Fontes/datasets:** expor integralmente `OFFICIAL_DATASET_CATALOG`, `CANDIDATE_SUS_SOURCES`, `CANDIDATE_INSTITUTIONS` e fontes locais efetivamente cadastradas, distinguindo fonte candidata, fonte com conector, fonte acessível, dado verificado e restrição de acesso. No baseline do catálogo de datasets constam:

| ID | Identidade catalogada |
|---|---|
| DS-IBGE-LOCALIDADES-MUN | Divisão territorial |
| DS-IBGE-SIDRA-POP-6579 | Estimativas da população |
| DS-IBGE-SIDRA-IPCA-1737 | IPCA |
| DS-STN-SICONFI-ENTES | Entes da Federação |
| DS-STN-SICONFI-RREO-SAUDE | RREO / ASPS |
| DS-DEMAS-CNES-ESTABELECIMENTOS | Estabelecimentos CNES |
| DS-DEMAS-MACRORREGIOES-SAUDE | Regiões e macrorregiões de saúde |
| DS-IPEADATA-SERIES | Séries Ipeadata |
| DS-MS-SIAPS-SISAB | APS |
| DS-DATASUS-SIH-SIA | Sistemas DATASUS catalogados |
| DS-MS-SIOPS-FNS | Orçamento e transferências |
| DS-MS-RNDS-HORUS | Acesso restrito / não pactuado |

Não ampliar fontes, permissões ou conectores neste patch. Apresentar todos os itens, inclusive indisponíveis, com motivo, e impedir coleta não autorizada. Não tratar um ID de dataset composto como comprovação de que todos os subsistemas integrantes tenham conector implementado. Não misturar SIAPS/SISAB, tabelas, versões ou competências sem equivalência documentada. Não adicionar links, integrações ou chamadas externas para preencher listas por conta própria.

**Modo e tratamento:** manter `LOCAL_SNAPSHOT` (padrão) e `AUTHORIZED_REFRESH` (escolha deliberada). Expor as quatro políticas `STRICT_REAL`, `AUTO_REAL_FIRST`, `HYBRID_AUTHORIZED`, `SYNTHETIC_ISOLATED`, com explicação e confirmação adequada; não marcar automaticamente síntese. Expor todos os estados, unidades, tipos de dado, mecanismos de ausência e natureza de dado definidos no contrato, mas distinguir filtros de visualização de escolhas de método. Expor opção Ω0 existente com seu significado; não aplicar em plano em que não seja pertinente. Preservar a separação entre campos obrigatórios de governança e filtros opcionais.

### P03.2 — Todas as variáveis e campos tipados

As listas de medidas devem incorporar, sem omissão, `MATRIX_REQUIRED_VARIABLES` e `getAllMatrixContracts().typedFields`, além de dimensões de grão, chaves e contextos exigidos pelos contratos. Chave de opção é `(matrixId, fieldId, definitionVersion, unitId, grain, role)`, e não apenas `fieldId`. Um template de coleta, um campo de contrato e uma medida derivada são objetos distintos. Não promover campo tipado a medida observável sem binding. Se não há binding, mostrar “campo catalogado, sem implementação/dado para este recorte”; não atribuir uma unidade ou significado fictício.

O conjunto atual de templates mínimos deve permanecer integralmente acessível:

| Matriz | IDs de `MATRIX_REQUIRED_VARIABLES` |
|---|---|
| MI01 | TERRITORY_CATALOG_COUNT |
| MI02 | INCIDENCE_RATE |
| MI03 | NORMATIVE_MANDATE_REF |
| MI04 | PROGRAM_OPERATIONAL_SPEC |
| MI05 | CLINICAL_EVIDENCE_DOSSIER |
| MI06 | POP_TOTAL, APS_COVERAGE_PCT, EQUITY_WORST_STRATUM_GAP |
| MI07 | WAIT_QUEUE_AVG_DAYS, QUEUE_STOCK_BALANCE |
| MI08 | CNES_ESTABELECIMENTOS_SUS, OCCUPANCY_PCT |
| MI09 | WORKFORCE_CBO_FTE |
| MI10 | SERVICE_CONTINUITY_RATE |
| MI11 | CRITICAL_SUPPLY_COVERAGE_DAYS |
| MI12 | CONTINGENCY_RISK_DOSSIER |
| MI13 | UNIT_COST_PROCEDURE |
| MI14 | DESPESA_ASPS_LIQUIDADA, IPCA_INDICE |
| MI15 | DESPESA_ASPS_PAGA |
| MI16 | ECONOMIC_INCREMENTAL_INPUT_SPEC |
| MI17 | SCENARIO_UNCERTAINTY_SPEC |
| MI18 | DECISION_ADMISSIBILITY_CRITERIA |
| MI19 | MONITORING_TARGET_STATUS |
| MI20 | AUDIT_RECEIPT_INTEGRITY |

Expor também todos os `typedFields` do baseline a seguir, com label, tipo, unidade, nulabilidade, limites, enumerações, `indispensable` e `nonImputableFields` conforme os contratos existentes, não conforme suposições deste texto. Este inventário mínimo serve para detectar omissão de interface, não é um dicionário novo de fatos:

| Matriz | Campos tipados |
|---|---|
| MI01 | concept_id, unit_canonical, domain_spec, primary_key, territory_version |
| MI02 | events_count, persons_affected, exposure_time, denominator_population, case_definition |
| MI03 | federative_entity, legal_competence, normative_instrument, documented_position |
| MI04 | mechanism_link, premise_condition, rival_hypothesis, falsifier_criterion |
| MI05 | study_design, effect_estimate, comparator_id, bias_risk, sus_applicability |
| MI06 | universe_population, eligible_population, served_population, denominator, access_barrier_index |
| MI07 | queue_entries, queue_stock, service_completions, queue_exits_other, median_wait_days |
| MI08 | safe_capacity, current_load, safety_reserve, unit_consumption |
| MI09 | credential_qualification, productive_hours, simultaneity_schedule, workforce_load |
| MI10 | effective_supply, protected_care_floor, continuity_rate_pct, delay_days |
| MI11 | stock_on_hand, period_demand, scheduled_delivery, expiration_loss, lead_time_days |
| MI12 | reference_baseline_flag, responsible_owner, contingency_plan, reversibility_class |
| MI13 | physical_quantity, unit_economic_cost, price_base_year, cost_perspective |
| MI14 | authorized_budget, earmark_rule, prior_commitment, available_authorization |
| MI15 | opening_cash_balance, cash_inflows, scheduled_payments, closing_cash_balance |
| MI16 | incremental_cost, incremental_effect, discount_rate, icer_value, nmb_value |
| MI17 | lower_bound, upper_bound, omega0_included, probability_justification |
| MI18 | admissibility_flag, pareto_efficient, gate_f22_certificate, human_review_required |
| MI19 | formula_spec, numerator, denominator, mapp_rubric_ref, reopen_trigger |
| MI20 | access_anchor, evidence_id, origin_tag, revocation_status |

Nunca manter este quadro como segunda lista hardcoded na UI. Ler a lista real pelo catálogo versionado; se houver divergência, registrar e reconciliar o binding. Não excluir itens legítimos existentes em revisão posterior apenas porque não constam deste baseline.

### P03.3 — Granularidade de cruzamento e filtros por domínio

Expor, sempre que previsto pelo esquema, catálogo local ou dimensão real dos dados:

| Grupo | Campos/dimensões a disponibilizar quando tipados e sustentados |
|---|---|
| Identidade | objeto, entidade, evento, conceito, código, classificação, versão, definição, chave, unidade observacional e de análise |
| Geografia | tipo territorial, esquema, UF, vínculo de região/município/estabelecimento, código oficial, versão, competência de validade |
| Tempo | exercício, competência, granularidade, intervalo, período comparador, vigência, snapshot |
| População e equidade | universo, população-alvo, elegibilidade, estrato, faixa etária, sexo, raça/cor, vulnerabilidade e outros estratos presentes e autorizados |
| Epidemiologia | condição/agravo, definição de caso, eventos, pessoas únicas, exposição, CID quando efetivamente catalogado, desfecho |
| Trabalho e educação | categoria/ocupação CBO, equipe, vínculo autorizado, habilitação, carga, horas produtivas, unidade e competência; demais campos de formação, qualificação ou educação apenas se presentes em esquemas/dados existentes |
| Assistência e capacidade | serviço, especialidade, procedimento, modalidade de cuidado, estabelecimento CNES, recurso, leito, capacidade, demanda, espera, fila, oferta, atendimento, continuidade, insumo |
| Intervenções e evidência | programa, ação, tecnologia, população, intervenção, comparador, estudo, desenho, desfecho, seguimento, risco de viés, aplicabilidade; PIC/modalidade PICS somente se catalogada localmente e com binding explícito |
| Economia e financiamento | alternativa, comparador, atividade, recurso, procedimento, perspectiva, ano-base, moeda, fonte de financiamento, rubrica, ente, obrigação, exercício, natureza de medida, horizonte, parâmetro de desconto, cenário |
| Decisão e monitoramento | plano/alternativa, cenário, parâmetro, critério, restrição, meta, indicador, horizonte, gatilho, origem, versão, estado e cobertura |
| Proveniência | fonte, dataset, artefato, acesso, método, validade, evidência, versão, natureza, estado epistemológico, estado operacional, revogação |

Os exemplos CID, CBO, CNES, SIGTAP, PICS e estratificações não são autorização para importar classificações novas ou preencher dados ausentes. Exibir todos os valores efetivamente registrados em catálogo local ou coluna admissível, sob paginação e filtro por recorte. Se um campo existe no contrato mas não tem domínio de valores resolvido, apresentar o campo com razão e não uma falsa lista de opções. Proibir mostrar registros pessoais identificáveis. Códigos oficiais são strings com zeros preservados e validação de versão. Não inventar códigos, estratos ou combinações.

### P03.4 — Métodos, operações e visualizações

Disponibilizar todos os itens de `SCIENTIFIC_METHOD_CATALOG`, métodos dos contratos das matrizes, rotinas `TRANSFORMATION_ROUTINES_TR`, catálogos OCDE e cenários/planos existentes quando pertinentes. Diferenciar claramente: método executável para o contrato atual; método catalogado mas não implementado; método executável com insumo faltante; método incompatível. A lista não deve esconder métodos catalogados, nem fingir que todos executam. Usar roteamento existente `routeScientificMethods` e `executeScientificMethod`; preservar condições, parâmetros, reconhecimento, método, prova e gates. Não criar modelos ou algoritmos metodológicos novos além dos operadores elementares de organização/visualização e vínculos explicitamente prescritos.

O baseline inclui medidas de efeito epidemiológico; acurácia diagnóstica; cobertura de elegíveis; equidade; síntese por variância inversa; meta-análise diagnóstica; experimento randomizado; DiD 2×2; variável instrumental; PSM/IPW; regressão multivariada; regressão descontínua; DEA; K-means; simulação baseada em agentes e métodos qualitativos/mistos; microcusteio; impacto orçamentário; QALY; perfis editoriais CONITEC; GRADE/AMSTAR 2; CIPI; teoria da mudança; MAPP; NAYA; LVCRETIVS/VITANDA; indicadores compostos OCDE executáveis e catalogados não executáveis. Esta descrição não autoriza automaticamente executar qualquer desses métodos. Todos devem ser listados por ID real, sem abreviar a lista de catálogo.

Listas de operação visual/analítica elementar: valor original, contagem de registros, contagem de entidades únicas (quando a chave autoriza), soma aditiva, média/mediana de observações comparáveis, proporção, taxa, diferença absoluta, diferença relativa, evolução temporal, distribuição, cruzamento tabular, relação dirigida, análise de cobertura e lacunas; mais operações existentes cujo contrato e dados autorizam. Cada operação tem tipo, unidade de saída, insumos e condição explícita. A interface oferece “sem agregação” como opção conservadora. Visualizações: tabela/matriz, mapa de calor de valores comparáveis, barras, linhas de série temporal, dispersão, distribuição/histograma, composição de categorias disjuntas e grafo de relações contratuais. Gráfico não altera valor, estado ou cálculo. Não adicionar cartografia sem geometria local verificada e autorização; se não houver, usar comparação territorial por tabela/barras.

## P04 — Catálogo único, API e paginação sem truncamento

Estender `shared/contracts/misus.ts` com contratos auxiliares versionados; se já houver objeto equivalente, ampliar em vez de criar duplicado. O seguinte é esquema normativo de integração, não um arquivo independente para colar sem adaptar imports e tipos reais:

```ts
type FieldRole = 'DIMENSION' | 'MEASURE' | 'CONTEXT' | 'DOCUMENT' | 'DERIVED';
type FieldBindingState = 'EXECUTABLE' | 'CATALOG_ONLY' | 'MISSING_BINDING' | 'RESTRICTED';
interface AnalysisFieldDescriptor {
  id: string; matrixId: MatrixId; fieldId: string; label: string;
  role: FieldRole; type: MatrixFieldType | 'document'; unitId: string | null;
  grain: string; definitionVersion: string | null;
  bindingState: FieldBindingState; bindingReason: string | null;
  requiredContext: string[]; dependencyFieldIds: string[];
  datasetIds: string[]; methodIds: string[]; enumValues?: readonly string[];
  nullable: boolean; indispensable: boolean; nonImputable: boolean;
}
interface CatalogPage<T> {
  items: T[]; totalMatched: number; nextCursor: string | null;
  catalogVersion: string; completeForSnapshot: boolean;
  coverageLimitations: string[];
}
interface AnalysisFacetSelection {
  fieldId: string; valueIds: string[]; definitionVersion: string;
}
interface AnalysisScopeSelection {
  territoryIds: string[]; periods: string[];
  facets: AnalysisFacetSelection[];
}
interface AnalysisSelectionV1 {
  schemaVersion: 'MISUS-ANALYSIS-SELECTION-1';
  catalogVersion: string; profileIds: ProfileId[];
  purpose: AnalysisPurpose | null; routeIds: RouteId[];
  matrixIds: MatrixId[]; fieldIds: string[];
  scope: AnalysisScopeSelection;
  datasetIds: string[]; methodIds: string[]; operationIds: string[];
  question: string; dataAccess: DataAccessMode;
  orchestrationPolicy: OrchestrationPolicy; omega0Only: boolean;
  selectionMode: 'PROFILE_ASSISTED' | 'EXPLICIT_FIELDS';
}
```

`FieldRole`, `FieldBindingState`, `selectionMode` são classificadores técnicos novos apenas para seleção; não substituem categorias de dado, epistemologia, modo ou status existentes. Usar `null` e razão quando não houver metadado. `id` é chave estável e não colide entre matriz/versão. Não inferir `definitionVersion` de nome semelhante. Gerar um catálogo de campos a partir da união tipada das fontes internas, preservando bindings reais e identidade; registros iguais só são unificados com equivalência documentada. O catálogo deve conter as opções independentes necessárias para todas as listas da P03, seus grupos, nomes, contadores, enums, chaves e limitações.

Rotas internas autorizadas, novas apenas se não houver equivalente passivo reutilizável:

- `GET /api/analysis/catalog`: catálogo de matrizes, perfis, rotas, hiperarestas, campos, finalidades, modos, operações, métodos, fontes e capacidades. Não consulta fonte externa, não executa método, não cria tarefa. Retornar versão/digest e manifesto de cobertura dos catálogos. Não enviar segredos.
- `GET /api/analysis/facets`: opções de dimensão obtidas de catálogo/snapshot local, com `fieldId`, escopo, busca, cursor, limite, total, versão e indicação de cobertura. Rejeitar campo desconhecido, filtro inválido, consulta que exponha informação restrita. Não transformar valores do cliente em metadados verificados.
- Ampliar `GET /api/territories`, `TerritoryCatalogEngine.search` e `misusApi.getTerritories`: manter compatibilidade antiga quando necessário, adicionar modo paginado por cursor, filtro por `type`, `q`, `ufCode`, `parentId`, versão do catálogo e vigência; ordenação determinística por tipo, nome normalizado e ID estável (desempate). O cursor deve vincular filtros, ordenação e versão; cursor obsoleto exige reinício explícito de paginação. `totalMatched` corresponde exatamente ao catálogo local filtrado, não ao universo nacional. Retornar todas as páginas alcançáveis, limite de tamanho de página seguro. Não remover `selectable_in_ui` e restrições. Seleção múltipla de território conserva chips mesmo fora da página visível. A cobertura territorial externa só pode ser afirmada com universo de referência e correspondência por identidade verificados, não por `munCount >= 5570` isolado.
- `POST /api/analysis/plan`: prévia passiva, pura em relação a dados externos e sem mutação de estado de tarefa; validar a seleção estritamente, retornar plano versionado, hash, listas de dependências, recortes, chaves, matrizes e relações candidatas, bloqueios previstos, estimativa exata de cardinalidade quando conhecida. É uma validação de plano, não análise empírica. Reutilizar serviço local em vez de duplicar planejadores. No cliente, prévia local imediata com catálogo; validação final do plano por ação explícita de conferir/realizar análise, sem chamadas de IA em `onChange`.
- Ampliar `POST /api/automation/analyze` para aceitar `selection` e `planDigest` no ramo granular, mantendo o contrato legado de escolha singular. Validar novamente no servidor, executar apenas plano confirmado e atual. Rejeitar se o digest, versão, dependências ou escopo divergirem. Não aceitar campos desconhecidos, flags arbitrárias de bypass ou coerções de booleanos/IDs. Não permitir misturar parâmetros singulares e múltiplos contraditórios. Reusar `runAutomatedAnalysis` e `runAnalysisTask` em vez de criar um segundo motor.
- Ampliar rota de atualização já existente `POST /api/data/sync` somente para receber, quando necessário, seleção granular autorizada. Não consultar fora dos datasets, recortes e chaves autorizados; não vincular atualização do catálogo à execução da análise. Preservar a rota de atualização territorial explícita.
- Para leitura de resultado, reutilizar `listTasks`, `getTask`, rotas existentes de tarefa e `GET /api/metamatrix/grid`. Se necessário ao volume, adicionar `GET /api/analysis/tasks/:taskId/matrices/:matrixId` (páginas de células e esquemas), `GET /api/analysis/tasks/:taskId/metamatrix` (grade e estados da tarefa), `GET /api/analysis/tasks/:taskId/cells/:reportKey` (relatório vinculado). São leituras de artefatos persistidos ou mantidos no armazenamento existente, não novos cálculos ou aquisição. Validar tarefa, versão, propriedade/permissão conforme arquitetura, ID e revogação. Não aceitar fórmulas/valores do cliente para montar relatório factual.

Em `src/lib/api.ts`, adicionar tipos/métodos usando `requestJson`; propagar abort, erros, versão e paginação. Usar `AbortController` ou mecanismo de sequência para descartar resposta atrasada de seleção anterior. Não misturar resposta de catálogo com resultado de análise. Em `TerritorySelector` preservar compatibilidade por adaptador de seleção singular, expor modo multi-seleção com busca e navegação por páginas. Nas outras listas longas aplicar o mesmo padrão. Não materializar um universo inteiro no DOM. Usar contagem real local, busca por rótulo e código, indicador de página, `selecionar todos deste filtro` e limpeza. Ao selecionar todos, resolver IDs em snapshot versionado; se não puder congelar lista integral, pedir refino explícito, não selecionar silenciosamente apenas a página.

## P05 — Planejamento granular, recorte e execução manual

Modificar `RequirementPlanner.ts`, `SelectiveExecutionPlanner.ts`, `AutoDataOrchestrator.ts` e `MetaMatrixOrchestrator.ts` para compartilhar o mesmo contrato de seleção e plano. Nenhum módulo pode acrescentar matriz ou campo fora do plano confirmado. MI01 e MI20 são dependências de governança, não necessariamente medidas quantitativas nem autorização de coleta. Outras dependências identificadas por contrato/método são exibidas antes da confirmação; se o usuário não as autorizar, a operação dependente fica bloqueada. Sugestão de perfil/rota não é seleção. Incompatibilidade de perfis ou métodos produz planos separados ou bloqueio explicado, jamais fusão arbitrária.

Algoritmo de prévia e planejamento:

```text
PLAN(selection, catalogSnapshot):
  validar schema, versão, identidade, enumerações e IDs sem coerção
  exigir finalidade/recortes e ao menos um objeto analítico para confirmar execução
  separar M_user (matrizes escolhidas e matrizes dos campos escolhidos)
  se PROFILE_ASSISTED: obter sugestões e incluir somente as confirmadas
  M_dep := MI01, MI20 e dependências materiais comprovadas
  calcular fechamento finito de dependências tipadas; detectar ciclo justificativo
  M_exec := M_user ∪ dependências expressamente confirmadas
  F_exec := campos escolhidos ∪ insumos indispensáveis confirmados
  validar perfis, rotas, métodos, domínio, chave, tipo, unidade, universo, grão
  classificar cada campo como com binding, documental, derivado ou bloqueado
  resolver recortes territoriais por ID/versão e períodos por normalização
  enumerar os estratos/objetos selecionados somente onde domínio é verificável
  compilar RequiredCellSpec por chave integral e conservar versões
  registrar candidatos não materializáveis e razão
  enumerar relações dirigidas e hiperarestas do plano segundo P07
  gerar plano, manifesto, contagem de chaves, bloqueios e digest
  NÃO adquirir dados, chamar IA, sintetizar, calcular indicadores ou criar tarefa
```

A seleção de vários territórios, períodos ou estratos não autoriza agregá-los. Cada combinação válida mantém `territory_id`, esquema, código, versão, competência, unidade, definição e grão. Adotar expansão de recortes em partições de tarefas/escopos exatos usando o motor existente, com um resultado composto vinculando as partições; o contrato antigo singular continua válido. Se uma partição não puder ser resolvida, exibir lacuna em vez de usar fallback para Brasil, UF, período mais recente ou outro grupo. Não inferir disponibilidade de estabelecimento a partir de município. Para total territorial ou temporal agregado, exigir universo disjunto/completo, regras e vínculo de pertinência, validade temporal, compatibilidade de medida. Nunca somar estoques ou totais cumulativos. Quando universo não está completo, manter total observado parcial identificado como tal; não publicar como total real do recorte.

Ampliar `compileRequiredCellSpecs` para aceitar um plano de campos/escopos, preservar assinatura anterior por adaptador. Para cada `RequiredCellSpec`, vincular a chave integral `logicalKey`, incluindo `matrix_id`, `variable_id`, `territory_id`, `territory_scheme`, `territory_code`, `reference_period`, `entity_key`, `stratum_id`, `measure_definition_version`, `unit_id`, `grain`. Contextos adicionais indispensáveis (p.ex. condição, procedimento, comparador, fonte/ano-base) integram chave tipada ou identidade canônica validada de entidade/estrato conforme contrato. Não usar concatenação ambígua nem substituir todos os estratos pelo território. Se binding de entidade ou estrato não existir, não inventar chave de observação. Para campos derivados, resolver seus insumos e gerar célula somente após execução real e validação; campo documental não é convertido em número nem simulado.

`resolveRequiredCellsByKey` deve manter exclusividade por chave e separar Q_REAL, Q_SYNTH, Q_BLOCK. Reconciliar cada chave por `spec_key`, não só por `(matrix_id,variable_id)`. Não usar `Math.max` de contagens de coleções heterogêneas como denominador de cobertura: definir universo como chaves únicas planejadas. Para chaves do plano, `required = real + synth + blocked` quando a partição terminou e cada bucket é exclusivo; se houve cancelamento, manter as não processadas separadas com status canônico e cobertura parcial. Deduplicar por chave e versão verificadas; conflito entre candidatos exige conciliação, nunca escolher pelo primeiro item. Preservar três máscaras (`observation_mask`, `value_defined_mask`, `admissibility_mask`).

Execução:

```text
EXECUTE(selection, planDigest, confirmation):
  exigir acionamento explícito do usuário e plano válido
  reconstruir PLAN no servidor; verificar digest e catálogo/versão atual
  congelar snapshot e plano, registrar escopos, operações e autorização
  para cada partição/chave no plano, com cancelamento e limites:
    se LOCAL_SNAPSHOT: resolver somente células locais admissíveis
    se AUTHORIZED_REFRESH: consultar apenas prioridade de datasets permitidos e recortes confirmados
    preservar RAW, validar recibo e identidade, vigência, camada e dependências
    se ausência: aplicar política escolhida sem síntese não autorizada
    registrar cobertura e lacunas em nível de chave
  instanciar todas as matrizes em escopo (inclusive bloqueadas), conforme P06
  executar apenas cruzamentos e operações autorizadas e admissíveis, conforme P07
  persistir resultado, cálculos, proveniência, dependências e relatório, conforme P08–P10
  executar gates existentes; preservar bloqueios independentes; não homologar automaticamente
  retornar tarefa ou resultado parcial com IDs reais e status; abrir workspace de resultados
```

O limite de recursos não autoriza truncar silenciosamente. Para universo grande, paginar plano/resultados, gerar chaves preguiçosamente por ordem determinística e processar por lotes com fila limitada, somente depois da execução explicitamente iniciada. Antes do início, declarar o universo conhecido, os limites do ambiente e as operações que não cabem. Se processamento não puder completar, marcar `PROCESSAMENTO_INCOMPLETO` ou estado operacional canônico apropriado, com fronteira e contagens reais; oferecer parte independente sem afirmar completude. Não iniciar execução em segundo plano na simples seleção ou navegação. Reutilizar mecanismo de cancelamento existente; não iniciar job oculto.

## P06 — Todas as matrizes resultantes, sem perda de granularidade

O objeto matriz não é uma lista de valores sem identidade. Cada matriz MIi é uma coleção tipada de células e registros com eixos e grão declarados. Para cada tarefa, retornar o catálogo estrutural integral (MI01–MI20) e as instâncias de resultado de todas as matrizes em escopo, mesmo quando faltam dados. O usuário deve ver imediatamente quais matrizes podem resultar da sua seleção e quais dependências tornam isso possível. Mostrar as demais como fora do recorte, acessíveis para inspeção estrutural. Não apresentar a matriz vazia como análise bem-sucedida.

Definir `MatrixViewSpec` auxiliar com matrixId, taskId/planDigest, grain, rowAxisFieldIds, columnAxisFieldIds, facetSelection, measureFieldIds, operationId, unitContracts, selectionVersion, requiredSpecKeys, resolvedCellRefs, blockedSpecKeys, coverage, provenanceRefs. Eixos são campos tipados selecionados, não colunas genéricas. Cada medida possui unidade, versão, função de agregação e restrições próprias. Múltiplas medidas de unidades heterogêneas são apresentadas em colunas rotuladas ou painéis separados; não somar ou aplicar escala cromática única a grandezas distintas. Permitir escolher “linhas”, “colunas”, “filtros” e “medidas” com as opções compatíveis, permutar eixos, expandir/contrair agrupamentos, ordenar, pesquisar e retornar aos valores originais. Mudanças puramente de apresentação não recalculam dados externos. Se exigir novo cálculo, mostrar prévia e solicitar execução explícita do plano revisado.

Para garantir “todas as matrizes possíveis resultantes”, enumerar:

1. Instâncias-base MIi em escopo, uma por grão/medida/recorte compatível; apresentar todas em catálogo navegável, sem limitar aos itens de destaque.
2. Quadros unidimensionais dos campos elegíveis, e cruzamentos bidimensionais por pares de dimensões selecionadas quando o contrato permite; distinguir linhas/colunas de medidas. Se mais de duas dimensões, conservar as restantes como facetas/estratos e produzir cubos/projeções paginadas. Permutações de eixo de uma mesma projeção não são nova análise empírica; manter ID canônico e orientação visual.
3. Comparações entre períodos e territórios selecionados para a mesma medida/versão/unidade e grão compatíveis; comparações de grupos/estratos quando denominadores e universo forem adequados.
4. Matrizes de relações intermatriciais, rotas e hiperarestas admissíveis (P07); não transformar cada produto cartesiano em um cruzamento válido.
5. Instâncias bloqueadas/sem dados com exatamente a chave e a condição necessária para preenchimento. Não esconder uma matriz apenas porque não tem valores.

Para conjunto de dimensões D selecionadas, cada matriz de projeção tem assinatura canônica `(matrixId, orderedAxes, fixedFacets, measures, operator, scopeDigest, definitionVersions)`. O espaço teórico de combinações é finito para domínios finitos; a enumeração estrutural pode usar produto cartesiano/combinações, e filtragem exige contratos. Não enumerar indiscriminadamente todos os subconjuntos das 20 matrizes: as relações de ordem superior admitidas são as hiperarestas/rotas e projeções tipadas demonstradas. Se usuário selecionar todos os campos, garantir que todos sejam alcançáveis mediante catálogo, busca, facetas e paginação; não criar milhões de componentes React. Para candidatos enormes, manter índice/iterador determinístico com manifesto de cobertura, paginação e deduplicação por assinatura. Contagem de combinações teóricas não é quantidade de cálculos nem prova de compatibilidade.

Exibir células de dados observados, derivados, documentais, booleanos, intervalos e lacunas em formato adequado ao tipo. Não converter texto em número, booleano em contagem factual, porcentagem em probabilidade, grau epistemológico em escore. Se definição/unidade não foi verificada, não permitir soma, média ou comparação quantitativa daquela célula. Para um valor nulo, preservar `null`. Colunas fixas, cabeçalhos claros, scroll horizontal responsivo, legenda de unidade e origem, identificação de chave e tooltip acessível em toda célula de interesse. Em tabela esparsa, virtualizar apenas a renderização, não o domínio lógico.

## P07 — Metamatriz completa, direcionada, contextual e efetivamente analítica

Reutilizar `MetaMatrixEngine.ts`, `INTERFACE_CONTRACTS_K`, `HYPEREDGES_H`, `ROUTES_METAMATRIX`, `resolveMetamatrixCell`, `buildMetamatrixGrid20x20`, `executeDirectedCrossing` e `evaluateHyperedge`. Corrigir `MetamatrizPage` para consumir a grade gerada pelo servidor; não construir o status apenas a partir do mapa de contratos explícitos da UI. A estrutura de K é 20 × 20, 400 posições dirigidas incluindo 20 diagonais; as posições da diagonal representam transformações internas, não identidade aritmética. Mostrar todas as posições e opção de foco nas matrizes selecionadas. Se n matrizes em foco, a subgrade tem n² posições dirigidas; n(n−1) são fora da diagonal. Não reduzir A→B e B→A ao mesmo contrato. Não afirmar que todas as posições são executáveis.

Para cada posição Kij manter separados: estado estrutural do catálogo (`SELF_TRANSFORM`, `CONTRACTED`, `TRANSVERSAL_CONTRACTED`, `CANDIDATE_NEIGHBORHOOD`, `FORBIDDEN_UNCONTRACTED`); se em escopo; disponibilidade de insumos; status operacional e epistemológico existentes; compatibilidade verificada (ou não avaliada); execução do operador; artefato de resultado; vínculo de proveniência; bloqueios. Uma célula pode conter uma coleção paginada de relações/grãos, com resumo de estados e contagem por tipo; não representar todos os cálculos heterogêneos por um único valor numérico. O heatmap estrutural e o heatmap de resultados devem ser claramente diferentes; o primeiro pode ser mostrado antes da execução, o segundo só com resultados persistidos. Se não existe contrato, mostrar não executável; vizinhança candidata não vira contrato. Se diagonal/relacionamento transversal exige auditoria e não matemática, exibir sua natureza.

Substituir o laço de adjacência `targetMatrices[i] -> targetMatrices[i+1]` em `MetaMatrixOrchestrator` por enumeração determinística de todas as posições dirigidas relevantes (inclusive diagonal). O mesmo território/período de texto NÃO torna duas variáveis compatíveis. O resumo `relationships` deve derivar do registro de execução e dos fatores do motor, não de mera coincidência textual. Se fora do escopo ou não executado, conservar essa distinção, sem marcar como compatível ou observado. Uma relação executável em catálogo é apenas candidata a execução.

Para cada relação, resolver um `CrossSpec` do contrato local: matriz origem/destino, variáveis de cada lado, definição e versão, chaves por grão, entidade, universo, unidades, período, território, operador e condições laterais, evidência necessária, regra de cardinalidade, eventual transformação/crosswalk comprovada, parâmetros, tipo de saída e dependências. Se o contrato existente é apenas semântico e não define ligação de campos ou operador computável com entradas disponíveis, a relação permanece não executada com razão. Não criar novos contratos dirigidos substantivos sem evidência/autorização. Uma projeção tabular dentro da mesma matriz é permitida quando a identidade/grão está demonstrada; não transforma matrizes independentes em relação causal.

```text
FOR from IN M_exec, to IN M_exec (ordem estável de MATRIX_IDS):
  structural := resolveMetamatrixCell(from,to)
  se sem contrato executável: registrar posição, razão, resultado=null; continuar
  resolver CrossSpec material no plano confirmado
  se relação fora do escopo autorizado: registrar não avaliada; continuar
  para cada binding/grão de variáveis e recorte compatível candidato:
    obter células da tarefa pelo ID e versão, ou partições do mesmo plano
    validar unicidade, pertinência à matriz, escopo integral, origem, máscaras,
       revogação, recibo servidor-emitido, dependências e semântica
    derivar chaves somente do contrato, nunca de cell_id ou nome territorial
    validar K01..K08 e condições do operador; não aceitar flags como prova
    se qualquer requisito material falha: armazenar fatores, bloqueio, null; continuar
    executar somente operador implementado e apropriado ao CrossSpec
    registrar inputs, passos, resultados, unidade, erro/incerteza e evidência
    validar saída e dependências; registrar célula/resultado com ID real
  agregar apenas contagens de estados e cobertura do conjunto de relações
FOR H IN HYPEREDGES_H:
  mostrar estrutura; executar apenas se em plano confirmado e condições conjuntas verificadas
  registrar requisitos simultâneos, vetos, saída ou lacuna; não inferir de pares isolados
FOR route IN ROUTES_METAMATRIX:
  exibir sequência real de contratos, entradas e bloqueios; não fabricar caminho executado
```

Em `server.ts` e `executeDirectedCrossing`, endurecer ramo factual já existente: somente IDs de tarefas/partições autorizadas e células verificadas; exigir `scopeBinding` válido para célula real, não apenas verificá-lo se estiver presente; rejeitar duplicatas, célula fora da matriz, de outra tarefa não selecionada, revogada, nula onde valor necessário, falta de máscara ou escopo, natureza incompatível, versionamento e universo não demonstrados. `entity_id || cell_id` não é chave relacional autorizada. Não aceitar `leftKeys`, `rightKeys`, `leftCells`, `rightCells`, metadados factuais autodeclarados ou `allowTerritoryBridge`/`allowPeriodBridge` do cliente como prova. O caminho legado de demonstração continua isolado, sem aparecer em visualizações factuais. Não chamar a execução de cruzamento ao clicar em célula: os resultados são calculados no job autorizado e armazenados; quando ainda não executados, relatório mostra a estrutura e a lacuna.

Compatibilidade formal: `Compat_r(a,b) = AND(pass_k(a,b))` para requisitos materiais do contrato. K01 contrato; K02 chaves; K03 cardinalidade; K04 período; K05 território; K06 unidade e regra de transformação; K07 universo/grão; K08 admissibilidade. Aplicabilidade desconhecida e testemunho ausente bloqueiam. A operação relacional `R ⋈_r S` contém somente pares de chaves semanticamente equivalentes e compatíveis. Contagem de pares antes de filtros = soma por chave de `nR(k)*nS(k)` apenas se todas as combinações daquela chave forem admissíveis. Cardinalidade N:N inesperada bloqueia; ponte exige mapeamento documentado, pesos finitos, não negativos, soma unitária por origem quando cabível, vigência, universo e verificação. Não usar chave de apresentação para relação analítica. Unidades diferentes são permitidas apenas quando operador legítimo define a transformação e unidade de saída; igualdade de unidade não basta para compatibilidade. `compatValue=1` significa pré-condições satisfeitas, não resultado calculado. Operador booleano ou transversal pode produzir predicado ou registro, não grandeza econômica ou clínica.

Hiperarestas exigem simultaneidade e restrições conjuntas; rotas são composições dirigidas cujos elos têm seus próprios estados. Não afirmar causalidade a partir de caminhos, contagem de caminhos, associação ou relação estrutural. Todos os resultados derivados entram no grafo de dependências existente e são revogados por F23 quando insumo, versão ou contrato for invalidado.

## P08 — MISUS como analista de dados, não apenas visualizador de valores

A análise deve ser executada pelos motores determinísticos e métodos científicos já existentes, selecionados pela pergunta, domínio, tipo, estimand, desenho e dados efetivos. O sistema deve organizar, descrever, comparar, cruzar, detectar tendências, examinar qualidade e explicar resultados **quando houver suporte**. Não executar método por palavra-chave isolada, não inventar estatística, parâmetros, benchmark ou explicação causal. Métodos não implementados permanecem catalogados. A IA, se já autorizada por fluxo explícito, pode redigir interpretação a partir do snapshot/ledger de resultados, submetida ao `SynthesisAuditor`; não substituir operações matemáticas, criar números, claims, referências ou consultas. Para este patch, não acrescentar uso automático de Gemini. A explicação por célula deve funcionar integralmente sem Gemini por composição determinística de dados e templates em português.

Usar `MathematicalKernel`, `ScientificMethodsEngine`, `TransformationEngine`, `OECDCompositeEngine`, `ScenarioOptimizerEngine` e validadores existentes conforme aplicabilidade. As seguintes operações elementares são autorizadas somente quando seus contratos são satisfeitos; as fórmulas são regras condicionais, não dados observados:

| Operação | Fórmula/condição | Unidade e interpretação |
|---|---|---|
| Contagem de registros | `COUNT(rows)` de registros admissíveis | registros; não pessoas |
| Entidades únicas | cardinalidade das chaves de entidade válidas | entidades do tipo declarado; deduplicar e declarar cobertura |
| Total aditivo | `Σ x_i` em universo disjunto, mesmo conceito/unidade/período aditivo | unidade de entrada; total parcial se cobertura incompleta |
| Proporção | `N/D`, `D>0`, N subconjunto de D | proporção; multiplicar por 100 apenas para percentual |
| Taxa | `k*N/D`, denominador/exposição positivo, fator k do contrato | eventos por unidade de exposição/escala, não contagem de pessoas |
| Média/mediana | `Σ x_i/n` com `n>0`; mediana por valores ordenados e regra declarada | unidade comum; somente observações comparáveis |
| Diferença absoluta | `x_b-x_a` | mesma unidade; diferença de percentuais em pontos percentuais quando pertinente |
| Diferença relativa | `(x_b-x_a)/x_a`, base válida e não nula; percentual somente por fator 100 | razão/percentual relativo; não calcular quando base incompatível |
| Cobertura de chaves | `resolvedKeys/requiredKeys`, denominador positivo, buckets explícitos | proporção de preenchimento do plano, não cobertura sanitária |
| Balanço de estoque | `S_(t+1)=S_t+entradas-saídas`, mesmo objeto e período | unidade do estoque; saldos e fluxos distintos |
| Custo | `Σ q_i*c_i`, quantidade e custo unitário econômico verificado, mesma perspectiva/ano-base | moeda/ano-base; tarifa não é custo |
| RCEI/BML | `ΔC=C1-C0`, `ΔE=E1-E0`, `RCEI=ΔC/ΔE` se ΔE≠0; `BML=λΔE−ΔC` com λ fundamentado | R$/desfecho e R$; interpretar quadrantes e dominância; não inventar limiar |
| Associação/tendência | apenas método catalogado, inputs e condições válidos | resultado descritivo/estatístico conforme contrato, sem causalidade automática |

A fórmula deve ser selecionada pelo catálogo/operador registrado e não escolhida retroativamente para justificar um número. Se o método existente for mais específico ou restritivo, prevalece o contrato real. Não criar IC, SE, p-valor, posterior ou tendência a partir de simples gráfico. Não imputar por zero. Em valores monetários verificar moeda, ano-base, natureza, perspectiva e periodicidade. Para taxas agregadas, recompor numerador e denominador, não tirar média simples de taxas de tamanhos diferentes. Para contagem, não somar linhas repetidas. Para mudança de versão ou definição, bloquear comparação até equivalência validada. Em séries, gaps devem interromper a curva; não interpolar sem operação e autorização.

O resultado analítico de cada operação deve conter `methodId`, `formulaId`, versão de execução, inputs identificados, valores e unidades, passos reproduzíveis, valor bruto e arredondado, erro/incerteza quando existente, limitações, artefato/ponteiro e dependências. Se a célula for observação direta, explicar que não houve cálculo derivado; pode mostrar a definição operacional do indicador se sustentada, sem alegar que a aplicação recalculou a medida oficial. Se for campo documental, mostrar conteúdo/identidade verificados e condição, não converter em número. Se nenhuma operação ocorreu, registrar NÃO_PROCESSADO/NÃO_VERIFICADO ou estado existente adequado e `OPERATION_NOT_RUN` quando pertinente; não fabricar etapas.

## P09 — Contrato de relatório analítico universal por célula

Criar um único serviço de composição de relatório de célula, e um único componente `CellAnalysisReport` usado nas matrizes, metamatriz, resultados, gráficos e demais tabelas analíticas abrangidas. Reutilizar `ProvenanceTooltip` e `FormulaExplainer` internamente, preservando os 24 campos de proveniência existentes e a linguagem clara. `ProvenanceTooltip` não deve ser o único alvo clicável; a própria célula, valor, rótulo de relação ou lacuna deve abrir o relatório. A janela é um popover/dialog acessível com conteúdo rolável, não mero texto de atributo `title` e não um tooltip que desaparece ao mover o mouse. Em desktop ancorar à célula ou abrir dialog; em tela estreita usar painel/modal com foco. Permitir fechar por Escape e botão, restaurar foco, navegar por teclado e evitar sobreposição cortada. Não abrir várias janelas simultâneas sem necessidade.

O relatório é resolvido pelo ID real e versão da tarefa/célula/relação, nunca a partir do texto formatado da UI. Toda posição de catálogo ou resultado (inclusive diagonal, fora do escopo, sem contrato e lacuna) possui chave de relatório estável que remete a estrutura ou resultado real. A janela não dispara cálculo, chamada de IA, fonte externa ou nova análise. Pode buscar passivamente artefato já produzido. Se não houver artefato, mostrar motivo e condição para futura execução explícita.

Contrato auxiliar (adaptar a tipos existentes, não criar novas taxonomias):

```ts
interface CellReportRef {
  kind: 'DATA_CELL' | 'REQUIRED_SPEC' | 'K_POSITION' | 'CROSS_RESULT' |
        'PROJECTION_CELL' | 'HYPEREDGE' | 'CATALOG_FIELD';
  taskId: string | null; planDigest: string | null;
  refId: string; version: string; snapshotDigest: string | null;
}
interface CellAnalysisReportRecord {
  ref: CellReportRef;
  title: string; matrixId: MatrixId; relatedMatrixIds: MatrixId[];
  rowLabel: string; columnLabel: string; fieldId: string | null;
  definition: string | null; object: string | null;
  grain: string | null; entityKey: string | null; stratumId: string | null;
  territoryId: string | null; territoryLabel: string | null;
  period: string | null; definitionVersion: string | null;
  unit: string | null; rawValue: number | string | boolean | null;
  displayValue: string; valueKind: string; // renderização técnica, não estado epistêmico
  epistemicState: EpistemicState; operationalStatus: OperationalStatus;
  satyaOperationalStatus?: SATYAOperationalStatus;
  dataNature: DataNature | null;
  observedMask: 0 | 1 | null; definedMask: 0 | 1 | null;
  admissibilityMask: 0 | 1 | null;
  inputs: Array<{refId:string; label:string; value:number|string|boolean|null;
    unit:string|null; definitionVersion:string|null; provenanceRef:string|null}>;
  formulaRef: string | null; formula: FormulaExplanation | null;
  calculationExecuted: boolean; calculationSteps: string[];
  methodId: string | null; executionRef: string | null;
  resultRef: string | null; uncertainty: unknown | null;
  coverage: unknown | null; provenance: ProvenanceRecord | null;
  evidenceRefs: string[]; accessRefs: string[]; dependencyRefs: string[];
  blockers: string[]; missingRequirements: string[]; limitations: string[];
  interpretation: string; allowedUses: string[]; prohibitedUses: string[];
  compatFactors?: CompatFactorResult[]; joinAnalysis?: MetamatrixCrossingResult['joinAnalysis'];
  structuralStatus?: MetamatrixCellStatus; contractId?: string | null;
  revoked: boolean; releaseGlobal: false;
}
```

`unknown` para incerteza/cobertura no exemplo significa que o implementador deve usar o tipo existente específico e validado, jamais aceitar objeto arbitrário do cliente. `releaseGlobal:false` expressa que esta janela não concede homologação institucional. `rawValue` deve conservar o tipo real de entrada; adaptar de acordo com `MISUSDataCell` e artefatos tipados; booleanos não devem ser injetados em um contrato que não os admite. A associação da `FormulaExplanation` só ocorre por `formula_ref`/ID de execução ou outro vínculo explícito verificado. Não associar fórmula por similaridade textual. Se a tarefa não guardava vínculo necessário, exibir lacuna e não inventar.

Conteúdo obrigatório, em linguagem clara e com seção técnica expansível:

| Seção do relatório | Conteúdo |
|---|---|
| O que esta célula representa? | matriz, linha, coluna, objeto, variável, definição, população, unidade observacional, grão, território, competência e versão |
| Qual foi o resultado? | valor original, unidade, valor formatado, natureza do dado, estado epistemológico, estado operacional, máscaras, intervalo/erro se existentes; se não houver, “sem dado” com razão |
| Quais variáveis e dados foram utilizados? | lista de cada insumo, símbolo, valor, unidade, definição, chave, origem, versão e vínculo para célula/artefato pai; denominador/numerador explícitos quando aplicáveis |
| Qual fórmula e método? | fórmula exata, legenda de símbolos, contrato, condições e limitações; diferença entre definição de indicador e fórmula realmente aplicada |
| Como o cálculo foi realizado? | substituição dos valores observados/calculados, passos na ordem executada, resultado bruto, arredondamento, tolerância, método/execução e artefato; se não houve cálculo, declaração explícita |
| O que significa? | interpretação descritiva calibrada; comparação/trend somente se calculada e sustentada; sem generalização, sem causalidade indevida; em relação K, direção, operador, regra e resultado |
| De onde veio a informação? | origem, fonte/dataset, versão, acesso, âncora/recibo disponíveis, transformações, 24 campos de proveniência, dependências e restrições |
| O que falta e o que pode ser usado? | lacunas, gates, incompatibilidades, incerteza, cobertura, usos permitidos/proibidos, status de revogação, revisão humana quando exigida |

Para Kij, incluir ainda origem/destino, contrato estrutural, direção inversa se houver, fatores K01–K08 com testemunhos, chaves/variáveis utilizadas, cardinalidade, pares puros e compatíveis quando efetivamente avaliados, perdas, hiperarestas e resultado do operador ou bloqueio. Se houver vários cruzamentos/grãos dentro de Kij, abrir lista paginada e permitir inspecionar cada resultado, sem somar grandezas incompatíveis. Para campo sem dado, abrir a mesma janela e explicar por que está vazio, qual campo/fonte/insumo falta e quais operações ficam bloqueadas. Não fazer “tooltip de sucesso” para célula bloqueada.

Para valores de gráfico agregados, o relatório deve referir a célula de projeção e todas as entradas por IDs/paginação; se o gráfico apenas representa célula original, usar seu ID. Para grupo com múltiplas medidas, abrir relatório da medida clicada, não descrição genérica do gráfico. Nenhum HTML vindo de dado externo é executado. Sanitizar texto; preservar a cadeia de proveniência. Se a tarefa ou dependência foi revogada, invalidar cache de relatório e mostrar revogação; não exibir valor como ativo nem exportá-lo como liberado.

## P10 — Visualização web integral, vinculada aos mesmos artefatos

Integrar visualizações em todas as áreas que apresentam dados analíticos, inclusive `ResultadosUnificadosPage`, `MatrizesPage`, `MetamatrizPage`, `CruzamentosPage`, e nas seções de dados, indicadores, métodos/cenários existentes quando apresentam resultados da tarefa. Não redesenhar páginas meramente administrativas. Reutilizar `InstitutionalBarChart`, `ContextualGuide`, `HonestEmptyState`, `FormulaExplainer` e estilos existentes quando adequados; ampliar somente o necessário. Criar renderizador de visualização comum que recebe dados tipados e seus `CellReportRef`, nunca valores gerados por componente visual.

Regras de roteamento:

| Estrutura dos dados | Visualização admissível | Restrições |
|---|---|---|
| Células/grãos e dimensões variadas | tabela dinâmica e matriz | cabeçalhos, unidades, contexto, origem e lacunas por célula |
| Uma medida numérica comparável por categorias | barras | mesma unidade/definição, base de comparação declarada |
| Série de medida comparável por competências ordenadas | linhas/pontos | manter lacunas, sem inferir trajetória contínua de ausência |
| Duas dimensões categóricas e uma medida comparável | matriz de calor | escala por medida, legenda, missing distinto de zero |
| Observações pareadas de duas medidas numéricas | dispersão | pareamento por chave verificada; não inferir causa |
| Distribuição de observações comparáveis | histograma ou distribuição | bins e contagem calculados, não usar se só há total agregado |
| Partes mutuamente exclusivas de um total conhecido | composição em barras empilhadas | não usar se categorias se sobrepõem ou universo incompleto |
| Contratos dirigidos/hiperarestas | metamatriz e grafo de relações | diferenciar estrutura de execução e direção, sem peso arbitrário |
| Intervalos válidos | barras/linhas de intervalo | distinguir cota determinística, IC, intervalo de cenário, credibilidade |
| Dados insuficientes, heterogêneos ou documentais | tabela/relatório | não forçar gráfico quantitativo |

Cada ponto, barra, categoria ou célula é acionável e mantém a referência do relatório correspondente. Escala, ordenação, filtros de exibição e escolha de gráfico não alteram a medida armazenada. Se o usuário filtrar subconjunto, atualizar cabeçalho e denominador da visualização; não mudar escopo da tarefa nem chamar coleta. Eixos, legendas, títulos, unidades, território, competência, cobertura e natureza dos dados devem estar visíveis. Não ocultar informação contrária. Evitar gráficos decorativos, efeitos 3D, eixos duplos que induzem comparação não demonstrada e mistura de origem sem marcação. Para escala logarítmica, exigir valores positivos, razão adimensional e interpretação; não usar log para mascarar ausência.

A estrutura K é categórica; o heatmap de K não usa valores arbitrários de “força” da relação. Se resultado de K for numérico, apresentar medida, unidade e grão no quadro vinculado e usar escala só no conjunto comparável. O aplicativo deve ser um ambiente visual de investigação: selecionar campos, explorar cruzamentos, ler cálculos, analisar tendências e restrições a partir dos mesmos resultados, e não exibir uma coleção de cards desconectados. Não criar gráficos de demonstração no modo real.

## P11 — Integração, integridade, desempenho e segurança

1. Preservar `AnalysisTaskRecord`, acrescentando propriedades opcionais versionadas de seleção, plano, snapshots, partições, matrix views, resultados de relações, cobertura por chave e referências de relatório. Reusar armazenamento existente. Tarefas antigas sem metadados novos permanecem legíveis como históricas com limitação; não fazer backfill fictício. Não reconstruir valores ou estados de execução antigos a partir de coincidência de nomes.
2. `App.tsx`: manter contexto de seleção/tarefa explicitamente, separar rascunho de seleção e snapshot executado. `handleAnalyzeMatrixInScope` deve pré-marcar a matriz de origem como sugestão/seleção visível sem perder demais escolhas autorizadas; nunca disparar análise. Ao criar tarefa, navegar à visão analítica e vincular páginas a ID/versão selecionados; se tarefa mudou, fechar/atualizar relatório obsoleto. Não mesclar respostas assíncronas de tarefas diferentes. A navegação anterior permanece compatível.
3. `AnalisarSusWorkspace`: substituir blocos dispersos por seletor e prévia únicos, com controle básico e detalhes por expansão. Reusar botões de análise, atualização e sugestão explícitos. Sugestão de tema (quando solicitada) não modifica seleção até confirmação e não altera território/período escolhidos. Corrigir mensagens: `LOCAL_SNAPSHOT` não está consultando fonte online; atualização deve indicar modo e resultado verdadeiros.
4. `MatrizesPage` e `ResultadosUnificadosPage`: renderizar todas as matrizes/instâncias autorizadas e todos os valores alcançáveis por paginação; nenhuma restrição fixa `slice` nas listas de campos e resultados sem acesso às demais páginas. Toda célula tem acionamento de relatório; não esconder a origem dos dados. Resultados parciais explicitamente identificados. Comparações usam chave/definição/unidade/grão e fórmulas reais.
5. `MetamatrizPage` e `CruzamentosPage`: uma grade estrutural oficial compartilhada, vinculada aos resultados persistidos da tarefa; preservar a função de cruzamento explicitamente acionada já existente, quando utilizada fora do plano principal e autorizada, e registrar seu resultado na tarefa pertinente. A navegação/click na grade é consulta passiva ao relatório, não atalho de execução.
6. Segurança: manter allowlists, isolamento de corpus e conteúdo não confiável, política de secrets, validação de entrada, tratamento de acesso restrito e HTML/CSV seguros. Não aceitar dados arbitrários como fonte real, nem execução de código por fórmula textual, `eval` ou `Function`. Relatórios exibem âncora, IDs e campos disponíveis sem expor segredo, credencial, dado pessoal ou conteúdo não autorizado. Todo resultado de fonte externa permanece sujeito ao pipeline existente.
7. Performance: paginação/virtualização, memoização derivada do catálogo e snapshot, cache por digest de seleção/plano/tarefa/versão, invalidação na mudança; evitar recomputar a análise ao renderizar. Nenhuma perda silenciosa de campos, chaves ou relações. Carregar o relatório detalhado somente ao abrir, por consulta passiva; manter resumo estrutural imediato. Não executar cruzamentos de todos os registros por produto cartesiano bruto quando chaves indexadas e contratos permitem agrupamento eficiente. Limites de lotes e recursos são explícitos, não justificativa de cortar dados escondido.
8. Proveniência e validação: toda célula/projeção/cálculo/resultado K e relatório dependem dos insumos versionados; `ProvenancePropagator`, grafo e revogação existentes devem receber dependências derivadas adicionais quando aplicável. Não promover `ESTIMADO`/`SINTÉTICO` a `OBSERVADO`/`REAL`; manter marcações de origem não removíveis. Não certificar `release_global` nem revisão humana não realizada. Preservar auditoria A–L e anti-teatro de auditoria.

## P12 — Testes obrigatórios e critérios de aceitação

Adicionar `tests/analysis-visualization.test.ts` somente para as novas condições não cobertas, e incluir no script `test` existente de `package.json`. Ampliar testes existentes quando já houver grupo apropriado. Usar `tsx --test` e o ferramental presente; não adicionar dependência de teste/browser sem autorização. Fixtures sintéticas exclusivamente em testes, nunca carregadas no modo real. Não executar sincronizações reais em testes. Para interações de interface, quando o ambiente de teste não suportar DOM/browser, testar contratos, componentes/handlers e funções puras no ferramental existente e executar verificação manual explícita no preview se disponível. Não afirmar E2E executado se apenas análise estática ou teste de função ocorreu. Os seguintes são critérios de aceitação prescritivos, não resultados executados:

| ID | Caso de teste | Resultado exigido |
|---|---|---|
| WV01 | Abrir início, análise, matrizes, metamatriz e relatório | zero criação de tarefa, coleta, IA, síntese ou execução analítica automática |
| WV02 | Seleção inicial granular | sem território/período/perfil/matriz substantiva implícitos; políticas conservadoras identificadas |
| WV03 | Comparar `MATRICES_MI`, `PROFILES_MIS`, rotas, hiperarestas, finalidades, métodos, datasets e tipos territoriais com catálogo visual | nenhum ID omitido, duplicado ou fabricado; restrições e disponibilidade visíveis |
| WV04 | Comparar templates e todos os typedFields/rowGrainKeys/requiredContext com catálogo de campos | correspondência integral por chave tipada, campos sem binding explicitamente identificados |
| WV05 | Mais de 80 e 200 territórios, busca, filtros e paginação | todos os itens alcançáveis sem duplicar/perder; total filtrado correto; cursor obsoleto rejeitado |
| WV06 | Selecionar territórios/competências múltiplos e manter seleção ao trocar página | IDs preservados, ordem estável, nenhum fallback ou agregação implícita |
| WV07 | Escolher campo, perfil, matriz, método, operação; retirar seleção | prévia estrutural atualizada sem cálculo, coleta ou tarefa; dependências visíveis, sem sobrescrever escolha |
| WV08 | IDs desconhecidos, booleanos inválidos, parâmetros contraditórios, versão ou digest obsoleto | rejeição explícita no servidor, sem ignorar ou escolher default |
| WV09 | Perfis incompatíveis, dependência não confirmada, método apenas catalogado | operação dependente bloqueada; parte independente preservada |
| WV10 | Campos e estratos múltiplos, mesma variável em escopos distintos | chave integral distinta, cobertura e lacuna por `spec_key` correto |
| WV11 | Dado de outro município, período, versão, grão, estrato ou unidade | bloqueado no escopo, nunca reaproveitado |
| WV12 | Fonte restrita, catálogo não sincronizado, conector inexistente | campo/dataset visível com limite; sem coleta ou valor fictício |
| WV13 | Execução local e atualização autorizada | modo local não consulta rede; modo de atualização usa somente escopo/dataset autorizado |
| WV14 | Selecionar todas as dimensões | 20 matrizes estruturalmente acessíveis, 400 posições de K, diagonal não identidade; lista de instâncias em escopo sem omissões |
| WV15 | Selecionar conjunto não consecutivo de matrizes | todas as posições dirigidas do conjunto aparecem; relações não se limitam a vizinhos no array |
| WV16 | A→B sem B→A, diagonal, transversal, vizinhança candidata, sem contrato | classificação exatamente igual à do motor, sem autorização por cor/posição |
| WV17 | Mesmo nome territorial e período, variáveis/grãos incompatíveis | não declarar compatível por coincidência textual |
| WV18 | Chave arbitrária, `cell_id` como join, recibo ausente/forjado, ID duplicado/fora da tarefa/revogado | ramo factual bloqueia sem bypass |
| WV19 | N:N inesperado ou ponte sem evidência | bloqueio, não multiplicar contagens |
| WV20 | Contrato compatível mas operador ou insumo ausente | compatibilidade estrutural não se transforma em cálculo; valor nulo e razão |
| WV21 | Hiperaresta com um elo ausente ou veto | não declarar conjunção satisfeita pela média de pares |
| WV22 | Célula zero real, missing, documental, sintética, calculada, bloqueada e revogada | estados, máscaras e natureza preservados; todas as células acionáveis |
| WV23 | Projeção com medidas heterogêneas; taxa com D=0; série com gap; períodos cumulativos | não somar grandezas, não dividir por zero, não interpolar lacuna nem somar cumulativos |
| WV24 | Cálculo sintético com entradas conhecidas e método autorizado | valor, substituição, fórmula, unidade, passos e resultado reconciliam com oráculo independente simples |
| WV25 | Clique em célula MI, K, gráfico e lacuna; trocar tarefa | relatório correto por ID/versão, sem nova execução; não mostrar cache antigo |
| WV26 | Fórmula ausente ou não vinculada; dado direto de fonte | não atribuir fórmula fictícia nem alegar recálculo inexistente |
| WV27 | Proveniência, evidência, restrições, cobertura e revogação | relatório preserva 24 campos, referências, dependências e bloqueios; revogação invalida apresentação/uso |
| WV28 | Cobertura de chaves e cancelamento | buckets exclusivos, denominador planejado, faltantes/não processados separados, nenhum sucesso fictício |
| WV29 | Visualização responsiva e acessível | foco de teclado, Escape, rótulos, scroll, clique/toque, legenda não dependente só de cor, campos grandes sem DOM explosivo |
| WV30 | Tentativa de executar fórmula de texto/HTML externo ou sobrescrever gates | rejeição/sanitização, nenhum vazamento, nenhuma expansão de permissão |
| WV31 | Regressão de tarefas antigas, catálogo e navegação | formatos antigos legíveis, nenhuma criação de metadado fictício, nenhuma regressão de escopo |
| WV32 | Checagem de alterações | somente arquivos/símbolos necessários ao patch, sem dependências novas, deploy, fontes novas ou remoções fora do escopo |

Exigir que cada teste tenha fixture, oráculo, esperado, observado, comando/artefato e resultado real. Não alterar teste antigo para transformar uma falha em sucesso artificial. Se ocorrer incompatibilidade com um teste antigo por mudança explicitamente solicitada (p.ex. novo seletor granular), preservar teste do contrato legado e acrescentar teste separado da nova interface. Documentar alteração de expectativa legítima. A aprovação exige testes antigos e novos relevantes executados, compilação TypeScript e build, mais verificação da jornada visual quando houver ambiente. Se não for possível executar algum teste, declarar `NOT_RUN` como metadado de teste, identificar consequência e não proclamar homologação completa.

## P13 — Orquestração de implementação e fechamento obrigatório

Executar somente as etapas abaixo, na ordem de dependência. Não converter este procedimento em um agente que executa outras tarefas indefinidamente.

```text
PATCH_MISUS_WEB_DATA_VISUALIZATION:
  01. identificar os arquivos e símbolos locais efetivos de P01; congelar baseline local;
      confrontar catálogo e contratos existentes, localizar pontos de alteração;
      registrar divergência se a arquitetura atual não coincidir; não inventar arquivo.
  02. compilar inventário de campos, catálogos, tipos, bindings e operações existentes;
      implementar contratos auxiliares e catálogo único passivo (P03–P04).
  03. corrigir paginação e seletores de território, tempo, campos, dimensões, medidas,
      fontes, perfis, rotas, métodos e filtros; integrar painel único e resumo (P02–P04).
  04. implementar prévia de plano sem efeito externo, chaves granulares,
      dependências explícitas e validação servidor-cliente (P05).
  05. propagar plano confirmado por API, planejamento, partições, aquisição autorizada,
      resolução de chaves, isolamento, cobertura e cancelamento (P05).
  06. instanciar e apresentar todas as matrizes de resultado, projeções e lacunas (P06).
  07. substituir resumo de adjacência por avaliação dirigida completa em escopo;
      consumir grade oficial e registrar execução real, contratos, rotas e hiperarestas (P07).
  08. vincular métodos existentes, operadores, cálculos, valores e proveniência,
      com validação não compensatória (P08, P11).
  09. implementar relatório universal de célula, integrando proveniência, fórmula,
      interpretação, chaves, bloqueios e revogação (P09).
  10. integrar visualizações de dados a toda a jornada analítica e à navegação atual,
      mantendo uma única tarefa/snapshot de referência (P10–P11).
  11. executar os testes novos e regressão existentes, lint e build,
      sem instalar ferramentas, sem consulta externa e sem publicar (P12).
  12. verificar preview/jornada visual manual quando disponível, validar limitações,
      corrigir exclusivamente falhas do escopo até o limite autorizado;
      não alterar resultados de teste, não simular aprovação.
  13. entregar relatório final de patch com arquivos alterados, regras implementadas,
      evidência de testes, lacunas, pendências e decisão de liberação;
      encerrar sem ações adicionais.
```

Comandos existentes autorizados para checagem local, quando disponíveis e com dependências já instaladas: `npm run lint`, `npm run test`, `npm run build`. Se o ambiente usa o gerenciador já configurado, executar os scripts equivalentes sem instalar dependências. Não executar script de limpeza, não iniciar deploy, não enviar dados a terceiros. Não rodar servidor/preview indefinidamente; usar apenas o preview já disponível ou execução local deliberada para a verificação da interface, se permitido no ambiente. Não realizar coleta real, chamada de Gemini ou análise sanitária durante os testes do patch. Se o ambiente não fornece essas capacidades, registrar as verificações não executadas.

### P13.1 — Relatório obrigatório de implementação

Entregar somente quando o implementador tiver realizado as ações autorizadas, sem declarar resultado que não existe:

- Escopo e versão local antes/depois, sem inventar commits ou hashes.
- Arquivos e símbolos efetivamente modificados e motivo por P00–P13.
- Inventário por catálogo: total real, selecionáveis, indisponíveis com razão, verificação de igualdade com catálogos e campos tipados.
- Manifesto de seleção/plano: matriz/variável/escopo, dependências, comportamento de preview passivo, cobertura e limites.
- Resultado da integração das matrizes e K: posições estruturais, em escopo, contratadas, não avaliadas, bloqueadas, executadas, valores realmente produzidos e referências de relatório, quando testados.
- Testes executados (fixture/oráculo/observado/artefato), falhas, correções, lint, build e eventual verificação visual; operações não realizadas.
- Invariantes de segurança, natureza de dado, proveniência e revogação; revisar H01–H55 aplicáveis e auditoria A–L com ponteiros reais. Não alegar teste integral do PRAMANA só por executar testes do patch.
- Bloqueios, limitações, decisões técnicas tomadas e preservação do comportamento anterior. Não rotular protótipo como homologado ou `release_global=true`.

### P13.2 — Regra terminal

O MISUS estará atualizado no escopo solicitado somente quando a seleção mostrar todos os campos reais de catálogo, a prévia apresentar todas as matrizes candidatas e a metamatriz, o fluxo confirmado produzir resultados granulares com lacunas explícitas, a interface permitir a exploração visual integral e toda célula de resultado ou de bloqueio abrir seu relatório individual com identidade, valor, variáveis, fórmulas, cálculos efetivamente executados, método, evidência e interpretação. O resultado deve continuar verificável, não meramente visual.

GOOGLE E GEMINI: NÃO FAÇAM NADA ALÉM DO QUE ESTÁ EXPLICITAMENTE DEMANDADO NESTE PATCH. NÃO INTRODUZAM NOVA FUNCIONALIDADE POR INFERÊNCIA DE INTENÇÃO. NÃO ALTEREM ÁREAS NÃO RELACIONADAS. NÃO CRIEM DADOS, RESULTADOS, FONTES, PROVAS OU EXECUÇÕES FICTÍCIAS. NÃO REDUZAM O ESCOPO DE LISTAS, MATRIZES E RELATÓRIOS POR CONVENIÊNCIA. NÃO RELAXEM A GOVERNANÇA PARA FAZER UMA VISUALIZAÇÃO PARECER COMPLETA. SE UMA OPERAÇÃO NÃO PUDER SER EXECUTADA OU VALIDADA, REGISTREM A LACUNA E PRESERVEM O RESTANTE INDEPENDENTE. ENCERRAR IMEDIATAMENTE AO TÉRMINO DAS VERIFICAÇÕES AUTORIZADAS.

# FIM DO COMANDO DO PATCH
