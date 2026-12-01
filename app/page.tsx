"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import Link from "next/link";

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

export default function Home() {
  const [dresses, setDresses] = useState<any[]>([]);
  const [creators, setCreators] = useState<CreatorProfile[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSearchQuery(new URLSearchParams(window.location.search).get("search") || "");
    loadDresses();
  }, []);

  async function loadDresses() {
    const { data, error } = await supabase
      .from("dresses")
      .select(
        `
        *,
        dress_images (
          image_url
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

    const creatorNames = new Map<string, string>();
    profiles?.forEach((profile) => {
      creatorNames.set(profile.id, profile.name || "");
    });

    setDresses(
      (data || []).map((dress: any) => ({
        ...dress,
        creatorName: creatorNames.get(dress.seller_id) || "",
      }))
    );
    setLoading(false);
  }

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredDresses = dresses.filter((dress) =>
    [dress.title, dress.creatorName].some((value) =>
      value?.toLowerCase().includes(normalizedSearch)
    )
  );

  return (
    <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
      <SiteHeader />

      {/* HERO SECTION */}
      <section className="mx-auto max-w-7xl px-5 pb-20 pt-16 lg:px-8">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_.95fr]">
          <div className="max-w-2xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#dfe3da] bg-white/70 px-4 py-2 text-xs font-medium uppercase tracking-[0.16em] text-[#697265]">
              <Sparkles size={14} />
              Made slowly, shared proudly
            </div>

            <h1 className="text-5xl font-medium leading-[1.03] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Beautiful clothes,
              <span className="block font-serif italic text-[#788171]">
                made for the joy of it.
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-lg leading-8 text-[#71766e]">
              Discover thoughtful dresses created by independent hobbyists
              and explore every detail behind each piece.
            </p>
          </div>

          <DressVisual
            palette={collections[0].gallery[0]}
            className="h-[520px] rounded-[2rem]"
          />
        </div>
      </section>

      {/* DYNAMIC DRESSES */}
      <section
        id="discover"
        className="border-y border-black/5 bg-white/55 py-20"
      >
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            Latest Dresses
          </p>

          <h2 className="mb-10 mt-3 text-4xl font-medium tracking-[-0.04em]">
            Discover handmade creations
          </h2>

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
              No dresses found for “{searchQuery.trim()}”.
            </p>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
        <section id="makers" className="py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
              The makers
            </p>

            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <h2 className="text-4xl font-medium tracking-[-0.04em]">
                Meet our creators
              </h2>

              <p className="max-w-xl text-base leading-7 text-[#666d65]">
                Thoughtful design begins with small-batch experiments,
                generous fabrics, and a deep respect for the way clothes
                are worn every day.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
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
                      className="h-64 w-full rounded-[1.4rem] bg-[#f4f1eb] object-cover"
                    />
                  </div>

                  <div className="px-6 pb-6 pt-3">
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
          <p>Independent fashion, thoughtfully shared.</p>
        </div>
      </footer>
    </main>
  );
}