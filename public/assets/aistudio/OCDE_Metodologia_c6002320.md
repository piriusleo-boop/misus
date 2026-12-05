# OCDE/JRC — Metodologia de construção de indicadores compostos

## Especificação técnico-metodológica para formalização algorítmica

**Fonte única:** OECD; European Commission, Joint Research Centre. *Handbook on Constructing Composite Indicators: Methodology and User Guide*. OECD Publishing, 2008. ISBN 978-92-64-04345-9. DOI indicado nos metadados do PDF: `10.1787/9789264043466-en`.

**Natureza:** extração metodológica em português, redigida em paráfrase, com fórmulas e especificação operacional derivada. Não é tradução oficial, transcrição integral da obra, norma obrigatória da OCDE, software implementado, nem atualização bibliográfica. Os métodos alternativos não são etapas cumulativas obrigatórias. O manual permite escolhas justificadas, condicionadas à finalidade e aos dados.

**Convenções:** `[M]` = conteúdo metodológico observado no manual; `[F]` = formalização operacional proposta para implementar esse conteúdo; `[L]` = lacuna, ressalva ou divergência documental. As indicações `p.` e `pp.` referem-se à paginação impressa; para as páginas numeradas do corpo, a página digital do PDF é a impressa + 2. Fórmulas abaixo usam notação harmonizada para explicitar índices, não uma reprodução tipográfica. Divergências substantivas estão no registro de ressalvas (§ 15).

---

## 0. Proveniência e limites de cobertura

| Campo | Registro |
|---|---|
| Arquivo | `metodologiaocde.pdf` |
| Acesso | Arquivo entregue pelo usuário, aberto no ambiente de processamento |
| Identificador | ISBN 978-92-64-04345-9 (impresso); DOI 10.1787/9789264043466-en (metadados do arquivo) |
| Extensão física | 162 páginas digitais; 3.105.577 bytes |
| SHA-256 | `8b82c5b5563122960170f3dff0607ba47eaeab5e7c4b85c9edaf28d58cf5eca7` |
| Prova de acesso | Extração programática da camada de texto página por página com PyMuPDF e Poppler; inspeção de conteúdo textual e de imagens selecionadas, incluindo Tabelas 1, 3, 4 e p. 86 |
| Âncora de leitura | “ideal sequence” (p. 19, abertura da Parte I) |
| Escopo | Introdução; Parte I, §§ 1.1–1.10 e 2.1–2.3; Parte II, §§ 3.1–8; conclusões, apêndice e notas técnicas pertinentes |
| Nível de acesso | ABERTA_SUFICIENTE para os procedimentos descritos; todas as páginas foram extraídas, mas não se certifica leitura visual integral linha a linha nem cotejo de cada símbolo |
| Estado | OBSERVADO para conteúdo efetivamente examinado; NÃO_VERIFICADO para a exatidão de passagens apontadas como ambíguas e para implementação futura |
| Corroboração | FONTE_ÚNICA; referências bibliográficas citadas no manual não foram abertas separadamente |
| Release | Especificação documental; NÃO é liberação de software, índice calculado ou certificação científica |

Foram excluídos da reprodução: prefácio e agradecimentos, narrativa histórica não necessária à operação, exemplos políticos e rankings de países, conjunto de dados integral do TAI, bibliografia não utilizada diretamente e dados históricos não pertinentes. O apêndice é usado apenas para estruturar o contrato de dados e distinguir estudo didático de regra geral. Nenhuma metodologia posterior ou de outra instituição foi incorporada como se fizesse parte da obra. O documento abrange o catálogo de etapas e métodos do manual, mas as técnicas apenas mencionadas ou remetidas à literatura não recebem detalhes inventados.

## 1. Escopo, princípio de construção e ontologia

**[M] Referências:** pp. 13–19, 22–23, 51–54, 137–139.

O indicador composto agrega medidas de um fenômeno multidimensional em um índice ou ordenação. A validade de seu uso depende da adequação à finalidade, da qualidade dos dados, da coerência das opções metodológicas e da transparência. A agregação não substitui a análise dos indicadores elementares. Se um conjunto desagregado de indicadores atende melhor à finalidade, não se deve forçar a síntese. A obra não trata dos indicadores antecedentes de ciclos econômicos como objeto central, embora mencione uma transformação para séries cíclicas. Não determina um quadro teórico substantivo universal nem um único algoritmo de construção.

### 1.1 Entidades de domínio

| Entidade | Definição operacional conforme o manual |
|---|---|
| Fenômeno | Objeto multidimensional cuja mensuração é pretendida. |
| Dimensão | Nível hierárquico mais abrangente de análise do fenômeno. |
| Objetivo | Direção de mudança desejada em uma dimensão; depende do contexto e da unidade de análise. |
| Indicador individual | Critério de avaliação de uma unidade em relação a determinado objetivo. |
| Variável | Medida construída, localizada no espaço e no tempo, que fornece o valor do indicador. |
| Unidade de comparação | País no manual; `c` é uma unidade genérica na formalização, desde que comparável. |
| Índice composto | Síntese cuja interpretação depende das convenções de agregação adotadas. |
| Escore | Valor de uma unidade sob um indicador ou método composto. |
| Ordenação | Relação de preferência entre unidades, eventualmente com empates ou soluções concorrentes. |

### 1.2 Notação

- `c = 1,...,M`: unidades comparadas; `q = 1,...,Q`: indicadores; `t`: período.
- `x[q,c,t]`: valor original; `I[q,c,t]`: valor transformado/normalizado; `w[r,q]`: peso pelo método `r`; `CI[c,t]`: escore composto.
- `C`: conjunto de unidades; `Qset`: conjunto de indicadores; `X`: matriz unidades × indicadores para um período, ou painel por período.
- Para as fórmulas de agregação, assumir orientação maior = melhor após o tratamento de direção. A preferência de `a` sobre `b` pelo critério `q` decorre de `x[q,a] > x[q,b]`; igualdade significa indiferença nesse critério. A orientação deve ser definida pelo objetivo; não presumir que toda variável tenha direção crescente.
- Quando a interpretação dos pesos exigir soma unitária: `sum_q(w[q]) = 1`. BOD e UCM possuem parametrizações próprias, não forçar normalização que altere o estimando ou a solução.

### 1.3 Escalas de mensuração (Box 3, pp. 53–54)

| Escala | Informação disponível | Transformação admissível | Consequência operacional |
|---|---|---|---|
| Nominal | Classes sem ordem | Relabeling bijetivo | Comparar classes, não somar códigos. |
| Ordinal | Classes ordenadas | Função estritamente crescente | Ordem é significativa; diferenças e razões não são presumidas. |
| Intervalar | Ordem e diferenças comparáveis | `a*x+b`, `a>0` | Zero arbitrário; razão entre níveis não é necessariamente significativa. |
| Razão | Ordem, diferenças e origem definida | `a*x`, `a>0` | Razões significativas dentro de condições de mensuração. |

**[F] Contrato prévio:** registrar escala, unidade, direção, população, cobertura, período, definição e regra de comparação antes de executar transformações. O significado deve sobreviver às mudanças admissíveis de unidade.

## 2. Orquestração das dez etapas

**[M] Referências:** pp. 19–21, Tabela 1; pp. 22–43; pp. 44–49, Tabela 5.

| ID | Etapa | Entradas | Entregáveis metodológicos |
|---|---|---|---|
| S01 | Estrutura teórica | Pergunta, finalidade, público, especialistas | Definição do fenômeno; hierarquia; critérios de seleção; documentação |
| S02 | Seleção das variáveis | Estrutura teórica, fontes e indicadores candidatos | Matriz original; catálogo e qualidade; forças e fragilidades; disponibilidade espacial e temporal |
| S03 | Dados ausentes | Matriz original, padrões de ausência | Matriz(es) completa(s) ou amostra explicitamente reduzida; confiabilidade das imputações; outliers; método documentado |
| S04 | Análise multivariada | Dados tratados e teoria | Estrutura estatística; agrupamentos; correlações; divergências em relação à teoria; diagnósticos |
| S05 | Normalização | Dados e escalas | Matriz transformada; parâmetros, referências e análise de extremos; justificativa |
| S06 | Ponderação e agregação | Estrutura, matriz normalizada, preferências | Pesos, significado dos pesos, regra agregadora, escores/ordenação e alternativas |
| S07 | Incerteza e sensibilidade | Modelo de referência, fontes de incerteza e alternativas | Distribuições, limites de incerteza, sensibilidade por fator e interações, robustez |
| S08 | Retorno aos detalhes | Escores/ordens e componentes | Perfis, decomposição, dominância e contribuição; resultados desagregados |
| S09 | Relação com variáveis externas | Índice, componentes, medidas independentes | Associações, regressões e estabilidade; interpretação sem circularidade |
| S10 | Visualização e disseminação | Resultados, componentes e metadados | Tabelas, gráficos, notas metodológicas, comunicação adequada ao usuário |

**[F] Grafo de execução:** sequência principal com retorno S04→S01/S02, S07→S03/S05/S06/S01, S08→S01/S02/S06, S09→S01/S06, e controle de qualidade em todas as etapas. Alterações devem disparar reexecução das etapas dependentes, preservando o cenário anterior. O manual não fornece uma máquina de estados nem um número universal de iterações.

```mermaid
flowchart TD
 A[S01 Estrutura teorica] --> B[S02 Selecao e qualidade]
 B --> C[S03 Ausencias e extremos]
 C --> D[S04 Multivariada]
 D --> E[S05 Normalizacao]
 D -. revisar estrutura .-> A
 E --> F[S06 Pesos e agregacao]
 F --> G[S07 Incerteza e sensibilidade]
 G -. alternativas .-> C
 G -. alternativas .-> E
 G -. alternativas .-> F
 G --> H[S08 Decomposicao]
 H -. revisar redundancia .-> B
 H --> I[S09 Validacao externa]
 I --> J[S10 Visualizacao e disseminacao]
 K[Qualidade e metadados em cada etapa] -.-> A
 K -.-> J
```

## 3. S01 — Desenvolvimento da estrutura teórica

**[M] Referência:** § 1.1, pp. 22–23.

Procedimento:

1. Definir o fenômeno, a finalidade do índice e a população de interesse; partir do que precisa ser medido, não apenas do que existe em bases de dados.
2. Decompor o fenômeno em dimensões e subdimensões. Identificar relações conceituais e empíricas entre elas; não exigir independência estatística das dimensões por definição.
3. Delimitar objetivos e orientação de cada critério. Estabelecer se o foco é insumo, processo, resultado, desempenho ou eficiência. Não misturar insumos e resultados sem uma justificativa coerente; para desempenho, considerar resultados ou relações resultado/insumo quando pertinentes.
4. Consultar especialistas e partes interessadas, inclusive para expressar diferentes concepções e prioridades.
5. Fixar critérios de inclusão/exclusão e documentar a ligação de cada indicador ao objetivo e à dimensão.

**[F] Interface:** `define_framework(purpose, phenomenon, units, objectives, stakeholders) -> Framework`; `validate_framework(framework) -> issues`. Saída: árvore `dimension -> objective -> indicator -> variable` (nós intermediários opcionais); matriz de justificativas; critérios de adequação. Não avançar para seleção definitiva sem objeto e objetivo definidos. Alteração do conceito requer nova versão.

## 4. S02 — Seleção das variáveis e qualidade dos dados

**[M] Referências:** § 1.2, pp. 23–24; §§ 2.1–2.3, pp. 44–49.

1. Inventariar variáveis candidatas, fontes, cobertura por país/unidade e período, acessibilidade, periodicidade, qualidade, natureza quantitativa (hard) ou qualitativa (soft), e função insumo/processo/resultado.
2. Avaliar pertinência ao fenômeno, solidez analítica, mensurabilidade, comparabilidade e relações com outros indicadores; registrar pontos fortes e fracos.
3. Quando não houver medida direta, avaliar proxies. Sempre que possível, verificar sua relação com o alvo por correlações e sensibilidade. Não confundir proxy e referente.
4. Avaliar dependência do tamanho das unidades (população, renda, comércio, área povoada etc.). Usar denominador apropriado quando a finalidade exigir uma comparação independente do tamanho. Documentar a definição do denominador e o que se pretende medir.
5. Preferir fontes oficiais quando demais atributos de qualidade forem equivalentes, sem reduzir qualidade ao estatuto da instituição.
6. Verificar diferenças de conceitos, unidades, classificações, metodologia e vintages temporais; investigar rupturas de séries, mudanças de cobertura e revisões. Explicitar reconciliação ou limitar o conjunto comparável.
7. Registrar limitações, compromissos e indicadores candidatos não selecionados. Revisar a disponibilidade e qualidade com novas coletas.

### 4.1 Matriz de metadados [F]

```yaml
indicator_id: null
variable_id: null
dimension_id: null
objective_id: null
concept: null
operational_definition: null
role: null                  # input | process | output, conforme objetivo
measurement_scale: null     # nominal | ordinal | interval | ratio
unit: null
direction: null             # maximize | minimize; outra regra requer justificativa
numerator_definition: null
denominator_definition: null
population: null
unit_of_comparison: null
period: null
coverage: null
source: null
vintage: null
proxy_for: null
proxy_validation: null
data_type: null              # hard | soft
known_errors: []
limitations: []
selection_rationale: null
```

### 4.2 Qualidade transversal [M] — sete dimensões

O perfil não é um escore universal de qualidade. A obra discute abordagens do FMI/Eurostat e utiliza as sete dimensões abaixo na Tabela 5. Seis são tratadas como títulos em § 2.2; a credibilidade aparece no tratamento da acurácia e na matriz.

| Dimensão | Avaliação dos dados e do processo |
|---|---|
| Relevância | Necessidades de usuários; cobertura equilibrada do conceito; proxies coerentes. |
| Acurácia | Erros de cobertura, amostragem, não resposta, resposta, processamento, mensuração, revisões; estimativas derivadas; limites da avaliação. |
| Credibilidade | Objetividade, profissionalismo, transparência, confiabilidade do produtor e do método. |
| Tempestividade | Defasagem entre referência e disponibilidade; pontualidade e coerência das vintages. |
| Acessibilidade | Canais, custos, formatos, disponibilidade de dados e metadados; possibilidade de reprodução por terceiros. |
| Interpretabilidade | Definições, unidades, classificações, explicações, limitações e documentação em níveis adequados ao usuário. |
| Coerência | Consistência e reconciliação entre unidades, fontes e períodos; diferenças documentadas de definições e métodos. |

Matriz de vínculos principais, conforme Tabela 5, p. 49 (não significa que células não marcadas sejam irrelevantes):

| Fase | R | A | Cr | T | Ac | I | Co |
|---|---|---|---|---|---|---|---|
| Estrutura teórica | X | | X | | | X | |
| Seleção dos dados | | X | X | X | | | |
| Imputação | X | X | X | X | | | |
| Multivariada | | X | | | | X | X |
| Normalização | | X | | | | X | X |
| Pesos/agregação | X | X | X | | | X | X |
| Retorno aos dados | X | | X | | | X | |
| Robustez/sensibilidade | | X | X | | | X | |
| Vínculos externos | X | | X | | | X | X |
| Visualização | X | | | | | X | |
| Disseminação | X | | X | | X | X | |

Legenda: R relevância; A acurácia; Cr credibilidade; T tempestividade; Ac acessibilidade; I interpretabilidade; Co coerência.

**[F] Saídas:** `RawData`, `IndicatorCatalog`, `QualityProfile`, `CoverageMatrix`, `SelectionLog`. Preservar dados originais e motivos de descarte. Ausência de um valor não é desempenho zero.

## 5. S03 — Tratamento de dados ausentes

**[M] Referências:** § 1.3, pp. 24–25; §§ 3.1–3.5, pp. 55–62; Box 4; notas 8–14, pp. 155–156.

### 5.1 Diagnóstico do mecanismo e escolha

- MCAR: ausência independente tanto dos valores observados como dos ausentes.
- MAR: condicionalmente aos dados observados, ausência independente dos valores ausentes.
- NMAR (MNAR): ausência dependente de valores ausentes; modelar explicitamente o mecanismo e fazer análise das hipóteses. O manual assinala a dificuldade de distinguir empiricamente mecanismos não ignoráveis.
- A exclusão de casos completos reduz informação e pode enviesar a amostra; o manual menciona 5% de ausência como referência prática para evitar exclusão, não como limiar científico universal.
- Imputação simples geralmente subestima incerteza; imputação múltipla permite propagar variabilidade. Verificar distribuição, domínio, plausibilidade e efeito final. Não selecionar método unicamente pela proporção ausente.
- Examinar outliers e sua influência no benchmark; não excluir automaticamente extremos substantivos.

### 5.2 Catálogo de métodos

| ID [F] | Método [M] | Procedimento e condições |
|---|---|---|
| IMP00 | Exclusão de casos incompletos | Usar universo explicitamente reduzido; avaliar MCAR/seleção, perda de cobertura e precisão. |
| IMP01 | Hot deck | Escolher doador observado semelhante nas covariáveis pertinentes; preencher a célula; registrar doador, critério de similaridade e variabilidade. |
| IMP02 | Substituição | Trocar unidade não respondente por unidade não selecionada do desenho amostral quando aplicável; não confundir com troca arbitrária de país. |
| IMP03 | Cold deck | Utilizar fonte externa, inclusive realização anterior, verificando compatibilidade do referente, período e definição. |
| IMP04 | Média, mediana ou moda incondicional | Estimar estatística dos valores observados; preencher somente ausências; respeitar escala e distribuição. |
| IMP05 | Médias condicionais/células de ajuste | Estratificar por variáveis observadas; obter médias por classe; ver nota 10 sobre variante em duas etapas. |
| IMP06 | Regressão | Ajustar preditores com observações completas e prever ausentes; selecionar conjunto adequado de regressoras. |
| IMP07 | Regressão estocástica | Acrescentar resíduo aleatório com variância estimada; reduz parte da distorção da regressão determinística. |
| IMP08 | Expectation–Maximisation (EM) | Maximizar verossimilhança dos dados observados mediante etapas iterativas E/M sob modelo e mecanismo de ausência apropriados. |
| IMP09 | Imputação múltipla (MI) | Produzir vários conjuntos plausíveis, analisar cada um e combinar estimativas e variâncias. |
| IMP10 | MI via MCMC | Usar amostras da distribuição dos parâmetros e dos ausentes; no modelo normal descrito, verificar pressupostos, estacionariedade e convergência. |

Não imputar quantitativamente códigos nominais sem justificativa: o manual sugere moda/hot/cold deck para nominais e regressões logística, ordinal ou multinomial para categóricos; arredondamento é uma possibilidade discutida, não garantia de validade.

### 5.3 Média e regressão (eqs. 1–3)

Se `Oq` é o conjunto de unidades com observação de `q`, `m_q = |Oq|`:

$$\bar x_q=\frac{1}{m_q}\sum_{c\in O_q}x_{q,c}.$$

Regressão da variável `h` nas covariáveis completas, estimada apenas com casos observados:

$$\widehat x_{h,c}=\widehat\beta_0+\sum_{j=1}^{h-1}\widehat\beta_jx_{j,c}.$$

Versão estocástica:

$$\widehat x_{h,c}=\widehat\beta_0+\sum_j\widehat\beta_jx_{j,c}+\epsilon_c,\quad\epsilon_c\sim N(0,\widehat\sigma^2).$$

Comparar subconjuntos de preditores mediante `R²`, medida de quadrados/resíduo, Mallows C e/ou seleção stepwise, conforme seção 3.3. A nota 12 contém convenções de SSE/SST e MSE com conflito de contagem de observações em relação ao texto principal; não codificar a notação de graus de liberdade literalmente sem resolver o tamanho da amostra de ajuste (ver § 15). Não tratar R² como único critério de qualidade. Estimar incerteza adicional por MI ou replicação.

### 5.4 EM (eqs. 4–7)

`X = (Xobs,Xmis)`; `theta` parâmetros. `L(theta|X)=k(X) f(X|theta)`. Para o exemplo normal independente com `M` observações, `log L` salvo constante é `-M/2 log(sigma²) - sum_c((x_c-mu)²)/(2 sigma²)`. O objetivo é maximizar a verossimilhança observada.

```text
initialize theta from observed data
repeat:
    E: evaluate expected complete-data log-likelihood given Xobs, theta
       and the model's conditional missing-data moments
    M: maximize this expectation over admissible theta
    assess changes in parameters, likelihood and covariance
until declared convergence criterion or iteration limit
check local solutions with alternative initializations
predict missing entries consistently with fitted model
```

**[F]** A escrita da etapa E usa esperança da log-verossimilhança completa, de acordo com o objetivo descrito no manual; não substituir termos de segunda ordem apenas pelo quadrado da média. Critérios numéricos, inicializações, tolerâncias e número máximo de iterações são parâmetros de implementação, não fixados pela obra.

### 5.5 MI e MCMC (eqs. 8–13, Figuras 10–11)

1. Obter modelo preditivo e distribuição posterior de parâmetros condicionada às observações e, quando houver, variáveis auxiliares `Y`.
2. Para cada imputação `n=1,...,N`, sortear `theta*` da posterior e `Xmis*` da distribuição condicional `f(Xmis|Y,Xobs,theta*)`.
3. Formar `X_n`, estimar o parâmetro de interesse `e_n` e sua variância `U_n` por método de dados completos. Para MCMC, iniciar com média/covariância, alternar imputação e atualização da posterior, verificar convergência e obter conjuntos que reflitam a incerteza.
4. Combinar estimativas e variâncias; manter o conjunto de imputações disponível, não apenas a média das células.

$$\bar e=\frac1N\sum_n e_n,\quad \bar U=\frac1N\sum_n U_n,\quad B=\frac1{N-1}\sum_n(e_n-\bar e)^2.$$
$$T=\bar U+\left(1+\frac1N\right)B,\quad r=\frac{(1+1/N)B}{\bar U},\quad \nu=(N-1)(1+1/r)^2.$$

Para parâmetro escalar e pressupostos apropriados, intervalo aproximado `e_bar ± t_quantile(df=nu)*sqrt(T)`. Para vetores, a forma de B é produto externo (eq. 11). Casos degenerados requerem tratamento explícito. Para ranques não lineares e MCA, propagar as imputações por todo o pipeline e reportar distribuição de ranques em vez de presumir aplicabilidade direta do pooling escalar.

### 5.6 Comparação e confiabilidade das imputações (Box 4, p. 62)

Retirar artificialmente observações de uma região completa representativa; reproduzir padrão/proporção de ausências relevantes; estimar por métodos candidatos; comparar predições `P_i` com observações ocultadas `O_i`. Repetir com reamostragem para avaliar variabilidade.

$$RMSE=\sqrt{\frac1n\sum_i(P_i-O_i)^2},\qquad MAE=\frac1n\sum_i|P_i-O_i|.$$

Também usar correlação `R` e `R²`; complementar por índice de concordância de Willmott (Box 4), dependente da convenção `k=1` ou `2` e das distâncias da média observada. **[L]** O expoente externo e o tratamento de módulos na representação impressa precisam de cotejo antes de implementar essa fórmula literalmente; manter o método referenciado e não o executar como se fosse inequívoco. Correlação alta não implica erros pequenos. Comparar métricas apropriadas à escala e ao uso final. Registrar incerteza via bootstrap quando pressupostos permitirem.

**[F] Saídas/gate:** `MissingnessReport`, `ImputationModel`, `CompletedDatasets[]`, `ObservedImputedMask`, `ImputationDiagnostics`, `OutlierReport`. Impedir processamento dependente quando ausência material não puder ser tratada justificadamente; não completar valores por conveniência. Manter observações e imputações distintas.

## 6. S04 — Análise multivariada

**[M] Referências:** § 1.4, pp. 25–27, Tabela 2; §§ 4.1–4.5, pp. 63–82; Boxes 5–7; notas 15–20.

Objetivos: conhecer estrutura dos indicadores e unidades, detectar informações sobrepostas e lacunas, comparar estrutura estatística e teórica, avaliar decisões subsequentes. Métodos exploratórios não conferem significado substantivo automático a fatores nem causalidade. A quantidade de casos em relação às variáveis, escalas, outliers e pressupostos condicionam o uso.

### 6.1 PCA — análise de componentes principais (eqs. 14–16)

1. Formar matriz X; centrar ou padronizar variáveis quando escalas possam dominar artificialmente a análise.
2. Estimar matriz de covariâncias `S` (ou correlação `R` com variáveis padronizadas).
3. Decompor em autovalores `lambda_i` e autovetores unitários `a_i`: `S a_i = lambda_i a_i`.
4. Ordenar autovalores decrescentes; obter escores de componentes `Z_i = X_centered a_i`; verificar ortogonalidade, `lambda_i >= 0` salvo erro numérico e `sum(lambda)=trace(S)`.
5. Calcular fração de variância `lambda_i/sum(lambda)` e acumulada; avaliar cargas de cada indicador (correlação indicador–componente), escores e comunalidades conforme técnica. Para PCA sobre matriz de correlação, cargas usuais são `sqrt(lambda_i)*a_i`; distinguir de autovetores e coeficientes de escore.
6. Reter componentes conforme critérios justificados (abaixo); confrontar interpretação com dimensões teóricas.
7. Quando a amostragem e o objetivo permitirem, aplicar bootstrap (reamostragem com reposição de unidades) para avaliar estabilidade de autovalores/autovetores e intervalos empíricos. O exemplo de 1.000 reamostragens não é parâmetro universal.

### 6.2 FA — análise fatorial (eq. 17)

Modelo de fatores comuns para variáveis padronizadas:

$$x_q=\sum_{j=1}^{m}\alpha_{qj}F_j+e_q.$$

No modelo apresentado, fatores comuns não correlacionados, média zero e variância um; termos específicos com média zero e pressupostos de independência. Decompor variância comum e específica. Estimar fatores por PCA usada como extração, máxima verossimilhança, eixos principais ou método do centroide (alternativas referidas). Reter fatores, rotacionar (por exemplo, varimax), inspecionar cargas, comunalidades, cruzamentos e interpretação. A rotação altera cargas e distribuição da variância entre fatores retidos, preservando o total sob a rotação ortogonal indicada. Comparar soluções de extração e rotação; a escolha repercute nos pesos.

#### 6.2.1 Diagnósticos e critérios de retenção

| Diagnóstico | Uso indicado e ressalva |
|---|---|
| Número de casos | Box 5 apresenta regras divergentes (3:1, 5:1, 10:1; mínimos 100, 150–300, 200; regra de 51 a mais que Q). São heurísticas, não critério necessário/suficiente universal. |
| Seleção teórica | Não retirar indicadores substantivos só para obter solução fatorial visualmente limpa. |
| Outliers | Distância de Mahalanobis; explorar remoção ou relação com covariáveis e sensibilidade. |
| Escala/linearidade | Preferir intervalar/razão; ordinal pode ser usada quando a métrica não estiver gravemente distorcida. Examinar linearidade e distribuição. |
| Normalidade | PCA descritiva não pressupõe normalidade; testes inferenciais e FA por ML podem exigi-la. |
| Correlações | Correlações fracas limitam redução; excessivas podem indicar colinearidade ou duplicação. Erros de medida correlacionados violam pressupostos de métodos discutidos. |
| KMO | Comparar correlações simples e parciais; referência de 0,60, preferível >0,80 na discussão. Examinar indicadores individuais; não eliminar mecanicamente. |
| VIF | Recíproco da tolerância; referências 4 ou 5 são convencionais. |
| Bartlett | Teste de esfericidade (matriz identidade); sensível ao tamanho amostral; avaliar em conjunto com KMO. |

Critérios alternativos de retenção (Box 6): Kaiser (autovalores abaixo de 1 descartados, para dados padronizados), gráfico scree (inflexão), variância acumulada (80% ou 90% como exemplos), Jolliffe (limite 0,70) e interpretabilidade. Bootstrap pode complementar os critérios. Na ponderação PCA/FA, § 6.1 discute ainda `lambda>1`, contribuição individual superior a 10% e cumulativa superior a 60%, como práticas; o próprio exemplo retém um fator próximo a 1. Não aplicar todos como uma regra rígida universal.

### 6.3 Alfa de Cronbach (eq. 18)

Para Q itens e `S_total = sum_q x_q` (variância entre unidades):

$$\alpha=\frac{Q}{Q-1}\left(1-\frac{\sum_q\operatorname{Var}(x_q)}{\operatorname{Var}(S_{total})}\right).$$

Calcular coeficiente geral e, para cada item, correlação item-total e alfa após sua remoção. Quando variâncias diferem muito, padronizar. O limiar 0,70 é uma referência entre outras (0,60, 0,75, 0,80). Alfa alto não prova unidimensionalidade nem validade de conteúdo; método é apropriado a escalas de itens somados e não a todo indicador multidimensional. Se variância do total é zero ou Q<2, não calcular. Confrontar itens com baixa correlação com a teoria, não excluí-los automaticamente.

### 6.4 Análise de agrupamentos — CLA

Aplicações: perfis de unidades; diagnóstico de escolhas; divulgação sem perder dimensões; grupos para imputação; agregação estatística descritiva. Selecionar variáveis, escala, distância, regra de ligação e número de grupos em função da finalidade. O método sempre pode produzir grupos sem que sejam substantivamente úteis.

Distâncias da Tabela 12, p. 75 (a tabela emprega normalização por número `d` de dimensões nas primeiras e na distância de potência; usar a convenção escolhida de modo consistente):

| ID | Distância | Fórmula harmonizada |
|---|---|---|
| DIST01 | Euclidiana média quadrática | `sqrt(sum_i((x_i-y_i)^2)/d)` |
| DIST02 | Euclidiana quadrática média | `sum_i((x_i-y_i)^2)/d` |
| DIST03 | Manhattan média | `sum_i(abs(x_i-y_i))/d` |
| DIST04 | Chebyshev | `max_i abs(x_i-y_i)` |
| DIST05 | Potência | `(sum_i(abs(x_i-y_i)^p)/d)^(1/r)`, parâmetros positivos; módulo explicitado na formalização para evitar potências inválidas |
| DIST06 | Discordância proporcional | `count_i(x_i != y_i)/d`, dados categóricos |

Para comparação com bibliotecas que usam soma sem dividir por `d`, registrar a convenção, pois valores absolutos e limiares de distância mudam. Padronizar quando magnitudes/unidades criem influência indevida. Não usar distância aritmética sobre códigos nominais arbitrários.

Agrupamento hierárquico aglomerativo:

```text
start one cluster per unit
while more than one cluster:
    compute chosen inter-cluster dissimilarity
    merge closest admissible pair
    record fusion step and distance
choose cut using dendrogram, jumps in linkage distance and substantive interpretation
```

Regras de ligação: simples (menor distância), completa (maior), média não ponderada entre pares, média ponderada e variantes por centróide (distinguir convenções da biblioteca), Ward (menor incremento da soma de quadrados intragrupo). O manual descreve escolhas, não fixa única. A escolha do corte é subjetiva; saltos no gráfico de fusões podem apontar união de grupos muito distintos ou extremos.

K-means não hierárquico: selecionar k; inicializar centros; alternar atribuição ao grupo mais próximo e atualização de médias; procurar partição com baixa variabilidade interna, alta distinção entre grupos; comparar inicializações e k; avaliar perfis. Testes comuns de diferenças entre grupos definidos pelos próprios dados não são inferência válida independente. Tandem PCA→cluster pode ocultar estrutura de classificação. Alternativa: factorial k-means, que ajusta simultaneamente partição discreta e representação fatorial ortogonal por mínimos quadrados alternados; o manual menciona, mas não especifica todos os passos do solver.

### 6.5 Métodos multivariados adicionais (pp. 79–82)

| Método | Finalidade | Condições e saída |
|---|---|---|
| Análise de correspondência | Reduzir tabela de categorias, visualizar proximidade entre linhas/colunas | Frequências não negativas; distância qui-quadrado; dimensões exploratórias; mapa de correspondências; categorização pode perder informação. |
| Correlação canônica (CCA) | Encontrar combinações lineares `U=a'X`, `V=b'Y` de dois conjuntos que maximizem `corr(U,V)` | Estimar autovalores/autovetores, correlações canônicas e cargas; avaliar amostra, redundância, pressupostos; fórmula de teste apresentada no manual necessita cotejo antes de inferência (ver § 15). |
| Análise discriminante (DFA) | Classificar unidades em grupos definidos previamente | Funções discriminantes; separação entre grupos e distâncias de Mahalanobis; avaliar linearidade, aditividade, colinearidade, outliers e n/p; não confundir com cluster sem grupos prévios. |
| Escalonamento multidimensional/unfolding | Representação de baixa dimensão associada a similaridade | Métodos mencionados; solver completo não especificado no manual. |

### 6.6 Medidas de associação (Box 7)

- Pearson: `r = cov(X,Y)/(sd(X)*sd(Y))`; associação linear. `r²` interpreta a fração de variância em regressão linear simples com intercepto.
- Spearman: Pearson entre postos; sem empates, `rho=1-6*sum(d_i²)/(n*(n²-1))`; com empates, usar convenção de ranks apropriada. O manual menciona aproximação t para amostras suficientemente grandes.
- Kendall tau, sem empates: `tau=4P/(n*(n-1))-1`, `P` pares concordantes. Empates exigem variante documentada; o manual não detalha a correção.
- Razão de correlação: `eta²=sum_g n_g*(mean_g-mean_all)^2 / sum_i (y_i-mean_all)^2`.
- Informação mútua discreta: `MI(X;Y)=sum_x,y p(x,y) log2(p(x,y)/(p(x)p(y)))`, termos de probabilidade conjunta zero não contribuem; generalização de dependência referida como correlação total/multi-informação.
- Cópulas: representação multivariada da dependência; técnica mencionada, sem algoritmo de estimação completo.

**[F] Saída:** `AssociationMatrix`, `PCADiagnostics`, `FactorSolution`, `ReliabilityReport`, `ClusterProfiles`, `TheoryEmpiricalComparison`. Rever redundâncias e lacunas sem transformar correlação em evidência de identidade de conceitos.

## 7. S05 — Normalização e transformação de escalas

**[M] Referências:** § 1.5, pp. 27–31, Tabela 3; §§ 5.1–5.7, pp. 83–88; Tabelas 14–15, Box 8; nota 21.

Finalidade: tornar os indicadores comparáveis para a operação de agregação, preservando as propriedades relevantes da escala e a interpretação temporal. Uma transformação pode ser adequada a determinada agregação e inadequada a outra. Examinar extremos, assimetria, referência, invariância a unidades e finalidade do índice. Métodos ordinais não preservam magnitudes. Em alguns casos a própria unidade original já é apropriada, inclusive quando o método apenas usa ordem ou quando razões/percentuais são substantivamente relevantes; não transformar por ritual.

### 7.1 Pré-transformação

- Ajuste por tamanho: quando necessário e justificado na etapa de seleção, dividir pela medida pertinente de exposição/tamanho, sem confundir ajuste com normalização estatística.
- Orientação: para cada indicador definir qual valor representa preferência. **[F]** Em escalas quantitativas, reversão pode ser feita por transformação compatível (por exemplo, `1-I` para Min-Max originalmente crescente); para ordenações, inverter a comparação. Não aplicar a mesma fórmula a objetivos de maximizar/minimizar se as propriedades da escala mudarem.
- Teste de invariância: a razão `x/x_ref` é invariável sob `x'=a*x` com `a>0`, mas em geral não sob `x'=a*x+b`. O exemplo do manual troca Celsius e Fahrenheit e mostra mudança de composição/ordenação. Z-score e Min-Max com referências transformadas de modo correspondente preservam valores sob mudança afim positiva.
- Assimetria positiva: considerar `y=log(x)`, com `x>0`. Comprime a cauda direita e muda a valoração marginal; uma soma ponderada de logaritmos equivale ao logaritmo da agregação geométrica na escala original. Registrar a base logarítmica e o objetivo; não usar deslocamento arbitrário para resolver zeros.
- Extremos: investigar se representam erro ou informação verdadeira. O exemplo de limitar a distribuição aos percentis 2,5 e 97,5 é ilustrativo. O procedimento substitui extremos pelos valores-limite (winsorização), não elimina a unidade. Preservar original, limites, casos afetados e cenários com/sem transformação.

### 7.2 Métodos de normalização

Seja `a_q` a referência de um indicador, `mu_q` sua média, `s_q` desvio-padrão e `m_q`, `M_q` seu mínimo e máximo. Definir se referências se aplicam ao período atual, período-base `t0`, conjunto de períodos ou benchmark externo. A nomenclatura dos IDs é [F].

| ID | Método | Definição operacional | Restrição/efeito |
|---|---|---|---|
| N01 | Ranking | `I[q,c,t]=rank(x[q,c,t])` | Determinar orientação e empates; robusto à magnitude de extremos; perde distância entre posições. |
| N02 | Z-score | `(x-mu)/s` | `s>0`; referências por período ou fixas em t0; média zero e desvio um na amostra de referência; extremos podem dominar. |
| N03 | Min-Max | `(x-m)/(M-m)` | `M>m`; dados usados como referência têm intervalo [0,1]; sensível a extremos e amplifica dispersões originalmente pequenas. |
| N04 | Distância a referência | `x/a` ou `(x-a)/a` | `a != 0`; escalas e interpretação compatíveis; referência média, líder, unidade externa, meta ou a própria unidade em t0. |
| N05 | Escala categórica | Transformar intervalos/percentis em classes de pontuação | Fixar fronteiras, regra de empate e período; perde variação intraclasse, pode impor separações artificiais. |
| N06 | Acima/abaixo da média | `v=x/a`; +1 se `v>1+p`, 0 se `1-p<=v<=1+p`, -1 se `v<1-p` | `p>=0`, referência adequada não nula; zona neutra, perda de magnitude e arbitrariedade de p. |
| N07 | Indicadores cíclicos | `u_t=(x_t-mean_t(x))/mean_t(abs(x_t-mean_t(x)))`; forma de índice com +100 descrita em prosa | Série temporal; dispersão absoluta média positiva; declarar se a saída é centrada em 0 ou 100. Não equivale a um sistema completo de indicadores antecedentes. |
| N08 | Balanço de opiniões | `100/N_e * sum_e sign(x_e,t-x_e,t-1)` | Respostas diretas por especialista; `N_e>0`, sinais +1/0/-1; categorias qualitativas de aumento, estabilidade, redução. |
| N09 | Variação anual percentual | `100*(x_t-x_(t-1))/x_(t-1)` | Fórmula da seção 5.7, p. 86; exige série temporal e base não nula. A Tabela 3 diverge, ver § 15. |
| N10 | Sem normalização | `I=x` | Só quando a agregação e a escala permitem; não supor comparabilidade por ausência de transformação. |

Exemplo de escala categórica da Tabela 3 (p. 30), não padrão obrigatório: pontos 0 para abaixo de P15; 20 de P15 a abaixo de P25; 40 de P25 a abaixo de P65; 60 de P65 a abaixo de P85; 80 de P85 a abaixo de P95; 100 a partir de P95. Escolher quantis coerentes com a distribuição e a finalidade; não usar cortes ilustrativos universalmente.

### 7.3 Política temporal

1. Referência móvel: média, desvio, mínimo e máximo por período. Mede posição relativa contemporânea; não confundir com evolução absoluta.
2. Referência fixa: parâmetros de `t0`; permitir valores futuros fora do intervalo inicial (por exemplo, Min-Max >1). Não truncar automaticamente; isso mudaria o significado do indicador.
3. Referência conjunta: extremos calculados sobre todas as unidades e períodos de `T`; ao acrescentar período, reavaliar parâmetros e recalcular série anterior para comparabilidade, preservando versões.
4. Distância à referência: usar o mesmo país/meta/período-base quando se pretende uma evolução absoluta relativa a benchmark fixo; utilizar referência dinâmica quando se pretende posição relativa.
5. Distância temporal (Box 8, p. 88): `S_ij(level)=T_i(level)-T_j(level)`, em que `T_i(level)` é o instante em que a unidade i atinge o nível. Requer série, benchmark ou projeções; não confundir com diferença vertical de valores. **[F]** Se múltiplas passagens pelo nível ou ausência de passagem, explicitar convenção ou não calcular. A segunda fórmula de Box 8 para mudança de nível mistura índices i/j; ver § 15.

**[F] Interface:** `fit_normalizer(X_reference, metadata, config) -> NormalizerParams`; `transform(X, params) -> I`; `audit_normalization(X, I, config) -> Diagnostic`. Guardar referências, escala, transformação, orientação, regra de empate, células alteradas, exceções e período. Bloquear divisão por zero, variância nula ou log fora do domínio; encaminhar a revisão de S02/S05. Não substituir valor indefinido por zero.

## 8. S06-A — Métodos de ponderação

**[M] Referências:** § 1.6, pp. 31–34, Tabela 4; §§ 6.1–6.9, pp. 89–102, Tabelas 16–24; notas 22–32.

Pesos podem resultar de propriedades estatísticas, modelos latentes, otimização ou preferências de especialistas/público. Não são automaticamente importância causal. Escolha de pesos envolve juízo de valor; seu significado matemático precisa corresponder à agregação. Pesos iguais não significam ausência de pesos. A igualdade entre indicadores não garante igualdade entre dimensões, caso o número de indicadores seja desigual. Correlacionados podem medir aspectos distintos; determinar redundância em conjunto com análise teórica. Ponderação por qualidade dos dados pode favorecer domínios fáceis de medir e penalizar domínios relevantes com dados difíceis. Documentar.

### 8.1 W01 — Ponderação igual (EW)

Para Q indicadores, `w_q=1/Q`, caso a intenção seja igualar cada indicador. Se a intenção for igualar D dimensões, fixar `W_d=1/D` e distribuir o peso de cada dimensão entre seus `Q_d` indicadores conforme regra declarada (por exemplo, `w_q=W_d/Q_d`). A segunda é formalização hierárquica [F] da advertência da obra. Verificar soma de pesos efetiva de cada dimensão. Testar alternativas à igualdade.

### 8.2 W02 — PCA/FA (pp. 89–91)

Finalidade: corrigir sobreposição de informação e sintetizar dimensões estatísticas, não estimar importância teórica de cada variável. Requer estrutura de correlação adequada; não extrair pesos interpretáveis quando não houver fatores compartilhados. Usar unidade comum ou padronização.

Procedimento conforme §§ 4 e 6.1 e Tabela 17:

1. Estimar estrutura de correlações e reter m fatores/componentes segundo critérios documentados.
2. Rotacionar, normalmente varimax; calcular cargas `l[q,j]`.
3. Calcular variância explicada pelo fator `V_j = sum_q l[q,j]^2`. A contribuição relativa do indicador ao fator é `a[q,j]=l[q,j]^2/V_j`.
4. Agrupar indicadores em compostos intermediários conforme a carga relevante, com critério explícito para sinal, magnitude e cargas cruzadas. A regra ilustrada na Tabela 17 seleciona cargas expressivas; o manual não especifica desempate universal.
5. Atribuir ao fator `b_j=V_j/sum_k V_k`. Combinar `v_q=sum_j b_j*a[q,j]*membership[q,j]` para obter pesos preliminares. `membership` representa o pertencimento definido; não presumir que um indicador com carga negativa mede objetivo inverso sem revisão conceitual.
6. Para soma unitária, reescalar `w_q=v_q/sum(v)` quando necessário (nota 25). Comparar diferentes extrações (PC, ML etc.) e agrupamentos; preservar resultados alternativos.

Saídas: matriz de cargas, cargas quadradas, variância por fator, pertencimento, pesos preliminares e finais, indicadores não contemplados e justificativa.

### 8.3 W03 — DEA (pp. 91–92)

DEA usa programação linear para estimar fronteira de desempenho como benchmark. Na apresentação de duas dimensões, projetar a unidade radialmente para a fronteira; razão entre distância observada à origem e distância projetada à origem é o índice de eficiência. Hipóteses apresentadas: pesos positivos, orientação maior=melhor, não discriminação entre melhores unidades em dimensões individuais, e convexidade das combinações admissíveis de melhores desempenhos. O benchmark pode ser construído com combinação de unidades ou preferência externa. Pesos variam com unidade e sua posição. O manual desenvolve a aplicação a indicadores compostos como BOD, não uma especificação geral de todos os modelos DEA de insumo/produto, retornos de escala e orientações.

### 8.4 W04 — Benefit of the Doubt, BOD (eqs. 19–22, pp. 92–94)

Preparar indicadores orientados, não negativos e comparáveis (Min-Max na aplicação). Para unidade avaliada c, buscar pesos que maximizem seu resultado em relação ao melhor benchmark alcançável com os mesmos pesos:

$$CI_c(w)=\frac{\sum_{q=1}^Q w_{qc} I_{qc}}{\max_{k\in C}\sum_{q=1}^Q w_{qc}I_{qk}}.$$

O vetor de referência depende de `w`; pesos são específicos da unidade. A equação 19 apresenta índice de soma inconsistente com a definição, e a equação 22 alterna `k`/`c` na notação; a formulação a seguir explicita o problema conforme texto e eqs. 20–21.

```text
for each target c:
    solve linear_program:
        maximize   sum_q I[q,c] * w[q,c]
        subject to for every benchmark unit k:
                     sum_q I[q,k] * w[q,c] <= 1
                   w[q,c] >= 0
                   optional declared relative-weight constraints
    return objective_value, optimal_weights, active_benchmarks, solver_status
```

O valor ótimo fica entre 0 e 1 quando a formulação tem benchmark não degenerado. Não impor `sum(w)=1` indiscriminadamente no problema linear escalado; isso pode alterar a otimização. Restrições relativas podem limitar flexibilidade: `l_q * sum(w) <= w_q <= u_q * sum(w)`. A nota 29 usa limites de 10% a 15% no exemplo, não norma. Outra versão impõe limites às participações `share_q=w_q I_q/CI` em vez de aos pesos, desde que `CI>0`. As participações somam 1. Verificar factibilidade, degeneração, múltiplos ótimos e comparabilidade quando pesos e benchmarks variam. Caso a regra proíba compensação, não usar BOD como pesos fixos de importância sem resolver a incompatibilidade. Reotimizar quando excluir indicador.

### 8.5 W05 — Modelo de componentes não observados, UCM (eqs. 23–26, pp. 94–96)

Fenômeno latente `ph(c)`, observado por indicadores ruidosos:

$$I(c,q)=\alpha_q+\beta_q[ph(c)+\epsilon(c,q)].$$

Modelo apresentado: `ph` média 0, variância 1; erro média 0, variância `sigma_q²` específica do indicador e comum entre unidades, erros não correlacionados entre indicadores/unidades conforme hipóteses. Normalidade simplifica estimativa; ML usa essa hipótese, nota 30 menciona momentos como alternativa. Normalização Min-Max no exemplo. Estimar `alpha_q`, `beta_q`, `sigma_q²`, verificando identificabilidade (o texto indica pelo menos três indicadores por unidade para modelo exatamente identificado, sem dispensar demais condições). Para `Q(c)` indicadores disponíveis:

$$w(c,q)=\frac{\sigma_q^{-2}}{1+\sum_{j\in Q(c)}\sigma_j^{-2}},$$
$$\widehat{ph}(c)=\sum_{q\in Q(c)}w(c,q)\frac{I(c,q)-\alpha_q}{\beta_q},$$
$$\operatorname{Var}[ph(c)|I(c,.)]=\left(1+\sum_{q\in Q(c)}\sigma_q^{-2}\right)^{-1}.$$

Pesos dão maior contribuição a indicadores mais precisos. A soma dos coeficientes não é necessariamente um, devido ao termo da variância a priori; não reescalar por reflexo. Se conjuntos de indicadores disponíveis variam, pesos variam por unidade; discutir comparabilidade. Exigir `beta_q != 0`, variâncias positivas e modelo estimável. Retornar escore latente, variância condicional, parâmetros, pesos, diagnósticos e cobertura.

### 8.6 W06 — Budget Allocation Process (BAP, p. 96)

1. Definir universo e selecionar amostra de especialistas com experiências diversificadas e domínio do fenômeno/subíndice, em vez de especialização estreita num único indicador. Para prioridade social/política superior, identificar o grupo legitimado a manifestar essas preferências.
2. Fornecer orçamento de 100 pontos por participante, a distribuir entre indicadores segundo julgamento relativo.
3. Calcular pesos por média das alocações: se `a[e,q]` é a parcela em pontos e `sum_q a[e,q]=100`, `w_q=(1/E)*sum_e a[e,q]/100`.
4. Opcionalmente repetir alocações até convergência, segundo critério documentado.
5. Preservar respostas individuais e dispersão para sensibilidade; avaliar representatividade, efeito de composição do painel e número de indicadores. O manual indica 10–12 como limite prático de carga cognitiva, não proibição geral.

### 8.7 W07 — Opinião pública (pp. 96, 102)

Obter grau de preocupação/preferência sobre questões representadas pelos indicadores em pesquisa com público. Pode usar orçamento de pontos, mas a obra considera mais simples expressar graus de preocupação. Definir desenho amostral, instrumento, categoria, regra de transformação de opiniões em pesos, representatividade e dispersão. O manual não determina função única para converter escala de preocupação em pesos. Não confundir preocupação pública com importância científica, intensidade de efeito ou necessidade objetiva. Se a função de conversão não estiver definida, retornar respostas e não fabricar pesos.

### 8.8 W08 — Analytic Hierarchy Process, AHP (pp. 96–98)

Estruturar problema hierarquicamente. Realizar comparações paritárias entre indicadores segundo objetivo, usando escala de preferência 1 a 9 (1 igualdade; 9 preferência extrema na escala). Formar matriz positiva recíproca `A` com `A_ii=1`, `A_ij=1/A_ji`. Para Q elementos, `Q(Q-1)/2` comparações; redundância permite avaliar inconsistência. Derivar pesos pelo autovetor principal:

$$Aw=\lambda_{max}w,\quad w>0,\quad\sum_qw_q=1.$$

Avaliar coerência dos julgamentos, inclusive ciclos/trade-offs contraditórios. A referência de inconsistência inferior a 0,1 (e, na discussão, 0,2) é regra prática, não valor universal. **[F]** Para um implementador que escolha a razão convencional de consistência, `CI_AHP=(lambda_max-Q)/(Q-1)` e `CR=CI_AHP/RI_Q` exigem tabela de índices aleatórios RI validada e especificada externamente; o manual não fornece a tabela nem essa fórmula de forma completa. Não declarar CR calculado sem parâmetro válido. Guardar pesos e inconsistência por respondente; no caso de múltiplos participantes, definir procedimento de síntese e dispersão. AHP fornece trade-offs, não necessariamente importância não compensatória.

### 8.9 W09 — Conjoint analysis, CA (eqs. 27–28, pp. 98–99)

Construir cenários com combinações de níveis de indicadores; selecionar participantes, apresentar alternativas e coletar preferências/rankings. Estimar função de preferência `P(I_1,...,I_Q)` (por exemplo, escolha discreta). Extrair derivadas marginais para ponderação:

$$CI_c=\sum_q \frac{\partial P}{\partial I_{qc}} I_{qc}.$$

Derivadas expressam troca marginal e dependem do modelo/ponto de avaliação. Declarar escala, desenho de cenários, estimação, normalização dos pesos se cabível e dispersão. Não extrapolar para cenários não avaliados sem diagnóstico. O método pressupõe compensabilidade na interpretação apresentada. O manual não especifica uma única função utilidade, estimador ou tamanho amostral universal.

### 8.10 Comparação de famílias (Tabela 24, pp. 101–102)

| Família | Vantagens e limites que orientam escolha |
|---|---|
| EW | Fácil, transparente; assume equivalência, pode duplicar informação ou desequilibrar dimensões. |
| PCA/FA | Resume informação comum, reduz redundância; sensível a amostra, extremos e método de extração; não mede importância substantiva; pode reduzir papel de variável pouco correlacionada porém necessária. |
| DEA/BOD | Pesos endógenos e benchmark relativo, poucas escolhas iniciais; pesos específicos, múltiplas soluções, benchmark dependente da amostra e possível dificuldade de comparação. |
| UCM | Estima componente latente e sua precisão, ponderando ruído; depende da adequação/identificação do modelo e de pressupostos de erros; comparabilidade se cobertura variar. |
| BAP | Participativo, simples e transparente; julgamento subjetivo, composição de especialistas e limite cognitivo. |
| Opinião pública | Expressa preocupação e preferências dos interessados; representatividade, formulação de questões e dificuldade com muitos indicadores. |
| AHP | Comparações estruturadas e diagnóstico de inconsistência; esforço cresce com Q, depende dos participantes e configuração do exercício. |
| CA | Deriva preferências a partir de cenários, considera valores sociais; depende de função utilidade, amostra e desenho; estimação complexa e compensatória. |

**[F] Saída comum:** `WeightModel {method, scope, meaning, weights, unit_specific, constraints, diagnostics, alternatives}`. `meaning` distingue equivalência estipulada, informação estatística, precisão do modelo, otimização relativa, trade-off e importância segundo regra de agregação. Só chamar de importância quando a construção e interpretação permitirem.

## 9. S06-B — Agregação e ordenação

**[M] Referências:** §§ 1.6, 6.10–6.14, pp. 31–34, 102–116; Tabelas 25–38; notas 33–40.

### 9.1 A01 — Soma de ranks / regra de Borda (eq. 29, pp. 102, 106–107)

Para cada critério, ordenar as M unidades. Se rank 1 = melhor, pode-se usar `CI_c=sum_q rank[q,c]` e classificar em ordem crescente, ou `Borda_c=sum_q(M-rank[q,c])` e classificar em ordem decrescente. O manual apresenta a soma de ranks e ilustra Borda atribuindo 0 à última posição e M-1 à primeira. A regra de pluralidade (contar somente primeiras posições) é discutida como inadequada quando ignora rejeição ou demais posições. Borda usa toda a ordenação, mas perde magnitude, pode discordar de Condorcet e sofrer reversão quando muda o conjunto de alternativas. Especificar empates; não atribuir diferença de desempenho proporcional à diferença de ranks.

### 9.2 A02 — Soma de indicadores acima/abaixo de benchmark (eq. 30)

A forma da eq. 30 é `CI_c = sum_q sign(I[q,c]/I[q,ref]-(1+p))`, com `p` limiar de comparação. O manual também descreve a transformação simétrica de três categorias na etapa de normalização (N06), que tem zona neutra entre dois limiares. São variantes distintas: selecionar e registrar qual se usa. Não misturar suas saídas. Não preserva intensidade acima/abaixo do corte; exige referência adequada não nula.

### 9.3 A03 — Agregação linear ponderada, LIN (eq. 31)

$$CI_c=\sum_qw_q I_{qc},\quad w_q\ge0,\quad\sum_qw_q=1.$$

Aplicar a valores com escala compatível e verificar independência preferencial mútua: preferências entre níveis de subconjunto de indicadores não mudam quando se fixam níveis distintos dos demais indicadores. Não equivale à ausência de correlação estatística. Em escala linear, a substituição marginal entre indicadores é constante. A melhora suficientemente grande em um compensa deficiência em outro; pesos são taxas de substituição, mesmo quando foram motivados por prioridades substantivas. O texto alerta para sinergias e conflitos ignorados por aditividade. Retornar contribuições `contrib[q,c]=w_q I[q,c]` e verificar soma igual ao índice. Em caso de hierarquia linear, multiplicar pesos ao longo do caminho ou agregar por níveis, preservando equivalência quando as regras são consistentes.

### 9.4 A04 — Agregação geométrica, GME (pp. 103–104, eq. 40)

$$CI_c=\prod_q I_{qc}^{w_q},\quad w_q\ge0,\quad\sum_qw_q=1.$$

Para valores estritamente positivos, computar de modo estável `exp(sum_q w_q*log(I_qc))`. A compensabilidade é menor em níveis baixos, mas não é eliminada. Pesos também expressam trade-offs. A substituição marginal varia com o nível relativo dos indicadores; não comparar pesos geométricos como importância independente de escala. Para escalas de razão não comparáveis, a obra ressalta a propriedade de agregação geométrica sob mudanças multiplicativas de unidade, com valores estritamente positivos (p. 115).

**[F] Domínio:** Min-Max pode produzir zeros. O produto direto admite zero para peso positivo, mas o log não; a condição de mensuração do manual em p. 115 é estritamente positiva. Se o projeto autorizar explicitamente a extensão para zero, tratar zero como escore composto zero e excluir fatores de peso zero da multiplicação, com registro de perda/efeito. Caso contrário, bloquear variante e usar alternativa compatível; nunca inserir epsilon oculto. Valores negativos são incompatíveis com a média geométrica ponderada real geral. Não usar z-scores negativos diretamente. A nota 35 apresenta ainda operador fuzzy de compensação variável `gamma`, entre produto e soma algébrica; apenas mencionado, não constitui método central obrigatório. Forma indicada: `(prod_q I_q)^(1-gamma) * (1-prod_q(1-I_q))^gamma`; sua aplicação requer domínio e parâmetro explicitados e verificação específica.

### 9.5 A05 — Condorcet e C-K-Y-L / MCA não compensatória (eqs. 32–33)

O manual distingue regras de agregação compensatória e não compensatória e usa contribuições da escolha social. Não existe procedimento de ordenação que preserve simultaneamente todas as propriedades desejáveis. Examinar completude, trânsito das preferências, independência de alternativas irrelevantes, anonimato e decisividade conforme finalidade; não esconder ciclos, empates ou inversões de ranking.

- Condorcet: comparar todas as unidades aos pares. Contar critérios favoráveis (ou somar pesos) e usar maioria estrita para preferências globais. O vencedor de Condorcet, quando existe, vence cada outro em confronto paritário. Preferências majoritárias podem formar ciclos; não presumir ordenação transitiva.
- C-K-Y-L (Condorcet–Kemeny–Young–Levenglick): escolher ordenação(ões) com máximo suporte conjunto das comparações, não apenas vencedor de cada par. Permite compromisso não compensatório preservando a natureza ordinal dos critérios.

#### Construção da matriz de impacto e de outranking (p. 113)

`X` é matriz unidades × indicadores orientados. Para `j != k`:

$$e_{jk}=\sum_{q=1}^Q w_q\left[\mathbf 1(x_{qj}>x_{qk})+\frac12\mathbf1(x_{qj}=x_{qk})\right],\quad\sum_qw_q=1.$$

`e_jj=0`. Verificar propriedade `e_jk+e_kj=1`. Aqui pesos de importância são associados ao critério em que a unidade tem preferência, sem multiplicar a intensidade da diferença. A normalização não é necessária quando só preserva a ordenação (nota 39). Diferenças minúsculas e muito grandes contam da mesma forma no modelo básico. A nota 40 menciona limiares para incorporar diferenças de magnitude ao custo de parâmetros ad hoc; não introduzir tais cortes como se fossem parte da eq. 32.

#### Ordenação ótima (p. 114)

Para permutação `pi=(pi_1,...,pi_M)`, calcular:

$$K(\pi)=\sum_{a<b}e_{\pi_a\pi_b},\qquad \pi^*\in\arg\max_{\pi\in S_M}K(\pi).$$

```text
E = matrix(M,M,0)
for j in units:
    for k in units excluding j:
        E[j,k] = sum_q w[q]*(1 if x[q,j]>x[q,k]
                              else 0.5 if x[q,j]==x[q,k]
                              else 0)
check E[j,k] + E[k,j] == 1 within declared numerical tolerance
best = -infinity; optima = []
for pi in all permutations of units:
    K = sum(E[pi[a],pi[b]] for a<b)
    if K exceeds best: reset best and optima
    if K equals best: retain pi
return E, best, all maximizing rankings (or proven equivalent representation)
```

A enumeração possui M! candidatos. **[F]** Para conjuntos grandes, um solver exato de ordenação linear pode usar variáveis binárias `y_jk` (j antes de k), `y_jk+y_kj=1`, restrições anticíclo de triângulos `y_ij+y_jk+y_ki<=2` para distintos e objetivo `max sum_(j!=k) e_jk*y_jk`. Isso é formulação equivalente proposta, não código da OCDE. Registrar solver, limite, gap de otimalidade, status, empates e limites. Se solução aproximada, rotular como tal; não declarar ótimo global. Se múltiplas ordens, preservá-las ou representar relações consensuais/indeterminadas, não fabricar desempate. A obra apresenta exemplo em que Borda, Condorcet e C-K-Y-L não resolvem univocamente o ciclo (Tabela 34). O método gera principalmente ordenação, não escore cardinal comparável a LIN/GME.

### 9.6 Compatibilidade entre ponderação e agregação (Tabela 4, p. 31)

| Ponderação | Linear | Geométrica | MCA de importância não compensatória |
|---|---|---|---|
| EW | Sim | Sim | Sim |
| PCA/FA | Sim | Sim | Sim |
| BOD | Sim, com Min-Max | Não | Não |
| UCM | Sim (modelo aditivo próprio) | Não | Não |
| BAP | Sim | Sim | Sim |
| AHP | Sim | Sim | Não, para MCA que exige pesos como importância |
| CA | Sim | Sim | Não, para MCA que exige pesos como importância |

DEA descrita como base do BOD; opinião pública não tem linha própria na Tabela 4. Não inferir compatibilidade automática para métodos ausentes. O uso de BAP e PCA/FA em diferentes agregações não muda o requisito de justificar a interpretação do peso em cada uma. Os pesos em LIN/GME são taxas de substituição, segundo a nota 4 da tabela.

A seção 7.1 discute ainda normalizações em cenários de sensibilidade: Min-Max para os modelos explorados, z-score para LIN/MCA e bruto para GME/MCA sob condições de escala. Essa discussão não revoga a Tabela 4; em particular, BOD→MCA/GME e AHP→MCA com pesos de importância não são combinações automaticamente válidas. A compatibilidade de escala prevalece sobre escolha mecânica de normalização. Para dados intervalares parcialmente comparáveis (fator de escala comum, origens distintas) ou plenamente comparáveis, a seção 6.14 considera condições de agregação linear; dados de razão com fatores de escala próprios exigem cuidado e são tratados pela agregação geométrica sob positividade. Misturas de escalas exigem decisão explícita.

**[F] Gate de roteamento:** `validate_aggregation(weight_model, normalize_model, measurement_scales, compensation_policy, target)`. Rejeitar combinação incompatível, peso com significado inadequado, domínio matemático inválido ou ordem não resolvida sem documentação. Não tratar a tabela como prova suficiente de adequação substantiva.

## 10. S07 — Robustez, incerteza e sensibilidade (UA/SA)

**[M] Referências:** § 1.7, pp. 34–35; §§ 7.1–7.3.2, pp. 117–131, eqs. 34–48; Figuras 18–24; Tabelas 39–40; notas 41–42.

### 10.1 Distinguir procedimentos

- Análise de incerteza (UA): distribuição da saída decorrente das fontes de incerteza na construção do índice. Descrever limites, medianas, dispersão, possíveis variações de escores ou ranks.
- Análise de sensibilidade (SA): atribuir a variação das saídas a escolhas e fatores, distinguindo efeito principal e interação. UA e SA combinadas ajudam a identificar fragilidade, escolhas dominantes e revisões necessárias.
- Modelo estatisticamente estável não assegura adequação teórica; modelo com baixa estabilidade pode exigir reformulação, não ocultação de incerteza.

### 10.2 Registro das fontes de incerteza

| Fator | Variações possíveis sugeridas pelo manual |
|---|---|
| Estrutura e indicadores | Inclusão/exclusão, inclusive um por vez, alternativas conceituais |
| Qualidade dos dados | Modelo de erro com variância sustentada por informação disponível |
| Edição e ausência | Métodos alternativos de imputação, amostras comparáveis |
| Normalização | Min-Max, z-score, ranks, referências, bruto quando admissível |
| Método de pesos | Participativo, estatístico, endógeno; alternativas compatíveis |
| Agregação | Linear, geométrica, MCA e outras variantes pertinentes |
| Valores de pesos | Faixas plausíveis, resposta de especialistas e incerteza de parâmetros |

**[F]** Registrar distribuição, suporte, dependência, justificativa e regra de ativação de cada fator; não transformar escolhas sem probabilidade sustentada em certeza probabilística. Distribuições de cenários podem ser explicitamente convencionais/hipotéticas. Usar mesmo conjunto de unidades comparáveis ou separar estudos de universo distinto.

### 10.3 Variáveis de saída

`CI_c=f_rs(I_1c,...,I_Qc,w_s1,...,w_sQ)`, em que r é agregador e s método de peso (eq. 34). Para comparar algoritmos inclusive MCA, usar ranks. Definir rank-base `R_ref[c]` antes das simulações e medir deslocamento médio absoluto (eq. 38):

$$RS=\frac1M\sum_c |Rank_{ref}(CI_c)-Rank(CI_c)|.$$

A expressão de RS deve usar valor absoluto, conforme texto e fórmula observada. Relatar ainda rank por unidade, escore quando comparável, mudanças de posição e de grupos conforme finalidade. Rankings sob cobertura distinta não devem ser subtraídos como se fossem mesmo universo.

### 10.4 Experimento Monte Carlo conjunto

1. Selecionar fatores e respectivas distribuições; utilizar variáveis discretas de disparo (*triggers*) para escolhas de método, e variáveis contínuas quando apropriado.
2. Gerar N combinações de fatores por amostragem aleatória, estratificada, quase aleatória ou desenho apropriado. O manual usa um experimento conjunto para capturar interações, não apenas modificar um fator por vez.
3. Para cada amostra, avaliar todo o modelo com escolhas compatíveis. Tratar remoção de indicador: reescalar pesos BAP/AHP remanescentes para soma 1 ou reestimar BOD. Reaplicar transformações que dependam do conjunto.
4. Guardar cada escore/rank e RS, além de cenário e eventuais falhas de método. Examinar distribuição empírica, mediana, percentis (5 e 95 no exemplo), momentos e histogramas. Limites de cenários não são automaticamente intervalos de confiança frequentistas.
5. Executar sensibilidade e verificar se resultados variam materialmente. Reavaliar estrutura teórica, imputação e normalização quando a construção se mostrar dependente de escolhas frágeis.

O estudo TAI usa seis fatores ilustrativos `X1 edição`, `X2 normalização`, `X3 exclusão de indicador`, `X4 agregação`, `X5 método de ponderação`, `X6 especialista`. Para X3 o exemplo sorteia 0 (nenhum excluído) ou 1..Q (um excluído) com probabilidade `1/(Q+1)`; admite outras probabilidades. Usa especialistas sorteados para BAP/AHP; escolha é inoperante quando o modelo usa BOD. Gatilhos de seleção podem ser gerados por intervalos de um uniforme em [0,1] (roleta). No segundo estudo, atribuição de zero a ausência aparece como cenário de edição didático; não é regra geral de imputação nem evidência de zero observado. O primeiro estudo utiliza subconjunto completo; não confundir com amostra representativa de todos os países. O propósito é explorar o método, não reproduzir o caso.

```text
reference = run_model(reference_spec, data)
for draw in sample_joint_inputs(distributions, N, design, seed):
    scenario = resolve_triggers(draw)
    # aplicar apenas combinações admissíveis; definir a regra antes da amostragem
    if incompatible(scenario):
        record invalid draw and reason
        continue or apply prespecified conditional scenario design
    scenario_data = edit_and_select(data, scenario)
    run = rerun_dependent_stages(scenario_data, scenario)
    if unsuccessful(run): record failure; continue
    ranks = rank_or_order(run)
    collect(draw, run.scores_if_available, ranks, mean_abs_rank_shift(reference,ranks))
UA = summarize_output_distribution(successful_runs, coverage_and_failures)
SA = variance_based_analysis(model, declared_sampling_design)
```

**[F]** A filtragem de draws incompatíveis pode alterar dependências e probabilidades. Definir desenho condicional ou reparametrizar entradas independentes de modo que toda combinação seja admissível; registrar distribuição efetivamente usada. Não calcular Sobol clássico sobre amostra filtrada como se independência permanecesse garantida. Registrar sementes, tamanho N, estabilidade/convergência numérica e taxa de falhas; não presumir que um tamanho de simulação ilustrativo garanta precisão.

### 10.5 Sensibilidade baseada na variância — Sobol (eqs. 41–48)

Para saída escalar `Y=f(X_1,...,X_k)` e variância positiva:

$$V_i=\operatorname{Var}_{X_i}(\mathbb E_{X_{-i}}[Y|X_i]),\qquad S_i=V_i/\operatorname{Var}(Y).$$

Lei da variância total:

$$\operatorname{Var}(Y)=\operatorname{Var}_{X_i}(\mathbb E[Y|X_i])+\mathbb E_{X_i}[\operatorname{Var}(Y|X_i)].$$

Para dois fatores, componente de segunda ordem (sob independência):

$$V_{ij}=\operatorname{Var}_{X_i,X_j}(\mathbb E[Y|X_i,X_j])-V_i-V_j.$$

Sob independência, decomposição ANOVA:

$$\operatorname{Var}(Y)=\sum_iV_i+\sum_{i<j}V_{ij}+\sum_{i<j<l}V_{ijl}+\cdots+V_{1\ldots k}.$$

Índice de efeito total:

$$ST_i=1-\frac{\operatorname{Var}_{X_{-i}}(\mathbb E[Y|X_{-i}])}{\operatorname{Var}(Y)}=\frac{\mathbb E_{X_{-i}}[\operatorname{Var}(Y|X_{-i})]}{\operatorname{Var}(Y)}.$$

Quando entradas são independentes, `ST_i-S_i` representa participação das interações que envolvem i; soma S_i ≤1 (igual a 1 em modelo aditivo), soma ST_i ≥1. A obra emprega método de Sobol aprimorado por Saltelli e amostragem quase aleatória, com `n(k+2)` avaliações no desenho discutido. A fórmula específica dos estimadores computacionais não é desenvolvida integralmente na obra. **[F]** Selecionar um estimador e desenho pareado compatíveis, validar implementação externa, não inventar equivalência entre desenhos. Se `Var(Y)=0`, índices relativos indefinidos; relatar saída constante no escopo. Estimativas Monte Carlo podem sair ligeiramente de limites teóricos por erro amostral; não truncar silenciosamente.

Se fatores dependem, decomposição aditiva das contribuições e interpretação de `ST-S` como interações deixam de ser válidas; o manual observa que os índices condicionais ainda podem ser interpretados em outros *settings*. Usar desenho/estimador que respeite dependência e não atribuir efeitos marginais causais aos fatores.

### 10.6 Priorização e fixação de fatores

- Factor prioritisation (FP): maior `S_i` indica fator prioritário para redução da incerteza da saída, conforme pressupostos do desenho.
- Factor fixing (FF): `ST_i=0` é condição indicada para fixar fator sem reduzir variabilidade da saída no escopo. **[F]** Com estimativas finitas, considerar incerteza e tolerância explicitadas, antes de fixar. Não eliminar dimensão teórica essencial porque uma simulação particular mostrou baixa influência.
- Produzir gráficos de dispersão entrada×saída e distribuição de rank; barras para contribuições de primeira ordem, interação e efeitos totais. Não somar ST como se fossem parcelas mutuamente exclusivas.

### 10.7 Saída e retroalimentação

`ScenarioRegistry`, `SimulationDesign`, `ModelRuns`, `UAReport`, `SensitivityReport`, `RobustnessConclusion`, `RevisionRequests`. Registrar alternativas, escopo, distribuições, matriz de compatibilidade, fatores dominantes, interações, causas de falhas, referências e conclusões condicionais. Não fixar limiar universal de “índice robusto”. A decisão deve considerar finalidade e consequências de deslocamento no ranking; se instável, divulgar incerteza/alternativas, revisar etapas anteriores ou optar por painel desagregado.

## 11. S08 — Retorno aos detalhes e decomposição

**[M] Referências:** § 1.8, pp. 35–38, Figuras 1–4; Step 8, pp. 132–136, Figuras 25–26, Tabelas 41–42; notas 43–45.

### 11.1 Perfil e contribuição

1. Apresentar cada dimensão e indicador em relação a referência, líder, menor desempenho e/ou média; permitir acesso a valores originais, normalizados, pesos, fontes e pressupostos.
2. Para soma ponderada, contribuição absoluta `w_q*I_qc`, somada por dimensão; a soma deve reproduzir o índice. Participações percentuais podem ser usadas quando denominador e interpretação são adequados.
3. Para geométrica, contribuição aditiva pode ser examinada na escala log (`w_q*log(I_qc)`) sob positividade. Para MCA, revelar critérios que favorecem cada unidade e matriz paritária, não inventar contribuições aditivas em escore cardinal inexistente. Estas duas últimas interfaces são [F].
4. Avaliar se poucas variáveis dominam variação do índice e se outras são redundantes. Comparar versões com exclusão de indicadores e efeitos em valores e ranks. Distinguir peso nominal, variância explicada e contribuição à posição. Uma variável com grande peso formal pode ter pouca variabilidade; uma com pequena contribuição média pode influenciar ordenação.
5. Mostrar pontos fortes/fracos por gráfico de barras empilhadas (quando a aditividade permitir), líder/retardatário e faixa, radar, ou tabela de cores com limites declarados. Reexaminar a teoria caso a estrutura observada diverja.

### 11.2 Path analysis — análise de caminhos (pp. 132–134)

Ferramenta para estudar compatibilidade de estrutura hipotética de relações com covariâncias e decompor associações em regressões. Especificar o grafo previamente; padronizar variáveis e estimar regressões estruturais com coeficientes beta. Exemplo geral da Figura 25: `D=p_AD*A+p_BD*B+p_CD*C+e1`; `C=p_BC*B+e2`, com associação entre A e B. Relações diretas e indiretas são calculadas seguindo caminhos do modelo. O texto imprime uma expressão parcial para a associação A-D; não a tratar como identidade geral quando existirem caminhos adicionais (ver § 15). Usar regressões padronizadas para analisar influência sobre variação dos escores; decomposição de associações não prova causalidade.

Pressupostos discutidos: linearidade, aditividade (ausência de interação no modelo indicado), recursividade (sem feedback), amostra adequada (o manual cita 10–20 casos por parâmetro como recomendação de um autor). Comparar estrutura teórica, covariâncias, resíduos e especificações. O caso do TAI demonstra comparar retirada de variáveis; não autoriza eliminar indicadores de outros fenômenos pela importância encontrada no TAI.

### 11.3 Structural Equation Modelling, SEM (pp. 135–136)

Combinar modelo de mensuração (indicadores observados e construtos latentes) e modelo estrutural (relações entre variáveis e construtos). Especificar estrutura, estimar relações simultâneas, comparar covariâncias previstas e observadas, testar modelos alternativos e revisar estrutura com base em evidência. A obra cita SEM como extensão de regressão e path analysis, útil para estimar pesos quando conceitos são medidos imperfeitamente. Não fornece todos os estimadores, índices de ajuste, limiares ou algoritmo de identificação; requer especificação externa para implementação estatística completa. SEM não determina automaticamente setas causais nem resolve ambiguidades.

### 11.4 Redes bayesianas (pp. 135–136)

Grafo de dependências probabilísticas entre variáveis, incluindo possíveis parâmetros e latentes. Definir nós e estruturas candidatas, informação a priori sobre parâmetros/estrutura, dados observados e modelo probabilístico; atualizar pela regra de Bayes para obter posterior. Usos discutidos: explorar estruturas, atualizar probabilidades diante de evidência, aprender distribuições de parâmetros condicionadas à estrutura. O custo computacional pode ser elevado. A obra não especifica algoritmo de busca, classe de priors, verossimilhança ou critérios universais; não fabricar posterior nem presumir causalidade a partir de uma rede probabilística.

**[F] Saída:** `ComponentProfiles`, `DecompositionAudit`, `DominanceAnalysis`, `AlternativeSubindices`, `ModelDiagnostics`. Se não houver base para inferência causal, rotular relações como associativas; revisão de indicadores retorna a S01/S02 e refaz etapas dependentes.

## 12. S09 — Vínculos com outros indicadores

**[M] Referências:** § 1.9, pp. 39–40; § 1.8 e Step 8 para cautelas sobre causalidade.

1. Escolher fenômeno ou variável externa teoricamente relacionada ao índice e unidade/período comparáveis. Documentar direção esperada da relação e razão da comparação.
2. Evitar associação artificial: quando a variável externa integra o próprio composto, retirá-la antes de correlacionar, reconstruindo o índice. Não correlacionar índice consigo mesmo como validação independente. Também identificar sobreposição indireta de medidas relacionadas.
3. Construir dispersão, calcular correlações apropriadas (Box 7), examinar valores atípicos e heterogeneidade de grupos. Regressão pode examinar relações; não inferir causalidade de simples correlação.
4. Propagar escolhas do índice para a associação: em cada cenário de peso, normalização ou estrutura, recalcular escores e coeficiente de correlação. O manual exemplifica 10.000 simulações de pesos sorteados em [0,1] e reescalados para soma 1, analisando mínimo, mediana e máximo. É exemplo de exploração, não exigência de N nem distribuição uniforme no simplex.
5. A obra menciona maximizar/minimizar correlação por escolha de pesos. Se usado, declarar objetivo de otimização e não confundir correlação obtida por ajuste com validação independente; usar peso e restrições coerentes com o quadro teórico.
6. Séries temporais: o teste de Granger é referido como possibilidade de análise econométrica quando dados ao longo do tempo existem; não está implementado no manual. Não equivale por si só à identificação de efeito causal de política. Sem séries e condições apropriadas, não executar.
7. Documentar narrativa baseada nos resultados e limites de generalização; expor possíveis interpretações concorrentes e, quando a associação não sustenta hipótese, reportá-la.

**[F] Saídas:** `ExternalVariableCatalog`, `OverlapAudit`, `CorrelationRegressionResults`, `ExternalSensitivityReport`. Falha de validação externa não autoriza otimizar retroativamente pesos e declarar validação bem-sucedida; preservar cenários, distinguir calibração de verificação e revisar conceito, dados ou modelo.

## 13. S10 — Visualização, documentação e disseminação

**[M] Referências:** §§ 1.8–1.10, pp. 35–43, Figuras 1–9; §§ 2.2–2.3, pp. 46–49; nota 3; pp. 137–139.

| Visualização | Finalidade e dados necessários |
|---|---|
| Tabela ordenada | Mostrar valores e ranks; comparação entre períodos ou grupos, com unidades e referências. |
| Barras simples | Comparar escore/benchmark; ordenar ou agrupar quando apropriado; explicitar média de referência. |
| Barras empilhadas | Decomposição de agregação aditiva; mostrar contribuições ponderadas que somam ao escore. |
| Líder/retardatário | Comparar cada indicador a intervalo observado e média; revelar perfil ocultado pela média agregada. |
| Radar | Mostrar perfis em escalas orientadas e comparáveis; identificar dimensões fortes/fracas; não usar área como escore sem método próprio. |
| Tabela cromática/semáforo | Classes de desempenho de muitos indicadores; explicitar cortes e cores; utilizar rótulos além de cores. |
| Linhas | Evolução de nível, diferença, taxa ou índice base 100; preservar referência e significado temporal. |
| Diagrama de tendência | Nível versus taxa de mudança, divididos por referências em quadrantes; distinguir nível e dinâmica. |
| Dispersão | Relação entre composto e outra medida ou entrada incerta; identificar padrão e outliers. |
| Intervalos/histogramas | Demonstrar incerteza dos ranks e valores; indicar cenários e significado estatístico dos limites. |

Selecionar formato de acordo com audiência, necessidade e informação a transmitir. Integrar números, gráficos e explicações. Usar cores acessíveis a pessoas com deficiência de visão de cores e legíveis em impressão monocromática (nota 3). Não apresentar apenas rank quando perfil e incerteza são necessários para interpretação. Comunicar claramente as limitações do indicador, não apenas escondê-las em notas técnicas. Disponibilizar dados e metadados em grau suficiente para terceiros reproduzirem resultados, respeitando restrições de acesso.

**[F] Pacote de disseminação:** quadro-resumo; tabela de unidades/indicadores; componentes, pesos e resultados; intervalos e distribuição de incerteza; perfis desagregados; dicionário de dados; fontes, vintages e limitações; descrição de métodos; relatório de qualidade; conjunto de cenários e artefatos necessários para reprodução. Se método retorna ordem sem escore, o tipo de saída deve ser preservado. Se não houver justificativa para síntese, disponibilizar painel desagregado conforme o propósito.

## 14. Formalização da orquestração — contratos e pseudocódigo [F]

Esta seção traduz a sequência metodológica e suas dependências em uma especificação de implementação. Identificadores, serviços, schemas, regras de bloqueio, testes e pseudocódigo foram criados nesta extração; não são código publicado pela OCDE. Os métodos apenas citados na fonte permanecem interfaces dependentes de especificação e validação, não funções ficticiamente executadas.

### 14.1 Registro de configuração

```yaml
schema_version: '1.0'
source_methodology:
  document: OECD-JRC Handbook on Constructing Composite Indicators
  edition: 2008
  source_hash: 8b82c5b5563122960170f3dff0607ba47eaeab5e7c4b85c9edaf28d58cf5eca7
framework:
  phenomenon: null
  purpose: null
  comparison_units: []
  target_population: null
  period: null
  dimensions: []
  objectives: []
  selection_criteria: []
  stakeholders: []
data:
  sources: []
  indicators: []
  coverage_policy: null
  comparability_policy: null
  missingness_mechanism: null
imputation:
  method: null
  alternative_methods: []
  model_parameters: null
  diagnostics: []
multivariate:
  methods: []
  assumptions: []
  retention_rule: null
  redundancy_decisions: []
normalisation:
  method_by_indicator: {}
  orientation_by_indicator: {}
  reference_policy: null
  reference_period: null
  outlier_policy: null
  skewness_policy: null
  categorical_thresholds: null
weights:
  method: null
  scope: null
  semantic_meaning: null
  constraints: null
  expert_responses: null
  alternative_methods: []
aggregation:
  method: null
  compensation_policy: null
  preference_independence: null
  rank_tie_policy: null
  zero_domain_policy: null
  scale_compatibility: null
uncertainty:
  target_outputs: []
  reference_model: null
  scenario_factors: []
  factor_distributions: []
  dependence_structure: null
  sampling_design: null
  sample_size: null
  seed: null
  estimator: null
  precision_rule: null
  materiality_criterion: null
external_links:
  variables: []
  methods: []
  overlap_removal_rule: null
presentation:
  intended_users: []
  selected_visualisations: []
  dissemination_formats: []
quality:
  review_criteria_by_dimension: {}
  evidence_records: []
  review_decisions: []
```

Campos nulos são lacunas de configuração, não zeros, hipóteses automaticamente aceitas ou escolhas recomendadas pela OCDE. Preencher somente mediante critérios adequados ao caso concreto. Métodos disponíveis não implicam execução obrigatória de todos os métodos.

### 14.2 Artefatos e dependências

| Artefato | Produzido em | Consumido por |
|---|---|---|
| Framework / Catalog | S01/S02 | Todas as etapas analíticas |
| RawData / QualityProfile / CoverageMatrix | S02 | S03 em diante |
| CompletedDatasets / ImputationMask | S03 | S04–S09 |
| MultivariateReport | S04 | Revisão S01/S02, S05/S06 |
| NormalizerParams / NormalizedData | S05 | S06–S09 |
| WeightModel / AggregationModel | S06 | S07–S10 |
| BaselineScoresOrRanks | S06 | S07–S10 |
| ScenarioRuns / UAReport / SAReport | S07 | Revisão, S08–S10 |
| ComponentProfiles | S08 | Revisão, S09/S10 |
| ExternalLinkReport | S09 | Revisão, S10 |
| DisseminationBundle | S10 | Usuários e revisão posterior |

Cada artefato deve informar origem, versão do dado, referência temporal, escolhas de método, parâmetros, resultados dos diagnósticos e dependências. Preservar matriz original, dados editados, dados imputados, transformados, índice de referência e cenários separados.

### 14.3 Tipos de saída e regra de não substituição

```text
CompositeResult =
    NumericComposite(scores, scale, contribution_model, ranks_optional)
  | OrdinalComposite(outranking, optimal_orders, tie_information)
  | DisaggregatedProfile(individual_indicators, dimensions, reason)
```

O tipo numérico não substitui automaticamente o ordinal; a ausência de escore em MCA não é falha e não pode ser preenchida por escore inventado. O perfil desagregado é alternativa quando a síntese não é apropriada à finalidade. Os tipos são [F].

### 14.4 Algoritmo de construção de um cenário

```python
# Pseudocodigo prescritivo. Nenhuma das chamadas abaixo constitui
# uma implementacao validada apenas por estar declarada neste arquivo.

def build_one_model(raw_data, framework, config):
    validate_framework_and_catalog(framework, config)
    validate_scope_and_quality(raw_data, framework, config)
    selected = select_indicators(raw_data, framework, config)
    missing = diagnose_missingness(selected)
    completed = resolve_missingness(selected, missing, config.imputation)
    outliers = assess_outliers(completed, config.normalisation)
    multivariate = explore_structure(completed, config.multivariate)
    review = compare_with_theory(multivariate, framework)
    if review.requires_revision:
        return revision_request(review)  # preserve prior inputs
    transforms = fit_transformations(completed, config.normalisation)
    I = apply_transformations(completed, transforms)
    weights = estimate_or_elicit_weights(I, multivariate, config.weights)
    validate_method_compatibility(
        weights, transforms, config.aggregation,
        framework.measurement_scales, framework.objectives
    )
    if config.aggregation.method == 'MCA':
        result = noncompensatory_ordering(I, weights, config)
    elif config.weights.method == 'BOD':
        result = solve_bod(I, config.weights.constraints)
    elif config.weights.method == 'UCM':
        result = infer_latent_component(I, weights)
    else:
        result = aggregate(I, weights, config.aggregation)
    validate_numerical_and_semantic_result(result, framework)
    return model_run(selected, completed, missing, outliers,
                     multivariate, transforms, weights, result, config)
```

Em imputação múltipla, executar operações relevantes para cada conjunto imputado e propagar incerteza; a função `build_one_model` pode ser invocada uma vez para cada conjunto/scenário. Quando MCA opera diretamente nos dados orientados, `apply_transformations` pode retornar identidade; quando BOD/UCM estimam escores no próprio procedimento, evitar agregação duplicada.

### 14.5 Algoritmo mestre

```python
# [F] Orquestracao derivada das Partes I e II do Handbook.
# As rotinas estatisticas sao contratos de implementacao.

def OECD_JRC_CI_PIPELINE(raw_data, specification):
    # S01 / S02
    framework = define_framework(specification.framework)
    quality = evaluate_basic_data_quality(raw_data, framework)
    selected = make_selection_decisions(raw_data, framework, quality)
    ensure_documented_selection(selected)
    if not fit_for_purpose(framework, selected):
        return disaggregated_profile_or_revision(selected, quality)

    # S03 ... S06
    reference = build_one_model(selected, framework, specification)
    if is_revision_request(reference):
        return reference
    if not valid_result(reference):
        return documented_block(reference)

    # S07
    design = define_uncertainty_design(specification.uncertainty, reference)
    assert_compatible_scenario_space(design)
    runs = run_joint_scenarios(selected, framework, design, build_one_model)
    ua = quantify_uncertainty(runs, reference, design)
    sa = apportion_output_variation(runs, design)
    robustness = evaluate_robustness(ua, sa, framework, design)
    # Nao impor automaticamente um limiar universal.

    # S08 / S09
    details = decompose_and_profile(reference, runs, framework)
    external = compare_with_external_measures(
        reference, selected, specification.external_links, runs
    )
    review = evaluate_model_coherence(
        framework, quality, reference, robustness, details, external
    )
    if review.requires_revision:
        return documented_revision_with_affected_stages(review)

    # S10
    package = prepare_dissemination(
        reference, quality, ua, sa, details, external,
        specification.presentation
    )
    verify_metadata_and_interpretability(package)
    return package
```

A operação de revisão pode ocorrer também antes de S07. Ao rever seleção, parâmetros, ponderação ou agregação, invalidar artefatos dependentes, recalcular e documentar a diferença. Nenhuma etapa possui autorização para mascarar inconsistência da anterior. Inexistência de dados externos pode limitar S09 sem necessariamente impedir a divulgação descritiva do índice, desde que a lacuna fique explícita.

### 14.6 Matriz de controles de aceitação [F]

Testes propostos para implementação posterior, não executados neste trabalho:

| ID | Controle | Resultado esperado |
|---|---|---|
| T01 | Conceito não definido / dimensão sem objetivo | Exigir definição ou limitar análise. |
| T02 | Mistura de população, períodos, unidade ou escala | Impedir comparação sem reconciliação. |
| T03 | Ausência tratada como desempenho zero | Rejeitar salvo cenário hipotético explicitamente rotulado e justificado. |
| T04 | Imputação altera valor originalmente observado | Rejeitar a transformação não autorizada; manter máscara e original. |
| T05 | Imputação produz valor fora de domínio | Reavaliar modelo; não completar por truncamento silencioso. |
| T06 | PCA com matriz incompatível ou autovalores não reconciliáveis com traço | Bloquear interpretação até diagnóstico. |
| T07 | Alta correlação isolada usada para exclusão automática | Requerer avaliação substantiva. |
| T08 | Alfa alto apresentado como prova de unidimensionalidade | Rejeitar conclusão. |
| T09 | Cluster automaticamente tratado como grupos causais ou inferência independente | Rejeitar conclusão. |
| T10 | Z-score com desvio zero, Min-Max com amplitude zero, referência zero | Bloquear fórmula dependente; não produzir escore arbitrário. |
| T11 | Mudança de unidade permitida pela escala altera resultado que deveria ser invariável | Revisar método de normalização/agregação. |
| T12 | Min-Max com referência fixa e novo valor fora dos limites | Preservar valor fora de [0,1] ou revisar série explicitamente. |
| T13 | Peso igual por variável rotulado como igualdade por dimensão | Reconciliar pesos efetivos. |
| T14 | Pesos não unitários em LIN/GME convencionais | Validar/reescalar conforme modelo; preservar parametrização própria BOD/UCM. |
| T15 | AHP com reciprocidade inconsistente ou parâmetro RI inexistente | Não inventar razão de consistência. |
| T16 | GME com valor negativo ou zero sem política de domínio | Bloquear ou tratar extensão documentada. |
| T17 | BOD com combinação incompatível, solver sem solução ou múltiplos ótimos | Bloquear combinação ou reportar resultado/indeterminação do solver. |
| T18 | MCA: matriz E sem soma constante para pares | Corrigir construção antes de otimizar. |
| T19 | MCA: mais de uma ordenação ótima | Não escolher arbitrariamente uma única ordem. |
| T20 | Agregação compensatória com pesos apresentados como importância não compensatória | Corrigir semântica ou método. |
| T21 | Exclusão de indicador sem reponderação/reotimização pertinente | Invalidar cenário. |
| T22 | Comparação de ranks de universos diferentes | Separar universos ou harmonizar. |
| T23 | UA sem distribuição, desenho ou fontes de incerteza descritas | Não divulgar limites como inferência probabilística. |
| T24 | Sobol relativo com variância de saída zero | Índices indefinidos; reportar constância. |
| T25 | Sobol clássico interpretado como decomposição aditiva com inputs dependentes | Bloquear interpretação de contribuições/interações. |
| T26 | Contribuições lineares não reproduzem escore | Reconciliar antes de divulgar. |
| T27 | Correlação externa com variável incluída no próprio composto | Reconstruir índice sem variável; documentar sobreposição. |
| T28 | Regressão/correlação apresentada como identificação causal | Restringir a associação. |
| T29 | Publicação de ranking sem escopo, método, metadados ou limitações relevantes | Revisar pacote de disseminação. |
| T30 | Alteração em definição, dados, pesos ou benchmark mantém resultados anteriores como atuais | Invalidar/recalcular dependências, conservar histórico. |

## 15. Registro de divergências e lacunas de especificação

As divergências abaixo são cautelas para evitar transformar a edição de 2008 em código sem exame matemático. Não são corrigenda oficiais nem resultado de consulta a publicações externas. A fonte é a própria edição fornecida. As expressões operacionais de §§ 5–14 são normalizadas com transparência; não se declara resolução autoritativa de ambiguidades.

| ID | Localizador | Observação / consequência operacional |
|---|---|---|
| D01 | p. 30, Tabela 3, item 9 × p. 86, § 5.7 | A tabela imprime denominador do período corrente, enquanto a seção detalhada usa período anterior e multiplica por 100. Para N09, adota-se explicitamente a forma detalhada da § 5.7; manter divergência registrada. |
| D02 | p. 86, § 5.6 | A prosa manda adicionar 100 para formato de índice; a equação expressa série centrada em zero. Definir duas saídas possíveis, sem chamar ambas de idênticas. |
| D03 | p. 93, eqs. 19, 22 | A notação de soma/índices em BOD não é uniforme; texto e eqs. 20–21 indicam que soma é sobre Q indicadores e que os pesos de c são aplicados a cada unidade de referência k. A formulação normalizada da § 8.4 explicita isso. |
| D04 | p. 31, Tabela 4 × pp. 117–120 | A discussão de normalização nos cenários UA/SA é mais ampla que a compatibilidade de ponderação/agregação apresentada na Tabela 4. Não tomar a enumeração de gatilhos como autorização universal de produto cartesiano. |
| D05 | pp. 85, 115 e 118 | Min-Max gera zero para mínimos; p. 115 condiciona agregação geométrica de escalas de razão a positividade estrita. A implementação deve declarar política de zero; não introduzir constante ad hoc. |
| D06 | p. 60, § 3.4 | Descrição em prosa do EM alterna M/E e preenchimento por expectativas. Formalização usa objetivo de maximização da esperança da log-verossimilhança completa, não imputação determinística ingênua. |
| D07 | p. 56 × nota 12, p. 155 | O texto indica r observações completas para regressão e M-r ausentes; a nota usa M-r como número de observações em MSE/Mallows C. Não transportar graus de liberdade ambíguos; determinar a amostra de ajuste. |
| D08 | p. 62, Box 4 | Índice de concordância de Willmott precisa de cotejo de notação (potências/módulos), especialmente para k=1 ou 2. Não há implementação certificada nesta extração. |
| D09 | pp. 64, 68–69 | Terminologia de cargas, pesos de componentes e coeficientes de escore não é totalmente uniforme. Distinguir autovetores, cargas correlacionais e coeficientes de cálculo do escore. |
| D10 | p. 67, Box 5 | A formulação textual do KMO agregado exige cuidado; o manual apresenta interpretação/heurísticas e não algoritmo exaustivo. Não implementar soma literal de KMO individuais como estatística global sem cotejo técnico. |
| D11 | p. 80, § 4.5, teste para CCA | A descrição da distribuição e da hipótese nula do teste de Bartlett é insuficiente para reproduzir inferência com segurança. Implementação inferencial permanece dependente de fonte técnica apropriada. |
| D12 | p. 88, Box 8 | Fórmula secundária de distância temporal para mudança de nível contém combinação de índices de unidades; manter apenas a diferença temporal bem identificada e exigir decisão para a fórmula secundária. |
| D13 | p. 132, Fig. 25 e regressões | A expressão em prosa `r_AD=p_AD+r_BA*p_BD` não explicita o caminho adicional via C. Não aplicar como identidade geral para o grafo completo. A decomposição precisa respeitar todos os caminhos admissíveis. |
| D14 | pp. 98, 100, 123, 135–136 | AHP (tabela RI), CA (função utilidade), Sobol (estimadores computacionais específicos), SEM e redes bayesianas (estimadores/algoritmos) não recebem especificação computacional exaustiva. Não preencher essas lacunas com alegações de origem OCDE. |
| D15 | p. 56, § 3.2 | O manual afirma viés do estimador da média por substituição da média inclusive sob MCAR. Não generalizar essa proposição como teorema sem verificar desenho e estimando; a perda de variabilidade é a cautela operacional central. |

Outras referências mencionadas no manual não foram consultadas. Nenhuma dessas ressalvas implica que o manual inteiro seja inválido; elas delimitam regras que exigem especificação/cotejo adicional antes de codificação. A formalização não atribui ao autor um erro baseado unicamente em extração defeituosa: onde símbolos ou interpretação não foram integralmente verificados, a pendência é registrada como tal.

## 16. Matriz de cobertura documental

| Paginação impressa | Elemento do manual | Representação nesta especificação |
|---|---|---|
| 13–18 | Introdução, objetivos, limites, notação, Box 1–2 | §§ 0–1 |
| 19–21 | Sequência ideal, Tabela 1 | § 2 |
| 22–23 | Estrutura teórica | § 3 |
| 23–24 | Seleção | § 4 |
| 24–25 | Ausência e imputação | § 5 |
| 25–27 | Análise multivariada, Tabela 2 | § 6 |
| 27–31 | Normalização, Tabela 3 | § 7 |
| 31–34 | Pesos, agregação, Tabela 4 | §§ 8–9 |
| 34–35 | Robustez e sensibilidade | § 10 |
| 35–38 | Retorno ao detalhe, Figuras 1–4 | § 11 |
| 39–40 | Vínculos externos, Figura 5 | § 12 |
| 40–43 | Disseminação, Figuras 6–9 | § 13 |
| 44–49 | Qualidade dos dados e procedimentos, Tabela 5 | § 4.2 |
| 51–54 | Definições, escalas, Box 3 | § 1 |
| 55–62 | Imputações simples e múltiplas, Box 4, Figuras 10–11 | § 5 |
| 63–82 | PCA, FA, alfa, agrupamentos, associação e outros métodos, Boxes 5–7 | § 6 |
| 83–88 | Transformações e normalizações, Box 8 | § 7 |
| 89–102 | Ponderações, Tabelas 16–24 | § 8 |
| 102–116 | Agregações, escolha social, MCA, Tabelas 25–38 | § 9 |
| 117–131 | UA/SA, Sobol, cenários, Tabelas 39–40, Figuras 18–24 | § 10 |
| 132–136 | Decomposição, regressão, SEM, redes, Tabelas 41–42 | § 11 |
| 137–139 | Cautelas conclusivas sobre utilidade da agregação | §§ 1, 2, 13 |
| 141–150 | Bibliografia | Excluída da extração metodológica; não aberta como fontes independentes |
| 151–153 | Apêndice TAI, dicionário e matriz de exemplo | Contrato de dados em § 17; números e rankings não reproduzidos |
| 155–158 | Notas finais técnicas | Incorporadas nos métodos pertinentes; conflitos registrados no § 15 |

A matriz representa cobertura temática das seções, não prova de cotejo visual integral. Páginas sem conteúdo técnico, material editorial, exemplos redundantes e bibliografia não foram convertidos em procedimentos. A fonte única não permite atestar a adequação de todos os métodos ao estado atual da ciência.

## 17. Contrato de teste didático inspirado no apêndice (sem reprodução dos resultados)

**[M] Fonte:** Box 2, pp. 16–17, Tabela A.1, p. 151, e matriz A.2, pp. 152–153.

O manual utiliza o Technology Achievement Index (TAI) para mostrar o funcionamento e os efeitos de decisões alternativas; explicitamente não o apresenta como modelo de boa prática universal. Seu exemplo fornece estrutura hierárquica e observações por unidade, com medidas de criação de tecnologia, difusão de inovações recentes e antigas, e habilidades humanas. Há indicadores de razões per capita, participação percentual, escolaridade e outros. O caso emprega logaritmo em dois indicadores para refletir retornos marginais decrescentes; o índice original usa níveis de referência específicos. O manual explora um subconjunto de países e compara diferentes métodos, não um experimento representativo de toda população mundial.

**[F] Fixture de validação:** manter um arquivo de observações com chave unidade–indicador–período, catálogo de definições/unidades e referências, estrutura de dimensões, registros de ausência e configuração de transformação. Para reproduzir numericamente qualquer tabela do TAI, vincular as observações exatas, declarar quais países entram, escolhas originais de normalização e pesos, e confrontar saída com as tabelas específicas. Não usar valores aproximados extraídos de figuras quando os dados tabulados forem necessários. Este trabalho não reproduziu numericamente o TAI e não fornece fixture numérica como se houvesse sido testada.

## 18. Relatório de liberação documental e limites

- **Operação executada:** abertura do PDF fornecido; identificação de título/edição e metadados; extração da camada textual de todas as páginas; inspeção metodológica por seções; consulta visual seletiva de fórmulas e quadros; construção da especificação Markdown; checagem estrutural do arquivo de saída.
- **Não executado:** auditoria visual de todas as páginas; cotejo integral com edição externa/errata; busca de refutação bibliográfica; revisão de atualizações pós-2008; implementação dos módulos, execução de modelos e validação numérica contra TAI; teste de regressão estatística; revisão humana especializada.
- **Falseabilidade:** alegações documentais podem ser contestadas por comparação com os localizadores indicados e pelo PDF de mesmo hash. Não há hipóteses empíricas novas testadas neste trabalho. A busca de refutação externa não foi executada porque o objeto é uma extração da fonte única, não uma revisão de validade científica contemporânea.
- **Cobertura:** ampla para a estrutura, métodos e procedimentos técnicos do documento de 2008; parcial quanto ao cotejo tipográfico de cada fórmula e à especificação computacional dos métodos apenas mencionados. Não se garante exaustividade linha a linha.
- **Issue codes:** `REPRODUCIBILITY_INCOMPLETE` para implementação não executada; `FALSIFIER_SEARCH_NOT_RUN` para contestação empírica externa quando aplicável; `RULE_UNVERIFIED` para rotinas ainda dependentes de decisão ou especificação externa; `HUMAN_REVIEW_REQUIRED` antes de adoção consequencial.
- **H01–H30:** não executados como suíte automatizada; controles documentais seletivos e ressalvas não equivalem a auditoria determinística de todo o catálogo. Não há certificação de conformidade integral com TRUTHMODE.
- **Decisão de liberação:** documento disponível como especificação e auxílio à formalização; `software_release`, `analysis_release`, `publication_ready` e `submission_ready` não estabelecidos. Os blocos de pseudocódigo não são prova de execução.

## Referência documental única

OECD; EUROPEAN COMMISSION, JOINT RESEARCH CENTRE. **Handbook on Constructing Composite Indicators: Methodology and User Guide**. Paris: OECD Publishing, 2008. ISBN 978-92-64-04345-9. DOI: 10.1787/9789264043466-en. Arquivo consultado: `metodologiaocde.pdf`, fornecido pelo usuário. Identificador DOI recuperado dos metadados do PDF; resolução externa não realizada.

