import Hls from 'hls.js';
import {useCallback, useEffect, useRef, useState} from 'react';
import type {PlayerStatus, RadioStation, RecordedClip, RecordingStatus} from '../types/radio';
import {saveRecording} from '../utils/audioExport';

interface UseRadioAudioOptions {
  onRecordingSaved: (clip: RecordedClip) => void;
}

export function useRadioAudio({onRecordingSaved}: UseRadioAudioOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const recDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recStartTimeRef = useRef<number>(0);
  const recAccumulatedMsRef = useRef<number>(0);
  const recStationRef = useRef<RadioStation | null>(null);

  const [currentStation, setCurrentStation] = useState<RadioStation | null>(null);
  const [status, setStatus] = useState<PlayerStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowPlaying, setNowPlaying] = useState<string | null>(null);
  const [volume, setVolumeState] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [recStatus, setRecStatus] = useState<RecordingStatus>('idle');
  const recStatusRef = useRef<RecordingStatus>('idle');
  const [recSeconds, setRecSeconds] = useState<number>(0);
  const [recBytes, setRecBytes] = useState<number>(0);

  const updateRecStatus = useCallback((next: RecordingStatus) => {
    recStatusRef.current = next;
    setRecStatus(next);
  }, []);

  // Initialize hidden <audio> element once
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'none';
    audioRef.current = audio;

    const handlePlaying = () => {
      setStatus('playing');
      setErrorMessage(null);
    };
    const handleWaiting = () => {
      setStatus((prev) => (prev === 'idle' || prev === 'paused' ? prev : 'loading'));
    };
    const handlePause = () => {
      setStatus((prev) => (prev === 'error' || prev === 'idle' ? prev : 'paused'));
    };
    const handleError = () => {
      setStatus('error');
      setErrorMessage('Stream temporaneamente non disponibile. Prova un’altra emittente.');
    };

    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
      audio.pause();
      audio.src = '';
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const ensureAudioGraph = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      const gain = ctx.createGain();
      gain.gain.value = isMuted ? 0 : volume;

      const recDest = ctx.createMediaStreamDestination();

      source.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);
      analyser.connect(recDest);

      audioCtxRef.current = ctx;
      sourceNodeRef.current = source;
      analyserRef.current = analyser;
      gainNodeRef.current = gain;
      recDestRef.current = recDest;
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }
  }, [isMuted, volume]);

  // Sync gain node with volume & mute
  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(
        isMuted ? 0 : volume,
        audioCtxRef.current.currentTime,
        0.02,
      );
    }
    if (audioRef.current) {
      audioRef.current.volume = 1; // Controlled via GainNode
    }
  }, [volume, isMuted]);

  const setVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolumeState(clamped);
    if (clamped > 0 && isMuted) {
      setIsMuted(false);
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const playStation = useCallback(
    async (station: RadioStation) => {
      const audio = audioRef.current;
      if (!audio) return;

      setCurrentStation(station);
      setStatus('loading');
      setErrorMessage(null);
      setNowPlaying(null);

      try {
        await ensureAudioGraph();

        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }

        audio.pause();
        const proxiedUrl = `/api/stream?url=${encodeURIComponent(station.streamUrl)}`;
        const looksLikeHls =
          Boolean(station.isHls) || station.streamUrl.toLowerCase().includes('.m3u8');

        if (looksLikeHls && Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: true,
          });
          hlsRef.current = hls;
          hls.loadSource(proxiedUrl);
          hls.attachMedia(audio);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            audio.play().catch(() => {
              setStatus('error');
              setErrorMessage('Riproduzione bloccata dal browser o stream offline.');
            });
          });
          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (data.fatal) {
              setStatus('error');
              setErrorMessage('Flusso HLS non raggiungibile al momento.');
            }
          });
        } else {
          audio.src = proxiedUrl;
          audio.load();
          await audio.play();
        }
      } catch {
        setStatus('error');
        setErrorMessage('Impossibile avviare lo stream. Riprova o seleziona un’altra radio.');
      }
    },
    [ensureAudioGraph],
  );

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentStation) return;

    if (status === 'playing' || status === 'loading') {
      audio.pause();
      if (hlsRef.current) {
        hlsRef.current.stopLoad();
      }
      setStatus('paused');
    } else {
      await playStation(currentStation);
    }
  }, [currentStation, playStation, status]);

  // Poll ICY metadata ("In onda ora") while playing
  useEffect(() => {
    if (!currentStation || status !== 'playing') return;
    let cancelled = false;

    const fetchNowPlaying = async () => {
      try {
        const res = await fetch(
          `/api/now-playing?url=${encodeURIComponent(currentStation.streamUrl)}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as {title?: string | null};
        if (!cancelled && data.title) {
          setNowPlaying(data.title);
        }
      } catch {
        // Ignore metadata fetch errors
      }
    };

    fetchNowPlaying();
    const interval = setInterval(fetchNowPlaying, 25000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [currentStation, status]);

  // Recording timer
  useEffect(() => {
    if (recStatus !== 'recording') return;
    const timer = setInterval(() => {
      const elapsed = recAccumulatedMsRef.current + (Date.now() - recStartTimeRef.current);
      setRecSeconds(Math.floor(elapsed / 1000));
    }, 250);
    return () => clearInterval(timer);
  }, [recStatus]);

  const startRecording = useCallback(async () => {
    if (!currentStation) return;
    await ensureAudioGraph();
    const recDest = recDestRef.current;
    if (!recDest) return;

    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    chunksRef.current = [];
    setRecBytes(0);
    setRecSeconds(0);
    recAccumulatedMsRef.current = 0;
    recStartTimeRef.current = Date.now();
    recStationRef.current = currentStation;

    const recorder = mimeType
      ? new MediaRecorder(recDest.stream, {mimeType, audioBitsPerSecond: 192000})
      : new MediaRecorder(recDest.stream);

    recorder.ondataavailable = (evt) => {
      if (evt.data && evt.data.size > 0) {
        chunksRef.current.push(evt.data);
        setRecBytes((prev) => prev + evt.data.size);
      }
    };

    recorder.onstop = async () => {
      const finalMime = recorder.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(chunksRef.current, {type: finalMime});
      const totalMs =
        recStatusRef.current === 'paused'
          ? recAccumulatedMsRef.current
          : recAccumulatedMsRef.current + (Date.now() - recStartTimeRef.current);
      const durationSec = Math.max(1, Math.round(totalMs / 1000));
      const st = recStationRef.current || currentStation;
      const now = new Date();
      const timeLabel = now.toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'});

      if (blob.size > 0) {
        const clip: RecordedClip = {
          id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: `${st.name} · ${timeLabel}`,
          stationName: st.name,
          stationCountry: st.country,
          genre: st.genre,
          createdAt: Date.now(),
          durationSec,
          mimeType: finalMime,
          sizeBytes: blob.size,
          blob,
        };
        await saveRecording(clip);
        onRecordingSaved(clip);
      }

      chunksRef.current = [];
      updateRecStatus('idle');
      setRecSeconds(0);
      setRecBytes(0);
      recAccumulatedMsRef.current = 0;
    };

    mediaRecorderRef.current = recorder;
    recorder.start(250);
    updateRecStatus('recording');
  }, [currentStation, ensureAudioGraph, onRecordingSaved, updateRecStatus]);

  const togglePauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recStatusRef.current === 'recording' && recorder.state === 'recording') {
      recorder.pause();
      recAccumulatedMsRef.current += Date.now() - recStartTimeRef.current;
      updateRecStatus('paused');
    } else if (recStatusRef.current === 'paused' && recorder.state === 'paused') {
      recStartTimeRef.current = Date.now();
      recorder.resume();
      updateRecStatus('recording');
    }
  }, [updateRecStatus]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  return {
    currentStation,
    status,
    errorMessage,
    nowPlaying,
    volume,
    isMuted,
    analyserNode: analyserRef.current,
    recStatus,
    recSeconds,
    recBytes,
    playStation,
    togglePlayPause,
    setVolume,
    toggleMute,
    startRecording,
    togglePauseRecording,
    stopRecording,
  };
}
