"""Build step 3: train and evaluate the county hurricane-risk model, then score every county.

Task: predict whether a county carries a HIGH hurricane-disaster burden, defined as
>= 4 FEMA hurricane declarations in the label window (roughly the top quarter of
counties east of 100°W). Features are physical hazard exposure from NOAA HURDAT2
tracks plus geography and population; FEMA declarations are never used as inputs.

Evaluation is spatial: leave-states-out GroupKFold, plus a held-out test on South
Carolina (the model is trained without any SC county).
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, brier_score_loss, f1_score,
                             mean_absolute_error, roc_auc_score)
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .db import connect

ROOT = Path(__file__).resolve().parents[1]
HIGH_RISK_MIN_DECL = 4
SEED = 42
MODEL_VERSION = "v0.1"

FEATURES = [
    "ts_rate_100km", "hu_rate_100km", "mh_rate_100km",
    "ts_rate_200km", "hu_rate_200km", "mh_rate_200km",
    "max_wind_100km_kt", "hu_hours_100km", "landfalls_150km",
    "log_dist_coast_km", "log_pop",
]
PRIMARY = "logistic_regression"  # beat gradient boosting under leave-states-out CV; see reports/metrics.json

QUERY = """
SELECT c.fips, c.state_fips, c.name, c.lat, c.lon, c.population, c.dist_coast_km,
       c.fema_hurricane_decl, e.*
FROM counties c JOIN county_exposure e ON e.fips = c.fips AND e.window = :window
"""


def load(window: str) -> pd.DataFrame:
    with connect() as con:
        df = pd.read_sql(QUERY, con, params={"window": window})
    df = df.loc[:, ~df.columns.duplicated()]
    df["log_dist_coast_km"] = np.log1p(df.dist_coast_km)
    df["log_pop"] = np.log1p(df.population.fillna(df.population.median()))
    # hu_hours depends on window length; convert to hours per decade
    years = 64 if window == "label" else 71
    df["hu_hours_100km"] = df.hu_hours_100km / years * 10
    df["landfalls_150km"] = df.landfalls_150km / years * 10
    return df


def models():
    return {
        "baseline_distance_to_coast": ("dist", make_pipeline(StandardScaler(), LogisticRegression())),
        "logistic_regression": ("all", make_pipeline(StandardScaler(), LogisticRegression(max_iter=3000))),
        "gradient_boosting": ("all", HistGradientBoostingClassifier(
            max_iter=200, learning_rate=0.04, max_depth=3, min_samples_leaf=40,
            l2_regularization=2.0, random_state=SEED)),
    }


def cols(kind):
    return ["dist_coast_km"] if kind == "dist" else FEATURES


def scores(y, p, thr=0.5):
    return {"roc_auc": roc_auc_score(y, p), "pr_auc": average_precision_score(y, p),
            "f1": f1_score(y, p >= thr), "brier": brier_score_loss(y, p), "n": int(len(y)),
            "positives": int(y.sum())}


def main() -> None:
    df = load("label").dropna(subset=["fema_hurricane_decl"]).reset_index(drop=True)
    y = (df.fema_hurricane_decl >= HIGH_RISK_MIN_DECL).astype(int).to_numpy()
    groups = df.state_fips.to_numpy()
    exposed = (df.ts_rate_200km > 0).to_numpy()  # counties any tropical storm came within 200 km of
    is_sc = (df.state_fips == "45").to_numpy()

    report = {"task": f"P(county has >= {HIGH_RISK_MIN_DECL} FEMA hurricane declarations, 1953-2016)",
              "n_counties": int(len(df)), "positive_rate": float(y.mean()),
              "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "model_version": MODEL_VERSION, "cv": {}, "sc_holdout": {}}

    gkf = GroupKFold(n_splits=5)
    oof = {}
    for name, (kind, m) in models().items():
        X = df[cols(kind)].to_numpy()
        p = np.zeros(len(df))
        for tr, te in gkf.split(X, y, groups):
            p[te] = clone(m).fit(X[tr], y[tr]).predict_proba(X[te])[:, 1]
        oof[name] = p
        report["cv"][name] = {"all_counties": scores(y, p), "storm_exposed_only": scores(y[exposed], p[exposed])}
        # South Carolina as an external test: train on every other state
        mm = clone(m).fit(X[~is_sc], y[~is_sc])
        report["sc_holdout"][name] = scores(y[is_sc], mm.predict_proba(X[is_sc])[:, 1])

    # Count model: expected declarations, Poisson loss, vs. mean baseline (leave-states-out)
    Xa = df[FEATURES].to_numpy(); yc = df.fema_hurricane_decl.to_numpy()
    pc = np.zeros(len(df)); pb = np.zeros(len(df))
    reg = HistGradientBoostingRegressor(loss="poisson", max_iter=300, learning_rate=0.05,
                                        max_leaf_nodes=15, min_samples_leaf=20, random_state=SEED)
    for tr, te in gkf.split(Xa, yc, groups):
        pc[te] = clone(reg).fit(Xa[tr], yc[tr]).predict(Xa[te]); pb[te] = yc[tr].mean()
    report["count_model"] = {"mae": mean_absolute_error(yc, pc), "mae_baseline_mean": mean_absolute_error(yc, pb),
                             "mae_storm_exposed": mean_absolute_error(yc[exposed], pc[exposed]),
                             "mae_baseline_storm_exposed": mean_absolute_error(yc[exposed], pb[exposed])}

    # Final models on all data -> permutation importance + scores on current (1953-2023) exposure
    clf = clone(models()[PRIMARY][1]).fit(Xa, y)
    pi = permutation_importance(clf, Xa, y, scoring="roc_auc", n_repeats=10, random_state=SEED)
    report["feature_importance"] = dict(sorted(zip(FEATURES, pi.importances_mean.round(4).tolist()),
                                               key=lambda kv: -kv[1]))
    regf = clone(reg).fit(Xa, yc)

    cur = load("current")
    cur["risk_prob"] = clf.predict_proba(cur[FEATURES].to_numpy())[:, 1]
    cur["expected_decl_per_decade"] = regf.predict(cur[FEATURES].to_numpy()) / 6.4  # label window = 6.4 decades
    cur["risk_tier"] = pd.cut(cur.risk_prob, [-0.01, 0.25, 0.5, 0.75, 1.01],
                              labels=["Low", "Moderate", "High", "Very high"]).astype(str)
    cur["model_version"] = MODEL_VERSION
    with connect() as con:
        con.execute("DELETE FROM risk_scores")
        cur[["fips", "risk_prob", "expected_decl_per_decade", "risk_tier", "model_version"]].to_sql(
            "risk_scores", con, if_exists="append", index=False)

    lr = clf[-1]
    report["primary_model"] = PRIMARY
    report["logit_coefficients_standardized"] = dict(sorted(zip(FEATURES, lr.coef_[0].round(3).tolist()),
                                                            key=lambda kv: -abs(kv[1])))
    (ROOT / "reports").mkdir(exist_ok=True)
    (ROOT / "reports/metrics.json").write_text(json.dumps(report, indent=2, default=float))
    gb = report["cv"][PRIMARY]; base = report["cv"]["baseline_distance_to_coast"]
    print(f"{PRIMARY} CV ROC-AUC {gb['all_counties']['roc_auc']:.3f} | exposed {gb['storm_exposed_only']['roc_auc']:.3f}"
          f" | SC holdout {report['sc_holdout'][PRIMARY]['roc_auc']:.3f}")
    print(f"Baseline CV ROC-AUC {base['all_counties']['roc_auc']:.3f} | exposed {base['storm_exposed_only']['roc_auc']:.3f}")
    


if __name__ == "__main__":
    main()
