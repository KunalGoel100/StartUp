"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import SiteHeader from "@/components/SiteHeader";
import ProductDetail from "@/components/ProductDetail";
import { supabase } from "@/lib/supabase";

export default function CollectionPage() {
  const params = useParams();
  const id = params.id as string;

  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (id) {
      loadDress();
    }
  }, [id]);

  async function loadDress() {
    setLoading(true);
    setNotFound(false);
    setLoadError(false);

    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    try {
      const { data: dress, error } = await supabase
        .from("dresses")
        .select(`
          *,
          dress_images (
            image_url,
            is_cover,
            display_order
          )
        `)
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      if (!dress) {
        setNotFound(true);
        return;
      }

      const { data: seller } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", dress.seller_id)
        .maybeSingle();

      setProduct({
        id: dress.id,
        sellerId: dress.seller_id,
        title: dress.title,
        subtitle: "Handcrafted by an independent creator",
        description: dress.description,
        category: dress.category || "Fashion",
        price: `₹${dress.price}`,
        leadTime: dress.lead_time || "Ready to ship",
        sizes:
          dress.sizes
            ?.split(",")
            .map((size: string) => size.trim()) || ["M"],
        material: dress.material || "Not specified",
        fit: "Regular Fit",
        care: "Hand Wash",
        story: dress.story || dress.description,
        maker: seller?.name || "Unknown Seller",
        city: seller?.city || "India",
        gallery:
          dress.dress_images
            ?.slice()
            .sort(
              (first: any, second: any) =>
                Number(Boolean(second.is_cover)) - Number(Boolean(first.is_cover)) ||
                Number(first.display_order || 0) - Number(second.display_order || 0)
            )
            .map((img: any) => ({
              image_url: img.image_url,
            })) || [],
      });
    } catch (error) {
      console.error("Could not load dress:", error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f8f7f3]">
        <SiteHeader />
        <div role="status" className="p-10 text-center">Loading dress...</div>
      </main>
    );
  }

  if (notFound || loadError || !product) {
    return (
      <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
        <SiteHeader />
        <section className="mx-auto max-w-xl px-5 py-20 text-center">
          <h1 className="text-2xl font-medium">
            {notFound ? "Dress not found" : "We couldn't load this dress"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#71786e]">
            {notFound
              ? "This dress may have been removed or the link may be incorrect."
              : "Please check your connection and try again."}
          </p>
          {loadError && (
            <button
              type="button"
              onClick={() => void loadDress()}
              className="mt-6 rounded-full border border-[#dfe3da] bg-white px-5 py-3 text-sm font-medium text-[#465043] transition hover:bg-[#f4f7f1]"
            >
              Try again
            </button>
          )}
          <Link
            href="/"
            className="mt-6 inline-flex rounded-full bg-[#2f3b31] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#3b493c]"
          >
            Back to all dresses
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
      <SiteHeader />
      <ProductDetail product={product} />
    </main>
  );
}