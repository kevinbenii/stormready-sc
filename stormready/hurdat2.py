"""Parse NOAA NHC HURDAT2 (Atlantic best-track) into a tidy track-point table.

Format reference: https://www.nhc.noaa.gov/data/hurdat/hurdat2-format-atl-1851-2021.pdf
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd


def _coord(s: str) -> float:
    s = s.strip()
    v = float(s[:-1])
    return -v if s[-1] in "SW" else v


def parse_hurdat2(path: str | Path) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Return (storms, points). points has one row per 6-hourly best-track fix."""
    storms, points = [], []
    lines = Path(path).read_text().splitlines()
    i = 0
    while i < len(lines):
        head = [x.strip() for x in lines[i].split(",")]
        if not head[0]:
            i += 1
            continue
        sid, name, n = head[0], head[1], int(head[2])
        storms.append({"storm_id": sid, "name": name, "year": int(sid[4:8]), "n_fixes": n})
        for line in lines[i + 1 : i + 1 + n]:
            f = [x.strip() for x in line.split(",")]
            points.append(
                {
                    "storm_id": sid,
                    "ts": pd.Timestamp(f"{f[0]} {f[1][:2]}:{f[1][2:]}"),
                    "record_id": f[2] or None,  # 'L' = landfall
                    "status": f[3],
                    "lat": _coord(f[4]),
                    "lon": _coord(f[5]),
                    "wind_kt": int(f[6]) if int(f[6]) >= 0 else None,
                    "pressure_mb": int(f[7]) if int(f[7]) > 0 else None,
                }
            )
        i += 1 + n
    return pd.DataFrame(storms), pd.DataFrame(points)


def interpolate_hourly(points: pd.DataFrame) -> pd.DataFrame:
    """Linearly interpolate each storm's 6-hourly fixes to 1-hour steps.

    Distances from a county to a 6-hourly track can miss a fast storm by
    50+ km; hourly steps keep the error under ~10 km.
    """
    out = []
    for sid, g in points.groupby("storm_id", sort=False):
        g = g.drop_duplicates("ts").set_index("ts")[["lat", "lon", "wind_kt"]]
        g = g.resample("1h").asfreq().interpolate("linear", limit_area="inside")
        g["storm_id"] = sid
        out.append(g.reset_index())
    return pd.concat(out, ignore_index=True)
