"""County geometry helpers: centroids, area, distance to coastline."""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.neighbors import BallTree

EARTH_KM = 6371.0088


def _ring_centroid_area(ring):
    """Planar centroid/area of a lon/lat ring, scaled to km at the ring's latitude."""
    xs = np.array([p[0] for p in ring]); ys = np.array([p[1] for p in ring])
    lat0 = math.radians(ys.mean())
    kx, ky = 111.320 * math.cos(lat0), 110.574
    x, y = xs * kx, ys * ky
    cross = x[:-1] * y[1:] - x[1:] * y[:-1]
    a = cross.sum() / 2
    if abs(a) < 1e-12:
        return xs.mean(), ys.mean(), 0.0
    cx = ((x[:-1] + x[1:]) * cross).sum() / (6 * a)
    cy = ((y[:-1] + y[1:]) * cross).sum() / (6 * a)
    return cx / kx, cy / ky, abs(a)


def load_counties(path: str | Path) -> tuple[pd.DataFrame, dict]:
    gj = json.loads(Path(path).read_text(encoding="latin-1"))
    rows = []
    for f in gj["features"]:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        parts = [_ring_centroid_area(p[0]) for p in polys]
        area = sum(p[2] for p in parts)
        cx = sum(p[0] * p[2] for p in parts) / area if area else parts[0][0]
        cy = sum(p[1] * p[2] for p in parts) / area if area else parts[0][1]
        fips = f["id"]
        rows.append({"fips": fips, "state_fips": fips[:2], "name": f["properties"].get("NAME"),
                     "lon": cx, "lat": cy, "area_km2": area})
    return pd.DataFrame(rows), gj


def coastline_points(path: str | Path, bbox=(-110, 15, -55, 52)) -> np.ndarray:
    """All coastline vertices (lat, lon in degrees) inside bbox."""
    gj = json.loads(Path(path).read_text())
    pts = []
    for f in gj["features"]:
        g = f["geometry"]
        lines = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
        for line in lines:
            for lon, lat in line:
                if bbox[0] <= lon <= bbox[2] and bbox[1] <= lat <= bbox[3]:
                    pts.append((lat, lon))
    return np.array(pts)


def nearest_km(lat, lon, ref_latlon: np.ndarray) -> np.ndarray:
    tree = BallTree(np.radians(ref_latlon), metric="haversine")
    d, _ = tree.query(np.radians(np.column_stack([lat, lon])), k=1)
    return d[:, 0] * EARTH_KM


def haversine_km(lat1, lon1, lat2, lon2):
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dphi = p2 - p1; dl = np.radians(np.asarray(lon2) - np.asarray(lon1))
    a = np.sin(dphi / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 2 * EARTH_KM * np.arcsin(np.sqrt(a))
