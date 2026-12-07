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
      return 'Célula de Dados Observada / Sintética';
    case 'REQUIRED_SPEC':
      return 'Lacuna / Requisito Contratual (Q_block)';
    case 'K_POSITION':
      return 'Posição da Metamatriz Direcionada K[i,j]';
    case 'CROSS_RESULT':
      return 'Resultado de Cruzamento / Operação Derivada';
    case 'PROJECTION_CELL':
      return 'Célula de Projeção / Comparação';
    case 'HYPEREDGE':
      return 'Hiperaresta Multi-Matriz (H1–H5)';
    case 'CATALOG_FIELD':
      return 'Campo Contratual Catalogado (CATALOG_ONLY)';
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
              Relatório Analítico da Célula Selecionada
            </h3>
            {report && (
              <span className="rounded-sm border border-[#456B8E] bg-[#1E4368] px-2 py-0.5 text-[11px] font-medium text-[#E8F2FC]">
                {formatKindLabel(report.targetKind)}
              </span>
            )}
          </div>
          {report && (
            <p className="mt-0.5 truncate text-[11px] text-[#CBD8E4]">
              Chave canônica: <span className="font-mono">{report.reportKey}</span>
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
          Carregando relatório analítico detalhado da célula...
        </div>
      )}

      {error && !loading && (
        <div className="m-4 rounded-sm border border-[#E2A6A6] bg-[#FDF2F2] p-3 text-xs text-[#7A2020]">
          {error}
        </div>
      )}

      {report && !loading && (
        <div className="space-y-4 p-4 text-xs text-[#1E2F42]">
          {/* SEÇÃO 1 — IDENTIDADE DA CÉLULA */}
          <section
            data-testid="cell-report-section-1"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <Info className="h-3.5 w-3.5" />
              1. Identidade da Célula e Escopo Observado
            </h4>
            <p className="mb-2.5 text-xs font-semibold text-[#16324F]">
              {report.valueAndSemantics.semanticInterpretation}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Matriz</div>
                <div className="font-semibold">
                  {report.identification.matrixId ?? 'N/A'} — {report.identification.matrixName ?? 'Escopo Global'}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Variável / Campo</div>
                <div className="font-semibold">
                  {report.identification.fieldLabel}{' '}
                  <span className="font-mono text-[11px] font-normal text-[#52657A]">
                    ({report.identification.fieldId ?? 'N/A'})
                  </span>
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Grão e Versão</div>
                <div className="font-semibold">
                  Grão: {report.identification.grain} · v{report.identification.version}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Território</div>
                <div className="font-semibold">
                  {report.identification.territoryName} ({report.identification.territoryId})
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Período / Competência</div>
                <div className="font-semibold">{report.identification.period}</div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Estrato e Coordenadas</div>
                <div className="truncate font-semibold">
                  {report.identification.stratum} ·{' '}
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
              2. Valor, Unidade, Natureza do Dado e Estado Epistêmico
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Valor Formatado</div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#16324F]">
                  {report.valueAndSemantics.formattedValue}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Unidade: {report.valueAndSemantics.unit || 'adimensional'} · Escala: {report.valueAndSemantics.scale}
                </div>
              </div>
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Natureza do Dado</div>
                <div className="mt-0.5 font-semibold text-[#1E2F42]">
                  {report.originAndProvenance.dataNature} ({report.originAndProvenance.originLabel})
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Máscaras O/V/A: {report.valueAndSemantics.observationMask}/
                  {report.valueAndSemantics.valueDefinedMask}/{report.valueAndSemantics.admissibilityMask}
                </div>
              </div>
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Estado Epistêmico</div>
                <div className="mt-0.5 font-semibold text-[#1E2F42]">
                  {report.originAndProvenance.epistemicState}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Status operacional: {report.originAndProvenance.operationalStatus}
                </div>
              </div>
              <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Status SATYA 2.0</div>
                <div className="mt-0.5 font-semibold text-[#1D4E7A]">
                  {report.originAndProvenance.satyaOperationalStatus}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Domínio: {report.valueAndSemantics.domain} (polaridade {report.valueAndSemantics.polarity})
                </div>
              </div>
            </div>
            {(report.qualityAndBlocks.missingOrBlockReason || report.qualityAndBlocks.recommendedAction) && (
              <div className="mt-2.5 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-2.5 text-xs text-[#5C3A00]">
                {report.qualityAndBlocks.missingOrBlockReason && (
                  <div className="font-semibold">
                    Motivo da ausência ou bloqueio:{' '}
                    <span className="font-normal">{report.qualityAndBlocks.missingOrBlockReason}</span>
                  </div>
                )}
                {report.qualityAndBlocks.recommendedAction && (
                  <div className="mt-1 font-semibold">
                    Ação recomendada:{' '}
                    <span className="font-normal">{report.qualityAndBlocks.recommendedAction}</span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* SEÇÃO 3 — DADOS, FONTES E 24 CAMPOS DE PROVENIÊNCIA */}
          <section
            data-testid="cell-report-section-3"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
                <Database className="h-3.5 w-3.5" />
                3. Dados, Fontes Oficiais e Proveniência Criptográfica (24 Campos)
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
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Fonte / Base Primária</div>
                <div className="font-semibold">
                  {report.originAndProvenance.datasetId ?? report.originAndProvenance.sourceId ?? 'Catálogo MISUS'}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  {report.originAndProvenance.provenance24.realSourceAttempted}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Recibo Criptográfico e Acesso</div>
                <div className="truncate font-mono text-[11px] font-semibold">
                  SHA-256: {report.originAndProvenance.sha256 ?? report.originAndProvenance.scopeReceiptSha256 ?? 'N/A'}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  Acesso: {report.originAndProvenance.accessId ?? report.originAndProvenance.provenance24.realAccessStatus}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Carimbo Temporal e Linhagem</div>
                <div className="font-semibold">
                  Coleta: {report.originAndProvenance.retrievedAt ?? 'N/A'}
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

          {/* SEÇÃO 4 — CÁLCULO, FÓRMULA E SUBSTITUIÇÃO PASSO A PASSO */}
          <section
            data-testid="cell-report-section-4"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <Calculator className="h-3.5 w-3.5" />
              4. Cálculo, Fórmula Analítica e Substituição Passo a Passo
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Operação e Expressão Simbólica</div>
                <div className="font-semibold text-[#16324F]">
                  {report.formulaAndCalculation.operationLabel}
                </div>
                <div className="mt-1 font-mono text-xs text-[#1D4E7A]">
                  Fórmula: {report.formulaAndCalculation.symbolicFormula}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Substituição Passo a Passo</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[#1E2F42]">
                  {report.formulaAndCalculation.stepByStepSubstitution}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-[#185C37]">
                  Resultado: {report.formulaAndCalculation.resultFormatted}
                </div>
              </div>
            </div>
            {report.formulaAndCalculation.inputs.length > 0 && (
              <div className="mt-2 rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="mb-1 text-[10px] font-semibold uppercase text-[#52657A]">
                  Entradas Utilizadas no Cálculo ({report.formulaAndCalculation.inputs.length})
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
              5. Posição na Matriz e na Metamatriz Direcionada K (Invariantes K01–K08)
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Posição em K</div>
                <div className="font-semibold">{report.metamatrixAndCrossings.matrixPositionInK}</div>
                <div className="text-[11px] text-[#52657A]">
                  Contratos: {report.metamatrixAndCrossings.relatedContracts.join(', ') || 'Nenhum'}
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Cardinalidade de Junção</div>
                <div className="font-semibold">
                  Cardinalidade: {report.metamatrixAndCrossings.joinCardinality}
                </div>
                <div className="text-[11px] text-[#52657A]">
                  K[i,j] ≠ K[j,i] · Diagonal SELF_TRANSFORM ≠ I
                </div>
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Hiperarestas Envolvidas</div>
                <div className="font-semibold">
                  {report.metamatrixAndCrossings.hyperedges.length > 0
                    ? report.metamatrixAndCrossings.hyperedges.join(', ')
                    : 'Nenhuma hiperaresta associada'}
                </div>
              </div>
            </div>
            {report.metamatrixAndCrossings.compatR && (
              <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {report.metamatrixAndCrossings.compatR.factors.map((f) => (
                  <div
                    key={f.factorId}
                    className={`rounded-sm border px-2 py-1.5 text-[11px] ${
                      f.pass === 1
                        ? 'border-[#9EC6B0] bg-[#EFF8F3] text-[#185C37]'
                        : 'border-[#E2A6A6] bg-[#FDF2F2] text-[#7A2020]'
                    }`}
                  >
                    <div className="font-bold">
                      {f.factorId} — {f.name}: {f.pass === 1 ? '1 (Aprovado)' : '0 (Bloqueado)'}
                    </div>
                    <div className="mt-0.5 text-[10px]">{f.witness}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* SEÇÃO 6 — INTERPRETAÇÃO ANALÍTICA E COMPARAÇÃO */}
          <section
            data-testid="cell-report-section-6"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1D4E7A]">
              <BookOpen className="h-3.5 w-3.5" />
              6. Interpretação Analítica Técnica e Explicação em Português Claro
            </h4>
            <div className="space-y-1.5 rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
              <div>
                <span className="font-semibold text-[#16324F]">Interpretação semântica: </span>
                <span>{report.valueAndSemantics.semanticInterpretation}</span>
              </div>
              <div>
                <span className="font-semibold text-[#16324F]">Explicação metodológica: </span>
                <span>{report.formulaAndCalculation.plainLanguageExplanation}</span>
              </div>
            </div>
          </section>

          {/* SEÇÃO 7 — LIMITAÇÕES, BLOQUEIOS E REVOGAÇÃO F23 */}
          <section
            data-testid="cell-report-section-7"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#7A4B00]">
              <AlertTriangle className="h-3.5 w-3.5" />
              7. Qualidade, Bloqueios Ativos e Status de Revogação em Cascata (F23)
            </h4>
            {report.revocationAndDependencies.revoked && (
              <div className="mb-2 rounded-sm border border-[#D48484] bg-[#FDF2F2] p-2.5 font-semibold text-[#7A2020]">
                CÉLULA / FONTE REVOGADA (F23): {report.revocationAndDependencies.revocationReason}
              </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#7A2020]">Bloqueios Ativos</div>
                {report.qualityAndBlocks.blockers.length === 0 ? (
                  <div className="mt-1 text-[11px] text-[#185C37]">Nenhum bloqueio ativo nesta célula.</div>
                ) : (
                  <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-[#7A2020]">
                    {report.qualityAndBlocks.blockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#185C37]">Gates de Qualidade Aprovados</div>
                {report.qualityAndBlocks.qualityGatesPassed.length === 0 ? (
                  <div className="mt-1 text-[11px] text-[#52657A]">Nenhum gate registrado.</div>
                ) : (
                  <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-[#185C37]">
                    {report.qualityAndBlocks.qualityGatesPassed.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-sm border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="text-[10px] font-semibold uppercase text-[#52657A]">Grafo de Dependências F23</div>
                <div className="mt-1 text-[11px] text-[#25364A]">
                  Nó DAG: <span className="font-mono">{report.revocationAndDependencies.nodeId ?? 'N/A'}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#52657A]">
                  Montante: {report.revocationAndDependencies.upstreamNodeIds.length} · Jusante:{' '}
                  {report.revocationAndDependencies.downstreamNodeIds.length}
                </div>
              </div>
            </div>
          </section>

          {/* SEÇÃO 8 — GOVERNANÇA SATYA, USOS PERMITIDOS/PROIBIDOS E AVISO SUS */}
          <section
            data-testid="cell-report-section-8"
            className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5"
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#16324F]">
              <Lock className="h-3.5 w-3.5" />
              8. Governança Epistêmica SATYA 2.0, Usos Permitidos e Aviso Institucional SUS
            </h4>
            <div className="mb-2 flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-2 py-0.5 font-semibold text-[#5C3A00]">
                release_global: {String(report.governanceAndDisclaimers.releaseGlobal)} (bloqueado até revisão humana)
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
