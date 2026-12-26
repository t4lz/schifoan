#!/usr/bin/env node
// Builds data/resorts.json: Alpine downhill ski areas with a valley and a summit weather point each.
//
//   node tools/build-resorts.mjs            reuse downloads in tools/.cache
//   node tools/build-resorts.mjs --refresh  download fresh source files first
//
// Sources (see README for licences):
//   - OpenSkiData (openskimap.org): ski area outlines, run lengths, lift geometry with elevations.
//     Downloads are allowed at most once per day, hence the cache.
//   - LiftRadar (liftradar.eu): resort ids, so the site can join live lift status and snow reports, and many of
//     the display names.
//   - tools/bergfex-slugs.json: bergfex.com forecast slugs, keyed by OpenStreetMap id.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'tools/.cache');
const SOURCES = {
  'ski_areas.geojson': 'https://tiles.openskimap.org/geojson/ski_areas.geojson',
  'lifts.geojson': 'https://tiles.openskimap.org/geojson/lifts.geojson',
  'liftradar-index.json': 'https://liftradar.eu/json/index.json',
};
const ALPS = { west: 5, east: 16.5, south: 43.5, north: 48.5 };
// An area needs 5 km of runs and three lifts, or 8 km of runs with any number of lifts, or a bergfex slug.
const MIN_LIFTS = 3;
const MIN_RUN_KM = 5;
const BIG_ENOUGH_KM = 8;
// Rope tows, carpets and trains are not what makes a ski area; they also sit far from the slopes.
const MINOR_LIFTS = new Set(['rope_tow', 'magic_carpet', 'railway', 'funicular']);
// A LiftRadar resort must lie this close to one of the area's lift stations to be considered the same place;
// further out only when the names agree completely (LiftRadar often pins the village, not the lifts).
const MATCH_RADIUS_KM = 3;
const SAME_NAME_RADIUS_KM = 8;

// Hand-made corrections, keyed by OpenStreetMap id, for what the rules below get wrong.
// Not ski areas: a sledging map of Grindelwald, and Pragelato, whose ski lifts are abandoned (a baby lift and a
// disused ski-jump chair remain).
const EXCLUDED = new Set(['relation/3398479', 'way/645407475']);
// Valley point: the lift station nearest to [lat, lon], where the lowest one is on the wrong side of the mountain or
// is a cable car from far below the slopes.
const BASE_NEAR = {
  'way/540681046': [46.015, 7.743],      // Zermatt - Breuil-Cervinia: Zermatt village
  'relation/12276184': [47.407, 11.005], // Zugspitze: the glacier plateau, not Eibsee
  'way/660203241': [46.099, 7.225],      // 4 Vallées: Verbier village, not Le Châble
  'way/475486812': [46.552, 12.189],     // Cristallo - Faloria: Rio Gere
};
// LiftRadar resorts whose report covers these areas although name and size do not point there. One report can serve
// several areas; its lift counts then describe the whole region.
const REPORTS_FOR = {
  'ch/adelboden': ['way/665124161', 'way/665125669'], // Adelboden - Lenk and Adelboden - TschentenAlp
  'it/cortina-d-ampezzo': ['relation/23068860', 'way/475486812'],
  'at/ski-arlberg': ['relation/3505029', 'relation/3506940', 'relation/3509387'],
  'ch/zermatt': ['way/540681046'],
  'it/breuil-cervinia': ['way/540681046'],
  'ch/verbier': ['way/660203241'], // 4 Vallées, as the next four
  'ch/la-tzoumaz': ['way/660203241'],
  'ch/nendaz': ['way/660203241'],
  'ch/veysonnaz': ['way/660203241'],
  'ch/thyon': ['way/660203241'],
  'at/schladming': ['way/341898615', 'way/341898611', 'way/341898617'], // Planai & Hochwurzen, Hauser Kaibling, Reiteralm
  'fr/le-corbier': ['relation/6960124'], // Les Sybelles, as the next three
  'fr/la-toussuire': ['relation/6960124'],
  'fr/saint-sorlin-d-arves': ['relation/6960124'],
  'fr/saint-colomban-des-villards': ['relation/6960124'],
  'fr/les-saisies': ['relation/5993384'], // Espace Diamant, as the next three
  'fr/crest-voland': ['relation/5993384'],
  'fr/notre-dame-de-bellecombe': ['relation/5993384'],
  'fr/praz-sur-arly': ['relation/5993384'],
  'ch/gstaad': ['way/665163885', 'way/665161040', 'way/665161895'],
  'ch/andermatt-sedrun-disentis': ['way/601136048', 'way/601136179', 'way/1210030245'],
  'it/alpe-lusia-san-pellegrino': ['way/542227211', 'way/542227215'],
  'fr/queyras': ['relation/6345907', 'relation/4522202', 'relation/6346133', 'relation/6352206'],
  'ch/arosa': ['relation/7119568'],
  'ch/lenzerheide': ['relation/7119568'],
  'fr/valloire': ['relation/5731035'], // Galibier-Thabor
  'fr/valmeinier': ['relation/5731035'],
  'at/axamer-lizum': ['relation/6151487'],
  'at/muttereralm': ['relation/6151487'],
  'it/valmalenco': ['relation/5563712'],
  'fr/flaine': ['relation/5994258'], // Le Grand Massif, as the next four
  'fr/les-carroz': ['relation/5994258'],
  'fr/morillon': ['relation/5994258'],
  'fr/samoens': ['relation/5994258'],
  'fr/sixt-fer-a-cheval': ['relation/5994258'],
  'fr/valmorel': ['relation/5993118'], // Le Grand Domaine
  'fr/saint-francois-longchamp': ['relation/5993118'],
  'fr/la-clusaz': ['relation/5994241'],
  'fr/manigod': ['relation/5994241'],
  // Reports that name a neighbouring area in their aliases and count its lifts.
  'it/bardonecchia': ['way/45094811', 'way/45094892'],
  'at/ski-juwel': ['relation/14300493', 'way/642536248'],
  'ch/champery': ['relation/23134247', 'relation/23134248'],
  'it/arabba-marmolada': ['relation/10732925', 'relation/13798381'],
  'fr/monts-jura': ['way/1577987264', 'relation/8075214'],
  'fr/savoie-grand-revard': ['way/549210956', 'way/1254296225'],
  'fr/autrans-meaudre': ['way/999478349', 'way/331209851'],
  'at/lienz-zettersfeld-hochstein': ['way/341907484', 'way/786107152'],
};
// Display names, keyed by OpenSkiMap name, where taking LiftRadar's name would let a part name the whole or the
// whole a part, and where OpenSkiMap's own name is unwieldy.
const NAMES = {
  '4 Vallées – Verbier/La Tzoumaz/Nendaz/Veysonnaz/Thyon': 'Verbier - 4 Vallées',
  'Le Grand Domaine': 'Valmorel - Le Grand Domaine',
  'Espace Lumière': 'Espace Lumière - Pra-Loup',
  'Le Grand Massif': 'Le Grand Massif - Flaine',
  'Axamer Lizum - Muttereralm': 'Axamer Lizum - Muttereralm',
  'Planai & Hochwurzen': 'Schladming - Planai & Hochwurzen',
  'Ski Area San Pellegrino - Falcade': 'San Pellegrino - Falcade',
  'Galibier-Thabor': 'Valloire - Valmeinier',
  'Hochstein': 'Lienz - Hochstein',
  // Names that do not say where the area is.
  'Corviglia': 'St. Moritz - Corviglia',
  'Parsenn': 'Davos Klosters - Parsenn',
  'Jakobshorn': 'Davos - Jakobshorn',
  'Rinerhorn': 'Davos - Rinerhorn',
  'Madrisa': 'Klosters - Madrisa',
  'Betelberg': 'Lenk - Betelberg',
  'Schmittenhöhe Zell am See': 'Zell am See - Schmittenhöhe',
  'Kaprun - Kitzsteinhorn/Maiskogel': 'Kaprun - Kitzsteinhorn',
  'Brixen Plose - Plose di Bressanone': 'Brixen - Plose',
  'Atzmännig': 'Atzmännig',
  'Lélex': 'Monts Jura - Lélex',
  // Tidier spellings.
  'Ski Juwel Alpbachtal-Wildschönau': 'Ski Juwel Alpbachtal Wildschönau',
  'Area Sciisitica Febbio - Rescadore': 'Febbio - Rescadore',
  'leMelette': 'Le Melette',
};

const rad = Math.PI / 180;
const distanceKm = (lat1, lon1, lat2, lon2) =>
  12742 * Math.asin(Math.sqrt(
    Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2));

async function load(name) {
  const path = join(CACHE, name);
  if (process.argv.includes('--refresh') || !existsSync(path)) {
    console.log(`downloading ${SOURCES[name]}`);
    const res = await fetch(SOURCES[name]);
    if (!res.ok) throw new Error(`${SOURCES[name]}: HTTP ${res.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

const GENERIC_WORDS = new Set(['ski', 'skigebiet', 'skilift', 'skilifte', 'lift', 'lifte', 'bergbahn', 'bergbahnen',
  'seilbahn', 'seilbahnen', 'skiarena', 'arena', 'skizentrum', 'skiregion', 'region', 'domaine', 'skiable', 'station',
  'les', 'la', 'le', 'de', 'du', 'des', 'di', 'del', 'der', 'am', 'im', 'in', 'an', 'the', 'und', 'et', 'e', 'st',
  'sankt', 'san', 'bad', 'ski area', 'resort', 'comprensorio', 'sciistico', 'area', 'valley', 'val', 'tal', 'alp', 'alpe']);
const tokens = (...names) => new Set(names.filter(Boolean).join(' ')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
  .split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !GENERIC_WORDS.has(w)));
const overlap = (a, b) => {
  const shared = [...a].filter((w) => b.has(w)).length;
  return shared ? shared / Math.min(a.size, b.size) : 0;
};

// "Kronplatz - Plan de Corones, Kronplatz, Plan de Corones" lists the same name in several languages.
const cleanName = (name) => name.split(/[,;]/)[0].replace(/^Skigebiet\s+/i, '').trim();
const slugify = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const [areasFile, liftsFile, liftRadar] = [await load('ski_areas.geojson'), await load('lifts.geojson'), await load('liftradar-index.json')];
const bergfexSlugs = JSON.parse(readFileSync(join(ROOT, 'tools/bergfex-slugs.json'), 'utf8'));

// Lift stations per ski area: each lift is a line whose two ends carry [lon, lat, elevation].
const liftsByArea = new Map();
for (const { properties: p, geometry } of liftsFile.features) {
  if (p.status !== 'operating' || geometry.type !== 'LineString') continue;
  const ends = [geometry.coordinates[0], geometry.coordinates.at(-1)].filter((c) => c[2] != null);
  if (ends.length < 2) continue;
  const [bottom, top] = ends.sort((a, b) => a[2] - b[2]);
  for (const area of p.skiAreas) {
    if (!liftsByArea.has(area.properties.id)) liftsByArea.set(area.properties.id, []);
    liftsByArea.get(area.properties.id).push({ id: p.id, minor: MINOR_LIFTS.has(p.liftType), bottom, top });
  }
}

let areas = areasFile.features.map(({ properties: p }) => {
  const lifts = (liftsByArea.get(p.id) ?? []).filter((l) => !l.minor);
  const runs = p.statistics?.runs?.byActivity?.downhill?.byDifficulty ?? {};
  const osmId = p.sources.find((s) => s.type === 'openstreetmap')?.id;
  return {
    osmId, lifts, liftIds: new Set(lifts.map((l) => l.id)),
    name: p.name && cleanName(p.name),
    places: p.places ?? [],
    operating: p.status === 'operating' && p.activities.includes('downhill'),
    km: Object.values(runs).reduce((sum, r) => sum + r.lengthInKm, 0),
    lowestRun: Math.min(...Object.values(runs).map((r) => r.minElevation ?? Infinity)),
    highestRun: Math.max(...Object.values(runs).map((r) => r.maxElevation ?? -Infinity)),
    web: p.websites?.[0],
  };
}).filter((a) => a.operating && a.name && a.osmId && a.lifts.length && !EXCLUDED.has(a.osmId)).map((a) => {
  // The valley point is the lowest lift station you can ski down to, and the summit point the highest one you can
  // ski down from: access gondolas from far below the slopes (Orelle for Val Thorens) would otherwise report a
  // snowless valley floor, and sightseeing cable cars (Skyway Monte Bianco) the wind on a summit nobody skis.
  const skiable = a.lifts.filter((l) => l.bottom[2] >= a.lowestRun - 100);
  const lowest = (skiable.length ? skiable : a.lifts).reduce((lo, l) => (l.bottom[2] < lo[2] ? l.bottom : lo), [0, 0, Infinity]);
  const [lat, lon] = BASE_NEAR[a.osmId] ?? [];
  const nearest = lat && a.lifts.map((l) => l.bottom).reduce((best, s) => (distanceKm(lat, lon, s[1], s[0]) < distanceKm(lat, lon, best[1], best[0]) ? s : best));
  const served = a.lifts.filter((l) => l.top[2] <= a.highestRun + 100);
  const top = (served.length ? served : a.lifts).reduce((hi, l) => (l.top[2] > hi[2] ? l.top : hi), [0, 0, -Infinity]);
  return { ...a, base: nearest || lowest, top };
}).filter((a) => a.base[0] >= ALPS.west && a.base[0] <= ALPS.east && a.base[1] >= ALPS.south && a.base[1] <= ALPS.north)
  .filter((a) => bergfexSlugs[a.osmId] || (a.lifts.length >= MIN_LIFTS && a.km >= MIN_RUN_KM) || a.km >= BIG_ENOUGH_KM);

// Lift-pass federations (Dolomiti Superski, Stubai, Oberstdorf-Kleinwalsertal ...) bundle several separate ski areas:
// keep the parts and drop the umbrella. An area counts as an umbrella when it contains at least two other areas and
// is either huge or not one connected lift network. Sub-areas of a connected area go the other way: keep the whole.
const inside = (small, big) => small !== big && small.liftIds.size < big.liftIds.size &&
  [...small.liftIds].filter((id) => big.liftIds.has(id)).length >= 0.6 * small.liftIds.size;
const near = (p, q) => distanceKm(p[1], p[0], q[1], q[0]) < 1;
function largestNetworkShare({ lifts }) {
  const group = lifts.map((_, i) => i);
  const find = (i) => (group[i] === i ? i : (group[i] = find(group[i])));
  for (let i = 0; i < lifts.length; i++) {
    for (let j = i + 1; j < lifts.length; j++) {
      const [a, b] = [lifts[i], lifts[j]];
      if (near(a.bottom, b.bottom) || near(a.bottom, b.top) || near(a.top, b.bottom) || near(a.top, b.top)) group[find(i)] = find(j);
    }
  }
  const sizes = new Map();
  lifts.forEach((_, i) => sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1));
  return Math.max(...sizes.values()) / lifts.length;
}
const umbrellas = [];
for (let found = true; found;) {
  const next = areas.filter((a) => areas.filter((b) => inside(b, a)).length >= 2 && (a.km >= 250 || largestNetworkShare(a) < 0.75));
  umbrellas.push(...next);
  areas = areas.filter((a) => !next.includes(a));
  found = next.length > 0;
}
const nested = areas.filter((b) => areas.some((a) => inside(b, a)));
areas = areas.filter((a) => !nested.includes(a));

// Join LiftRadar resorts: nearby, similar name, similar size. Best pairs first; a LiftRadar resort joins one area only,
// but a linked area (4 Vallées) can take several, and the site adds their reports up.
const taken = new Set();
for (const [key, osmIds] of Object.entries(REPORTS_FOR)) {
  const [country, id] = key.split('/');
  const resort = liftRadar.resorts.find((r) => r.country === country && r.id === id);
  const targets = areas.filter((a) => osmIds.includes(a.osmId));
  if (!resort || targets.length !== osmIds.length) throw new Error(`REPORTS_FOR ${key}: resort or area no longer exists`);
  for (const area of targets) {
    (area.liftRadar ??= []).push(key);
    area.joinedKm = area.km;
  }
  taken.add(key);
}
const pairs = [];
for (const area of areas) {
  const stations = area.lifts.flatMap((l) => [l.bottom, l.top]);
  const ownTokens = tokens(area.name);
  const placeTokens = tokens(area.name, ...area.places.map((p) => p.localized?.en?.locality));
  for (const resort of liftRadar.resorts) {
    if (!resort.location) continue;
    const { lat, lon } = resort.location;
    if (Math.abs(lat - area.base[1]) > 0.3 || Math.abs(lon - area.base[0]) > 0.4) continue;
    const km = Math.min(...stations.map((s) => distanceKm(lat, lon, s[1], s[0])));
    if (km > SAME_NAME_RADIUS_KM) continue;
    const resortTokens = tokens(resort.name, ...(resort.aliases ?? []));
    const ownName = overlap(ownTokens, resortTokens);
    const placeName = overlap(placeTokens, resortTokens);
    const resortKm = resort.slopes?.total_km;
    const sizeScore = resortKm ? Math.min(area.km, resortKm) / Math.max(area.km, resortKm) : 0.3;
    const score = (ownName || 0.5 * placeName) * 2 + sizeScore + (1 - km / SAME_NAME_RADIUS_KM) * 0.5;
    const plausible = km <= MATCH_RADIUS_KM
      ? ownName > 0 || (sizeScore > 0.6 && (placeName > 0 || km < 0.7))
      : ownName === 1;
    if (plausible) pairs.push({ area, resort, score, sizeScore, sameName: overlap(ownTokens, tokens(resort.name)) > 0, km });
  }
}
for (const { area, resort, sizeScore, sameName, km } of pairs.sort((a, b) => b.score - a.score)) {
  const key = `${resort.country}/${resort.id}`;
  if (taken.has(key)) continue;
  const resortKm = resort.slopes?.total_km;
  if (!area.liftRadar) {
    area.liftRadar = [key];
    area.osmName = area.name;
    // LiftRadar's names are tidier (Kronplatz for Kronplatz - Plan de Corones), unless the resort is clearly only a
    // part of the area.
    if (sizeScore >= 0.5) area.name = cleanName(resort.name);
  } else if (sameName && km <= MATCH_RADIUS_KM && resortKm && area.joinedKm + resortKm <= area.km * 1.25) {
    area.liftRadar.push(key);
  } else continue;
  area.joinedKm = (area.joinedKm ?? 0) + (resortKm ?? area.km);
  taken.add(key);
}
// An area that several LiftRadar resorts share keeps its own name: each of theirs names a part.
for (const area of areas) {
  if (area.liftRadar?.length > 1 && area.osmName) area.name = area.osmName;
  area.name = NAMES[area.osmName ?? area.name] ?? area.name;
}

const round = (n, digits) => +n.toFixed(digits);
const point = ([lon, lat, elevation]) => [round(lat, 4), round(lon, 4), Math.round(elevation)];
const usedIds = new Set();
const resorts = areas.sort((a, b) => b.km - a.km).map((a) => {
  let id = slugify(a.name);
  while (usedIds.has(id)) id += '-2';
  usedIds.add(id);
  return {
    id, name: a.name,
    country: [...new Set(a.places.map((p) => p.iso3166_1Alpha2))].filter(Boolean).join('/'),
    base: point(a.base), top: point(a.top),
    km: Math.round(a.km), lifts: a.lifts.length,
    web: a.web, liftRadar: a.liftRadar, bergfex: bergfexSlugs[a.osmId],
  };
});

const joined = resorts.filter((r) => r.liftRadar).length;
if (resorts.length < 300 || joined < 300) {
  throw new Error(`only ${resorts.length} resorts, ${joined} of them with a lift report: a source format has probably changed`);
}
const lostSlugs = Object.entries(bergfexSlugs).filter(([osmId]) => !areas.some((a) => a.osmId === osmId));
if (lostSlugs.length) console.warn('bergfex slugs without a resort:', lostSlugs.map(([osmId, slug]) => `${slug} (${osmId})`).join(', '));
writeFileSync(join(ROOT, 'data/resorts.json'), `[\n${resorts.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${resorts.length} resorts written (${joined} joined to LiftRadar, ` +
  `${resorts.filter((r) => r.bergfex).length} with a bergfex slug); dropped ${umbrellas.length} umbrellas, ${nested.length} nested areas`);
if (process.argv.includes('--verbose')) {
  console.log('umbrellas:', umbrellas.map((a) => a.name).join('; '));
  console.log('nested:', nested.map((b) => `${b.name} < ${areas.find((a) => inside(b, a))?.name}`).join('; '));
  console.log('renamed:', areas.filter((a) => a.osmName && a.osmName !== a.name).map((a) => `${a.osmName} => ${a.name}`).join('; '));
  console.log('multi:', areas.filter((a) => a.liftRadar?.length > 1).map((a) => `${a.name} = ${a.liftRadar.join('+')}`).join('; '));
  console.log('unmatched (largest first):', resorts.filter((r) => !r.liftRadar).map((r) => `${r.name} ${r.country} ${r.km}km`).join('; '));
}
