import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { BlockList, isIP } from 'node:net';

export const VISITOR_WINDOW_DAYS = 7;
const MAX_TOTAL_VISITS = 10_000_000;
const MAX_DAILY_VISITS = 2500;
const DAY = 86_400_000;
const GEO_CACHE_TTL_MS = 7 * DAY;
const MAX_BODY = 256;
const ORIGINS = new Set([
  'https://evanbartkowski.com',
  'https://personal-website-7d04c.web.app',
  'https://personal-website-7d04c.firebaseapp.com',
]);
const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
// Cloudflare's published edge networks, verified 2026-11-03. Refresh this
// snapshot from these official endpoints when Cloudflare updates its ranges:
// https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6
// A forwarding header alone is never evidence that Cloudflare sent a request.
const cloudflareEdges = new BlockList();
for (const cidr of [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
]) {
  const [network, prefix] = cidr.split('/');
  cloudflareEdges.addSubnet(network, Number(prefix), isIP(network) === 6 ? 'ipv6' : 'ipv4');
}

function sendJSON(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    ...headers,
  });
  res.end(JSON.stringify(body));
}

function localOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      && !url.username && !url.password && url.origin === value;
  } catch { return false; }
}

function normalizeAddress(value) {
  let address = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (address.startsWith('::ffff:') && isIP(address.slice(7)) === 4) address = address.slice(7);
  return address.length <= 45 && isIP(address) ? address : null;
}

function addressOf(req, allowLocal) {
  // req.ip is supplied by the managed Functions framework. Do not parse
  // X-Forwarded-For or use an arbitrary visitor-supplied forwarding chain.
  const address = normalizeAddress(req.ip || (allowLocal ? req.socket?.remoteAddress : null));
  if (!address) return null;
  const family = isIP(address) === 6 ? 'ipv6' : 'ipv4';
  if (!cloudflareEdges.check(address, family)) return address;
  // The custom domain reaches Firebase through Cloudflare. Count the verified
  // edge's single connecting address, not its changing data-center address.
  // Never fall back to plotting the edge when that address is unavailable.
  const connecting = normalizeAddress(req.headers?.['cf-connecting-ip']);
  return connecting && isPublicVisitorAddress(connecting) ? connecting : null;
}

export function visitorRequestAddress(req, {allowLocal = false} = {}) {
  return addressOf(req, allowLocal);
}

export function isPublicVisitorAddress(address) {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224
      || a === 100 && b >= 64 && b <= 127
      || a === 169 && b === 254
      || a === 172 && b >= 16 && b <= 31
      || a === 192 && (b === 168 || b === 0 || b === 2)
      || a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)
      || a === 203 && b === 0 && c === 113);
  }
  // Only globally routed IPv6 space; reject local, multicast, mapped and
  // documentation addresses rather than sending them to a third party.
  return isIP(address) === 6 && /^[23]/i.test(address) && !/^2001:0?db8:/i.test(address);
}

export function createDailyVisitorHasher(secret) {
  return (address, day) => {
    const value = typeof secret === 'function' ? secret() : secret;
    if (typeof value !== 'string' || value.length < 32) throw new Error('Visitor hashing is not configured.');
    return createHmac('sha256', value).update(`portfolio-visitors\0${day}\0${address}`).digest('hex');
  };
}

export function createGeoCacheHasher(secret) {
  return address => {
    const value = typeof secret === 'function' ? secret() : secret;
    if (typeof value !== 'string' || value.length < 32) throw new Error('Visitor hashing is not configured.');
    return createHmac('sha256', value).update(`portfolio-visitor-geo\0${address}`).digest('hex');
  };
}

function cleanPlace(value) {
  if (typeof value !== 'string' || value.length > 150 || /\d/.test(value) || isIP(value)) return '';
  return value.normalize('NFKC').replace(/[^\p{L}\p{M}\s.'()-]/gu, '').trim().slice(0, 70);
}

function formatPointLabel(raw, country) {
  const city = cleanPlace(raw.city);
  const region = cleanPlace(raw.region);
  const parts = city && region
    ? [city, region]
    : city
      ? [city, country]
      : region
        ? [region, country]
        : [country];
  return [...new Set(parts.filter(Boolean))].join(', ') || country;
}

export function visitorLocation(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const latitude = raw.latitude ?? raw.lat;
  const longitude = raw.longitude ?? raw.lon;
  if (![latitude, longitude].every(value => typeof value === 'number' || typeof value === 'string' && value.trim())) return null;
  const lat = Number(latitude);
  const lon = Number(longitude);
  const countryCode = String(raw.country_code ?? raw.countryCode ?? '').toUpperCase();
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180
      || lat === 0 && lon === 0
      || !/^[A-Z]{2}$/.test(countryCode) || countryCode === 'ZZ') return null;
  const country = countryNames.of(countryCode);
  if (!country || country === countryCode) return null;
  // Quantize public locations to ~1 degree regional cells (~110 km) so maps
  // stay city/region-level without ever exposing exact personal coordinates.
  const latCell = Math.min(179, Math.max(0, Math.floor(lat + 90)));
  const lonCell = Math.min(359, Math.max(0, Math.floor(lon + 180)));
  const publicLabel = formatPointLabel(raw, country);
  const publicPoint = {
    id: `${countryCode}:r:${latCell}:${lonCell}`,
    label: publicLabel,
    country,
    countryCode,
    lat: latCell - 89.5,
    lon: lonCell - 179.5,
  };
  const label = [...new Set([cleanPlace(raw.city), cleanPlace(raw.region), country].filter(Boolean))].join(', ');
  return {
    publicPoint,
    current: {
      label, country, countryCode,
      lat: Math.round(lat * 10) / 10,
      lon: Math.round(lon * 10) / 10,
      accuracy: 'approximate',
      accuracyRadiusKm: Math.max(50, Math.min(1000, Number(raw.accuracy) || 50)),
    },
  };
}

async function boundedJSON(response, maxBytes = 8192) {
  if (!response.ok) { await response.body?.cancel(); return null; }
  const length = Number(response.headers.get('content-length'));
  if (Number.isFinite(length) && length > maxBytes) { await response.body?.cancel(); return null; }
  const reader = response.body?.getReader();
  if (!reader) return null;
  let size = 0;
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return null; }
}

// Only platform-validated public addresses reach these fixed HTTPS endpoints.
// Provider responses and addresses are never logged or persisted.
export function createGeoJSLocator({ fetchImpl = globalThis.fetch, timeoutMs = 2500 } = {}) {
  return async address => {
    if (!isPublicVisitorAddress(address)) return null;
    const response = await fetchImpl(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(address)}.json`, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return boundedJSON(response);
  };
}

export function createVisitorLocator({ fetchImpl = globalThis.fetch, timeoutMs = 2500 } = {}) {
  const primary = createGeoJSLocator({ fetchImpl, timeoutMs });
  return async address => {
    if (!isPublicVisitorAddress(address)) return null;
    try {
      const result = await primary(address);
      if (visitorLocation(result)) return result;
    } catch { /* The independent provider can recover a timeout or outage. */ }
    try {
      const response = await fetchImpl(`https://ipwho.is/${encodeURIComponent(address)}`, {
        headers: { Accept: 'application/json' }, redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      const result = await boundedJSON(response);
      return result?.success !== false && visitorLocation(result) ? result : null;
    } catch { return null; }
  };
}

async function readEmptyBody(req) {
  const contentType = String(req.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') return { status: 415, error: 'Send application/json.' };
  const declared = Number(req.headers?.['content-length']);
  if (Number.isFinite(declared) && declared > MAX_BODY) return { status: 413, error: 'Visitor request is too large.' };
  let raw;
  if (Buffer.isBuffer(req.rawBody)) raw = req.rawBody;
  else if (req.rawBody !== undefined) return { status: 400, error: 'Invalid visitor request.' };
  else {
    const parts = [];
    let size = 0;
    for await (const part of req) {
      const bytes = Buffer.isBuffer(part) ? part : Buffer.from(part);
      size += bytes.length;
      if (size > MAX_BODY) return { status: 413, error: 'Visitor request is too large.' };
      parts.push(bytes);
    }
    raw = Buffer.concat(parts);
  }
  if (raw.length > MAX_BODY) return { status: 413, error: 'Visitor request is too large.' };
  try {
    const value = JSON.parse(raw.toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length) throw new Error();
    return null;
  } catch { return { status: 400, error: 'Visitor request must be an empty JSON object.' }; }
}

function boundedSet(map, key, value, max) {
  if (!map.has(key) && map.size >= max) map.delete(map.keys().next().value);
  map.set(key, value);
}

function sanitizeStoredLabel(value, country) {
  if (typeof value !== 'string') return country;
  const cleaned = value.split(',').map(cleanPlace).filter(Boolean);
  return [...new Set(cleaned)].join(', ').slice(0, 120) || country;
}

function decodePointId(id) {
  if (typeof id !== 'string') return null;
  const regional = /^([A-Z]{2}):r:(\d{1,3}):(\d{1,3})$/.exec(id);
  if (regional) {
    const [, code, latStr, lonStr] = regional;
    const latCell = Number(latStr);
    const lonCell = Number(lonStr);
    if (latCell > 179 || lonCell > 359) return null;
    const country = countryNames.of(code);
    if (!country || country === code) return null;
    return { id, code, country, lat: latCell - 89.5, lon: lonCell - 179.5, regional: true };
  }
  const legacy = /^([A-Z]{2}):(\d{1,2}):(\d{1,2})$/.exec(id);
  if (legacy) {
    const [, code, latStr, lonStr] = legacy;
    const latCell = Number(latStr);
    const lonCell = Number(lonStr);
    if (latCell > 35 || lonCell > 71) return null;
    const country = countryNames.of(code);
    if (!country || country === code) return null;
    return { id, code, country, lat: latCell * 5 - 87.5, lon: lonCell * 5 - 177.5, regional: false };
  }
  return null;
}

function cleanIps(list, max = 50) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const ip = normalizeAddress(item);
    if (!ip || !isPublicVisitorAddress(ip) || seen.has(ip)) continue;
    seen.add(ip);
    out.push(ip);
    if (out.length >= max) break;
  }
  return out;
}

function publicSummary(value) {
  if (!value || !Array.isArray(value.points)) throw new Error('Invalid aggregate result.');
  const points = value.points.slice(0, 100).flatMap(point => {
    const decoded = decodePointId(point?.id);
    if (!decoded) return [];
    const visits = Number.isSafeInteger(point.visits) && point.visits > 0 ? Math.min(MAX_TOTAL_VISITS, point.visits) : 0;
    if (!visits) return [];
    const label = decoded.regional ? sanitizeStoredLabel(point.label, decoded.country) : decoded.country;
    // Public snapshots, including the local preview, never contain address lists.
    return [{
      id: decoded.id, label, country: decoded.country, countryCode: decoded.code,
      lat: decoded.lat, lon: decoded.lon, visits,
    }];
  });
  return { points, totalVisits: Number.isSafeInteger(value.totalVisits) && value.totalVisits >= 0 ? Math.min(MAX_TOTAL_VISITS, value.totalVisits) : 0 };
}

export function createVisitorHandler({
  store,
  geolocate = createVisitorLocator(),
  hashVisitor,
  hashGeo,
  env = process.env,
  allowLocal = false,
  now = Date.now,
  summaryCacheMs = 30_000,
  geoCacheMs = 3_600_000,
  failedGeoCacheMs = 15_000,
  maxRequestsPerMinute = 30,
  maxGlobalRequestsPerMinute = 240,
  logger = () => {},
} = {}) {
  const hash = hashVisitor || createDailyVisitorHasher(() => env.VISITOR_HASH_SALT);
  const geoHash = hashGeo || (hashVisitor ? address => hashVisitor(`geo:${address}`, 'cache') : createGeoCacheHasher(() => env.VISITOR_HASH_SALT));
  const locations = new Map();
  const visitors = new Map();
  const recentWrites = new Map();
  let globalWindow;
  let summary;
  let summaryPromise;
  let summaryRevision = 0;

  function permit(key, timestamp) {
    if (!globalWindow || timestamp - globalWindow.start >= 60_000) globalWindow = { start: timestamp, count: 0 };
    if (globalWindow.count >= maxGlobalRequestsPerMinute) return false;
    globalWindow.count++;
    let entry = visitors.get(key);
    if (!entry || timestamp - entry.start >= 60_000) entry = { start: timestamp, count: 0 };
    if (entry.count >= maxRequestsPerMinute) return false;
    entry.count++;
    boundedSet(visitors, key, entry, 1024);
    return true;
  }

  async function location(address, key, timestamp) {
    if (!address || !isPublicVisitorAddress(address)) return null;
    const cached = locations.get(key);
    if (cached && cached.expires > timestamp) return cached.promise;
    const persistentKey = (() => {
      try {
        const value = geoHash(address);
        return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : null;
      } catch { return null; }
    })();
    // Cache the promise too, so concurrent visits share one provider lookup.
    const entry = { expires: timestamp + geoCacheMs };
    entry.promise = (async () => {
      if (persistentKey && typeof store?.getCachedLocation === 'function') {
        try {
          const saved = await store.getCachedLocation(persistentKey, timestamp);
          if (saved?.publicPoint && saved?.current) return saved;
        } catch { /* Fall back to live lookup when cache read fails. */ }
      }
      const value = await Promise.resolve().then(() => geolocate(address)).then(visitorLocation).catch(() => null);
      if (!value) {
        // A short retry window prevents a transient provider outage from
        // leaving this network without a marker for an entire hour.
        entry.expires = now() + failedGeoCacheMs;
        return null;
      }
      if (persistentKey && typeof store?.setCachedLocation === 'function') {
        try {
          await store.setCachedLocation(persistentKey, value, now());
        } catch { /* Cache writes are best effort. */ }
      }
      return value;
    })();
    boundedSet(locations, key, entry, 512);
    return entry.promise;
  }

  async function getSummary(timestamp) {
    if (summary && timestamp - summary.at < summaryCacheMs) return summary.value;
    if (!summaryPromise || summaryPromise.revision !== summaryRevision) {
      const pending = { revision: summaryRevision };
      pending.promise = Promise.resolve().then(() => store.listPoints({ limit: 100, now: timestamp }))
        .then(publicSummary).then(value => {
          if (pending.revision === summaryRevision) summary = { at: timestamp, value };
          return value;
        })
        .finally(() => { if (summaryPromise === pending) summaryPromise = undefined; });
      summaryPromise = pending;
    }
    return summaryPromise.promise;
  }

  return async function handleVisitors(req, res, pathname) {
    const route = pathname ?? String(req.originalUrl || req.url || '').split('?')[0];
    if (route !== '/api/visitors') return false;
    const method = req.method;
    const origin = req.headers?.origin;
    if (req.headers?.['sec-fetch-site'] === 'cross-site'
      || origin !== undefined && !ORIGINS.has(origin) && !(allowLocal && localOrigin(origin))
      || method === 'POST' && !origin) {
      req.resume?.();
      sendJSON(res, 403, { error: 'Visitor requests must come from this portfolio.' });
      return true;
    }
    if (!['GET', 'POST'].includes(method)) {
      req.resume?.();
      sendJSON(res, 405, { error: 'Use GET or POST.' }, { Allow: 'GET, POST' });
      return true;
    }
    if (method === 'POST') {
      let invalid;
      try { invalid = await readEmptyBody(req); }
      catch { invalid = { status: 400, error: 'Invalid visitor request.' }; }
      if (invalid) { req.resume?.(); sendJSON(res, invalid.status, { error: invalid.error }); return true; }
    } else req.resume?.();

    try {
      if (!store || typeof store.listPoints !== 'function' || typeof store.recordVisit !== 'function') throw new Error();
      const timestamp = now();
      const day = new Date(timestamp).toISOString().slice(0, 10);
      const address = addressOf(req, allowLocal);
      const key = hash(address || 'unknown', day);
      if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)) throw new Error();
      if (!permit(key, timestamp)) {
        sendJSON(res, 429, { error: 'Visitor map is busy. Try again shortly.' }, { 'Retry-After': '60' });
        return true;
      }
      // Address lookups are separate from the shared summary and never record visits.
      const region = req.headers?.['x-map-region'];
      if (region !== undefined) {
        const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
        const expected = env.VISITOR_OWNER_DIGEST || '';
        if (method !== 'GET' || !token || !/^[a-f0-9]{64}$/.test(expected) ||
            !timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(expected, 'hex'))) {
          sendJSON(res,403,{error:'Map owner access required.'});
          return true;
        }
        if (!decodePointId(region)) {
          sendJSON(res,400,{error:'Invalid region.'});
          return true;
        }
        const since = new Date(timestamp - (VISITOR_WINDOW_DAYS - 1) * DAY).toISOString().slice(0,10);
        const recent = await store.listPoints({since,limit:100,now:timestamp});
        const point = recent.points.find(item => item.id === region);
        sendJSON(res,200,{region,ips:cleanIps(point?.ips)}, { Vary:'Authorization, X-Map-Region' });
        return true;
      }
      const trackingDisabled = req.headers?.dnt === '1' || req.headers?.['sec-gpc'] === '1';
      // Respect browser privacy signals without creating a geolocation lookup
      // or a persisted visit. The public aggregate remains readable.
      const geo = trackingDisabled ? null : await location(address, key, timestamp);
      let recorded = false;
      const safeIp = !trackingDisabled && address && isPublicVisitorAddress(address) ? address : null;
      if (method === 'POST' && geo && !recentWrites.has(key)) {
        const result = await store.recordVisit({ visitorId: key, day, point: geo.publicPoint, ip: safeIp, now: timestamp });
        recorded = result?.recorded === true;
        if (result?.limited) {
          sendJSON(res, 429, { error: 'Visitor map has reached its daily limit.' }, { 'Retry-After': '3600' });
          return true;
        }
        boundedSet(recentWrites, key, day, 2048);
        if (recorded || result?.ipAdded) { summary = undefined; summaryRevision++; }
      }
      const value = await getSummary(timestamp);
      sendJSON(res, 200, {
        ...value,
        current: geo?.current || null,
        currentIp: safeIp,
        locationStatus: trackingDisabled ? 'privacy' : geo ? 'located' : address && isPublicVisitorAddress(address) ? 'lookup_unavailable' : 'unknown_network',
        dataSource: 'live',
        historical: true,
        updatedAt: new Date(timestamp).toISOString(),
        ...(trackingDisabled ? { trackingDisabled: true } : {}),
        ...(method === 'POST' ? { recorded } : {}),
      });
    } catch {
      // Deliberately omit exception text: database/provider errors can contain
      // request addresses, queries or infrastructure details.
      try { logger('visitor_map_unavailable'); } catch { /* Logging is best effort. */ }
      sendJSON(res, 503, { error: 'Visitor map is temporarily unavailable.', code: 'map_unavailable' });
    }
    return true;
  };
}

// Local preview reads the same real records as the published site. A fixed
// read-only upstream prevents localhost from creating a second empty map or
// adding test visits. The current estimate is the preview server's network.
export function createVisitorPreviewHandler({ fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  return async function handleVisitorPreview(req, res, pathname) {
    if (pathname !== '/api/visitors') return false;
    req.resume?.();
    if (req.headers?.['sec-fetch-site'] === 'cross-site' || req.headers?.origin && !localOrigin(req.headers.origin)) {
      sendJSON(res, 403, { error: 'Visitor requests must come from the local preview.' });
      return true;
    }
    if (req.method !== 'GET') {
      sendJSON(res, 405, { error: 'Local preview only reads live visitor data.' }, { Allow: 'GET' });
      return true;
    }
    try {
      const headers = { Accept: 'application/json' };
      if (req.headers?.dnt === '1') headers.DNT = '1';
      if (req.headers?.['sec-gpc'] === '1') headers['Sec-GPC'] = '1';
      const response = await fetchImpl('https://evanbartkowski.com/api/visitors', {
        method: 'GET', headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await boundedJSON(response, 65_536);
      const value = publicSummary(data);
      const trackingDisabled = headers.DNT === '1' || headers['Sec-GPC'] === '1';
      const geography = !trackingDisabled && visitorLocation(data.current && { ...data.current, accuracy: data.current.accuracyRadiusKm });
      const current = geography ? {
        ...geography.current,
        label: String(data.current.label || '').split(',').map(cleanPlace).filter(Boolean).join(', ') || geography.current.country,
      } : null;
      const rawIp = normalizeAddress(data.currentIp);
      const currentIp = !trackingDisabled && rawIp && isPublicVisitorAddress(rawIp) ? rawIp : null;
      sendJSON(res, 200, {
        ...value, current, currentIp,
        locationStatus: trackingDisabled ? 'privacy' : current ? 'located' : ['lookup_unavailable', 'unknown_network'].includes(data.locationStatus) ? data.locationStatus : 'lookup_unavailable',
        dataSource: 'live-preview', historical: true,
        updatedAt: Number.isFinite(Date.parse(data.updatedAt)) ? data.updatedAt : new Date().toISOString(),
        ...(trackingDisabled ? { trackingDisabled: true } : {}),
      });
    } catch {
      sendJSON(res, 503, { error: 'Live visitor data could not be reached. Try Refresh shortly.', code: 'map_unavailable' });
    }
    return true;
  };
}

// Useful for local preview; no credentials or database network are required.
export function createMemoryVisitorStore({ maxDailyVisits = MAX_DAILY_VISITS, maxRegionsPerDay = 200 } = {}) {
  const days = new Map();
  const seen = new Map();
  const geoCache = new Map();
  return {
    async recordVisit({ visitorId, day, point, ip, now }) {
      for (const [id, expires] of seen) if (expires <= now) seen.delete(id);
      const safeIp = normalizeAddress(ip);
      const validIp = safeIp && isPublicVisitorAddress(safeIp) ? safeIp : null;
      if (seen.has(`${day}:${visitorId}`)) {
        const entry = days.get(day);
        const existing = entry?.points.get(point.id);
        if (validIp && existing && !cleanIps(existing.ips).includes(validIp)) {
          existing.ips = cleanIps([...(existing.ips || []), validIp]);
          return { recorded: false, ipAdded: true };
        }
        return { recorded: false };
      }
      let entry = days.get(day);
      if (!entry) entry = { points: new Map(), total: 0 };
      if (entry.total >= maxDailyVisits || !entry.points.has(point.id) && entry.points.size >= maxRegionsPerDay) return { recorded: false, limited: true };
      const previous = entry.points.get(point.id);
      const ips = cleanIps([...(previous?.ips || []), ...(validIp ? [validIp] : [])]);
      entry.points.set(point.id, { ...point, visits: (previous?.visits || 0) + 1, ...(ips.length ? { ips } : {}) });
      entry.total++;
      days.set(day, entry);
      seen.set(`${day}:${visitorId}`, Date.parse(day) + 2 * DAY);
      return { recorded: true };
    },
    async listPoints({ since, limit = 100, now }) {
      const today = new Date(now).toISOString().slice(0, 10);
      const points = new Map();
      let totalVisits = 0;
      for (const [day, entry] of days) {
        if (since && day < since || day > today) continue;
        totalVisits += entry.total;
        for (const point of entry.points.values()) {
          const prev = points.get(point.id);
          const ips = cleanIps([...(prev?.ips || []), ...(point.ips || [])]);
          points.set(point.id, { ...point, visits: (prev?.visits || 0) + point.visits, ...(ips.length ? { ips } : {}) });
        }
      }
      return { totalVisits, points: [...points.values()].sort((a, b) => b.visits - a.visits || a.id.localeCompare(b.id)).slice(0, Math.min(100, limit)) };
    },
    async getCachedLocation(geoKey, now) {
      const entry = geoCache.get(geoKey);
      if (!entry || entry.expires <= now) { geoCache.delete(geoKey); return null; }
      return entry.value;
    },
    async setCachedLocation(geoKey, value, now) {
      boundedSet(geoCache, geoKey, { expires: now + GEO_CACHE_TTL_MS, value }, 5000);
    },
  };
}
