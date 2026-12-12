"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search, ShoppingBag } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function SiteHeader() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isVisible, setIsVisible] = useState(true);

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

  useEffect(() => {
    let previousScrollY = window.scrollY;
    let accumulatedScroll = 0;
    let lastDirection = 0;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const scrollDifference = currentScrollY - previousScrollY;
      const direction = Math.sign(scrollDifference);

      if (currentScrollY <= 80) {
        setIsVisible(true);
        accumulatedScroll = 0;
      } else if (direction !== 0) {
        accumulatedScroll =
          direction === lastDirection
            ? accumulatedScroll + scrollDifference
            : scrollDifference;

        if (accumulatedScroll >= 14) {
          setIsVisible(false);
          accumulatedScroll = 0;
        } else if (accumulatedScroll <= -14) {
          setIsVisible(true);
          accumulatedScroll = 0;
        }

        lastDirection = direction;
      }

      previousScrollY = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <nav
      onFocusCapture={() => setIsVisible(true)}
      className={`sticky top-0 z-50 border-b border-black/10 bg-[#f8f7f3]/50 backdrop-blur-xl will-change-[translate] transition-[translate] duration-300 ease-out motion-reduce:transition-none ${
        isVisible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-4 py-3 sm:px-5 md:flex md:flex-wrap md:justify-between md:gap-4 md:py-4 lg:px-8">
        <Link href="/" className="min-w-0 text-lg font-semibold tracking-[-0.04em] sm:text-xl">
          Atelier Folk
        </Link>

        <form
          action="/#discover"
          method="get"
          role="search"
          className="col-span-2 row-start-2 flex min-w-0 w-full items-center gap-2 rounded-full border border-[#dfe3da] bg-white/75 px-3 py-2 backdrop-blur-md md:order-none md:col-auto md:row-auto md:w-auto md:flex-1 md:px-4"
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

        <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 md:order-none md:col-auto md:row-auto md:gap-3">
          <Link
            href="/cart"
            aria-label="View cart"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#dfe3da] bg-white text-[#465043] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98] sm:h-10 sm:w-10"
          >
            <ShoppingBag size={17} />
          </Link>
          {isLoggedIn ? (
            <a
              href="/profile"
              className="whitespace-nowrap rounded-full border-black/10 bg-white px-3 py-2 text-xs font-medium text-[#2f3b31]
                transition-all duration-300 ease-out
                hover:-translate-y-0.5 hover:scale-[1.02]
                hover:bg-white hover:shadow-lg hover:shadow-black/20
                active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
            >
              My Profile
            </a>
          ) : (
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full border-black/10 bg-white px-3 py-2 text-xs font-medium text-[#2f3b31]
                transition-all duration-300 ease-out
                hover:-translate-y-0.5 hover:scale-[1.02]
                hover:bg-white hover:shadow-lg hover:shadow-black/20
                active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
            >
              Login
            </Link>
          )}

          <Link
            href={isLoggedIn ? "/share-work" : "/login"}
            className="whitespace-nowrap rounded-full border-black/10 bg-black px-3 py-2 text-xs font-medium text-white
              transition-all duration-300 ease-out
              hover:-translate-y-0.5 hover:scale-[1.02]
              hover:bg-black hover:shadow-lg hover:shadow-black/20
              active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <span className="sm:hidden">Share</span>
            <span className="hidden sm:inline">Share your work</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}

