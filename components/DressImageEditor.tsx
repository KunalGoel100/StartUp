"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  GripVertical,
  RotateCcw,
  RotateCw,
  Star,
  Trash2,
} from "lucide-react";

export type DressImageFilter =
  | "original"
  | "warm"
  | "mono"
  | "vintage"
  | "soft";

export type DressImageSettings = {
  zoom: number;
  rotation: number;
  horizontal: number;
  vertical: number;
  filter: DressImageFilter;
};

export type DressImageDraft = {
  id: string;
  file: File;
  previewUrl: string;
  recordId?: string;
  recordUrl?: string;
  storagePath?: string;
  modified?: boolean;
  isCover: boolean;
  settings: DressImageSettings;
};

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 1000;

const FILTERS: Record<DressImageFilter, { label: string; value: string }> = {
  original: { label: "Original", value: "none" },
  warm: { label: "Warm", value: "sepia(0.18) saturate(1.15)" },
  mono: { label: "Mono", value: "grayscale(1)" },
  vintage: { label: "Vintage", value: "sepia(0.35) saturate(0.82) contrast(0.92)" },
  soft: { label: "Soft", value: "brightness(1.06) saturate(0.84)" },
};

function drawImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  settings: DressImageSettings,
  width: number,
  height: number
) {
  const rotation = ((settings.rotation % 360) + 360) % 360;
  const radians = (rotation * Math.PI) / 180;
  const rotatedWidth = rotation % 180 === 0 ? image.naturalWidth : image.naturalHeight;
  const rotatedHeight = rotation % 180 === 0 ? image.naturalHeight : image.naturalWidth;
  const scale =
    Math.max(width / rotatedWidth, height / rotatedHeight) * settings.zoom;
  const maxHorizontalOffset = Math.max(0, (rotatedWidth * scale - width) / 2);
  const maxVerticalOffset = Math.max(0, (rotatedHeight * scale - height) / 2);

  context.clearRect(0, 0, width, height);
  context.save();
  context.filter = FILTERS[settings.filter].value;
  context.translate(
    width / 2 + settings.horizontal * maxHorizontalOffset,
    height / 2 + settings.vertical * maxVerticalOffset
  );
  context.rotate(radians);
  context.scale(scale, scale);
  context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
  context.restore();
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This image couldn't be opened."));
    image.src = source;
  });
}

export function DressImageCanvas({
  draft,
  className,
  ariaLabel,
  onError,
}: {
  draft: DressImageDraft;
  className: string;
  ariaLabel?: string;
  onError?: (message: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    onError?.("");
    loadImage(draft.previewUrl)
      .then((image) => {
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");
        if (!active || !canvas || !context) return;

        drawImage(context, image, draft.settings, canvas.width, canvas.height);
      })
      .catch((error: unknown) => {
        if (active) {
          onError?.(
            error instanceof Error ? error.message : "This image couldn't be previewed."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [draft, onError]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      aria-label={ariaLabel}
      className={className}
    />
  );
}

export async function exportEditedDressImage(
  draft: DressImageDraft
): Promise<File> {
  const image = await loadImage(draft.previewUrl);
  const rotation = ((draft.settings.rotation % 360) + 360) % 360;
  const rotatedWidth =
    rotation % 180 === 0 ? image.naturalWidth : image.naturalHeight;
  const rotatedHeight =
    rotation % 180 === 0 ? image.naturalHeight : image.naturalWidth;
  const coverScale = Math.max(
    CANVAS_WIDTH / rotatedWidth,
    CANVAS_HEIGHT / rotatedHeight
  );
  const outputWidth = Math.max(
    1,
    Math.min(2000, Math.round(coverScale * draft.settings.zoom * rotatedWidth))
  );
  const canvas = document.createElement("canvas");
  canvas.width = outputWidth;
  canvas.height = Math.round((outputWidth * CANVAS_HEIGHT) / CANVAS_WIDTH);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image editing isn't available in this browser.");

  drawImage(context, image, draft.settings, canvas.width, canvas.height);

  const outputType =
    draft.file.type === "image/png" || draft.file.type === "image/webp"
      ? draft.file.type
      : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) =>
        result
          ? resolve(result)
          : reject(new Error("We couldn't process this image. Please try another.")),
      outputType,
      0.92
    );
  });
  const extension = outputType === "image/png" ? "png" : outputType === "image/webp" ? "webp" : "jpg";
  const baseName = draft.file.name.replace(/\.[^.]+$/, "");

  return new File([blob], `${baseName}-edited.${extension}`, {
    type: outputType,
    lastModified: Date.now(),
  });
}

type DressImageEditorProps = {
  images: DressImageDraft[];
  onChange: (images: DressImageDraft[]) => void;
};

export default function DressImageEditor({
  images,
  onChange,
}: DressImageEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const objectUrls = useRef(new Set<string>());
  const selectedImage = useMemo(
    () => images.find((image) => image.id === selectedId) || images[0],
    [images, selectedId]
  );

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
        settings: {
          zoom: 1,
          rotation: 0,
          horizontal: 0,
          vertical: 0,
          filter: "original" as const,
        },
      };
    });

    if (nextImages.length) {
      const shouldSetCover = !images.some((image) => image.isCover);
      if (shouldSetCover) nextImages[0].isCover = true;
      onChange([...images, ...nextImages]);
      setSelectedId(nextImages[0].id);
    }

    event.target.value = "";
  }

  function updateSelectedSettings(settings: Partial<DressImageSettings>) {
    if (!selectedImage) return;
    onChange(
      images.map((image) =>
        image.id === selectedImage.id
          ? {
              ...image,
              modified: true,
              settings: { ...image.settings, ...settings },
            }
          : image
      )
    );
  }

  function selectCover(id: string) {
    onChange(images.map((image) => ({ ...image, isCover: image.id === id })));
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

    if (selectedId === id) setSelectedId(remaining[0]?.id || null);
  }

  return (
    <section className="space-y-5 rounded-[1.5rem] border border-[#dfe3da] bg-[#f9f8f5] p-4 sm:rounded-[2rem] sm:p-6">
      <div>
        <p className="text-sm font-medium text-[#4d544d]">Dress photos</p>
        <p className="mt-1 text-xs leading-5 text-[#777d73]">
          Edit each photo, then choose which one leads your listing.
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
        <>
          <div className="flex gap-3 overflow-x-auto pb-2">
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
                className={`relative w-24 shrink-0 overflow-hidden rounded-xl border-2 bg-white ${
                  selectedImage?.id === image.id
                    ? "border-[#596f55]"
                    : "border-transparent"
                } ${draggingId === image.id ? "opacity-50" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(image.id)}
                  aria-label={`Edit image ${index + 1}`}
                  className="block w-full text-left"
                >
                  <img
                    src={image.previewUrl}
                    alt=""
                    className="h-24 w-full object-cover"
                  />
                </button>
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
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
                    className="cursor-grab touch-none rounded p-1 text-[#777d73] active:cursor-grabbing"
                  >
                    <GripVertical size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectCover(image.id)}
                    aria-label={
                      image.isCover
                        ? "Selected as dress card image"
                        : "Use as dress card image"
                    }
                    className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                      image.isCover ? "text-[#596f55]" : "text-[#777d73]"
                    }`}
                  >
                    <Star size={12} fill={image.isCover ? "currentColor" : "none"} />
                    {image.isCover ? "Cover" : "Use"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImage(image.id)}
                    aria-label={`Remove image ${index + 1}`}
                    className="rounded-full p-1 text-[#8b625c] transition hover:bg-[#fbf1ef]"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {selectedImage && (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
              <div className="min-w-0">
                <div className="mx-auto max-w-sm overflow-hidden rounded-2xl bg-[#e8e5de]">
                  <DressImageCanvas
                    draft={selectedImage}
                    ariaLabel="Edited image crop preview"
                    onError={setPreviewError}
                    className="block aspect-[4/5] w-full object-contain"
                  />
                </div>
                {previewError && (
                  <p role="alert" className="mt-2 text-xs text-[#9a534d]">
                    {previewError}
                  </p>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-[#596356]">
                    <label htmlFor="image-zoom">Zoom</label>
                    <span>{selectedImage.settings.zoom.toFixed(1)}×</span>
                  </div>
                  <input
                    id="image-zoom"
                    type="range"
                    min="1"
                    max="2.5"
                    step="0.05"
                    value={selectedImage.settings.zoom}
                    onChange={(event) =>
                      updateSelectedSettings({ zoom: Number(event.target.value) })
                    }
                    className="mt-2 w-full accent-[#596f55]"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedSettings({
                        rotation: (selectedImage.settings.rotation - 90 + 360) % 360,
                      })
                    }
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-[#dfe3da] bg-white px-3 py-2 text-sm font-medium text-[#465043] transition hover:bg-[#f4f7f1]"
                  >
                    <RotateCcw size={15} />
                    Rotate left
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedSettings({
                        rotation: (selectedImage.settings.rotation + 90) % 360,
                      })
                    }
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-[#dfe3da] bg-white px-3 py-2 text-sm font-medium text-[#465043] transition hover:bg-[#f4f7f1]"
                  >
                    <RotateCw size={15} />
                    Rotate right
                  </button>
                </div>

                <label className="block text-xs text-[#596356]">
                  Filter
                  <select
                    value={selectedImage.settings.filter}
                    onChange={(event) =>
                      updateSelectedSettings({
                        filter: event.target.value as DressImageFilter,
                      })
                    }
                    className="mt-2 w-full rounded-xl border border-[#dfe3da] bg-white px-3 py-2.5 text-sm text-[#2d312d] outline-none focus:border-[#788171]"
                  >
                    {Object.entries(FILTERS).map(([value, filter]) => (
                      <option key={value} value={value}>
                        {filter.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs text-[#596356]">
                      <label htmlFor="image-horizontal">Horizontal crop</label>
                      <span>{Math.round(selectedImage.settings.horizontal * 100)}%</span>
                    </div>
                    <input
                      id="image-horizontal"
                      type="range"
                      min="-1"
                      max="1"
                      step="0.05"
                      value={selectedImage.settings.horizontal}
                      onChange={(event) =>
                        updateSelectedSettings({
                          horizontal: Number(event.target.value),
                        })
                      }
                      className="mt-2 w-full accent-[#596f55]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-[#596356]">
                      <label htmlFor="image-vertical">Vertical crop</label>
                      <span>{Math.round(selectedImage.settings.vertical * 100)}%</span>
                    </div>
                    <input
                      id="image-vertical"
                      type="range"
                      min="-1"
                      max="1"
                      step="0.05"
                      value={selectedImage.settings.vertical}
                      onChange={(event) =>
                        updateSelectedSettings({
                          vertical: Number(event.target.value),
                        })
                      }
                      className="mt-2 w-full accent-[#596f55]"
                    />
                  </div>
                </div>

                <p className="text-[11px] leading-5 text-[#7b8178]">
                  The crop and filter preview will be applied to the uploaded image.
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
