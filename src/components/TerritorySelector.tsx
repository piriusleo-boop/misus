/**
 * MISUS — Seletor Acessível de Territórios do Brasil (§05.2, D01)
 *
 * - Zero seleção automática silenciosa de Brasil ou do 1º item da lista (D01).
 * - Controle de concorrência com contador de sequência (listSequence) para descartar respostas antigas.
 * - Suporte a País, Grandes Regiões, Estados (UF), Distrito Federal, Macrorregiões e Regiões de Saúde (CIR),
 *   Regiões Intermediárias/Imediatas, Municípios e Estabelecimentos de Saúde (CNES).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Globe, MapPin, RefreshCw, Search } from 'lucide-react';
import type { Territory, TerritoryType } from '../../shared/contracts/misus.ts';
import { misusApi } from '../lib/api.ts';
import { formatTerritoryTypeHuman, sanitizeUserError } from '../lib/naturalLanguage.ts';

interface TerritorySelectorProps {
  selected: Territory | null;
  onSelect: (territory: Territory) => void;
  idPrefix?: string;
}

const TYPE_OPTIONS: Array<{ value: TerritoryType | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Todos os níveis territoriais' },
  { value: 'BRASIL', label: 'Brasil (Nacional)' },
  { value: 'GRANDE_REGIAO', label: 'Grandes Regiões' },
  { value: 'UF', label: 'Estados (UF)' },
  { value: 'DISTRITO_FEDERAL', label: 'Distrito Federal' },
  { value: 'MACRORREGIAO_SAUDE', label: 'Macrorregiões de Saúde' },
  { value: 'REGIAO_SAUDE', label: 'Regiões de Saúde (CIR)' },
  { value: 'REGIAO_INTERMEDIARIA', label: 'Regiões Intermediárias' },
  { value: 'REGIAO_IMEDIATA', label: 'Regiões Imediatas' },
  { value: 'MUNICIPIO', label: 'Municípios' },
  { value: 'ESTABELECIMENTO', label: 'Estabelecimentos de Saúde (CNES)' },
];

export const TerritorySelector: React.FC<TerritorySelectorProps> = ({
  selected,
  onSelect,
  idPrefix = 'territory',
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TerritoryType | 'ALL'>('ALL');
  const [options, setOptions] = useState<Territory[]>([]);
  const [stats, setStats] = useState<{
    totalTerritories: number;
    fullNationalMunicipalitiesLoaded: boolean;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const listSequence = useRef(0);

  const loadLocalCatalog = async (q: string, tp: TerritoryType | 'ALL') => {
    const seq = ++listSequence.current;
    setLoadingList(true);
    try {
      const res = await misusApi.getTerritories({ q: q.trim() || undefined, type: tp, limit: 80 });
      if (seq !== listSequence.current) return;
      setOptions(res.territories);
      setStats({
        totalTerritories: res.stats.totalTerritories,
        fullNationalMunicipalitiesLoaded: res.stats.fullNationalMunicipalitiesLoaded,
      });
    } catch {
      // mantém a lista local atual
    } finally {
      if (seq === listSequence.current) {
        setLoadingList(false);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLocalCatalog(query, typeFilter);
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, typeFilter]);

  const handleSyncCatalog = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await misusApi.syncTerritories({ territoryId: 'BR', forceRefresh: true });
      await loadLocalCatalog(query, typeFilter);
      const liveOk = res.syncReport.datasets_synced_live > 0;
      setSyncMsg(
        liveOk
          ? 'Lista oficial de municípios e regiões de saúde atualizada com sucesso.'
          : 'Não foi possível consultar a lista externa agora. Permanecem disponíveis os recortes do catálogo local verificado.',
      );
    } catch (err: unknown) {
      setSyncMsg(
        sanitizeUserError(
          err,
          'Não foi possível atualizar a lista completa de municípios no momento.',
        ),
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-search`} className="flex items-center gap-1.5 text-xs font-semibold text-[#1E2F42]">
          <MapPin className="h-3.5 w-3.5 text-[#1D4E7A]" />
          2. Qual território deseja conhecer? (seleção obrigatória)
        </label>
        <button
          type="button"
          onClick={handleSyncCatalog}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#1D4E7A] transition-colors hover:bg-[#E8F2FC] disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Carregando municípios...' : 'Carregar todos os municípios'}
        </button>
      </div>

      {selected ? (
        <div
          data-testid={`${idPrefix}-selected-banner`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#9EC0DE] bg-[#E8F2FC] px-3 py-2 text-xs"
        >
          <div className="min-w-0">
            <span className="font-semibold text-[#1E2F42]">{selected.name}</span>
            <span className="ml-2 text-[11px] text-[#4F647A]">
              (Código oficial: {selected.official_code} · {selected.scheme})
            </span>
          </div>
          <span className="text-xs font-medium text-[#1D4E7A]">
            {formatTerritoryTypeHuman(selected.type, selected.uf_sigla ?? undefined)}
          </span>
        </div>
      ) : (
        <div
          data-testid={`${idPrefix}-empty-banner`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#E6C98B] bg-[#FFF8E6] px-3 py-2 text-xs text-[#5C3A00]"
        >
          <span>Nenhum território selecionado. Escolha um território na lista abaixo antes de executar.</span>
          {options.some((t) => t.territory_id === 'BR') && (
            <button
              type="button"
              onClick={() => {
                const br = options.find((t) => t.territory_id === 'BR');
                if (br) onSelect(br);
              }}
              className="rounded-sm border border-[#C9A24B] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-semibold text-[#5C3A00] hover:bg-[#FCEFC7]"
            >
              Selecionar Brasil (Nacional)
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <label htmlFor={`${idPrefix}-type`} className="sr-only">
            Tipo de território
          </label>
          <select
            id={`${idPrefix}-type`}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TerritoryType | 'ALL')}
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1E2F42]"
          >
            {TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="relative sm:col-span-7">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#52657A]" />
          <input
            id={`${idPrefix}-search`}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Digite o nome, sigla UF, código IBGE ou CNES (ex.: São Paulo, 3550308, Recife)..."
            className="w-full rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] py-1.5 pl-8 pr-2.5 text-xs text-[#1E2F42]"
          />
        </div>
      </div>

      <div
        role="listbox"
        aria-label="Lista de territórios do Brasil"
        className="max-h-40 overflow-y-auto rounded-sm border border-[#CBD8E4] bg-[#FFFFFF]"
      >
        {loadingList && options.length === 0 ? (
          <div className="p-3 text-xs text-[#52657A]">Carregando territórios disponíveis...</div>
        ) : options.length === 0 ? (
          <div className="p-3 text-xs text-[#52657A]">
            Nenhum território encontrado para &ldquo;{query}&rdquo;. Se procura um município do interior, clique em &ldquo;Carregar todos os municípios&rdquo;.
          </div>
        ) : (
          options.map((t) => {
            const isSel = selected?.territory_id === t.territory_id;
            return (
              <button
                key={t.territory_id}
                type="button"
                role="option"
                aria-selected={isSel}
                onClick={() => onSelect(t)}
                className={`flex w-full items-center justify-between gap-2 border-b border-[#EDF2F7] px-3 py-1.5 text-left text-xs transition-colors last:border-b-0 ${
                  isSel ? 'bg-[#E8F2FC] font-semibold text-[#1E2F42]' : 'text-[#25364A] hover:bg-[#F7FAFC]'
                }`}
              >
                <span className="truncate">
                  {t.name}{' '}
                  <span className="text-[11px] font-normal text-[#52657A]">({t.official_code})</span>
                </span>
                <span className="shrink-0 text-[11px] text-[#52657A]">
                  {formatTerritoryTypeHuman(t.type, t.uf_sigla ?? undefined)}
                </span>
              </button>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#52657A]">
        <span className="inline-flex items-center gap-1.5">
          <Globe className="h-3 w-3" />
          {(stats?.totalTerritories ?? options.length).toLocaleString('pt-BR')} territórios no catálogo local (sem geolocalização automática)
        </span>
        {stats?.fullNationalMunicipalitiesLoaded ? (
          <span className="font-medium text-[#185C37]">Todos os 5.570 municípios carregados</span>
        ) : (
          <span className="text-[#7A4B00]">Catálogo municipal parcial (capitais e sementes locais)</span>
        )}
      </div>

      {syncMsg && (
        <div className="rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-3 py-2 text-xs text-[#25364A]">
          {syncMsg}
        </div>
      )}
    </div>
  );
};
