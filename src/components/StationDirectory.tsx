import {Heart, Loader2, Pause, Play, Radio, Search, X} from 'lucide-react';
import type {GenreFilter, PlayerStatus, RadioStation, RegionFilter} from '../types/radio';
import {getStationMonogram, getStationTone} from '../utils/audioExport';

interface StationDirectoryProps {
  stations: RadioStation[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  region: RegionFilter;
  genre: GenreFilter;
  searchQuery: string;
  currentStationId: string | null;
  playerStatus: PlayerStatus;
  favoriteIds: Set<string>;
  onRegionChange: (region: RegionFilter) => void;
  onGenreChange: (genre: GenreFilter) => void;
  onSearchChange: (q: string) => void;
  onSelectStation: (station: RadioStation) => void;
  onToggleFavorite: (station: RadioStation) => void;
  onLoadMore: () => void;
  onResetFilters: () => void;
}

const REGIONS: {id: RegionFilter; label: string}[] = [
  {id: 'ALL', label: 'Tutte'},
  {id: 'IT', label: 'Italia'},
  {id: 'NA', label: 'USA & Canada'},
  {id: 'US', label: 'USA'},
  {id: 'CA', label: 'Canada'},
  {id: 'WORLD', label: 'Mondo'},
  {id: 'FAVORITES', label: 'Preferiti'},
];

const GENRES: {id: GenreFilter; label: string}[] = [
  {id: 'all', label: 'Tutti i generi'},
  {id: 'country', label: 'Country'},
  {id: 'pop', label: 'Pop & Hits'},
  {id: 'rock', label: 'Rock & Indie'},
  {id: 'jazz', label: 'Jazz & Blues'},
  {id: 'news', label: 'News & Talk'},
  {id: 'classical', label: 'Classica'},
  {id: 'electronic', label: 'Elettronica'},
];

export function StationDirectory({
  stations,
  loading,
  loadingMore,
  hasMore,
  region,
  genre,
  searchQuery,
  currentStationId,
  playerStatus,
  favoriteIds,
  onRegionChange,
  onGenreChange,
  onSearchChange,
  onSelectStation,
  onToggleFavorite,
  onLoadMore,
  onResetFilters,
}: StationDirectoryProps) {
  return (
    <section id="directory" className="space-y-5">
      {/* Toolbar: Search + Segmented Region & Genre Filters */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Region segmented buttons */}
          <div
            role="tablist"
            aria-label="Filtra per area geografica"
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#13161D] border border-white/10"
          >
            {REGIONS.map((item) => {
              const active = region === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onRegionChange(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-orange-500 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Live Search Input */}
          <div className="relative w-full md:w-80">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cerca stazione, città o genere..."
              aria-label="Cerca stazione radio"
              className="w-full pl-10 pr-9 py-2 rounded-lg bg-[#13161D] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/60 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Pulisci ricerca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Genre filter buttons */}
        <div
          role="tablist"
          aria-label="Filtra per genere musicale"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {GENRES.map((item) => {
            const active = genre === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onGenreChange(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                    : 'border-white/8 bg-transparent text-zinc-400 hover:text-zinc-100 hover:border-white/20'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {Array.from({length: 9}).map((_, idx) => (
            <div
              key={idx}
              className="h-[84px] rounded-xl border border-white/8 bg-[#13161D] p-4 flex items-center gap-3.5 animate-pulse"
            >
              <div className="w-11 h-11 rounded-lg bg-white/8 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-white/8" />
                <div className="h-3 w-1/2 rounded bg-white/5" />
              </div>
            </div>
          ))}
        </div>
      ) : stations.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#13161D] p-10 text-center flex flex-col items-center gap-3">
          <Radio className="w-7 h-7 text-zinc-500" />
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold text-zinc-100">
              Nessuna emittente trovata
            </h3>
            <p className="text-sm text-zinc-400">
              {region === 'FAVORITES'
                ? 'Non hai ancora salvato stazioni nei preferiti.'
                : 'Prova a cambiare filtro geografico, genere o parola chiave.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-1 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
          >
            Mostra tutte le stazioni
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {stations.map((station) => {
              const isCurrent = currentStationId === station.id;
              const isPlaying = isCurrent && playerStatus === 'playing';
              const isLoading = isCurrent && playerStatus === 'loading';
              const isFav = favoriteIds.has(station.id);

              return (
                <div
                  key={station.id}
                  className={`group rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    isCurrent
                      ? 'border-orange-500/50 bg-[#181C25]'
                      : 'border-white/8 bg-[#13161D] hover:border-white/20 hover:bg-[#171B23]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectStation(station)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-500 rounded-lg"
                  >
                    <div
                      className={`relative w-11 h-11 rounded-lg border flex items-center justify-center font-display text-sm font-bold shrink-0 ${getStationTone(
                        station.name,
                      )}`}
                    >
                      {isLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <>
                          <span className="group-hover:opacity-0 transition-opacity">
                            {getStationMonogram(station.name)}
                          </span>
                          <Play className="w-4 h-4 fill-current absolute opacity-0 group-hover:opacity-100 transition-opacity" />
                        </>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3
                        className={`text-sm font-semibold truncate transition-colors ${
                          isCurrent
                            ? 'text-orange-300'
                            : 'text-zinc-100 group-hover:text-white'
                        }`}
                      >
                        {station.name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate mt-0.5">
                        <span className="truncate">{station.country}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{station.genre}</span>
                        {station.bitrate ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums shrink-0">
                              {station.bitrate}k
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(station)}
                    aria-label={
                      isFav
                        ? `Rimuovi ${station.name} dai preferiti`
                        : `Aggiungi ${station.name} ai preferiti`
                    }
                    className={`p-2 rounded-lg transition-colors shrink-0 cursor-pointer ${
                      isFav
                        ? 'text-orange-400 hover:bg-orange-500/10'
                        : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/5'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          {hasMore && region !== 'FAVORITES' && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-white/12 bg-[#13161D] hover:bg-[#191D26] hover:border-white/25 disabled:opacity-50 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
              >
                {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {loadingMore ? 'Caricamento stazioni...' : 'Carica altre stazioni'}
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
