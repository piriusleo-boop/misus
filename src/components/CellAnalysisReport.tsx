/**
 * MISUS — Relatório Analítico Universal por Célula (P09, WV19–WV22, §17)
 *
 * Exibe o relatório analítico completo de qualquer célula clicada:
 * - Célula de matriz de dados (DATA_CELL)
 * - Lacuna / requisito bloqueado ou ausente (REQUIRED_SPEC)
 * - Posição da Metamatriz direcionada K[i,j] (K_POSITION)
 * - Resultado de cruzamento ou transformação derivada (CROSS_RESULT)
 * - Célula de projeção 1D/2D ou comparação temporal/territorial (PROJECTION_CELL)
 * - Hiperaresta multi-matriz H1–H5 (HYPEREDGE)
 * - Campo contratual catalogado sem extrator (CATALOG_FIELD)
 *
 * Contém obrigatoriamente as 8 seções normativas em português claro (P09.2):
 * 1. Identidade da Célula
 * 2. Valor, Unidade, Natureza e Estado Epistêmico
 * 3. Dados e Fontes (com os 24 campos obrigatórios de proveniência)
 * 4. Cálculo, Fórmula e Substituição Passo a Passo
 * 5. Posição na Matriz e na Metamatriz Direcionada K (com K01–K08)
 * 6. Interpretação Analítica e Comparação
 * 7. Limitações, Bloqueios, Alertas Não Compensatórios e Revogação F23
 * 8. Governança SATYA, Revisão Humana e Aviso Permanente SUS
 */
import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileSearch,
  GitBranch,
  Info,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { CellAnalysisReportRecord } from '../../shared/contracts/misus.ts';
import {
  formatCompatFactorHuman,
  formatDataNatureShort,
  formatEpistemicStateShort,
  formatMatrixBlockHuman,
  formatRecommendedActionHuman,
} from '../lib/naturalLanguage.ts';
import { buildProvenance24Fields } from '../lib/provenanceFields.ts';

export interface CellAnalysisReportProps {
  report: CellAnalysisReportRecord | null;
  loading?: boolean;
  error?: string | null;
  onClose: () => void;
  onInspectRelatedReportKey?: (reportKey: string) => void;
}

function formatKindLabel(kind: CellAnalysisReportRecord['targetKind']): string {
  switch (kind) {
    case 'DATA_CELL':
      return 'Célula de Dados (Oficial ou Simulada)';
    case 'REQUIRED_SPEC':
      return 'Lacuna / Requisito Sem Dado Disponível';
    case 'K_POSITION':
      return 'Posição da Metamatriz Direcionada K[i,j]';
    case 'CROSS_RESULT':
      return 'Resultado de Cruzamento / Operação Derivada';
    case 'PROJECTION_CELL':
      return 'Célula de Projeção / Comparação';
    case 'HYPEREDGE':
      return 'Hiperaresta Multi-Matriz (H1–H5)';
    case 'CATALOG_FIELD':
      return 'Campo Contratual Catalogado';
    default:
      return kind;
  }
}

export const CellAnalysisReport: React.FC<CellAnalysisReportProps> = ({
  report,
  loading = false,
  error = null,
  onClose,
}) => {
  const [showAll24Fields, setShowAll24Fields] = useState(true);

  if (!report && !loading && !error) {
    return null;
  }

  const provenance24Items = report ? buildProvenance24Fields(report.originAndProvenance.provenance24) : [];
  const exp = report?.explanation;

  return (
    <aside
      data-testid="cell-analysis-report"
      aria-label="Relatório Analítico da Célula"
      className="rounded-sm border-2 border-[#1D4E7A] bg-[#FFFFFF] shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D3DEE8] bg-[#16324F] px-4 py-3 text-[#FFFFFF]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FileSearch className="h-4 w-4 shrink-0 text-[#9EC0DE]" />
            <h3 className="text-sm font-bold tracking-tight">
              Explicação Completa do Item Selecionado
            </h3>
            {report && (
              <span className="rounded-sm border border-[#456B8E] bg-[#1E4368] px-2 py-0.5 text-[11px] font-medium text-[#E8F2FC]">
                {formatKindLabel(report.targetKind)}
              </span>
            )}
          </div>
          {report && (
            <p className="mt-0.5 truncate text-[11px] text-[#CBD8E4]">
              Referência interna: <span className="font-mono">{report.reportKey}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          data-testid="cell-analysis-report-close"
          className="inline-flex items-center gap-1 rounded-sm border border-[#456B8E] bg-[#1E4368] px-2.5 py-1 text-xs font-semibold text-[#FFFFFF] hover:bg-[#275582]"
        >
          <X className="h-3.5 w-3.5" />
          Fechar relatório
        </button>
      </div>

      {loading && (
        <div className="p-5 text-xs text-[#31465B]">
          Carregando explicação analítica detalhada...
        </div>
      )}

      {error && !loading && (
        <div className="m-4 rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] p-3 text-xs text-[#7A2020]">
          {error}
        </div>
      )}

      {report && !loading && (
        <div className="space-y-4 p-4 text-xs text-[#1E2F42]">
          {/* RESUMO DIRETO EM PORTUGUÊS CLARO (PERGUNTAS 1 E 2) */}
          {exp && (
            <section
              data-testid="cell-report-explanation-hero"
              className="rounded-sm border border-[#9EC0DE] bg-[#E8F2FC]/60 p-3.5"
            >
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#1D4E7A]">
                O que esta informação significa e o que ela responde
              </div>
              <p className="mt-1 text-sm font-bold text-[#16324F]">{exp.shortAnswer}</p>
              <p className="mt-1 text-xs text-[#1E2F42]">{exp.whatItMeans}</p>
              <p className="mt-1 text-[11px] text-[#31465B]">
                <strong>Pergunta respondida:</strong> {exp.whatItAnswers}
              </p>
            </section>
          )}

          {/* SEÇÃO 1 — ESCOPO EXATO E IDENTIDADE DA CÉLULA (PERGUNTA 3) */}
          <section
            data-testid="cell-report-section-1"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <Info className="h-3.5 w-3.5" />
              1. Escopo Exato e Identidade do Recorte
            </h4>
            {!exp && (
              <p className="mb-2.5 text-xs font-semibold text-[#16324F]">
                {report.valueAndSemantics.semanticInterpretation}
              </p>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Dimensão (Matriz)</div>
                <div className="font-semibold">
                  {exp?.exactScope.dimension ??
                    `${report.identification.matrixId ?? 'Escopo Global'} — ${report.identification.matrixName}`}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Indicador / Variável</div>
                <div className="font-semibold">
                  {exp?.exactScope.indicator ?? report.identification.fieldLabel}{' '}
                  <span className="font-mono text-[11px] font-normal text-[#52657A]">
                    ({report.identification.fieldId ?? 'N/A'})
                  </span>
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Grão e Versão</div>
                <div className="font-semibold">
                  Grão: {exp?.exactScope.grain ?? report.identification.grain} · v
                  {report.identification.version}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Território</div>
                <div className="font-semibold">
                  {exp?.exactScope.territory ??
                    `${report.identification.territoryName} (${report.identification.territoryId})`}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Período / Competência</div>
                <div className="font-semibold">{exp?.exactScope.period ?? report.identification.period}</div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Estrato e Coordenadas</div>
                <div className="truncate font-semibold">
                  {exp?.exactScope.stratum ?? report.identification.stratum} ·{' '}
                  <span className="font-mono text-[11px] font-normal">
                    [{report.identification.rowKey} × {report.identification.colKey}]
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* SEÇÃO 2 — VALOR, UNIDADE, NATUREZA E ESTADO EPISTÊMICO */}
          <section
            data-testid="cell-report-section-2"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              2. Valor, Unidade, Origem e Validade no Recorte
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Valor Apresentado</div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#16324F]">
                  {report.valueAndSemantics.formattedValue}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Unidade: {report.valueAndSemantics.unit || 'adimensional'} · Escala: {report.valueAndSemantics.scale}
                </div>
              </div>
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Natureza da Informação</div>
                <div className="mt-0.5 font-semibold text-[#1E2F42]">
                  {formatDataNatureShort(report.originAndProvenance.dataNature)}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  {report.originAndProvenance.originLabel}
                </div>
              </div>
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Como Foi Ocupada / Estado</div>
                <div className="mt-0.5 font-semibold text-[#1E2F42]">
                  {formatEpistemicStateShort(report.originAndProvenance.epistemicState)}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  {exp?.coverageAndQuality?.masksSummary ??
                    (report.valueAndSemantics.observationMask === 1
                      ? 'Valor observado diretamente em registro oficial'
                      : report.valueAndSemantics.valueDefinedMask === 1
                        ? 'Valor calculado ou simulado (não observado diretamente)'
                        : 'Sem valor numérico definido neste recorte')}
                </div>
              </div>
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Situação Operacional</div>
                <div className="mt-0.5 font-semibold text-[#1D4E7A]">
                  {exp?.coverageAndQuality?.statusLabel ??
                    (report.originAndProvenance.satyaOperationalStatus === 'PROCESSADO'
                      ? 'Processado no recorte'
                      : report.originAndProvenance.satyaOperationalStatus === 'ACESSO_INDISPONÍVEL'
                        ? 'Acesso indisponível'
                        : report.originAndProvenance.satyaOperationalStatus === 'PROCESSAMENTO_INCOMPLETO'
                          ? 'Processamento incompleto'
                          : 'Não processado')}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Domínio: {report.valueAndSemantics.domain} (polaridade {report.valueAndSemantics.polarity})
                </div>
              </div>
            </div>
            {(report.qualityAndBlocks.missingOrBlockReason || report.qualityAndBlocks.recommendedAction) && (
              <div
                data-testid="cell-report-block-notice"
                className="mt-2.5 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-2.5 text-xs text-[#5C3A00]"
              >
                {report.qualityAndBlocks.missingOrBlockReason && (
                  <div className="font-semibold">
                    Motivo da ausência ou impedimento:{' '}
                    <span className="font-normal">
                      {formatMatrixBlockHuman(report.qualityAndBlocks.missingOrBlockReason)}
                    </span>
                  </div>
                )}
                {report.qualityAndBlocks.recommendedAction && (
                  <div className="mt-1 font-semibold">
                    Como preencher ou corrigir:{' '}
                    <span className="font-normal">
                      {formatRecommendedActionHuman(report.qualityAndBlocks.recommendedAction)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* SEÇÃO 3 — ORIGEM, AQUISIÇÃO E 24 CAMPOS DE PROVENIÊNCIA (PERGUNTA 4) */}
          <section
            data-testid="cell-report-section-3"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
                <Database className="h-3.5 w-3.5" />
                3. De Onde Veio e Como Foi Obtido (Proveniência Completa)
              </h4>
              <button
                type="button"
                onClick={() => setShowAll24Fields((v) => !v)}
                data-testid="toggle-provenance-24-fields"
                className="inline-flex items-center gap-1 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2 py-1 text-[11px] font-semibold text-[#1D4E7A] hover:bg-[#E8F2FC]"
              >
                {showAll24Fields ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {showAll24Fields ? 'Recolher 24 campos' : 'Exibir todos os 24 campos'}
              </button>
            </div>
            {exp && (
              <div className="mb-2.5 rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5 text-[11px] text-[#1E2F42]">
                <div>
                  <strong>Classificação da origem:</strong> {exp.originAndMethod.originClass}
                </div>
                <div className="mt-0.5">
                  <strong>Fonte ou método:</strong> {exp.originAndMethod.sourceOrMethod}
                </div>
                {exp.originAndMethod.acquisitionStatus && (
                  <div className="mt-0.5">
                    <strong>Resultado da aquisição:</strong> {exp.originAndMethod.acquisitionStatus}
                    {exp.originAndMethod.queriedAt ? ` (${exp.originAndMethod.queriedAt})` : ''}
                  </div>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Fonte / Base Primária</div>
                <div className="font-semibold">
                  {report.originAndProvenance.datasetId ?? report.originAndProvenance.sourceId ?? 'Catálogo interno'}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  {report.originAndProvenance.provenance24.realSourceAttempted}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Integridade do Conteúdo e Recibo</div>
                <div className="truncate font-mono text-[11px] font-semibold">
                  Conteúdo SHA-256: {report.originAndProvenance.sha256 ?? 'Não gerado'}
                </div>
                <div className="truncate font-mono text-[11px] text-[#52657A]">
                  Recibo de escopo: {report.originAndProvenance.scopeReceiptSha256 ?? 'Não aplicável'}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Registro Temporal e Linhagem</div>
                <div className="font-semibold">
                  Momento: {report.originAndProvenance.retrievedAt ?? 'Não consultado'}
                </div>
                <div className="truncate text-[11px] text-[#52657A]">
                  Linhagem: {report.originAndProvenance.lineageIds.join(' → ') || 'Nó primário'}
                </div>
              </div>
            </div>

            {showAll24Fields && (
              <div
                data-testid="provenance-24-fields-grid"
                className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3"
              >
                {provenance24Items.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="font-semibold text-[#4F647A]">{item.label}</div>
                    <div className="mt-0.5 break-words font-mono text-[#1E2F42]">{item.value || 'N/A'}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* SEÇÃO 4 — CÁLCULO, FÓRMULA E SUBSTITUIÇÃO PASSO A PASSO (PERGUNTA 5) */}
          <section
            data-testid="cell-report-section-4"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <Calculator className="h-3.5 w-3.5" />
              4. Como Foi Calculado ou Obtido Passo a Passo
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Operação e Fórmula</div>
                <div className="font-semibold text-[#16324F]">
                  {exp?.howItWasCalculated.operationLabel ?? report.formulaAndCalculation.operationLabel}
                </div>
                <div className="mt-1 font-mono text-xs text-[#1D4E7A]">
                  Fórmula: {exp?.howItWasCalculated.symbolicFormula ?? report.formulaAndCalculation.symbolicFormula}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Substituição Numérica e Resultado</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[#1E2F42]">
                  {exp?.howItWasCalculated.substitutedFormula ?? report.formulaAndCalculation.stepByStepSubstitution}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-[#185C37]">
                  Resultado: {report.formulaAndCalculation.resultFormatted}
                </div>
              </div>
            </div>
            {exp && exp.howItWasCalculated.stepByStepLines.length > 0 && (
              <ol className="mt-2 list-inside list-decimal space-y-0.5 rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5 text-[11px] text-[#25364A]">
                {exp.howItWasCalculated.stepByStepLines.map((step, sIdx) => (
                  <li key={sIdx}>{step}</li>
                ))}
              </ol>
            )}
            {report.formulaAndCalculation.inputs.length > 0 && (
              <div className="mt-2 rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="mb-1 text-[10px] font-semibold uppercase text-[#52657A]">
                  Entradas Utilizadas ({report.formulaAndCalculation.inputs.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {report.formulaAndCalculation.inputs.map((inp, idx) => (
                    <span
                      key={`${inp.symbol}-${idx}`}
                      className="rounded-sm border border-[#CBD8E4] bg-[#F7FAFC] px-2 py-0.5 font-mono text-[11px]"
                    >
                      {inp.symbol} ({inp.label}): <strong>{String(inp.value ?? 'N/A')}</strong> ({inp.unit})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* SEÇÃO 5 — POSIÇÃO NA MATRIZ E NA METAMATRIZ DIRECIONADA K */}
          <section
            data-testid="cell-report-section-5"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <GitBranch className="h-3.5 w-3.5" />
              5. Posição nas Relações entre Dimensões e Critérios de Compatibilidade
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Posição na Metamatriz</div>
                <div className="font-semibold">{report.metamatrixAndCrossings.matrixPositionInK}</div>
                <div className="text-[11px] text-[#52657A]">
                  Contratos: {report.metamatrixAndCrossings.relatedContracts.join(', ') || 'Nenhum contrato direto'}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Cardinalidade de Correspondência</div>
                <div className="font-semibold">
                  {report.metamatrixAndCrossings.joinCardinality}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Direcional (A → B ≠ B → A)
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Hiperarestas Conjuntas (H1–H5)</div>
                <div className="font-semibold">
                  {report.metamatrixAndCrossings.hyperedges.length > 0
                    ? report.metamatrixAndCrossings.hyperedges.join(', ')
                    : 'Nenhuma hiperaresta associada'}
                </div>
              </div>
            </div>
            {report.metamatrixAndCrossings.compatR && (
              <div
                data-testid="cell-report-compat-factors"
                className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
              >
                {report.metamatrixAndCrossings.compatR.factors.map((f) => {
                  const human = formatCompatFactorHuman(f);
                  const cardCls =
                    human.tone === 'emerald'
                      ? 'border-[#9EC6B0] bg-[#EFF8F3] text-[#185C37]'
                      : human.tone === 'slate'
                        ? 'border-[#CBD8E4] bg-[#F7FAFC] text-[#4F647A]'
                        : 'border-[#E2A6A6] bg-[#FDF2F2] text-[#7A2020]';
                  return (
                    <div
                      key={f.factorId}
                      className={`rounded-sm border px-2.5 py-2 text-[11px] ${cardCls}`}
                    >
                      <div className="flex items-center justify-between gap-1 font-bold">
                        <span>{human.title}</span>
                        <span className="shrink-0 text-[10px] uppercase">{human.statusLabel}</span>
                      </div>
                      <div className="mt-1 text-[11px] leading-snug">{human.explanation}</div>
                      {human.action && (
                        <div className="mt-1 text-[10px] opacity-90">{human.action}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* SEÇÃO 6 — INTERPRETAÇÃO SUBSTANTIVA E COBERTURA (PERGUNTA 6 E 7) */}
          <section
            data-testid="cell-report-section-6"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <BookOpen className="h-3.5 w-3.5" />
              6. Interpretação Substantiva e Cobertura do Recorte
            </h4>
            <div className="space-y-1.5 rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
              <div>
                <span className="font-semibold text-[#16324F]">Interpretação para a análise: </span>
                <span>
                  {exp?.substantiveInterpretation ??
                    formatMatrixBlockHuman(report.formulaAndCalculation.plainLanguageExplanation)}
                </span>
              </div>
              {exp?.coverageAndQuality?.coverageText && (
                <div>
                  <span className="font-semibold text-[#16324F]">Cobertura e qualidade da base: </span>
                  <span>{exp.coverageAndQuality.coverageText}</span>
                </div>
              )}
              {!exp && (
                <div>
                  <span className="font-semibold text-[#16324F]">Síntese semântica: </span>
                  <span>{formatMatrixBlockHuman(report.valueAndSemantics.semanticInterpretation)}</span>
                </div>
              )}
            </div>
          </section>

          {/* SEÇÃO 7 — LIMITAÇÕES, O QUE NÃO PERMITE, LACUNAS E REVOGAÇÃO F23 (PERGUNTA 8 E 9) */}
          <section
            data-testid="cell-report-section-7"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#7A4B00]">
              <AlertTriangle className="h-3.5 w-3.5" />
              7. Limitações, Lacunas e Dependências (Revogação em Cascata)
            </h4>
            {report.revocationAndDependencies.revoked && (
              <div className="mb-2 rounded-sm border border-[#D48484] bg-[#FDF2F2] p-2.5 font-semibold text-[#7A2020]">
                INFORMAÇÃO REVOGADA (F23): {report.revocationAndDependencies.revocationReason}
              </div>
            )}
            {exp && exp.limitationsAndProhibitions.length > 0 && (
              <div className="mb-2 rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#7A4B00]">
                  Limitações e o que este resultado NÃO permite afirmar
                </div>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-[#31465B]">
                  {exp.limitationsAndProhibitions.map((lim, idx) => (
                    <li key={idx}>{lim}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#7A2020]">Impedimentos Ativos</div>
                {report.qualityAndBlocks.blockers.length === 0 ? (
                  <div className="mt-1 text-[11px] text-[#185C37]">Nenhum impedimento ativo nesta célula.</div>
                ) : (
                  <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-[#7A2020]">
                    {report.qualityAndBlocks.blockers.map((b, i) => (
                      <li key={i}>{formatMatrixBlockHuman(b)}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#185C37]">Critérios Atendidos</div>
                {report.qualityAndBlocks.qualityGatesPassed.length === 0 ? (
                  <div className="mt-1 text-[11px] text-[#52657A]">Nenhum critério registrado.</div>
                ) : (
                  <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-[#185C37]">
                    {report.qualityAndBlocks.qualityGatesPassed.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Rastreabilidade e Dependências</div>
                <div className="mt-1 text-[11px] text-[#25364A]">
                  Nó: <span className="font-mono">{report.revocationAndDependencies.nodeId ?? 'Não vinculado'}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#52657A]">
                  Origens vinculadas: {report.revocationAndDependencies.upstreamNodeIds.length} · Resultados dependentes:{' '}
                  {report.revocationAndDependencies.downstreamNodeIds.length}
                </div>
              </div>
            </div>
            <details
              data-testid="cell-report-technical-audit"
              className="mt-2.5 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5 text-[11px] text-[#31465B]"
            >
              <summary className="cursor-pointer font-semibold text-[#1D4E7A]">
                Detalhes técnicos de auditoria (códigos internos, máscaras e testemunhos)
              </summary>
              <div className="mt-2 space-y-1.5 font-mono text-[10px] text-[#25364A]">
                <div>
                  status={report.originAndProvenance.operationalStatus} · satya={report.originAndProvenance.satyaOperationalStatus} · masks(O/V/A)={report.valueAndSemantics.observationMask}/{report.valueAndSemantics.valueDefinedMask}/{report.valueAndSemantics.admissibilityMask}
                </div>
                {exp?.technicalTrace && (
                  <div>
                    targetRef={exp.technicalTrace.targetRef} · snapshot={exp.technicalTrace.snapshotRef ?? 'N/A'} · contentSha256={exp.technicalTrace.contentSha256 ?? 'N/A'} · scopeReceiptSha256={exp.technicalTrace.scopeReceiptSha256 ?? 'N/A'}
                  </div>
                )}
                {report.qualityAndBlocks.missingOrBlockReason && (
                  <div>raw_block_reason: {report.qualityAndBlocks.missingOrBlockReason}</div>
                )}
                {report.qualityAndBlocks.blockers.length > 0 && (
                  <div>raw_blockers: {report.qualityAndBlocks.blockers.join(' | ')}</div>
                )}
                {report.metamatrixAndCrossings.compatR && (
                  <div className="space-y-0.5">
                    {report.metamatrixAndCrossings.compatR.factors.map((f) => (
                      <div key={f.factorId}>
                        {f.factorId} ({f.name}): applicable={String(f.applicable)}, pass={f.pass} — {f.witness}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>
          </section>

          {/* SEÇÃO 8 — GOVERNANÇA, REVISÃO HUMANA OBRIGATÓRIA E AVISO SUS */}
          <section
            data-testid="cell-report-section-8"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#16324F]">
              <Lock className="h-3.5 w-3.5" />
              8. Usos Permitidos, Proibidos, Revisão Humana Obrigatória e Aviso SUS
            </h4>
            <div className="mb-2 flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-2 py-0.5 font-semibold text-[#5C3A00]">
                Uso restrito ao apoio analítico (liberação automática bloqueada)
              </span>
              <span className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2 py-0.5 font-semibold text-[#1E2F42]">
                Revisão humana obrigatória: {report.governanceAndDisclaimers.humanReviewRequired ? 'SIM' : 'NÃO'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-sm border border-[#9EC6B0] bg-[#EFF8F3] p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#185C37]">Usos Permitidos</div>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-[#185C37]">
                  {report.governanceAndDisclaimers.allowedUses.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#7A2020]">Usos Proibidos</div>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-[#7A2020]">
                  {report.governanceAndDisclaimers.prohibitedUses.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-2.5 flex items-start gap-2 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5 text-[11px] text-[#31465B]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4E7A]" />
              <span>{report.governanceAndDisclaimers.susDisclaimer}</span>
            </div>
          </section>
        </div>
      )}
    </aside>
  );
};
