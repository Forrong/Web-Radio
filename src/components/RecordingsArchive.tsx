import {Download, FileAudio, Mic, Pause, Play, Radio, Trash2} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import type {RecordedClip} from '../types/radio';
import {
  convertBlobToWav,
  formatBytes,
  formatDuration,
  triggerBlobDownload,
} from '../utils/audioExport';

interface RecordingsArchiveProps {
  clips: RecordedClip[];
  onDeleteClip: (id: string) => void;
  onRenameClip: (id: string, nextTitle: string) => void;
  onExploreStations: () => void;
}

export function RecordingsArchive({
  clips,
  onDeleteClip,
  onRenameClip,
  onExploreStations,
}: RecordingsArchiveProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playbackTime, setPlaybackTime] = useState<number>(0);
  const [playbackDuration, setPlaybackDuration] = useState<number>(0);
  const [exportingWavId, setExportingWavId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState<string>('');

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;

    const onTimeUpdate = () => setPlaybackTime(audio.currentTime);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration)) {
        setPlaybackDuration(audio.duration);
      }
    };
    const onEnded = () => {
      setPlayingId(null);
      setPlaybackTime(0);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.pause();
      if (audio.src.startsWith('blob:')) {
        URL.revokeObjectURL(audio.src);
      }
    };
  }, []);

  const handleTogglePlay = (clip: RecordedClip) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playingId === clip.id) {
      audio.pause();
      setPlayingId(null);
      return;
    }

    if (audio.src.startsWith('blob:')) {
      URL.revokeObjectURL(audio.src);
    }

    const url = URL.createObjectURL(clip.blob);
    audio.src = url;
    setPlaybackTime(0);
    setPlaybackDuration(clip.durationSec);
    audio.play().catch(() => {});
    setPlayingId(clip.id);
  };

  const handleSeek = (val: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = val;
    setPlaybackTime(val);
  };

  const handleDownloadOriginal = (clip: RecordedClip) => {
    const ext = clip.mimeType.includes('mp4')
      ? 'm4a'
      : clip.mimeType.includes('ogg')
        ? 'ogg'
        : 'webm';
    const safeName = clip.title.replace(/[^a-zA-Z0-9._-]+/g, '_');
    triggerBlobDownload(clip.blob, `${safeName}.${ext}`);
  };

  const handleDownloadWav = async (clip: RecordedClip) => {
    setExportingWavId(clip.id);
    try {
      const wavBlob = await convertBlobToWav(clip.blob);
      const safeName = clip.title.replace(/[^a-zA-Z0-9._-]+/g, '_');
      triggerBlobDownload(wavBlob, `${safeName}.wav`);
    } finally {
      setExportingWavId(null);
    }
  };

  if (clips.length === 0) {
    return (
      <section className="rounded-xl border border-white/10 bg-[#13161D] p-10 text-center flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 rounded-xl border border-white/10 bg-white/5 flex items-center justify-center text-zinc-300">
          <Mic className="w-5 h-5" />
        </div>
        <div className="max-w-md space-y-1.5">
          <h2 className="font-display text-xl font-semibold text-zinc-100">
            Nessuna registrazione salvata
          </h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Sintonizza una qualsiasi emittente e premi Registra Live nella console in alto per catturare l’audio in tempo reale direttamente nel tuo browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onExploreStations}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
        >
          <Radio className="w-4 h-4" />
          <span>Esplora le Stazioni</span>
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/8 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-100">
            Archivio Registrazioni
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            Clip acquisite in tempo reale e salvate localmente sul tuo dispositivo, pronte per l’esportazione in WebM o WAV.
          </p>
        </div>
        <span className="font-mono text-xs text-zinc-400 tabular-nums">
          {clips.length} {clips.length === 1 ? 'registrazione' : 'registrazioni'}
        </span>
      </div>

      <div className="divide-y divide-white/8 rounded-xl border border-white/10 bg-[#13161D] overflow-hidden">
        {clips.map((clip) => {
          const isPlaying = playingId === clip.id;
          const isEditing = editingId === clip.id;
          const dateLabel = new Date(clip.createdAt).toLocaleString('it-IT', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          });

          return (
            <div
              key={clip.id}
              className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => handleTogglePlay(clip)}
                  aria-label={isPlaying ? 'Pausa clip' : 'Riproduci clip'}
                  className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    isPlaying
                      ? 'bg-orange-500 text-zinc-950'
                      : 'bg-white/8 hover:bg-white/15 text-zinc-100 border border-white/10'
                  }`}
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (draftTitle.trim()) {
                          onRenameClip(clip.id, draftTitle.trim());
                        }
                        setEditingId(null);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        autoFocus
                        onBlur={() => {
                          if (draftTitle.trim()) {
                            onRenameClip(clip.id, draftTitle.trim());
                          }
                          setEditingId(null);
                        }}
                        className="px-2.5 py-1 rounded bg-zinc-900 border border-orange-500/50 text-sm text-zinc-100 focus:outline-none w-full max-w-sm"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(clip.id);
                        setDraftTitle(clip.title);
                      }}
                      title="Clicca per rinominare"
                      className="text-left font-medium text-zinc-100 hover:text-orange-400 transition-colors truncate block max-w-full cursor-pointer"
                    >
                      {clip.title}
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-1">
                    <span>{clip.stationName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{clip.stationCountry}</span>
                    <span aria-hidden="true">·</span>
                    <span>{dateLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatDuration(clip.durationSec)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(clip.sizeBytes)}</span>
                  </div>

                  {isPlaying && (
                    <div className="mt-3 flex items-center gap-3 max-w-md">
                      <span className="font-mono text-xs text-orange-300 tabular-nums">
                        {formatDuration(Math.floor(playbackTime))}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(1, playbackDuration || clip.durationSec)}
                        step={0.1}
                        value={playbackTime}
                        onChange={(e) => handleSeek(Number(e.target.value))}
                        className="flex-1 studio-slider"
                      />
                      <span className="font-mono text-xs text-zinc-400 tabular-nums">
                        {formatDuration(Math.floor(playbackDuration || clip.durationSec))}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadOriginal(clip)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Scarica Audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadWav(clip)}
                  disabled={exportingWavId === clip.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-orange-500/30 bg-orange-500/10 hover:bg-orange-500/20 disabled:opacity-50 text-xs font-medium text-orange-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileAudio className="w-3.5 h-3.5" />
                  <span>{exportingWavId === clip.id ? 'Conversione...' : 'Esporta WAV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (playingId === clip.id && audioRef.current) {
                      audioRef.current.pause();
                      setPlayingId(null);
                    }
                    onDeleteClip(clip.id);
                  }}
                  aria-label="Elimina registrazione"
                  className="p-2 rounded-lg border border-white/10 hover:border-red-500/40 hover:bg-red-500/10 text-zinc-400 hover:text-red-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
