"""Refresh data/raw from the official sources.

The first build used GitHub mirrors of these files because the build sandbox could
not reach .gov hosts (see data/SOURCES.md). Run this on a normal network to swap in
fresh official copies, then `make all`.

ASSUMPTIONS to verify on first run: the HURDAT2 file name changes every spring
(check https://www.nhc.noaa.gov/data/#hurdat for the newest), and the FEMA
open-shelters service path below.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import requests

RAW = Path(__file__).resolve().parents[1] / "data/raw"
HURDAT2_URL = "https://www.nhc.noaa.gov/data/hurdat/hurdat2-1851-2024-040425.txt"
OPENFEMA = "https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries"
# FEMA National Shelter System, open shelters (only populated during active events)
NSS_URL = "https://gis.fema.gov/arcgis/rest/services/NSS/OpenShelters/MapServer/0/query"


def get(url, **kw):
    r = requests.get(url, timeout=120, **kw)
    r.raise_for_status()
    return r


def hurdat2():
    (RAW / "hurdat2.txt").write_bytes(get(HURDAT2_URL).content)


def fema_declarations():
    """All county-level declarations, then rebuild the per-county hurricane counts label."""
    rows, skip = [], 0
    while True:
        page = get(OPENFEMA, params={"$top": 10000, "$skip": skip, "$format": "json"}).json()
        batch = page["DisasterDeclarationsSummaries"]
        rows += batch
        if len(batch) < 10000:
            break
        skip += 10000
    d = pd.DataFrame(rows)
    d.to_csv(RAW / "fema_declarations_all.csv", index=False)
    d = d[d.fipsCountyCode != "000"]
    d["fips"] = d.fipsStateCode.str.zfill(2) + d.fipsCountyCode.str.zfill(3)
    yr = pd.to_datetime(d.declarationDate).dt.year
    hur = d[(d.incidentType == "Hurricane") & yr.between(1953, 2016)]
    counts = hur.groupby("fips").disasterNumber.nunique().rename("Hurricane")
    allc = d[yr.between(1953, 2016)].groupby("fips").disasterNumber.nunique().rename("all")
    pd.concat([counts, allc], axis=1).fillna(0).astype(int).reset_index().to_csv(
        RAW / "fema_county_declaration_counts_official.csv", index=False)


def shelters():
    q = {"where": "state='SC'", "outFields": "*", "f": "json", "returnGeometry": "true", "outSR": 4326}
    feats = get(NSS_URL, params=q).json().get("features", [])
    if not feats:
        print("No open SC shelters right now (the feed is empty outside active events).")
        return
    rows = [{"shelter_id": str(f["attributes"].get("SHELTER_ID")), "name": f["attributes"].get("SHELTER_NAME"),
             "lat": f["geometry"]["y"], "lon": f["geometry"]["x"],
             "capacity": f["attributes"].get("EVACUATION_CAPACITY"), "source": "FEMA NSS"} for f in feats]
    pd.DataFrame(rows).to_csv(RAW / "shelters.csv", index=False)


if __name__ == "__main__":
    for step in (hurdat2, fema_declarations, shelters):
        try:
            step(); print("ok", step.__name__)
        except Exception as e:  # keep going; report what failed
            print("FAILED", step.__name__, e, file=sys.stderr)
