# Data sources

The first build ran in a sandbox that could not reach `.gov` hosts, so the raw files
were taken from public GitHub mirrors of the official datasets. `make fetch-official`
pulls fresh copies from the official sources.

| File | What it is | Official source | Copy used in v0.1 | SHA-256 (first 12; full list in `raw/SHA256SUMS`) |
|---|---|---|---|---|
| `hurdat2.txt` | NOAA NHC Atlantic best-track (HURDAT2), 1851–2023, 1,973 storms | nhc.noaa.gov/data/#hurdat | github.com/justingwatford-dev/Oraclev8 `oracle_v8/hurdat2.txt` | `2c06f03264e2` |
| `fema_county_declaration_counts.csv` | FEMA disaster declarations per county by incident type (label). **Assumed window 1953–2016**; the extract does not state its end date | OpenFEMA DisasterDeclarationsSummaries | github.com/newamericafoundation/newamerica-data-projects `extreme_weather/data_processing/femaDeclarations.csv` | `63a8836493e2` |
| `fema_declarations_recent_southeast.csv` | OpenFEMA declaration rows for recent SE hurricanes (Ian 2022, Helene 2024…), used for the out-of-time check | OpenFEMA | github.com/edwardlg/assip-2026-projects `06_disaster_housing_beliefs/data/raw/fema_declarations.csv` | `149b2cde975e` |
| `us_counties.geojson` | US county boundaries (Census cartographic, 1:20m) | census.gov cartographic boundary files | github.com/plotly/datasets `geojson-counties-fips.json` | `e540149b7525` |
| `county_population.csv` | County population (Census estimates, ~2016) | Census PEP | github.com/plotly/datasets `minoritymajority.csv` | `f00600f4e49d` |
| `ne_50m_coastline.geojson` | Natural Earth 1:50m coastline | naturalearthdata.com | github.com/nvkelso/natural-earth-vector | `271f1c4c1908` |

Shelters: no public SC shelter roster was reachable, so the dashboard ships one **placeholder**
planning hub per county (at the county centroid). `scripts/fetch_official.py` queries FEMA's
National Shelter System open-shelters layer, which only lists shelters during active events.
