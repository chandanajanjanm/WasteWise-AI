from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.dummy import DummyRegressor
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


FORECAST_HORIZON_DAYS = 7


def train() -> dict[str, object]:
    source = "perishable_inventory.csv"
    frame = pd.read_csv(RAW_DATA_DIR / source, parse_dates=["date"])
    require_columns(
        frame,
        {
            "product_id",
            "date",
            "category",
            "opening_stock",
            "units_received",
            "units_sold",
            "unit_price",
            "discount_pct",
            "days_to_expiry",
            "temperature_c",
            "waste_units",
            "stockout_flag",
        },
        source,
    )
    frame = frame.sort_values(["product_id", "date"]).reset_index(drop=True)
    frame["future_period_start"] = frame.groupby("product_id", sort=False)["date"].shift(-1)
    frame["future_period_end"] = frame.groupby("product_id", sort=False)["date"].shift(
        -FORECAST_HORIZON_DAYS
    )
    frame["target_future_waste_7d"] = np.nan

    for _, indexes in frame.groupby("product_id", sort=False).groups.items():
        waste = frame.loc[indexes, "waste_units"].to_numpy(dtype=float)
        if len(waste) <= FORECAST_HORIZON_DAYS:
            continue
        cumulative = np.concatenate(([0.0], np.cumsum(waste)))
        valid_rows = len(waste) - FORECAST_HORIZON_DAYS
        frame.loc[indexes[:valid_rows], "target_future_waste_7d"] = (
            cumulative[FORECAST_HORIZON_DAYS + 1 :]
            - cumulative[1 : valid_rows + 1]
        )

    target = "target_future_waste_7d"
    categorical_features = ["product_id", "category"]
    numeric_features = [
        "opening_stock",
        "units_received",
        "units_sold",
        "unit_price",
        "discount_pct",
        "days_to_expiry",
        "temperature_c",
        "stockout_flag",
        "forecast_start_day_of_week",
        "forecast_start_month",
    ]
    frame["forecast_start_day_of_week"] = (
        frame["future_period_start"].dt.dayofweek.astype("float")
    )
    frame["forecast_start_month"] = frame["future_period_start"].dt.month.astype("float")
    feature_columns = categorical_features + numeric_features
    if "waste_units" in feature_columns or target in feature_columns:
        raise ValueError("Waste outcomes must not be included in model features.")

    training_frame = frame.dropna(
        subset=feature_columns + [target, "future_period_end", "future_period_start"]
    ).copy()
    training_frame["product_id"] = training_frame["product_id"].astype(str)
    cutoff = chronological_cutoff(training_frame["date"])
    train_mask = (
        (training_frame["date"] < cutoff)
        & (training_frame["future_period_end"] < cutoff)
    )
    test_mask = training_frame["date"] >= cutoff
    train_rows = training_frame.loc[train_mask]
    test_rows = training_frame.loc[test_mask]
    if train_rows.empty or test_rows.empty:
        raise ValueError("The food-waste chronological split produced an empty partition.")
    if not (train_rows["future_period_end"] < cutoff).all():
        raise ValueError("Food-waste training labels overlap the chronological holdout.")

    validation_cutoff = chronological_cutoff(train_rows["date"])
    inner_train = train_rows.loc[
        (train_rows["date"] < validation_cutoff)
        & (train_rows["future_period_end"] < validation_cutoff)
    ]
    inner_validation = train_rows.loc[train_rows["date"] >= validation_cutoff]
    if inner_train.empty or inner_validation.empty:
        raise ValueError("The food-waste model-selection split produced an empty partition.")

    tree_estimator = ExtraTreesRegressor(
        n_estimators=300,
        min_samples_leaf=2,
        random_state=RANDOM_STATE,
        n_jobs=-1,
    )
    validation_pipeline = make_pipeline(
        numeric_features, categorical_features, tree_estimator
    )
    validation_pipeline.fit(
        inner_train[feature_columns], inner_train[target]
    )
    validation_predictions = validation_pipeline.predict(
        inner_validation[feature_columns]
    )
    validation_zero_baseline_mae = float(
        mean_absolute_error(
            inner_validation[target], np.zeros(len(inner_validation))
        )
    )
    validation_tree_mae = float(
        mean_absolute_error(inner_validation[target], validation_predictions)
    )
    use_zero_baseline = validation_zero_baseline_mae <= validation_tree_mae
    selected_estimator = (
        DummyRegressor(strategy="constant", constant=0.0)
        if use_zero_baseline
        else ExtraTreesRegressor(
            n_estimators=300,
            min_samples_leaf=2,
            random_state=RANDOM_STATE,
            n_jobs=-1,
        )
    )
    pipeline = make_pipeline(
        numeric_features,
        categorical_features,
        selected_estimator,
    )
    pipeline.fit(train_rows[feature_columns], train_rows[target])
    predictions = pipeline.predict(test_rows[feature_columns])
    metrics = {
        "mae": float(mean_absolute_error(test_rows[target], predictions)),
        "rmse": float(np.sqrt(mean_squared_error(test_rows[target], predictions))),
        "r2": float(r2_score(test_rows[target], predictions)),
        "training_mean_baseline_mae": float(
            mean_absolute_error(
                test_rows[target],
                np.full(len(test_rows), train_rows[target].mean()),
            )
        ),
        "zero_baseline_mae": float(
            mean_absolute_error(test_rows[target], np.zeros(len(test_rows)))
        ),
    }
    artifact_path = save_artifact(
        "food_waste.joblib",
        pipeline,
        feature_columns,
        target,
        metrics,
        {
            "source": source,
            "forecast_horizon_days": FORECAST_HORIZON_DAYS,
            "inputs_as_of": "the day before the forecast period starts",
            "split": "chronological by feature date with a 7-day purge",
            "test_start": cutoff.date().isoformat(),
            "training_rows": int(len(train_rows)),
            "test_rows": int(len(test_rows)),
            "excluded_columns": ["waste_units", target],
            "selected_estimator": (
                "zero_baseline" if use_zero_baseline else "extra_trees_regressor"
            ),
            "selection_rule": "lowest MAE on an inner chronological holdout",
            "inner_validation_mae": {
                "extra_trees": validation_tree_mae,
                "zero_baseline": validation_zero_baseline_mae,
            },
        },
    )
    return {
        "model": "food_waste",
        "artifact": str(artifact_path),
        "source": source,
        "target": "sum of waste_units over the following 7 days",
        "metrics": metrics,
    }


if __name__ == "__main__":
    print(train())