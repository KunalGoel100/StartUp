"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Pencil, Reply, SendHorizontal, ShieldAlert, X } from "lucide-react";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_MESSAGE,
  QUICK_REPLIES,
  type ChatMessage,
} from "@/lib/chat";
import { describeFindings, findPersonalInfo, stripImageMetadata } from "@/lib/chat-safety";

type PendingImage = { id: string; file: File; previewUrl: string };

const MAX_LENGTH = 2000;

type MessageComposerProps = {
  editingMessage: ChatMessage | null;
  replyingTo: { message: ChatMessage; authorName: string } | null;
  initialDraft?: string;
  showQuickReplies?: boolean;
  blockedNotice?: string | null;
  onSend: (body: string, files: File[], replyToId: string | null) => void;
  onSaveEdit: (body: string) => void;
  onCancelEdit: () => void;
  onCancelReply: () => void;
  onUnblock?: () => void;
  onTyping?: () => void;
};

export default function MessageComposer({
  editingMessage,
  replyingTo,
  initialDraft = "",
  showQuickReplies = false,
  blockedNotice = null,
  onSend,
  onSaveEdit,
  onCancelEdit,
  onCancelReply,
  onUnblock,
  onTyping,
}: MessageComposerProps) {
  const [text, setText] = useState(initialDraft);
  const [images, setImages] = useState<PendingImage[]>([]);
  const [error, setError] = useState("");
  const [safetyWarning, setSafetyWarning] = useState("");
  const [preparingImages, setPreparingImages] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftBeforeEdit = useRef("");

  // Switch the box into "edit" mode and back.
  useEffect(() => {
    if (editingMessage) {
      draftBeforeEdit.current = text;
      setText(editingMessage.body);
      setError("");
      setSafetyWarning("");
      focusAtEnd();
    } else {
      setText(draftBeforeEdit.current);
      draftBeforeEdit.current = "";
      setSafetyWarning("");
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingMessage?.id]);

  useEffect(() => {
    if (replyingTo) focusAtEnd();
  }, [replyingTo?.message.id]);

  useEffect(() => {
    setText(initialDraft);
  }, [initialDraft]);

  // Grow the text box with its content (up to ~5 lines).
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    el.style.overflowY = el.scrollHeight > 140 ? "auto" : "hidden";
  }, [text]);

  // Free preview memory when the box unmounts.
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
        setError("Only pictures can be attached.");
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES * 4) {
        setError(`“${file.name}” is too large.`);
        continue;
      }
      if (images.length + picked.length >= MAX_IMAGES_PER_MESSAGE) {
        setError(`You can attach up to ${MAX_IMAGES_PER_MESSAGE} pictures per message.`);
        break;
      }
      picked.push(file);
    }
    if (!picked.length) return;

    // Remove hidden location/camera details and shrink big photos.
    setPreparingImages(true);
    const cleaned = await Promise.all(picked.map((file) => stripImageMetadata(file)));
    setPreparingImages(false);

    const accepted: PendingImage[] = [];
    for (const file of cleaned) {
      if (file.size > MAX_IMAGE_BYTES) {
        setError(`“${file.name}” is larger than 5 MB.`);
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

  function submit() {
    const body = text.trim();
    setError("");

    const findings = findPersonalInfo(body);
    if (findings.length > 0) {
      setSafetyWarning(describeFindings(findings));
      return;
    }
    setSafetyWarning("");

    if (editingMessage) {
      if (!body) {
        setError("A message can't be empty. Use Delete to remove it.");
        return;
      }
      onSaveEdit(body);
      return;
    }
    if (!body && images.length === 0) return;
    onSend(body, images.map((image) => image.file), replyingTo?.message.id ?? null);
    setText("");
    setImages([]);
  }

  if (blockedNotice) {
    return (
      <div className="border-t border-black/5 bg-white/80 px-4 py-4 text-center text-sm text-[#6c736a]">
        {blockedNotice}{" "}
        {onUnblock && (
          <button type="button" onClick={onUnblock} className="font-medium text-[#2f3b31] underline underline-offset-4">
            Unblock
          </button>
        )}
      </div>
    );
  }

  const canSubmit =
    !preparingImages &&
    (editingMessage ? text.trim().length > 0 : text.trim().length > 0 || images.length > 0);
  const nearLimit = text.length > MAX_LENGTH - 200;

  return (
    <div className="border-t border-black/5 bg-white/80 px-3 pb-3 pt-2 backdrop-blur sm:px-4">
      {showQuickReplies && !editingMessage && !text && images.length === 0 && (
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Suggested messages">
          {QUICK_REPLIES.map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => {
                setText(reply);
                focusAtEnd();
              }}
              className="shrink-0 rounded-full border border-[#dfe3da] bg-white px-3 py-1.5 text-xs text-[#465043] transition hover:border-[#cfd6ca] hover:bg-[#f6f5f0]"
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {editingMessage && (
        <ContextBar
          icon={<Pencil size={15} className="shrink-0 text-[#a17a45]" />}
          title="Editing message"
          detail={editingMessage.body}
          tone="amber"
          onClose={onCancelEdit}
          closeLabel="Cancel editing"
        />
      )}

      {replyingTo && !editingMessage && (
        <ContextBar
          icon={<Reply size={15} className="shrink-0 text-[#4f6b52]" />}
          title={`Replying to ${replyingTo.authorName}`}
          detail={replyingTo.message.body || "📷 Photo"}
          tone="green"
          onClose={onCancelReply}
          closeLabel="Cancel reply"
        />
      )}

      {safetyWarning && (
        <div role="alert" className="mb-2 flex gap-3 rounded-xl border border-[#efd4cf] bg-[#fbf1ef] px-3 py-2.5 text-sm">
          <ShieldAlert size={17} className="mt-0.5 shrink-0 text-[#a3463d]" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-[#8a3b33]">This message looks like it contains {safetyWarning}.</p>
            <p className="mt-0.5 text-xs leading-5 text-[#9a5d55]">
              To keep everyone safe, contact details, addresses, outside links and payment details
              can’t be shared in chat. Your delivery address is shared with the maker securely
              when you place an order, and payment happens on Atelier Folk.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSafetyWarning("")}
            aria-label="Dismiss warning"
            className="self-start rounded-full p-1 text-[#9a5d55] hover:bg-black/5"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {images.length > 0 && !editingMessage && (
        <ul className="mb-2 flex gap-2 overflow-x-auto pb-1" aria-label="Pictures to send">
          {images.map((image) => (
            <li key={image.id} className="relative shrink-0">
              <img
                src={image.previewUrl}
                alt={image.file.name}
                className="h-20 w-20 rounded-xl object-cover ring-1 ring-black/5"
              />
              <button
                type="button"
                onClick={() => removeImage(image.id)}
                aria-label={`Remove ${image.file.name}`}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-[#2f3b31] p-1 text-white shadow"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {preparingImages && <p className="mb-2 px-1 text-xs text-[#71786e]">Preparing pictures…</p>}

      {error && (
        <p role="alert" className="mb-2 px-1 text-xs text-[#9a534d]">
          {error}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex items-end gap-2"
      >
        {!editingMessage && (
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
              aria-label="Attach pictures"
              title="Attach pictures (up to 4, 5 MB each). Location data is removed automatically."
              className="mb-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#596356] transition hover:bg-[#eef0ea] hover:text-[#2f3b31]"
            >
              <ImagePlus size={20} />
            </button>
          </>
        )}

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
              submit();
            }
            if (event.key === "Escape") {
              if (editingMessage) onCancelEdit();
              else if (replyingTo) onCancelReply();
            }
          }}
          placeholder={editingMessage ? "Edit your message" : "Write a message…"}
          aria-label={editingMessage ? "Edit your message" : "Write a message"}
          className="max-h-[140px] min-h-[44px] flex-1 resize-none rounded-[1.4rem] border border-[#dfe3da] bg-[#f8f7f3] px-4 py-2.5 text-[14.5px] leading-6 outline-none transition placeholder:text-[#959a94] focus:border-[#788171] focus:ring-4 focus:ring-[#788171]/10"
        />

        <button
          type="submit"
          disabled={!canSubmit}
          aria-label={editingMessage ? "Save changes" : "Send message"}
          className="mb-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2f3b31] text-white transition-all duration-200 hover:bg-[#3b493c] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#c3c8bf]"
        >
          {editingMessage ? <Check size={18} strokeWidth={2.4} /> : <SendHorizontal size={18} />}
        </button>
      </form>
      <p className="mt-1.5 flex justify-between gap-3 px-1 text-[11px] text-[#9a9f97]">
        <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
        {nearLimit && (
          <span className={text.length >= MAX_LENGTH ? "text-[#9a534d]" : ""}>
            {text.length}/{MAX_LENGTH}
          </span>
        )}
      </p>
    </div>
  );
}

function ContextBar({
  icon,
  title,
  detail,
  tone,
  onClose,
  closeLabel,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  tone: "amber" | "green";
  onClose: () => void;
  closeLabel: string;
}) {
  const styles =
    tone === "amber"
      ? { box: "border-[#c49a62] bg-[#faf6ef]", title: "text-[#7d5c30]", detail: "text-[#8b8172]" }
      : { box: "border-[#7f9a82] bg-[#f1f5ef]", title: "text-[#3f5a42]", detail: "text-[#6c786b]" };
  return (
    <div className={`mb-2 flex items-center gap-3 rounded-xl border-l-4 px-3 py-2 text-sm ${styles.box}`}>
      {icon}
      <div className="min-w-0 flex-1">
        <p className={`font-medium ${styles.title}`}>{title}</p>
        <p className={`truncate text-xs ${styles.detail}`}>{detail}</p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="rounded-full p-1 text-[#8b8172] hover:bg-black/5"
      >
        <X size={16} />
      </button>
    </div>
  );
}
