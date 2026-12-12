import type { MetadataRoute } from "next";
import { supabase } from "@/lib/supabase";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl().replace(/\/$/, "");

  // Fetch dresses from Supabase
  const { data: dresses, error } = await supabase
    .from("dresses")
    .select("id, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error("Sitemap error:", error.message);
    throw new Error("Unable to generate sitemap");
  }

  // Public static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      changeFrequency: "daily",
      priority: 1,
    },
  ];

  // Dynamic product pages
  const dressPages: MetadataRoute.Sitemap = (dresses ?? []).map(
    (dress) => ({
      url: `${baseUrl}/collections/${dress.id}`,

      lastModified: dress.created_at
        ? new Date(dress.created_at)
        : undefined,

      changeFrequency: "weekly",

      priority: 0.7,
    })
  );

  return [...staticPages, ...dressPages];
}