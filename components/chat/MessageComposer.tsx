"use client";

import { useEffect, useRef, useState } from "react";
import { ImageIcon, ShieldAlert, X } from "lucide-react";
import { MAX_IMAGE_BYTES, MAX_IMAGES_PER_MESSAGE, type ChatMessage } from "@/lib/chat";
import { describeFindings, findPersonalInfo, stripImageMetadata } from "@/lib/chat-safety";

type PendingImage = { id: string; file: File; previewUrl: string };

export type SendResult = { ok: true } | { ok: false; safety?: string; message: string };

const MAX_LENGTH = 2000;

type MessageComposerProps = {
  editingMessage: ChatMessage | null;
  replyingTo: { message: ChatMessage; authorName: string } | null;
  blockedNotice?: string | null;
  onSend: (body: string, files: File[], replyToId: string | null) => Promise<SendResult>;
  onSaveEdit: (body: string) => Promise<SendResult>;
  onCancelEdit: () => void;
  onCancelReply: () => void;
  onUnblock?: () => void;
  onTyping?: () => void;
};

export default function MessageComposer({
  editingMessage,
  replyingTo,
  blockedNotice = null,
  onSend,
  onSaveEdit,
  onCancelEdit,
  onCancelReply,
  onUnblock,
  onTyping,
}: MessageComposerProps) {
  const [text, setText] = useState("");
  const [images, setImages] = useState<PendingImage[]>([]);
  const [error, setError] = useState("");
  const [safetyWarning, setSafetyWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftBeforeEdit = useRef("");

  // Switch the box into "edit" mode and back.
  useEffect(() => {
    if (editingMessage) {
      draftBeforeEdit.current = text;
      setText(editingMessage.body);
      focusAtEnd();
    } else {
      setText(draftBeforeEdit.current);
      draftBeforeEdit.current = "";
    }
    setError("");
    setSafetyWarning("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingMessage?.id]);

  useEffect(() => {
    if (replyingTo) focusAtEnd();
  }, [replyingTo?.message.id]);

  // Grow the text box with its content (up to ~5 lines).
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    el.style.overflowY = el.scrollHeight > 120 ? "auto" : "hidden";
  }, [text]);

  const imagesRef = useRef(images);
  imagesRef.current = images;
  useEffect(() => () => imagesRef.current.forEach((image) => URL.revokeObjectURL(image.previewUrl)), []);

  function focusAtEnd() {
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    });
  }

  async function addFiles(fileList: FileList | null) {
    if (!fileList) return;
    setError("");
    const picked: File[] = [];
    for (const file of Array.from(fileList)) {
      if (!file.type.startsWith("image/")) {
        setError("Only pictures can be sent.");
        continue;
      }
      if (images.length + picked.length >= MAX_IMAGES_PER_MESSAGE) {
        setError(`You can send up to ${MAX_IMAGES_PER_MESSAGE} pictures at once.`);
        break;
      }
      picked.push(file);
    }
    if (!picked.length) return;

    // Remove hidden location/camera details and shrink big photos.
    setBusy(true);
    const cleaned = await Promise.all(picked.map((file) => stripImageMetadata(file)));
    setBusy(false);

    const accepted: PendingImage[] = [];
    for (const file of cleaned) {
      if (file.size > MAX_IMAGE_BYTES) {
        setError("That picture is larger than 5 MB.");
        continue;
      }
      accepted.push({ id: crypto.randomUUID(), file, previewUrl: URL.createObjectURL(file) });
    }
    setImages((current) => [...current, ...accepted]);
  }

  function removeImage(id: string) {
    setImages((current) => {
      const image = current.find((item) => item.id === id);
      if (image) URL.revokeObjectURL(image.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  }

  async function submit() {
    if (busy) return;
    const body = text.trim();
    setError("");

    const findings = findPersonalInfo(body);
    if (findings.length > 0) {
      setSafetyWarning(describeFindings(findings));
      return;
    }
    setSafetyWarning("");

    if (editingMessage) {
      if (!body) return;
      setBusy(true);
      const result = await onSaveEdit(body);
      setBusy(false);
      if (!result.ok) showFailure(result);
      return;
    }

    if (!body && images.length === 0) return;
    const files = images.map((image) => image.file);
    const sentImages = images;
    // Clear right away (Instagram-style); restore if sending fails.
    setText("");
    setImages([]);
    const result = await onSend(body, files, replyingTo?.message.id ?? null);
    if (result.ok) {
      sentImages.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    } else {
      setText(body);
      setImages(sentImages);
      showFailure(result);
    }
  }

  function showFailure(result: Extract<SendResult, { ok: false }>) {
    if (result.safety) setSafetyWarning(result.safety);
    else setError(result.message);
  }

  if (blockedNotice) {
    return (
      <div className="border-t border-warm px-4 py-4 text-center text-sm text-muted-ink">
        {blockedNotice}{" "}
        {onUnblock && (
          <button type="button" onClick={onUnblock} className="font-semibold text-terracotta hover:text-terracotta-dark">
            Unblock
          </button>
        )}
      </div>
    );
  }

  const hasContent = text.trim().length > 0 || (!editingMessage && images.length > 0);

  return (
    <div className="px-4 pb-4 pt-2">
      {(editingMessage || replyingTo) && (
        <div className="mb-2 flex items-center gap-3 px-1 text-[13px]">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-charcoal">
              {editingMessage ? "Editing message" : `Replying to ${replyingTo!.authorName === "You" ? "yourself" : replyingTo!.authorName}`}
            </p>
            <p className="truncate text-muted-ink">
              {editingMessage ? editingMessage.body : replyingTo!.message.body || "Photo"}
            </p>
          </div>
          <button
            type="button"
            onClick={editingMessage ? onCancelEdit : onCancelReply}
            aria-label={editingMessage ? "Cancel editing" : "Cancel reply"}
            className="rounded-full p-1 text-muted-ink hover:text-charcoal"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {safetyWarning && (
        <div role="alert" className="mb-2 flex gap-3 rounded-2xl bg-[#fff1f2] px-3.5 py-3 text-sm">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-terracotta" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[#b4232f]">This message looks like it contains {safetyWarning}.</p>
            <p className="mt-0.5 text-xs leading-5 text-[#9f3a43]">
              For everyone’s safety, phone numbers, addresses, outside links and payment details can’t be
              shared in chat. Your address is shared with the maker securely when you place an order, and
              payment happens on Atelier Folk.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSafetyWarning("")}
            aria-label="Dismiss warning"
            className="self-start rounded-full p-0.5 text-[#9f3a43] hover:bg-black/5"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-2 px-2 text-xs text-terracotta">
          {error}
        </p>
      )}

      <div className="rounded-[22px] border border-[#dbdbdb] px-2 py-1">
        {images.length > 0 && !editingMessage && (
          <ul className="flex gap-2 overflow-x-auto px-1.5 pb-1 pt-2" aria-label="Pictures to send">
            {images.map((image) => (
              <li key={image.id} className="relative shrink-0">
                <img src={image.previewUrl} alt="" className="h-16 w-16 rounded-xl object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  aria-label="Remove picture"
                  className="absolute -right-1.5 -top-1.5 rounded-full bg-[#262626] p-0.5 text-white"
                >
                  <X size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="flex items-end gap-1"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            maxLength={MAX_LENGTH}
            onChange={(event) => {
              setText(event.target.value);
              if (safetyWarning) setSafetyWarning("");
              onTyping?.();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submit();
              }
              if (event.key === "Escape") {
                if (editingMessage) onCancelEdit();
                else if (replyingTo) onCancelReply();
              }
            }}
            placeholder={editingMessage ? "Edit message…" : "Message…"}
            aria-label={editingMessage ? "Edit message" : "Message"}
            className="max-h-[120px] min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2 text-[15px] leading-6 text-charcoal outline-none placeholder:text-muted-ink"
          />

          {hasContent ? (
            <button
              type="submit"
              disabled={busy}
              className="mb-1 px-3 py-1.5 text-sm font-semibold text-terracotta transition hover:text-terracotta-dark disabled:opacity-50"
            >
              {editingMessage ? "Save" : "Send"}
            </button>
          ) : (
            !editingMessage && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    void addFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                  aria-label="Send pictures"
                  title="Send pictures (up to 4). Location data is removed automatically."
                  className="mb-1 rounded-full p-2 text-charcoal transition hover:text-muted-ink disabled:opacity-50"
                >
                  <ImageIcon size={22} strokeWidth={1.8} />
                </button>
              </>
            )
          )}
        </form>
      </div>
      {text.length > MAX_LENGTH - 200 && (
        <p className={`mt-1 px-3 text-right text-[11px] ${text.length >= MAX_LENGTH ? "text-terracotta" : "text-muted-ink"}`}>
          {text.length}/{MAX_LENGTH}
        </p>
      )}
    </div>
  );
}
