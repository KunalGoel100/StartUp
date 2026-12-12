import Link from "next/link";
import type { ReactNode } from "react";
import CardFrame from "@/components/CardFrame";
import CardImage from "@/components/CardImage";

type DressCardProps = {
  actions?: ReactNode;
  dress: {
    id: string;
    title: string;
    description?: string | null;
    price: number;
    category?: string | null;
    dress_images?: {
      image_url: string;
      is_cover?: boolean | null;
      fit_mode?: "cover" | "contain" | null;
    }[];
  };
};

export default function DressCard({ dress, actions }: DressCardProps) {
  const coverImage =
    dress.dress_images?.find((image) => image.is_cover) ||
    dress.dress_images?.[0];
  const image =
    coverImage?.image_url ||
    "https://placehold.co/600x800?text=No+Image";

  return (
    <CardFrame>
      <Link href={`/collections/${dress.id}`} className="block">
        <CardImage
          src={image}
          alt={dress.title}
          className={`aspect-[3/4] w-full bg-[#f4f1eb] ${
            coverImage?.fit_mode === "contain"
              ? "object-contain p-3"
              : "object-cover"
          }`}
        />

        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs uppercase tracking-[0.15em] text-[#899083]">
                {dress.category || "Handmade Dresses"}
              </p>

              <h3 className="mt-1.5 line-clamp-2 text-sm leading-5 font-medium text-black">
                {dress.title}
              </h3>

              {dress.description && (
                <p className="mt-1.5 line-clamp-2 text-xs leading-4 text-[#777d73]">
                  {dress.description}
                </p>
              )}
            </div>

            <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-[#2f3a2f]">
              ₹{dress.price}
            </span>
          </div>
        </div>
      </Link>
      {actions && <div className="flex gap-2 px-4 pb-4">{actions}</div>}
    </CardFrame>
  );
}