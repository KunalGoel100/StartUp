"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCheck,
  Clock,
  Copy,
  MoreHorizontal,
  Pencil,
  Reply,
  Trash2,
} from "lucide-react";
import { formatTime, type ChatAttachment, type ChatMessage } from "@/lib/chat";

type MessageBubbleProps = {
  message: ChatMessage;
  isMine: boolean;
  canEdit: boolean;
  isBeingEdited: boolean;
  quoted: { authorName: string; text: string } | null;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenImage: (attachment: ChatAttachment) => void;
  onJumpToQuoted?: () => void;
};

export default function MessageBubble({
  message,
  isMine,
  canEdit,
  isBeingEdited,
  quoted,
  onReply,
  onEdit,
  onDelete,
  onOpenImage,
  onJumpToQuoted,
}: MessageBubbleProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isDeleted = Boolean(message.deletedAt);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  async function copyText() {
    try {
      await navigator.clipboard.writeText(message.body);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked by the browser; nothing else to do.
    }
  }

  const images = message.attachments;
  const menuItem =
    "flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#f6f5f0] disabled:cursor-not-allowed disabled:text-[#b3b7af] disabled:hover:bg-transparent";

  return (
    <div
      id={`message-${message.id}`}
      className={`group flex items-end gap-1.5 ${isMine ? "justify-end" : "justify-start"}`}
    >
      {!isDeleted && (
        <div ref={menuRef} className={`relative self-center ${isMine ? "order-first" : "order-last"}`}>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Message options"
            aria-expanded={menuOpen}
            className="rounded-full p-1.5 text-[#8b9088] opacity-100 transition hover:bg-black/5 hover:text-[#2f3b31] focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
          >
            <MoreHorizontal size={16} />
          </button>
          {menuOpen && (
            <div
              role="menu"
              className={`absolute bottom-full z-20 mb-1 w-44 overflow-hidden rounded-xl border border-[#dfe3da] bg-white py-1 text-sm text-[#354034] shadow-[0_12px_30px_rgba(42,49,39,0.14)] ${
                isMine ? "right-0" : "left-0"
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onReply();
                }}
                className={menuItem}
              >
                <Reply size={14} /> Reply
              </button>
              {message.body && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    void copyText();
                  }}
                  className={menuItem}
                >
                  <Copy size={14} /> Copy text
                </button>
              )}
              {isMine && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canEdit}
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit();
                    }}
                    title={canEdit ? undefined : "Messages can be edited for 15 minutes after sending"}
                    className={menuItem}
                  >
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                    className={`${menuItem} text-[#a3463d] hover:bg-[#fbf1ef]`}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div
        className={`relative max-w-[82%] rounded-[1.35rem] px-3.5 py-2.5 text-[14.5px] leading-6 shadow-sm sm:max-w-[70%] ${
          isMine
            ? "rounded-br-md bg-[#2f3b31] text-white"
            : "rounded-bl-md bg-white text-[#2f312d]"
        } ${isBeingEdited ? "ring-2 ring-[#c49a62] ring-offset-2 ring-offset-[#f3f1ea]" : ""}`}
      >
        {isDeleted ? (
          <p className={`italic ${isMine ? "text-white/70" : "text-[#8b9088]"}`}>
            This message was deleted
          </p>
        ) : (
          <>
            {quoted && (
              <button
                type="button"
                onClick={onJumpToQuoted}
                className={`-mx-1 mb-1.5 block w-[calc(100%+0.5rem)] rounded-xl border-l-[3px] px-2.5 py-1.5 text-left text-xs ${
                  isMine
                    ? "border-[#9fd3ae] bg-white/10 text-white/80"
                    : "border-[#7f9a82] bg-[#f1f3ee] text-[#5c645a]"
                }`}
              >
                <span className={`block font-semibold ${isMine ? "text-[#c8ead1]" : "text-[#3f5a42]"}`}>
                  {quoted.authorName}
                </span>
                <span className="line-clamp-2">{quoted.text}</span>
              </button>
            )}
            {images.length > 0 && (
              <div
                className={`-mx-1.5 -mt-1 mb-1.5 grid gap-1 overflow-hidden rounded-2xl ${
                  images.length === 1 ? "grid-cols-1" : "grid-cols-2"
                }`}
              >
                {images.map((image) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => onOpenImage(image)}
                    aria-label={`Open photo ${image.name}`}
                    className="block overflow-hidden bg-black/5"
                  >
                    <img
                      src={image.url}
                      alt={image.name}
                      className={`w-full object-cover transition duration-300 hover:scale-[1.03] ${
                        images.length === 1 ? "max-h-72" : "h-32 sm:h-36"
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}
            {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
          </>
        )}

        <p
          className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${
            isMine ? "text-white/65" : "text-[#8b9088]"
          }`}
        >
          {copied && <span>Copied ·</span>}
          {message.editedAt && !isDeleted && <span>edited ·</span>}
          <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
          {isMine && !isDeleted && <MessageStatus status={message.status} />}
        </p>
      </div>
    </div>
  );
}

function MessageStatus({ status }: { status: ChatMessage["status"] }) {
  if (status === "sending") return <Clock size={12} aria-label="Sending" />;
  if (status === "sent") return <Check size={13} aria-label="Sent" />;
  return <CheckCheck size={14} className="text-[#9fd3ae]" aria-label="Read" />;
}
