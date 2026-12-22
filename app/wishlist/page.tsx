"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Heart, Trash2 } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import {
  readWishlistDressIds,
  removeWishlistItem,
  WISHLIST_UPDATED_EVENT,
} from "@/lib/wishlist";

type WishlistDress = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  category: string | null;
  sizes: string | null;
  seller_id: string;
  dress_images: {
    image_url: string;
    is_cover: boolean | null;
    display_order: number | null;
    fit_mode: "cover" | "contain" | null;
  }[];
};

type WishlistEntry = {
  dress: WishlistDress;
  makerName: string;
};

const formatPrice = (price: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);

export default function WishlistPage() {
  const [entries, setEntries] = useState<WishlistEntry[]>([]);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const loadWishlist = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    try {
      const user = await getCurrentUser();
      if (!user) {
        setIsLoggedIn(false);
        setEntries([]);
        return;
      }

      setIsLoggedIn(true);
      const dressIds = await readWishlistDressIds();
      if (dressIds.length === 0) {
        setEntries([]);
        return;
      }

      const { data: dresses, error: dressesError } = await supabase
        .from("dresses")
        .select(
          "id, title, description, price, category, sizes, seller_id, dress_images(image_url, is_cover, display_order, fit_mode)"
        )
        .in("id", dressIds);

      if (dressesError) throw new Error(dressesError.message);

      const loadedDresses = (dresses || []) as WishlistDress[];
      const sellerIds = Array.from(
        new Set(loadedDresses.map((dress) => dress.seller_id).filter(Boolean))
      );
      const { data: profiles, error: profilesError } = sellerIds.length
        ? await supabase
            .from("profiles")
            .select("id, name")
            .in("id", sellerIds)
        : { data: [], error: null };

      if (profilesError) throw new Error(profilesError.message);

      const makerNames = new Map(
        (profiles || []).map((profile) => [profile.id, profile.name || "Atelier Folk maker"])
      );
      const dressesById = new Map(loadedDresses.map((dress) => [dress.id, dress]));

      setEntries(
        dressIds.flatMap((dressId) => {
          const dress = dressesById.get(dressId);
          return dress
            ? [{ dress, makerName: makerNames.get(dress.seller_id) || "Atelier Folk maker" }]
            : [];
        })
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "We couldn't load your wishlist. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWishlist();
    window.addEventListener(WISHLIST_UPDATED_EVENT, loadWishlist);

    return () => {
      window.removeEventListener(WISHLIST_UPDATED_EVENT, loadWishlist);
    };
  }, [loadWishlist]);

  async function removeFromWishlist(dressId: string) {
    setRemovingId(dressId);
    setErrorMessage("");

    try {
      await removeWishlistItem(dressId);
      setEntries((current) =>
        current.filter((entry) => entry.dress.id !== dressId)
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "We couldn't remove this dress. Please try again."
      );
    } finally {
      setRemovingId("");
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-ivory px-4 py-8 text-charcoal sm:px-5 sm:py-12">
        <div className="mx-auto max-w-5xl">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-ink transition hover:text-terracotta"
          >
            <ArrowLeft size={17} />
            Continue browsing
          </Link>

          <div className="mt-7 flex items-end justify-between gap-4 sm:mt-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
                Saved for later
              </p>
              <h1 className="mt-2 flex items-center gap-3 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
                Wishlist
                <Heart size={40} className="text-terracotta" fill="currentColor" />
              </h1>
            </div>
            {!loading && isLoggedIn && entries.length > 0 && (
              <p className="text-sm text-muted-ink">
                {entries.length} {entries.length === 1 ? "dress" : "dresses"}
              </p>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-terracotta-soft bg-white p-4 text-sm text-terracotta-dark"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => void loadWishlist()}
                className="rounded-full border border-terracotta-soft px-4 py-2 font-medium transition hover:bg-terracotta-soft"
              >
                Try again
              </button>
            </div>
          )}

          {loading ? (
            <div role="status" className="mt-7 rounded-2xl bg-white p-8 text-center text-sm text-muted-ink">
              Loading your wishlist...
            </div>
          ) : isLoggedIn === false ? (
            <section className="mt-7 rounded-[1.5rem] border border-black/5 bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem] sm:px-10">
              <Heart size={28} className="mx-auto text-terracotta" />
              <h2 className="mt-4 text-xl font-medium">Sign in to see your wishlist</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-ink">
                Save dresses you love and find them here whenever you return.
              </p>
              <Link
                href="/login"
                className="mt-6 inline-flex rounded-full bg-terracotta px-6 py-3 text-sm font-medium text-white transition hover:bg-terracotta-dark"
              >
                Sign in
              </Link>
            </section>
          ) : !errorMessage && entries.length === 0 ? (
            <section className="mt-7 rounded-[1.5rem] border border-black/5 bg-white px-6 py-12 text-center shadow-sm sm:rounded-[2rem] sm:px-10">
              <Heart size={28} className="mx-auto text-sage" />
              <h2 className="mt-4 text-xl font-medium">Your wishlist is empty</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-ink">
                Tap Wishlist on a dress you love to keep it close.
              </p>
              <Link
                href="/#discover"
                className="mt-6 inline-flex rounded-full bg-terracotta px-6 py-3 text-sm font-medium text-white transition hover:bg-terracotta-dark"
              >
                Explore dresses
              </Link>
            </section>
          ) : (
            <section aria-label="Saved dresses" className="mt-7 space-y-4">
              {entries.map(({ dress, makerName }) => {
                const coverImage =
                  dress.dress_images?.find((image) => image.is_cover) ||
                  dress.dress_images?.[0];
                const sizes =
                  dress.sizes
                    ?.split(",")
                    .map((size) => size.trim())
                    .filter(Boolean) || [];

                return (
                  <article
                    key={dress.id}
                    className="group flex gap-4 rounded-[1.5rem] border border-black/5 bg-white p-3 shadow-[0_12px_35px_rgba(42,49,39,0.04)] transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_28px_75px_rgba(42,49,39,0.12)] sm:gap-6 sm:rounded-[2rem] sm:p-5"
                  >
                    <Link
                      href={`/collections/${dress.id}`}
                      aria-label={`View ${dress.title}`}
                      className="h-32 w-24 shrink-0 overflow-hidden rounded-xl bg-cream sm:h-44 sm:w-36 sm:rounded-2xl"
                    >
                      {coverImage?.image_url ? (
                        <img
                          src={coverImage.image_url}
                          alt={dress.title}
                          className={`h-full w-full transition-transform duration-700 ease-out group-hover:scale-105 ${
                            coverImage.fit_mode === "contain"
                              ? "object-contain p-2"
                              : "object-cover"
                          }`}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center px-2 text-center text-xs text-sage">
                          No photo
                        </div>
                      )}
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 py-1">
                      <Link
                        href={`/collections/${dress.id}`}
                        className="block min-w-0"
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-sage sm:text-xs">
                          {dress.category || "Handmade"}
                        </p>
                        <h2 className="mt-1 line-clamp-2 text-base font-medium text-charcoal sm:text-xl">
                          {dress.title}
                        </h2>
                        <p className="mt-1 text-xs text-muted-ink sm:text-sm">
                          Made by {makerName}
                        </p>
                        {dress.description && (
                          <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-ink sm:text-sm">
                            {dress.description}
                          </p>
                        )}
                        {sizes.length > 0 && (
                          <p className="mt-2 line-clamp-1 text-[11px] text-muted-ink sm:text-xs">
                            Sizes: {sizes.join(", ")}
                          </p>
                        )}
                      </Link>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-charcoal sm:text-base">
                          {formatPrice(Number(dress.price) || 0)}
                        </p>
                        <button
                          type="button"
                          onClick={() => void removeFromWishlist(dress.id)}
                          disabled={Boolean(removingId)}
                          aria-label={`Remove ${dress.title} from wishlist`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-terracotta-soft px-3 py-2 text-xs font-medium text-terracotta-dark transition hover:bg-terracotta-soft disabled:cursor-wait disabled:opacity-50 sm:px-4 sm:text-sm"
                        >
                          <Trash2 size={14} />
                          {removingId === dress.id ? "Removing..." : "Remove"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      </main>
    </>
  );
}
