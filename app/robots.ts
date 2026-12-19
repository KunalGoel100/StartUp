import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/cart",
        "/dashboard",
        "/edit-dress/",
        "/login",
        "/orders",
        "/profile/edit",
        "/seller-orders",
        "/seller-verification",
        "/share-work",
        "/signup",
        "/wishlist",
      ],
    },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
