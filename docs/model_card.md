# WasteWise ML model training

## Train all models

From the repository root, install the ML dependencies and run:

```powershell
python -m pip install -r .\ml\requirements.txt
python .\ml\src\train_all.py
```

The training scripts read datasets from `ml/data/raw/` and save the fitted
scikit-learn pipelines and their evaluation details in `ml/artifacts/`.
`metrics.json` contains the holdout metrics for all four models. Each `.joblib`
file contains a `model` pipeline, ordered `feature_columns`, `target`, holdout
`metrics`, and training `metadata`.
`discount_recommendations.csv` contains the simulated-scenario model's
per-batch discount choice, predicted units sold, and projected gross margin.

## Models and evaluation

| Artifact | Dataset and target | Evaluation split |
| --- | --- | --- |
| `demand_forecast.joblib` | `perishable_inventory.csv`; next-day `units_sold` | Chronological by target date; last 20% of dates held out |
| `expiry_risk.joblib` | `inventory_batches.csv`; `expiry_risk_label` | Chronological by `snapshot_date`; last 20% of dates held out |
| `food_waste.joblib` | `perishable_inventory.csv`; total `waste_units` over the following seven days | Chronological, with training labels purged if their future period reaches the holdout |
| `discount_recommendation.joblib` | `discount_scenarios_simulated.csv`; `estimated_units_sold_simulated` | 20% batch-group holdout, keeping every discount scenario for a batch together |

The demand model uses target-date calendar features, prior sales lags and
rolling sales, plus the scheduled target-day price and promotion. The provided
`calendar.csv` and `sell_prices.csv` describe a different (M5) product/date
range than the perishable inventory data, so they are not joined to these
records.

The expiry-risk model excludes `expiry_risk_label`, simulated waste, identifiers,
and raw date columns from its inputs. The food-waste model forecasts the next
seven days from fields recorded on the preceding date; `waste_units` and the
future target are excluded from its inputs. It selects between an Extra Trees
regressor and a zero-waste baseline using an inner chronological validation
split; the simpler baseline is retained if the tree model does not improve MAE.

## Limitations

The supplied discount scenarios are simulated. Their holdout score only
measures fit to that simulation and is not evidence of real customer price
response. The historical sales and waste data also cover only ten products and
six months. Waste is especially sparse and difficult to forecast: the selected
model may be the zero baseline when the supplied features do not predict its
future values. These scores are prototype estimates and may not generalize to
other stores, products, seasons, or operating conditions. Compare regression
errors with the baselines in `metrics.json` and use new time-based validation
before operational deployment; classification accuracy alone is not a
sufficient measure of expiry-risk performance.