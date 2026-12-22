"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, PackageCheck, ShoppingBag } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

type Order = {
  id?: string;
  seller_id: string;
  dress_id: string;
  size: string;
  quantity: number;
  created_at: string;
  status: string | null;
  dresses: { title: string } | { title: string }[] | null;
};

const relation = <T,>(value: T | T[] | null | undefined): T | undefined =>
  Array.isArray(value) ? value[0] : value || undefined;

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellerNames, setSellerNames] = useState<Map<string, string>>(new Map());
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sellerNameError, setSellerNameError] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);

  useEffect(() => {
    setShowConfirmation(
      new URLSearchParams(window.location.search).get("placed") === "1"
    );
    void loadOrders();
  }, []);

  async function loadOrders() {
    setLoading(true);
    setError("");
    setSellerNameError("");

    try {
      const user = await getCurrentUser();
      if (!user) {
        setIsLoggedIn(false);
        setOrders([]);
        return;
      }

      setIsLoggedIn(true);
      const { data, error: ordersError } = await supabase
        .from("orders")
        .select("*, dresses(title)")
        .eq("buyer_id", user.id)
        .order("created_at", { ascending: false });

      if (ordersError) throw new Error(ordersError.message);

      const loadedOrders = (data || []) as Order[];
      setOrders(loadedOrders);

      const sellerIds = Array.from(new Set(loadedOrders.map((order) => order.seller_id)));
      if (sellerIds.length === 0) {
        setSellerNames(new Map());
        return;
      }

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, name")
        .in("id", sellerIds);

      if (profilesError) {
        setSellerNameError(
          "Creator names couldn't be loaded, but your order details are still available."
        );
        setSellerNames(new Map());
        return;
      }
      setSellerNames(
        new Map(
          (profiles || []).map((profile) => [
            profile.id,
            profile.name || "Atelier Folk creator",
          ])
        )
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "We couldn't load your orders. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-ivory px-4 py-8 text-charcoal sm:px-5 sm:py-12">
        <div className="mx-auto max-w-4xl">
          <Link
            href="/cart"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-ink transition hover:text-terracotta"
          >
            <ArrowLeft size={17} />
            Back to bag
          </Link>

          <div className="mt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
              Your purchases
            </p>
            <h1 className="mt-2 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
              My Orders
            </h1>
          </div>

          {showConfirmation && (
            <div className="mt-6 flex gap-3 rounded-2xl border border-warm bg-sage-soft p-4 text-sm text-muted-ink">
              <PackageCheck size={19} className="mt-0.5 shrink-0 text-[#596f55]" />
              <p>
                Your order request was submitted. The creator can now see it in
                their seller orders.
              </p>
            </div>
          )}

          {sellerNameError && (
            <p
              role="status"
              className="mt-4 rounded-xl bg-cream px-4 py-3 text-sm text-muted-ink"
            >
              {sellerNameError}
            </p>
          )}

          <section aria-label="Your orders" className="mt-7 space-y-4">
            {loading ? (
              <div className="rounded-[1.5rem] bg-white p-8 text-center text-sm text-muted-ink shadow-sm">
                Loading your orders...
              </div>
            ) : error ? (
              <div className="rounded-[1.5rem] border border-terracotta-soft bg-white p-6 text-sm text-terracotta-dark shadow-sm">
                <p role="alert">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadOrders()}
                  className="mt-4 rounded-full bg-terracotta px-4 py-2 font-medium text-white transition hover:bg-terracotta-dark"
                >
                  Try again
                </button>
              </div>
            ) : isLoggedIn === false ? (
              <div className="rounded-[1.5rem] border border-black/5 bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem] sm:px-10">
                <h2 className="text-xl font-medium text-charcoal">
                  Sign in to view your orders
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-ink">
                  Your order history is saved to your account.
                </p>
                <Link
                  href="/login"
                  className="mt-6 inline-flex rounded-full bg-terracotta px-6 py-3 text-sm font-medium text-white transition hover:bg-terracotta-dark"
                >
                  Sign in
                </Link>
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-[1.5rem] border border-black/5 bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem] sm:px-10">
                <ShoppingBag size={25} className="mx-auto text-[#65705f]" />
                <h2 className="mt-5 text-xl font-medium text-charcoal">
                  No orders yet
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-ink">
                  When you place an order, its details and creator will appear here.
                </p>
                <Link
                  href="/#discover"
                  className="mt-6 inline-flex rounded-full bg-terracotta px-6 py-3 text-sm font-medium text-white transition hover:bg-terracotta-dark"
                >
                  Explore dresses
                </Link>
              </div>
            ) : (
              orders.map((order, index) => {
                const dress = relation(order.dresses);
                return (
                  <article
                    key={order.id || `${order.dress_id}-${order.size}-${order.created_at}-${index}`}
                    className="rounded-[1.5rem] border border-black/5 bg-white p-5 shadow-[0_12px_35px_rgba(42,49,39,0.04)] sm:rounded-[2rem] sm:p-7"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sage">
                          Order request
                        </p>
                        <h2 className="mt-1 text-lg font-medium text-charcoal">
                          {dress?.title || "Dress no longer available"}
                        </h2>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                          order.status === "cancelled"
                            ? "bg-terracotta-soft text-terracotta-dark"
                            : "bg-sage-soft text-[#596f55]"
                        }`}
                      >
                        {order.status === "cancelled" ? "Cancelled" : "Pending"}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-2 border-t border-black/5 pt-4 text-sm text-muted-ink sm:grid-cols-2">
                      <p>Creator: <span className="font-medium text-muted-ink">{sellerNames.get(order.seller_id) || "Atelier Folk creator"}</span></p>
                      <p>Size: <span className="font-medium text-muted-ink">{order.size}</span></p>
                      <p>Quantity: <span className="font-medium text-muted-ink">{order.quantity}</span></p>
                      <p>Placed: <span className="font-medium text-muted-ink">{formatDate(order.created_at)}</span></p>
                    </div>
                    <p
                      className={`mt-4 text-xs leading-5 ${
                        order.status === "cancelled"
                          ? "text-terracotta-dark"
                          : "text-[#858b80]"
                      }`}
                    >
                      {order.status === "cancelled"
                        ? "The seller declined this request. This order has been cancelled."
                        : "This is an order request. No payment has been collected through Atelier Folk."}
                    </p>
                  </article>
                );
              })
            )}
          </section>
        </div>
      </main>
    </>
  );
}
