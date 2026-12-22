"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Heart,
  MessageCircle,
  Search,
  ShoppingBag,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { loadInbox, touchLastSeen } from "@/lib/chat-api";
import { CART_UPDATED_EVENT, getCartCount } from "@/lib/cart";
import {
  readWishlistDressIds,
  WISHLIST_UPDATED_EVENT,
} from "@/lib/wishlist";
import {
  getBrowsableDressCategories,
  type DressCategory,
} from "@/lib/categories";

export default function SiteHeader() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [isVisible, setIsVisible] = useState(true);
  const [categories, setCategories] = useState<DressCategory[]>([]);
  const [categoriesError, setCategoriesError] = useState("");
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);

  const headerRef = useRef<HTMLElement>(null);
  const isSearchFocused = useRef(false);

  // Authentication
  useEffect(() => {
    let mounted = true;

    const updateAuth = async () => {
      const { data } = await supabase.auth.getUser();

      if (mounted) {
        setIsLoggedIn(!!data.user);
      }
    };

    void updateAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setIsLoggedIn(!!session?.user);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // While logged in: tell chat partners you're active, and show unread chats.
  useEffect(() => {
    if (!isLoggedIn) {
      setUnreadChats(0);
      return;
    }
    let active = true;
    const beat = () => void touchLastSeen().catch(() => undefined);
    beat();
    const timer = window.setInterval(beat, 60_000);
    loadInbox()
      .then((inbox) => {
        if (active) setUnreadChats(inbox.filter((c) => c.unreadCount > 0).length);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) {
      setWishlistCount(0);
      return;
    }

    let active = true;
    const refreshWishlistCount = () => {
      void readWishlistDressIds()
        .then((dressIds) => {
          if (active) setWishlistCount(dressIds.length);
        })
        .catch((error: unknown) => {
          console.error("Couldn't load wishlist count:", error);
        });
    };

    refreshWishlistCount();
    window.addEventListener(WISHLIST_UPDATED_EVENT, refreshWishlistCount);
    window.addEventListener("focus", refreshWishlistCount);

    return () => {
      active = false;
      window.removeEventListener(WISHLIST_UPDATED_EVENT, refreshWishlistCount);
      window.removeEventListener("focus", refreshWishlistCount);
    };
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) {
      setCartCount(0);
      return;
    }

    let active = true;
    const refreshCartCount = () => {
      void getCartCount()
        .then((count) => {
          if (active) setCartCount(count);
        })
        .catch((error: unknown) => {
          console.error("Couldn't load cart count:", error);
        });
    };

    refreshCartCount();
    window.addEventListener(CART_UPDATED_EVENT, refreshCartCount);
    window.addEventListener("focus", refreshCartCount);

    return () => {
      active = false;
      window.removeEventListener(CART_UPDATED_EVENT, refreshCartCount);
      window.removeEventListener("focus", refreshCartCount);
    };
  }, [isLoggedIn]);

  // Restore search query from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearchQuery(params.get("search") || "");
  }, []);

  useEffect(() => {
    let active = true;

    getBrowsableDressCategories()
      .then((loadedCategories) => {
        if (active) setCategories(loadedCategories);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (active) {
          setCategoriesError("Categories couldn't be loaded. Please try again later.");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isCategoryMenuOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !headerRef.current?.contains(event.target)
      ) {
        setIsCategoryMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsCategoryMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isCategoryMenuOpen]);

  // Hide header on scroll down, show on scroll up
  useEffect(() => {
    let lastScrollY = window.scrollY;
    let accumulatedScroll = 0;
    let ticking = false;

    const updateHeader = () => {
      const currentScrollY = Math.max(0, window.scrollY);
      const scrollDifference = currentScrollY - lastScrollY;

      const headerHeight = headerRef.current?.offsetHeight ?? 80;

      // Always show near the top
      if (currentScrollY <= headerHeight) {
        setIsVisible(true);
        accumulatedScroll = 0;
      }

      // Keep header visible while searching
      else if (isSearchFocused.current) {
        setIsVisible(true);
        accumulatedScroll = 0;
      }

      // Scrolling down
      else if (scrollDifference > 0) {
        accumulatedScroll = Math.max(
          0,
          accumulatedScroll + scrollDifference
        );

        if (accumulatedScroll >= 10) {
          setIsVisible(false);
          accumulatedScroll = 0;
        }
      }

      // Scrolling up
      else if (scrollDifference < 0) {
        accumulatedScroll = Math.min(
          0,
          accumulatedScroll + scrollDifference
        );

        if (accumulatedScroll <= -5) {
          setIsVisible(true);
          accumulatedScroll = 0;
        }
      }

      lastScrollY = currentScrollY;
      ticking = false;
    };

    const handleScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateHeader);
      }
    };

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return (
    <nav
      ref={headerRef}
      onFocusCapture={() => {
        isSearchFocused.current = true;
        setIsVisible(true);
      }}
      onBlurCapture={(event) => {
        const nextFocusedElement = event.relatedTarget;

        if (
          !(nextFocusedElement instanceof Node) ||
          !event.currentTarget.contains(nextFocusedElement)
        ) {
          isSearchFocused.current = false;
        }
      }}
      className={`
        sticky inset-x-0 top-0 z-50
        border-b border-black/10
        bg-ivory/90
        backdrop-blur-xl
        transform-gpu
        transition-transform
        duration-300
        ease-in-out
        motion-reduce:transition-none
        ${
          isVisible
            ? "translate-y-0"
            : "-translate-y-full"
        }
      `}
    >
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-3 py-2 sm:px-5 sm:py-3 md:flex md:flex-wrap md:justify-between md:gap-4 md:py-4 lg:px-8">

        {/* Logo */}
        <Link
          href="/"
          className="min-w-0 text-lg font-semibold tracking-[-0.04em] text-charcoal sm:text-xl"
        >
          Atelier Folk
        </Link>

        {/* Search */}
        <form
          action="/#discover"
          method="get"
          role="search"
          className="relative col-span-2 row-start-2 flex min-w-0 w-full items-center gap-2 rounded-full border border-warm bg-white/75 px-3 py-1.5 backdrop-blur-md md:order-none md:col-auto md:row-auto md:w-auto md:flex-1 md:py-2 md:px-4"
        >
          <Search
            size={17}
            className="shrink-0 text-sage"
          />

          <input
            type="search"
            name="search"
            value={searchQuery}
            onFocus={() => {
              isSearchFocused.current = true;
              setIsVisible(true);
            }}
            onBlur={() => {
              isSearchFocused.current = false;
            }}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dresses, creators, categories..."
            aria-label="Search dresses, creators, categories, or details"
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-charcoal outline-none placeholder:text-[#959a94]"
          />

          <button
            type="submit"
            aria-label="Submit search"
            className="rounded-full p-1.5 text-muted-ink transition hover:bg-ivory hover:text-terracotta"
          >
            <Search size={16} />
          </button>
          <button
            type="button"
            aria-expanded={isCategoryMenuOpen}
            aria-controls="dress-category-menu"
            onClick={() => setIsCategoryMenuOpen((isOpen) => !isOpen)}
            className="inline-flex shrink-0 items-center gap-1 border-l border-warm pl-2 text-xs font-medium text-muted-ink transition hover:text-terracotta sm:gap-1.5 sm:pl-3 sm:text-sm"
          >
            Categories
            <ChevronDown
              size={15}
              className={`transition-transform duration-200 ${
                isCategoryMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {isCategoryMenuOpen && (
            <div
              id="dress-category-menu"
              className="absolute right-0 top-full z-[60] mt-2 max-h-80 w-64 overflow-y-auto rounded-2xl border border-warm bg-ivory p-2 shadow-[0_16px_40px_rgba(42,49,39,0.16)] sm:w-72"
            >
              <p className="px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-sage">
                Browse by category
              </p>
              <Link
                href="/#discover"
                onClick={() => setIsCategoryMenuOpen(false)}
                className="block rounded-xl px-3 py-2.5 text-sm font-medium text-charcoal transition hover:bg-sage-soft"
              >
                All dresses
              </Link>
              {categories.map((category) => (
                <Link
                  key={category.id}
                  href={`/?category=${encodeURIComponent(category.name)}#discover`}
                  onClick={() => setIsCategoryMenuOpen(false)}
                  className="block rounded-xl px-3 py-2.5 text-sm text-muted-ink transition hover:bg-sage-soft hover:text-terracotta"
                >
                  {category.name}
                </Link>
              ))}
              {categories.length === 0 && !categoriesError && (
                <p className="px-3 py-2 text-sm text-muted-ink">
                  Loading categories...
                </p>
              )}
              {categoriesError && (
                <p role="alert" className="px-3 py-2 text-sm text-terracotta-dark">
                  {categoriesError}
                </p>
              )}
            </div>
          )}
        </form>

        {/* Right side actions */}
        <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 md:order-none md:col-auto md:row-auto md:gap-3">

          {/* Messages */}
          <Link
            href="/messages"
            aria-label={unreadChats ? `Messages, ${unreadChats} unread` : "Messages"}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-warm bg-white text-muted-ink transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98] sm:h-10 sm:w-10"
          >
            <MessageCircle size={17} />
            {unreadChats > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-terracotta-muted px-1 text-[10px] font-bold text-white">
                {unreadChats}
              </span>
            )}
          </Link>

          {/* Cart */}
          <Link
            href="/cart"
            aria-label={cartCount ? `View cart, ${cartCount} items` : "View cart"}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-warm bg-white text-muted-ink transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98] sm:h-10 sm:w-10"
          >
            <ShoppingBag size={17} />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-terracotta-muted px-1 text-[10px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Wishlist */}
          <Link
            href="/wishlist"
            aria-label={
              wishlistCount
                ? `Wishlist, ${wishlistCount} saved dresses`
                : "Wishlist"
            }
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-warm bg-white text-muted-ink transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98] sm:h-10 sm:w-10"
          >
            <Heart size={17} className="text-terracotta" />
            {wishlistCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-terracotta-muted px-1 text-[10px] font-bold text-white">
                {wishlistCount}
              </span>
            )}
          </Link>

          {/* Profile / Login */}
          {isLoggedIn ? (
            <Link
              href="/profile"
              className="whitespace-nowrap rounded-full border-black/10 bg-white px-3 py-2 text-xs font-medium text-charcoal transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-white hover:shadow-lg hover:shadow-black/20 active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
            >
              My Profile
            </Link>
          ) : (
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full border-black/10 bg-white px-3 py-2 text-xs font-medium text-charcoal transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-white hover:shadow-lg hover:shadow-black/20 active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
            >
              Login
            </Link>
          )}

          {/* Share Your Work */}
          <Link
            href={isLoggedIn ? "/share-work" : "/login"}
            className="whitespace-nowrap rounded-full border border-warm bg-terracotta px-3 py-2 text-xs font-medium text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-terracotta-dark hover:shadow-lg hover:shadow-terracotta/20 active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <span className="sm:hidden">Share</span>
            <span className="hidden sm:inline">
              Share your work
            </span>
          </Link>

        </div>
      </div>
    </nav>
  );
}