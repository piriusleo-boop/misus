/**
 * MISUS — Seletor Acessível de Territórios do Brasil
 *
 * - Padrão explícito: Brasil (nunca solicita geolocalização do navegador).
 * - Permite filtrar por nível territorial (País, Regiões, Estados, Distrito Federal,
 *   Municípios e Regiões de Saúde) e pesquisar por nome, sigla do estado ou código do IBGE.
 * - Botão explícito para carregar a lista completa de municípios brasileiros sob demanda.
 */
import React, { useEffect, useState } from 'react';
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
  { value: 'BRASIL', label: 'Brasil' },
  { value: 'GRANDE_REGIAO', label: 'Grandes Regiões' },
  { value: 'UF', label: 'Estados' },
  { value: 'DISTRITO_FEDERAL', label: 'Distrito Federal' },
  { value: 'MUNICIPIO', label: 'Municípios' },
  { value: 'MACRORREGIAO_SAUDE', label: 'Macrorregiões de Saúde' },
  { value: 'REGIAO_SAUDE', label: 'Regiões de Saúde' },
  { value: 'REGIAO_INTERMEDIARIA', label: 'Regiões Intermediárias' },
  { value: 'REGIAO_IMEDIATA', label: 'Regiões Imediatas' },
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

  const loadLocalCatalog = async (q: string, tp: TerritoryType | 'ALL') => {
    setLoadingList(true);
    try {
      const res = await misusApi.getTerritories({ q: q.trim() || undefined, type: tp, limit: 80 });
      setOptions(res.territories);
      setStats({
        totalTerritories: res.stats.totalTerritories,
        fullNationalMunicipalitiesLoaded: res.stats.fullNationalMunicipalitiesLoaded,
      });
      if (!selected) {
        const br = res.territories.find((t) => t.territory_id === 'BR') ?? res.territories[0];
        if (br) onSelect(br);
      }
    } catch {
      // mantém a lista local atual
    } finally {
      setLoadingList(false);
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
          : 'Não foi possível consultar a lista externa agora. Permanecem disponíveis Brasil, Grandes Regiões, estados, Distrito Federal e capitais.',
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
          2. Qual território deseja conhecer?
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

      {selected && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#9EC0DE] bg-[#E8F2FC] px-3 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-[#1E2F42]">{selected.name}</span>
          </div>
          <span className="text-xs font-medium text-[#1D4E7A]">
            {formatTerritoryTypeHuman(selected.type, selected.uf_sigla ?? undefined)}
          </span>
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
            placeholder="Digite o nome do estado, município ou região (ex.: São Paulo, Recife)..."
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
                <span className="truncate">{t.name}</span>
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
          {(stats?.totalTerritories ?? options.length).toLocaleString('pt-BR')} territórios disponíveis para escolha (sem uso da sua localização pessoal)
        </span>
        {stats?.fullNationalMunicipalitiesLoaded && (
          <span className="font-medium text-[#185C37]">Todos os 5.570 municípios carregados</span>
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
