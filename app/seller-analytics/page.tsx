"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Info } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SellerAnalyticsCards from "@/components/SellerAnalyticsCards";
import { getCurrentUser } from "@/lib/auth";
import {
  analyticsPeriods,
  getSellerAnalytics,
  type AnalyticsPeriod,
  type SellerAnalytics,
} from "@/lib/seller-analytics";

export default function SellerAnalyticsPage() {
  const [period, setPeriod] = useState<AnalyticsPeriod>("30d");
  const [analytics, setAnalytics] = useState<SellerAnalytics | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadAnalytics() {
      setLoading(true);
      setError("");

      try {
        const user = await getCurrentUser();
        if (!active) return;
        if (!user) {
          setSignedIn(false);
          setAnalytics(null);
          return;
        }

        setSignedIn(true);
        const result = await getSellerAnalytics(period);
        if (active) setAnalytics(result);
      } catch (loadError) {
        console.error("Couldn't load seller analytics:", loadError);
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Seller analytics couldn't be loaded. Please try again."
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
  }, [period, retryKey]);

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#f8f7f3] px-4 py-8 text-[#252823] sm:px-5 sm:py-12">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/profile"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#636b60] transition hover:text-[#2f3b31]"
          >
            <ArrowLeft size={17} />
            Back to profile
          </Link>

          <header className="mt-7 flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#788171]">
                Atelier Folk
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#2f312d] sm:text-5xl">
                Seller Overview
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#71786e]">
                A clear view of your listings, customer activity, and reviews.
              </p>
            </div>
            <label className="flex items-center gap-3 rounded-full border border-[#e3e5dc] bg-[#e9ece5] px-4 py-2.5 text-sm text-[#465043]">
              <span className="sr-only">Activity period</span>
              <select
                aria-label="Activity period"
                value={period}
                onChange={(event) => setPeriod(event.target.value as AnalyticsPeriod)}
                className="cursor-pointer bg-transparent outline-none"
              >
                {analyticsPeriods.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </header>

          <section aria-label="Seller analytics" className="mt-7 sm:mt-9">
            {loading ? (
              <div role="status" className="rounded-[1.5rem] bg-white p-8 text-center text-sm text-[#71786e] shadow-sm">
                Loading your shop overview...
              </div>
            ) : signedIn === false ? (
              <div className="rounded-[1.5rem] border border-[#e3e5dc] bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem]">
                <h2 className="text-xl font-medium text-[#2f312d]">
                  Sign in to view your seller analytics
                </h2>
                <p className="mt-2 text-sm text-[#71786e]">
                  Sign in with the account you use to list your dresses.
                </p>
                <Link
                  href="/login"
                  className="mt-6 inline-flex rounded-full bg-[#2f3b31] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#3b493c]"
                >
                  Sign in
                </Link>
              </div>
            ) : error ? (
              <div className="rounded-[1.5rem] border border-[#e6c9c4] bg-white p-6 text-sm text-[#9a534d] shadow-sm">
                <p role="alert">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryKey((current) => current + 1)}
                  className="mt-4 font-medium underline underline-offset-2"
                >
                  Try again
                </button>
              </div>
            ) : analytics && analytics.listings === 0 ? (
              <div className="rounded-[1.5rem] border border-[#e3e5dc] bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem]">
                <h2 className="text-xl font-medium text-[#2f312d]">
                  List your first dress to see analytics
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#71786e]">
                  Once your first listing is live, views, saves, orders, and
                  reviews will appear here.
                </p>
                <Link
                  href="/dashboard/add-dress"
                  className="mt-6 inline-flex rounded-full bg-[#2f3b31] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#3b493c]"
                >
                  Add a dress
                </Link>
              </div>
            ) : analytics ? (
              <>
                <SellerAnalyticsCards analytics={analytics} period={period} />
                <div className="mt-5 flex gap-3 rounded-2xl border border-[#e3e5dc] bg-white/75 p-4 text-sm leading-6 text-[#71786e]">
                  <Info size={18} className="mt-0.5 shrink-0 text-[#788171]" />
                  <p>
                    Atelier Folk currently records orders as requests and does
                    not track payment completion. Revenue therefore shows only
                    paid orders recorded by the platform and remains ₹0 until
                    payment tracking is available.
                  </p>
                </div>
                <p className="mt-4 text-xs leading-5 text-[#788171]">
                  Listings, wishlists, and rating show current totals. The
                  selected period applies to orders and product views.
                </p>
              </>
            ) : null}
          </section>
        </div>
      </main>
    </>
  );
}
