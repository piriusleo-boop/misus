/**
 * MISUS — Matrix, Profiles, Metamatrix, Crossings & Scenarios Pages (6–10):
 * 6. Matrizes MI01–MI20 (All 20 individual interactive matrix workspaces)
 * 7. Perfis MIS-01–MIS-16 (All 16 specialty profiles linked to MI matrices)
 * 8. Metamatriz (Interactive 20×20 visual directed grid K, non-symmetric, diagonal != I, Hyperedges H, Routes R-A..R-T)
 * 9. Cruzamentos (Relational join N:N check + directed contract executor)
 * 10. Cenários (Plans A–G, Ω0 stress test, non-compensatory vetos, Pareto frontier)
 */
import React, { useEffect, useState } from 'react';
import { CheckCircle2, GitMerge, Grid3X3, Play, ShieldAlert } from 'lucide-react';
import type { AnalysisTaskRecord, ScenarioEvaluationResult } from '../../shared/contracts/misus.ts';
import {
  HYPEREDGES_H,
  INTERFACE_CONTRACTS_K,
  MATRICES_MI,
  PROFILES_MIS,
  ROUTES_METAMATRIX,
} from '../../shared/registry/catalogs.ts';
import { ContextualGuide, HonestEmptyState, InstitutionalBarChart } from '../components/ContextualGuide.tsx';
import { ProvenanceTooltip } from '../components/ProvenanceTooltip.tsx';
import { misusApi } from '../lib/api.ts';

/* ========================= 6. MATRIZES MI01–MI20 ========================= */
export const MatrizesPage: React.FC<{
  latestTask: AnalysisTaskRecord | null;
  initialMatrixId?: string;
}> = ({ latestTask, initialMatrixId = 'MI01' }) => {
  const [selectedId, setSelectedId] = useState(initialMatrixId);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    setSelectedId(initialMatrixId);
  }, [initialMatrixId]);

  const spec = MATRICES_MI.find((m) => m.id === selectedId) ?? MATRICES_MI[0];
  const cellsForMatrix = (latestTask?.cells ?? []).filter(
    (c) =>
      c.matrix_id === spec.id &&
      (!filterText.trim() ||
        `${c.variable_name} ${c.territory} ${c.stratum}`.toLowerCase().includes(filterText.toLowerCase())),
  );
  const outgoing = INTERFACE_CONTRACTS_K.filter((k) => k.from === spec.id);
  const incoming = INTERFACE_CONTRACTS_K.filter((k) => k.to === spec.id);

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="20 Matrizes Institucionais (MI01–MI20)"
        purpose="Cada matriz institucional possui grão próprio, colunas mínimas, pergunta central, dependências dirigidas e bloqueadores específicos. MI01 e MI20 atuam transversalmente."
        howToUse={[
          'Selecione qualquer matriz de MI01 a MI20 no seletor superior.',
          'Inspecione o grão, as colunas mínimas, os métodos vinculados, os bloqueadores SATYA e as células populadas pela última análise.',
          'Verifique a proveniência obrigatória clicando nos marcadores da tabela.',
        ]}
        caution="Nunca fundir custo econômico (MI13), autorização orçamentária (MI14) e fluxo de caixa (MI15) — AX09."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#52657A]">
          Seletor das 20 Matrizes Institucionais (MI01 e MI20 transversais)
        </div>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 md:grid-cols-10">
          {MATRICES_MI.map((m) => {
            const active = m.id === selectedId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                title={`${m.id} — ${m.name}`}
                className={`border px-2 py-1.5 text-center font-mono text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#245784] bg-[#245784] text-white'
                    : m.transversal
                      ? 'border-[#D3DEE8] bg-[#EDE8F7] text-[#25364A] hover:border-[#245784]'
                      : 'border-[#D3DEE8] bg-[#F7FAFC] text-[#25364A] hover:bg-[#DCEBFA]'
                }`}
              >
                {m.id}
              </button>
            );
          })}
        </div>
      </section>

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7EDF2] pb-3">
          <div>
            <div className="font-mono text-xs text-[#245784]">
              {spec.id} {spec.transversal ? '· MATRIZ TRANSVERSAL' : ''} · Perfis: {spec.profiles.join(', ')}
            </div>
            <h2 className="font-display text-xl font-bold text-[#25364A]">
              {spec.id} — {spec.name}
            </h2>
            <p className="mt-1 text-sm text-[#52657A]">{spec.centralQuestion}</p>
          </div>
          <div className="border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 text-xs">
            <span className="font-semibold text-[#245784]">Grão obrigatório:</span>{' '}
            <span className="font-mono">{spec.grain}</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
            <div className="mb-1 font-semibold text-[#25364A]">Função institucional & Colunas mínimas</div>
            <p className="mb-2 text-[#52657A]">{spec.functionSummary}</p>
            <div className="font-mono text-[11px] text-[#245784]">
              Colunas: {spec.minimumColumns.join(' · ')}
            </div>
          </div>

          <div className="border border-[#E7EDF2] bg-[#F7FAFC] p-3 text-xs">
            <div className="mb-1 font-semibold text-[#25364A]">Guia passo a passo da matriz</div>
            <ol className="list-decimal space-y-1 pl-4 text-[#25364A]">
              {spec.guideSteps.map((g, idx) => (
                <li key={idx}>{g}</li>
              ))}
            </ol>
          </div>

          <div className="border border-[#D3DEE8] bg-[#FFF0D3] p-3 text-xs">
            <div className="mb-1 font-semibold text-[#25364A]">Bloqueadores e Vetos SATYA</div>
            <ul className="list-disc space-y-1 pl-4 text-[#25364A]">
              {spec.blockers.map((b, idx) => (
                <li key={idx}>{b}</li>
              ))}
            </ul>
            <div className="mt-2 font-mono text-[11px] text-[#245784]">
              Métodos: {spec.methods.join(' · ')}
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#25364A]">
              Células Instanciadas em {spec.id} ({cellsForMatrix.length})
            </h3>
            <input
              type="text"
              placeholder="Filtrar variável ou estrato..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="border border-[#D3DEE8] bg-[#F7FAFC] px-2.5 py-1 text-xs"
            />
          </div>
          {cellsForMatrix.length === 0 ? (
            <HonestEmptyState
              title={`Nenhuma célula instanciada em ${spec.id}`}
              description={
                latestTask
                  ? latestTask.mode === 'REAL' && latestTask.cells.length === 0
                    ? `A última análise (${latestTask.taskId}) rodou em modo REAL estrito e bloqueou fallback sintético por ausência de dados primários (NC05).`
                    : `A última análise (${latestTask.taskId}) não populou ${spec.id} por estar fora do escopo seletivo (NC20) ou do filtro atual.`
                  : 'Nenhuma análise foi executada ainda nesta sessão. Os metadados estruturais e bloqueadores acima permanecem disponíveis para inspeção.'
              }
              reason={
                latestTask
                  ? `Tarefa=${latestTask.taskId} · Modo=${latestTask.mode} · 0 células correspondentes`
                  : '0 análises executadas · Aguardando comando explícito em Nova análise'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Variável</th>
                    <th className="px-2.5 py-2">Estrato / Território</th>
                    <th className="px-2.5 py-2 text-right">Valor</th>
                    <th className="px-2.5 py-2">Intervalo</th>
                    <th className="px-2.5 py-2">Estado</th>
                    <th className="px-2.5 py-2">Proveniência</th>
                  </tr>
                </thead>
                <tbody>
                  {cellsForMatrix.map((c) => (
                    <tr key={c.cell_id} className="border-b border-[#E7EDF2]">
                      <td className="px-2.5 py-2 font-medium text-[#25364A]">{c.variable_name}</td>
                      <td className="px-2.5 py-2 text-[#52657A]">{c.stratum} · {c.territory}</td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                        {c.value ?? '⊥'} {c.unit}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[11px] tabular-nums text-[#52657A]">
                        {c.uncertainty_low != null && c.uncertainty_high != null
                          ? `[${c.uncertainty_low}, ${c.uncertainty_high}]`
                          : '—'}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[11px]">{c.epistemic_state}</td>
                      <td className="px-2.5 py-2">
                        <ProvenanceTooltip provenance={c.provenance} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E7EDF2] pt-4 md:grid-cols-2">
          <div className="text-xs">
            <div className="mb-1.5 font-semibold text-[#25364A]">Contratos Dirigidos de Saída ({spec.id} → destino)</div>
            {outgoing.length === 0 ? (
              <p className="text-[#52657A]">Sem contrato dirigido de saída cadastrado além da transversalidade MI01/MI20.</p>
            ) : (
              <ul className="space-y-1">
                {outgoing.map((k) => (
                  <li key={k.id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-2">
                    <span className="font-mono font-semibold text-[#245784]">{k.from} → {k.to}</span> ({k.route}) · {k.description}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="text-xs">
            <div className="mb-1.5 font-semibold text-[#25364A]">Contratos Dirigidos de Entrada (origem → {spec.id})</div>
            {incoming.length === 0 ? (
              <p className="text-[#52657A]">Sem contrato dirigido de entrada cadastrado além de MI01/MI20.</p>
            ) : (
              <ul className="space-y-1">
                {incoming.map((k) => (
                  <li key={k.id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-2">
                    <span className="font-mono font-semibold text-[#245784]">{k.from} → {k.to}</span> ({k.route}) · {k.description}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

/* ========================= 7. PERFIS MIS-01–MIS-16 ========================= */
export const PerfisPage: React.FC<{ onOpenMatrix: (matrixId: string) => void }> = ({ onOpenMatrix }) => {
  return (
    <div className="space-y-5">
      <ContextualGuide
        title="16 Perfis Especializados (MIS-01 a MIS-16)"
        purpose="Agrupa as 20 matrizes institucionais por especialidade técnica do SUS, preservando grão, saídas e bloqueadores específicos."
        howToUse={[
          'Localize a especialidade desejada (Demográfica, Epidemiológica, Assistencial, Orçamentária, Decisória, etc.).',
          'Clique em qualquer código MI associado para abrir diretamente o espaço de trabalho daquela matriz.',
        ]}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {PROFILES_MIS.map((p) => (
          <div key={p.id} className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
            <div className="flex items-baseline justify-between gap-2 border-b border-[#E7EDF2] pb-2">
              <h3 className="font-display text-sm font-semibold text-[#25364A]">
                <span className="font-mono text-[#245784]">{p.id}</span> · {p.name}
              </h3>
              <div className="flex flex-wrap gap-1">
                {p.matrices.map((mid) => (
                  <button
                    key={mid}
                    type="button"
                    onClick={() => onOpenMatrix(mid)}
                    className="border border-[#D3DEE8] bg-[#DCEBFA] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#25364A] hover:border-[#245784]"
                  >
                    {mid}
                  </button>
                ))}
              </div>
            </div>
            <dl className="mt-2.5 space-y-1.5 text-xs">
              <div>
                <dt className="inline font-semibold text-[#52657A]">Grão: </dt>
                <dd className="inline text-[#25364A]">{p.grain}</dd>
              </div>
              <div>
                <dt className="inline font-semibold text-[#52657A]">Saídas: </dt>
                <dd className="inline text-[#25364A]">{p.outputs}</dd>
              </div>
              <div className="border border-[#E7EDF2] bg-[#FFF0D3] px-2 py-1 text-[#25364A]">
                <strong>Bloqueador:</strong> {p.blockers}
              </div>
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ========================= 8. METAMATRIZ 20x20 ========================= */
export const MetamatrizPage: React.FC = () => {
  const [selectedPair, setSelectedPair] = useState<{ from: string; to: string }>({ from: 'MI14', to: 'MI15' });

  const contractMap = new Map(INTERFACE_CONTRACTS_K.map((c) => [`${c.from}->${c.to}`, c]));
  const activeContract = contractMap.get(`${selectedPair.from}->${selectedPair.to}`) ?? null;
  const reverseContract = contractMap.get(`${selectedPair.to}->${selectedPair.from}`) ?? null;

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Metamatriz Complexa 𝔐(q,σ) — Matriz Dirigida K (20×20) e Hiperarestas H"
        purpose="Visualiza a matriz de contratos dirigidos K entre MI01–MI20. K não é simétrica e sua diagonal representa autotransformações (não identidade trivial)."
        howToUse={[
          'Clique em qualquer célula (linha origem → coluna destino) da grade 20×20 para inspecionar o contrato dirigido.',
          'Compare a direção (i → j) com a reversa (j → i) para verificar a não-simetria estrutural.',
          'Consulte as 5 hiperarestas H (acoplamentos simultâneos de 3+ matrizes) e as 8 rotas R-A..R-T abaixo.',
        ]}
        caution="Total de subconjuntos não vazios em 20 matrizes = 2^20 − 1 = 1.048.575. Apenas cruzamentos com contrato Compat_r válido são autorizados."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#25364A]">
            <Grid3X3 className="h-4 w-4 text-[#245784]" /> Grade Interativa 20×20 — Contratos Dirigidos K(origem → destino)
          </h2>
          <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#52657A]">
            <span>■ Azul (#DCEBFA): Contrato dirigido K</span>
            <span>■ Lavanda (#EDE8F7): Diagonal ≠ I (autotransformação)</span>
            <span>■ Claro (#F7FAFC): Sem aresta direta</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="border-collapse font-mono text-[10px]">
            <thead>
              <tr>
                <th className="border border-[#D3DEE8] bg-[#F7FAFC] px-1.5 py-1 text-left">De \ Para</th>
                {MATRICES_MI.map((col) => (
                  <th key={col.id} className="border border-[#D3DEE8] bg-[#F7FAFC] px-1 py-1 text-center text-[#245784]">
                    {col.id.slice(2)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MATRICES_MI.map((row) => (
                <tr key={row.id}>
                  <th className="border border-[#D3DEE8] bg-[#F7FAFC] px-1.5 py-1 text-left text-[#245784]">
                    {row.id}
                  </th>
                  {MATRICES_MI.map((col) => {
                    const key = `${row.id}->${col.id}`;
                    const c = contractMap.get(key);
                    const isDiag = row.id === col.id;
                    const isSelected = selectedPair.from === row.id && selectedPair.to === col.id;
                    const isTransversal = row.id === 'MI01' || row.id === 'MI20' || col.id === 'MI20';
                    const bg = isSelected
                      ? 'bg-[#245784] text-white'
                      : c
                        ? isDiag
                          ? 'bg-[#EDE8F7] text-[#25364A]'
                          : 'bg-[#DCEBFA] text-[#25364A]'
                        : isTransversal && !isDiag
                          ? 'bg-[#E2F1E7] text-[#52657A]'
                          : 'bg-[#FFFFFF] text-[#D3DEE8]';
                    return (
                      <td key={col.id} className="border border-[#D3DEE8] p-0">
                        <button
                          type="button"
                          onClick={() => setSelectedPair({ from: row.id, to: col.id })}
                          title={`${row.id} → ${col.id}${c ? `: ${c.description}` : ''}`}
                          className={`block h-6 w-7 text-center transition-colors hover:outline hover:outline-1 hover:outline-[#245784] ${bg}`}
                        >
                          {c ? (isDiag ? 'T' : 'K') : isTransversal && !isDiag ? '·' : ''}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 border border-[#D3DEE8] bg-[#F7FAFC] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
            <span className="font-semibold text-[#245784]">
              Inspetor de Célula: {selectedPair.from} → {selectedPair.to}
            </span>
            <span>
              {selectedPair.from === selectedPair.to
                ? 'Diagonal ≠ Identidade'
                : reverseContract
                  ? 'Contrato reverso também existe'
                  : 'Assimetria confirmada (reverso inexistente)'}
            </span>
          </div>
          {activeContract ? (
            <div className="mt-2 space-y-1 text-[#25364A]">
              <p><strong>Operador ({activeContract.operatorType}) · Rota {activeContract.route}:</strong> {activeContract.description}</p>
              <p><strong>Regra Compat_r:</strong> {activeContract.compatibilityRule}</p>
              <p><strong>Justificativa de não-simetria:</strong> {activeContract.nonSymmetricReason}</p>
              <p className="text-[#245784]"><strong>Condição de veto:</strong> {activeContract.vetoCondition}</p>
            </div>
          ) : (
            <p className="mt-2 text-[#52657A]">
              Não há contrato dirigido primário K({selectedPair.from} → {selectedPair.to}). Cruzamento direto sem contrato registrado ou sem passagem por MI01/MI20 é bloqueado.
            </p>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
            Hiperarestas H (Acoplamento Simultâneo de 3+ Matrizes)
          </h3>
          <div className="space-y-2.5 text-xs">
            {HYPEREDGES_H.map((h) => (
              <div key={h.id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-3">
                <div className="font-mono font-semibold text-[#245784]">
                  {h.id} · {h.name} ({h.matrices.join(' ∩ ')})
                </div>
                <p className="mt-1 text-[#25364A]">{h.simultaneityCondition}</p>
                <p className="mt-1 font-medium text-[#52657A]">Veto: {h.vetoRule}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-[#D3DEE8] bg-[#FFFFFF] p-4">
          <h3 className="mb-3 font-display text-sm font-semibold text-[#25364A]">
            Rotas Canônicas da Metamatriz (R-A a R-G e R-T)
          </h3>
          <div className="space-y-2 text-xs">
            {ROUTES_METAMATRIX.map((r) => (
              <div key={r.id} className="border border-[#E7EDF2] bg-[#F7FAFC] p-2.5">
                <div className="font-mono font-semibold text-[#245784]">
                  {r.id} · {r.matrices.join(' → ')}
                </div>
                <p className="mt-0.5 text-[#25364A]">{r.flow}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

/* ========================= 9. CRUZAMENTOS ========================= */
export const CruzamentosPage: React.FC = () => {
  const [fromMatrix, setFromMatrix] = useState('MI14');
  const [toMatrix, setToMatrix] = useState('MI15');
  const [leftKeysStr, setLeftKeysStr] = useState('MUN-001, MUN-002, MUN-003');
  const [rightKeysStr, setRightKeysStr] = useState('MUN-001, MUN-002, MUN-003');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleExecute = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const leftKeys = leftKeysStr.split(',').map((s) => s.trim()).filter(Boolean);
      const rightKeys = rightKeysStr.split(',').map((s) => s.trim()).filter(Boolean);
      const res = await misusApi.executeMetamatrix({ fromMatrix, toMatrix, leftKeys, rightKeys });
      setResult(res);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar cruzamento dirigido.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Executor de Cruzamentos Dirigidos e Validação de Cardinalidade (MP09)"
        purpose="Valida compatibilidade Compat_r(a,b), testa contratos dirigidos K e bloqueia automaticamente explosões cartesianas N:N."
        howToUse={[
          'Escolha a matriz de origem e a matriz de destino.',
          'Informe as chaves da esquerda e da direita (teste chaves repetidas em ambos os lados para acionar o bloqueio N:N).',
          'Clique em Executar cruzamento dirigido.',
        ]}
        expectedOutput="Resultado de compatibilidade Compat_r, verificação de não-simetria K(i→j) e detecção de cardinalidade N:N."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Matriz Origem</label>
            <select
              value={fromMatrix}
              onChange={(e) => setFromMatrix(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs"
            >
              {MATRICES_MI.map((m) => (
                <option key={m.id} value={m.id}>{m.id} — {m.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Matriz Destino</label>
            <select
              value={toMatrix}
              onChange={(e) => setToMatrix(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs"
            >
              {MATRICES_MI.map((m) => (
                <option key={m.id} value={m.id}>{m.id} — {m.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Chaves Origem (separadas por vírgula)</label>
            <input
              type="text"
              value={leftKeysStr}
              onChange={(e) => setLeftKeysStr(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Chaves Destino (separadas por vírgula)</label>
            <input
              type="text"
              value={rightKeysStr}
              onChange={(e) => setRightKeysStr(e.target.value)}
              className="w-full border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={handleExecute}
            className="inline-flex items-center gap-1.5 whitespace-nowrap border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b]"
          >
            <GitMerge className="h-4 w-4" /> {loading ? 'Validando...' : 'Executar cruzamento dirigido'}
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftKeysStr('MUN-001, MUN-001, MUN-002');
              setRightKeysStr('MUN-001, MUN-001, MUN-002');
            }}
            className="whitespace-nowrap border border-[#D3DEE8] bg-[#FFF0D3] px-3 py-2 text-xs font-semibold text-[#25364A]"
          >
            Carregar caso N:N (teste MP09)
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
            {errorMsg}
          </div>
        )}

        {!result ? (
          <div className="mt-4">
            <HonestEmptyState
              title="Nenhum cruzamento executado ainda"
              description="Nenhum par (origem → destino) foi avaliado nesta tela. Clique em 'Executar cruzamento dirigido' ou carregue o caso N:N para testar a função Compat_r e o bloqueio cartesiano."
              reason="Compat_r aguardando execução explícita · Zero chaves padrão injetadas (NC07)"
              actionLabel="Executar cruzamento dirigido"
              onAction={handleExecute}
            />
          </div>
        ) : (
          <pre className="mt-4 overflow-x-auto border border-[#D3DEE8] bg-[#F7FAFC] p-3.5 font-mono text-xs text-[#25364A]">
            {JSON.stringify(result, null, 2)}
          </pre>
        )}
      </section>
    </div>
  );
};

/* ========================= 10. CENÁRIOS (PLANOS A–G) ========================= */
export const CenariosPage: React.FC<{ latestTask: AnalysisTaskRecord | null }> = ({ latestTask }) => {
  const [lambdaThreshold, setLambdaThreshold] = useState(40000);
  const [omega0Only, setOmega0Only] = useState(false);
  const [plans, setPlans] = useState<ScenarioEvaluationResult[]>(latestTask?.scenarios ?? []);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleEvaluate = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await misusApi.evaluateScenarios({
        lambdaThreshold,
        omega0Only,
        dataNature: 'SINTÉTICO',
        seed: 20260401,
        useIsolatedDemoFixture: true,
      });
      setPlans(res.plans);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro na avaliação da carteira de cenários.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <ContextualGuide
        title="Cenários, Carteira de Planos A–G, Ω0 e Vetos Não-Compensatórios"
        purpose="Testa os Planos A–G contra restrições rígidas independentes (AX01–AX12): piso assistencial (AX03), equidade (AX08), capacidade física (AX02/MI08), orçamento (MI14) e fluxo de caixa (MI15)."
        howToUse={[
          'Ajuste o limiar λ (R$/QALY) ou ative o cenário prudencial Ω0 (sem novos recursos).',
          'Clique em Avaliar Carteira A–G (fixture demonstrativa SINTÉTICO isolada) e verifique os vetos AX01–AX12 e a fronteira de Pareto.',
        ]}
        expectedOutput="Tabela de admissibilidade não-compensatória por plano com marcadores de proveniência de 24 campos."
        caution="Regra AX06 (Não compensação): nenhuma economia fiscal, BML positivo ou RCEI favorável pode compensar ruptura de caixa ou desassistência. Fixtures A–G nunca são injetados em modo REAL (NC06)."
      />

      <section className="border border-[#D3DEE8] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Limiar de referência λ (R$/QALY)</label>
              <input
                type="number"
                value={lambdaThreshold}
                onChange={(e) => setLambdaThreshold(Number(e.target.value) || 40000)}
                className="w-36 border border-[#D3DEE8] bg-[#F7FAFC] px-3 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
            <label className="inline-flex items-center gap-2 pb-1.5 text-xs font-medium text-[#25364A]">
              <input
                type="checkbox"
                checked={omega0Only}
                onChange={(e) => setOmega0Only(e.target.checked)}
                className="h-4 w-4 accent-[#245784]"
              />
              Cenário prudencial Ω0 (AX01 — bloquear planos que exigem novos recursos)
            </label>
          </div>
          <button
            type="button"
            onClick={handleEvaluate}
            disabled={loading}
            className="inline-flex items-center gap-1.5 whitespace-nowrap border border-[#245784] bg-[#245784] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c466b]"
          >
            <Play className="h-4 w-4" /> {loading ? 'Avaliando...' : 'Avaliar Carteira A–G (Simulação)'}
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 border border-[#D97706] bg-[#FFF0D3] p-3 text-xs font-medium text-[#9A3412]">
            {errorMsg}
          </div>
        )}

        {plans.length === 0 ? (
          <div className="mt-4">
            <HonestEmptyState
              title="Nenhuma carteira de cenários avaliada"
              description="Os Planos demonstrativos A–G permanecem isolados (NC06) e nunca são carregados silenciosamente em análises reais. Clique acima para executar explicitamente a simulação SINTÉTICO da carteira A–G."
              reason="Fixture demonstrativo isolado · 0 planos avaliados automaticamente"
              actionLabel="Avaliar Carteira A–G (Simulação)"
              onAction={handleEvaluate}
            />
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D3DEE8] bg-[#F7FAFC] text-[#52657A]">
                    <th className="px-2.5 py-2">Plano</th>
                    <th className="px-2.5 py-2">Admissibilidade</th>
                    <th className="px-2.5 py-2 text-right">Piso MI10</th>
                    <th className="px-2.5 py-2 text-right">Capac. MI08</th>
                    <th className="px-2.5 py-2 text-right">Orçam. MI14</th>
                    <th className="px-2.5 py-2 text-right">Caixa MI15</th>
                    <th className="px-2.5 py-2 text-right">BML (R$)</th>
                    <th className="px-2.5 py-2">Proveniência</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((p) => (
                    <tr key={p.planId} className="border-b border-[#E7EDF2]">
                      <td className="px-2.5 py-2">
                        <div className="font-semibold text-[#25364A]">{p.name}</div>
                        {p.vetos.length > 0 && (
                          <div className="mt-1 space-y-0.5 text-[11px] text-[#92400E]">
                            {p.vetos.map((v, i) => (
                              <div key={i} className="flex items-start gap-1">
                                <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                                <span>{v}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11px] font-semibold">
                        {p.admissible ? (
                          <span className="inline-flex items-center gap-1 text-[#166534]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {p.paretoEfficient ? 'ADMISSÍVEL · PARETO' : 'ADMISSÍVEL'}
                          </span>
                        ) : (
                          <span className="text-[#9A3412]">✖ VETADO (FAIL)</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{p.metrics.careFloorDelta}%</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{p.metrics.capacityHoursMargin} h</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {p.metrics.budgetBalance >= 0 ? `+${p.metrics.budgetBalance}` : p.metrics.budgetBalance}
                      </td>
                      <td className={`px-2.5 py-2 text-right font-mono font-semibold tabular-nums ${p.metrics.cashFlowMin < 0 ? 'bg-[#FFF0D3] text-[#9A3412]' : ''}`}>
                        {p.metrics.cashFlowMin >= 0 ? `+${p.metrics.cashFlowMin}` : p.metrics.cashFlowMin}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {p.metrics.nmb?.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-2.5 py-2">
                        <ProvenanceTooltip provenance={p.provenance} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <InstitutionalBarChart
              title="Comparativo de Fluxo de Caixa Mínimo (MI15) por Plano"
              unit="R$ milhões (negativo aciona veto imediato)"
              originNotice={plans[0].provenance.originLabel}
              data={plans.map((p) => ({
                label: `Plano ${p.planId}`,
                value: p.metrics.cashFlowMin,
                highlight: p.admissible ? 'OK' : 'VETO',
              }))}
            />
          </div>
        )}
      </section>
    </div>
  );
};
