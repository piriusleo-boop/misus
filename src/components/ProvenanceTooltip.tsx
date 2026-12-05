/**
 * MISUS — Mandatory Accessible ProvenanceTooltip (§17)
 * Accessible via hover, click, keyboard focus (Enter/Space/Escape), and touch.
 * Never relies solely on color: uses explicit text prefixes and geometric symbols.
 * Displays all 20 required provenance fields plus the mandatory SUS disclaimer.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { Info, ShieldAlert, X } from 'lucide-react';
import type { DataNature, ProvenanceRecord } from '../../shared/contracts/misus.ts';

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
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const rows: Array<[string, string]> = [
    ['1. Origem / Natureza', `${provenance.origin} (${provenance.originLabel})`],
    ['2. Motivo de não ser dado real', provenance.whyNotReal],
    ['3. Fonte real tentada', provenance.realSourceAttempted],
    ['4. Status do acesso real', provenance.realAccessStatus],
    ['5. Timestamp do acesso real', provenance.realAccessTimestamp],
    ['6. Método de geração / imputação', provenance.generationOrImputationMethod],
    ['7. Referência metodológica', provenance.methodReference],
    ['8. Parâmetros e semente (seed)', provenance.parametersAndSeed],
    ['9. Premissas do modelo', provenance.modelAssumptions],
    ['10. Mecanismo de ausência', provenance.missingnessMechanism],
    ['11. Incerteza e intervalo', provenance.uncertaintyAndInterval],
    ['12. Proporção imputada (%)', `${provenance.imputationRatioPct}%`],
    ['13. Proporção sintética (%)', `${provenance.syntheticRatioPct}%`],
    ['14. Resumo de sensibilidade', provenance.sensitivitySummary],
    ['15. Estado epistêmico', provenance.epistemicState],
    ['16. Status operacional', provenance.operationalStatus],
    ['17. Versão e timestamp', provenance.versionAndTimestamp],
    ['18. Linhagem (pipeline)', provenance.lineagePath.join(' → ')],
    ['19. Usos permitidos', provenance.allowedUses.join('; ')],
    ['20. Usos proibidos', provenance.prohibitedUses.join('; ')],
  ];

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => !pinned && setOpen(true)}
      onMouseLeave={() => !pinned && setOpen(false)}
    >
      <button
        ref={triggerRef}
        type="button"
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
        className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-xs font-medium transition-colors hover:border-[#245784] focus:outline-none focus:ring-2 focus:ring-[#245784] ${style.bg}`}
        title="Clique ou pressione Enter para inspecionar os 20 campos obrigatórios de proveniência"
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
          aria-label="ProvenanceTooltip — Metadados obrigatórios de proveniência"
          className="fixed inset-x-4 top-10 z-50 mx-auto max-h-[86vh] w-auto max-w-2xl overflow-y-auto border border-[#D3DEE8] bg-[#FFFFFF] p-4 text-left text-xs text-[#25364A] shadow-lg sm:inset-x-auto sm:right-6"
        >
          <div className="mb-3 flex items-start justify-between gap-3 border-b border-[#D3DEE8] pb-2">
            <div>
              <div className="font-display text-sm font-semibold text-[#25364A]">
                ProvenanceTooltip — {provenance.originLabel}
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
              }}
              aria-label="Fechar painel de proveniência"
              className="border border-[#D3DEE8] bg-[#F7FAFC] p-1 text-[#25364A] hover:bg-[#E7EDF2]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-3 flex items-start gap-2 border border-[#D3DEE8] bg-[#FFF0D3] p-2.5 text-[#25364A]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#25364A]" aria-hidden="true" />
            <p className="text-xs font-medium leading-snug">{provenance.susDisclaimer}</p>
          </div>

          <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
            {rows.map(([label, val]) => (
              <div key={label} className="border-b border-[#E7EDF2] pb-1">
                <dt className="font-semibold text-[#245784]">{label}</dt>
                <dd className="break-words text-[#25364A]">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </span>
  );
};
