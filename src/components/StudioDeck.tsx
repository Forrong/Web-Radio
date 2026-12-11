import {
  Disc,
  Heart,
  Loader2,
  Mic,
  Pause,
  Play,
  Radio,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useState} from 'react';
import type {PlayerStatus, RadioStation, RecordingStatus} from '../types/radio';
import {
  formatBytes,
  formatDuration,
  getStationMonogram,
  getStationTone,
} from '../utils/audioExport';
import {SpectrumVisualizer} from './SpectrumVisualizer';

interface StudioDeckProps {
  currentStation: RadioStation | null;
  status: PlayerStatus;
  errorMessage: string | null;
  nowPlaying: string | null;
  volume: number;
  isMuted: boolean;
  analyser: AnalyserNode | null;
  recStatus: RecordingStatus;
  recSeconds: number;
  recBytes: number;
  isFavorite: boolean;
  onTogglePlayPause: () => void;
  onToggleFavorite: (station: RadioStation) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onStartRecording: () => void;
  onTogglePauseRecording: () => void;
  onStopRecording: () => void;
  onSelectSpotlight: (mode: 'IT' | 'COUNTRY' | 'NORTH_AMERICA') => void;
  onQuickStart: () => void;
}

const SPOTLIGHTS = [
  {
    id: 'IT' as const,
    title: 'Italia in Diretta',
    subtitle: 'RAI, RTL 102.5, Deejay, RDS e network FM',
    image: '/src/assets/images/cover_italia_fm_1797008426875.jpg',
    fallbackBg: 'from-orange-950 to-zinc-900',
  },
  {
    id: 'COUNTRY' as const,
    title: 'Country & Nashville',
    subtitle: 'Boot Liquor, 181.fm, Bluegrass e Classic Country',
    image: '/src/assets/images/cover_country_nashville_1797008427962.jpg',
    fallbackBg: 'from-amber-950 to-zinc-900',
  },
  {
    id: 'NORTH_AMERICA' as const,
    title: 'USA & Canada',
    subtitle: 'KEXP Seattle, WNYC, CHOM Montreal e Country 105',
    image: '/src/assets/images/cover_canada_north_1797008427880.jpg',
    fallbackBg: 'from-sky-950 to-zinc-900',
  },
];

export function StudioDeck({
  currentStation,
  status,
  errorMessage,
  nowPlaying,
  volume,
  isMuted,
  analyser,
  recStatus,
  recSeconds,
  recBytes,
  isFavorite,
  onTogglePlayPause,
  onToggleFavorite,
  onVolumeChange,
  onToggleMute,
  onStartRecording,
  onTogglePauseRecording,
  onStopRecording,
  onSelectSpotlight,
  onQuickStart,
}: StudioDeckProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedSpotlights, setFailedSpotlights] = useState<Record<string, boolean>>({});

  const isRecordingActive = recStatus === 'recording' || recStatus === 'paused';

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: Live Broadcast & Real-Time Recording Console */}
      <div className="lg:col-span-7 relative overflow-hidden rounded-xl border border-white/10 bg-[#13161D] flex flex-col justify-between min-h-[320px]">
        {/* Subtle studio photography backdrop with measured scrim */}
        {!heroImgFailed && (
          <img
            src="/src/assets/images/hero_broadcast_studio_1797008426960.jpg"
            alt="Studio di trasmissione radiofonica OndaFM"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none select-none"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0D1016] via-[#13161D]/90 to-[#13161D]/75 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 p-6 sm:p-7 flex flex-col justify-between h-full gap-6">
          {/* Top metadata & station identity */}
          {currentStation ? (
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`w-14 h-14 rounded-lg border flex items-center justify-center font-display text-lg font-bold tracking-tight shrink-0 ${getStationTone(
                    currentStation.name,
                  )}`}
                >
                  {getStationMonogram(currentStation.name)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span>{currentStation.country}</span>
                    {currentStation.city && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{currentStation.city}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{currentStation.genre}</span>
                    {currentStation.bitrate ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {currentStation.bitrate} kbps
                        </span>
                      </>
                    ) : null}
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50 truncate mt-1">
                    {currentStation.name}
                  </h1>
                  {nowPlaying ? (
                    <p className="text-sm text-orange-300/95 truncate mt-1">
                      In onda: {nowPlaying}
                    </p>
                  ) : (
                    <p className="text-sm text-zinc-400 truncate mt-1">
                      {status === 'playing'
                        ? 'Trasmissione in diretta pronta per la registrazione'
                        : status === 'loading'
                          ? 'Connessione allo stream in corso...'
                          : status === 'paused'
                            ? 'Riproduzione in pausa'
                            : 'Seleziona Play per ascoltare la diretta'}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onToggleFavorite(currentStation)}
                aria-label={isFavorite ? 'Rimuovi dai preferiti' : 'Salva nei preferiti'}
                className={`p-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-500 ${
                  isFavorite
                    ? 'border-orange-500/40 bg-orange-500/15 text-orange-400'
                    : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-100 hover:border-white/20'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2 max-w-xl">
              <p className="text-xs font-medium text-orange-400 tracking-wide">
                Diretta Mondiale e Studio di Registrazione
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50 [text-wrap:balance]">
                Radio italiane, americane, canadesi e Country in un’unica console.
              </h1>
              <p className="text-sm text-zinc-300 leading-relaxed">
                Scegli qualsiasi emittente dalla directory qui sotto, visualizza lo spettro audio in diretta e registra ogni brano in tempo reale.
              </p>
            </div>
          )}

          {/* Error alert if stream fails */}
          {errorMessage && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg border border-red-500/30 bg-red-950/40 text-xs text-red-200"
            >
              {errorMessage}
            </div>
          )}

          {/* Real-time Audio Spectrum */}
          <div className="border-t border-b border-white/8 py-3">
            <SpectrumVisualizer
              analyser={analyser}
              status={status}
              isRecording={recStatus === 'recording'}
            />
          </div>

          {/* Transport + Real-Time Recording Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {currentStation ? (
                <button
                  type="button"
                  onClick={onTogglePlayPause}
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-300"
                >
                  {status === 'loading' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : status === 'playing' ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  <span>
                    {status === 'loading'
                      ? 'Connessione'
                      : status === 'playing'
                        ? 'Pausa'
                        : 'Ascolta Live'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onQuickStart}
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-300"
                >
                  <Radio className="w-4 h-4" />
                  <span>Sintonizza Subito</span>
                </button>
              )}

              {/* Real-Time Recording Controls */}
              {currentStation && !isRecordingActive && (
                <button
                  type="button"
                  onClick={onStartRecording}
                  disabled={status !== 'playing'}
                  title={
                    status === 'playing'
                      ? 'Avvia registrazione audio in tempo reale'
                      : 'Avvia la riproduzione per registrare'
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed text-red-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-red-400"
                >
                  <Mic className="w-4 h-4 text-red-400" />
                  <span>Registra Live</span>
                </button>
              )}

              {isRecordingActive && (
                <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-red-500/50 bg-red-950/60">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      recStatus === 'recording' ? 'bg-red-500 animate-pulse' : 'bg-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-xs font-semibold text-red-100 tabular-nums whitespace-nowrap">
                    {recStatus === 'recording' ? 'REC' : 'PAUSA'} {formatDuration(recSeconds)}
                  </span>
                  <span className="font-mono text-xs text-red-200/75 tabular-nums whitespace-nowrap hidden sm:inline">
                    · {formatBytes(recBytes)}
                  </span>
                  <button
                    type="button"
                    onClick={onTogglePauseRecording}
                    aria-label={
                      recStatus === 'recording' ? 'Pausa registrazione' : 'Riprendi registrazione'
                    }
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-zinc-100 transition-colors cursor-pointer"
                  >
                    {recStatus === 'recording' ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Disc className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onStopRecording}
                    aria-label="Ferma e salva registrazione"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-500 hover:bg-red-400 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Salva</span>
                  </button>
                </div>
              )}
            </div>

            {/* Volume Control */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Riattiva audio' : 'Silenzia audio'}
                className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 transition-colors cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="w-24 studio-slider"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right: 3 Curated Editorial Region & Genre Spotlights */}
      <div className="lg:col-span-5 flex flex-col justify-between gap-3">
        {SPOTLIGHTS.map((item) => {
          const imgFailed = Boolean(failedSpotlights[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSpotlight(item.id)}
              className="group flex-1 text-left flex items-center gap-4 p-3.5 rounded-xl border border-white/10 bg-[#13161D] hover:bg-[#181C25] hover:border-white/20 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-500"
            >
              <div
                className={`w-20 h-20 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-gradient-to-br ${item.fallbackBg} flex items-center justify-center`}
              >
                {!imgFailed ? (
                  <img
                    src={item.image}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedSpotlights((prev) => ({...prev, [item.id]: true}))
                    }
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <Radio className="w-6 h-6 text-zinc-400" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-semibold text-zinc-100 group-hover:text-orange-400 transition-colors truncate">
                  {item.title}
                </h2>
                <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                  {item.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
