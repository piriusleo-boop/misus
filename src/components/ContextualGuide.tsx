/**
 * MISUS — Guia Contextual, Estado Vazio Honesto e Gráfico Comparativo Acessível
 */
import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, Info } from 'lucide-react';

interface ContextualGuideProps {
  title: string;
  purpose: string;
  howToUse: string[];
  caution?: string;
  expectedOutput?: string;
}

export const ContextualGuide: React.FC<ContextualGuideProps> = ({
  title,
  purpose,
  howToUse,
  caution,
  expectedOutput,
}) => {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="mb-5 rounded-sm border border-[#D3DEE8] bg-[#FFFFFF]">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#F7FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784]"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2 text-xs font-medium text-[#1D4E7A]">
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 leading-snug">
            <span className="font-semibold">Como usar esta seção — {title}</span>
            <span className="hidden text-[#52657A] md:inline"> · {purpose}</span>
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-[#52657A]" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-[#52657A]" />
        )}
      </button>
      {expanded && (
        <div className="border-t border-[#E7EDF2] bg-[#F7FAFC] px-4 py-3 text-xs text-[#25364A]">
          <p className="mb-2 font-medium leading-relaxed">{purpose}</p>
          <ol className="list-decimal space-y-1 pl-4 leading-relaxed text-[#25364A]">
            {howToUse.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {expectedOutput && (
            <p className="mt-2.5 text-[#4F647A]">
              <strong className="text-[#1E2F42]">O que você verá aqui:</strong> {expectedOutput}
            </p>
          )}
          {caution && (
            <div className="mt-2.5 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-3 py-2 font-medium text-[#5C3A00]">
              Importante observar: {caution}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

interface HonestEmptyStateProps {
  title: string;
  description: string;
  reason?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const HonestEmptyState: React.FC<HonestEmptyStateProps> = ({
  title,
  description,
  reason,
  actionLabel,
  onAction,
}) => (
  <div
    data-testid="honest-empty-state"
    className="rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-5 text-xs text-[#25364A]"
  >
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-3xl space-y-1.5">
        <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#1E2F42]">
          <Info className="h-4 w-4 shrink-0 text-[#1D4E7A]" aria-hidden="true" />
          <span>{title}</span>
        </div>
        <p className="leading-relaxed text-[#4F647A]">{description}</p>
        {reason && (
          <p className="text-xs font-medium text-[#1D4E7A]">
            {reason}
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 whitespace-nowrap rounded-sm border border-[#1D4E7A] bg-[#1D4E7A] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#163D61] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  </div>
);

interface BarDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  highlight?: 'OK' | 'VETO' | 'NEUTRAL';
}

interface InstitutionalBarChartProps {
  title: string;
  unit: string;
  data: BarDatum[];
  originNotice: string;
}

export const InstitutionalBarChart: React.FC<InstitutionalBarChartProps> = ({
  title,
  unit,
  data,
  originNotice,
}) => {
  if (data.length === 0) return null;
  const maxAbs = Math.max(1, ...data.map((d) => Math.abs(d.value)));

  return (
    <div className="rounded-sm border border-[#D3DEE8] bg-[#FFFFFF] p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EDF2F7] pb-2.5">
        <div>
          <h4 className="font-display text-sm font-semibold text-[#1E2F42]">{title}</h4>
          <p className="text-xs text-[#52657A]">Unidade de medida: {unit}</p>
        </div>
        <span className="text-xs font-medium text-[#5C3A00]">
          {originNotice}
        </span>
      </div>
      <div className="space-y-2.5" role="img" aria-label={`${title} (${originNotice})`}>
        {data.map((item) => {
          const widthPct = Math.min(100, Math.max(4, (Math.abs(item.value) / maxAbs) * 100));
          const barBg =
            item.highlight === 'VETO'
              ? '#C26A0A'
              : item.highlight === 'OK'
                ? '#1D4E7A'
                : '#5B82A6';
          return (
            <div key={item.label} className="grid grid-cols-12 items-center gap-2 text-xs">
              <div className="col-span-4 truncate font-medium text-[#1E2F42]" title={item.label}>
                {item.label}
              </div>
              <div className="col-span-6 h-5 overflow-hidden rounded-xs border border-[#E7EDF2] bg-[#F7FAFC]">
                <div
                  className="h-full transition-all"
                  style={{ width: `${widthPct}%`, backgroundColor: barBg }}
                />
              </div>
              <div className="col-span-2 text-right font-semibold tabular-nums text-[#1E2F42]">
                {item.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
