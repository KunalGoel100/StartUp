"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function SiteHeader() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsLoggedIn(Boolean(session?.user));
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <nav className="sticky top-0 z-50 border-b border-black/10 bg-[#f8f7f3]/25 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
        <Link href="/" className="text-xl font-semibold tracking-[-0.04em]">Atelier Folk</Link>

        <div className="hidden items-center gap-8 text-sm text-[#6f756c] md:flex">
          <Link href="/#discover">Discover</Link>
          <Link href="/#makers">Makers</Link>
          <Link href="/#join">Join community</Link>
        </div>

        <div className="flex items-center gap-3">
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
              active:scale-[0.98]">
            Share your work
          </Link>
        </div>
      </div>
    </nav>
  );
}

