from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder


ML_ROOT = Path(__file__).resolve().parents[1]
RAW_DATA_DIR = ML_ROOT / "data" / "raw"
ARTIFACTS_DIR = ML_ROOT / "artifacts"
RANDOM_STATE = 42


def require_columns(
    frame: pd.DataFrame, required: set[str], source_name: str
) -> None:
    missing = sorted(required.difference(frame.columns))
    if missing:
        raise ValueError(f"{source_name} is missing required columns: {missing}")


def chronological_cutoff(dates: pd.Series, train_fraction: float = 0.8) -> pd.Timestamp:
    unique_dates = pd.DatetimeIndex(pd.to_datetime(dates).dropna().unique()).sort_values()
    if len(unique_dates) < 2:
        raise ValueError("At least two distinct dates are required for a chronological split.")
    cutoff_index = min(max(int(len(unique_dates) * train_fraction), 1), len(unique_dates) - 1)
    return pd.Timestamp(unique_dates[cutoff_index])


def make_pipeline(
    numeric_features: list[str],
    categorical_features: list[str],
    estimator: Any,
) -> Pipeline:
    transformers: list[tuple[str, Pipeline, list[str]]] = []
    if numeric_features:
        transformers.append(
            (
                "numeric",
                Pipeline([("imputer", SimpleImputer(strategy="median"))]),
                numeric_features,
            )
        )
    if categorical_features:
        transformers.append(
            (
                "categorical",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("one_hot", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                categorical_features,
            )
        )
    return Pipeline(
        [
            ("preprocessor", ColumnTransformer(transformers=transformers)),
            ("model", estimator),
        ]
    )


def save_artifact(
    filename: str,
    pipeline: Pipeline,
    feature_columns: list[str],
    target: str,
    metrics: dict[str, Any],
    metadata: dict[str, Any],
) -> Path:
    import joblib

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_path = ARTIFACTS_DIR / filename
    joblib.dump(
        {
            "model": pipeline,
            "feature_columns": feature_columns,
            "target": target,
            "metrics": metrics,
            "metadata": metadata,
        },
        artifact_path,
    )
    return artifact_path


def write_json(path: Path, payload: dict[str, Any]) -> None:
    def json_default(value: Any) -> Any:
        if isinstance(value, (np.integer, np.floating)):
            value = value.item()
        if isinstance(value, (pd.Timestamp, Path)):
            return str(value)
        if isinstance(value, float) and not math.isfinite(value):
            return None
        raise TypeError(f"Cannot serialize {type(value).__name__} to JSON.")

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, indent=2, default=json_default, allow_nan=False) + "\n",
        encoding="utf-8",
    )
