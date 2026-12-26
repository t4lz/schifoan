https://schifoan24.de/

# Ist morgen ein guter Tag zum Skifahren?

A static website that answers that question for the Alps: **Ja!**, **Joa**, **geht**, **nicht so wirklich** or **Nein.**

Pick a starting point and a radius. The ski resorts in range (the largest 120, if there are more) are rated for today
and the next seven days, from the hourly forecast at their valley and summit stations, the snow depths their operators
report, and their live lift status. The page shows the best verdict of the day, and the resorts behind it in a
sortable list.

Everything runs in the browser. There is no backend, no build step, no API key and no tracking.

## How a resort is rated

**Criteria** decide whether a resort is in or out. They are yours to change under "Meine Kriterien", and a resort
that misses any of them gets **Nein.** together with the reason.

| Criterion | Default | Measured as |
|---|---|---|
| Min. temperature | −15 °C | coldest hour between 08:00 and 16:00, mean of valley and summit |
| Max. temperature | 8 °C | warmest hour between 08:00 and 16:00, mean of valley and summit |
| Max. gusts | 60 km/h | strongest gust at the summit between 08:00 and 16:00 |
| Min. snow on the mountain | 30 cm | snow depth at the summit station |
| Min. snow in the valley | 0 cm | snow depth at the valley station |
| Min. fresh snow (optional) | 5 cm | snowfall in the 24 hours before the lifts open |
| Lifts | | for today: not reported closed today or yesterday; outside the typical season (1 Dec to 15 Apr, glaciers 1 Oct to 15 May) only resorts reported open count |

The **score** (0 to 100) says how good the day is at a resort that passes. It does not depend on the criteria:

| Part | Points | Full marks for |
|---|---|---|
| Snow cover | 30 | 120 cm on the mountain, 50 cm in the valley |
| Sunshine | 25 | sun all day |
| Fresh snow | 15 | 15 cm |
| Wind | 15 | gusts up to 20 km/h (none left at 70 km/h) |
| Temperature | 15 | between −12 °C and 0 °C |
| Rain | up to −20 | 8 points per mm during lift hours; rain at the summit counts three times as much as rain in the valley |
| Last reported closed | −20 | for future days, and for today when the report is older than yesterday |

70 points and more is **Ja!**, 55 **Joa**, 40 **geht**, anything below **nicht so wirklich**.

Two things limit the rating whatever the points say, and the resort's details name them:

- summit gusts above 50 km/h: **Joa** at best;
- for today, on a lift report from today or yesterday: **Joa** at best when less than half of the lifts run,
  **geht** at best when less than a quarter do.

**Snow depth** starts from what the resort reports and, where there is no report, from the weather model (shown
with a `~`). A report of 0 cm from a resort with running lifts counts as no report. Snowfall since the report and in
the forecast is added, melt is subtracted. Weather models know nothing about snowmaking, so where lifts are reported
running but no depth is reported, at least a typical piste base is assumed (40 cm on the mountain, 20 cm in the
valley). Lift reports older than three days are ignored.

In the list, each figure is coloured by how it reads on its own:

| Figure | Green: especially good | Orange: not ideal |
|---|---|---|
| Sunshine | sun for at least 85 % of the lift hours | sun for less than 10 % of the lift hours, 1 mm of rain or more, or fog |
| Temperature | −10 °C to −2 °C all day | above 3 °C or below −12 °C |
| Gusts | up to 20 km/h | above 40 km/h |
| Snow depth | at least 100 cm on the mountain and 40 cm in the valley | below 50 cm on the mountain or 20 cm in the valley |
| Fresh snow | 10 cm or more | – |
| Lifts open | – | less than half of the lifts open in the latest report, whichever day is shown |

Red marks a figure that breaks one of your criteria. Everything else stays plain.

## Data

| Source | Used for | Licence |
|---|---|---|
| [Open-Meteo](https://open-meteo.com/) | hourly forecast | CC BY 4.0, free for non-commercial use |
| [LiftRadar](https://liftradar.eu/) | lift status, reported snow depths, avalanche danger level, resort names | CC BY 4.0 |
| [OpenSkiMap](https://openskimap.org/) | the resort list in `data/resorts.json` | ODbL, © OpenStreetMap contributors |
| [Photon](https://photon.komoot.io/) | place search | data © OpenStreetMap contributors |

`data/resorts.json` is derived from OpenSkiMap data, with some names from LiftRadar (CC BY 4.0), and is therefore
under the [ODbL](https://opendatacommons.org/licenses/odbl/) as well.

If LiftRadar cannot be reached the site still works: snow depths are then modelled, and lifts are assumed to run
during the typical season.

## Run it

Any static file server will do, for example:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`. Opening `index.html` from disk does not work, because browsers do not load
JavaScript modules from `file://`.

Hosting is the same: serve the folder as it is (GitHub Pages, Netlify, any web server).

## Link parameters

The address always describes what is on screen, so it can be shared. Only values that differ from the defaults appear.

| Parameter | Meaning |
|---|---|
| `date` | day to show, `YYYY-MM-DD` (default: tomorrow) |
| `city`, `at` | name and `lat,lon` of the starting point (default: Munich); `city` alone is looked up |
| `max-distance` | radius in km, as the crow flies (default: 100) |
| `min-temp`, `max-temp`, `max-wind`, `min-snow-top`, `min-snow-bottom` | criteria |
| `require-fresh-snow=1`, `min-fresh-snow` | fresh-snow criterion |
| `lang` | `de`, `en`, `fr` or `it` (default: the language chosen last, else the browser's, else German) |

## Project structure

```
index.html              the page
css/main.css            all styles, light and dark
js/main.js              state, address parameters, events, rendering
js/data.js              network and cache: forecast, lift reports, place search
js/score.js             forecast -> day summary -> verdict and score (no I/O)
js/i18n.js              the four languages and locale formatting
data/resorts.json       586 resorts: valley and summit station, piste km, lifts, links
tools/build-resorts.mjs regenerates data/resorts.json
```

## Updating the resort list

```bash
node tools/build-resorts.mjs --refresh
```

This downloads the current OpenSkiMap ski areas and lifts (about 150 MB, cached in `tools/.cache/`; OpenSkiMap asks
for at most one download per day) and the LiftRadar index, and rewrites `data/resorts.json`. Add `--verbose` to see
which areas were merged, dropped, renamed or left without a lift report.

An area is listed when it has 5 km of runs and three lifts, or 8 km of runs, or an entry in
`tools/bergfex-slugs.json`. Lift reports are matched to areas by
distance, name and size. What those rules get wrong is corrected by hand at the top of the script: entries that are
not ski areas, valley points, display names, and reports that cover several areas. Bergfex links come from `tools/bergfex-slugs.json`, keyed by
OpenStreetMap id.
