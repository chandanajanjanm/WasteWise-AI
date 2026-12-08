from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupShuffleSplit

from training_utils import (
    ARTIFACTS_DIR,
    RAW_DATA_DIR,
    RANDOM_STATE,
    make_pipeline,
    require_columns,
    save_artifact,
)


def train() -> dict[str, object]:
    source = "discount_scenarios_simulated.csv"
    frame = pd.read_csv(RAW_DATA_DIR / source)
    products = pd.read_csv(RAW_DATA_DIR / "products.csv")
    require_columns(
        frame,
        {
            "batch_id",
            "product_id",
            "days_to_expiry",
            "quantity_remaining",
            "discount_pct",
            "estimated_units_sold_simulated",
        },
        source,
    )
    require_columns(products, {"product_id", "selling_price", "unit_cost"}, "products.csv")
    frame = frame.merge(
        products[["product_id", "selling_price", "unit_cost"]],
        on="product_id",
        how="left",
        validate="many_to_one",
    )
    if frame[["selling_price", "unit_cost"]].isna().any().any():
        raise ValueError("Some simulated discount rows have no matching product price/cost.")

    target = "estimated_units_sold_simulated"
    categorical_features = ["product_id"]
    numeric_features = [
        "days_to_expiry",
        "quantity_remaining",
        "discount_pct",
        "selling_price",
        "unit_cost",
    ]
    feature_columns = categorical_features + numeric_features
    frame["product_id"] = frame["product_id"].astype(str)
    if not frame["batch_id"].notna().all():
        raise ValueError("Every simulated discount scenario must have a batch_id.")

    splitter = GroupShuffleSplit(
        n_splits=1, test_size=0.2, random_state=RANDOM_STATE
    )
    train_indexes, test_indexes = next(
        splitter.split(frame[feature_columns], frame[target], groups=frame["batch_id"])
    )
    train_rows = frame.iloc[train_indexes]
    test_rows = frame.iloc[test_indexes]
    if set(train_rows["batch_id"]).intersection(test_rows["batch_id"]):
        raise ValueError("Discount scenarios for the same batch crossed the train/test split.")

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
    pipeline.fit(train_rows[feature_columns], train_rows[target])
    predictions = pipeline.predict(test_rows[feature_columns])
    baseline = np.full(len(test_rows), train_rows[target].mean())
    metrics = {
        "mae": float(mean_absolute_error(test_rows[target], predictions)),
        "rmse": float(np.sqrt(mean_squared_error(test_rows[target], predictions))),
        "r2": float(r2_score(test_rows[target], predictions)),
        "training_mean_baseline_mae": float(
            mean_absolute_error(test_rows[target], baseline)
        ),
    }
    discounts = sorted(float(value) for value in frame["discount_pct"].unique())
    batches = pd.read_csv(RAW_DATA_DIR / "inventory_batches.csv")
    require_columns(
        batches,
        {
            "batch_id",
            "product_id",
            "days_to_expiry",
            "quantity_remaining",
            "unit_price",
            "unit_cost",
        },
        "inventory_batches.csv",
    )
    candidate_rows = batches[
        [
            "batch_id",
            "product_id",
            "days_to_expiry",
            "quantity_remaining",
            "unit_price",
            "unit_cost",
        ]
    ].rename(columns={"unit_price": "selling_price"})
    candidate_rows = candidate_rows.merge(
        pd.DataFrame({"discount_pct": discounts}), how="cross"
    )
    candidate_rows["product_id"] = candidate_rows["product_id"].astype(str)
    candidate_rows["predicted_units_sold"] = np.clip(
        pipeline.predict(candidate_rows[feature_columns]),
        0,
        candidate_rows["quantity_remaining"],
    )
    candidate_rows["projected_gross_margin"] = candidate_rows[
        "predicted_units_sold"
    ] * (
        candidate_rows["selling_price"]
        * (1 - candidate_rows["discount_pct"] / 100)
        - candidate_rows["unit_cost"]
    )
    recommendations = candidate_rows.loc[
        candidate_rows.groupby("batch_id")["projected_gross_margin"].idxmax(),
        [
            "batch_id",
            "product_id",
            "discount_pct",
            "predicted_units_sold",
            "projected_gross_margin",
        ],
    ].sort_values("batch_id")

    artifact_path = save_artifact(
        "discount_recommendation.joblib",
        pipeline,
        feature_columns,
        target,
        metrics,
        {
            "source": source,
            "source_is_simulated": True,
            "split": "group holdout by batch_id",
            "training_rows": int(len(train_rows)),
            "test_rows": int(len(test_rows)),
            "test_batches": int(test_rows["batch_id"].nunique()),
            "candidate_discounts_pct": sorted(
                int(value) for value in frame["discount_pct"].unique()
            ),
            "recommendation_objective": (
                "maximize predicted units sold times (discounted selling price minus unit cost)"
            ),
            "recommendations_file": "discount_recommendations.csv",
            "limitations": (
                "Scenario-derived prototype only; not evidence of real customer price response."
            ),
        },
    )
    recommendations_path = ARTIFACTS_DIR / "discount_recommendations.csv"
    recommendations_path.parent.mkdir(parents=True, exist_ok=True)
    recommendations.to_csv(recommendations_path, index=False)
    return {
        "model": "discount_recommendation",
        "artifact": str(artifact_path),
        "recommendations": str(recommendations_path),
        "source": source,
        "target": target,
        "metrics": metrics,
        "limitations": "Trained on simulated scenarios; not real customer response evidence.",
    }


if __name__ == "__main__":
    print(train())