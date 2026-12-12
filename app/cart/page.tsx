"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import DressCard from "@/components/DressCard";
import {
  CART_UPDATED_EVENT,
  type CartItem,
  readCart,
  updateCartItemQuantity,
  removeCartItem,
  clearCart as clearSupabaseCart,
} from "@/lib/cart";
import { supabase } from "@/lib/supabase";

type CartDress = {
  id: string;
  seller_id: string;
  title: string;
  price: number;
  category: string | null;
  dress_images: {
    image_url: string;
    is_cover?: boolean | null;
    display_order?: number | null;
    fit_mode?: "cover" | "contain" | null;
  }[];
};

type RecommendedDress = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  category: string | null;
  dress_images: {
    image_url: string;
    is_cover?: boolean | null;
    display_order?: number | null;
    fit_mode?: "cover" | "contain" | null;
  }[];
};

const formatPrice = (price: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);

export default function CartPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [dresses, setDresses] = useState<CartDress[]>([]);
  const [availableDresses, setAvailableDresses] = useState<RecommendedDress[]>([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(true);
  const [recommendationsError, setRecommendationsError] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [orderSubmitted, setOrderSubmitted] = useState(false);
  const [orderError, setOrderError] = useState("");

  const loadCart = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw new Error(userError.message);

      if (!user) {
        setIsLoggedIn(false);
        setItems([]);
        setDresses([]);
        return;
      }

      setIsLoggedIn(true);
      const savedItems = await readCart();
      setItems(savedItems);

      if (savedItems.length === 0) {
        setDresses([]);
        return;
      }

      const dressIds = Array.from(new Set(savedItems.map((item) => item.dressId)));
      const { data, error: dressError } = await supabase
        .from("dresses")
        .select("id, seller_id, title, price, category, dress_images(image_url, is_cover, display_order, fit_mode)")
        .in("id", dressIds);

      if (dressError) throw new Error(dressError.message);
      setDresses((data || []) as CartDress[]);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "We couldn't load your cart. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
    window.addEventListener(CART_UPDATED_EVENT, loadCart);

    return () => {
      window.removeEventListener(CART_UPDATED_EVENT, loadCart);
    };
  }, [loadCart]);

  useEffect(() => {
    async function loadRecommendations() {
      setRecommendationsLoading(true);
      setRecommendationsError("");

      try {
        const { data, error: recommendationQueryError } = await supabase
          .from("dresses")
          .select("id, title, description, price, category, dress_images(image_url, is_cover, display_order, fit_mode)")
          .order("created_at", { ascending: false })
          .limit(32);

        if (recommendationQueryError) throw new Error(recommendationQueryError.message);
        setAvailableDresses((data || []) as RecommendedDress[]);
      } catch (recommendationError) {
        setRecommendationsError(
          recommendationError instanceof Error
            ? recommendationError.message
            : "Recommended dresses couldn't be loaded right now."
        );
      } finally {
        setRecommendationsLoading(false);
      }
    }

    void loadRecommendations();
  }, []);

  const dressesById = useMemo(
    () => new Map(dresses.map((dress) => [dress.id, dress])),
    [dresses]
  );
  const recommendedDresses = useMemo(() => {
    const cartDressIds = new Set(items.map((item) => item.dressId));
    const cartCategories = new Set(
      dresses.map((dress) => dress.category).filter(Boolean)
    );

    return availableDresses
      .filter((dress) => !cartDressIds.has(dress.id))
      .sort(
        (first, second) =>
          Number(cartCategories.has(second.category)) -
          Number(cartCategories.has(first.category))
      )
      .slice(0, 8);
  }, [availableDresses, dresses, items]);
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => {
    const dress = dressesById.get(item.dressId);
    return dress ? sum + Number(dress.price) * item.quantity : sum;
  }, 0);

  async function placeOrder() {
    if (isPlacingOrder || orderSubmitted || items.length === 0) return;

    setIsPlacingOrder(true);
    setOrderError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw new Error(userError.message);
      if (!user) {
        setIsLoggedIn(false);
        throw new Error("Please sign in before placing an order.");
      }

      const orderRows = items.map((item) => {
        const dress = dressesById.get(item.dressId);
        if (!dress) {
          throw new Error(
            "Remove unavailable dresses from your bag before placing the order."
          );
        }

        return {
          buyer_id: user.id,
          seller_id: dress.seller_id,
          dress_id: item.dressId,
          size: item.size,
          quantity: item.quantity,
        };
      });

      const { error: insertError } = await supabase
        .from("orders")
        .insert(orderRows);

      if (insertError) throw new Error(insertError.message);

      setOrderSubmitted(true);

      try {
        await clearSupabaseCart();
      } catch (clearError) {
        setOrderError(
          `Your order was submitted, but we couldn't clear your bag${
            clearError instanceof Error ? `: ${clearError.message}` : "."
          } Check My Orders before trying again.`
        );
        return;
      }

      router.push("/orders?placed=1");
    } catch (placeOrderError) {
      setOrderError(
        placeOrderError instanceof Error
          ? placeOrderError.message
          : "We couldn't place your order. Please try again."
      );
    } finally {
      setIsPlacingOrder(false);
    }
  }
  async function runCartUpdate(update: () => Promise<void>) {
    setIsUpdating(true);
    setError("");
    try {
      await update();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "We couldn't update your cart. Please try again."
      );
    } finally {
      setIsUpdating(false);
    }
  }

  function removeItem(itemToRemove: CartItem) {
    return runCartUpdate(() =>
      removeCartItem(itemToRemove.dressId, itemToRemove.size)
    );
  }

  function changeQuantity(itemToChange: CartItem, change: number) {
    return runCartUpdate(() =>
      updateCartItemQuantity(
        itemToChange.dressId,
        itemToChange.size,
        Math.max(1, itemToChange.quantity + change)
      )
    );
  }

  function handleClearCart() {
    return runCartUpdate(clearSupabaseCart);
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#f8f7f3] px-4 py-8 text-[#252823] sm:px-5 sm:py-12">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#636b60] transition hover:text-[#2f3b31]"
          >
            <ArrowLeft size={17} />
            Continue shopping
          </Link>

          <div className="mt-7 flex flex-wrap items-end justify-between gap-3 sm:mt-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
                Your selection
              </p>
              <h1 className="mt-2 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
                Shopping bag
              </h1>
            </div>
            {!loading && items.length > 0 && (
              <p className="text-sm text-[#71786e]">
                {quantity} {quantity === 1 ? "piece" : "pieces"}
              </p>
            )}
          </div>

          <div className="mt-7 grid items-start gap-6 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
            <section aria-label="Cart items" className="space-y-4">
              {loading ? (
                <div className="rounded-[1.5rem] bg-white p-8 text-center text-sm text-[#71786e] shadow-sm">
                  Loading your bag...
                </div>
              ) : error ? (
                <div className="rounded-[1.5rem] border border-[#e6c9c4] bg-white p-6 text-sm text-[#9a534d] shadow-sm">
                  <p role="alert">{error}</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => void loadCart()}
                      className="rounded-full bg-[#2f3b31] px-4 py-2 font-medium text-white transition hover:bg-[#3b493c]"
                    >
                      Try again
                    </button>
                    {isLoggedIn && items.length > 0 && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => void handleClearCart()}
                        className="rounded-full border border-[#dfe3da] px-4 py-2 font-medium text-[#596356] transition hover:bg-[#f8f7f3] disabled:opacity-50"
                      >
                        Clear cart
                      </button>
                    )}
                  </div>
                </div>
              ) : isLoggedIn === false ? (
                <div className="rounded-[1.5rem] border border-black/5 bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem] sm:px-10">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f4f1eb] text-[#65705f]">
                    <ShoppingBag size={24} strokeWidth={1.6} />
                  </span>
                  <h2 className="mt-5 text-xl font-medium text-[#2f312d]">
                    Sign in to view your bag
                  </h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#71786e]">
                    Your cart is linked to your account, so you can access your
                    saved pieces when you sign in.
                  </p>
                  <Link
                    href="/login"
                    className="mt-6 inline-flex rounded-full bg-[#2f3b31] px-6 py-3 text-sm font-medium text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-[#3b493c] hover:shadow-lg hover:shadow-[#2f3b31]/20 active:scale-[0.98]"
                  >
                    Sign in
                  </Link>
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-[1.5rem] border border-black/5 bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem] sm:px-10">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f4f1eb] text-[#65705f]">
                    <ShoppingBag size={24} strokeWidth={1.6} />
                  </span>
                  <h2 className="mt-5 text-xl font-medium text-[#2f312d]">
                    Your bag is waiting
                  </h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#71786e]">
                    Pieces you add will be saved to your account while you
                    continue exploring.
                  </p>
                  <Link
                    href="/#discover"
                    className="mt-6 inline-flex rounded-full bg-[#2f3b31] px-6 py-3 text-sm font-medium text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-[#3b493c] hover:shadow-lg hover:shadow-[#2f3b31]/20 active:scale-[0.98]"
                  >
                    Explore dresses
                  </Link>
                </div>
              ) : (
                <>
                  {items.map((item) => {
                    const dress = dressesById.get(item.dressId);
                    const coverImage =
                      dress?.dress_images?.find((image) => image.is_cover) ||
                      dress?.dress_images?.[0];

                    return (
                      <article
                        key={`${item.dressId}-${item.size}`}
                        className="rounded-[1.5rem] border border-black/5 bg-white p-4 shadow-[0_12px_35px_rgba(42,49,39,0.04)] sm:rounded-[2rem] sm:p-5"
                      >
                        {dress ? (
                          <div className="flex gap-4 sm:gap-5">
                            <Link
                              href={`/collections/${dress.id}`}
                              className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-[#f4f1eb] sm:h-36 sm:w-28 sm:rounded-2xl"
                            >
                              <img
                                src={
                                  coverImage?.image_url ||
                                  "https://placehold.co/300x400?text=Dress"
                                }
                                alt={dress.title}
                                className={`h-full w-full bg-[#f4f1eb] transition-transform duration-500 hover:scale-105 ${
                                  coverImage?.fit_mode === "contain"
                                    ? "object-contain p-1"
                                    : "object-cover"
                                }`}
                              />
                            </Link>

                            <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#899083]">
                                    {dress.category || "Handmade"}
                                  </p>
                                  <Link
                                    href={`/collections/${dress.id}`}
                                    className="mt-1 block break-words text-base font-medium text-[#2f3a2f] hover:underline sm:text-lg"
                                  >
                                    {dress.title}
                                  </Link>
                                  <p className="mt-1 text-xs text-[#71786e]">
                                    Size: <span className="font-medium text-[#465043]">{item.size}</span>
                                  </p>
                                </div>
                                <p className="shrink-0 text-sm font-semibold text-[#2f3a2f] sm:text-base">
                                  {formatPrice(Number(dress.price) * item.quantity)}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="inline-flex items-center rounded-full border border-[#dfe3da] bg-[#f8f7f3]">
                                  <button
                                    type="button"
                                    aria-label={`Decrease quantity of ${dress.title}`}
                                    disabled={item.quantity <= 1 || isUpdating || isPlacingOrder}
                                    onClick={() => void changeQuantity(item, -1)}
                                    aria-busy={isUpdating}
                                    className="rounded-l-full p-2 text-[#596356] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <Minus size={14} />
                                  </button>
                                  <span className="min-w-8 text-center text-xs font-medium text-[#465043]">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Increase quantity of ${dress.title}`}
                                    disabled={isUpdating || isPlacingOrder}
                                    onClick={() => void changeQuantity(item, 1)}
                                    className="rounded-r-full p-2 text-[#596356] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <Plus size={14} />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  disabled={isUpdating || isPlacingOrder}
                                  onClick={() => void removeItem(item)}
                                  className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-[#8b625c] transition hover:bg-[#fbf1ef] hover:text-[#9a534d] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <Trash2 size={14} />
                                  Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <p className="font-medium text-[#465043]">
                                This dress is no longer available
                              </p>
                              <p className="mt-1 text-sm text-[#71786e]">
                                Remove it from your bag to continue.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={isUpdating || isPlacingOrder}
                              onClick={() => void removeItem(item)}
                              className="shrink-0 rounded-full border border-[#dfe3da] px-4 py-2 text-sm font-medium text-[#596356] transition hover:bg-[#f8f7f3] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </>
              )}
            </section>

            {!loading && items.length > 0 && (
              <aside className="rounded-[1.5rem] border border-black/5 bg-white p-5 shadow-[0_12px_35px_rgba(42,49,39,0.04)] sm:rounded-[2rem] sm:p-7 lg:sticky lg:top-28">
                <h2 className="text-lg font-medium text-[#2f312d]">Order summary</h2>
                <div className="mt-5 flex justify-between gap-4 border-b border-black/5 pb-4 text-sm text-[#71786e]">
                  <span>Subtotal · {quantity} {quantity === 1 ? "piece" : "pieces"}</span>
                  <span className="font-semibold text-[#2f312d]">{formatPrice(subtotal)}</span>
                </div>
                <p className="mt-4 text-xs leading-5 text-[#858b80]">
                  Shipping and taxes, if applicable, are not included.
                </p>

                <div className="mt-5 flex gap-3 rounded-2xl border border-[#dfe7dc] bg-[#f4f7f1] p-4">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#596f55]" />
                  <p className="text-xs leading-5 text-[#586156]">
                    Your bag is saved to your account. No payment details
                    are requested or stored.
                  </p>
                </div>

                <div className="mt-4 rounded-2xl bg-[#f8f7f3] p-4 text-xs leading-5 text-[#71786e]">
                  Place an order request for the seller. Payment is not
                  collected through this page.
                </div>

                {orderError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl bg-[#fbf1ef] px-4 py-3 text-sm leading-5 text-[#9a534d]"
                  >
                    {orderError}
                  </p>
                )}

                {orderSubmitted && (
                  <Link
                    href="/orders"
                    className="mt-4 inline-flex text-sm font-semibold text-[#465043] underline underline-offset-2"
                  >
                    View My Orders
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => void placeOrder()}
                  disabled={isPlacingOrder || orderSubmitted || isUpdating || items.some((item) => !dressesById.has(item.dressId))}
                  className="mt-5 w-full rounded-full bg-[#2f3b31] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#3b493c] disabled:cursor-not-allowed disabled:bg-[#a5aa9f]"
                >
                  {isPlacingOrder
                    ? "Placing order..."
                    : orderSubmitted
                      ? "Order submitted"
                      : "Place order"}
                </button>
              </aside>
            )}
          </div>

          <section aria-labelledby="recommended-heading" className="mt-14 sm:mt-20">
            <div className="flex items-center gap-2 text-[#788171]">
              <Sparkles size={16} />
              <p className="text-xs font-semibold uppercase tracking-[0.18em]">
                Picked for you
              </p>
            </div>
            <h2
              id="recommended-heading"
              className="mt-2 text-2xl font-medium tracking-[-0.04em] sm:text-3xl"
            >
              You might also like
            </h2>
            <p className="mt-2 text-sm text-[#71786e]">
              Discover more handmade pieces from our creators.
            </p>

            {recommendationsError ? (
              <p role="status" className="mt-6 text-sm text-[#9a534d]">
                {recommendationsError}
              </p>
            ) : recommendationsLoading ? (
              <p className="mt-6 text-sm text-[#71786e]">
                Finding lovely pieces for you...
              </p>
            ) : recommendedDresses.length === 0 ? (
              <p className="mt-6 text-sm text-[#71786e]">
                No other dresses to recommend just yet.
              </p>
            ) : (
              <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {recommendedDresses.map((dress) => (
                  <DressCard key={dress.id} dress={dress} />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
