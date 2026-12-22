"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import ReviewSection from "@/components/ReviewSection";
import { supabase } from "@/lib/supabase";
import { addCartItem } from "@/lib/cart";
import {
  addWishlistItem,
  readWishlistDressIds,
  removeWishlistItem,
  WISHLIST_UPDATED_EVENT,
} from "@/lib/wishlist";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  MessageCircle,
  ShoppingCart,
  Share2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";

const viewerButtonMotion =
  "transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-lg hover:shadow-black/20 active:scale-[0.98]";

const sizeChartTemplate = [
  { size: "XS", bust: "80", waist: "64", hips: "88" },
  { size: "S", bust: "84", waist: "68", hips: "92" },
  { size: "M", bust: "88", waist: "72", hips: "96" },
  { size: "L", bust: "94", waist: "78", hips: "102" },
  { size: "XL", bust: "100", waist: "84", hips: "108" },
  { size: "XXL", bust: "106", waist: "90", hips: "114" },
];

export default function ProductDetail({ product }: { product: any }) {
  const [image, setImage] = useState(0);
  const [size, setSize] = useState("");
  const [saved, setSaved] = useState(false);
  const [updatingWishlist, setUpdatingWishlist] = useState(false);
  const [wishlistMessage, setWishlistMessage] = useState("");
  const [wishlistMessageIsError, setWishlistMessageIsError] = useState(false);
  const [wishlistNeedsLogin, setWishlistNeedsLogin] = useState(false);
  const [cartMessage, setCartMessage] = useState("");
  const [cartMessageIsError, setCartMessageIsError] = useState(false);
  const [cartNeedsLogin, setCartNeedsLogin] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const trackedViewId = useRef<string | null>(null);

  // Opens (or starts) the private chat with this dress's maker.
  const chatHref = `/messages?dress=${encodeURIComponent(String(product.id ?? ""))}`;

  useEffect(() => {
    const dressId = String(product.id ?? "");
    if (!dressId || trackedViewId.current === dressId) return;

    trackedViewId.current = dressId;
    const recordView = async () => {
      const { error } = await supabase
        .from("dress_views")
        .insert({ dress_id: dressId });

      if (error) console.error("Couldn't record dress view:", error);
    };

    void recordView();
  }, [product.id]);

  useEffect(() => {
    let active = true;

    const loadSavedState = async () => {
      try {
        const savedDressIds = await readWishlistDressIds();
        if (active) setSaved(savedDressIds.includes(String(product.id)));
      } catch (error) {
        console.error("Couldn't load wishlist status:", error);
        if (active) {
          setWishlistMessage("We couldn't check your wishlist. Please try again.");
          setWishlistMessageIsError(true);
        }
      }
    };

    void loadSavedState();
    window.addEventListener(WISHLIST_UPDATED_EVENT, loadSavedState);

    return () => {
      active = false;
      window.removeEventListener(WISHLIST_UPDATED_EVENT, loadSavedState);
    };
  }, [product.id]);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragStart = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);
  const didDrag = useRef(false);

  const resetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const clampPan = (x: number, y: number, scale: number) => {
    const viewport = viewportRef.current;
    const img = imageRef.current;
    if (!viewport || !img || !img.naturalWidth || !img.naturalHeight) {
      return { x, y };
    }

    const fitScale = Math.min(
      viewport.clientWidth / img.naturalWidth,
      viewport.clientHeight / img.naturalHeight
    );
    const imageWidth = img.naturalWidth * fitScale;
    const imageHeight = img.naturalHeight * fitScale;
    const maxX = Math.max(0, (imageWidth * scale - viewport.clientWidth) / 2);
    const maxY = Math.max(0, (imageHeight * scale - viewport.clientHeight) / 2);

    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const zoomAtPoint = (clientX: number, clientY: number, scale: number) => {
    const nextZoom = Math.max(1, Math.min(5, scale));
    if (nextZoom === 1) {
      resetZoom();
      return;
    }

    const viewport = viewportRef.current;
    if (!viewport) return;

    const rect = viewport.getBoundingClientRect();
    const pointX = clientX - rect.left - rect.width / 2;
    const pointY = clientY - rect.top - rect.height / 2;
    const ratio = nextZoom / zoom;
    const nextPan = clampPan(
      pointX - (pointX - pan.x) * ratio,
      pointY - (pointY - pan.y) * ratio,
      nextZoom
    );

    setZoom(nextZoom);
    setPan(nextPan);
  };

  const changeImage = (index: number) => {
    setImage(index);
    resetZoom();
  };

  const prev = () =>
    changeImage(image === 0 ? product.gallery.length - 1 : image - 1);
  const next = () =>
    changeImage(image === product.gallery.length - 1 ? 0 : image + 1);

  const handleAddToCart = async () => {
    if (!size) {
      setCartMessage("Choose a size before adding this dress to your cart.");
      setCartMessageIsError(true);
      setCartNeedsLogin(false);
      return;
    }

    setAddingToCart(true);
    try {
      await addCartItem(product.id, size);
      setCartMessage(`${product.title} · size ${size} added to your cart.`);
      setCartMessageIsError(false);
      setCartNeedsLogin(false);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "We couldn't save this item to your cart. Please try again.";
      setCartMessage(
        message === "Please login first"
          ? "Sign in to save items to your account cart."
          : message
      );
      setCartMessageIsError(true);
      setCartNeedsLogin(message === "Please login first");
    } finally {
      setAddingToCart(false);
    }
  };

  const handleToggleWishlist = async () => {
    setUpdatingWishlist(true);
    setWishlistMessage("");
    setWishlistNeedsLogin(false);

    try {
      if (saved) {
        await removeWishlistItem(String(product.id));
        setSaved(false);
        setWishlistMessage("Removed from your wishlist.");
      } else {
        await addWishlistItem(String(product.id));
        setSaved(true);
        setWishlistMessage("Saved to your wishlist.");
      }
      setWishlistMessageIsError(false);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "We couldn't update your wishlist. Please try again.";
      setWishlistMessage(
        message === "Please login first"
          ? "Sign in to save dresses to your wishlist."
          : message
      );
      setWishlistMessageIsError(true);
      setWishlistNeedsLogin(message === "Please login first");
    } finally {
      setUpdatingWishlist(false);
    }
  };

  useEffect(() => {
    if (!lightboxOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
        resetZoom();
      }

      if (e.key === "ArrowRight" && product.gallery?.length > 1) {
        setImage((i: number) => (i + 1) % product.gallery.length);
        resetZoom();
      }
      if (e.key === "ArrowLeft" && product.gallery?.length > 1) {
        setImage((i: number) =>
          i === 0 ? product.gallery.length - 1 : i - 1
        );
        resetZoom();
      }
      const viewport = viewportRef.current;
      const rect = viewport?.getBoundingClientRect();
      if ((e.key === "+" || e.key === "=") && rect) {
        zoomAtPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
          zoom + 0.5
        );
      }
      if (e.key === "-" && rect) {
        zoomAtPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
          zoom - 0.5
        );
      }
      if (e.key === "0") resetZoom();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [lightboxOpen, product.gallery?.length]);

  return (
    <div className="mx-auto max-w-7xl px-3 pb-10 pt-3 sm:px-5 sm:pb-20 sm:pt-8 lg:px-8">
      <Link href="/" className="mb-3 flex items-center gap-2 text-sm font-medium text-[#636b60] sm:mb-8">
        <ArrowLeft size={17} /> Back to collections
      </Link>

      <div className="grid gap-5 lg:grid-cols-[1.08fr_.92fr] lg:gap-10">
        <div>
          <div className="relative overflow-hidden rounded-xl bg-white sm:rounded-[2rem]">
            <div
              className="relative h-[min(52svh,380px)] w-full cursor-zoom-in overflow-hidden sm:h-[680px]"
              onClick={() => {
                setLightboxOpen(true);
                resetZoom();
              }}
            >
              <img
                src={product.gallery?.[image]?.image_url}
                alt={product.title}
                className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
              />

              <div className="absolute right-4 top-4 rounded-full bg-black/40 p-2 text-white backdrop-blur">
                <ZoomIn size={18} />
              </div>
            </div>

            {product.gallery?.length > 1 && (
              <>
                <button
                  onClick={prev}
                  aria-label="Previous image"
                  className="absolute left-5 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-3 backdrop-blur"
                >
                  <ChevronLeft />
                </button>

                <button
                  onClick={next}
                  aria-label="Next image"
                  className="absolute right-5 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-3 backdrop-blur"
                >
                  <ChevronRight />
                </button>
              </>
            )}

            <span className="absolute bottom-5 right-5 rounded-full bg-black/45 px-3 py-1.5 text-xs text-white">
              {image + 1} / {product.gallery?.length || 1}
            </span>
          </div>

          {product.gallery?.length > 0 && (
            <div className="mt-3 grid grid-cols-4 gap-2 sm:mt-4 sm:grid-cols-6 sm:gap-2.5 lg:grid-cols-8">
              {product.gallery.map((img: any, i: number) => (
                <button
                  key={i}
                  onClick={() => changeImage(i)}
                  className={`overflow-hidden rounded-2xl border-2 ${
                    image === i
                      ? "border-[#4f5c4d]"
                      : "border-transparent opacity-70"
                  }`}
                >
                  <img
                    src={img.image_url}
                    alt={`${product.title}-${i}`}
                    className="h-14 w-full object-cover sm:h-10 lg:h-20"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-28 lg:h-fit">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            {product.category}
          </p>

          <div className="mt-2 flex justify-between gap-6">
            <div>
              <h1 className="break-words text-xl font-medium sm:text-2xl">{product.title}</h1>
              <p className="mt-1 text-[#757c72]">{product.subtitle}</p>
            </div>
          </div>

          <p className="mt-3 text-2xl font-semibold sm:mt-4">{product.price}</p>
          <p className="mt-1 text-sm text-[#71786e]">{product.leadTime}</p>
          <p className="mt-2 leading-6 text-[#5f675d] sm:mt-3">{product.description}</p>

          <div className="mt-4 sm:mt-5">
            <p className="text-sm font-semibold">Choose size</p>

            <div className="mt-2 flex flex-wrap gap-2">
              {product.sizes?.map((s: string) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className={`min-h-11 min-w-11 rounded-full border px-3 py-2 text-sm ${
                    size === s
                      ? "bg-[#2f3b31] text-white"
                      : "bg-white"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <details className="mt-3 overflow-hidden rounded-2xl border border-[#dfe3da] bg-white">
            <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-[#354034] marker:text-[#788171]">
              Size chart template <span className="ml-1 text-xs font-normal text-[#777d73]">(body measurements in cm)</span>
            </summary>
            <div className="border-t border-[#eef0ea] px-3 py-4 sm:px-4">
              <p className="mb-3 text-xs leading-5 text-[#777d73]">
                General reference only. Actual fit and measurements can vary by
                maker and design. For custom or free sizes, ask the seller for
                their measurements.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[22rem] text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#eef0ea] text-[#777d73]">
                      <th scope="col" className="px-2 py-2 font-medium">Size</th>
                      <th scope="col" className="px-2 py-2 font-medium">Bust</th>
                      <th scope="col" className="px-2 py-2 font-medium">Waist</th>
                      <th scope="col" className="px-2 py-2 font-medium">Hips</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sizeChartTemplate.map((row) => (
                      <tr key={row.size} className="border-b border-[#f1f2ed] last:border-0">
                        <th scope="row" className="px-2 py-2 font-medium text-[#465043]">
                          {row.size}
                        </th>
                        <td className="px-2 py-2 text-[#596356]">{row.bust}</td>
                        <td className="px-2 py-2 text-[#596356]">{row.waist}</td>
                        <td className="px-2 py-2 text-[#596356]">{row.hips}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-8 sm:gap-3 lg:mt-5 lg:gap-1.5">
            <button
              type="button"
              onClick={() => void handleToggleWishlist()}
              disabled={updatingWishlist}
              aria-pressed={saved}
              aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 py-3 text-xs font-medium sm:gap-2 sm:px-4 sm:text-sm lg:px-3 lg:py-2.5 ${
                saved
                  ? "border-[#c9d2c4] bg-[#e8eee5] text-[#4f5c4d]"
                  : "border-[#dfe3da] bg-white/80 text-[#465043]"
              } transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60`}
            >
              <Heart
                size={17}
                className={saved ? "fill-[#7d8878] text-[#7d8878]" : ""}
              />
              {updatingWishlist
                ? "Saving..."
                : saved
                  ? "Saved"
                  : "Wishlist"}
            </button>

            <button
              type="button"
              onClick={handleAddToCart}
              disabled={addingToCart}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#dfe3da] bg-white/80 px-2.5 py-3 text-xs font-medium text-[#465043] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98] sm:gap-2 sm:px-4 sm:text-sm lg:px-3 lg:py-2.5"
            >
              <ShoppingCart size={17} />
              {addingToCart ? "Adding..." : "Add to Cart"}
            </button>

            <button
              type="button"
              className="col-span-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2f3b31] px-5 py-3.5 text-sm font-medium text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-[#3b493c] hover:shadow-lg hover:shadow-[#2f3b31]/20 active:scale-[0.98] lg:px-4 lg:py-2.5"
            >
              <Zap size={17} />
              Buy Now
            </button>

            <Link
              href={chatHref}
              className="col-span-2 inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#cfd6ca] bg-white/75 px-5 py-3.5 text-sm font-medium text-[#354034] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-md hover:shadow-[#354034]/10 active:scale-[0.98] lg:px-4 lg:py-2.5"
            >
              <MessageCircle size={17} />
              Chat with Seller
              <ArrowRight size={16} />
            </Link>
          </div>

          {wishlistMessage && (
            <p
              role={wishlistMessageIsError ? "alert" : "status"}
              className={`mt-3 rounded-xl px-4 py-3 text-sm ${
                wishlistMessageIsError
                  ? "bg-[#fbf1ef] text-[#9a534d]"
                  : "bg-[#e8eee5] text-[#4f5c4d]"
              }`}
            >
              {wishlistMessage}
              {wishlistNeedsLogin && (
                <>
                  {" "}
                  <Link href="/login" className="font-semibold underline underline-offset-2">
                    Sign in
                  </Link>
                </>
              )}
              {!wishlistMessageIsError && (
                <>
                  {" "}
                  <Link href="/wishlist" className="font-semibold underline underline-offset-2">
                    View wishlist
                  </Link>
                </>
              )}
            </p>
          )}

          {cartMessage && (
            <p
              role={cartMessageIsError ? "alert" : "status"}
              className={`mt-3 rounded-xl px-4 py-3 text-sm ${
                cartMessageIsError
                  ? "bg-[#fbf1ef] text-[#9a534d]"
                  : "bg-[#e8eee5] text-[#4f5c4d]"
              }`}
            >
              {cartMessage}
              {cartNeedsLogin && (
                <>
                  {" "}
                  <Link href="/login" className="font-semibold underline underline-offset-2">
                    Sign in
                  </Link>
                </>
              )}
              {!cartMessageIsError && (
                <>
                  {" "}
                  <Link href="/cart" className="font-semibold underline underline-offset-2">
                    View cart
                  </Link>
                </>
              )}
            </p>
          )}

          {!size && <p className="mt-2 text-center text-xs">Select a size first.</p>}


          <div className="mt-4 divide-y rounded-2xl bg-white px-4">
            {[
              ["Material", product.material],
              ["Fit", product.fit],
              ["Care", product.care],
            ].map(([label, value]) => (
              <p key={label} className="flex justify-between py-3 text-sm">
                <span>{label}</span>
                <b>{value}</b>
              </p>
            ))}
          </div>

          {product.story?.trim() && (
            <div className="mt-4 rounded-2xl bg-white p-4">
              <b className="text-xs uppercase">The story</b>
              <p className="mt-2 leading-6">{product.story}</p>
            </div>
          )}

          <Link
            href={`/profile?id=${product.sellerId}`}
            aria-label={`View ${product.maker}'s profile`}
            className="mt-4 flex items-center justify-between rounded-2xl bg-white p-4 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-lg hover:shadow-black/20 active:scale-[0.98]"
          >
            <div>
              <small>Made by</small>
              <span className="block font-semibold">{product.maker}</span>
              <p className="flex items-center gap-1 text-sm"><MapPin size={14} />{product.city}</p>
            </div>
            <span className="rounded-full border p-3">
              <Share2 size={18} />
            </span>
          </Link>
        </div>
      </div>

      <ReviewSection
        className="mt-12 sm:mt-16"
        targetType="dress"
        targetId={product.id}
        ownerId={product.sellerId}
        title={`Reviews for ${product.title}`}
        description="Help others know what this dress is like."
      />

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-white/90 backdrop-blur-xl"
          onClick={() => {
            setLightboxOpen(false);
            resetZoom();
          }}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(false);
              resetZoom();
            }}
            aria-label="Close image viewer"
            className={`absolute right-4 top-4 z-30 rounded-full border border-black/10 bg-white/50 p-3 text-black shadow-lg shadow-black/5 backdrop-blur-xl hover:bg-white sm:right-6 sm:top-6 ${viewerButtonMotion}`}
          >
            <X size={22} />
          </button>

          {product.gallery?.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
                aria-label="Previous image"
                className="absolute left-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-black/10 bg-white/50 p-3 text-black shadow-lg shadow-black/5 backdrop-blur-xl transition-all duration-300 ease-out hover:scale-[1.04] hover:bg-white hover:shadow-lg hover:shadow-black/20 active:scale-[0.98] sm:left-6 sm:p-4"
              >
                <ChevronLeft size={22} />
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                aria-label="Next image"
                className="absolute right-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-black/10 bg-white/50 p-3 text-black shadow-lg shadow-black/5 backdrop-blur-xl transition-all duration-300 ease-out hover:scale-[1.04] hover:bg-white hover:shadow-lg hover:shadow-black/20 active:scale-[0.98] sm:right-6 sm:p-4"
              >
                <ChevronRight size={22} />
              </button>
            </>
          )}

          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${product.title} image viewer`}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0"
          >
            <div
              ref={viewportRef}
              className="absolute inset-0 flex touch-none items-center justify-center overflow-hidden px-3 pb-28 pt-20 sm:px-16 sm:pb-32 sm:pt-24"
              onClick={(e) => {
                if (didDrag.current) {
                  didDrag.current = false;
                  return;
                }
                if (e.target !== imageRef.current && zoom <= 1) return;
                if (zoom > 1) {
                  resetZoom();
                } else {
                  zoomAtPoint(e.clientX, e.clientY, 2.5);
                }
              }}
              onWheel={(e) => {
                e.preventDefault();
                zoomAtPoint(
                  e.clientX,
                  e.clientY,
                  zoom + (e.deltaY < 0 ? 0.25 : -0.25)
                );
              }}
              onPointerDown={(e) => {
                if (
                  zoom <= 1 ||
                  (e.target instanceof Element && e.target.closest("button"))
                ) {
                  return;
                }
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                dragStart.current = {
                  x: e.clientX,
                  y: e.clientY,
                  panX: pan.x,
                  panY: pan.y,
                };
                didDrag.current = false;
                setDragging(true);
              }}
              onPointerMove={(e) => {
                if (!dragStart.current) return;
                const deltaX = e.clientX - dragStart.current.x;
                const deltaY = e.clientY - dragStart.current.y;
                if (Math.abs(deltaX) + Math.abs(deltaY) > 3) {
                  didDrag.current = true;
                }
                setPan(
                  clampPan(
                    dragStart.current.panX + deltaX,
                    dragStart.current.panY + deltaY,
                    zoom
                  )
                );
              }}
              onPointerUp={() => {
                dragStart.current = null;
                setDragging(false);
              }}
              onPointerCancel={() => {
                dragStart.current = null;
                setDragging(false);
              }}
            >
              <div className="absolute left-4 top-4 z-20 flex items-center gap-3 rounded-2xl border border-black/10 bg-white/50 py-2 pl-4 pr-2 text-black shadow-lg shadow-black/5 backdrop-blur-xl sm:left-6 sm:top-6">
                <div className="min-w-0">
                  <p className="max-w-[35vw] truncate text-sm font-medium">
                    {product.title}
                  </p>
                  <p className="text-xs text-black">
                    {image + 1} / {product.gallery?.length || 1}
                  </p>
                </div>
                <span className="h-8 w-px bg-black/10" aria-hidden="true" />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = viewportRef.current?.getBoundingClientRect();
                    if (rect) {
                      zoomAtPoint(
                        rect.left + rect.width / 2,
                        rect.top + rect.height / 2,
                        zoom + 0.5
                      );
                    }
                  }}
                  aria-label="Zoom in"
                  className={`rounded-full p-2 text-black hover:bg-white sm:p-2.5 ${viewerButtonMotion}`}
                >
                  <ZoomIn size={18} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = viewportRef.current?.getBoundingClientRect();
                    if (rect) {
                      zoomAtPoint(
                        rect.left + rect.width / 2,
                        rect.top + rect.height / 2,
                        zoom - 0.5
                      );
                    }
                  }}
                  aria-label="Zoom out"
                  className={`rounded-full p-2 text-black hover:bg-white sm:p-2.5 ${viewerButtonMotion}`}
                >
                  <ZoomOut size={18} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    resetZoom();
                  }}
                  aria-label="Reset zoom"
                  className={`rounded-full p-2 text-black hover:bg-white sm:p-2.5 ${viewerButtonMotion}`}
                >
                  <RotateCcw size={17} />
                </button>
              </div>

              <img
                ref={imageRef}
                src={product.gallery?.[image]?.image_url}
                alt={product.title}
                draggable={false}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                }}
                className={`h-full w-full select-none object-contain ${
                  dragging
                    ? "cursor-grabbing transition-none"
                    : zoom > 1
                      ? "cursor-grab transition-transform duration-200"
                      : "cursor-zoom-in transition-transform duration-200"
                }`}
              />
            </div>

            <div className="absolute bottom-4 left-1/2 z-20 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2 sm:bottom-6">
              {product.gallery?.length > 1 && (
                <div className="flex max-w-full gap-2 overflow-x-auto rounded-2xl border border-black/10 bg-white/50 p-2 shadow-lg shadow-black/5 backdrop-blur-xl">
                  {product.gallery.map((img: any, i: number) => (
                    <button
                      key={i}
                      onClick={(e) => {
                        e.stopPropagation();
                        changeImage(i);
                      }}
                      aria-label={`View image ${i + 1}`}
                      aria-current={image === i ? "true" : undefined}
                      className={`shrink-0 overflow-hidden rounded-xl border-2 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-lg hover:shadow-black/20 active:scale-[0.98] ${
                        image === i
                          ? "border-[#4f5c4d]"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={img.image_url}
                        alt=""
                        className="h-12 w-12 object-cover sm:h-14 sm:w-14"
                      />
                    </button>
                  ))}
                </div>
              )}
              <p className="rounded-full border border-black/10 bg-white/50 px-4 py-2 text-center text-[11px] text-black shadow-lg shadow-black/5 backdrop-blur-xl sm:text-xs">
                Click to zoom · Drag to explore · Scroll or +/- to adjust · Esc to close
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}