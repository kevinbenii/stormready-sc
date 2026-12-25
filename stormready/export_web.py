"""Build step 4: export static JSON for the React dashboard (web/public/data)."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from .db import connect
from .geo import haversine_km

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web/public/data"
SC = "45"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with connect() as con:
        c = pd.read_sql("""SELECT c.*, r.risk_prob, r.expected_decl_per_decade, r.risk_tier,
                                  e.ts_storms_100km, e.hu_storms_100km, e.mh_storms_200km, e.max_wind_100km_kt
                           FROM counties c JOIN risk_scores r USING (fips)
                           JOIN county_exposure e ON e.fips = c.fips AND e.window = 'current'
                           WHERE c.state_fips = ?""", con, params=(SC,))
        c = c.loc[:, ~c.columns.duplicated()]
        tp = pd.read_sql("SELECT t.*, s.name, s.year FROM track_points t JOIN storms s USING (storm_id)", con)

    # storms that came within 150 km of any SC county centroid at tropical-storm strength or more
    tp = tp[tp.wind_kt.fillna(0) >= 0]
    d = haversine_km(tp.lat.to_numpy()[:, None], tp.lon.to_numpy()[:, None], c.lat.to_numpy()[None, :], c.lon.to_numpy()[None, :])
    tp["min_km"] = d.min(axis=1)
    near = tp[(tp.min_km <= 150) & (tp.wind_kt >= 34)]
    sids = near.groupby("storm_id").wind_kt.max().index
    storms = []
    for sid in sids:
        g = tp[tp.storm_id == sid].sort_values("ts")
        closest = g.loc[g.min_km.idxmin(), "ts"]  # best-track fix nearest to any SC county center
        storms.append({"id": sid, "name": g.name.iloc[0].title(), "year": int(g.year.iloc[0]),
                       "near_sc_date": pd.Timestamp(closest).strftime("%Y-%m-%d"),
                       "peak_near_sc_kt": int(near[near.storm_id == sid].wind_kt.max()),
                       "track": [[round(a, 2), round(b, 2), None if pd.isna(w) else int(w)]
                                 for a, b, w in zip(g.lat, g.lon, g.wind_kt)]})
    storms.sort(key=lambda s: (-s["year"]))

    # per county: closest strong storms (distance from centroid to 6-hourly track)
    top = {}
    for i, row in c.iterrows():
        dd = tp.assign(km=d[:, i])
        dd = dd[(dd.km <= 100) & (dd.wind_kt >= 64)]
        best = dd.sort_values("wind_kt", ascending=False).drop_duplicates("storm_id").head(5)
        top[row.fips] = [{"name": n.title(), "year": int(y), "wind_kt": int(w), "km": int(k)}
                         for n, y, w, k in zip(best.name, best.year, best.wind_kt, best.km)]

    gj = json.loads((ROOT / "data/raw/us_counties.geojson").read_text(encoding="latin-1"))
    props = c.set_index("fips")
    feats = []
    for f in gj["features"]:
        if f["id"][:2] != SC:
            continue
        p = props.loc[f["id"]]
        f["properties"] = {
            "fips": f["id"], "name": p["name"], "population": None if pd.isna(p.population) else int(p.population),
            "risk_prob": round(float(p.risk_prob), 3), "risk_tier": p.risk_tier,
            "exp_decl_decade": round(float(p.expected_decl_per_decade), 2),
            "dist_coast_km": round(float(p.dist_coast_km), 1),
            "fema_hurricane_decl": None if pd.isna(p.fema_hurricane_decl) else int(p.fema_hurricane_decl),
            "ts_storms_100km": int(p.ts_storms_100km), "hu_storms_100km": int(p.hu_storms_100km),
            "mh_storms_200km": int(p.mh_storms_200km), "max_wind_100km_kt": int(p.max_wind_100km_kt),
            "lat": round(float(p.lat), 4), "lon": round(float(p.lon), 4),
            "top_storms": top[f["id"]],
        }
        feats.append(f)
    (OUT / "sc_counties.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
    (OUT / "storms.json").write_text(json.dumps(storms))

    # Shelter layer. PLACEHOLDER: one planning hub per county at its centroid until
    # scripts/fetch_shelters.py is run on a network that can reach FEMA's shelter service.
    sh_path = ROOT / "data/raw/shelters.csv"
    if sh_path.exists():
        sh = pd.read_csv(sh_path).to_dict("records")
    else:
        sh = [{"shelter_id": f"hub-{r.fips}", "name": f"{r['name']} County planning hub (placeholder)",
               "lat": round(float(r.lat), 4), "lon": round(float(r.lon), 4), "capacity": None,
               "source": "placeholder"} for _, r in c.iterrows()]
    (OUT / "shelters.json").write_text(json.dumps(sh))
    (OUT / "metrics.json").write_text((ROOT / "reports/metrics.json").read_text())
    print(f"exported {len(feats)} counties, {len(storms)} storms, {len(sh)} shelters")


if __name__ == "__main__":
    main()
