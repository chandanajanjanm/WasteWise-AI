from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from training_utils import (
    RAW_DATA_DIR,
    RANDOM_STATE,
    chronological_cutoff,
    make_pipeline,
    require_columns,
    save_artifact,
)


def train() -> dict[str, object]:
    source = "perishable_inventory.csv"
    frame = pd.read_csv(RAW_DATA_DIR / source, parse_dates=["date"])
    require_columns(
        frame,
        {
            "product_id",
            "date",
            "category",
            "units_sold",
            "unit_price",
            "discount_pct",
        },
        source,
    )
    frame = frame.sort_values(["product_id", "date"]).reset_index(drop=True)
    by_product = frame.groupby("product_id", sort=False)

    frame["target_units_sold"] = by_product["units_sold"].shift(-1)
    frame["target_date"] = by_product["date"].shift(-1)
    frame["sales_lag_1"] = frame["units_sold"]
    frame["sales_lag_7"] = by_product["units_sold"].shift(6)
    frame["sales_rolling_mean_7"] = by_product["units_sold"].transform(
        lambda sales: sales.rolling(7, min_periods=7).mean()
    )
    frame["target_unit_price"] = by_product["unit_price"].shift(-1)
    frame["target_discount_pct"] = by_product["discount_pct"].shift(-1)

    target_dates = frame["target_date"]
    frame["target_day_of_week"] = target_dates.dt.dayofweek
    frame["target_day_of_month"] = target_dates.dt.day
    frame["target_month"] = target_dates.dt.month
    frame["target_is_weekend"] = (target_dates.dt.dayofweek >= 5).astype("float")
    frame["target_day_of_year_sin"] = np.sin(
        2 * np.pi * target_dates.dt.dayofyear / 365.25
    )
    frame["target_day_of_year_cos"] = np.cos(
        2 * np.pi * target_dates.dt.dayofyear / 365.25
    )

    categorical_features = ["product_id", "category"]
    numeric_features = [
        "sales_lag_1",
        "sales_lag_7",
        "sales_rolling_mean_7",
        "target_unit_price",
        "target_discount_pct",
        "target_day_of_week",
        "target_day_of_month",
        "target_month",
        "target_is_weekend",
        "target_day_of_year_sin",
        "target_day_of_year_cos",
    ]
    feature_columns = categorical_features + numeric_features
    training_frame = frame.dropna(
        subset=feature_columns + ["target_units_sold", "target_date"]
    ).copy()
    training_frame["product_id"] = training_frame["product_id"].astype(str)

    cutoff = chronological_cutoff(training_frame["target_date"])
    train_mask = training_frame["target_date"] < cutoff
    test_mask = training_frame["target_date"] >= cutoff
    train_rows = training_frame.loc[train_mask]
    test_rows = training_frame.loc[test_mask]
    if train_rows.empty or test_rows.empty:
        raise ValueError("The demand forecast chronological split produced an empty partition.")

    pipeline = make_pipeline(
        numeric_features,
        categorical_features,
        ExtraTreesRegressor(
            n_estimators=300,
            min_samples_leaf=2,
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
    )
    pipeline.fit(train_rows[feature_columns], train_rows["target_units_sold"])
    predictions = pipeline.predict(test_rows[feature_columns])
    metrics = {
        "mae": float(mean_absolute_error(test_rows["target_units_sold"], predictions)),
        "rmse": float(
            np.sqrt(mean_squared_error(test_rows["target_units_sold"], predictions))
        ),
        "r2": float(r2_score(test_rows["target_units_sold"], predictions)),
        "lag_1_baseline_mae": float(
            mean_absolute_error(test_rows["target_units_sold"], test_rows["sales_lag_1"])
        ),
    }
    artifact_path = save_artifact(
        "demand_forecast.joblib",
        pipeline,
        feature_columns,
        "target_units_sold",
        metrics,
        {
            "source": source,
            "forecast_horizon_days": 1,
            "split": "chronological by target date",
            "test_start": cutoff.date().isoformat(),
            "training_rows": int(len(train_rows)),
            "test_rows": int(len(test_rows)),
            "known_in_advance_features": [
                "target calendar",
                "scheduled target-day price",
                "scheduled target-day promotion",
            ],
        },
    )
    return {
        "model": "demand_forecast",
        "artifact": str(artifact_path),
        "source": source,
        "target": "next-day units_sold",
        "metrics": metrics,
    }


if __name__ == "__main__":
    print(train())