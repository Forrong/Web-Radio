import {X} from 'lucide-react';
import {useState} from 'react';
import type {RadioStation} from '../types/radio';

interface CustomStreamModalProps {
  open: boolean;
  onClose: () => void;
  onAddStation: (station: RadioStation) => void;
}

export function CustomStreamModal({open, onClose, onAddStation}: CustomStreamModalProps) {
  const [name, setName] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [country, setCountry] = useState('Italia');
  const [genre, setGenre] = useState('Radio Live');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = streamUrl.trim();
    if (!trimmedName) {
      setError('Inserisci un nome per la stazione.');
      return;
    }
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setError('Inserisci un URL http:// o https:// valido.');
        return;
      }
    } catch {
      setError('URL dello stream non valido.');
      return;
    }

    const codeMap: Record<string, string> = {
      Italia: 'IT',
      'Stati Uniti': 'US',
      Canada: 'CA',
      Mondo: 'WORLD',
    };

    const newStation: RadioStation = {
      id: `custom-${Date.now()}`,
      name: trimmedName,
      streamUrl: trimmedUrl,
      country,
      countryCode: codeMap[country] || 'WORLD',
      genre: genre.trim() || 'Radio Live',
      tags: [genre.trim().toLowerCase() || 'custom'],
      codec: trimmedUrl.toLowerCase().includes('.m3u8') ? 'HLS' : 'MP3',
      isHls: trimmedUrl.toLowerCase().includes('.m3u8'),
      isCustom: true,
    };

    onAddStation(newStation);
    setName('');
    setStreamUrl('');
    setError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-stream-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#13161D] p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="custom-stream-title" className="font-display text-lg font-bold text-zinc-100">
            Aggiungi Stream Personalizzato
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="station-name" className="block text-xs font-medium text-zinc-300">
              Nome Emittente
            </label>
            <input
              id="station-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Es. Radio Locale FM"
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="station-url" className="block text-xs font-medium text-zinc-300">
              URL Stream Audio (MP3, AAC, OGG o HLS .m3u8)
            </label>
            <input
              id="station-url"
              type="url"
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500 font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="station-country" className="block text-xs font-medium text-zinc-300">
                Paese
              </label>
              <select
                id="station-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
              >
                <option value="Italia">Italia</option>
                <option value="Stati Uniti">Stati Uniti</option>
                <option value="Canada">Canada</option>
                <option value="Mondo">Mondo</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="station-genre" className="block text-xs font-medium text-zinc-300">
                Genere
              </label>
              <input
                id="station-genre"
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Country, Rock, Pop..."
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-white/12 text-xs font-medium text-zinc-300 hover:bg-white/5 transition-colors cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-xs font-semibold text-zinc-950 transition-colors cursor-pointer"
            >
              Sintonizza e Salva
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
