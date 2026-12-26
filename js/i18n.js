// Translations and locale-aware formatting. Static markup is translated through data-i18n attributes.

const STRINGS = {
  de: {
    question: 'Ist {day} ein guter Tag zum Skifahren?',
    verdict: { ja: 'Ja!', joa: 'Joa', geht: 'geht', naja: 'nicht so wirklich', nein: 'Nein.' },
    heroSome: '{n} von {total} bewerteten Skigebieten im Umkreis von {km} km {around} passen. Am besten: {best}.',
    heroOne: 'Eines von {total} bewerteten Skigebieten im Umkreis von {km} km {around} passt: {best}.',
    heroNone: 'Keines der {total} bewerteten Skigebiete im Umkreis von {km} km {around} erfüllt deine Kriterien. Häufigster Grund: {reason}.',
    heroOnly: 'Das einzige Skigebiet im Umkreis von {km} km {around} passt: {best}.',
    heroOnlyNot: 'Das einzige Skigebiet im Umkreis von {km} km {around} erfüllt deine Kriterien nicht: {reason}.',
    heroEmpty: 'Im Umkreis von {km} km {around} gibt es kein Skigebiet.',
    around: 'um {city}', aroundMe: 'um deinen Standort',
    from: 'Start', fromPlaceholder: 'Stadt oder PLZ', locate: 'Meinen Standort verwenden', myLocation: 'Mein Standort',
    radius: 'Umkreis', criteria: 'Meine Kriterien', reset: 'Zurücksetzen',
    minTemp: 'Temperatur min. (°C)', maxTemp: 'Temperatur max. (°C)', maxWind: 'Böen max. (km/h)',
    minSnowTop: 'Schnee am Berg min. (cm)', minSnowBottom: 'Schnee im Tal min. (cm)', minFresh: 'Neuschnee min. (cm)',
    criteriaHint: 'Temperatur auf halber Höhe und Böen am Berg, jeweils 8–16 Uhr. Neuschnee: die 24 Stunden vor 8 Uhr.',
    days: 'Tag wählen', resorts: 'Skigebiete', sortBy: 'Sortieren nach',
    col: { score: 'Bewertung', name: 'Skigebiet', distance: 'Entfernung', sky: 'Sonne', temp: 'Temperatur', wind: 'Böen', snow: 'Schnee Berg / Tal', fresh: 'Neuschnee' },
    fail: {
      lifts: 'Lifte geschlossen gemeldet', season: 'Außerhalb der Saison', tempMin: 'Zu kalt: {v} °C', tempMax: 'Zu warm: {v} °C',
      wind: 'Zu windig: Böen bis {v} km/h', snowTop: 'Zu wenig Schnee am Berg: {v} cm', snowBottom: 'Zu wenig Schnee im Tal: {v} cm',
      fresh: 'Zu wenig Neuschnee: {v} cm',
    },
    why: {
      lifts: 'Lifte geschlossen', season: 'außerhalb der Saison', tempMin: 'zu kalt', tempMax: 'zu warm', wind: 'zu viel Wind',
      snowTop: 'zu wenig Schnee am Berg', snowBottom: 'zu wenig Schnee im Tal', fresh: 'zu wenig Neuschnee',
    },
    tone: { good: 'besonders gut', warn: 'nicht ideal', bad: 'Ausschlusskriterium' },
    part: { snow: 'Schneelage', fresh: 'Neuschnee', sky: 'Sonne', wind: 'Wind', temp: 'Temperatur', rain: 'Regen', closed: 'Zuletzt geschlossen' },
    cap: { wind: 'Höchstens „{verdict}“: Böen über 50 km/h', lifts: 'Höchstens „{verdict}“: nur {open} von {total} Liften offen' },
    points: '{n} von 100 Punkten',
    liftsOpen: '{open} von {total} Liften offen', liftsRunning: 'Lifte in Betrieb', liftsClosed: 'Lifte geschlossen', liftsUnknown: 'Liftstatus unbekannt',
    lastClosed: 'Zuletzt geschlossen gemeldet – vor der Fahrt prüfen', asOf: 'Stand {time}',
    reported: 'gemeldet', reportedForecast: 'gemeldet + Prognose', estimated: 'geschätzt', snowDepth: 'Schneehöhe',
    slopes: '{km} km Pisten', avalanche: 'Lawinenwarnstufe {n}', sources: 'Quellen',
    link: { web: 'Website', bergfex: 'Bergfex-Prognose', route: 'Route', map: 'Pistenplan' },
    sky: { sun: 'sonnig', partly: 'teils sonnig', cloud: 'bewölkt', fog: 'Nebel', snow: 'Schneefall', rain: 'Regen' },
    hourly: 'Tagesverlauf', mountain: 'Berg', valley: 'Tal',
    loading: 'Lade Wetterdaten …', retry: 'Nochmal versuchen',
    capped: 'Im Umkreis liegen {total} Skigebiete. Bewertet werden die {n} größten.',
    errGeneric: 'Da ist etwas schiefgelaufen ({msg}).', errRate: 'Zu viele Wetter-Anfragen in kurzer Zeit. Bitte in einer Minute nochmal versuchen.',
    errOffline: 'Die Wetterdaten sind gerade nicht erreichbar.', errCity: '„{q}“ wurde nicht gefunden.', errSearch: 'Die Ortssuche ist gerade nicht erreichbar.', errLocation: 'Dein Standort ist nicht verfügbar.',
    footData: 'Wetter: {meteo}. Liftstatus und gemeldete Schneehöhen: {liftradar}. Skigebiete: {osm}. Ortssuche: {photon}.',
    footNote: 'Ohne Gewähr. Liftstatus und Lawinenlage vor der Fahrt beim Skigebiet prüfen.',
    footCode: 'Quellcode auf GitHub', language: 'Sprache',
  },
  en: {
    question: 'Is {day} a good day for skiing?',
    verdict: { ja: 'Yes!', joa: 'Yeah', geht: "It's okay", naja: 'Not really', nein: 'No.' },
    heroSome: '{n} of {total} rated ski resorts within {km} km {around} fit. Best pick: {best}.',
    heroOne: 'One of {total} rated ski resorts within {km} km {around} fits: {best}.',
    heroNone: 'None of the {total} rated ski resorts within {km} km {around} meets your criteria. Most common reason: {reason}.',
    heroOnly: 'The only ski resort within {km} km {around} fits: {best}.',
    heroOnlyNot: 'The only ski resort within {km} km {around} does not meet your criteria: {reason}.',
    heroEmpty: 'There is no ski resort within {km} km {around}.',
    around: 'of {city}', aroundMe: 'of your location',
    from: 'From', fromPlaceholder: 'City or postcode', locate: 'Use my location', myLocation: 'My location',
    radius: 'Radius', criteria: 'My criteria', reset: 'Reset',
    minTemp: 'Min. temperature (°C)', maxTemp: 'Max. temperature (°C)', maxWind: 'Max. gusts (km/h)',
    minSnowTop: 'Min. snow on the mountain (cm)', minSnowBottom: 'Min. snow in the valley (cm)', minFresh: 'Min. fresh snow (cm)',
    criteriaHint: 'Temperature at mid-mountain and gusts at the top, both 8 am to 4 pm. Fresh snow: the 24 hours before 8 am.',
    days: 'Pick a day', resorts: 'Ski resorts', sortBy: 'Sort by',
    col: { score: 'Rating', name: 'Resort', distance: 'Distance', sky: 'Sun', temp: 'Temperature', wind: 'Gusts', snow: 'Snow top / valley', fresh: 'Fresh snow' },
    fail: {
      lifts: 'Lifts reported closed', season: 'Out of season', tempMin: 'Too cold: {v} °C', tempMax: 'Too warm: {v} °C',
      wind: 'Too windy: gusts up to {v} km/h', snowTop: 'Too little snow on the mountain: {v} cm', snowBottom: 'Too little snow in the valley: {v} cm',
      fresh: 'Too little fresh snow: {v} cm',
    },
    why: {
      lifts: 'lifts closed', season: 'out of season', tempMin: 'too cold', tempMax: 'too warm', wind: 'too much wind',
      snowTop: 'too little snow on the mountain', snowBottom: 'too little snow in the valley', fresh: 'too little fresh snow',
    },
    tone: { good: 'especially good', warn: 'not ideal', bad: 'deal breaker' },
    part: { snow: 'Snow cover', fresh: 'Fresh snow', sky: 'Sunshine', wind: 'Wind', temp: 'Temperature', rain: 'Rain', closed: 'Last reported closed' },
    cap: { wind: 'At most “{verdict}”: gusts above 50 km/h', lifts: 'At most “{verdict}”: only {open} of {total} lifts open' },
    points: '{n} of 100 points',
    liftsOpen: '{open} of {total} lifts open', liftsRunning: 'Lifts running', liftsClosed: 'Lifts closed', liftsUnknown: 'Lift status unknown',
    lastClosed: 'Last reported closed – check before you go', asOf: 'as of {time}',
    reported: 'reported', reportedForecast: 'reported + forecast', estimated: 'estimated', snowDepth: 'Snow depth',
    slopes: '{km} km of slopes', avalanche: 'Avalanche danger level {n}', sources: 'Sources',
    link: { web: 'Website', bergfex: 'Bergfex forecast', route: 'Directions', map: 'Piste map' },
    sky: { sun: 'sunny', partly: 'partly sunny', cloud: 'cloudy', fog: 'fog', snow: 'snowfall', rain: 'rain' },
    hourly: 'Through the day', mountain: 'Top', valley: 'Valley',
    loading: 'Loading the weather …', retry: 'Try again',
    capped: 'There are {total} ski resorts in range. The {n} largest are rated.',
    errGeneric: 'Something went wrong ({msg}).', errRate: 'Too many weather requests in a short time. Please try again in a minute.',
    errOffline: 'The weather data cannot be reached right now.', errCity: '“{q}” was not found.', errSearch: 'The place search cannot be reached right now.', errLocation: 'Your location is not available.',
    footData: 'Weather: {meteo}. Lift status and reported snow depths: {liftradar}. Ski resorts: {osm}. Place search: {photon}.',
    footNote: 'No guarantee. Check lift status and avalanche danger with the resort before you go.',
    footCode: 'Source code on GitHub', language: 'Language',
  },
  fr: {
    question: '{day}, c’est un bon jour pour skier ?',
    verdict: { ja: 'Oui !', joa: 'Ouais', geht: 'Ça va', naja: 'Pas vraiment', nein: 'Non.' },
    heroSome: '{n} des {total} stations évaluées dans un rayon de {km} km {around} conviennent. Le meilleur choix : {best}.',
    heroOne: 'Une des {total} stations évaluées dans un rayon de {km} km {around} convient : {best}.',
    heroNone: 'Aucune des {total} stations évaluées dans un rayon de {km} km {around} ne remplit vos critères. Raison la plus fréquente : {reason}.',
    heroOnly: 'La seule station dans un rayon de {km} km {around} convient : {best}.',
    heroOnlyNot: 'La seule station dans un rayon de {km} km {around} ne remplit pas vos critères : {reason}.',
    heroEmpty: 'Aucune station de ski dans un rayon de {km} km {around}.',
    around: 'autour de {city}', aroundMe: 'autour de votre position',
    from: 'Départ', fromPlaceholder: 'Ville ou code postal', locate: 'Utiliser ma position', myLocation: 'Ma position',
    radius: 'Rayon', criteria: 'Mes critères', reset: 'Réinitialiser',
    minTemp: 'Température min. (°C)', maxTemp: 'Température max. (°C)', maxWind: 'Rafales max. (km/h)',
    minSnowTop: 'Neige en haut min. (cm)', minSnowBottom: 'Neige en bas min. (cm)', minFresh: 'Neige fraîche min. (cm)',
    criteriaHint: 'Température à mi-pente et rafales au sommet, de 8 h à 16 h. Neige fraîche : les 24 heures avant 8 h.',
    days: 'Choisir un jour', resorts: 'Stations de ski', sortBy: 'Trier par',
    col: { score: 'Note', name: 'Station', distance: 'Distance', sky: 'Soleil', temp: 'Température', wind: 'Rafales', snow: 'Neige haut / bas', fresh: 'Neige fraîche' },
    fail: {
      lifts: 'Remontées annoncées fermées', season: 'Hors saison', tempMin: 'Trop froid : {v} °C', tempMax: 'Trop chaud : {v} °C',
      wind: 'Trop de vent : rafales jusqu’à {v} km/h', snowTop: 'Trop peu de neige en haut : {v} cm', snowBottom: 'Trop peu de neige en bas : {v} cm',
      fresh: 'Trop peu de neige fraîche : {v} cm',
    },
    why: {
      lifts: 'remontées fermées', season: 'hors saison', tempMin: 'trop froid', tempMax: 'trop chaud', wind: 'trop de vent',
      snowTop: 'trop peu de neige en haut', snowBottom: 'trop peu de neige en bas', fresh: 'trop peu de neige fraîche',
    },
    tone: { good: 'particulièrement bien', warn: 'pas idéal', bad: 'critère éliminatoire' },
    part: { snow: 'Enneigement', fresh: 'Neige fraîche', sky: 'Soleil', wind: 'Vent', temp: 'Température', rain: 'Pluie', closed: 'Dernier état : fermé' },
    cap: { wind: 'Au mieux « {verdict} » : rafales de plus de 50 km/h', lifts: 'Au mieux « {verdict} » : seulement {open} sur {total} remontées ouvertes' },
    points: '{n} points sur 100',
    liftsOpen: 'Remontées ouvertes : {open} sur {total}', liftsRunning: 'Remontées ouvertes', liftsClosed: 'Remontées fermées', liftsUnknown: 'État des remontées inconnu',
    lastClosed: 'Dernier état annoncé : fermé – à vérifier avant de partir', asOf: 'relevé {time}',
    reported: 'annoncée', reportedForecast: 'annoncée + prévision', estimated: 'estimée', snowDepth: 'Hauteur de neige',
    slopes: '{km} km de pistes', avalanche: 'Risque d’avalanche {n}', sources: 'Sources',
    link: { web: 'Site web', bergfex: 'Prévisions Bergfex', route: 'Itinéraire', map: 'Plan des pistes' },
    sky: { sun: 'ensoleillé', partly: 'éclaircies', cloud: 'nuageux', fog: 'brouillard', snow: 'chutes de neige', rain: 'pluie' },
    hourly: 'Au fil de la journée', mountain: 'Haut', valley: 'Bas',
    loading: 'Chargement de la météo …', retry: 'Réessayer',
    capped: '{total} stations se trouvent dans le rayon. Les {n} plus grandes sont notées.',
    errGeneric: 'Une erreur est survenue ({msg}).', errRate: 'Trop de requêtes météo en peu de temps. Réessayez dans une minute.',
    errOffline: 'Les données météo sont injoignables pour le moment.', errCity: '« {q} » est introuvable.', errSearch: 'La recherche de lieux est injoignable pour le moment.', errLocation: 'Votre position n’est pas disponible.',
    footData: 'Météo : {meteo}. État des remontées et hauteurs de neige annoncées : {liftradar}. Stations : {osm}. Recherche de lieux : {photon}.',
    footNote: 'Sans garantie. Vérifiez l’état des remontées et le risque d’avalanche auprès de la station avant de partir.',
    footCode: 'Code source sur GitHub', language: 'Langue',
  },
  it: {
    question: '{day} è una buona giornata per sciare?',
    verdict: { ja: 'Sì!', joa: 'Sì, dai', geht: 'Si può fare', naja: 'Non proprio', nein: 'No.' },
    heroSome: '{n} comprensori su {total} valutati nel raggio di {km} km {around} vanno bene. La scelta migliore: {best}.',
    heroOne: 'Un solo comprensorio su {total} valutati nel raggio di {km} km {around} va bene: {best}.',
    heroNone: 'Nessun comprensorio su {total} valutati nel raggio di {km} km {around} soddisfa i tuoi criteri. Motivo più frequente: {reason}.',
    heroOnly: 'L’unico comprensorio nel raggio di {km} km {around} va bene: {best}.',
    heroOnlyNot: 'L’unico comprensorio nel raggio di {km} km {around} non soddisfa i tuoi criteri: {reason}.',
    heroEmpty: 'Nessun comprensorio sciistico nel raggio di {km} km {around}.',
    around: 'da {city}', aroundMe: 'dalla tua posizione',
    from: 'Partenza', fromPlaceholder: 'Città o CAP', locate: 'Usa la mia posizione', myLocation: 'La mia posizione',
    radius: 'Raggio', criteria: 'I miei criteri', reset: 'Ripristina',
    minTemp: 'Temperatura min. (°C)', maxTemp: 'Temperatura max. (°C)', maxWind: 'Raffiche max. (km/h)',
    minSnowTop: 'Neve a monte min. (cm)', minSnowBottom: 'Neve a valle min. (cm)', minFresh: 'Neve fresca min. (cm)',
    criteriaHint: 'Temperatura a metà montagna e raffiche in quota, dalle 8 alle 16. Neve fresca: le 24 ore prima delle 8.',
    days: 'Scegli un giorno', resorts: 'Comprensori sciistici', sortBy: 'Ordina per',
    col: { score: 'Valutazione', name: 'Comprensorio', distance: 'Distanza', sky: 'Sole', temp: 'Temperatura', wind: 'Raffiche', snow: 'Neve monte / valle', fresh: 'Neve fresca' },
    fail: {
      lifts: 'Impianti segnalati chiusi', season: 'Fuori stagione', tempMin: 'Troppo freddo: {v} °C', tempMax: 'Troppo caldo: {v} °C',
      wind: 'Troppo vento: raffiche fino a {v} km/h', snowTop: 'Troppo poca neve a monte: {v} cm', snowBottom: 'Troppo poca neve a valle: {v} cm',
      fresh: 'Troppo poca neve fresca: {v} cm',
    },
    why: {
      lifts: 'impianti chiusi', season: 'fuori stagione', tempMin: 'troppo freddo', tempMax: 'troppo caldo', wind: 'troppo vento',
      snowTop: 'troppo poca neve a monte', snowBottom: 'troppo poca neve a valle', fresh: 'troppo poca neve fresca',
    },
    tone: { good: 'particolarmente buono', warn: 'non ideale', bad: 'criterio non soddisfatto' },
    part: { snow: 'Innevamento', fresh: 'Neve fresca', sky: 'Sole', wind: 'Vento', temp: 'Temperatura', rain: 'Pioggia', closed: 'Ultimo stato: chiuso' },
    cap: { wind: 'Al massimo «{verdict}»: raffiche oltre 50 km/h', lifts: 'Al massimo «{verdict}»: solo {open} su {total} impianti aperti' },
    points: '{n} punti su 100',
    liftsOpen: 'Impianti aperti: {open} su {total}', liftsRunning: 'Impianti aperti', liftsClosed: 'Impianti chiusi', liftsUnknown: 'Stato degli impianti sconosciuto',
    lastClosed: 'Ultimo stato segnalato: chiuso – verifica prima di partire', asOf: 'aggiornato {time}',
    reported: 'dichiarata', reportedForecast: 'dichiarata + previsione', estimated: 'stimata', snowDepth: 'Altezza neve',
    slopes: '{km} km di piste', avalanche: 'Pericolo valanghe {n}', sources: 'Fonti',
    link: { web: 'Sito web', bergfex: 'Previsioni Bergfex', route: 'Percorso', map: 'Mappa delle piste' },
    sky: { sun: 'soleggiato', partly: 'parzialmente soleggiato', cloud: 'nuvoloso', fog: 'nebbia', snow: 'nevicate', rain: 'pioggia' },
    hourly: 'Durante la giornata', mountain: 'Monte', valley: 'Valle',
    loading: 'Carico il meteo …', retry: 'Riprova',
    capped: 'Nel raggio ci sono {total} comprensori. Vengono valutati i {n} più grandi.',
    errGeneric: 'Qualcosa è andato storto ({msg}).', errRate: 'Troppe richieste meteo in poco tempo. Riprova tra un minuto.',
    errOffline: 'I dati meteo non sono raggiungibili in questo momento.', errCity: '«{q}» non è stato trovato.', errSearch: 'La ricerca delle località non è raggiungibile in questo momento.', errLocation: 'La tua posizione non è disponibile.',
    footData: 'Meteo: {meteo}. Stato degli impianti e altezze neve dichiarate: {liftradar}. Comprensori: {osm}. Ricerca località: {photon}.',
    footNote: 'Senza garanzia. Verifica lo stato degli impianti e il pericolo valanghe presso il comprensorio prima di partire.',
    footCode: 'Codice sorgente su GitHub', language: 'Lingua',
  },
};

export const LANGS = Object.keys(STRINGS);
const LOCALES = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', it: 'it-IT' };
const STORAGE_KEY = 'schifoan:lang';

const stored = () => { try { return localStorage.getItem(STORAGE_KEY); } catch { return null; } };
const preferred = () => navigator.languages?.map((l) => l.slice(0, 2)).find((l) => LANGS.includes(l));

export let lang = 'de';
/** True when the language comes from the URL or an earlier choice rather than the browser setting. */
export let langChosen = false;

export function initLang(fromUrl) {
  const explicit = [fromUrl, stored()].find((l) => LANGS.includes(l));
  langChosen = Boolean(explicit);
  lang = explicit ?? preferred() ?? 'de';
}

export function setLang(next) {
  if (!LANGS.includes(next)) return;
  lang = next;
  langChosen = true;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* private mode: the choice lasts for this visit */ }
}

/** Translate a dotted key and fill {placeholders}; untranslated keys fall back to German. */
export function t(key, params = {}) {
  const lookup = (table) => key.split('.').reduce((node, part) => node?.[part], table);
  const text = lookup(STRINGS[lang]) ?? lookup(STRINGS.de) ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match);
}

/**
 * "um Innsbruck", "of your location": the starting point as the hero sentences need it; no city means the visitor's
 * position. French contracts "de" with the article of a place name and elides it before a vowel or a silent h;
 * German place names keep "de" before their h, so the silent ones are listed.
 */
export function around(city) {
  if (!city) return t('aroundMe');
  const phrase = t('around', { city });
  if (lang !== 'fr') return phrase;
  if (/^Les /.test(city)) return phrase.replace('de Les ', 'des ');
  if (/^Le /.test(city)) return phrase.replace('de Le ', 'du ');
  const elides = /^(?:[aeiouyàâéèêëîïôûœ]|(?:Huez|Hyères|Hauteluce|Hauteville|Hautecour|Hermillon|Héry)(?![a-zà-ÿ]))/i;
  return elides.test(city) ? phrase.replace('de ', 'd’') : phrase;
}

/** Fill every [data-i18n] element; "attr:key" pairs (comma separated) set attributes instead of text. */
export function translateDom(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) {
    for (const spec of el.dataset.i18n.split(',')) {
      const [attr, key] = spec.includes(':') ? spec.split(':') : [null, spec];
      if (attr) el.setAttribute(attr, t(key)); else el.textContent = t(key);
    }
  }
}

const isoToDate = (iso) => new Date(`${iso}T12:00:00Z`);
const format = (options) => new Intl.DateTimeFormat(LOCALES[lang], { timeZone: 'UTC', ...options });

/** "morgen" for today and tomorrow, otherwise "Dienstag, 29. Dez.". */
export function dayName(iso, daysFromToday) {
  if (daysFromToday === 0 || daysFromToday === 1) {
    return new Intl.RelativeTimeFormat(LOCALES[lang], { numeric: 'auto' }).format(daysFromToday, 'day');
  }
  const text = format({ weekday: 'long', day: 'numeric', month: 'short' }).format(isoToDate(iso));
  // French writes the first of the month as an ordinal.
  return lang === 'fr' ? text.replace(/ 1 /, ' 1er ') : text;
}
export const weekdayShort = (iso) => format({ weekday: 'short' }).format(isoToDate(iso));
export const dayMonth = (iso) => format({ day: 'numeric', month: 'numeric' }).format(isoToDate(iso));
/** Timestamp of a lift report, shown in Alpine local time. */
export const reportTime = (isoDateTime) => new Intl.DateTimeFormat(LOCALES[lang], {
  timeZone: 'Europe/Berlin', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(isoDateTime));
export const num = (value, digits = 0) => value.toLocaleString(LOCALES[lang], { maximumFractionDigits: digits }).replace('-', '−');
export const capitalize = (text) => text.charAt(0).toLocaleUpperCase(LOCALES[lang]) + text.slice(1);
