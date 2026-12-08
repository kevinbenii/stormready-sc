"""Forward check: how did the scores rank the SC counties FEMA declared for Individual
Assistance (housing) after Hurricane Ian (2022) and Hurricane Helene (2024)?

Neither storm's declarations were in the training label (1953-2016). Helene's 2024
track is not in this HURDAT2 copy either, so this is a true out-of-time test.
"""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
from sklearn.metrics import roc_auc_score

from .db import connect

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    d = pd.read_csv(ROOT / "data/raw/fema_declarations_recent_southeast.csv", dtype={"fipsCountyCode": str})
    d = d[d.state == "SC"].assign(fips=lambda x: "45" + x.fipsCountyCode.str.zfill(3))
    with connect() as con:
        r = pd.read_sql("SELECT fips, risk_prob FROM risk_scores WHERE fips LIKE '45%'", con)
    out = {}
    for ev in ("Ian", "Helene"):
        ih = set(d[(d.event == ev) & d.ihProgramDeclared].fips)
        y = r.fips.isin(ih)
        top10 = set(r.nlargest(10, "risk_prob").fips)
        out[ev] = {"ia_counties": len(ih), "roc_auc": round(roc_auc_score(y, r.risk_prob), 3),
                   "ia_counties_in_model_top10": len(ih & top10)}
    path = ROOT / "reports/metrics.json"
    m = json.loads(path.read_text()); m["forward_check_sc"] = out
    path.write_text(json.dumps(m, indent=2))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
