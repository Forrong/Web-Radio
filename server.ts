import express from 'express';
import http from 'http';
import https from 'https';
import net from 'net';
import path from 'path';
import {Readable} from 'stream';
import {fileURLToPath} from 'url';
import {CURATED_STATIONS} from './src/data/curatedStations.ts';
import type {RadioStation} from './src/types/radio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const RADIO_BROWSER_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

interface RadioBrowserRaw {
  stationuuid: string;
  name: string;
  url: string;
  url_resolved: string;
  homepage: string;
  country: string;
  countrycode: string;
  state: string;
  tags: string;
  codec: string;
  bitrate: number;
  votes: number;
  hls: number;
  lastcheckok: number;
}

const COUNTRY_NAME_IT: Record<string, string> = {
  IT: 'Italia',
  US: 'Stati Uniti',
  CA: 'Canada',
  GB: 'Regno Unito',
  FR: 'Francia',
  DE: 'Germania',
  CH: 'Svizzera',
  ES: 'Spagna',
  JP: 'Giappone',
  BR: 'Brasile',
  AU: 'Australia',
};

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIP(lower)) {
    if (
      lower.startsWith('10.') ||
      lower.startsWith('127.') ||
      lower.startsWith('169.254.') ||
      lower.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(lower) ||
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    ) {
      return true;
    }
  }
  return false;
}

function validateStreamUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function normalizeGenre(tagsRaw: string): string {
  const tags = tagsRaw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  if (tags.length === 0) return 'Radio Live';
  const priority = [
    'country',
    'americana',
    'bluegrass',
    'pop',
    'rock',
    'jazz',
    'news',
    'talk',
    'classical',
    'electronic',
    'dance',
    'indie',
    'hits',
  ];
  for (const key of priority) {
    const found = tags.find((t) => t.toLowerCase().includes(key));
    if (found) {
      return found.charAt(0).toUpperCase() + found.slice(1);
    }
  }
  const first = tags[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function mapRadioBrowserStation(raw: RadioBrowserRaw): RadioStation | null {
  const streamUrl = (raw.url_resolved || raw.url || '').trim();
  if (!streamUrl || !validateStreamUrl(streamUrl)) return null;
  const code = (raw.countrycode || 'WORLD').toUpperCase();
  const tags = (raw.tags || '')
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  return {
    id: `rb-${raw.stationuuid}`,
    name: raw.name.trim(),
    streamUrl,
    country: COUNTRY_NAME_IT[code] || raw.country || code,
    countryCode: code,
    city: raw.state ? raw.state.trim() : undefined,
    genre: normalizeGenre(raw.tags || ''),
    tags,
    bitrate: raw.bitrate || 128,
    codec: raw.codec || (raw.hls ? 'HLS' : 'MP3'),
    homepage: raw.homepage || undefined,
    votes: raw.votes || 0,
    isHls: raw.hls === 1 || streamUrl.toLowerCase().includes('.m3u8'),
  };
}

// In-memory cache for Radio Browser queries (5 min TTL)
const stationsCache = new Map<string, {ts: number; items: RadioStation[]}>();
const CACHE_TTL_MS = 5 * 60 * 1000;

async function fetchFromRadioBrowser(params: URLSearchParams): Promise<RadioStation[]> {
  const cacheKey = params.toString();
  const cached = stationsCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.items;
  }

  for (const mirror of RADIO_BROWSER_MIRRORS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const url = `${mirror}/json/stations/search?${params.toString()}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'OndaFM-RadioStudio/1.0',
          Accept: 'application/json',
        },
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as RadioBrowserRaw[];
      if (!Array.isArray(data)) continue;
      const mapped = data
        .filter((s) => s.lastcheckok === 1 && s.name && (s.url_resolved || s.url))
        .map(mapRadioBrowserStation)
        .filter((s): s is RadioStation => Boolean(s));
      stationsCache.set(cacheKey, {ts: Date.now(), items: mapped});
      return mapped;
    } catch {
      clearTimeout(timer);
    }
  }
  return [];
}

function matchesTag(station: RadioStation, tag: string): boolean {
  if (!tag || tag === 'all') return true;
  const t = tag.toLowerCase();
  const combined = `${station.genre} ${station.tags.join(' ')} ${station.name}`.toLowerCase();
  if (t === 'country') {
    return (
      combined.includes('country') ||
      combined.includes('americana') ||
      combined.includes('bluegrass') ||
      combined.includes('nashville')
    );
  }
  if (t === 'pop') {
    return combined.includes('pop') || combined.includes('hits') || combined.includes('italiana');
  }
  if (t === 'rock') {
    return combined.includes('rock') || combined.includes('indie') || combined.includes('alternative');
  }
  if (t === 'jazz') {
    return combined.includes('jazz') || combined.includes('blues') || combined.includes('soul') || combined.includes('lounge');
  }
  if (t === 'news') {
    return combined.includes('news') || combined.includes('talk') || combined.includes('npr');
  }
  if (t === 'classical') {
    return combined.includes('classical') || combined.includes('classica');
  }
  if (t === 'electronic') {
    return combined.includes('electronic') || combined.includes('dance') || combined.includes('ambient');
  }
  return combined.includes(t);
}

function filterCurated(country: string, tag: string, q: string): RadioStation[] {
  const query = q.trim().toLowerCase();
  return CURATED_STATIONS.filter((st) => {
    if (country === 'IT' && st.countryCode !== 'IT') return false;
    if (country === 'US' && st.countryCode !== 'US') return false;
    if (country === 'CA' && st.countryCode !== 'CA') return false;
    if (country === 'NA' && !['US', 'CA'].includes(st.countryCode)) return false;
    if (country === 'WORLD' && ['IT', 'US', 'CA'].includes(st.countryCode)) return false;
    if (!matchesTag(st, tag)) return false;
    if (query) {
      const hay = `${st.name} ${st.country} ${st.city || ''} ${st.genre} ${st.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

app.get('/api/stations', async (req, res) => {
  const country = String(req.query.country || 'ALL').toUpperCase();
  const tag = String(req.query.tag || 'all').toLowerCase();
  const q = String(req.query.q || '').trim();
  const limit = Math.min(Math.max(Number(req.query.limit) || 60, 10), 120);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const curatedMatches = offset === 0 ? filterCurated(country, tag, q) : [];

  const rbQueries: URLSearchParams[] = [];
  const buildParams = (extra: Record<string, string>) => {
    const p = new URLSearchParams({
      hidebroken: 'true',
      order: 'votes',
      reverse: 'true',
      limit: String(limit),
      offset: String(offset),
      ...extra,
    });
    if (q) p.set('name', q);
    if (tag && tag !== 'all') p.set('tag', tag);
    return p;
  };

  if (country === 'IT' || country === 'US' || country === 'CA') {
    rbQueries.push(buildParams({countrycode: country}));
  } else if (country === 'NA') {
    rbQueries.push(buildParams({countrycode: 'US', limit: '35'}));
    rbQueries.push(buildParams({countrycode: 'CA', limit: '30'}));
  } else if (country === 'WORLD') {
    rbQueries.push(buildParams({}));
  } else {
    // ALL: query Italy + US + CA + global if no search query, or single broad search if searching
    if (q || (tag && tag !== 'all')) {
      rbQueries.push(buildParams({}));
    } else {
      rbQueries.push(buildParams({countrycode: 'IT', limit: '30'}));
      rbQueries.push(buildParams({countrycode: 'US', limit: '25'}));
      rbQueries.push(buildParams({countrycode: 'CA', limit: '20'}));
      rbQueries.push(buildParams({tag: 'country', limit: '20'}));
    }
  }

  let remoteStations: RadioStation[] = [];
  try {
    const results = await Promise.all(rbQueries.map((p) => fetchFromRadioBrowser(p)));
    remoteStations = results.flat();
    if (country === 'WORLD') {
      remoteStations = remoteStations.filter((s) => !['IT', 'US', 'CA'].includes(s.countryCode));
    }
  } catch {
    remoteStations = [];
  }

  // Merge and deduplicate by normalized name or stream URL
  const seenUrls = new Set<string>();
  const seenNames = new Set<string>();
  const merged: RadioStation[] = [];

  for (const st of [...curatedMatches, ...remoteStations]) {
    const normUrl = st.streamUrl.replace(/\/+$/, '').toLowerCase();
    const normName = st.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenUrls.has(normUrl) || (normName && seenNames.has(normName))) continue;
    seenUrls.add(normUrl);
    if (normName) seenNames.add(normName);
    merged.push(st);
  }

  res.json({
    stations: merged.slice(0, limit + curatedMatches.length),
    totalCurated: curatedMatches.length,
    totalRemote: remoteStations.length,
  });
});

function parsePlaylistFirstUrl(body: string, baseUrl: string): string | null {
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    // .pls format: File1=http://...
    const plsMatch = trimmed.match(/^File\d+=(https?:\/\/.+)$/i);
    if (plsMatch) return plsMatch[1].trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    try {
      return new URL(trimmed, baseUrl).toString();
    } catch {
      continue;
    }
  }
  return null;
}

function rewriteHlsPlaylist(body: string, baseUrl: string): string {
  return body
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." attributes inside tags like #EXT-X-KEY or #EXT-X-MAP
        return line.replace(/URI="([^"]+)"/g, (_m, uri) => {
          try {
            const abs = new URL(uri, baseUrl).toString();
            return `URI="/api/stream?url=${encodeURIComponent(abs)}"`;
          } catch {
            return `URI="${uri}"`;
          }
        });
      }
      try {
        const abs = new URL(trimmed, baseUrl).toString();
        return `/api/stream?url=${encodeURIComponent(abs)}`;
      } catch {
        return line;
      }
    })
    .join('\n');
}

async function fetchWithRedirects(
  targetUrl: string,
  maxRedirects = 5,
  extraHeaders: Record<string, string> = {},
): Promise<{response: Response; finalUrl: string}> {
  let current = targetUrl;
  for (let i = 0; i <= maxRedirects; i++) {
    const valid = validateStreamUrl(current);
    if (!valid) {
      throw new Error('URL stream non valido');
    }
    const response = await fetch(valid.toString(), {
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; OndaFM/1.0)',
        'Icy-MetaData': '0',
        ...extraHeaders,
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) throw new Error('Redirect senza destinazione');
      current = new URL(loc, valid).toString();
      continue;
    }
    return {response, finalUrl: valid.toString()};
  }
  throw new Error('Troppi redirect sullo stream');
}

app.get('/api/stream', async (req, res) => {
  const rawUrl = String(req.query.url || '');
  const valid = validateStreamUrl(rawUrl);
  if (!valid) {
    res.status(400).json({error: 'URL stream non valido o non consentito'});
    return;
  }

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  try {
    let {response, finalUrl} = await fetchWithRedirects(valid.toString());
    if (!response.ok) {
      res.status(502).json({error: `Stream non raggiungibile (${response.status})`});
      return;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const lowerUrl = finalUrl.toLowerCase();

    // Handle .pls / .m3u (non-HLS) playlists by resolving the underlying stream URL
    if (
      contentType.includes('scpls') ||
      contentType.includes('mpegurl') ||
      lowerUrl.endsWith('.pls') ||
      (lowerUrl.endsWith('.m3u') && !lowerUrl.endsWith('.m3u8'))
    ) {
      const text = await response.text();
      if (text.includes('#EXTM3U') && (text.includes('#EXT-X-') || lowerUrl.includes('.m3u8'))) {
        // Actually an HLS playlist
        const rewritten = rewriteHlsPlaylist(text, finalUrl);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-store');
        res.send(rewritten);
        return;
      }
      const nextUrl = parsePlaylistFirstUrl(text, finalUrl);
      if (nextUrl && validateStreamUrl(nextUrl)) {
        const resolved = await fetchWithRedirects(nextUrl);
        response = resolved.response;
        finalUrl = resolved.finalUrl;
      } else {
        res.status(502).json({error: 'Playlist radio vuota o non valida'});
        return;
      }
    }

    const finalContentType = (response.headers.get('content-type') || '').toLowerCase();
    // Handle HLS (.m3u8) playlists
    if (
      finalUrl.toLowerCase().includes('.m3u8') ||
      finalContentType.includes('mpegurl') ||
      finalContentType.includes('application/x-mpegurl') ||
      finalContentType.includes('application/vnd.apple.mpegurl')
    ) {
      const playlistText = await response.text();
      const rewritten = rewriteHlsPlaylist(playlistText, finalUrl);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rewritten);
      return;
    }

    // Raw audio/media segment or live continuous stream
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', finalContentType || 'audio/mpeg');
    const contentLength = response.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }

    if (!response.body) {
      res.status(502).end();
      return;
    }

    const nodeStream = Readable.fromWeb(response.body as unknown as import('stream/web').ReadableStream);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    req.on('close', () => {
      nodeStream.destroy();
    });
    if (!closed) {
      nodeStream.pipe(res);
    } else {
      nodeStream.destroy();
    }
  } catch {
    if (!res.headersSent) {
      res.status(502).json({error: 'Impossibile connettersi allo stream audio'});
    } else {
      res.end();
    }
  }
});

// Lightweight one-shot ICY metadata reader for live track title ("In onda")
function peekIcyTitle(streamUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const valid = validateStreamUrl(streamUrl);
    if (!valid || valid.toString().toLowerCase().includes('.m3u8')) {
      resolve(null);
      return;
    }

    let settled = false;
    const done = (val: string | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const client = valid.protocol === 'https:' ? https : http;
    const request = client.get(
      valid.toString(),
      {
        headers: {
          'User-Agent': 'OndaFM/1.0',
          'Icy-MetaData': '1',
        },
        timeout: 2500,
      },
      (resp) => {
        if (resp.statusCode && resp.statusCode >= 300 && resp.statusCode < 400 && resp.headers.location) {
          resp.destroy();
          const next = new URL(resp.headers.location, valid).toString();
          peekIcyTitle(next).then(done);
          return;
        }
        const metaint = Number(resp.headers['icy-metaint'] || 0);
        if (!metaint || Number.isNaN(metaint)) {
          resp.destroy();
          done(null);
          return;
        }
        let received = 0;
        const chunks: Buffer[] = [];
        resp.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          received += chunk.length;
          if (received >= metaint + 512) {
            resp.destroy();
            const full = Buffer.concat(chunks);
            const metaLenByte = full[metaint] || 0;
            const metaLen = metaLenByte * 16;
            if (metaLen > 0 && full.length >= metaint + 1 + metaLen) {
              const metaStr = full.slice(metaint + 1, metaint + 1 + metaLen).toString('utf8');
              const match = metaStr.match(/StreamTitle='([^']*)';/);
              done(match && match[1].trim() ? match[1].trim() : null);
            } else {
              done(null);
            }
          }
        });
        resp.on('error', () => done(null));
        resp.on('end', () => done(null));
      },
    );
    request.on('timeout', () => {
      request.destroy();
      done(null);
    });
    request.on('error', () => done(null));
  });
}

app.get('/api/now-playing', async (req, res) => {
  const rawUrl = String(req.query.url || '');
  try {
    const title = await peekIcyTitle(rawUrl);
    res.json({title});
  } catch {
    res.json({title: null});
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OndaFM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
