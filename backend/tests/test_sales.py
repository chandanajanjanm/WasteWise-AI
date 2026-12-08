from fastapi.testclient import TestClient

from app.main import app


def test_daily_sales_returns_records_and_date_range():
    with TestClient(app) as client:
        response = client.get("/api/v1/sales", params={"date": "2026-09-27"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["selected_date"] == "2026-09-27"
    assert payload["date_range"] == {
        "available_from": "2026-04-01",
        "available_to": "2026-09-27",
    }
    assert payload["sales"]
    assert payload["metrics"]["units_sold"] == sum(
        item["quantity"] for item in payload["sales"]
    )
    assert payload["metrics"]["total_revenue"] == round(
        sum(item["revenue"] for item in payload["sales"]), 2
    )


def test_daily_sales_returns_empty_results_for_date_without_records():
    with TestClient(app) as client:
        response = client.get("/api/v1/sales", params={"date": "2026-10-21"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["sales"] == []
    assert payload["metrics"] == {
        "total_revenue": 0,
        "units_sold": 0,
        "average_unit_revenue": 0,
        "products_sold": 0,
    }


def test_daily_sales_rejects_invalid_date():
    with TestClient(app) as client:
        response = client.get("/api/v1/sales", params={"date": "not-a-date"})

    assert response.status_code == 422
