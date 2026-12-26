// Everything that talks to the network or to localStorage.

import { FORECAST_DAYS, PAST_DAYS, summarize } from './score.js';

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const LIFTRADAR = 'https://liftradar.eu/json/index.json';
const PHOTON = 'https://photon.komoot.io';
const HOURLY = 'temperature_2m,rain,showers,snowfall,snow_depth,weather_code,sunshine_duration,wind_gusts_10m';
// Open-Meteo counts every location as one call against 600 per minute and rejects URLs beyond a few thousand characters.
const RESORTS_PER_REQUEST = 50;
export const WEATHER_MAX_AGE = 60 * 60 * 1000;
// localStorage keys. The number changes with the shape of what is cached, so that entries written by an earlier
// version of the site are not read.
const WEATHER_KEY = 'schifoan:weather:5';
const REPORTS_KEY = 'schifoan:reports:3';
// LiftRadar asks clients to read its files at most once an hour.
const REPORTS_MAX_AGE = 60 * 60 * 1000;
// A failed download of the lift reports is tried again after this long.
const REPORTS_RETRY_AFTER = 60 * 1000;
// A lift report older than this says nothing about the coming days.
const REPORT_SHELF_LIFE = 3 * 24 * 60 * 60 * 1000;

export class HttpError extends Error {
  constructor(status) { super(`HTTP ${status}`); this.status = status; }
}

/** GET JSON with a timeout; network failures and timeouts are retried once, HTTP errors and caller aborts are not. */
async function getJson(url, { timeout = 15000, retries = 1, signal } = {}) {
  for (let attempt = 0; ; attempt++) {
    // One controller per attempt, aborted by the timeout or by the caller.
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, timeout);
    signal?.addEventListener('abort', abort);
    if (signal?.aborted) abort();
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new HttpError(res.status);
      return await res.json();
    } catch (err) {
      if (err instanceof HttpError || signal?.aborted || attempt >= retries) throw err;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
}

const store = {
  /** Drops what earlier versions of the site cached under other key numbers; forecasts are large. */
  tidy() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (/^schifoan:(weather|reports):/.test(key) && key !== WEATHER_KEY && key !== REPORTS_KEY) localStorage.removeItem(key);
      }
    } catch { /* blocked: nothing to tidy */ }
  },
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or blocked: just refetch next time */ } },
};
store.tidy();

/** Date and hour in the Alps at the given moment, whatever the visitor's own time zone. */
function alpineTime(moment) {
  const [date, time] = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' })
    .format(moment).split(' ');
  return { date, hour: Number(time.slice(0, 2)) };
}

export const alpineNow = () => alpineTime(new Date());

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function distanceKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  return 12742 * Math.asin(Math.sqrt(
    Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2));
}

export const loadResorts = () => getJson('data/resorts.json');

let reportsRequest = null; // { until, failed, promise }: the visit's current answer, also where localStorage is unavailable

/** Reports that are still young enough to say something about the coming days. */
const recentReports = (reports) => Object.fromEntries(Object.entries(reports ?? {})
  .filter(([, report]) => Date.now() - Date.parse(report.time) < REPORT_SHELF_LIFE));

/**
 * Live lift status and operator-reported snow depths, keyed by "country/id". Resolves to the last reports known,
 * or to {}, when LiftRadar is unreachable: the site then falls back to modelled snow and a typical season.
 */
export function loadReports() {
  if (!reportsRequest || Date.now() > reportsRequest.until) {
    const request = reportsRequest = { until: Date.now() + REPORTS_MAX_AGE, failed: false };
    request.promise = fetchReports().catch(() => {
      Object.assign(request, { until: Date.now() + REPORTS_RETRY_AFTER, failed: true });
      return recentReports(store.get(REPORTS_KEY)?.reports);
    });
  }
  return reportsRequest.promise;
}

/** Forget a failed download of the reports, so that the next loadReports() asks again at once. */
export function retryReports() {
  if (reportsRequest?.failed) reportsRequest = null;
}

async function fetchReports() {
  const cached = store.get(REPORTS_KEY);
  if (cached && Date.now() - cached.t < REPORTS_MAX_AGE) return cached.reports;
  // The reports are an extra: a slow LiftRadar must not hold the forecast back for long.
  const { resorts } = await getJson(LIFTRADAR, { timeout: 6000, retries: 0 });
  // Resorts with running lifts that report 0 cm have, as a rule, simply not filled the field in.
  const depth = (r, cm) => (cm == null || (cm === 0 && r.status === 'open') ? null : cm);
  const reports = recentReports(Object.fromEntries(resorts.map((r) => {
    const { date: day, hour } = alpineTime(new Date(r.checked_at));
    return [`${r.country}/${r.id}`, {
      status: r.status, time: r.checked_at, day, hour,
      mountain: depth(r, r.snow?.mountain_cm), valley: depth(r, r.snow?.valley_cm),
      open: r.lifts?.open ?? null, total: r.lifts?.total ?? null,
      avalanche: r.avalanche?.danger_level ?? null,
      sources: (r.source_details?.conditions ?? []).filter((s) => s.attribution_required !== false).map((s) => s.url),
    }];
  })));
  store.set(REPORTS_KEY, { t: Date.now(), reports });
  return reports;
}

/** One report for a resort that LiftRadar lists as several (linked ski areas). */
export function reportFor(resort, reports) {
  const parts = (resort.liftRadar ?? []).map((key) => reports[key]).filter(Boolean);
  if (parts.length < 2) return parts[0];
  const known = (key) => parts.map((p) => p[key]).filter((v) => v != null);
  // Lifts are counted over the parts that say how many of theirs run; a part without a report is not closed.
  const counted = parts.filter((p) => p.status !== 'no_report' && p.open != null && p.total != null);
  const sum = (key) => (counted.length ? counted.reduce((total, p) => total + p[key], 0) : null);
  const { time, day, hour } = parts.reduce((latest, p) => (Date.parse(p.time) > Date.parse(latest.time) ? p : latest));
  return {
    time, day, hour,
    status: parts.some((p) => p.status === 'open') ? 'open' : parts.every((p) => p.status === 'closed') ? 'closed' : 'no_report',
    mountain: known('mountain').length ? Math.max(...known('mountain')) : null,
    valley: known('valley').length ? Math.min(...known('valley')) : null,
    open: sum('open'), total: sum('total'),
    avalanche: known('avalanche').length ? Math.max(...known('avalanche')) : null,
    sources: [...new Set(parts.flatMap((p) => p.sources))],
  };
}

/**
 * Day summaries for the given resorts, from cache where fresh, otherwise from Open-Meteo.
 * @returns {Promise<Map<string, object>>} resort id -> summary (see summarize)
 */
export async function loadWeather(resorts, signal) {
  const { date: today, hour } = alpineNow();
  const cache = store.get(WEATHER_KEY) ?? {};
  for (const [id, entry] of Object.entries(cache)) {
    if (entry.today !== today || Date.now() - entry.t > WEATHER_MAX_AGE) delete cache[id];
  }
  const missing = resorts.filter((r) => !cache[r.id]);
  try {
    for (let i = 0; i < missing.length; i += RESORTS_PER_REQUEST) {
      const chunk = missing.slice(i, i + RESORTS_PER_REQUEST);
      const points = chunk.flatMap((r) => [r.base, r.top]);
      const params = new URLSearchParams({
        latitude: points.map((p) => p[0]), longitude: points.map((p) => p[1]), elevation: points.map((p) => p[2]),
        hourly: HOURLY, past_days: PAST_DAYS, forecast_days: FORECAST_DAYS, timezone: 'Europe/Berlin',
      });
      // Commas stay literal: percent-encoding them would triple their share of a URL that is already long.
      const locations = [await getJson(`${OPEN_METEO}?${params.toString().replaceAll('%2C', ',')}`, { signal })].flat();
      chunk.forEach((resort, n) => {
        const [base, top] = [locations[2 * n].hourly, locations[2 * n + 1].hourly];
        const nowIndex = base.time.indexOf(`${today}T${String(hour).padStart(2, '0')}:00`);
        // Anything else means the forecast was issued for another day than the one the page shows (midnight, clock off).
        if (nowIndex !== PAST_DAYS * 24 + hour) throw new Error('unexpected time axis');
        cache[resort.id] = { t: Date.now(), today, ...summarize(base, top, nowIndex) };
      });
    }
  } finally {
    // Chunks that did arrive stay cached even if a later one failed.
    if (missing.length) store.set(WEATHER_KEY, cache);
  }
  return new Map(resorts.filter((r) => cache[r.id]).map((r) => [r.id, cache[r.id]]));
}

const placeOf = ({ geometry, properties: p }) => ({
  name: p.osm_value === 'postcode' && p.city ? `${p.name} ${p.city}` : p.name ?? p.city,
  region: [p.state, p.countrycode].filter(Boolean).join(', '),
  lat: geometry.coordinates[1], lon: geometry.coordinates[0],
});
// Photon speaks German, English and French; for anything else it returns local names.
const photonLang = (lang) => (['de', 'en', 'fr'].includes(lang) ? lang : 'default');

/** Typeahead place search around the Alps. */
export async function searchPlaces(query, lang, signal) {
  const params = new URLSearchParams({ q: query, lang: photonLang(lang), limit: 6, bbox: '0,41,20,53', lat: 47.8, lon: 11, zoom: 6 });
  for (const layer of ['city', 'other']) params.append('layer', layer);
  for (const place of ['city', 'town', 'village', 'postcode']) params.append('osm_tag', `place:${place}`);
  const { features } = await getJson(`${PHOTON}/api/?${params}`, { timeout: 6000, retries: 0, signal });
  return features.map(placeOf).filter((p) => p.name);
}

/** Name of the town at a coordinate, or null. */
export async function nameOfPlace(lat, lon, lang) {
  try {
    const params = new URLSearchParams({ lat, lon, lang: photonLang(lang), layer: 'city', radius: 10 });
    const { features } = await getJson(`${PHOTON}/reverse?${params}`, { timeout: 6000, retries: 0 });
    return features[0]?.properties.name ?? null;
  } catch {
    return null;
  }
}
