import { isIP } from 'node:net';

const DAY = 86_400_000;
const HEX = /^[a-f0-9]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const GEO_CACHE_TTL_MS = 7 * DAY;
const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

function cleanPlace(value) {
  if (typeof value !== 'string' || value.length > 150 || /\d/.test(value) || isIP(value)) return '';
  return value.normalize('NFKC').replace(/[^\p{L}\p{M}\s.'()-]/gu, '').trim().slice(0, 70);
}

function sanitizeLabel(value, country) {
  if (typeof value !== 'string') return country;
  const parts = value.split(',').map(cleanPlace).filter(Boolean);
  return [...new Set(parts)].join(', ').slice(0, 120) || country;
}

function validPoint(point) {
  if (!point || typeof point.id !== 'string') return false;
  const regional = /^([A-Z]{2}):r:(\d{1,3}):(\d{1,3})$/.exec(point.id);
  if (regional) {
    const [, countryCode, latStr, lonStr] = regional;
    const lat = Number(latStr);
    const lon = Number(lonStr);
    const country = countryNames.of(countryCode);
    return Boolean(country && country !== countryCode && countryCode === point.countryCode
      && lat <= 179 && lon <= 359
      && point.lat === lat - 89.5 && point.lon === lon - 179.5);
  }
  const legacy = /^([A-Z]{2}):(\d{1,2}):(\d{1,2})$/.exec(point.id);
  if (legacy) {
    const [, countryCode, latStr, lonStr] = legacy;
    const lat = Number(latStr);
    const lon = Number(lonStr);
    const country = countryNames.of(countryCode);
    return Boolean(country && country !== countryCode && countryCode === point.countryCode
      && lat <= 35 && lon <= 71
      && point.lat === lat * 5 - 87.5 && point.lon === lon * 5 - 177.5);
  }
  return false;
}

// Admin SDK only: browser clients must have no direct collection access.
// Enable Firestore TTL on expiresAt for visitor_seen and visitor_geo_cache.
// visitor_days stores aggregated regional/country counts permanently so both
// historical and new visits remain visible on the visitor map without storing raw IPs.
export function createVisitorStore({ db, maxDailyVisits = 2500, maxRegionsPerDay = 200, maxHistoryDays = 3650 } = {}) {
  if (!db || typeof db.runTransaction !== 'function') throw new Error('Visitor database is not configured.');
  const days = db.collection('visitor_days');
  const seen = db.collection('visitor_seen');
  const geoCache = db.collection('visitor_geo_cache');
  return {
    async recordVisit({ visitorId, day, point, now }) {
      if (!HEX.test(visitorId) || !DATE.test(day) || day !== new Date(now).toISOString().slice(0, 10) || !validPoint(point)) throw new Error('Invalid visitor record.');
      const dayStart = Date.parse(day);
      const seenRef = seen.doc(`${day}_${visitorId}`);
      const dayRef = days.doc(day);
      const country = countryNames.of(point.countryCode);
      const regional = point.id.includes(':r:');
      const safeLabel = regional ? sanitizeLabel(point.label, country) : country;
      return db.runTransaction(async transaction => {
        // All reads precede writes, including on transaction retries.
        const [seenDocument, dayDocument] = await Promise.all([transaction.get(seenRef), transaction.get(dayRef)]);
        if (seenDocument.exists) return { recorded: false };
        const value = dayDocument.exists ? dayDocument.data() : {};
        const count = Number.isSafeInteger(value.total) ? value.total : 0;
        const regions = value.regions && typeof value.regions === 'object' ? { ...value.regions } : {};
        if (count >= maxDailyVisits || !Object.hasOwn(regions, point.id) && Object.keys(regions).length >= maxRegionsPerDay) return { recorded: false, limited: true };
        const previous = regions[point.id];
        regions[point.id] = {
          id: point.id, label: safeLabel, country, countryCode: point.countryCode,
          lat: point.lat, lon: point.lon,
          visits: (Number.isSafeInteger(previous?.visits) ? previous.visits : 0) + 1,
        };
        transaction.set(seenRef, { expiresAt: new Date(dayStart + 2 * DAY) });
        transaction.set(dayRef, {
          day, total: count + 1, regions,
        });
        return { recorded: true };
      }, { maxAttempts: 3 });
    },
    async listPoints({ since, limit = 100, now }) {
      if (since !== undefined && !DATE.test(since) || !Number.isFinite(now)) throw new Error('Invalid visitor query.');
      const today = new Date(now).toISOString().slice(0, 10);
      let query = days.where('day', '<=', today);
      if (since) query = days.where('day', '>=', since).where('day', '<=', today);
      const snapshot = await query.orderBy('day', 'desc').limit(maxHistoryDays).get();
      const points = new Map();
      let totalVisits = 0;
      for (const document of snapshot.docs) {
        const value = document.data();
        if (!DATE.test(value.day) || since && value.day < since || value.day > today) continue;
        if (Number.isSafeInteger(value.total) && value.total > 0) totalVisits += Math.min(maxDailyVisits, value.total);
        const regions = value.regions && typeof value.regions === 'object' ? Object.values(value.regions).slice(0, maxRegionsPerDay) : [];
        for (const point of regions) {
          if (!validPoint(point) || !Number.isSafeInteger(point.visits) || point.visits <= 0) continue;
          const country = countryNames.of(point.countryCode);
          const regional = point.id.includes(':r:');
          const label = regional ? sanitizeLabel(point.label, country) : country;
          const previous = points.get(point.id);
          points.set(point.id, {
            id: point.id, country, countryCode: point.countryCode,
            lat: point.lat, lon: point.lon, label,
            visits: (previous?.visits || 0) + Math.min(maxDailyVisits, point.visits),
          });
        }
      }
      return { totalVisits, points: [...points.values()].sort((a, b) => b.visits - a.visits || a.id.localeCompare(b.id)).slice(0, Math.min(100, Math.max(1, limit))) };
    },
    async getCachedLocation(geoKey, now) {
      if (!HEX.test(geoKey) || !Number.isFinite(now)) return null;
      const doc = await geoCache.doc(geoKey).get();
      if (!doc.exists) return null;
      const data = doc.data();
      const expiresAt = typeof data?.expiresAt?.toMillis === 'function' ? data.expiresAt.toMillis() : data?.expiresAt instanceof Date ? data.expiresAt.getTime() : 0;
      if (expiresAt <= now || !validPoint(data?.publicPoint) || !data?.current || typeof data.current !== 'object') return null;
      const country = countryNames.of(data.publicPoint.countryCode);
      return {
        publicPoint: {
          id: data.publicPoint.id,
          label: sanitizeLabel(data.publicPoint.label, country),
          country,
          countryCode: data.publicPoint.countryCode,
          lat: data.publicPoint.lat,
          lon: data.publicPoint.lon,
        },
        current: {
          label: sanitizeLabel(data.current.label, country),
          country,
          countryCode: data.publicPoint.countryCode,
          lat: Math.round(Number(data.current.lat) * 10) / 10,
          lon: Math.round(Number(data.current.lon) * 10) / 10,
          accuracy: 'approximate',
          accuracyRadiusKm: Math.max(50, Math.min(1000, Number(data.current.accuracyRadiusKm) || 50)),
        },
      };
    },
    async setCachedLocation(geoKey, value, now) {
      if (!HEX.test(geoKey) || !Number.isFinite(now) || !validPoint(value?.publicPoint) || !value?.current) return;
      const country = countryNames.of(value.publicPoint.countryCode);
      await geoCache.doc(geoKey).set({
        publicPoint: {
          id: value.publicPoint.id,
          label: sanitizeLabel(value.publicPoint.label, country),
          country,
          countryCode: value.publicPoint.countryCode,
          lat: value.publicPoint.lat,
          lon: value.publicPoint.lon,
        },
        current: {
          label: sanitizeLabel(value.current.label, country),
          country,
          countryCode: value.publicPoint.countryCode,
          lat: Math.round(Number(value.current.lat) * 10) / 10,
          lon: Math.round(Number(value.current.lon) * 10) / 10,
          accuracy: 'approximate',
          accuracyRadiusKm: Math.max(50, Math.min(1000, Number(value.current.accuracyRadiusKm) || 50)),
        },
        expiresAt: new Date(now + GEO_CACHE_TTL_MS),
      });
    },
  };
}
