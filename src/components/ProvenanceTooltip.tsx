/**
 * MISUS — Mandatory Accessible ProvenanceTooltip (P17, §17.3 + NC10)
 * Accessible via hover, click, keyboard focus (Enter/Space/Escape), and touch.
 * Never relies solely on color: uses explicit text prefixes and geometric symbols.
 * Displays all 24 mandatory provenance fields plus the permanent SUS disclaimer.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { Info, ShieldAlert, X } from 'lucide-react';
import type { DataNature, ProvenanceRecord } from '../../shared/contracts/misus.ts';
import { buildProvenance24Fields } from '../lib/provenanceFields.ts';

interface ProvenanceTooltipProps {
  provenance: ProvenanceRecord;
  compact?: boolean;
}

function getMarkerStyle(origin: DataNature): { bg: string; glyph: string } {
  switch (origin) {
    case 'SINTÉTICO':
      return { bg: 'bg-[#FFF0D3] text-[#25364A] border-[#D3DEE8]', glyph: '▲' };
    case 'IMPUTADO':
      return { bg: 'bg-[#EDE8F7] text-[#25364A] border-[#D3DEE8]', glyph: '◆' };
    case 'HÍBRIDO':
      return { bg: 'bg-[#DCEBFA] text-[#25364A] border-[#D3DEE8]', glyph: '◈' };
    case 'REAL':
    default:
      return { bg: 'bg-[#E2F1E7] text-[#25364A] border-[#D3DEE8]', glyph: '●' };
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

  const fields = buildProvenance24Fields(provenance);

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
        className={`inline-flex max-w-full items-center gap-1.5 border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors hover:border-[#245784] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784] ${style.bg}`}
        title="Clique ou pressione Enter para inspecionar os 24 campos obrigatórios de proveniência"
      >
        <span aria-hidden="true" className="font-mono text-[11px]">
          {style.glyph}
        </span>
        <span className="text-left leading-tight">
          {compact ? provenance.origin : provenance.originLabel}
        </span>
        <Info className="h-3.5 w-3.5 shrink-0 text-[#245784]" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label="ProvenanceTooltip — 24 campos obrigatórios de proveniência"
          data-testid="provenance-tooltip-dialog"
          className="fixed inset-x-4 top-10 z-50 mx-auto max-h-[86vh] w-auto max-w-3xl overflow-y-auto border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-left text-xs text-[#25364A] shadow-lg sm:inset-x-auto sm:right-6"
        >
          <div className="mb-3 flex items-start justify-between gap-3 border-b border-[#D3DEE8] pb-2">
            <div>
              <div className="font-display text-sm font-semibold text-[#25364A]">
                ProvenanceTooltip — {provenance.originLabel} ({fields.length} campos)
              </div>
              <div className="font-mono text-[11px] text-[#52657A]">
                ID: {provenance.id} · Estado: {provenance.epistemicState} · Status: {provenance.operationalStatus}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setPinned(false);
                triggerRef.current?.focus();
              }}
              aria-label="Fechar painel de proveniência"
              className="border border-[#D3DEE8] bg-[#F7FAFC] p-1.5 text-[#25364A] hover:bg-[#E7EDF2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-3 flex items-start gap-2 border border-[#D3DEE8] bg-[#FFF0D3] p-2.5 text-[#25364A]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#25364A]" aria-hidden="true" />
            <p className="text-xs font-medium leading-snug">{provenance.susDisclaimer}</p>
          </div>

          <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
            {fields.map((field) => (
              <div key={field.key} className="border-b border-[#E7EDF2] pb-1.5">
                <dt className="font-semibold text-[#245784]">{field.label}</dt>
                <dd className="break-words text-[#25364A]">{field.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </span>
  );
};
