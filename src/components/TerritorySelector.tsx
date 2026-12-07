/**
 * MISUS — Seletor Acessível de Territórios do Brasil (§05.2, D01, P03.3, WV02)
 *
 * - Zero seleção automática silenciosa de Brasil ou do 1º item da lista (D01).
 * - Paginação determinística por cursor sem corte cego em 80/200 itens (P03.3, WV02).
 * - Suporte a seleção única ou múltipla (individual, busca, ou filtro explícito).
 */
import React, { useEffect, useRef, useState } from 'react';
import { CheckSquare, ChevronDown, Globe, MapPin, RefreshCw, Search, Square, X } from 'lucide-react';
import type { CatalogPage, Territory, TerritoryType } from '../../shared/contracts/misus.ts';
import { misusApi } from '../lib/api.ts';
import { formatTerritoryTypeHuman, sanitizeUserError } from '../lib/naturalLanguage.ts';

interface TerritorySelectorProps {
  selected: Territory | null;
  onSelect: (territory: Territory) => void;
  selectedList?: Territory[];
  onChangeMultiple?: (territories: Territory[]) => void;
  multiSelect?: boolean;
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
  selectedList,
  onChangeMultiple,
  multiSelect = false,
  idPrefix = 'territory',
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TerritoryType | 'ALL'>('ALL');
  const [options, setOptions] = useState<Territory[]>([]);
  const [pageInfo, setPageInfo] = useState<CatalogPage<Territory> | null>(null);
  const [stats, setStats] = useState<{
    totalTerritories: number;
    fullNationalMunicipalitiesLoaded: boolean;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const listSequence = useRef(0);

  const loadLocalCatalog = async (q: string, tp: TerritoryType | 'ALL', appendCursor?: string | null) => {
    const isAppend = Boolean(appendCursor);
    const seq = isAppend ? listSequence.current : ++listSequence.current;
    if (isAppend) {
      setLoadingMore(true);
    } else {
      setLoadingList(true);
    }
    try {
      const res = await misusApi.getTerritories({
        q: q.trim() || undefined,
        type: tp,
        cursor: appendCursor ?? null,
        limit: 80,
      });
      if (seq !== listSequence.current) return;
      if (isAppend) {
        setOptions((prev) => {
          const seen = new Set(prev.map((x) => x.territory_id));
          const merged = [...prev];
          for (const item of res.territories) {
            if (!seen.has(item.territory_id)) {
              seen.add(item.territory_id);
              merged.push(item);
            }
          }
          return merged;
        });
      } else {
        setOptions(res.territories);
      }
      if (res.page) {
        setPageInfo(res.page);
      }
      setStats({
        totalTerritories: res.stats.totalTerritories,
        fullNationalMunicipalitiesLoaded: res.stats.fullNationalMunicipalitiesLoaded,
      });
    } catch {
      // mantém a lista local atual
    } finally {
      if (seq === listSequence.current) {
        setLoadingList(false);
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLocalCatalog(query, typeFilter, null);
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, typeFilter]);

  const handleSyncCatalog = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await misusApi.syncTerritories({ territoryId: 'BR', forceRefresh: true });
      await loadLocalCatalog(query, typeFilter, null);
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

  const activeMultiList = selectedList ?? (selected ? [selected] : []);
  const selectedIdSet = new Set(activeMultiList.map((t) => t.territory_id));

  const handleToggleTerritory = (t: Territory) => {
    if (multiSelect && onChangeMultiple) {
      if (selectedIdSet.has(t.territory_id)) {
        const next = activeMultiList.filter((x) => x.territory_id !== t.territory_id);
        onChangeMultiple(next);
        if (next.length > 0) {
          onSelect(next[0]);
        }
      } else {
        const next = [...activeMultiList, t];
        onChangeMultiple(next);
        onSelect(t);
      }
    } else {
      onSelect(t);
      if (onChangeMultiple) {
        onChangeMultiple([t]);
      }
    }
  };

  const handleSelectAllLoaded = () => {
    if (!onChangeMultiple || options.length === 0) return;
    const map = new Map(activeMultiList.map((t) => [t.territory_id, t]));
    for (const opt of options) {
      map.set(opt.territory_id, opt);
    }
    const merged = [...map.values()];
    onChangeMultiple(merged);
    if (merged.length > 0) {
      onSelect(merged[0]);
    }
  };

  const handleClearMultiple = () => {
    if (onChangeMultiple) {
      onChangeMultiple([]);
    }
  };

  return (
    <div className="space-y-2.5 rounded-sm border border-[#D3DEE8] bg-[#F7FAFC] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-search`} className="flex items-center gap-1.5 text-xs font-semibold text-[#1E2F42]">
          <MapPin className="h-3.5 w-3.5 text-[#1D4E7A]" />
          2. Qual território deseja conhecer? (seleção obrigatória{multiSelect ? ' · permite múltiplos territórios' : ''})
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          {multiSelect && onChangeMultiple && options.length > 0 && (
            <button
              type="button"
              onClick={handleSelectAllLoaded}
              data-testid={`${idPrefix}-select-loaded`}
              className="inline-flex items-center gap-1 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#1D4E7A] hover:bg-[#E8F2FC]"
            >
              <CheckSquare className="h-3 w-3" />
              Incluir {options.length} visíveis
            </button>
          )}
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
      </div>

      {multiSelect && activeMultiList.length > 1 ? (
        <div
          data-testid={`${idPrefix}-selected-banner`}
          className="space-y-1.5 rounded-sm border border-[#9EC0DE] bg-[#E8F2FC] px-3 py-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#1E2F42]">
              {activeMultiList.length} territórios selecionados para comparação/partição
            </span>
            <button
              type="button"
              onClick={handleClearMultiple}
              className="text-[11px] font-medium text-[#7A2020] hover:underline"
            >
              Limpar seleção
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeMultiList.map((t) => (
              <span
                key={t.territory_id}
                className="inline-flex items-center gap-1 rounded-sm border border-[#9EC0DE] bg-[#FFFFFF] px-2 py-0.5 text-[11px] text-[#1E2F42]"
              >
                <span className="font-semibold">{t.name}</span>
                <span className="text-[#52657A]">({t.official_code})</span>
                {onChangeMultiple && (
                  <button
                    type="button"
                    aria-label={`Remover ${t.name}`}
                    onClick={() => handleToggleTerritory(t)}
                    className="ml-0.5 text-[#52657A] hover:text-[#7A2020]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      ) : selected ? (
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
                if (br) handleToggleTerritory(br);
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
        aria-multiselectable={multiSelect}
        className="max-h-44 overflow-y-auto rounded-sm border border-[#CBD8E4] bg-[#FFFFFF]"
      >
        {loadingList && options.length === 0 ? (
          <div className="p-3 text-xs text-[#52657A]">Carregando territórios disponíveis...</div>
        ) : options.length === 0 ? (
          <div className="p-3 text-xs text-[#52657A]">
            Nenhum território encontrado para &ldquo;{query}&rdquo;. Se procura um município do interior, clique em &ldquo;Carregar todos os municípios&rdquo;.
          </div>
        ) : (
          <>
            {options.map((t) => {
              const isSel = multiSelect
                ? selectedIdSet.has(t.territory_id)
                : selected?.territory_id === t.territory_id;
              return (
                <button
                  key={t.territory_id}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  onClick={() => handleToggleTerritory(t)}
                  className={`flex w-full items-center justify-between gap-2 border-b border-[#EDF2F7] px-3 py-1.5 text-left text-xs transition-colors last:border-b-0 ${
                    isSel ? 'bg-[#E8F2FC] font-semibold text-[#1E2F42]' : 'text-[#25364A] hover:bg-[#F7FAFC]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2 truncate">
                    {multiSelect && (
                      isSel ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[#1D4E7A]" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-[#8FA2B5]" />
                      )
                    )}
                    <span className="truncate">
                      {t.name}{' '}
                      <span className="text-[11px] font-normal text-[#52657A]">({t.official_code})</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-[#52657A]">
                    {formatTerritoryTypeHuman(t.type, t.uf_sigla ?? undefined)}
                  </span>
                </button>
              );
            })}
            {pageInfo?.nextCursor && (
              <div className="border-t border-[#CBD8E4] bg-[#F7FAFC] p-2 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  data-testid={`${idPrefix}-load-more`}
                  onClick={() => void loadLocalCatalog(query, typeFilter, pageInfo.nextCursor)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#CBD8E4] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#1D4E7A] hover:bg-[#E8F2FC] disabled:opacity-60"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  {loadingMore
                    ? 'Carregando próxima página...'
                    : `Carregar mais territórios (${options.length} de ${pageInfo.totalAvailable} exibidos)`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#52657A]">
        <span className="inline-flex items-center gap-1.5">
          <Globe className="h-3 w-3" />
          Exibindo {options.length.toLocaleString('pt-BR')} de{' '}
          {(pageInfo?.totalAvailable ?? stats?.totalTerritories ?? options.length).toLocaleString('pt-BR')} correspondentes
          {' · '}
          {(stats?.totalTerritories ?? pageInfo?.totalAvailable ?? options.length).toLocaleString('pt-BR')} territórios no catálogo local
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
