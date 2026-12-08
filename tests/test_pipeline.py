from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from stormready.features import county_exposure
from stormready.geo import haversine_km, nearest_km
from stormready.hurdat2 import interpolate_hourly, parse_hurdat2

FIX = Path(__file__).parent / "fixtures/hurdat2_sample.txt"


def test_parse_hurdat2():
    storms, pts = parse_hurdat2(FIX)
    assert list(storms.storm_id) == ["AL111989", "AL012000"]
    assert len(pts) == 6
    hugo = pts[pts.storm_id == "AL111989"]
    assert hugo.lon.max() < 0  # W longitudes are negative
    assert (hugo.record_id == "L").sum() == 1
    assert pd.isna(pts.iloc[-1].pressure_mb)  # -999 -> missing


def test_interpolate_hourly_fills_gaps():
    _, pts = parse_hurdat2(FIX)
    h = interpolate_hourly(pts)
    hugo = h[h.storm_id == "AL111989"]
    assert len(hugo) == 13  # 18Z -> 06Z next day, hourly
    assert hugo.lat.is_monotonic_increasing


def test_haversine_known_distance():
    # Columbia, SC -> Charleston, SC ~ 170 km great-circle
    assert haversine_km(34.0007, -81.0348, 32.7765, -79.9311) == pytest.approx(170, abs=5)


def test_nearest_km():
    ref = np.array([[32.78, -79.93], [34.0, -81.0]])
    d = nearest_km(np.array([32.78]), np.array([-79.93]), ref)
    assert d[0] == pytest.approx(0, abs=1e-6)


def test_county_exposure_counts_hugo_for_charleston_only():
    _, pts = parse_hurdat2(FIX)
    h = interpolate_hourly(pts)
    counties = pd.DataFrame({"fips": ["45019", "45045"], "lat": [32.83, 34.89], "lon": [-79.95, -82.39]})
    x = county_exposure(counties, h, pts[pts.record_id == "L"], 1980, 2010)
    assert x.loc["45019", "hu_storms_100km"] == 1
    assert x.loc["45019", "mh_storms_100km"] == 1
    assert x.loc["45045", "hu_storms_100km"] == 0  # Greenville is ~300 km inland
    assert x.loc["45019", "landfalls_150km"] == 1
    assert x.loc["45019", "max_wind_100km_kt"] == 120
    # TESTONE (2000) is outside the window and far away
    assert x["ts_storms_200km"].max() == 1
