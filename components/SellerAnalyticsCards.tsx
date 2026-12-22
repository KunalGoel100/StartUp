import {
  getAnalyticsPeriodLabel,
  type AnalyticsPeriod,
  type SellerAnalytics,
} from "@/lib/seller-analytics";

type SellerAnalyticsCardsProps = {
  analytics: SellerAnalytics;
  period: AnalyticsPeriod;
};

export default function SellerAnalyticsCards({
  analytics,
  period,
}: SellerAnalyticsCardsProps) {
  const numberFormat = new Intl.NumberFormat("en-IN");
  const currencyFormat = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  const periodLabel = getAnalyticsPeriodLabel(period).toLowerCase();
  const cards = [
    {
      label: "Listings",
      value: numberFormat.format(analytics.listings),
      detail: "Active products",
      emoji: "👗",
    },
    {
      label: "Orders",
      value: numberFormat.format(analytics.orders),
      detail: `${numberFormat.format(analytics.pendingOrders)} pending · ${periodLabel}`,
      emoji: "📦",
    },
    {
      label: "Revenue",
      value: currencyFormat.format(analytics.revenue),
      detail: "Paid orders only",
      emoji: "💰",
    },
    {
      label: "Wishlists",
      value: numberFormat.format(analytics.wishlists),
      detail: "Across all dresses",
      emoji: "💗",
    },
    {
      label: "Views",
      value: numberFormat.format(analytics.views),
      detail: `Product page views · ${periodLabel}`,
      emoji: "👁️",
    },
    {
      label: "Rating",
      value: analytics.reviewCount ? `${analytics.rating.toFixed(1)} / 5` : "— / 5",
      detail: `${numberFormat.format(analytics.reviewCount)} reviews`,
      emoji: "⭐",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      {cards.map(({ label, value, detail, emoji }) => (
        <article
          key={label}
          className="min-w-0 rounded-[1.35rem] border border-[#e4e3dc] bg-white p-4 shadow-sm sm:rounded-[1.5rem] sm:p-6"
        >
          <p className="flex items-center gap-2 text-sm text-[#71808a] sm:text-base">
            <span aria-hidden="true" className="text-base leading-none">
              {emoji}
            </span>
            {label}
          </p>
          <p className="mt-4 truncate text-2xl font-semibold tracking-tight text-[#2f312d] sm:text-3xl">
            {value}
          </p>
          <p className="mt-2 text-xs leading-5 text-[#71808a] sm:text-sm">
            {detail}
          </p>
        </article>
      ))}
    </div>
  );
}
