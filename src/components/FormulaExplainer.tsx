/**
 * MISUS — Explicação Didática de Cálculos (§13)
 * Apresenta o que foi calculado, como o cálculo funciona, os valores utilizados,
 * o passo a passo, o resultado e as limitações em português claro.
 */
import React from 'react';
import type { FormulaExplanation } from '../../shared/contracts/misus.ts';
import { cleanInternalCodes } from '../lib/naturalLanguage.ts';

interface FormulaExplainerProps {
  formula: FormulaExplanation;
}

export const FormulaExplainer: React.FC<FormulaExplainerProps> = ({ formula }) => {
  return (
    <div className="min-w-0 rounded-sm border border-[#D3DEE8] bg-[#FFFFFF] p-4">
      <div className="border-b border-[#E7EDF2] pb-2.5">
        <h4 className="font-display text-sm font-semibold text-[#1E2F42]">
          {cleanInternalCodes(formula.name)}
        </h4>
        <p className="mt-0.5 text-xs text-[#52657A]">
          Entenda o que foi calculado, quais informações entraram na conta e o que o resultado significa.
        </p>
      </div>

      <div className="my-3 rounded-sm border border-[#E3ECF3] bg-[#F7FAFC] px-3.5 py-2.5">
        <div className="mb-1 text-xs font-semibold text-[#1D4E7A]">Como o cálculo funciona</div>
        <div className="max-w-full overflow-x-auto font-mono text-xs text-[#25364A]">
          {formula.expression}
        </div>
      </div>

      <div className="mb-3 min-w-0">
        <div className="mb-1.5 text-xs font-semibold text-[#1E2F42]">
          Valores utilizados no cálculo
        </div>
        <div className="max-w-full overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#4F647A]">
                <th className="px-2.5 py-1.5 font-semibold">Informação</th>
                <th className="px-2.5 py-1.5 font-semibold">Símbolo na conta</th>
                <th className="px-2.5 py-1.5 font-semibold">Unidade</th>
                <th className="px-2.5 py-1.5 font-semibold">Valor utilizado</th>
              </tr>
            </thead>
            <tbody>
              {formula.symbols.map((s) => (
                <tr key={s.symbol} className="border-b border-[#EDF2F7]">
                  <td className="px-2.5 py-1.5 text-[#1E2F42]">{cleanInternalCodes(s.meaning)}</td>
                  <td className="px-2.5 py-1.5 font-mono text-[#1D4E7A]">{s.symbol}</td>
                  <td className="px-2.5 py-1.5 text-[#52657A]">{s.unit}</td>
                  <td className="px-2.5 py-1.5 font-medium tabular-nums text-[#1E2F42]">
                    {s.valueUsed ?? 'Não informado'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
          <div className="mb-1.5 font-semibold text-[#1E2F42]">Passo a passo</div>
          <ol className="list-decimal space-y-1 pl-4 leading-relaxed text-[#25364A]">
            {formula.steps.map((st, idx) => (
              <li key={idx}>{cleanInternalCodes(st)}</li>
            ))}
          </ol>
        </div>
        <div className="space-y-2 rounded-sm border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
          <div>
            <span className="font-semibold text-[#1D4E7A]">Resultado obtido: </span>
            <span className="font-semibold tabular-nums text-[#1E2F42]">
              {cleanInternalCodes(formula.resultFormatted)}
            </span>
          </div>
          <div>
            <span className="font-semibold text-[#1D4E7A]">Precisão do cálculo: </span>
            <span className="text-[#25364A]">{cleanInternalCodes(formula.errorBound)}</span>
          </div>
          <div>
            <span className="font-semibold text-[#1D4E7A]">Limitações importantes: </span>
            <span className="text-[#25364A]">
              {formula.limitations.map((l) => cleanInternalCodes(l)).join(' ')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
