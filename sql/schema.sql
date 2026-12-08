-- StormReady SC SQLite schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS counties (
    fips            TEXT PRIMARY KEY,
    state_fips      TEXT NOT NULL,
    state           TEXT,
    name            TEXT NOT NULL,
    lat             REAL NOT NULL,
    lon             REAL NOT NULL,
    area_km2        REAL,
    population      INTEGER,
    dist_coast_km   REAL,
    fema_hurricane_decl INTEGER,   -- FEMA hurricane declarations (label, 1953-2016 window)
    fema_all_decl   INTEGER
);

CREATE TABLE IF NOT EXISTS storms (
    storm_id  TEXT PRIMARY KEY,    -- NHC id, e.g. AL111989 (Hugo)
    name      TEXT,
    year      INTEGER,
    n_fixes   INTEGER
);

CREATE TABLE IF NOT EXISTS track_points (
    storm_id    TEXT NOT NULL REFERENCES storms(storm_id),
    ts          TEXT NOT NULL,
    record_id   TEXT,             -- 'L' = landfall
    status      TEXT,             -- TD/TS/HU/EX/...
    lat         REAL, lon REAL,
    wind_kt     INTEGER,
    pressure_mb INTEGER
);
CREATE INDEX IF NOT EXISTS ix_track_storm ON track_points(storm_id);
CREATE INDEX IF NOT EXISTS ix_track_latlon ON track_points(lat, lon);

-- One row per county per feature window ('label' = 1953-2016, 'current' = 1953-2023)
CREATE TABLE IF NOT EXISTS county_exposure (
    fips TEXT NOT NULL REFERENCES counties(fips),
    window TEXT NOT NULL,
    ts_storms_100km INTEGER, hu_storms_100km INTEGER, mh_storms_100km INTEGER,
    ts_storms_200km INTEGER, hu_storms_200km INTEGER, mh_storms_200km INTEGER,
    ts_rate_100km REAL, hu_rate_100km REAL, mh_rate_100km REAL,
    ts_rate_200km REAL, hu_rate_200km REAL, mh_rate_200km REAL,
    max_wind_100km_kt REAL, hu_hours_100km INTEGER, landfalls_150km INTEGER,
    PRIMARY KEY (fips, window)
);

CREATE TABLE IF NOT EXISTS risk_scores (
    fips TEXT PRIMARY KEY REFERENCES counties(fips),
    risk_prob REAL,          -- P(high hurricane-disaster burden)
    expected_decl_per_decade REAL,
    risk_tier TEXT,
    model_version TEXT
);

CREATE TABLE IF NOT EXISTS shelters (
    shelter_id TEXT PRIMARY KEY,
    name TEXT, county_fips TEXT, address TEXT,
    lat REAL, lon REAL,
    capacity INTEGER,
    pet_friendly INTEGER,
    ada INTEGER,
    source TEXT              -- 'placeholder' until fetch_shelters.py runs on an allowed network
);
