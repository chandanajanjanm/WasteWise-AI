const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export interface DailySale {
  product_id: number;
  product: string;
  category: string;
  quantity: number;
  unit_price: number;
  revenue: number;
}

export interface DailySalesResponse {
  selected_date: string;
  date_range: {
    available_from: string;
    available_to: string;
  };
  metrics: {
    total_revenue: number;
    units_sold: number;
    average_unit_revenue: number;
    products_sold: number;
  };
  sales: DailySale[];
}

export async function getDailySales(date: string): Promise<DailySalesResponse> {
  const response = await fetch(
    `${API_BASE_URL}/sales?date=${encodeURIComponent(date)}`,
    { credentials: "include" },
  );

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const detail =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? (payload as { detail?: unknown }).detail
        : null;
    throw new Error(
      typeof detail === "string"
        ? detail
        : `Could not load daily sales (${response.status}).`,
    );
  }

  return response.json() as Promise<DailySalesResponse>;
}
