/**
 * MISUS — Accessible Hierarchical Brazilian Territory Selector (MISUS-AUTO-DATA-1.0 §05)
 *
 * - Explicit default: Brasil (BR) — never requests browser geolocation.
 * - Supports filtering by territorial type (Brasil, Grandes Regiões, UF/DF, Municípios,
 *   Regiões Imediatas/Intermediárias, Regiões/Macrorregiões de Saúde) and live search by
 *   name or official IBGE code (6 or 7 digits, preserved as string).
 * - Explicit user-triggered sync button loads all 5,570 IBGE municipalities + DEMAS health regions
 *   (zero external fetches on component mount).
 */
import React, { useEffect, useState } from 'react';
import { Globe, MapPin, RefreshCw, Search } from 'lucide-react';
import type { Territory, TerritoryType } from '../../shared/contracts/misus.ts';
import { misusApi } from '../lib/api.ts';

interface TerritorySelectorProps {
  selected: Territory | null;
  onSelect: (territory: Territory) => void;
  idPrefix?: string;
}

const TYPE_OPTIONS: Array<{ value: TerritoryType | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Todos os níveis' },
  { value: 'BRASIL', label: 'Brasil' },
  { value: 'GRANDE_REGIAO', label: 'Grandes Regiões (5)' },
  { value: 'UF', label: 'Estados (UF)' },
  { value: 'DISTRITO_FEDERAL', label: 'Distrito Federal' },
  { value: 'MUNICIPIO', label: 'Municípios (IBGE 7)' },
  { value: 'MACRORREGIAO_SAUDE', label: 'Macrorregiões de Saúde' },
  { value: 'REGIAO_SAUDE', label: 'Regiões de Saúde (CIR)' },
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
    catalogVersion: string;
    totalTerritories: number;
    fullNationalMunicipalitiesLoaded: boolean;
    lastSyncedAt: string | null;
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
        catalogVersion: res.stats.catalogVersion,
        totalTerritories: res.stats.totalTerritories,
        fullNationalMunicipalitiesLoaded: res.stats.fullNationalMunicipalitiesLoaded,
        lastSyncedAt: res.stats.lastSyncedAt,
      });
      if (!selected) {
        const br = res.territories.find((t) => t.territory_id === 'BR') ?? res.territories[0];
        if (br) onSelect(br);
      }
    } catch {
      // keep existing list if offline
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
          ? `Catálogo territorial sincronizado com APIs IBGE/DEMAS (${res.syncReport.total_real_cells_ingested} registro(s) oficial(is)).`
          : 'APIs externas indisponíveis neste ambiente; mantida base oficial local (Brasil, 5 Regiões, 27 UFs/DF e capitais).',
      );
    } catch (err: unknown) {
      setSyncMsg(err instanceof Error ? err.message : 'Falha ao sincronizar catálogo IBGE/DEMAS.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-2 border border-[#D3DEE8] bg-[#F7FAFC] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-search`} className="flex items-center gap-1.5 text-xs font-semibold text-[#25364A]">
          <MapPin className="h-3.5 w-3.5 text-[#245784]" />
          2. Território oficial (IBGE / SUS)
        </label>
        <button
          type="button"
          onClick={handleSyncCatalog}
          disabled={syncing}
          className="inline-flex items-center gap-1 border border-[#D3DEE8] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#245784] hover:bg-[#DCEBFA] disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Sincronizando IBGE...' : 'Carregar 5.570 municípios (IBGE)'}
        </button>
      </div>

      {selected && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#245784] bg-[#DCEBFA]/60 px-2.5 py-1.5 text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-[#25364A]">{selected.name}</span>
            <span className="ml-2 font-mono text-[11px] text-[#245784]">
              {selected.scheme}:{selected.official_code}
              {selected.code_ibge6 ? ` · IBGE6:${selected.code_ibge6}` : ''}
            </span>
          </div>
          <span className="font-mono text-[10px] text-[#52657A]">
            {selected.type === 'DISTRITO_FEDERAL' ? 'DF (distinto de município)' : selected.type}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <label htmlFor={`${idPrefix}-type`} className="sr-only">
            Nível territorial
          </label>
          <select
            id={`${idPrefix}-type`}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TerritoryType | 'ALL')}
            className="w-full border border-[#D3DEE8] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#25364A]"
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
            placeholder="Buscar por nome, UF ou código IBGE (ex.: SP, 3550308, Recife)..."
            className="w-full border border-[#D3DEE8] bg-[#FFFFFF] py-1.5 pl-8 pr-2.5 text-xs text-[#25364A]"
          />
        </div>
      </div>

      <div
        role="listbox"
        aria-label="Lista de territórios oficiais"
        className="max-h-36 overflow-y-auto border border-[#D3DEE8] bg-[#FFFFFF]"
      >
        {loadingList && options.length === 0 ? (
          <div className="p-2.5 text-xs text-[#52657A]">Carregando catálogo territorial...</div>
        ) : options.length === 0 ? (
          <div className="p-2.5 text-xs text-[#52657A]">
            Nenhum território encontrado para &ldquo;{query}&rdquo;. Se busca um município não capital, clique em &ldquo;Carregar 5.570 municípios (IBGE)&rdquo;.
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
                className={`flex w-full items-center justify-between gap-2 border-b border-[#E7EDF2] px-2.5 py-1.5 text-left text-xs transition-colors ${
                  isSel ? 'bg-[#DCEBFA] font-semibold text-[#25364A]' : 'text-[#25364A] hover:bg-[#F7FAFC]'
                }`}
              >
                <span className="truncate">{t.name}</span>
                <span className="shrink-0 font-mono text-[10px] text-[#52657A]">
                  {t.scheme}:{t.official_code}
                </span>
              </button>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#52657A]">
        <span className="inline-flex items-center gap-1">
          <Globe className="h-3 w-3" />
          Catálogo {stats?.catalogVersion ?? 'IBGE-DGC-2024.1'} · {stats?.totalTerritories ?? options.length} territórios carregados (sem geolocalização pessoal)
        </span>
        {stats?.fullNationalMunicipalitiesLoaded && (
          <span className="font-mono text-[#166534]">5.570 municípios sincronizados</span>
        )}
      </div>

      {syncMsg && (
        <div className="border border-[#D3DEE8] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] text-[#25364A]">
          {syncMsg}
        </div>
      )}
    </div>
  );
};
