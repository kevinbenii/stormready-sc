"""Turn hurricane tracks into per-county hazard-exposure features."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.neighbors import BallTree

from .geo import EARTH_KM

TS_KT, HU_KT, MH_KT = 34, 64, 96  # tropical storm, hurricane, major hurricane (Saffir-Simpson Cat 3+)
RADII_KM = (100, 200)


def county_exposure(counties: pd.DataFrame, hourly: pd.DataFrame, landfalls: pd.DataFrame,
                    year_from: int, year_to: int) -> pd.DataFrame:
    """Count distinct storms that passed within each radius of a county centroid at each intensity.

    `hourly` = interpolated track points with storm_id, ts, lat, lon, wind_kt.
    Returns one row per county (indexed by fips).
    """
    yrs = hourly["ts"].dt.year
    h = hourly[(yrs >= year_from) & (yrs <= year_to)].dropna(subset=["lat", "lon", "wind_kt"])
    h = h[h.wind_kt >= TS_KT].reset_index(drop=True)
    tree = BallTree(np.radians(h[["lat", "lon"]].to_numpy()), metric="haversine")
    q = np.radians(counties[["lat", "lon"]].to_numpy())
    sid = h["storm_id"].to_numpy(); wind = h["wind_kt"].to_numpy()
    n_years = year_to - year_from + 1

    feats = {}
    for r in RADII_KM:
        idx_list = tree.query_radius(q, r=r / EARTH_KM)
        for name, thr in (("ts", TS_KT), ("hu", HU_KT), ("mh", MH_KT)):
            feats[f"{name}_storms_{r}km"] = [len(set(sid[ix[wind[ix] >= thr]])) for ix in idx_list]
        if r == 100:
            feats["max_wind_100km_kt"] = [float(wind[ix].max()) if len(ix) else 0.0 for ix in idx_list]
            # storm-hours of hurricane-force wind nearby: a duration proxy for flooding rain
            feats["hu_hours_100km"] = [int((wind[ix] >= HU_KT).sum()) for ix in idx_list]

    lf = landfalls[(landfalls.ts.dt.year >= year_from) & (landfalls.ts.dt.year <= year_to)]
    lf = lf[lf.wind_kt >= TS_KT]
    if len(lf):
        lt = BallTree(np.radians(lf[["lat", "lon"]].to_numpy()), metric="haversine")
        feats["landfalls_150km"] = [len(ix) for ix in lt.query_radius(q, r=150 / EARTH_KM)]
    else:
        feats["landfalls_150km"] = 0

    out = pd.DataFrame(feats, index=counties["fips"])
    for c in [c for c in out.columns if c.endswith("km") and "storms" in c]:
        out[c.replace("storms", "rate")] = out[c] / n_years * 10  # storms per decade
    return out
