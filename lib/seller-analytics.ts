import { supabase } from "@/lib/supabase";

export type AnalyticsPeriod = "7d" | "30d" | "90d" | "all";

export type SellerAnalytics = {
  listings: number;
  orders: number;
  pendingOrders: number;
  revenue: number;
  wishlists: number;
  views: number;
  rating: number;
  reviewCount: number;
};

export const analyticsPeriods: { value: AnalyticsPeriod; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

export function getAnalyticsPeriodLabel(period: AnalyticsPeriod) {
  return analyticsPeriods.find((item) => item.value === period)?.label || "Last 30 days";
}

type AnalyticsRow = {
  listings_count: number | string;
  orders_count: number | string;
  pending_orders_count: number | string;
  paid_revenue: number | string;
  wishlist_count: number | string;
  views_count: number | string;
  seller_rating: number | string;
  review_count: number | string;
};

export async function getSellerAnalytics(
  period: AnalyticsPeriod = "30d"
): Promise<SellerAnalytics> {
  const { data, error } = await supabase.rpc("get_seller_analytics", {
    p_period: period,
  });

  if (error) throw new Error(error.message);

  const row = (Array.isArray(data) ? data[0] : data) as AnalyticsRow | null;
  if (!row) throw new Error("Seller analytics are unavailable.");

  return {
    listings: Number(row.listings_count),
    orders: Number(row.orders_count),
    pendingOrders: Number(row.pending_orders_count),
    revenue: Number(row.paid_revenue),
    wishlists: Number(row.wishlist_count),
    views: Number(row.views_count),
    rating: Number(row.seller_rating),
    reviewCount: Number(row.review_count),
  };
}
