// The page: state, URL, events and rendering.

import { around, capitalize, dayMonth, dayName, initLang, lang, langChosen, num, reportTime, setLang, t, translateDom, weekdayShort } from './i18n.js';
import { CHART_HOURS, DEFAULT_CRITERIA, FORECAST_DAYS, VERDICTS, judge } from './score.js';
import { HttpError, WEATHER_MAX_AGE, addDays, alpineNow, distanceKm, loadReports, loadResorts, loadWeather, nameOfPlace, reportFor, retryReports, searchPlaces } from './data.js';

const MUNICH = { lat: 48.137, lon: 11.575, names: { de: 'München', en: 'Munich', fr: 'Munich', it: 'Monaco di Baviera' } };
const DEFAULT_RADIUS = 100;
// Each resort costs two Open-Meteo calls of the visitor's 600 per minute.
const MAX_RESORTS = 120;
const SKY_ICONS = { sun: '☀️', partly: '🌤️', cloud: '☁️', fog: '🌫️', snow: '🌨️', rain: '🌧️' };
// URL parameter (= input id) -> criteria key.
const CRITERIA_FIELDS = {
  'min-temp': 'minTemp', 'max-temp': 'maxTemp', 'max-wind': 'maxWind',
  'min-snow-top': 'minSnowTop', 'min-snow-bottom': 'minSnowBottom', 'min-fresh-snow': 'minFresh',
};
// Column -> first sort direction and the value to sort by. Failing resorts always sink in the rating order.
const SORTS = {
  score: [-1, (row) => row.score - 1000 * row.fails.length],
  name: [1, (row) => row.resort.name],
  distance: [1, (row) => row.resort.distance],
  sky: [-1, (row) => row.day.sunHours],
  temp: [-1, (row) => row.day.tMax],
  wind: [1, (row) => row.day.gust],
  snow: [-1, (row) => row.depthTop],
  fresh: [-1, (row) => row.day.fresh],
};

const $ = (id) => document.getElementById(id);
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = alpineNow().date;
const tomorrow = addDays(today, 1);
const lastDay = addDays(today, FORECAST_DAYS - 1);

const state = {
  date: tomorrow,
  origin: { ...MUNICH, isDefault: true },
  radius: DEFAULT_RADIUS,
  criteria: { ...DEFAULT_CRITERIA },
  sort: { key: 'score', dir: -1 },
  resorts: [],        // the whole dataset
  inRange: [],        // resorts being rated, each with its distance
  totalInRange: 0,
  weather: new Map(), // resort id -> summary
  reports: {},
  rows: [],           // rated resorts of the selected day, in display order
  open: new Set(),    // ids of expanded resorts
  busy: true,
  loadedAt: 0,        // when the weather on screen arrived
  notice: null,       // { key, params, retry } of the error to show
  cityToFind: null,   // place name from the address that has not been resolved to a position
};
/**
 * Name of the starting point. A position without a name shows as its coordinates, unless the visitor's device
 * reported it during this visit: that one is null here and reads as "my location".
 */
function originCity() {
  const { isDefault, name, located, lat, lon } = state.origin;
  return isDefault ? MUNICH.names[lang] : name ?? (located ? null : `${num(lat, 2)}, ${num(lon, 2)}`);
}
const originName = () => originCity() ?? t('myLocation');
const dayIndex = (date) => Math.round((Date.parse(date) - Date.parse(today)) / 864e5);

// ---- URL ----

function readUrl() {
  const params = new URLSearchParams(location.search);
  const date = params.get('date');
  // The round trip through addDays rejects dates like 2026-12-32.
  state.date = /^\d{4}-\d\d-\d\d$/.test(date) && addDays(date, 0) === date && date >= today && date <= lastDay ? date : tomorrow;
  const radius = Number(params.get('max-distance'));
  state.radius = radius >= 1 ? Math.min(radius, 400) : DEFAULT_RADIUS;
  state.criteria = { ...DEFAULT_CRITERIA };
  for (const [param, key] of Object.entries(CRITERIA_FIELDS)) {
    if (params.get(param) !== null && Number.isFinite(Number(params.get(param)))) state.criteria[key] = Number(params.get(param));
  }
  state.criteria.requireFresh = ['1', 'true'].includes(params.get('require-fresh-snow'));
  const city = params.get('city')?.trim();
  const [lat, lon] = (params.get('at') ?? '').split(',').map(Number);
  const hasCoordinates = params.has('at') && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  // A position that the device reported during this visit stays "my location" when the address is read again.
  const located = Boolean(state.origin.located) && state.origin.lat === lat && state.origin.lon === lon;
  state.origin = hasCoordinates ? { name: city || null, lat, lon, located } : { ...MUNICH, isDefault: true };
  // Links from the old site carry only a city name; the caller looks it up.
  const isMunich = Object.values(MUNICH.names).some((name) => name.toLowerCase() === city?.toLowerCase());
  state.cityToFind = !hasCoordinates && city && !isMunich ? city : null;
  return state.cityToFind;
}

/** Keep the address shareable: only what differs from the defaults goes into it. */
function writeUrl() {
  const params = new URLSearchParams();
  if (state.date !== tomorrow) params.set('date', state.date);
  if (!state.origin.isDefault) {
    if (state.origin.name) params.set('city', state.origin.name);
    params.set('at', `${state.origin.lat},${state.origin.lon}`);
  } else if (state.cityToFind) {
    params.set('city', state.cityToFind);
  }
  if (state.radius !== DEFAULT_RADIUS) params.set('max-distance', state.radius);
  for (const [param, key] of Object.entries(CRITERIA_FIELDS)) {
    if (state.criteria[key] !== DEFAULT_CRITERIA[key]) params.set(param, state.criteria[key]);
  }
  if (state.criteria.requireFresh) params.set('require-fresh-snow', '1');
  if (langChosen) params.set('lang', lang);
  const query = params.toString().replaceAll('%2C', ',');
  history.replaceState(null, '', location.pathname + (query ? `?${query}` : ''));
}

function fillForm() {
  $('lang').value = lang;
  $('from').value = originName();
  $('radius').value = state.radius;
  $('radius-out').textContent = `${num(state.radius)} km`;
  for (const [param, key] of Object.entries(CRITERIA_FIELDS)) $(param).value = state.criteria[key];
  $('require-fresh-snow').checked = state.criteria.requireFresh;
  $('min-fresh-snow').disabled = !state.criteria.requireFresh;
}

// ---- Rating ----

function rate(date) {
  const index = dayIndex(date);
  return state.inRange.filter((resort) => state.weather.has(resort.id)).map((resort) => {
    const summary = state.weather.get(resort.id);
    const report = reportFor(resort, state.reports);
    return { resort, report, day: summary.days[index], ...judge(resort, summary, index, date, report, state.criteria) };
  });
}

const bestVerdict = (rows) => VERDICTS.find((verdict) => rows.some((row) => row.verdict === verdict)) ?? '';

function sortRows(rows) {
  const { key, dir } = state.sort;
  const value = SORTS[key][1];
  return rows.sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return dir * (typeof x === 'string' ? x.localeCompare(y, lang) : x - y) || a.resort.distance - b.resort.distance;
  });
}

// ---- Rendering ----

/** No verdict to show: still loading, or the resorts or the weather of some of them could not be loaded. */
const unanswered = () => state.busy || !state.resorts.length || state.rows.length < state.inRange.length;

// What the alert box shows. It is rewritten only for another notice or language, because every rewrite is announced.
const shown = { notice: null, lang: null };

function render() {
  // The day strip, the column headers and the list are rebuilt below; keyboard focus has to survive that.
  const focused = document.activeElement;
  const { date, sort } = focused?.dataset ?? {};
  const row = focused?.matches?.('.resort summary') && focused.parentElement.dataset.id;
  state.rows = sortRows(rate(state.date));
  document.body.classList.toggle('busy', state.busy);
  renderHero();
  renderDays();
  renderList();
  const again = date ? `[data-date="${date}"]` : sort ? `#cols [data-sort="${sort}"]` : row ? `details[data-id="${row}"] > summary` : null;
  if (again) document.querySelector(again)?.focus({ preventScroll: true });
  const { notice } = state;
  if (notice === shown.notice && lang === shown.lang) return;
  Object.assign(shown, { notice, lang });
  $('notice').hidden = !notice;
  $('notice').innerHTML = !notice ? '' : escapeHtml(t(notice.key, notice.params)) +
    (notice.retry ? ` <button type="button" class="text-button" data-action="retry">${t('retry')}</button>` : '');
}

function renderHero() {
  const { rows } = state;
  // The hero is a live region: text that stays the same is left alone, so it is not announced again.
  const show = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  const question = capitalize(t('question', { day: dayName(state.date, dayIndex(state.date)) }));
  show('question', question);
  document.title = `${question} · schifoan`;
  const waiting = unanswered();
  const passing = rows.filter((row) => row.verdict !== 'nein').sort((a, b) => b.score - a.score || a.resort.distance - b.resort.distance);
  const verdict = waiting ? '' : passing[0]?.verdict ?? 'nein';
  document.body.dataset.verdict = verdict;
  show('verdict', waiting ? '…' : t(`verdict.${verdict}`));
  const params = { n: passing.length, total: rows.length, km: num(state.radius), around: around(originCity()), best: passing[0]?.resort.name };
  if (waiting) {
    show('reason', state.busy && state.inRange.length ? t('loading') : '');
  } else if (!rows.length) {
    show('reason', t('heroEmpty', params));
  } else if (!passing.length) {
    const counts = {};
    for (const { key } of rows.flatMap((row) => row.fails)) counts[key] = (counts[key] ?? 0) + 1;
    const [commonest] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    show('reason', t(rows.length === 1 ? 'heroOnlyNot' : 'heroNone', { ...params, reason: t(`why.${commonest}`) }));
  } else {
    show('reason', t(rows.length === 1 ? 'heroOnly' : passing.length === 1 ? 'heroOne' : 'heroSome', params));
  }
}

function renderDays() {
  const waiting = unanswered();
  $('days').innerHTML = Array.from({ length: FORECAST_DAYS }, (_, i) => {
    const date = addDays(today, i);
    const verdict = waiting ? '' : bestVerdict(rate(date)) || 'nein';
    return `<button type="button" class="day" data-date="${date}" data-verdict="${verdict}" aria-pressed="${date === state.date}">
      <span class="day__name">${weekdayShort(date)}</span>
      <span class="day__date">${dayMonth(date)}</span>
      <span class="day__verdict">${verdict ? t(`verdict.${verdict}`) : '…'}</span>
    </button>`;
  }).join('');
}

function renderList() {
  const { key, dir } = state.sort;
  $('sort').innerHTML = Object.keys(SORTS).map((k) => `<option value="${k}"${k === key ? ' selected' : ''}>${t(`col.${k}`)}</option>`).join('');
  $('cols').innerHTML = Object.keys(SORTS).map((k) =>
    `<button type="button" data-sort="${k}"${k === key ? ` aria-pressed="true" data-dir="${dir}"` : ''}>${t(`col.${k}`)}</button>`).join('');
  $('capped').hidden = state.totalInRange <= state.inRange.length;
  $('capped').textContent = t('capped', { total: state.totalInRange, n: state.inRange.length });
  $('resorts').innerHTML = state.rows.map(rowHtml).join('');
  document.querySelector('.list').hidden = !state.rows.length;
}

// "|| 0" turns the −0 that rounding −0.4 gives into 0.
const degrees = (value) => num(Math.round(value) || 0);
const depth = (cm, reported) => `${reported ? '' : '~'}${num(cm)}`;

function rowHtml(row) {
  const { resort, report, day } = row;
  const failed = new Set(row.fails.map((fail) => fail.key));
  // A stat is red when it breaks one of the visitor's criteria, otherwise green or orange as judge() rates it.
  // The colour's meaning is also there as text, for screen readers and as a tooltip.
  const stat = (column, html, ...failKeys) => {
    const tone = failKeys.some((k) => failed.has(k)) ? 'bad' : row.tones[column];
    const meaning = tone ? ` title="${t(`tone.${tone}`)}"` : '';
    return `<span class="stat${tone ? ` stat--${tone}` : ''}" data-label="${t(`col.${column}`)}"${meaning}>${html}${tone ? `<span class="sr-only"> (${t(`tone.${tone}`)})</span>` : ''}</span>`;
  };
  const liftCount = report?.status === 'open' && report.total ? `${report.open}/${report.total} 🚡` : '';
  const fewLifts = liftCount && report.open / report.total < 0.5;
  const lifts = failed.has('lifts') ? t('liftsClosed') : fewLifts ? `<span class="few" title="${t('tone.warn')}">${liftCount}<span class="sr-only"> (${t('tone.warn')})</span></span>` : liftCount;
  const isOpen = state.open.has(resort.id);
  return `<li class="resort" data-verdict="${row.verdict}">
    <details data-id="${resort.id}"${isOpen ? ' open' : ''}>
      <summary>
        <span class="badge">${t(`verdict.${row.verdict}`)}</span>
        <span class="resort__name">${escapeHtml(resort.name)} <small>${[resort.country, lifts].filter(Boolean).join(' · ')}</small></span>
        ${stat('distance', `${num(resort.distance)} <i>km</i>`)}
        ${stat('sky', `<span title="${t(`sky.${day.sky}`)}">${SKY_ICONS[day.sky]}</span> ${num(day.sunHours)} <i>h</i>`)}
        ${stat('temp', `${degrees(day.tMin)} … ${degrees(day.tMax)} <i>°C</i>`, 'tempMin', 'tempMax')}
        ${stat('wind', `${num(day.gust)} <i>km/h</i>`, 'wind')}
        ${stat('snow', `${depth(row.depthTop, row.topReported)} / ${depth(row.depthBase, row.baseReported)} <i>cm</i>`, 'snowTop', 'snowBottom')}
        ${stat('fresh', `${num(day.fresh)} <i>cm</i>`, 'fresh')}
      </summary>
      ${isOpen ? detailsHtml(row) : ''}
    </details>
  </li>`;
}

function detailsHtml(row) {
  const { resort, report, day } = row;
  const fails = row.fails.map(({ key, v }) => `<li>${t(`fail.${key}`, { v: v === undefined ? '' : num(v, Number.isInteger(v) ? 0 : 1) })}</li>`).join('');
  const parts = Object.entries(row.parts).map(([key, [points, max]]) => `
    <dt>${t(`part.${key}`)}</dt>
    <dd><span class="bar" style="--share:${points / max}"${max < 0 ? ' data-penalty' : ''}></span> ${num(Math.round(points))}${max > 0 ? ` / ${max}` : ''}</dd>`).join('');
  const caps = row.caps.map(({ key, verdict }) =>
    `<p class="hint">${t(`cap.${key}`, { verdict: t(`verdict.${verdict}`), open: report?.open, total: report?.total })}</p>`).join('');
  const hours = day.hours.map(([sky, temp, gust], i) => `
    <li><small>${CHART_HOURS.from + i}</small><span title="${t(`sky.${sky}`)}">${SKY_ICONS[sky]}</span><b>${degrees(temp)}°</b><small>${gust}</small></li>`).join('');

  const asOf = report?.time ? ` (${t('asOf', { time: reportTime(report.time) })})` : '';
  const liftLine = row.lastClosed ? t('lastClosed') + asOf
    : report?.status === 'closed' ? t('liftsClosed') + asOf
    : report?.status === 'open' ? (report.total ? t('liftsOpen', report) : t('liftsRunning')) + asOf
    : t('liftsUnknown');
  // A reported depth that the forecast has since changed is no longer what the resort reported.
  const source = (reported, depth, reportedDepth) => t(!reported ? 'estimated' : depth === reportedDepth ? 'reported' : 'reportedForecast');
  const facts = [
    liftLine,
    `${t('snowDepth')}: ${t('mountain')} ${num(row.depthTop)} cm (${source(row.topReported, row.depthTop, report?.mountain)}), ` +
      `${t('valley')} ${num(row.depthBase)} cm (${source(row.baseReported, row.depthBase, report?.valley)})`,
    `${t('slopes', { km: num(resort.km) })} · ${num(resort.base[2])}–${num(resort.top[2])} m`,
    report?.avalanche ? t('avalanche', { n: report.avalanche }) : '',
  ].filter(Boolean).map((fact) => `<li>${fact}</li>`).join('');

  const { lat, lon } = state.origin;
  const links = [
    ['web', resort.web],
    ['bergfex', resort.bergfex && `https://www.bergfex.com/${resort.bergfex}/wetter/prognose/`],
    ['route', `https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${resort.base[0]},${resort.base[1]}`],
    ['map', `https://openskimap.org/#13/${resort.top[0]}/${resort.top[1]}`],
  ].filter(([, url]) => url).map(([key, url]) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${t(`link.${key}`)}</a>`).join('');
  const sources = (report?.sources ?? []).map((url) =>
    `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(new URL(url).hostname.replace(/^www\./, ''))}</a>`).join(', ');

  return `<div class="more">
    <div>
      ${fails ? `<ul class="fails">${fails}</ul>` : ''}
      <p class="points">${t('points', { n: row.score })}</p>
      ${caps}
      <dl class="parts">${parts}</dl>
    </div>
    <div>
      <ol class="hours" aria-label="${t('hourly')}">${hours}</ol>
      <p class="hint">${t('col.temp')} (°C) · ${t('col.wind')} (km/h)</p>
      <ul class="facts">${facts}</ul>
      <p class="links">${links}</p>
      ${sources ? `<p class="hint">${t('sources')}: ${sources}</p>` : ''}
    </div>
  </div>`;
}

function renderFooter() {
  const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  $('foot-data').innerHTML = t('footData', {
    meteo: `${link('https://open-meteo.com/', 'Open-Meteo')} (${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')})`,
    liftradar: `${link('https://liftradar.eu/', 'LiftRadar')} (CC BY 4.0)`,
    osm: `${link('https://openskimap.org/', 'OpenSkiMap')}, © ${link('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL)`,
    photon: `${link('https://photon.komoot.io/', 'Photon')}, © OpenStreetMap`,
  });
}

// ---- Loading ----

let loading = null;
let radiusTimer = 0;

/** Work out which resorts are in range and load what is needed to rate them. */
async function refresh() {
  // The day strip is built around the day the page was opened on.
  if (alpineNow().date !== today) return location.reload();
  clearTimeout(radiusTimer);
  // Without the resort list there is nothing to rate: load it first, unless that is under way.
  if (!state.resorts.length) return state.busy ? undefined : start();
  loading?.abort();
  const controller = loading = new AbortController();
  const { lat, lon } = state.origin;
  const inRange = state.resorts
    .map((resort) => ({ ...resort, distance: Math.round(distanceKm(lat, lon, resort.base[0], resort.base[1])) }))
    .filter((resort) => resort.distance <= state.radius);
  state.totalInRange = inRange.length;
  state.inRange = inRange.sort((a, b) => b.km - a.km).slice(0, MAX_RESORTS);
  state.busy = true;
  state.notice = null;
  render();
  try {
    const [weather, reports] = await Promise.all([loadWeather(state.inRange, controller.signal), loadReports()]);
    Object.assign(state, { weather, reports, loadedAt: Date.now() });
  } catch (err) {
    if (controller.signal.aborted) return;
    const key = !(err instanceof HttpError) ? 'errOffline' : err.status === 429 ? 'errRate' : 'errGeneric';
    state.notice = { key, params: { msg: err.message }, retry: true, load: true };
  }
  if (controller !== loading) return;
  state.busy = false;
  render();
}

function setOrigin({ name, lat, lon, located = false }) {
  state.origin = { name: name ?? null, lat: Number(lat.toFixed(3)), lon: Number(lon.toFixed(3)), located };
  state.cityToFind = null;
  $('from').value = originName();
  writeUrl();
  refresh();
}

// ---- Place search ----

const places = { items: [], query: '', active: -1, timer: 0, request: null };

function notify(notice) {
  // The way to try again must not get lost after a failed load, or while not everything is on screen.
  const load = state.notice?.load;
  state.notice = { ...notice, load, retry: notice.retry || load || (!state.busy && unanswered()) };
  render();
}

function showPlaces() {
  const visible = places.items.length > 0;
  $('places').hidden = !visible;
  $('places').innerHTML = places.items.map((place, i) =>
    `<li role="option" id="place-${i}" data-index="${i}" aria-selected="${i === places.active}">${escapeHtml(place.name)} <small>${escapeHtml(place.region)}</small></li>`).join('');
  $('from').setAttribute('aria-expanded', visible);
  $('from').setAttribute('aria-activedescendant', places.active >= 0 ? `place-${places.active}` : '');
}

function closePlaces() {
  clearTimeout(places.timer);
  places.request?.abort();
  Object.assign(places, { items: [], query: '', active: -1 });
  showPlaces();
}

/** Fill the suggestion list for a query. Resolves to 'ok', 'failed', or 'superseded' when a newer search or closing the list cut it short. */
async function findPlaces(query) {
  places.request?.abort();
  const request = places.request = new AbortController();
  try {
    const items = await searchPlaces(query, lang, request.signal);
    Object.assign(places, { items, query, active: -1 });
    showPlaces();
    return 'ok';
  } catch {
    if (request.signal.aborted) return 'superseded';
    Object.assign(places, { items: [], query: '', active: -1 });
    showPlaces();
    return 'failed';
  }
}

function bindPlaceSearch() {
  const input = $('from');
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', () => {
    clearTimeout(places.timer);
    const query = input.value.trim();
    if (query.length < 2) return closePlaces();
    places.timer = setTimeout(() => findPlaces(query), 250);
  });
  input.addEventListener('keydown', async (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && places.items.length) {
      event.preventDefault();
      // From the input itself, down goes to the first suggestion and up to the last.
      places.active = (Math.max(places.active, step < 0 ? 0 : -1) + step + places.items.length) % places.items.length;
      showPlaces();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const query = input.value.trim();
      if (!query || (places.active < 0 && query === originName())) return closePlaces();
      // Enter may beat the debounced search, or the answer to it: the list then belongs to an earlier query.
      clearTimeout(places.timer);
      if (!places.items.length || places.query !== query) {
        const outcome = await findPlaces(query);
        if (outcome === 'superseded') return;
        if (outcome === 'failed') return notify({ key: 'errSearch' });
      }
      const place = places.items[Math.max(places.active, 0)];
      closePlaces();
      if (place) setOrigin(place); else notify({ key: 'errCity', params: { q: query } });
    } else if (event.key === 'Escape') {
      closePlaces();
      input.value = originName();
    }
  });
  input.addEventListener('blur', () => { closePlaces(); input.value = originName(); });
  // mousedown, not click: the blur above would close the list first.
  $('places').addEventListener('mousedown', (event) => {
    event.preventDefault();
    const place = places.items[event.target.closest('[data-index]')?.dataset.index];
    if (!place) return;
    closePlaces();
    setOrigin(place);
    input.blur();
  });
  $('locate').addEventListener('click', () => {
    // The answer can take a while (permission prompt, GPS fix); a place chosen in the meantime wins.
    const origin = state.origin;
    const failed = () => state.origin === origin && notify({ key: 'errLocation' });
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      // Two decimals (about a kilometre) are plenty, and all that should end up in the URL or go to the geocoder.
      const [lat, lon] = [coords.latitude, coords.longitude].map((value) => Number(value.toFixed(2)));
      const name = await nameOfPlace(lat, lon, lang);
      if (state.origin === origin) setOrigin({ name, lat, lon, located: true });
    }, failed, { timeout: 10000, maximumAge: 600000 });
  });
}

// ---- Events ----

function bindEvents() {
  $('controls').addEventListener('submit', (event) => event.preventDefault());
  $('lang').addEventListener('change', (event) => {
    setLang(event.target.value);
    translateDom();
    renderFooter();
    fillForm();
    writeUrl();
    render();
  });
  $('days').addEventListener('click', (event) => {
    const day = event.target.closest('[data-date]');
    if (!day) return;
    state.date = day.dataset.date;
    writeUrl();
    render();
  });
  $('radius').addEventListener('input', (event) => { $('radius-out').textContent = `${num(Number(event.target.value))} km`; });
  $('radius').addEventListener('change', (event) => {
    state.radius = Number(event.target.value);
    writeUrl();
    // Arrow keys fire one change per step: load once the value has settled.
    clearTimeout(radiusTimer);
    radiusTimer = setTimeout(refresh, 400);
  });
  document.querySelector('.criteria').addEventListener('input', () => {
    for (const [param, key] of Object.entries(CRITERIA_FIELDS)) {
      const value = $(param).valueAsNumber;
      if (Number.isFinite(value)) state.criteria[key] = value;
    }
    state.criteria.requireFresh = $('require-fresh-snow').checked;
    $('min-fresh-snow').disabled = !state.criteria.requireFresh;
    writeUrl();
    render();
  });
  // A field left empty or invalid goes back to showing the value that is in effect.
  document.querySelector('.criteria').addEventListener('change', fillForm);
  $('reset').addEventListener('click', () => {
    state.criteria = { ...DEFAULT_CRITERIA };
    fillForm();
    writeUrl();
    render();
  });
  const sortBy = (key) => {
    state.sort = { key, dir: state.sort.key === key ? -state.sort.dir : SORTS[key][0] };
    render();
  };
  $('sort').addEventListener('change', (event) => sortBy(event.target.value));
  $('cols').addEventListener('click', (event) => event.target.dataset.sort && sortBy(event.target.dataset.sort));
  $('notice').addEventListener('click', (event) => {
    if (event.target.dataset.action !== 'retry') return;
    // The button is about to disappear: keyboard focus moves to the question it tries to answer.
    $('question').focus({ preventScroll: true });
    retryReports();
    start();
  });
  // "toggle" does not bubble, hence the capture. Details are rendered on first opening.
  $('resorts').addEventListener('toggle', ({ target }) => {
    const { id } = target.dataset;
    if (!target.open) return state.open.delete(id);
    state.open.add(id);
    if (!target.querySelector('.more')) target.insertAdjacentHTML('beforeend', detailsHtml(state.rows.find((row) => row.resort.id === id)));
  }, true);
  addEventListener('popstate', start);
  // A tab that comes back after midnight or after the forecast has gone stale starts over.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (alpineNow().date !== today) location.reload();
    else if (state.loadedAt && Date.now() - state.loadedAt > WEATHER_MAX_AGE) refresh();
  });
}

// ---- Start ----

/** On a phone the day strip scrolls sideways: bring the selected day into view. */
function showSelectedDay() {
  const strip = $('days');
  const day = strip.querySelector('[aria-pressed="true"]');
  if (day) strip.scrollLeft += day.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - day.offsetWidth) / 2;
}

async function start() {
  initLang(new URLSearchParams(location.search).get('lang'));
  const cityToFind = readUrl();
  // A place the visitor picks while the steps below are still waiting replaces this object, and wins.
  const origin = state.origin;
  Object.assign(state, { busy: true, notice: null });
  translateDom();
  renderFooter();
  fillForm();
  render();
  showSelectedDay();
  try {
    if (!state.resorts.length) state.resorts = await loadResorts();
  } catch {
    state.busy = false;
    return notify({ key: 'errOffline', retry: true });
  }
  if (!cityToFind || state.origin !== origin) return refresh();
  // undefined: no such place; null: the search itself failed.
  const place = await searchPlaces(cityToFind, lang).then(([first]) => first, () => null);
  if (state.origin !== origin) return;
  if (place) return setOrigin(place);
  await refresh();
  if (state.origin !== origin) return;
  state.notice ??= place === null ? { key: 'errSearch', retry: true } : { key: 'errCity', params: { q: cityToFind } };
  if (place !== null) state.cityToFind = null;
  render();
}

loadReports();
bindEvents();
bindPlaceSearch();
start();
