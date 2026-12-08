from datetime import date

from pydantic import BaseModel


class SalesRecord(BaseModel):
    product_id: int
    product: str
    category: str
    quantity: int
    unit_price: float
    revenue: float


class SalesMetrics(BaseModel):
    total_revenue: float
    units_sold: int
    average_unit_revenue: float
    products_sold: int


class SalesDateRange(BaseModel):
    available_from: date
    available_to: date


class DailySalesResponse(BaseModel):
    selected_date: date
    date_range: SalesDateRange
    metrics: SalesMetrics
    sales: list[SalesRecord]