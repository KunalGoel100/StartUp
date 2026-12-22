"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, PackageCheck } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

type SellerOrder = {
  id: string;
  dress_id: string;
  size: string;
  quantity: number;
  created_at: string;
  status: string | null;
  dresses: { title: string } | { title: string }[] | null;
  profiles:
    | { name: string | null }
    | { name: string | null }[]
    | null;
};

const relation = <T,>(value: T | T[] | null | undefined): T | undefined =>
  Array.isArray(value) ? value[0] : value || undefined;

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [decliningOrderId, setDecliningOrderId] = useState<string | null>(null);
  const [declineError, setDeclineError] = useState("");

  useEffect(() => {
    void loadOrders();
  }, []);

  async function loadOrders() {
    setLoading(true);
    setError("");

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
        .select(`
          *,
          dresses (title),
          profiles!orders_buyer_id_fkey (name)
        `)
        .eq("seller_id", user.id)
        .order("created_at", { ascending: false });

      if (ordersError) throw new Error(ordersError.message);
      setOrders((data || []) as SellerOrder[]);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "We couldn't load orders for your dresses. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function declineOrder(order: SellerOrder) {
    if (order.status === "cancelled" || decliningOrderId) return;
    if (!window.confirm("Decline this order? The buyer will see it as cancelled.")) {
      return;
    }

    setDecliningOrderId(order.id);
    setDeclineError("");

    try {
      const { data, error: declineRpcError } = await supabase.rpc(
        "decline_order",
        { p_order_id: order.id }
      );

      if (declineRpcError) throw new Error(declineRpcError.message);
      if (!data) {
        throw new Error("This order was already updated or is no longer available.");
      }

      setOrders((current) =>
        current.map((currentOrder) =>
          currentOrder.id === order.id
            ? { ...currentOrder, status: "cancelled" }
            : currentOrder
        )
      );
    } catch (declineOrderError) {
      setDeclineError(
        declineOrderError instanceof Error
          ? declineOrderError.message
          : "We couldn't decline this order. Please try again."
      );
    } finally {
      setDecliningOrderId(null);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-ivory px-4 py-8 text-charcoal sm:px-5 sm:py-12">
        <div className="mx-auto max-w-4xl">
          <Link
            href="/profile"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-ink transition hover:text-terracotta"
          >
            <ArrowLeft size={17} />
            Back to profile
          </Link>

          <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
                Creator dashboard
              </p>
              <h1 className="mt-2 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
                Orders for my dresses
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-ink">
                New order requests for your listed dresses will appear here with
                the buyer, size, and quantity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={loading}
              className="rounded-full border border-warm bg-white px-4 py-2 text-sm font-medium text-muted-ink transition hover:bg-sage-soft disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? "Refreshing..." : "Refresh orders"}
            </button>
          </div>

          <section aria-label="Orders for your dresses" className="mt-7 space-y-4">
            {declineError && (
              <p
                role="alert"
                className="rounded-xl border border-terracotta-soft bg-white px-4 py-3 text-sm text-terracotta-dark"
              >
                {declineError}
              </p>
            )}
            {loading ? (
              <div className="rounded-[1.5rem] bg-white p-8 text-center text-sm text-muted-ink shadow-sm">
                Loading seller orders...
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
                  Sign in to view seller orders
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-ink">
                  Sign in with the account you use to list your dresses.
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
                <PackageCheck size={25} className="mx-auto text-[#65705f]" />
                <h2 className="mt-5 text-xl font-medium text-charcoal">
                  No orders yet
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-ink">
                  When someone places an order for one of your dresses, it will
                  show up here.
                </p>
              </div>
            ) : (
              orders.map((order, index) => {
                const dress = relation(order.dresses);
                const buyer = relation(order.profiles);
                return (
                  <article
                    key={order.id || `${order.dress_id}-${order.created_at}-${index}`}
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
                        {order.status === "cancelled" ? "Declined" : "Pending"}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-2 border-t border-black/5 pt-4 text-sm text-muted-ink sm:grid-cols-2">
                      <p>
                        Buyer:{" "}
                        <span className="font-medium text-muted-ink">
                          {buyer?.name || "Atelier Folk member"}
                        </span>
                      </p>
                      <p>
                        Size:{" "}
                        <span className="font-medium text-muted-ink">{order.size}</span>
                      </p>
                      <p>
                        Quantity:{" "}
                        <span className="font-medium text-muted-ink">{order.quantity}</span>
                      </p>
                      <p>
                        Received:{" "}
                        <span className="font-medium text-muted-ink">
                          {formatDate(order.created_at)}
                        </span>
                      </p>
                    </div>
                    {order.status !== "cancelled" && (
                      <div className="mt-5 border-t border-black/5 pt-4">
                        <button
                          type="button"
                          disabled={decliningOrderId !== null}
                          onClick={() => void declineOrder(order)}
                          className="rounded-full border border-terracotta-soft px-4 py-2 text-sm font-medium text-terracotta-dark transition hover:bg-terracotta-soft disabled:cursor-wait disabled:opacity-60"
                        >
                          {decliningOrderId === order.id
                            ? "Declining..."
                            : "Decline order"}
                        </button>
                      </div>
                    )}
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
