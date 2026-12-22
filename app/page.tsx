"use client";

import { Suspense, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import SiteHeader from "@/components/SiteHeader";
import DressVisual from "@/components/DressVisual";
import DressCard from "@/components/DressCard";

import { collections } from "@/data/collections";
import { supabase } from "@/lib/supabase";

type CreatorProfile = {
  id: string;
  name: string | null;
  city: string | null;
  bio: string | null;
  profile_image: string | null;
};

function normalizeSearchText(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function HomeContent() {
  const searchParams = useSearchParams();
  const [dresses, setDresses] = useState<any[]>([]);
  const [creators, setCreators] = useState<CreatorProfile[]>([]);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDresses();
  }, []);

  async function loadDresses() {
    const { data, error } = await supabase
      .from("dresses")
      .select(
        `
        *,
        dress_images (
          image_url,
          is_cover,
          display_order,
          fit_mode
        )
      `
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      setLoadError("We couldn't load dresses right now. Please try again later.");
      setLoading(false);
      return;
    }

    const sellerIds = Array.from(
      new Set((data || []).map((dress: any) => dress.seller_id).filter(Boolean))
    );
    const { data: profiles, error: profileError } = sellerIds.length
      ? await supabase
          .from("profiles")
          .select("id, name, city, bio, profile_image")
          .in("id", sellerIds)
      : { data: [], error: null };

    if (profileError) {
      console.error(profileError);
      setLoadError("We couldn't load creator names right now. Please try again later.");
      setLoading(false);
      return;
    }

    setCreators(profiles || []);

    const creatorsById = new Map<string, CreatorProfile>();
    profiles?.forEach((profile) => {
      creatorsById.set(profile.id, profile);
    });

    setDresses(
      (data || []).map((dress: any) => {
        const creator = creatorsById.get(dress.seller_id);
        const searchableFields = [
          dress.title,
          dress.category || "Handmade Dresses",
          dress.description,
          dress.story,
          dress.material,
          dress.sizes,
          dress.lead_time,
          dress.price,
          creator?.name,
          creator?.city,
          creator?.bio,
        ];

        return {
          ...dress,
          creatorName: creator?.name || "",
          creatorCity: creator?.city || "",
          creatorBio: creator?.bio || "",
          searchText: normalizeSearchText(searchableFields.join(" ")),
        };
      })
    );
    setLoading(false);
  }

  const searchQuery = searchParams.get("search") || "";
  const selectedCategory = searchParams.get("category") || "";
  const searchTerms = normalizeSearchText(searchQuery)
    .split(" ")
    .filter(Boolean);
  const normalizedCategory = selectedCategory.trim().toLowerCase();
  const filteredDresses = dresses.filter((dress) => {
    const matchesSearch = searchTerms.every((term) =>
      dress.searchText.includes(term)
    );
    const matchesCategory =
      !normalizedCategory ||
      (dress.category?.trim() || "Handmade Dresses").toLowerCase() ===
        normalizedCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
      <SiteHeader />

      {/* HERO SECTION */}
      <section className="mx-auto max-w-7xl px-4 pb-8 pt-4 sm:px-5 sm:pb-20 sm:pt-16 lg:px-8">
        <div className="grid items-center gap-5 lg:grid-cols-[1.05fr_.95fr] lg:gap-14">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#dfe3da] bg-white/70 px-3 py-2 text-[10px] font-medium uppercase tracking-[0.16em] text-[#697265] sm:mb-7 sm:px-4 sm:text-xs">
              <Sparkles size={14} />
              Made slowly, shared proudly
            </div>

            <h1 className="text-[2.25rem] font-medium leading-[1.02] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Beautiful clothes,
              <span className="block font-serif italic text-[#788171]">
                made for the joy of it.
              </span>
            </h1>

            <p className="mt-4 max-w-xl text-[15px] leading-6 text-[#71766e] sm:mt-7 sm:text-lg sm:leading-8">
              Discover thoughtful dresses created by independent hobbyists
              and explore every detail behind each piece.
            </p>
          </div>

          <DressVisual
            palette={collections[0].gallery[0]}
            className="h-[260px] rounded-[1.25rem] sm:h-[420px] sm:rounded-[2rem] lg:h-[520px]"
          />
        </div>
      </section>

      {/* DYNAMIC DRESSES */}
      <section
        id="discover"
        className="border-y border-black/5 bg-white/55 py-8 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-5 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            Latest Dresses
          </p>

          <h2 className="mb-5 mt-2 text-2xl font-medium tracking-[-0.04em] sm:mb-10 sm:mt-3 sm:text-4xl">
            {selectedCategory || "Discover handmade creations"}
          </h2>
          {selectedCategory && (
            <div className="-mt-4 mb-6 flex flex-wrap items-center gap-3 text-sm text-[#71786e]">
              <span>Showing dresses in {selectedCategory}</span>
              <Link
                href="/#discover"
                className="font-medium text-[#596356] underline decoration-[#c4cbbf] underline-offset-4 transition hover:text-[#2f3b31]"
              >
                View all dresses
              </Link>
            </div>
          )}

          {loadError ? (
            <p role="alert" className="py-10 text-center text-[#9a534d]">
              {loadError}
            </p>
          ) : loading ? (
            <div className="text-center py-10">
              Loading dresses...
            </div>
          ) : dresses.length === 0 ? (
            <div className="text-center py-10">
              No dresses available yet.
            </div>
          ) : filteredDresses.length === 0 ? (
            <p className="py-10 text-center text-[#71766e]">
              {selectedCategory
                ? `No dresses found in ${selectedCategory}.`
                : `No dresses found for “${searchQuery.trim()}”.`}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {filteredDresses.map((dress) => (
                <DressCard
                  key={dress.id}
                  dress={dress}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {creators.length > 0 && (
        <section id="makers" className="py-8 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-5 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
              The makers
            </p>

            <div className="mt-2 flex flex-col gap-3 sm:mt-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
              <h2 className="text-2xl font-medium tracking-[-0.04em] sm:text-4xl">
                Meet our creators
              </h2>

              <p className="max-w-xl text-sm leading-6 text-[#666d65] sm:text-base sm:leading-7">
                Thoughtful design begins with small-batch experiments,
                generous fabrics, and a deep respect for the way clothes
                are worn every day.
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 md:mt-10 md:grid-cols-3 md:gap-6 xl:grid-cols-4">
              {creators.map((creator) => (
                <Link
                  key={creator.id}
                  href={`/profile?id=${creator.id}`}
                  className="group overflow-hidden rounded-[1.75rem] border border-black/5 bg-white shadow-[0_20px_50px_rgba(43,49,38,0.06)] transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_28px_75px_rgba(42,49,39,0.12)]"
                >
                  <div className="p-4">
                    <img
                      src={
                        creator.profile_image ||
                        "https://placehold.co/600x600?text=Creator"
                      }
                      alt={creator.name || "Creator"}
                      className="h-40 w-full rounded-[1.1rem] bg-[#f4f1eb] object-cover sm:h-64 sm:rounded-[1.4rem]"
                    />
                  </div>

                  <div className="px-5 pb-5 pt-2 sm:px-6 sm:pb-6 sm:pt-3">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-2xl font-medium tracking-[-0.03em]">
                          {creator.name || "Atelier Folk Creator"}
                        </h3>
                        {creator.city && (
                          <p className="mt-1 text-sm text-[#71786f]">
                            {creator.city}
                          </p>
                        )}
                      </div>

                      <span className="rounded-full border border-[#dfe3da] bg-[#f8f7f3] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#697265]">
                        Creator
                      </span>
                    </div>

                    {creator.bio && (
                      <p className="mt-5 line-clamp-3 text-sm leading-6 text-[#586156]">
                        {creator.bio}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="border-t border-black/5 px-5 py-8 text-sm text-[#7b8178]">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Atelier Folk</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <p>Independent fashion, thoughtfully shared.</p>
            <Link
              href="/sitemap"
              className="font-medium text-[#596356] underline decoration-[#c4cbbf] underline-offset-4 transition hover:text-[#2f3b31]"
            >
              Sitemap
            </Link>
            <Link
              href="/sitemap.xml"
              className="font-medium text-[#596356] underline decoration-[#c4cbbf] underline-offset-4 transition hover:text-[#2f3b31]"
            >
              XML
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
          <SiteHeader />
          <div className="p-10 text-center">Loading dresses...</div>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}