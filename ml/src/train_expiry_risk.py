from __future__ import annotations

import pandas as pd
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

from training_utils import (
    RAW_DATA_DIR,
    RANDOM_STATE,
    chronological_cutoff,
    make_pipeline,
    require_columns,
    save_artifact,
)


def train() -> dict[str, object]:
    source = "inventory_batches.csv"
    frame = pd.read_csv(RAW_DATA_DIR / source, parse_dates=["snapshot_date"])
    require_columns(
        frame,
        {
            "product_id",
            "category",
            "snapshot_date",
            "initial_quantity",
            "quantity_remaining",
            "days_to_expiry",
            "avg_daily_sales_7d",
            "expected_demand_before_expiry",
            "unit_price",
            "unit_cost",
            "discount_pct",
            "expiry_risk_label",
        },
        source,
    )

    target = "expiry_risk_label"
    excluded = {
        target,
        "waste_units_actual_simulated",
        "batch_id",
        "received_at",
        "snapshot_date",
        "expiry_date",
    }
    feature_columns = [column for column in frame.columns if column not in excluded]
    categorical_features = ["product_id", "category"]
    numeric_features = [column for column in feature_columns if column not in categorical_features]
    frame["product_id"] = frame["product_id"].astype(str)
    if target in feature_columns:
        raise ValueError("expiry_risk_label must not be included among model features.")

    cutoff = chronological_cutoff(frame["snapshot_date"])
    train_rows = frame.loc[frame["snapshot_date"] < cutoff]
    test_rows = frame.loc[frame["snapshot_date"] >= cutoff]
    if train_rows.empty or test_rows.empty:
        raise ValueError("The expiry-risk chronological split produced an empty partition.")
    if train_rows[target].nunique() < 2:
        raise ValueError("The expiry-risk training partition must contain both label classes.")

    pipeline = make_pipeline(
        numeric_features,
        categorical_features,
        ExtraTreesClassifier(
            n_estimators=300,
            min_samples_leaf=2,
            class_weight="balanced",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
    )
    pipeline.fit(train_rows[feature_columns], train_rows[target])
    predictions = pipeline.predict(test_rows[feature_columns])
    probabilities = pipeline.predict_proba(test_rows[feature_columns])[:, 1]
    metrics = {
        "accuracy": float(accuracy_score(test_rows[target], predictions)),
        "balanced_accuracy": float(
            balanced_accuracy_score(test_rows[target], predictions)
        ),
        "precision": float(precision_score(test_rows[target], predictions, zero_division=0)),
        "recall": float(recall_score(test_rows[target], predictions, zero_division=0)),
        "f1": float(f1_score(test_rows[target], predictions, zero_division=0)),
        "roc_auc": (
            float(roc_auc_score(test_rows[target], probabilities))
            if test_rows[target].nunique() == 2
            else None
        ),
        "majority_class_baseline_accuracy": float(
            max(test_rows[target].value_counts(normalize=True))
        ),
    }
    artifact_path = save_artifact(
        "expiry_risk.joblib",
        pipeline,
        feature_columns,
        target,
        metrics,
        {
            "source": source,
            "split": "chronological by snapshot_date",
            "test_start": cutoff.date().isoformat(),
            "training_rows": int(len(train_rows)),
            "test_rows": int(len(test_rows)),
            "excluded_columns": sorted(excluded),
        },
    )
    return {
        "model": "expiry_risk",
        "artifact": str(artifact_path),
        "source": source,
        "target": target,
        "metrics": metrics,
    }


if __name__ == "__main__":
    print(train())