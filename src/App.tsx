import {useCallback, useEffect, useMemo, useState} from 'react';
import {CustomStreamModal} from './components/CustomStreamModal';
import {RecordingsArchive} from './components/RecordingsArchive';
import {StationDirectory} from './components/StationDirectory';
import {StudioDeck} from './components/StudioDeck';
import {CURATED_STATIONS} from './data/curatedStations';
import {useRadioAudio} from './hooks/useRadioAudio';
import type {GenreFilter, RadioStation, RecordedClip, RegionFilter} from './types/radio';
import {
  deleteRecording,
  getAllRecordings,
  updateRecordingTitle,
} from './utils/audioExport';

type AppView = 'explore' | 'italia' | 'north_america' | 'country' | 'recordings';

const FAVORITES_STORAGE_KEY = 'onda_fm_favorites_v1';
const CUSTOM_STATIONS_STORAGE_KEY = 'onda_fm_custom_stations_v1';

function loadStoredStations(key: string): RadioStation[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('explore');
  const [region, setRegion] = useState<RegionFilter>('ALL');
  const [genre, setGenre] = useState<GenreFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [remoteStations, setRemoteStations] = useState<RadioStation[]>([]);
  const [loadingStations, setLoadingStations] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [offset, setOffset] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(true);

  const [favorites, setFavorites] = useState<RadioStation[]>(() =>
    loadStoredStations(FAVORITES_STORAGE_KEY),
  );
  const [customStations, setCustomStations] = useState<RadioStation[]>(() =>
    loadStoredStations(CUSTOM_STATIONS_STORAGE_KEY),
  );
  const [recordings, setRecordings] = useState<RecordedClip[]>([]);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Load saved recordings from IndexedDB on mount
  useEffect(() => {
    getAllRecordings().then(setRecordings);
  }, []);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Persist favorites & custom stations
  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota issues
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_STATIONS_STORAGE_KEY, JSON.stringify(customStations));
    } catch {
      // Ignore storage quota issues
    }
  }, [customStations]);

  const handleRecordingSaved = useCallback((clip: RecordedClip) => {
    setRecordings((prev) => [clip, ...prev]);
    setSavedBanner(`Registrazione salvata: ${clip.title}`);
    setTimeout(() => setSavedBanner(null), 4500);
  }, []);

  const audio = useRadioAudio({onRecordingSaved: handleRecordingSaved});

  const fetchStations = useCallback(
    async (nextOffset: number, append: boolean) => {
      if (region === 'FAVORITES') {
        setLoadingStations(false);
        setHasMore(false);
        return;
      }

      if (append) {
        setLoadingMore(true);
      } else {
        setLoadingStations(true);
      }

      try {
        const params = new URLSearchParams({
          country: region,
          tag: genre,
          q: debouncedQuery,
          limit: '60',
          offset: String(nextOffset),
        });
        const res = await fetch(`/api/stations?${params.toString()}`);
        if (!res.ok) throw new Error('Errore caricamento stazioni');
        const data = (await res.json()) as {stations?: RadioStation[]; totalRemote?: number};
        const fetched = data.stations || [];

        if (append) {
          setRemoteStations((prev) => {
            const seen = new Set(prev.map((s) => s.streamUrl.toLowerCase()));
            const unique = fetched.filter((s) => !seen.has(s.streamUrl.toLowerCase()));
            return [...prev, ...unique];
          });
        } else {
          setRemoteStations(fetched);
        }
        setHasMore((data.totalRemote || 0) >= 20);
      } catch {
        if (!append) {
          setRemoteStations(CURATED_STATIONS);
        }
        setHasMore(false);
      } finally {
        setLoadingStations(false);
        setLoadingMore(false);
      }
    },
    [region, genre, debouncedQuery],
  );

  useEffect(() => {
    setOffset(0);
    fetchStations(0, false);
  }, [fetchStations]);

  const handleLoadMore = () => {
    const next = offset + 60;
    setOffset(next);
    fetchStations(next, true);
  };

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  const displayedStations = useMemo(() => {
    if (region === 'FAVORITES') {
      const q = debouncedQuery.trim().toLowerCase();
      return favorites.filter((st) => {
        if (genre !== 'all') {
          const hay = `${st.genre} ${st.tags.join(' ')} ${st.name}`.toLowerCase();
          if (!hay.includes(genre)) return false;
        }
        if (q) {
          const hay = `${st.name} ${st.country} ${st.city || ''} ${st.genre}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    const matchingCustom = customStations.filter((st) => {
      if (region === 'NA') {
        if (!['US', 'CA'].includes(st.countryCode)) return false;
      } else if (region !== 'ALL' && st.countryCode !== region) {
        return false;
      }
      if (debouncedQuery) {
        const hay = `${st.name} ${st.country} ${st.genre}`.toLowerCase();
        if (!hay.includes(debouncedQuery.toLowerCase())) return false;
      }
      return true;
    });

    const seen = new Set<string>();
    const combined: RadioStation[] = [];
    for (const st of [...matchingCustom, ...remoteStations]) {
      const key = st.streamUrl.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(st);
    }
    return combined;
  }, [region, favorites, customStations, remoteStations, genre, debouncedQuery]);

  const handleSelectStation = (station: RadioStation) => {
    if (audio.currentStation?.id === station.id) {
      audio.togglePlayPause();
    } else {
      audio.playStation(station);
    }
  };

  const handleToggleFavorite = (station: RadioStation) => {
    setFavorites((prev) => {
      const exists = prev.some((s) => s.id === station.id);
      if (exists) {
        return prev.filter((s) => s.id !== station.id);
      }
      return [station, ...prev];
    });
  };

  const handleNavClick = (view: AppView) => {
    setActiveView(view);
    if (view === 'explore') {
      setRegion('ALL');
      setGenre('all');
    } else if (view === 'italia') {
      setRegion('IT');
      setGenre('all');
    } else if (view === 'north_america') {
      setRegion('NA');
      setGenre('all');
    } else if (view === 'country') {
      setRegion('ALL');
      setGenre('country');
    }
  };

  const handleSelectSpotlight = (mode: 'IT' | 'COUNTRY' | 'NORTH_AMERICA') => {
    setActiveView(
      mode === 'IT' ? 'italia' : mode === 'COUNTRY' ? 'country' : 'north_america',
    );
    if (mode === 'IT') {
      setRegion('IT');
      setGenre('all');
      const target = CURATED_STATIONS.find((s) => s.id === 'curated-rai-radio1');
      if (target) audio.playStation(target);
    } else if (mode === 'COUNTRY') {
      setRegion('ALL');
      setGenre('country');
      const target = CURATED_STATIONS.find((s) => s.id === 'curated-somafm-bootliquor');
      if (target) audio.playStation(target);
    } else {
      setRegion('NA');
      setGenre('all');
      const target = CURATED_STATIONS.find((s) => s.id === 'curated-ca-country105');
      if (target) audio.playStation(target);
    }
  };

  const handleQuickStart = () => {
    const first = displayedStations[0] || CURATED_STATIONS[0];
    if (first) audio.playStation(first);
  };

  const handleDeleteClip = async (id: string) => {
    await deleteRecording(id);
    setRecordings((prev) => prev.filter((c) => c.id !== id));
  };

  const handleRenameClip = async (id: string, nextTitle: string) => {
    await updateRecordingTitle(id, nextTitle);
    setRecordings((prev) =>
      prev.map((c) => (c.id === id ? {...c, title: nextTitle} : c)),
    );
  };

  const handleAddCustomStation = (station: RadioStation) => {
    setCustomStations((prev) => [station, ...prev]);
    audio.playStation(station);
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-zinc-100 flex flex-col">
      {/* Top Navigation Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0B0D11]/92 backdrop-blur-md">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('explore')}
            className="font-display text-xl font-bold tracking-tight text-zinc-50 hover:text-orange-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            OndaFM
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Navigazione principale"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                {id: 'explore', label: 'Esplora'},
                {id: 'italia', label: 'Italia'},
                {id: 'north_america', label: 'USA & Canada'},
                {id: 'country', label: 'Country'},
                {
                  id: 'recordings',
                  label:
                    recordings.length > 0
                      ? `Registrazioni (${recordings.length})`
                      : 'Registrazioni',
                },
              ] as {id: AppView; label: string}[]
            ).map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-orange-500 text-zinc-50'
                      : 'border-transparent text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsCustomModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Aggiungi Stream
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Navigazione mobile"
          className="md:hidden border-t border-white/6 px-4 flex items-center gap-4 overflow-x-auto"
        >
          {(
            [
              {id: 'explore', label: 'Esplora'},
              {id: 'italia', label: 'Italia'},
              {id: 'north_america', label: 'USA & Canada'},
              {id: 'country', label: 'Country'},
              {id: 'recordings', label: 'Registrazioni'},
            ] as {id: AppView; label: string}[]
          ).map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-orange-500 text-zinc-50'
                    : 'border-transparent text-zinc-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-8">
        {savedBanner && (
          <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl border border-emerald-500/30 bg-emerald-950/40 text-sm text-emerald-200">
            <span>{savedBanner}</span>
            <button
              type="button"
              onClick={() => setActiveView('recordings')}
              className="text-xs font-semibold text-emerald-300 hover:underline whitespace-nowrap cursor-pointer"
            >
              Apri Archivio
            </button>
          </div>
        )}

        {/* Always-available Live Broadcast Studio Console & Curated Spotlights */}
        <StudioDeck
          currentStation={audio.currentStation}
          status={audio.status}
          errorMessage={audio.errorMessage}
          nowPlaying={audio.nowPlaying}
          volume={audio.volume}
          isMuted={audio.isMuted}
          analyser={audio.analyserNode}
          recStatus={audio.recStatus}
          recSeconds={audio.recSeconds}
          recBytes={audio.recBytes}
          isFavorite={
            audio.currentStation ? favoriteIds.has(audio.currentStation.id) : false
          }
          onTogglePlayPause={audio.togglePlayPause}
          onToggleFavorite={handleToggleFavorite}
          onVolumeChange={audio.setVolume}
          onToggleMute={audio.toggleMute}
          onStartRecording={audio.startRecording}
          onTogglePauseRecording={audio.togglePauseRecording}
          onStopRecording={audio.stopRecording}
          onSelectSpotlight={handleSelectSpotlight}
          onQuickStart={handleQuickStart}
        />

        {activeView === 'recordings' ? (
          <RecordingsArchive
            clips={recordings}
            onDeleteClip={handleDeleteClip}
            onRenameClip={handleRenameClip}
            onExploreStations={() => handleNavClick('explore')}
          />
        ) : (
          <StationDirectory
            stations={displayedStations}
            loading={loadingStations}
            loadingMore={loadingMore}
            hasMore={hasMore}
            region={region}
            genre={genre}
            searchQuery={searchQuery}
            currentStationId={audio.currentStation?.id || null}
            playerStatus={audio.status}
            favoriteIds={favoriteIds}
            onRegionChange={(r) => {
              setRegion(r);
              if (r === 'IT') setActiveView('italia');
              else if (r === 'US' || r === 'CA') setActiveView('north_america');
              else if (r === 'ALL' && genre !== 'country') setActiveView('explore');
            }}
            onGenreChange={(g) => {
              setGenre(g);
              if (g === 'country') setActiveView('country');
            }}
            onSearchChange={setSearchQuery}
            onSelectStation={handleSelectStation}
            onToggleFavorite={handleToggleFavorite}
            onLoadMore={handleLoadMore}
            onResetFilters={() => {
              setRegion('ALL');
              setGenre('all');
              setSearchQuery('');
              setActiveView('explore');
            }}
          />
        )}
      </main>

      <footer className="border-t border-white/8 py-6 mt-8">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <span>OndaFM · Radio in diretta dall’Italia, USA, Canada e dal mondo</span>
          <span>Registrazione audio locale in tempo reale tramite Web Audio API</span>
        </div>
      </footer>

      <CustomStreamModal
        open={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        onAddStation={handleAddCustomStation}
      />
    </div>
  );
}
