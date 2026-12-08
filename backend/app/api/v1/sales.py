import csv
from collections import defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query, status

from app.models.sales import (
    DailySalesResponse,
    SalesDateRange,
    SalesMetrics,
    SalesRecord,
)


router = APIRouter(prefix="/sales", tags=["sales"])
DATA_DIR = Path(__file__).resolve().parents[4] / "ml" / "data" / "raw"
SALES_DATA_PATH = DATA_DIR / "perishable_inventory.csv"
PRODUCTS_DATA_PATH = DATA_DIR / "products.csv"


def _read_csv(path: Path) -> list[dict[str, str]]:
    try:
        with path.open("r", encoding="utf-8-sig", newline="") as file:
            return list(csv.DictReader(file))
    except OSError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Sales data is unavailable: {path.name} could not be read.",
        ) from error


@router.get("", response_model=DailySalesResponse)
def get_daily_sales(sales_date: date = Query(alias="date")) -> DailySalesResponse:
    source_rows = _read_csv(SALES_DATA_PATH)
    product_rows = _read_csv(PRODUCTS_DATA_PATH)
    available_dates: list[date] = []
    product_names = {row["product_id"]: row["product_name"] for row in product_rows}
    totals: dict[int, dict[str, Decimal | int | str]] = defaultdict(
        lambda: {
            "category": "",
            "quantity": 0,
            "unit_price": Decimal("0"),
            "revenue": Decimal("0"),
        }
    )

    try:
        for row in source_rows:
            row_date = date.fromisoformat(row["date"])
            available_dates.append(row_date)
            if row_date != sales_date:
                continue

            product_id = int(row["product_id"])
            quantity = int(row["units_sold"])
            unit_price = Decimal(row["unit_price"])
            product_total = totals[product_id]
            product_total["category"] = row["category"]
            product_total["quantity"] = int(product_total["quantity"]) + quantity
            product_total["unit_price"] = unit_price
            product_total["revenue"] = (
                Decimal(product_total["revenue"]) + (unit_price * quantity)
            )
    except (KeyError, ValueError, InvalidOperation) as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Sales data contains an invalid record.",
        ) from error

    if not available_dates:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Sales data contains no dated records.",
        )

    sales = [
        SalesRecord(
            product_id=product_id,
            product=product_names.get(str(product_id), f"Product {product_id}"),
            category=str(values["category"]),
            quantity=int(values["quantity"]),
            unit_price=round(float(values["unit_price"]), 2),
            revenue=round(float(values["revenue"]), 2),
        )
        for product_id, values in totals.items()
        if int(values["quantity"]) > 0
    ]
    sales.sort(key=lambda item: item.revenue, reverse=True)
    total_revenue = round(sum(item.revenue for item in sales), 2)
    units_sold = sum(item.quantity for item in sales)

    return DailySalesResponse(
        selected_date=sales_date,
        date_range=SalesDateRange(
            available_from=min(available_dates),
            available_to=max(available_dates),
        ),
        metrics=SalesMetrics(
            total_revenue=total_revenue,
            units_sold=units_sold,
            average_unit_revenue=round(total_revenue / units_sold, 2)
            if units_sold
            else 0,
            products_sold=len(sales),
        ),
        sales=sales,
    )