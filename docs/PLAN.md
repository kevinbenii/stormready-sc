# StormReady SC: MVP scope, stack, milestones

## Problem
Emergency managers and residents need to know which South Carolina counties are most likely
to need hurricane disaster response, and where people can get to shelter. Public data
(NOAA tracks, FEMA declarations, Census) exists but is scattered and hard to combine.

## MVP (v0.1, this build)
- [x] Reproducible pipeline: HURDAT2 parser, hourly track interpolation, county exposure features
- [x] SQLite database + schema + 6 analysis queries (joins, CTEs, window functions)
- [x] Trained, validated model: baseline vs logistic vs gradient boosting, leave-states-out CV, SC holdout, out-of-time check (Ian, Helene)
- [x] React + Leaflet dashboard: risk choropleth, historical tracks, county panel, nearest-shelter finder, model card
- [x] Tests (pytest + vitest), CI workflow, GitHub Pages deploy workflow
- [ ] Live demo URL (needs the GitHub repo + Pages turned on)

Out of scope for the MVP: real-time forecasts, storm surge modeling, user accounts, a backend API.

## Stack and why
| Layer | Choice | Why |
|---|---|---|
| Data / ML | Python, pandas, scikit-learn | Standard analytics stack recruiters look for; enough for tabular models |
| Spatial | BallTree haversine search (scikit-learn), GeoJSON | No GDAL install pain; fast enough for 2.5k counties × 187k points |
| Storage | SQLite + plain SQL files | Fills the "SQL" resume gap; zero hosting cost; ports cleanly to Postgres/PostGIS |
| Frontend | React 19 + react-leaflet + Vite | Builds on Kevin's React experience; Leaflet is the free, standard web map |
| Hosting | GitHub Pages (static JSON) | Free, no server to keep alive for a demo |
| CI | GitHub Actions | Tests + full pipeline rebuild on every push |

## Milestones
| # | Milestone | Status | Est. |
|---|---|---|---|
| M1 | Data pipeline + SQLite + SQL queries | done | — |
| M2 | Model v0.1 + metrics report | done | — |
| M3 | Dashboard v0.1 + tests + CI | done | — |
| M4 | Push to GitHub, enable Pages, live URL in README | waiting on repo approval | 30 min |
| M5 | Refresh from official sources (`make fetch-official`), add HURDAT2 2024 | next | 1–2 h |
| M6 | v0.2 model: rainfall + elevation + FEMA flood-zone features, re-run Helene check | next | 1–2 weekends |
| M7 | Real shelter roster (SCEMD / county EMs) with capacity; capacity vs population-at-risk gap analysis | next | 1 weekend |
| M8 | Portfolio polish: 60-second demo video, LinkedIn post, resume bullets updated with final numbers | last | 2–3 h |
