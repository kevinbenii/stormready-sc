"""Build step 1: raw files -> processed county feature table + track tables.

Run: python -m stormready.build
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from .features import county_exposure
from .geo import coastline_points, load_counties, nearest_km
from .hurdat2 import interpolate_hourly, parse_hurdat2

ROOT = Path(__file__).resolve().parents[1]
RAW, OUT = ROOT / "data/raw", ROOT / "data/processed"

# Label window of the FEMA county declaration counts (New America "Extreme Weather" extract).
# ASSUMPTION: declarations 1953 through 2016; the extract does not state its exact end date.
LABEL_FROM, LABEL_TO = 1953, 2016
CURRENT_FROM, CURRENT_TO = 1953, 2023  # latest HURDAT2 season available here
STUDY_MIN_LON = -100.0  # Atlantic-basin study area: counties east of 100°W


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    storms, pts = parse_hurdat2(RAW / "hurdat2.txt")
    pts = pts[pts.ts.dt.year >= 1950]
    hourly = interpolate_hourly(pts)
    landfalls = pts[pts.record_id == "L"]

    counties, _ = load_counties(RAW / "us_counties.geojson")
    counties = counties[counties.lon > STUDY_MIN_LON].copy()
    counties["dist_coast_km"] = nearest_km(counties.lat, counties.lon, coastline_points(RAW / "ne_50m_coastline.geojson"))

    pop = pd.read_csv(RAW / "county_population.csv", dtype={"FIPS": str})
    pop["fips"] = pop.FIPS.str.zfill(5)
    counties = counties.merge(pop[["fips", "STNAME", "TOT_POP"]].rename(columns={"STNAME": "state", "TOT_POP": "population"}),
                              on="fips", how="left")

    lab = pd.read_csv(RAW / "fema_county_declaration_counts.csv", dtype={"fips": str})
    lab["fips"] = lab.fips.str.zfill(5)
    counties = counties.merge(lab[["fips", "Hurricane", "all"]].rename(
        columns={"Hurricane": "fema_hurricane_decl", "all": "fema_all_decl"}), on="fips", how="left")

    train_x = county_exposure(counties, hourly, landfalls, LABEL_FROM, LABEL_TO).add_suffix("")
    now_x = county_exposure(counties, hourly, landfalls, CURRENT_FROM, CURRENT_TO)

    base = counties.set_index("fips")
    base.join(train_x).reset_index().to_csv(OUT / "county_features_label_window.csv", index=False)
    base.join(now_x).reset_index().to_csv(OUT / "county_features_current.csv", index=False)

    storms.to_csv(OUT / "storms.csv", index=False)
    pts.to_csv(OUT / "track_points.csv", index=False)
    print(f"counties={len(counties)} storms={len(storms)} points(1950+)={len(pts)} hourly={len(hourly)}")


if __name__ == "__main__":
    main()
