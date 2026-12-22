"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import SiteHeader from "@/components/SiteHeader";

export default function AddDress() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [accessLoading, setAccessLoading] = useState(true);
  const [accessError, setAccessError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [images, setImages] = useState<File[]>([]);

  useEffect(() => {
    void getUser();
  }, []);

  async function getUser() {
    try {
      const authenticatedUser = await getCurrentUser();
      if (!authenticatedUser) {
        router.replace("/login");
        return;
      }

      const { data: sellerApplication, error: applicationError } =
        await supabase
          .from("seller_applications")
          .select("status")
          .eq("user_id", authenticatedUser.id)
          .maybeSingle();

      if (applicationError) throw new Error(applicationError.message);
      if (sellerApplication?.status !== "approved") {
        router.replace("/seller-verification");
        return;
      }

      setUser(authenticatedUser);
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : "We couldn't verify your seller access."
      );
    } finally {
      setAccessLoading(false);
    }
  }

  async function uploadImages(dressId: string) {
    for (const image of images) {
      const filename = `${Date.now()}-${image.name}`;

      const { error } = await supabase.storage
        .from("dress-images")
        .upload(filename, image);

      if (error) {
        console.error(error);
        continue;
      }

      const { data } = supabase.storage
        .from("dress-images")
        .getPublicUrl(filename);

      await supabase.from("dress_images").insert({
        dress_id: dressId,
        image_url: data.publicUrl,
      });
    }
  }
  async function saveDress() {
    if (!user) {
      alert("Please login first");
      return;
    }

    const { data, error } = await supabase
      .from("dresses")
      .insert({
        seller_id: user.id,
        title,
        description,
        price: Number(price),
      })
      .select()
      .single();

    if (error) {
      console.error(error);
      alert(error.message);
      return;
    }

    await uploadImages(data.id);

    alert("Dress Added Successfully");
  }

  if (accessLoading || !user) {
    return (
      <>
        <SiteHeader />
        <main className="flex min-h-[60vh] items-center justify-center bg-ivory px-4 text-center text-sm text-muted-ink">
          {accessError || "Checking your seller access..."}
        </main>
      </>
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-ivory px-4 py-8 text-charcoal sm:px-5 sm:py-12">
        <section className="mx-auto max-w-2xl">
          <div className="mb-6 sm:mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
              Your collection
            </p>
            <h1 className="mt-2 text-3xl font-medium tracking-[-0.05em] sm:text-4xl">
              Add a dress
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-ink">
              Share the details and images of your handmade piece.
            </p>
            {user?.email && (
              <p className="mt-3 break-all text-xs text-[#8b9088]">
                Signed in as {user.email}
              </p>
            )}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              saveDress();
            }}
            className="space-y-5 rounded-[1.5rem] border border-black/5 bg-white p-5 shadow-[0_20px_60px_rgba(42,49,39,0.06)] sm:rounded-[2rem] sm:p-8"
          >
            <label className="block text-sm font-medium text-charcoal">
              Dress title
              <input
                type="text"
                placeholder="The Linen Study"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-2 w-full min-w-0 rounded-xl border border-warm bg-ivory px-4 py-3 text-sm outline-none transition focus:border-terracotta focus:ring-4 focus:ring-terracotta/15"
              />
            </label>

            <label className="block text-sm font-medium text-charcoal">
              Description
              <textarea
                placeholder="Describe the dress, silhouette, and feel."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                className="mt-2 w-full min-w-0 resize-y rounded-xl border border-warm bg-ivory px-4 py-3 text-sm leading-6 outline-none transition focus:border-terracotta focus:ring-4 focus:ring-terracotta/15"
              />
            </label>

            <label className="block text-sm font-medium text-charcoal">
              Price
              <input
                type="number"
                min="0"
                placeholder="4800"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-2 w-full min-w-0 rounded-xl border border-warm bg-ivory px-4 py-3 text-sm outline-none transition focus:border-terracotta focus:ring-4 focus:ring-terracotta/15"
              />
            </label>

            <label className="block text-sm font-medium text-charcoal">
              Dress images
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => setImages(Array.from(e.target.files || []))}
                className="mt-2 block w-full min-w-0 rounded-xl border border-warm bg-ivory p-3 text-sm text-muted-ink file:mr-3 file:rounded-full file:border-0 file:bg-white file:px-4 file:py-2 file:text-sm file:font-medium file:text-charcoal"
              />
            </label>

            <button
              type="submit"
              className="w-full rounded-full bg-terracotta px-5 py-3 text-sm font-medium text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-terracotta-dark hover:shadow-lg hover:shadow-terracotta/20 active:scale-[0.98]"
            >
              Save dress
            </button>
          </form>
        </section>
      </main>
    </>
  );
}