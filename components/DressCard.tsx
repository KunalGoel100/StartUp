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

        <div className="p-5">
          <div className="flex justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.15em] text-[#899083]">
                {dress.category || "Handmade Dresses"}
              </p>

              <h3 className="mt-2 text-sm font-medium text-black">
                {dress.title}
              </h3>

              {dress.description && (
                <p className="mt-2 line-clamp-2 text-sm text-[#777d73]">
                  {dress.description}
                </p>
              )}
            </div>

            <span className="whitespace-nowrap text-sm font-semibold text-[#2f3a2f]">
              ₹{dress.price}
            </span>
          </div>

          <div
            className="
              mt-4
              border-t
              border-black/5
              pt-3
              text-sm
              font-medium
              text-[#596356]
              transition-all
              duration-300
              group-hover:translate-x-1
            ">
          </div>
        </div>
      </Link>
      {actions && <div className="flex gap-2 px-5 pb-5">{actions}</div>}
    </CardFrame>
  );
}