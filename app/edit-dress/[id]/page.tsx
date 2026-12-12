"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { getDressCategories, type DressCategory } from "@/lib/categories";
import SiteHeader from "@/components/SiteHeader";
import DressImageEditor, { type DressImageDraft } from "@/components/DressImageEditor";

type DressImageRecord = {
  id: string | number;
  image_url: string;
  is_cover: boolean | null;
  display_order: number | null;
  fit_mode: "cover" | "contain" | null;
};

function getStoragePath(imageUrl: string) {
  const marker = "/storage/v1/object/public/dress-images/";
  const markerIndex = imageUrl.indexOf(marker);
  if (markerIndex < 0) return undefined;
  return decodeURIComponent(imageUrl.slice(markerIndex + marker.length));
}

export default function EditDressPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const ownedImageUrls = useRef(new Set<string>());

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [imageWarning, setImageWarning] = useState("");
  const [categories, setCategories] = useState<DressCategory[]>([]);
  const [categoriesError, setCategoriesError] = useState("");
  const [images, setImages] = useState<DressImageDraft[]>([]);
  const [originalImageIds, setOriginalImageIds] = useState<string[]>([]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [material, setMaterial] = useState("");
  const [sizes, setSizes] = useState("");
  const [leadTime, setLeadTime] = useState("");
  const [story, setStory] = useState("");

  useEffect(() => {
    if (id) void loadDress();
  }, [id]);

  useEffect(() => {
    let active = true;

    getDressCategories()
      .then((loadedCategories) => {
        if (active) setCategories(loadedCategories);
      })
      .catch((categoryLoadError: unknown) => {
        console.error(categoryLoadError);
        if (active) {
          setCategoriesError(
            "Categories couldn't be loaded. You can keep the current category or try again later."
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const activeUrls = new Set(images.map((image) => image.previewUrl));
    ownedImageUrls.current.forEach((url) => {
      if (!activeUrls.has(url)) {
        URL.revokeObjectURL(url);
        ownedImageUrls.current.delete(url);
      }
    });
  }, [images]);

  useEffect(
    () => () => {
      ownedImageUrls.current.forEach((url) => URL.revokeObjectURL(url));
      ownedImageUrls.current.clear();
    },
    []
  );

  async function loadDress() {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw new Error(userError.message);
      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: dress, error: dressError } = await supabase
        .from("dresses")
        .select("*")
        .eq("id", id)
        .eq("seller_id", user.id)
        .single();

      if (dressError) throw new Error(dressError.message);

      setTitle(dress.title || "");
      setDescription(dress.description || "");
      setPrice(dress.price?.toString() || "");
      setCategory(dress.category || "");
      setMaterial(dress.material || "");
      setSizes(dress.sizes || "");
      setLeadTime(dress.lead_time || "");
      setStory(dress.story || "");

      const { data: imageRecords, error: imagesError } = await supabase
        .from("dress_images")
        .select("id, image_url, is_cover, display_order, fit_mode")
        .eq("dress_id", id)
        .order("display_order", { ascending: true });

      if (imagesError) throw new Error(imagesError.message);

      const loadedImages: DressImageDraft[] = [];
      for (const [index, record] of ((imageRecords || []) as DressImageRecord[]).entries()) {
        const response = await fetch(record.image_url);
        if (!response.ok) {
          throw new Error(`Couldn't load dress photo ${index + 1} for editing.`);
        }

        const blob = await response.blob();
        const fileType = blob.type || "image/jpeg";
        const file = new File([blob], `dress-image-${record.id}`, {
          type: fileType,
        });
        const previewUrl = URL.createObjectURL(file);
        ownedImageUrls.current.add(previewUrl);
        loadedImages.push({
          id: String(record.id),
          recordId: String(record.id),
          recordUrl: record.image_url,
          storagePath: getStoragePath(record.image_url),
          file,
          previewUrl,
          isCover: Boolean(record.is_cover),
          fitMode: record.fit_mode === "contain" ? "contain" : "cover",
        });
      }

      if (loadedImages.length && !loadedImages.some((image) => image.isCover)) {
        loadedImages[0].isCover = true;
      }

      setImages(loadedImages);
      setOriginalImageIds(
        loadedImages.flatMap((image) => (image.recordId ? [image.recordId] : []))
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "We couldn't load this dress for editing."
      );
      setImages([]);
      setOriginalImageIds([]);
    } finally {
      setLoading(false);
    }
  }

  async function uploadImage(image: DressImageDraft) {
    const extension = image.file.name.split(".").pop() || "jpg";
    const storagePath = `${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("dress-images")
      .upload(storagePath, image.file);

    if (uploadError) throw new Error(uploadError.message);

    const { data } = supabase.storage
      .from("dress-images")
      .getPublicUrl(storagePath);

    return { imageUrl: data.publicUrl, storagePath };
  }

  async function removeStoredImage(storagePath?: string) {
    if (!storagePath) return;
    const { error: removeError } = await supabase.storage
      .from("dress-images")
      .remove([storagePath]);

    if (removeError) {
      setImageWarning(
        "The listing was updated, but an unused original image couldn't be removed from storage."
      );
    }
  }

  async function saveImages() {
    const currentRecordIds = new Set(
      images.flatMap((image) => (image.recordId ? [image.recordId] : []))
    );
    const deletedImages = originalImageIds.filter(
      (recordId) => !currentRecordIds.has(recordId)
    );

    for (const recordId of deletedImages) {
      const originalImage = await supabase
        .from("dress_images")
        .select("image_url")
        .eq("dress_id", id)
        .eq("id", recordId)
        .maybeSingle();

      if (originalImage.error) throw new Error(originalImage.error.message);

      const { error: deleteError } = await supabase
        .from("dress_images")
        .delete()
        .eq("dress_id", id)
        .eq("id", recordId);

      if (deleteError) throw new Error(deleteError.message);
      setOriginalImageIds((current) =>
        current.filter((currentId) => currentId !== recordId)
      );
      if (originalImage.data?.image_url) {
        await removeStoredImage(getStoragePath(originalImage.data.image_url));
      }
    }

    const { error: clearCoverError } = await supabase
      .from("dress_images")
      .update({ is_cover: false })
      .eq("dress_id", id);

    if (clearCoverError) throw new Error(clearCoverError.message);

    for (const [displayOrder, image] of images.entries()) {
      let imageUrl = image.recordUrl;
      let newStoragePath: string | undefined;

      if (!image.recordId) {
        const uploaded = await uploadImage(image);
        imageUrl = uploaded.imageUrl;
        newStoragePath = uploaded.storagePath;
      }

      if (image.recordId) {
        const { error: updateError } = await supabase
          .from("dress_images")
          .update({
            image_url: imageUrl,
            is_cover: image.isCover,
            display_order: displayOrder,
            fit_mode: image.fitMode,
          })
          .eq("dress_id", id)
          .eq("id", image.recordId);

        if (updateError) {
          if (newStoragePath) await removeStoredImage(newStoragePath);
          throw new Error(updateError.message);
        }
        setImages((current) =>
          current.map((currentImage) =>
            currentImage.id === image.id
              ? {
                  ...currentImage,
                  recordUrl: imageUrl,
                  storagePath: newStoragePath || image.storagePath,
                }
              : currentImage
          )
        );
      } else {
        const { data: insertedImage, error: insertError } = await supabase
          .from("dress_images")
          .insert({
            dress_id: id,
            image_url: imageUrl,
            is_cover: image.isCover,
            display_order: displayOrder,
            fit_mode: image.fitMode,
          })
          .select("id")
          .single();

        if (insertError) {
          if (newStoragePath) await removeStoredImage(newStoragePath);
          throw new Error(insertError.message);
        }
        const recordId = String(insertedImage.id);
        setImages((current) =>
          current.map((currentImage) =>
            currentImage.id === image.id
              ? {
                  ...currentImage,
                  recordId,
                  recordUrl: imageUrl,
                  storagePath: newStoragePath,
                }
              : currentImage
          )
        );
        setOriginalImageIds((current) => [...current, recordId]);
      }
    }
  }

  async function updateDress() {
    setSaving(true);
    setError("");
    setImageWarning("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw new Error(userError.message);
      if (!user) {
        router.replace("/login");
        return;
      }

      const { error: updateError } = await supabase
        .from("dresses")
        .update({
          title,
          description,
          price: Number(price),
          category,
          material,
          sizes,
          lead_time: leadTime,
          story,
        })
        .eq("id", id)
        .eq("seller_id", user.id);

      if (updateError) throw new Error(updateError.message);
      await saveImages();
      router.push("/profile");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "We couldn't save your changes. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <>
        <SiteHeader />
        <div className="p-10 text-center">Loading dress...</div>
      </>
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#f8f7f3]">
        <div className="mx-auto max-w-4xl px-4 py-7 sm:px-5 sm:py-12">
          <div className="rounded-[1.5rem] bg-white p-5 shadow-[0_20px_60px_rgba(42,49,39,0.06)] sm:rounded-[2rem] sm:p-8">
            <h1 className="text-3xl font-semibold sm:text-4xl">Edit Dress</h1>
            <p className="mt-2 text-[#6c736a]">
              Update your dress information and photos.
            </p>

            <div className="mt-8 space-y-5">
              <label className="block text-sm font-medium">
                Dress Title
                <input
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                />
              </label>

              <label className="block text-sm font-medium">
                Category
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  required
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                >
                  <option value="" disabled>
                    Select a category
                  </option>
                  {category &&
                    !categories.some((item) => item.name === category) && (
                      <option value={category}>{category} (current)</option>
                    )}
                  {categories.map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </select>
                {categoriesError && (
                  <span role="alert" className="mt-1 block text-xs text-[#9a534d]">
                    {categoriesError}
                  </span>
                )}
              </label>

              <label className="block text-sm font-medium">
                Price
                <input
                  type="number"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                />
              </label>

              <label className="block text-sm font-medium">
                Material
                <input
                  type="text"
                  value={material}
                  onChange={(event) => setMaterial(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                />
              </label>

              <label className="block text-sm font-medium">
                Sizes
                <input
                  type="text"
                  value={sizes}
                  onChange={(event) => setSizes(event.target.value)}
                  placeholder="XS,S,M,L,XL"
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                />
              </label>

              <label className="block text-sm font-medium">
                Lead Time
                <input
                  type="text"
                  value={leadTime}
                  onChange={(event) => setLeadTime(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                />
              </label>

              <label className="block text-sm font-medium">
                Description
                <textarea
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                />
              </label>

              <label className="block text-sm font-medium">
                Story
                <textarea
                  rows={5}
                  value={story}
                  onChange={(event) => setStory(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-[#dfe3da] px-4 py-3"
                />
              </label>

              <fieldset
                disabled={saving}
                aria-busy={saving}
                className="min-w-0 border-0 p-0 disabled:pointer-events-none disabled:opacity-60"
              >
                <DressImageEditor images={images} onChange={setImages} />
              </fieldset>

              {imageWarning && (
                <p role="status" className="text-sm text-[#9a6f42]">
                  {imageWarning}
                </p>
              )}
              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#e6c9c4] bg-[#fbf1ef] px-4 py-3 text-sm text-[#9a534d]"
                >
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={() => void updateDress()}
                disabled={saving}
                className="w-full rounded-full bg-[#2f3b31] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#263129] disabled:cursor-wait disabled:opacity-60"
              >
                {saving ? "Saving changes..." : "Save Dress"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
