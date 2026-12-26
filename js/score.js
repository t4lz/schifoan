// Pure logic: hourly forecasts -> one summary per day -> verdict and score per resort.

// The forecast reaches back as far as a lift report may be old, so that the weather since the report is known.
export const PAST_DAYS = 3;
export const FORECAST_DAYS = 8;
export const DEFAULT_CRITERIA = {
  minTemp: -15, maxTemp: 8, maxWind: 60, minSnowTop: 30, minSnowBottom: 0, requireFresh: false, minFresh: 5,
};
/** Best to worst. */
export const VERDICTS = ['ja', 'joa', 'geht', 'naja', 'nein'];

// Lifts run roughly 08:00-16:00; the hourly strip in the resort details shows a little more.
const SKI_HOURS = { from: 8, to: 16 };
export const CHART_HOURS = { from: 7, to: 17 };
// Fresh snow settles to about 70 % of its depth within days; snow loses about 0.05 cm per hour and degree above zero.
const SETTLING = 0.7;
const MELT_CM_PER_DEGREE_HOUR = 0.05;
// Snow depth (cm) assumed on the pistes of a resort whose lifts run but which reports no depth.
const PISTE_BASE = { top: 40, valley: 20 };

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const verdictOf = (score) => (score >= 70 ? 'ja' : score >= 55 ? 'joa' : score >= 40 ? 'geht' : 'naja');
// Ceilings on the score, as the highest score that is still allowed: summit gusts above GUST_CEILING.above allow
// "joa" at best, and so does a resort that runs less than half of its lifts; less than a quarter allows "geht".
const GUST_CEILING = { above: 50, max: 69 };
const LIFT_CEILINGS = [{ below: 0.25, max: 54 }, { below: 0.5, max: 69 }];

/** WMO weather code -> one of our six sky states. */
function skyOfCode(code) {
  if (code <= 1) return 'sun';
  if (code === 2) return 'partly';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'rain';
}

/**
 * Condense the Open-Meteo hourly series of a resort's valley and summit points.
 * @param base, top  `hourly` objects of the two locations (same time axis, starting PAST_DAYS before today)
 * @param nowIndex   index of the current hour on that axis
 */
export function summarize(base, top, nowIndex) {
  const at = (series, i) => series[i] ?? 0;
  const midTemp = (i) => (at(base.temperature_2m, i) + at(top.temperature_2m, i)) / 2;
  // Open-Meteo stamps sums and maxima (precipitation, sunshine, gusts) with the end of the hour they cover, so the
  // hour that starts at index i is found at i + 1. Temperature and weather code are readings at the time itself.
  const during = (series, i) => at(series, i + 1);
  // Showers are given as water even when they fall as snow, which the snowfall series then holds as well.
  const rainDuring = (hourly, i) => during(hourly.rain, i) + (during(hourly.temperature_2m, i) > 0 ? during(hourly.showers, i) : 0);
  // Change of the snow depth within the hour that starts at i: settled snowfall minus melt.
  const change = (hourly, i) => SETTLING * during(hourly.snowfall, i) - MELT_CM_PER_DEGREE_HOUR * Math.max(0, at(hourly.temperature_2m, i));
  const days = [];
  // Snow depth change since now, carried forward to each day's first lift, and the lowest it has been on the way:
  // judge() needs both, because a snowpack that has melted away cannot melt any further.
  const snow = { top: { gain: 0, low: 0 }, base: { gain: 0, low: 0 } };
  let cursor = nowIndex;
  for (let d = 0; d < FORECAST_DAYS; d++) {
    const midnight = (PAST_DAYS + d) * 24;
    const firstLift = midnight + SKI_HOURS.from;
    for (; cursor < firstLift; cursor++) {
      for (const [point, hourly] of [[snow.top, top], [snow.base, base]]) {
        point.gain += change(hourly, cursor);
        point.low = Math.min(point.low, point.gain);
      }
    }
    const day = { tMin: Infinity, tMax: -Infinity, gust: 0, sun: 0, rain: 0, snowing: 0, fresh: 0, fogHours: 0 };
    const lastLift = midnight + SKI_HOURS.to;
    for (let i = firstLift; i <= lastLift; i++) {
      day.tMin = Math.min(day.tMin, midTemp(i));
      day.tMax = Math.max(day.tMax, midTemp(i));
      if (skyOfCode(at(top.weather_code, i)) === 'fog') day.fogHours++;
    }
    for (let i = firstLift; i < lastLift; i++) {
      day.gust = Math.max(day.gust, during(top.wind_gusts_10m, i));
      day.sun += (during(base.sunshine_duration, i) + during(top.sunshine_duration, i)) / 2 / 3600;
      // People spend the day on the mountain, so rain up there counts three times as much as rain in the valley.
      day.rain += 0.25 * rainDuring(base, i) + 0.75 * rainDuring(top, i);
      day.snowing += during(top.snowfall, i);
    }
    for (let i = firstLift - 24; i < firstLift; i++) day.fresh += (during(base.snowfall, i) + during(top.snowfall, i)) / 2;
    const hours = [];
    for (let i = midnight + CHART_HOURS.from; i <= midnight + CHART_HOURS.to; i++) {
      hours.push([skyOfCode(at(top.weather_code, i)), Math.round(midTemp(i)), Math.round(during(top.wind_gusts_10m, i))]);
    }
    const sunShare = Math.min(1, day.sun / (SKI_HOURS.to - SKI_HOURS.from));
    days.push({
      tMin: round(day.tMin), tMax: round(day.tMax), gust: Math.round(day.gust),
      sunHours: round(day.sun), sunShare: round(sunShare, 2),
      rain: round(day.rain), snowing: round(day.snowing), fresh: round(day.fresh),
      sky: day.fogHours >= 4 ? 'fog' : sunShare >= 0.7 ? 'sun' : day.snowing >= 1 ? 'snow' : day.rain >= 1 ? 'rain'
        : sunShare >= 0.3 ? 'partly' : 'cloud',
      gainTop: round(snow.top.gain), lowTop: round(snow.top.low), gainBase: round(snow.base.gain), lowBase: round(snow.base.low), hours,
    });
  }
  // The hourly changes from the start of the time axis until now bring a depth reported in the past up to date.
  const until = (hourly) => Array.from({ length: nowIndex }, (_, i) => round(change(hourly, i), 2));
  return {
    modelTop: Math.round(at(top.snow_depth, nowIndex) * 100),
    modelBase: Math.round(at(base.snow_depth, nowIndex) * 100),
    pastTop: until(top), pastBase: until(base),
    days,
  };
}

/** Lifts are assumed to run in a typical season when nobody reports their status; glaciers run much longer. */
function inSeason(date, topElevation) {
  const monthDay = date.slice(5);
  return topElevation >= 2900 ? monthDay >= '10-01' || monthDay <= '05-15' : monthDay >= '12-01' || monthDay <= '04-15';
}

/** Depth after a change of `gain` whose lowest point on the way was `low`: the snowpack never goes below zero. */
const depthAfter = (start, gain, low) => start + gain - Math.min(0, start + low);

/** Depth now of a snowpack that measured `depth` at hour `from` of the time axis, given the hourly changes until now. */
function depthNow(depth, changes, from) {
  for (let i = Math.max(0, from); i < changes.length; i++) depth = Math.max(0, depth + changes[i]);
  return depth;
}

/**
 * Judge one resort on one day.
 * @param date    the day as YYYY-MM-DD
 * @param report  aggregated LiftRadar report or undefined: { status, day, hour, mountain, valley, ... }, with day
 *                and hour of the report in Alpine time
 * @returns {{ verdict, score, fails: {key, v}[], parts, caps: {key, verdict}[], tones, depthTop, depthBase, topReported, baseReported, lastClosed }}
 */
export function judge(resort, summary, dayIndex, date, report, criteria) {
  const day = summary.days[dayIndex];
  const topReported = report?.mountain != null;
  const baseReported = report?.valley != null;
  // The weather model only knows natural snow. Lifts reported running mean prepared pistes, so an unreported depth
  // is then at least a typical piste base.
  const pisteBase = report?.status === 'open' ? PISTE_BASE : { top: 0, valley: 0 };
  // Days between the report and the judged day, and from that the report's hour on the forecast's time axis.
  const reportAgeDays = report ? Math.round((Date.parse(date) - Date.parse(report.day)) / 864e5) : 0;
  const reportIndex = report ? (PAST_DAYS + dayIndex - reportAgeDays) * 24 + report.hour : 0;
  const depthTop = Math.round(topReported
    ? depthAfter(depthNow(report.mountain, summary.pastTop, reportIndex), day.gainTop, day.lowTop)
    : Math.max(pisteBase.top, depthAfter(summary.modelTop, day.gainTop, day.lowTop)));
  const depthBase = Math.round(baseReported
    ? depthAfter(depthNow(report.valley, summary.pastBase, reportIndex), day.gainBase, day.lowBase)
    : Math.max(pisteBase.valley, depthAfter(summary.modelBase, day.gainBase, day.lowBase)));

  // A resort reported closed today or yesterday is out for today. For a later day, or on an older report, it may
  // well have reopened, so it only loses points.
  const closed = report?.status === 'closed';
  const closedNow = closed && dayIndex === 0 && reportAgeDays <= 1;
  const lastClosed = closed && !closedNow;
  const fails = [];
  if (closedNow) fails.push({ key: 'lifts' });
  else if (report?.status !== 'open' && !inSeason(date, resort.top[2])) fails.push({ key: 'season' });
  if (day.tMin < criteria.minTemp) fails.push({ key: 'tempMin', v: day.tMin });
  if (day.tMax > criteria.maxTemp) fails.push({ key: 'tempMax', v: day.tMax });
  if (day.gust > criteria.maxWind) fails.push({ key: 'wind', v: day.gust });
  if (depthTop < criteria.minSnowTop) fails.push({ key: 'snowTop', v: depthTop });
  if (depthBase < criteria.minSnowBottom) fails.push({ key: 'snowBottom', v: depthBase });
  if (criteria.requireFresh && day.fresh < criteria.minFresh) fails.push({ key: 'fresh', v: day.fresh });

  // Quality of the day in absolute terms, independent of the thresholds above. Each part: [points, maximum];
  // penalties have a negative maximum.
  const parts = {
    snow: [20 * clamp01(depthTop / 120) + 10 * clamp01(depthBase / 50), 30],
    sky: [25 * clamp01(day.sunShare), 25],
    fresh: [15 * clamp01(day.fresh / 15), 15],
    wind: [15 * (1 - clamp01((day.gust - 20) / 50)), 15],
    temp: [15 * (1 - Math.max(clamp01(day.tMax / 6), clamp01((-12 - day.tMin) / 10))), 15],
  };
  if (day.rain > 0.2) parts.rain = [-Math.min(20, day.rain * 8), -20];
  if (lastClosed) parts.closed = [-20, -20];
  const points = Math.round(clamp01(Object.values(parts).reduce((sum, [part]) => sum + part, 0) / 100) * 100);
  // The lift count is a snapshot, so it only limits today's rating, and only on a report from today or yesterday.
  const liftShare = dayIndex === 0 && report?.status === 'open' && report.total && reportAgeDays <= 1
    ? report.open / report.total : 1;
  // A resort that is out anyway keeps its plain points, so that they add up in its details.
  const ceilings = fails.length ? [] : [
    day.gust > GUST_CEILING.above && { key: 'wind', max: GUST_CEILING.max },
    { key: 'lifts', ...LIFT_CEILINGS.find(({ below }) => liftShare < below) },
  ].filter((ceiling) => ceiling?.max < points);
  const score = Math.min(points, ...ceilings.map(({ max }) => max));
  const caps = ceilings.map(({ key, max }) => ({ key, verdict: verdictOf(max) }));
  const verdict = fails.length ? 'nein' : verdictOf(score);
  // Colour of each stat in the list: 'good' where the day is clearly better than an ordinary ski day, 'warn' where
  // something takes the shine off it without ruling it out. Everything in between stays plain.
  const tone = (good, warn) => (warn ? 'warn' : good ? 'good' : '');
  const tones = {
    sky: tone(day.sunShare >= 0.85, day.sunShare < 0.1 || day.rain >= 1 || day.sky === 'fog'),
    // Compared as shown in the list, in whole degrees.
    temp: tone(Math.round(day.tMax) <= -2 && Math.round(day.tMin) >= -10, Math.round(day.tMax) > 3 || Math.round(day.tMin) < -12),
    wind: tone(day.gust <= 20, day.gust > 40),
    snow: tone(depthTop >= 100 && depthBase >= 40, depthTop < 50 || depthBase < 20),
    fresh: tone(day.fresh >= 10, false),
  };
  return { verdict, score, fails, parts, caps, tones, depthTop, depthBase, topReported, baseReported, lastClosed };
}
