"""Build step 2: load processed CSVs into SQLite (data/stormready.db)."""
from __future__ import annotations

import sqlite3
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PROC = ROOT / "data/processed"
DB = ROOT / "data/stormready.db"

COUNTY_COLS = ["fips", "state_fips", "state", "name", "lat", "lon", "area_km2", "population",
               "dist_coast_km", "fema_hurricane_decl", "fema_all_decl"]


def connect(path: Path = DB) -> sqlite3.Connection:
    return sqlite3.connect(path)


def main() -> None:
    DB.unlink(missing_ok=True)
    con = connect()
    con.executescript((ROOT / "sql/schema.sql").read_text())
    dt = {"fips": str, "state_fips": str}
    lw = pd.read_csv(PROC / "county_features_label_window.csv", dtype=dt)
    cur = pd.read_csv(PROC / "county_features_current.csv", dtype=dt)
    lw["state_fips"] = lw.fips.str[:2]
    lw[COUNTY_COLS].to_sql("counties", con, if_exists="append", index=False)
    expo_cols = [c for c in con.execute("PRAGMA table_info(county_exposure)").fetchall()]
    expo_cols = [c[1] for c in expo_cols if c[1] not in ("window",)]
    for df, w in ((lw, "label"), (cur, "current")):
        df.assign(window=w)[expo_cols + ["window"]].to_sql("county_exposure", con, if_exists="append", index=False)
    pd.read_csv(PROC / "storms.csv").to_sql("storms", con, if_exists="append", index=False)
    tp = pd.read_csv(PROC / "track_points.csv")
    tp.to_sql("track_points", con, if_exists="append", index=False)
    con.commit()
    n = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
         for t in ("counties", "storms", "track_points", "county_exposure")}
    print("loaded", n)


if __name__ == "__main__":
    main()
