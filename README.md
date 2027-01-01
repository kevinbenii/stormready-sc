# StormReady SC

[![CI](https://github.com/kevinbenii/stormready-sc/actions/workflows/ci.yml/badge.svg)](https://github.com/kevinbenii/stormready-sc/actions/workflows/ci.yml) [![Deploy](https://github.com/kevinbenii/stormready-sc/actions/workflows/pages.yml/badge.svg)](https://github.com/kevinbenii/stormready-sc/actions/workflows/pages.yml) [![License](https://img.shields.io/badge/license-see%20LICENSE-lightgrey)](LICENSE)

**Hurricane risk and shelter planning for South Carolina's 46 counties.** StormReady SC turns 70+ years of NOAA hurricane tracks into county-level hazard features, stores them in SQL, trains and validates a model of which counties face a high hurricane-disaster burden, and serves the results in a React + Leaflet map with a nearest-shelter finder.

> **Live demo: [kevinbenii.github.io/stormready-sc](https://kevinbenii.github.io/stormready-sc/)** · Stack: Python, pandas, scikit-learn, SQLite/SQL, React, Leaflet, Vite, GitHub Actions

![dashboard](docs/screenshot.png)

**Contents:** [Results (v0.1)](#results-v01) · [How it works](#how-it-works) · [Dashboard](#dashboard) · [SQL](#sql) · [Run it](#run-it) · [Data and limitations](#data-and-limitations) · [Roadmap](#roadmap) · [License, terms and security](#license-terms-and-security) · [Author](#author)

## Results (v0.1)

| | Value |
|---|---|
| Storm track points processed | 54,749 six-hourly fixes (1,973 Atlantic storms, 1851–2023), interpolated to 187k hourly points for 1950+ |
| Counties modeled | 2,547 counties east of 100°W (training), 46 SC counties scored |
| Model ROC-AUC, leave-states-out CV | **0.962** (coast-distance baseline 0.958) |
| Model PR-AUC | **0.926** (baseline 0.900) |
| Brier score (calibration, lower is better) | **0.069** (baseline 0.077, a 10% improvement) |
| South Carolina fully held out (trained without any SC county) | ROC-AUC 0.938, PR-AUC 0.969, F1 0.899 |
| Count model, mean absolute error on FEMA declarations | **1.15** vs 2.53 for a mean baseline (55% lower) |
| Residents of SC in very-high-risk counties | 2.9M people (61% of the state) across 28 counties |
| Full pipeline rebuild (`make all`) | about 10 seconds on a laptop |

**Honest read of the numbers.** Distance to the coast alone is a very strong baseline (AUC 0.958). The storm-exposure features add a real but modest gain in ranking (PR-AUC +0.026) and a clearer gain in calibration (Brier −10%). A gradient-boosted model did *worse* than logistic regression under leave-states-out validation (AUC 0.946), so the simpler, more interpretable model ships.

**Out-of-time check (storms after the training label).**
- **Hurricane Ian (2022):** all 3 SC counties that got FEMA housing aid (Charleston, Georgetown, Horry) were in the model's top 10.
- **Hurricane Helene (2024):** the model missed it (AUC 0.09). Helene's worst SC damage was inland in the Upstate, from wind and flooding rain far from the coast, and the 2024 track isn't in this data. A model built on historical coastal tracks can't see this kind of event. That's the main reason for v0.2 (rainfall, terrain, and inland-flood features).

## How it works

```
NOAA HURDAT2 ──► parse + hourly interpolation ──► county exposure features ─┐
Census counties + population, Natural Earth coastline ─────────────────────┤
FEMA declarations per county (label only) ─────────────────────────────────┤
                                                                           ▼
                                   SQLite (counties, storms, track_points, county_exposure, risk_scores)
                                                                           ▼
                     scikit-learn: baseline vs logistic vs gradient boosting, leave-states-out CV
                                                                           ▼
                           static JSON ──► React + Leaflet dashboard (GitHub Pages)
```

**Features per county** (from storm points within 100/200 km of the county centroid): tropical-storm, hurricane and major-hurricane passages per decade, peak wind within 100 km, hurricane-force hours, landfalls within 150 km, log distance to coast, log population.

**Label:** a county is "high burden" if it had 4 or more FEMA hurricane disaster declarations (about the top 30% of counties in the study area). FEMA data is never an input.

**Validation:** 5-fold `GroupKFold` by state, so the model is always scored on states it never saw. That avoids the leakage you get when neighboring counties in the same storm land in train and test. South Carolina is also held out entirely as an external test.

## Dashboard

- Choropleth of SC counties by risk tier or expected FEMA declarations per decade
- Any of 81 historical storms that passed within 150 km of SC, colored by wind speed (Hugo, Hazel, Gracie, Floyd, Matthew, Florence, Dorian, Ian, Idalia are listed first); with a county picked, the list can be cut to the storms that passed within 100 km of it
- Storm summary under the map: peak strength, the counties the track passed within 100 km of, and how many people live there (population from about 2016), including where it was still at hurricane strength
- County panel: population, model probability, actual vs modeled declarations, strongest nearby hurricanes, how often storms come close (years with a storm, longest quiet stretch, latest storm), and storms-by-decade and storms-by-month charts (tracks within 100 km, split by strength at the closest point)
- **Nearest shelter finder:** click the map or tap "Use my location" (stays in the browser), set a search radius, see the closest shelters with distances
- Model card with live metrics from `reports/metrics.json`
- **Download the county risk table as CSV** (all 46 counties, sorted by model probability) for spreadsheets and planning reports
- **Download the counties near a storm as CSV** (closest approach, estimated wind and category there, plus each county's risk tier) from the storm summary
- **Download a county's storm history as CSV** (every storm within 100 km since 1950: date, closest approach, estimated wind and strength there) from the county panel
- **Print or save a one-page county risk report (PDF)**: tier, probability, statewide rank, storm exposure, strongest nearby hurricanes, model notes
- **Print or save a statewide summary (PDF)**: counties and share of residents in each risk tier, plus all 46 counties ranked by model probability
- **Build a county group** in the Ranking tab: tick a service area or property locations to see combined residents, the split by risk tier and the highest-risk county, then give the group a name, download just those counties as a CSV, print or save a group report (PDF) under that name, or copy a link that opens the same group (`#group=45013.45019`)
- **Rank all 46 counties** by risk, population, hurricanes nearby or distance to the coast, filter by risk tier, and open any county from the list (a keyboard and screen-reader friendly route to the map's data)
- **Share a county or storm**: links like `#county=45019&storm=AL092022` open straight to that county and hurricane track (Copy link buttons in the county card and under the storm summary)

## SQL

`sql/schema.sql` defines the database. `sql/analysis.sql` has the analysis queries, including:
- residents by risk tier, with share of state population
- the strongest hurricanes on record in the SC area
- storms near SC per decade, with running totals and 3-decade moving averages (window functions)
- counties where the model and history disagree most (residuals)
- SC county exposure rank among Southeast coastal states (`RANK() OVER`)

```bash
sqlite3 data/stormready.db < sql/analysis.sql
```

## Run it

```bash
pip install -r requirements.txt
make all          # features -> SQLite -> model + metrics -> dashboard JSON
make test         # pytest + vitest
cd web && npm install && npm run dev
```

`make fetch-official` refreshes the raw data straight from NOAA, OpenFEMA and the FEMA shelter feed.

## Data and limitations

See [`data/SOURCES.md`](data/SOURCES.md) for every file, its official source and a checksum.

- v0.1 raw files are public GitHub mirrors of the official datasets, because the build environment could not reach `.gov` sites. `scripts/fetch_official.py` swaps in official copies.
- The FEMA per-county counts come from a public extract whose end year is not documented. **1953–2016 is an assumption.**
- **Shelters are placeholders** (one planning hub per county, at the centroid). FEMA's open-shelter feed only lists shelters during active events. A real roster from SCEMD or county emergency managers is the next data task.
- Hazard is measured from county centroids, so large counties are approximated.
- Risk tiers saturate: 28 of 46 counties land in "Very high". The continuous "expected declarations per decade" view separates them better.
- This is a planning and portfolio tool, not an evacuation product. Follow SCEMD and the NWS.

## Roadmap

See [`docs/PLAN.md`](docs/PLAN.md). Next up: rainfall (NOAA Atlas 14, Stage IV), elevation and FEMA flood zones to catch Helene-type inland events; HURDAT2 2024; a real shelter roster with capacity; population-weighted centroids.

## License, terms and security
Code © Kevin Beni, all rights reserved (see [LICENSE](LICENSE)); it is public so reviewers can read it.
Data and map tiles keep their own licenses, and the dashboard is an educational demo, not an
official forecast: see [LEGAL.md](LEGAL.md). How to report a security problem:
[SECURITY.md](SECURITY.md).

## Author

Kevin Beni, University of South Carolina (CIS). Builds on my Hurricane Relief Management System (Java, radius filter and nearest-shelter search) and my ArcGIS work (Top 4 in South Carolina, 2024).
