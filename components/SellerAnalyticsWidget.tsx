"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import SellerAnalyticsCards from "@/components/SellerAnalyticsCards";
import {
  getSellerAnalytics,
  type SellerAnalytics,
} from "@/lib/seller-analytics";

export default function SellerAnalyticsWidget() {
  const [analytics, setAnalytics] = useState<SellerAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadAnalytics() {
      setLoading(true);
      setError("");

      try {
        const result = await getSellerAnalytics("30d");
        if (active) setAnalytics(result);
      } catch (loadError) {
        console.error("Couldn't load seller analytics widget:", loadError);
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Seller analytics couldn't be loaded."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAnalytics();
    return () => {
      active = false;
    };
  }, [retryKey]);

  return (
    <section className="mt-8 rounded-[1.75rem] border border-[#e3e5dc] bg-[#f3eee8] p-4 shadow-sm sm:mt-10 sm:rounded-[2rem] sm:p-7">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#788171]">
            Seller overview
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#2f312d]">
            Your shop at a glance
          </h2>
        </div>
        <Link
          href="/seller-analytics"
          className="inline-flex items-center gap-1 rounded-full border border-[#727c6e]/20 bg-white/70 px-4 py-2 text-sm font-medium text-[#354034] transition hover:bg-white"
        >
          Full analytics <ArrowUpRight size={15} />
        </Link>
      </div>

      {loading ? (
        <div role="status" className="rounded-2xl bg-white/70 p-6 text-sm text-[#71786e]">
          Loading your shop overview...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[#e6c9c4] bg-white p-4 text-sm text-[#9a534d]">
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => setRetryKey((current) => current + 1)}
            className="mt-3 font-medium underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      ) : analytics ? (
        <>
          <SellerAnalyticsCards analytics={analytics} period="30d" />
          <p className="mt-4 text-xs leading-5 text-[#71786e]">
            Orders and views cover the last 30 days; listings, wishlists, and
            rating show your current totals.
          </p>
        </>
      ) : null}
    </section>
  );
}
