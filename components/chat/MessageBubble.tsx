"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, MoreHorizontal, Pencil, Reply, Trash2 } from "lucide-react";
import ChatAvatar from "@/components/chat/ChatAvatar";
import { formatTime, type ChatAttachment, type ChatMessage, type ChatUser } from "@/lib/chat";

type MessageBubbleProps = {
  message: ChatMessage;
  isMine: boolean;
  other: ChatUser;
  // Position inside a run of messages from the same person (for rounded corners).
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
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
  other,
  isFirstInGroup,
  isLastInGroup,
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
  const images = message.attachments;

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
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
      // The browser may block clipboard access.
    }
  }

  // Instagram-style corners: the side facing the sender gets tight corners
  // where bubbles in a run touch each other.
  const r = "rounded-[22px]";
  const corners = isMine
    ? `${!isFirstInGroup ? "rounded-tr-[4px]" : ""} ${!isLastInGroup ? "rounded-br-[4px]" : ""}`
    : `${!isFirstInGroup ? "rounded-tl-[4px]" : ""} ${!isLastInGroup ? "rounded-bl-[4px]" : ""}`;

  const menuItem =
    "flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-[#fafafa] disabled:cursor-not-allowed disabled:text-[#c7c7c7]";

  const actions = !isDeleted && !message.pending && (
    <div
      ref={menuRef}
      className={`relative flex shrink-0 items-center gap-0.5 self-center opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 ${
        menuOpen ? "md:opacity-100" : ""
      } ${isMine ? "order-first flex-row-reverse" : ""}`}
    >
      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label="More options"
        aria-expanded={menuOpen}
        className="rounded-full p-1.5 text-[#737373] hover:text-black"
      >
        <MoreHorizontal size={17} />
      </button>
      <button type="button" onClick={onReply} aria-label="Reply" className="rounded-full p-1.5 text-[#737373] hover:text-black">
        <Reply size={17} />
      </button>
      {menuOpen && (
        <div
          role="menu"
          className={`absolute bottom-full z-30 mb-1 w-48 overflow-hidden rounded-xl bg-white py-1 text-black shadow-[0_4px_24px_rgba(0,0,0,0.18)] ${
            isMine ? "right-0" : "left-0"
          }`}
        >
          <p className="px-4 pb-1 pt-1.5 text-xs text-[#737373]">{formatTime(message.createdAt)}</p>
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
              Copy <Copy size={16} />
            </button>
          )}
          {isMine && message.kind === "text" && (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={!canEdit}
                title={canEdit ? undefined : "Messages can be edited for 15 minutes after sending"}
                onClick={() => {
                  setMenuOpen(false);
                  onEdit();
                }}
                className={menuItem}
              >
                Edit <Pencil size={16} />
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete();
                }}
                className={`${menuItem} text-[#ed4956]`}
              >
                Unsend <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      id={`message-${message.id}`}
      className={`group flex items-end gap-2 ${isMine ? "justify-end" : "justify-start"} ${isLastInGroup ? "mb-2" : "mb-0.5"}`}
    >
      {!isMine && (
        <span className="w-7 shrink-0">
          {isLastInGroup && <ChatAvatar user={other} size="xs" />}
        </span>
      )}

      <div className={`flex max-w-[78%] flex-col sm:max-w-[60%] ${isMine ? "items-end" : "items-start"}`}>
        {quoted && !isDeleted && (
          <button
            type="button"
            onClick={onJumpToQuoted}
            className={`mb-0.5 max-w-full text-left ${isMine ? "items-end" : ""}`}
          >
            <span className="mb-1 block px-1 text-[11px] text-[#737373]">
              {isMine ? "You replied" : `${other.name.split(" ")[0]} replied`}
              {quoted.authorName ? ` to ${quoted.authorName === "You" ? (isMine ? "yourself" : "you") : quoted.authorName.split(" ")[0]}` : ""}
            </span>
            <span className="line-clamp-2 block rounded-[18px] bg-[#f5f5f5] px-3 py-2 text-[13px] text-[#737373]">
              {quoted.text}
            </span>
          </button>
        )}

        {isDeleted ? (
          <p className={`${r} border border-[#dbdbdb] px-3.5 py-2 text-[14px] italic text-[#737373]`}>
            {isMine ? "You unsent a message" : "Message unsent"}
          </p>
        ) : (
          <>
            {images.length > 0 && (
              <div className={`mb-0.5 grid gap-0.5 overflow-hidden rounded-[18px] ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                {images.map((image) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => onOpenImage(image)}
                    aria-label="Open photo"
                    className="block overflow-hidden bg-[#efefef]"
                  >
                    {image.url ? (
                      <img
                        src={image.url}
                        alt=""
                        className={`w-full object-cover ${images.length === 1 ? "max-h-80 min-w-48" : "h-36 w-36 sm:h-40 sm:w-40"} ${
                          message.pending ? "opacity-60" : ""
                        }`}
                      />
                    ) : (
                      <span className="block h-36 w-36" />
                    )}
                  </button>
                ))}
              </div>
            )}
            {message.body && (
              <p
                className={`${r} ${corners} whitespace-pre-wrap break-words px-3.5 py-2 text-[15px] leading-[1.35] ${
                  isMine ? "bg-[#3797f0] text-white" : "bg-[#efefef] text-black"
                } ${message.pending === "sending" ? "opacity-70" : ""} ${
                  isBeingEdited ? "ring-2 ring-[#ffbf47] ring-offset-2" : ""
                }`}
              >
                {message.body}
              </p>
            )}
          </>
        )}

        {(message.editedAt && !isDeleted) || copied || message.kind === "greeting" ? (
          <p className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-[#737373]">
            {message.kind === "greeting" && <span>Automatic greeting</span>}
            {message.editedAt && !isDeleted && <span>Edited</span>}
            {copied && <span>Copied</span>}
          </p>
        ) : null}
      </div>

      {actions}
    </div>
  );
}
