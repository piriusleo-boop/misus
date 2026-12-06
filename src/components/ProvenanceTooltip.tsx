/**
 * MISUS — Painel Acessível de Origem da Informação (§14)
 * Acessível por clique, foco de teclado (Enter/Espaço/Escape) e toque.
 * Nunca depende apenas de cor: combina símbolo, contraste e rótulo textual claro.
 * Apresenta as 7 perguntas essenciais de origem e limitações em português natural.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { Info, ShieldAlert, X } from 'lucide-react';
import type { DataNature, ProvenanceRecord } from '../../shared/contracts/misus.ts';
import { buildHumanProvenanceSections } from '../lib/provenanceFields.ts';
import { formatDataNatureShort, formatEpistemicStateShort } from '../lib/naturalLanguage.ts';

interface ProvenanceTooltipProps {
  provenance: ProvenanceRecord;
  compact?: boolean;
}

function getMarkerStyle(origin: DataNature): { bg: string; glyph: string } {
  switch (origin) {
    case 'SINTÉTICO':
      return { bg: 'bg-[#FFF5E0] text-[#7A4B00] border-[#E6C98B]', glyph: '◈' };
    case 'IMPUTADO':
      return { bg: 'bg-[#F3EEFA] text-[#4C2C7A] border-[#D4C5EA]', glyph: '▲' };
    case 'HÍBRIDO':
      return { bg: 'bg-[#E8F2FC] text-[#1D4E7A] border-[#BBD5EE]', glyph: '◐' };
    case 'REAL':
    default:
      return { bg: 'bg-[#E7F4EC] text-[#185C37] border-[#B7DFC5]', glyph: '●' };
  }
}

export const ProvenanceTooltip: React.FC<ProvenanceTooltipProps> = ({ provenance, compact = false }) => {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const dialogId = useId();
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const style = getMarkerStyle(provenance.origin);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPinned(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (pinned && wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, pinned]);

  const sections = buildHumanProvenanceSections(provenance);
  const shortNature = formatDataNatureShort(provenance.origin);
  const shortEpistemic = formatEpistemicStateShort(provenance.epistemicState);

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => !pinned && setOpen(true)}
      onMouseLeave={() => !pinned && setOpen(false)}
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid="provenance-tooltip-trigger"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => {
          if (pinned) {
            setPinned(false);
            setOpen(false);
          } else {
            setPinned(true);
            setOpen(true);
          }
        }}
        onFocus={() => setOpen(true)}
        className={`inline-flex max-w-full items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors hover:border-[#245784] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784] ${style.bg}`}
        title="Clique para saber de onde veio esta informação e quais são suas limitações"
      >
        <span aria-hidden="true" className="text-[11px]">
          {style.glyph}
        </span>
        <span className="text-left leading-tight">
          {compact ? shortNature : `${shortNature}`}
        </span>
        <Info className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label="Origem e confiabilidade desta informação"
          data-testid="provenance-tooltip-dialog"
          className="fixed inset-x-4 top-12 z-50 mx-auto max-h-[84vh] w-auto max-w-2xl overflow-y-auto rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] p-5 text-left text-xs text-[#1E2F42] shadow-xl sm:inset-x-auto sm:right-6"
        >
          <div className="mb-3 flex items-start justify-between gap-3 border-b border-[#E3ECF3] pb-3">
            <div>
              <div className="font-display text-sm font-semibold text-[#1E2F42]">
                Origem e confiabilidade desta informação
              </div>
              <div className="mt-0.5 text-xs text-[#4F647A]">
                {shortNature} · {shortEpistemic}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setPinned(false);
                triggerRef.current?.focus();
              }}
              aria-label="Fechar detalhes da origem"
              className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-1.5 text-[#1E2F42] hover:bg-[#E7EDF2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-4 flex items-start gap-2.5 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] p-3 text-[#5C3A00]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="text-xs font-medium leading-relaxed">{provenance.susDisclaimer}</p>
          </div>

          <dl className="space-y-3">
            {sections.map((section) => (
              <div key={section.key} className="border-b border-[#EDF2F7] pb-2.5 last:border-b-0 last:pb-0">
                <dt className="font-semibold text-[#1D4E7A]">{section.question}</dt>
                <dd className="mt-0.5 leading-relaxed text-[#25364A]">{section.answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </span>
  );
};
