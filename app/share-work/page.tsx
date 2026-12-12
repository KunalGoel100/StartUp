"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import DressImageEditor, { type DressImageDraft } from "@/components/DressImageEditor";
import { getDressCategories, type DressCategory } from "@/lib/categories";
import { supabase } from "@/lib/supabase";

const initialForm = {
  makerName: "",
  city: "",
  email: "",
  dressTitle: "",
  category: "",
  materials: "",
  sizes: "",
  price: "",
  leadTime: "",
  description: "",
  story: "",
};

export default function ShareWorkPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [form, setForm] = useState(initialForm);
  const [customSize, setCustomSize] = useState("");
  const [images, setImages] = useState<DressImageDraft[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [categories, setCategories] = useState<DressCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");

  useEffect(() => {
    let isMounted = true;

    getDressCategories()
      .then((loadedCategories) => {
        if (isMounted) setCategories(loadedCategories);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (isMounted) {
          setCategoriesError(
            "We couldn't load categories. Please try again later."
          );
        }
      })
      .finally(() => {
        if (isMounted) setCategoriesLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function checkUser() {
      try {
        const {
          data: { user: authenticatedUser },
          error,
        } = await supabase.auth.getUser();

        if (error) throw new Error(error.message);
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

        if (isMounted) setUser(authenticatedUser);
      } catch (checkError) {
        if (isMounted) {
          setAuthError(
            checkError instanceof Error
              ? checkError.message
              : "We couldn't verify your seller access. Please try again."
          );
        }
      } finally {
        if (isMounted) setAuthLoading(false);
      }
    }

    void checkUser();
    return () => {
      isMounted = false;
    };
  }, [router]);

  function addSize(value: string) {
    const size = value.trim();
    if (!size) return;

    setForm((current) => {
      const currentSizes = current.sizes
        .split(",")
        .map((currentSize) => currentSize.trim())
        .filter(Boolean);

      if (currentSizes.some((currentSize) => currentSize.toLowerCase() === size.toLowerCase())) {
        return current;
      }

      return { ...current, sizes: [...currentSizes, size].join(", ") };
    });
    setCustomSize("");
  }

  function removeSize(sizeToRemove: string) {
    setForm((current) => ({
      ...current,
      sizes: current.sizes
        .split(",")
        .map((size) => size.trim())
        .filter((size) => size && size !== sizeToRemove)
        .join(", "),
    }));
  }

  const handleInputChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  async function uploadImages(dressId: string) {
    for (const [displayOrder, image] of images.entries()) {
      const extension = image.file.name.split(".").pop() || "jpg";
      const filename = `${crypto.randomUUID()}.${extension}`;

      const { error } = await supabase.storage
        .from("dress-images")
        .upload(filename, image.file);

      if (error) throw new Error(error.message);

      const { data } = supabase.storage
        .from("dress-images")
        .getPublicUrl(filename);

      const { error: imageRecordError } = await supabase
        .from("dress_images")
        .insert({
          dress_id: dressId,
          image_url: data.publicUrl,
          is_cover: image.isCover,
          display_order: displayOrder,
          fit_mode: image.fitMode,
        });

      if (imageRecordError) throw new Error(imageRecordError.message);
    }
  }

  const handleSubmit = async (
    event: FormEvent
  ) => {
    event.preventDefault();
    setSubmitError("");
    setIsSubmitting(true);

    if (!user) {
      setSubmitError("Please sign in before publishing a dress.");
      setIsSubmitting(false);
      return;
    }

    let dressCreated = false;
    try {
      const { data, error } = await supabase
        .from("dresses")
        .insert({
          seller_id: user.id,
          title: form.dressTitle,
          description: form.description,
          price: Number(form.price.replace(/[^\d.]/g, "")),
          category: form.category,
          material: form.materials,
          sizes: form.sizes,
          lead_time: form.leadTime,
          story: form.story,
        })
        .select()
        .single();

      if (error) throw new Error(error.message);
      dressCreated = true;
      await uploadImages(data.id);

      setSubmitted(true);
      setForm(initialForm);
      setCustomSize("");
      setImages([]);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? dressCreated
            ? `The dress was created, but its images couldn't all be saved: ${error.message}`
            : error.message
          : "We couldn't publish this dress. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const coverImage = images.find((image) => image.isCover);

  if (authLoading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8f7f3] px-4 text-[#596356]">
        <div className="max-w-sm text-center">
          <p role={authError ? "alert" : "status"} className="text-sm leading-6">
            {authError || (authLoading ? "Checking your sign-in..." : "Please sign in to share your work.")}
          </p>
          {!authLoading && (
            <Link
              href="/login"
              className="mt-5 inline-flex rounded-full bg-[#2f3b31] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#202a23]"
            >
              Go to login
            </Link>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f8f7f3] text-[#252823]">
      <header className="border-b border-black/5 bg-[#f8f7f3]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4 lg:px-8">
          <Link href="/" className="text-xl font-semibold tracking-[-0.04em]">
            Atelier Folk
          </Link>
          <Link
            href="/"
            className="rounded-full border border-[#dfe3da] bg-white px-4 py-2 text-sm font-medium text-[#2f3b31]"
          >
            Back to home
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-5 sm:py-12 lg:px-8">
        <div className="mb-6 sm:mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            Share your work
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.05em] sm:text-5xl">
            Apply to feature your next dress.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#666d65]">
            Tell us about your design, add your collection details, and upload inspiration images.
          </p>
          {user && (
            <p className="mt-4 text-sm text-[#666d65]">
              Logged in as: <strong>{user.email}</strong>
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-6 rounded-[1.5rem] border border-black/5 bg-white p-5 shadow-[0_24px_70px_rgba(42,49,39,0.05)] sm:rounded-[2rem] sm:p-8">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#4d544d]">
                Maker name
                <input
                  type="text"
                  name="makerName"
                  value={form.makerName}
                  onChange={handleInputChange}
                  placeholder="Aisha Verma"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
                />
              </label>

              <label className="block text-sm font-medium text-[#4d544d]">
                City
                <input
                  type="text"
                  name="city"
                  value={form.city}
                  onChange={handleInputChange}
                  placeholder="Mumbai"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
                />
              </label>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#4d544d]">
                Email
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleInputChange}
                  placeholder="hello@atelierfolk.com"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
                />
              </label>

              <label className="block text-sm font-medium text-[#4d544d]">
                Dress title
                <input
                  type="text"
                  name="dressTitle"
                  value={form.dressTitle}
                  onChange={handleInputChange}
                  placeholder="The Linen Study"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
                />
              </label>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#4d544d]">
                Category
                <select
                  name="category"
                  value={form.category}
                  required
                  disabled={categoriesLoading || categories.length === 0}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      category: event.target.value,
                    }))
                  }
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
                >
                  <option value="" disabled>
                    {categoriesLoading
                      ? "Loading categories..."
                      : "Select a category"}
                  </option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.name}>
                      {category.name}
                    </option>
                  ))}
                </select>
                {categoriesError && (
                  <span role="alert" className="mt-1 block text-xs text-[#9a534d]">
                    {categoriesError}
                  </span>
                )}
              </label>

              <label className="block text-sm font-medium text-[#4d544d]">
                Price
                <input
                  type="text"
                  name="price"
                  value={form.price}
                  onChange={handleInputChange}
                  placeholder="₹4,800"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
                />
              </label>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#4d544d]">
                Materials
                <input
                  type="text"
                  name="materials"
                  value={form.materials}
                  onChange={handleInputChange}
                  placeholder="100% pre-washed linen"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
                />
              </label>

              <div className="block text-sm font-medium text-[#4d544d]">
                Sizes
                <select
                  value=""
                  onChange={(event) => addSize(event.target.value)}
                  aria-label="Choose a standard size"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10"
                >
                  <option value="">Choose a standard size</option>
                  {["XS", "S", "M", "L", "XL", "XXL", "Free Size"].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={customSize}
                    onChange={(event) => setCustomSize(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addSize(customSize);
                      }
                    }}
                    placeholder="Or enter a custom size"
                    aria-label="Enter a custom size"
                    className="min-w-0 flex-1 rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196] focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10"
                  />
                  <button
                    type="button"
                    onClick={() => addSize(customSize)}
                    disabled={!customSize.trim()}
                    className="shrink-0 rounded-full border border-[#dfe3da] px-4 py-2 text-sm font-medium text-[#465043] transition hover:bg-[#f4f7f1] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>

                {form.sizes && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {form.sizes.split(",").map((size) => size.trim()).filter(Boolean).map((size) => (
                      <span
                        key={size}
                        className="inline-flex items-center gap-2 rounded-full bg-[#eef0ea] px-3 py-1.5 text-xs font-medium text-[#465043]"
                      >
                        {size}
                        <button
                          type="button"
                          onClick={() => removeSize(size)}
                          aria-label={`Remove size ${size}`}
                          className="text-[#788171] transition hover:text-[#9a534d]"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <label className="block text-sm font-medium text-[#4d544d]">
              Lead time
              <input
                type="text"
                name="leadTime"
                value={form.leadTime}
                onChange={handleInputChange}
                placeholder="Made to order in 10–14 days"
                className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
              />
            </label>

            <label className="block text-sm font-medium text-[#4d544d]">
              Description
              <textarea
                name="description"
                value={form.description}
                onChange={handleInputChange}
                rows={4}
                placeholder="Describe the dress, silhouette, feel, and who it is for."
                className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
              />
            </label>

            <label className="block text-sm font-medium text-[#4d544d]">
              Story behind the piece
              <textarea
                name="story"
                value={form.story}
                onChange={handleInputChange}
                rows={4}
                placeholder="Share the inspiration, process, and what makes this design special."
                className="mt-2 w-full rounded-2xl border border-[#dfe3da] bg-[#f9f8f5] px-4 py-3 text-sm text-[#2d312d] outline-none placeholder:text-[#9aa196]"
              />
            </label>

            <DressImageEditor images={images} onChange={setImages} />

            {submitError && (
              <p
                role="alert"
                className="rounded-xl border border-[#e6c9c4] bg-[#fbf1ef] px-4 py-3 text-sm text-[#9a534d]"
              >
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-full bg-[#2f3b31] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#202a23] disabled:cursor-wait disabled:opacity-60"
            >
              {isSubmitting ? "Publishing dress..." : "Publish Dress"}
            </button>
          </div>

          <aside className="space-y-6">
            <div className="rounded-[2rem] bg-[#eef0ea] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">Application checklist</p>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-[#5f675d]">
                <li>• Add a clear dress title and material notes.</li>
                <li>• Share your inspiration or story behind the design.</li>
                <li>• Upload at least 3 photos in natural light.</li>
                <li>• Include sizing and timeline details for buyers.</li>
              </ul>
            </div>

            <div className="rounded-[2rem] border border-[#dfe3da] bg-white p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">Preview</p>
              <div className="mt-4 overflow-hidden rounded-[1.75rem] bg-white shadow-[0_18px_55px_rgba(42,49,39,0.06)]">
                {coverImage?.previewUrl ? (
                  <img
                    src={coverImage.previewUrl}
                    alt="Cover photo preview"
                    className={`h-[min(90vw,420px)] w-full bg-[#f4f1eb] sm:h-[320px] md:h-[300px] lg:h-[280px] xl:h-[240px] ${
                      coverImage.fitMode === "contain"
                        ? "object-contain p-3"
                        : "object-cover"
                    }`}
                  />
                ) : (
                  <div className="h-[min(90vw,420px)] w-full bg-[linear-gradient(145deg,#d8c0ab,#efe6df)] sm:h-[320px] md:h-[300px] lg:h-[280px] xl:h-[240px]" />
                )}
                <div className="p-5">
                  <p className="text-xs uppercase tracking-[0.15em] text-[#899083]">
                    {form.category || "Collection category"}
                  </p>
                  <h3 className="text-xl font-medium tracking-[-0.03em]">
                    {form.dressTitle || "Your dress title"}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-sm text-[#777d73]">
                    {form.description || "Add a short description about your dress and its feel."}
                  </p>
                  <p className="mt-4 text-sm font-semibold text-[#2f3b31]">
                    {form.price || "₹0"}
                  </p>
                  <div className="mt-4 border-t border-black/5 pt-3 text-sm font-medium text-[#596356]">
                    View dress details →
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </form>

        {submitted && (
          <div className="mt-8 rounded-[1.5rem] border border-[#d8e3d5] bg-[#edf6ea] px-5 py-4 text-sm text-[#2f5035]">
            Your dress has been published successfully and is now visible on the marketplace.
          </div>
        )}
      </section>
    </main>
  );
}
