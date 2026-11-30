"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function SiteHeader() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsLoggedIn(Boolean(session?.user));
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setSearchQuery(new URLSearchParams(window.location.search).get("search") || "");
  }, []);

  return (
    <nav className="sticky top-0 z-50 border-b border-black/10 bg-[#f8f7f3]/50 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
        <Link href="/" className="text-xl font-semibold tracking-[-0.04em]">
          Atelier Folk
        </Link>

        <form
          action="/#discover"
          method="get"
          role="search"
          className="order-3 mt-4 flex w-full items-center gap-2 rounded-full border border-[#dfe3da] bg-white/75 px-4 py-2 backdrop-blur-md md:order-none md:mt-0 md:w-auto md:flex-1"
        >
          <Search size={17} className="shrink-0 text-[#788171]" />
          <input
            type="search"
            name="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dresses or creators"
            aria-label="Search dresses or creators"
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-[#2d312d] outline-none placeholder:text-[#959a94]"
          />
          <button
            type="submit"
            aria-label="Submit search"
            className="rounded-full p-1.5 text-[#596356] transition hover:bg-[#f8f7f3] hover:text-[#2f3b31]"
          >
            <Search size={16} />
          </button>
        </form>

        <div className="order-2 flex items-center gap-3 md:order-none">
          <Link
            href={isLoggedIn ? "/profile" : "/login"}
            className="rounded-full border-black/10 bg-white px-5 py-2.5 text-sm font-medium text-[#2f3b31]
              transition-all duration-300 ease-out
              hover:-translate-y-0.5 hover:scale-[1.02]
              hover:bg-white hover:shadow-lg hover:shadow-black/20
              active:scale-[0.98]"
          >
            {isLoggedIn ? "My Profile" : "Login"}
          </Link>

          <Link
            href="/share-work"
            className="rounded-full border-black/10 bg-black px-5 py-2.5 text-sm font-medium text-white
              transition-all duration-300 ease-out
              hover:-translate-y-0.5 hover:scale-[1.02]
              hover:bg-black hover:shadow-lg hover:shadow-black/20
              active:scale-[0.98]"
          >
            Share your work
          </Link>
        </div>
      </div>
    </nav>
  );
}

