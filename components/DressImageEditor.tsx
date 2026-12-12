"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Star, Trash2 } from "lucide-react";

export type DressImageFitMode = "cover" | "contain";

export type DressImageDraft = {
  id: string;
  file: File;
  previewUrl: string;
  recordId?: string;
  recordUrl?: string;
  storagePath?: string;
  isCover: boolean;
  fitMode: DressImageFitMode;
};

type DressImageEditorProps = {
  images: DressImageDraft[];
  onChange: (images: DressImageDraft[]) => void;
};

export default function DressImageEditor({
  images,
  onChange,
}: DressImageEditorProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const objectUrls = useRef(new Set<string>());

  useEffect(() => {
    const currentUrls = new Set(images.map((image) => image.previewUrl));
    objectUrls.current.forEach((url) => {
      if (!currentUrls.has(url)) {
        URL.revokeObjectURL(url);
        objectUrls.current.delete(url);
      }
    });
  }, [images]);

  useEffect(
    () => () => {
      objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrls.current.clear();
    },
    []
  );

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files || []);
    const nextImages = selectedFiles.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      objectUrls.current.add(previewUrl);
      return {
        id: crypto.randomUUID(),
        file,
        previewUrl,
        isCover: false,
        fitMode: "cover" as const,
      };
    });

    if (nextImages.length) {
      if (!images.some((image) => image.isCover)) nextImages[0].isCover = true;
      onChange([...images, ...nextImages]);
    }

    event.target.value = "";
  }

  function selectCover(id: string) {
    onChange(images.map((image) => ({ ...image, isCover: image.id === id })));
  }

  function setFitMode(id: string, fitMode: DressImageFitMode) {
    onChange(
      images.map((image) => (image.id === id ? { ...image, fitMode } : image))
    );
  }

  function reorderImages(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    const reordered = [...images];
    const sourceIndex = reordered.findIndex((image) => image.id === sourceId);
    const targetIndex = reordered.findIndex((image) => image.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const [image] = reordered.splice(sourceIndex, 1);
    reordered.splice(targetIndex, 0, image);
    onChange(reordered);
  }

  function moveImage(id: string, direction: -1 | 1) {
    const sourceIndex = images.findIndex((image) => image.id === id);
    const targetIndex = sourceIndex + direction;
    if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= images.length) return;

    const reordered = [...images];
    const [image] = reordered.splice(sourceIndex, 1);
    reordered.splice(targetIndex, 0, image);
    onChange(reordered);
  }

  function removeImage(id: string) {
    const removed = images.find((image) => image.id === id);
    let remaining = images.filter((image) => image.id !== id);
    if (removed?.isCover && remaining.length) {
      remaining = remaining.map((image, index) => ({
        ...image,
        isCover: index === 0,
      }));
    }
    onChange(remaining);
  }

  return (
    <section className="space-y-5 rounded-[1.5rem] border border-[#dfe3da] bg-[#f9f8f5] p-4 sm:rounded-[2rem] sm:p-6">
      <div>
        <p className="text-sm font-medium text-[#4d544d]">Dress photos</p>
        <p className="mt-1 text-xs leading-5 text-[#777d73]">
          Drag photos to arrange them, or use the arrows. Choose one as your
          cover photo. Full image keeps the whole photo with padding; fill frame
          crops to fill the card.
        </p>
      </div>

      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#ccd3c7] bg-white px-4 py-6 text-center transition hover:bg-[#f4f7f1]">
        <span className="rounded-full bg-[#eef0ea] px-4 py-2 text-sm font-medium text-[#2f3b31]">
          Add dress images
        </span>
        <span className="text-xs text-[#656d64]">Choose one or more photos</span>
        <input
          type="file"
          multiple
          accept="image/*"
          onChange={addFiles}
          className="sr-only"
        />
      </label>

      {images.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => (
            <div
              key={image.id}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                event.preventDefault();
                const sourceId = event.dataTransfer.getData("text/plain");
                if (sourceId) reorderImages(sourceId, image.id);
                setDraggingId(null);
              }}
              className={`overflow-hidden rounded-2xl border bg-white ${
                image.isCover ? "border-[#596f55]" : "border-[#e5e7e1]"
              } ${draggingId === image.id ? "opacity-50" : ""}`}
            >
              <img
                src={image.previewUrl}
                alt={`Dress photo ${index + 1}${image.isCover ? ", cover photo" : ""}`}
                className={`aspect-[4/5] w-full bg-[#f4f1eb] ${
                  image.fitMode === "contain" ? "object-contain p-2" : "object-cover"
                }`}
              />
              <div className="flex items-center justify-between gap-2 p-3">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      setDraggingId(image.id);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", image.id);
                    }}
                    onDragEnd={() => setDraggingId(null)}
                    aria-label={`Drag to reorder image ${index + 1}`}
                    title="Drag to arrange"
                    className="cursor-grab touch-none rounded-lg p-2 text-[#777d73] hover:bg-[#f4f7f1] active:cursor-grabbing"
                  >
                    <GripVertical size={16} />
                  </button>
                  <span className="truncate text-xs font-medium text-[#596356]">
                    Photo {index + 1}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveImage(image.id, -1)}
                    disabled={index === 0}
                    aria-label={`Move photo ${index + 1} earlier`}
                    title="Move earlier"
                    className="rounded-lg p-2 text-[#596356] hover:bg-[#f4f7f1] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveImage(image.id, 1)}
                    disabled={index === images.length - 1}
                    aria-label={`Move photo ${index + 1} later`}
                    title="Move later"
                    className="rounded-lg p-2 text-[#596356] hover:bg-[#f4f7f1] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectCover(image.id)}
                    aria-pressed={image.isCover}
                    aria-label={
                      image.isCover
                        ? "Selected as cover photo"
                        : `Select photo ${index + 1} as cover`
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition ${
                      image.isCover
                        ? "bg-[#eef0ea] text-[#465d42]"
                        : "border border-[#dfe3da] text-[#777d73] hover:bg-[#f4f7f1]"
                    }`}
                  >
                    <Star size={13} fill={image.isCover ? "currentColor" : "none"} />
                    {image.isCover ? "Cover" : "Set cover"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImage(image.id)}
                    aria-label={`Remove photo ${index + 1}`}
                    title="Remove photo"
                    className="rounded-lg p-2 text-[#8b625c] transition hover:bg-[#fbf1ef]"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[#f0f0eb] p-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFitMode(image.id, "contain")}
                  aria-pressed={image.fitMode === "contain"}
                  className={`rounded-xl px-2 py-2 text-xs font-medium transition ${
                    image.fitMode === "contain"
                      ? "bg-[#eef0ea] text-[#465d42]"
                      : "text-[#777d73] hover:bg-[#f8f7f3]"
                  }`}
                >
                  Full image
                </button>
                <button
                  type="button"
                  onClick={() => setFitMode(image.id, "cover")}
                  aria-pressed={image.fitMode === "cover"}
                  className={`rounded-xl px-2 py-2 text-xs font-medium transition ${
                    image.fitMode === "cover"
                      ? "bg-[#eef0ea] text-[#465d42]"
                      : "text-[#777d73] hover:bg-[#f8f7f3]"
                  }`}
                >
                  Fill frame
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
