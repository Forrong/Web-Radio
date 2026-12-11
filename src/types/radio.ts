export type RegionFilter = 'ALL' | 'IT' | 'NA' | 'US' | 'CA' | 'WORLD' | 'FAVORITES';

export type GenreFilter =
  | 'all'
  | 'country'
  | 'pop'
  | 'rock'
  | 'jazz'
  | 'news'
  | 'classical'
  | 'electronic';

export interface RadioStation {
  id: string;
  name: string;
  streamUrl: string;
  country: string;
  countryCode: string;
  city?: string;
  genre: string;
  tags: string[];
  bitrate?: number;
  codec?: string;
  homepage?: string;
  votes?: number;
  isHls?: boolean;
  isCustom?: boolean;
  featured?: boolean;
}

export interface RecordedClip {
  id: string;
  title: string;
  stationName: string;
  stationCountry: string;
  genre: string;
  createdAt: number;
  durationSec: number;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
}

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type RecordingStatus = 'idle' | 'recording' | 'paused';
