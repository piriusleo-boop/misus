/**
 * MISUS — FormulaExplainer (§14.1 Mandatory Complete Notation Explanation)
 * Every mathematical formula shown in MISUS explains every symbol, unit, domain,
 * calculation step, error bound, and methodological limitation.
 */
import React from 'react';
import type { FormulaExplanation } from '../../shared/contracts/misus.ts';

interface FormulaExplainerProps {
  formula: FormulaExplanation;
}

export const FormulaExplainer: React.FC<FormulaExplainerProps> = ({ formula }) => {
  return (
    <div className="min-w-0 border border-[#D3DEE8] bg-[#FFFFFF] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7EDF2] pb-2">
        <div className="min-w-0">
          <span className="font-mono text-xs text-[#245784]">{formula.formulaId}</span>
          <h4 className="font-display text-sm font-semibold text-[#25364A]">{formula.name}</h4>
        </div>
        <span className="font-mono text-xs text-[#52657A]">{formula.sourceRef}</span>
      </div>

      <div className="my-3 max-w-full overflow-x-auto border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs text-[#25364A]">
        {formula.expression}
      </div>

      <div className="mb-3 min-w-0">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#52657A]">
          Notação, símbolos, unidades e domínios
        </div>
        <div className="max-w-full overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                <th className="px-2 py-1.5 font-semibold">Símbolo</th>
                <th className="px-2 py-1.5 font-semibold">Significado</th>
                <th className="px-2 py-1.5 font-semibold">Unidade</th>
                <th className="px-2 py-1.5 font-semibold">Domínio</th>
                <th className="px-2 py-1.5 font-semibold">Valor aplicado</th>
              </tr>
            </thead>
            <tbody>
              {formula.symbols.map((s) => (
                <tr key={s.symbol} className="border-b border-[#E7EDF2]">
                  <td className="px-2 py-1.5 font-mono font-semibold text-[#245784]">{s.symbol}</td>
                  <td className="px-2 py-1.5">{s.meaning}</td>
                  <td className="px-2 py-1.5 font-mono text-[#52657A]">{s.unit}</td>
                  <td className="px-2 py-1.5 font-mono text-[#52657A]">{s.domain}</td>
                  <td className="px-2 py-1.5 font-mono tabular-nums">{s.valueUsed ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-2.5 text-xs">
          <div className="mb-1 font-semibold text-[#25364A]">Memória passo a passo</div>
          <ol className="list-decimal space-y-1 pl-4 text-[#25364A]">
            {formula.steps.map((st, idx) => (
              <li key={idx}>{st}</li>
            ))}
          </ol>
        </div>
        <div className="space-y-2 border border-[#E7EDF2] bg-[#F7FAFC] p-2.5 text-xs">
          <div>
            <span className="font-semibold text-[#245784]">Resultado: </span>
            <span className="font-mono font-semibold tabular-nums text-[#25364A]">
              {formula.resultFormatted}
            </span>
          </div>
          <div>
            <span className="font-semibold text-[#245784]">Cota de erro / precisão: </span>
            <span>{formula.errorBound}</span>
          </div>
          <div>
            <span className="font-semibold text-[#245784]">Limitações: </span>
            <span>{formula.limitations.join(' ')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
