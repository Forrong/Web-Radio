import {useEffect, useRef} from 'react';
import type {PlayerStatus} from '../types/radio';

interface SpectrumVisualizerProps {
  analyser: AnalyserNode | null;
  status: PlayerStatus;
  isRecording: boolean;
}

export function SpectrumVisualizer({analyser, status, isRecording}: SpectrumVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    const barCount = 48;
    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(64);

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (analyser && status === 'playing' && !prefersReducedMotion) {
        analyser.getByteFrequencyData(dataArray);
      }

      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i++) {
        let norm = 0.06;
        if (status === 'playing' && analyser) {
          if (prefersReducedMotion) {
            norm = 0.25 + ((i * 7) % 5) * 0.08;
          } else {
            const binIdx = Math.min(dataArray.length - 1, Math.floor((i / barCount) * (dataArray.length * 0.72)));
            norm = Math.max(0.06, dataArray[binIdx] / 255);
          }
        } else if (status === 'loading') {
          norm = 0.12;
        }

        const barHeight = Math.max(3, norm * (height - 4));
        const x = i * (barWidth + gap);
        const y = height - barHeight;

        if (isRecording) {
          ctx.fillStyle = norm > 0.55 ? 'rgba(239, 68, 68, 0.92)' : 'rgba(249, 115, 22, 0.72)';
        } else if (status === 'playing') {
          ctx.fillStyle = norm > 0.6 ? 'rgba(249, 115, 22, 0.95)' : 'rgba(244, 244, 246, 0.36)';
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 1.5);
        ctx.fill();
      }

      if (status === 'playing' && !prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [analyser, status, isRecording]);

  return (
    <div className="w-full h-14 flex items-end" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
