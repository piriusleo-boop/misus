/**
 * MISUS — Self-Instructional ContextualGuide & Clean Accessible SVG Bar Chart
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
    <section className="mb-5 border border-[#D3DEE8] bg-[#FFFFFF]">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#F7FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784]"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2 text-xs font-medium text-[#245784]">
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 leading-snug">
            <span className="font-semibold">Guia autoinstrucional — {title}</span>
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
          <p className="mb-2 font-medium">{purpose}</p>
          <ol className="list-decimal space-y-1 pl-4 text-[#25364A]">
            {howToUse.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {expectedOutput && (
            <p className="mt-2 text-[#52657A]">
              <strong className="text-[#25364A]">Resultado esperado:</strong> {expectedOutput}
            </p>
          )}
          {caution && (
            <div className="mt-2.5 border border-[#D3DEE8] bg-[#FFF0D3] px-3 py-1.5 font-medium text-[#25364A]">
              Regra SATYA: {caution}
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
    className="border border-[#D3DEE8] bg-[#F7FAFC] p-5 text-xs text-[#25364A]"
  >
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="max-w-3xl space-y-1">
        <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#25364A]">
          <Info className="h-4 w-4 shrink-0 text-[#245784]" aria-hidden="true" />
          <span>{title}</span>
        </div>
        <p className="leading-relaxed text-[#52657A]">{description}</p>
        {reason && (
          <p className="font-mono text-[11px] text-[#245784]">
            Estado declarado: {reason}
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 whitespace-nowrap border border-[#245784] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#245784] transition-colors hover:bg-[#DCEBFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#245784]"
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
    <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h4 className="font-display text-sm font-semibold text-[#25364A]">{title}</h4>
          <p className="text-xs text-[#52657A]">Unidade: {unit}</p>
        </div>
        <span className="border border-[#D3DEE8] bg-[#FFF0D3] px-2 py-0.5 font-mono text-[11px] font-medium text-[#25364A]">
          {originNotice}
        </span>
      </div>
      <div className="space-y-2.5" role="img" aria-label={`${title} (${originNotice})`}>
        {data.map((item) => {
          const widthPct = Math.min(100, Math.max(4, (Math.abs(item.value) / maxAbs) * 100));
          const barBg =
            item.highlight === 'VETO'
              ? '#D97706'
              : item.highlight === 'OK'
                ? '#245784'
                : '#6B8CAE';
          return (
            <div key={item.label} className="grid grid-cols-12 items-center gap-2 text-xs">
              <div className="col-span-4 truncate font-medium text-[#25364A]" title={item.label}>
                {item.label}
              </div>
              <div className="col-span-6 h-5 border border-[#E7EDF2] bg-[#F7FAFC]">
                <div
                  className="h-full transition-all"
                  style={{ width: `${widthPct}%`, backgroundColor: barBg }}
                />
              </div>
              <div className="col-span-2 text-right font-mono font-semibold tabular-nums text-[#25364A]">
                {item.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
