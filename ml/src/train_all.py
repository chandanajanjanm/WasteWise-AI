from __future__ import annotations

import json

from train_discount_model import train as train_discount
from train_expiry_risk import train as train_expiry_risk
from train_forecast import train as train_forecast
from train_waste_model import train as train_waste
from training_utils import ARTIFACTS_DIR, write_json


def train_all() -> list[dict[str, object]]:
    results = [
        train_forecast(),
        train_expiry_risk(),
        train_waste(),
        train_discount(),
    ]
    write_json(ARTIFACTS_DIR / "metrics.json", {"models": results})
    return results


if __name__ == "__main__":
    reports = train_all()
    for report in reports:
        print(json.dumps(report, indent=2))
