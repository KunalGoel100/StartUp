"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, Flag, Lock, MoreVertical, ShoppingBag, X } from "lucide-react";
import ChatAvatar from "@/components/chat/ChatAvatar";
import MessageBubble from "@/components/chat/MessageBubble";
import MessageComposer from "@/components/chat/MessageComposer";
import {
  canEditMessage,
  formatDayLabel,
  presenceLabel,
  type ChatAttachment,
  type ChatConversation,
  type ChatMessage,
} from "@/lib/chat";

export const REPORT_REASONS = [
  "Asking for my phone number, address or to pay outside Atelier Folk",
  "Rude, abusive or harassing messages",
  "Spam or a scam",
  "Fake or misleading listing",
  "Something else",
];

type ChatWindowProps = {
  conversation: ChatConversation;
  messages: ChatMessage[];
  myId: string;
  initialDraft?: string;
  firstUnreadId?: string | null;
  onBack: () => void;
  onSend: (body: string, files: File[], replyToId: string | null) => void;
  onEdit: (messageId: string, body: string) => void;
  onDelete: (messageId: string) => void;
  onReport: (reason: string, details: string) => void;
  onToggleBlock: () => void;
  onTyping?: () => void;
};

export default function ChatWindow({
  conversation,
  messages,
  myId,
  initialDraft,
  firstUnreadId,
  onBack,
  onSend,
  onEdit,
  onDelete,
  onReport,
  onToggleBlock,
  onTyping,
}: ChatWindowProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [openImage, setOpenImage] = useState<ChatAttachment | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { otherUser, dress } = conversation;
  const blocked = Boolean(conversation.blockedByMe);

  const byId = new Map(messages.map((message) => [message.id, message]));
  const editingMessage = editingId ? byId.get(editingId) ?? null : null;
  const replyingToMessage = replyingToId ? byId.get(replyingToId) ?? null : null;
  const authorName = (message: ChatMessage) => (message.senderId === myId ? "You" : otherUser.name);
  const hasSentAnything = messages.some((message) => message.senderId === myId);

  // Refresh "last seen" / edit-window labels every 30 s.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Jump to the first unread message (or the newest) when a chat opens…
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const divider = firstUnreadId ? el.querySelector("[data-unread-divider]") : null;
    if (divider instanceof HTMLElement) el.scrollTop = divider.offsetTop - 16;
    else el.scrollTop = el.scrollHeight;
  }, [conversation.id, firstUnreadId]);

  // …and glide down when new messages (or "typing…") arrive.
  const scrolledConversation = useRef<string | null>(null);
  useEffect(() => {
    // Skip the first run for each conversation (handled above).
    if (scrolledConversation.current !== conversation.id) {
      scrolledConversation.current = conversation.id;
      return;
    }
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, conversation.isTyping, conversation.id]);

  useEffect(() => {
    setEditingId(null);
    setReplyingToId(null);
    setMenuOpen(false);
    setNotice("");
  }, [conversation.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuOpen]);

  useEffect(() => {
    if (!openImage) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setOpenImage(null);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [openImage]);

  function jumpTo(messageId: string) {
    document.getElementById(`message-${messageId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(messageId);
    window.setTimeout(() => setHighlightId(null), 1600);
  }

  const presence = blocked ? "Blocked" : presenceLabel(otherUser, conversation.isTyping, now);
  const presenceIsLive = !blocked && (conversation.isTyping || otherUser.isOnline);

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {/* Header: who you are talking to, online status, the dress and actions */}
      <header className="relative z-20 flex items-center gap-3 border-b border-black/5 bg-white/80 px-3 py-3 backdrop-blur sm:px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="-ml-1 rounded-full p-2 text-[#465043] hover:bg-[#eef0ea] md:hidden"
        >
          <ArrowLeft size={19} />
        </button>

        <ChatAvatar user={blocked ? { ...otherUser, isOnline: false } : otherUser} />

        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-[#2f312d]">{otherUser.name}</p>
          <p
            aria-live="polite"
            className={`flex items-center gap-1.5 text-xs ${presenceIsLive ? "text-[#3f7d52]" : "text-[#8b9088]"}`}
          >
            {otherUser.isOnline && !conversation.isTyping && !blocked && (
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#3f9b5b]" />
            )}
            {presence}
          </p>
        </div>

        {dress && (
          <Link
            href={`/collections/${dress.id}`}
            className="hidden items-center gap-3 rounded-2xl border border-[#e6e3dc] bg-[#fbfaf7] py-1.5 pl-1.5 pr-4 transition hover:border-[#cfd6ca] hover:bg-white sm:flex"
          >
            {dress.imageUrl && <img src={dress.imageUrl} alt="" className="h-11 w-9 rounded-lg object-cover" />}
            <span className="min-w-0">
              <span className="block max-w-40 truncate text-sm font-medium text-[#2f312d]">{dress.title}</span>
              <span className="block text-xs text-[#71786e]">{dress.price}</span>
            </span>
          </Link>
        )}

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Conversation options"
            aria-expanded={menuOpen}
            className="rounded-full p-2 text-[#465043] hover:bg-[#eef0ea]"
          >
            <MoreVertical size={18} />
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-xl border border-[#dfe3da] bg-white py-1 text-sm text-[#354034] shadow-[0_12px_30px_rgba(42,49,39,0.14)]"
            >
              {dress && (
                <Link
                  role="menuitem"
                  href={`/collections/${dress.id}`}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-[#f6f5f0]"
                >
                  <ShoppingBag size={14} /> View dress
                </Link>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setReportOpen(true);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#f6f5f0]"
              >
                <Flag size={14} /> Report conversation
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  if (blocked || window.confirm(`Block ${otherUser.name}? They won't be able to message you.`)) {
                    onToggleBlock();
                    setNotice(blocked ? `${otherUser.name} is unblocked.` : `${otherUser.name} is blocked.`);
                  }
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#a3463d] hover:bg-[#fbf1ef]"
              >
                <Ban size={14} /> {blocked ? "Unblock" : "Block"} {otherUser.name.split(" ")[0]}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Dress strip for small screens */}
      {dress && (
        <Link
          href={`/collections/${dress.id}`}
          className="flex items-center gap-3 border-b border-black/5 bg-[#fbfaf7] px-4 py-2 text-sm sm:hidden"
        >
          {dress.imageUrl && <img src={dress.imageUrl} alt="" className="h-9 w-7 rounded-md object-cover" />}
          <span className="min-w-0 flex-1 truncate font-medium text-[#2f312d]">{dress.title}</span>
          <span className="text-xs text-[#71786e]">{dress.price}</span>
        </Link>
      )}

      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 bg-[#eef0ea] px-4 py-2 text-sm text-[#3f5a42]">
          {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss" className="rounded-full p-1 hover:bg-black/5">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Messages */}
      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#f3f1ea] px-3 py-4 sm:px-6"
        aria-label={`Conversation with ${otherUser.name}`}
        role="log"
      >
        <div className="mx-auto mb-3 flex max-w-md items-start gap-2.5 rounded-2xl bg-[#fbf6ec] px-4 py-3 text-xs leading-5 text-[#7d6640]">
          <Lock size={14} className="mt-0.5 shrink-0" />
          <p>
            <span className="font-semibold">Private chat.</span> Only you and {otherUser.name} can see these
            messages. Never share phone numbers, addresses or payment details here. Pay only through
            Atelier Folk.
          </p>
        </div>

        {messages.length === 0 && (
          <div className="mx-auto mt-6 max-w-sm rounded-2xl bg-white/80 p-5 text-center text-sm text-[#6c736a]">
            Say hello to {otherUser.name}! Ask about sizes, fabric, or custom changes.
          </div>
        )}

        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const day = formatDayLabel(message.createdAt);
          const showDay = !previous || formatDayLabel(previous.createdAt) !== day;
          const quotedMessage = message.replyToId ? byId.get(message.replyToId) : undefined;
          return (
            <Fragment key={message.id}>
              {showDay && (
                <div className="flex justify-center py-2">
                  <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-[#71786e] shadow-sm">
                    {day}
                  </span>
                </div>
              )}
              {message.id === firstUnreadId && (
                <div data-unread-divider className="flex items-center gap-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3f7d52]">
                  <span className="h-px flex-1 bg-[#9fc4a9]" />
                  New messages
                  <span className="h-px flex-1 bg-[#9fc4a9]" />
                </div>
              )}
              <div className={`rounded-2xl transition-colors duration-700 ${highlightId === message.id ? "bg-[#c49a62]/20" : ""}`}>
                <MessageBubble
                  message={message}
                  isMine={message.senderId === myId}
                  canEdit={canEditMessage(message, myId, now)}
                  isBeingEdited={message.id === editingId}
                  quoted={
                    message.replyToId
                      ? quotedMessage && !quotedMessage.deletedAt
                        ? {
                            authorName: authorName(quotedMessage),
                            text: quotedMessage.body || "📷 Photo",
                          }
                        : { authorName: "", text: "Original message was deleted" }
                      : null
                  }
                  onJumpToQuoted={quotedMessage ? () => jumpTo(quotedMessage.id) : undefined}
                  onReply={() => {
                    setEditingId(null);
                    setReplyingToId(message.id);
                  }}
                  onEdit={() => {
                    setReplyingToId(null);
                    setEditingId(message.id);
                  }}
                  onDelete={() => {
                    if (window.confirm("Delete this message for everyone?")) {
                      onDelete(message.id);
                      if (editingId === message.id) setEditingId(null);
                    }
                  }}
                  onOpenImage={setOpenImage}
                />
              </div>
            </Fragment>
          );
        })}

        {conversation.isTyping && !blocked && (
          <div className="flex justify-start" aria-label={`${otherUser.name} is typing`}>
            <div className="flex gap-1 rounded-[1.35rem] rounded-bl-md bg-white px-4 py-3.5 shadow-sm">
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="h-2 w-2 animate-bounce rounded-full bg-[#a5ab9f]"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <MessageComposer
        key={conversation.id}
        editingMessage={editingMessage}
        replyingTo={
          replyingToMessage ? { message: replyingToMessage, authorName: authorName(replyingToMessage) } : null
        }
        initialDraft={initialDraft}
        showQuickReplies={!hasSentAnything}
        blockedNotice={blocked ? `You blocked ${otherUser.name}. You can't send or receive messages.` : null}
        onUnblock={() => {
          onToggleBlock();
          setNotice(`${otherUser.name} is unblocked.`);
        }}
        onTyping={onTyping}
        onSend={(body, files, replyToId) => {
          onSend(body, files, replyToId);
          setReplyingToId(null);
        }}
        onSaveEdit={(body) => {
          if (editingId) onEdit(editingId, body);
          setEditingId(null);
        }}
        onCancelEdit={() => setEditingId(null)}
        onCancelReply={() => setReplyingToId(null)}
      />

      {reportOpen && (
        <ReportDialog
          name={otherUser.name}
          onClose={() => setReportOpen(false)}
          onSubmit={(reason, details) => {
            onReport(reason, details);
            setReportOpen(false);
            setNotice("Thanks for reporting. Our team will review this conversation within 24 hours.");
          }}
        />
      )}

      {/* Full-size picture viewer */}
      {openImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={openImage.name}
          onClick={() => setOpenImage(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4"
        >
          <button
            type="button"
            onClick={() => setOpenImage(null)}
            aria-label="Close picture"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X size={20} />
          </button>
          <img
            src={openImage.url}
            alt={openImage.name}
            onClick={(event) => event.stopPropagation()}
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}

function ReportDialog({
  name,
  onClose,
  onSubmit,
}: {
  name: string;
  onClose: () => void;
  onSubmit: (reason: string, details: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");

  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      className="absolute inset-0 z-40 flex items-end justify-center bg-black/30 p-3 sm:items-center"
      onClick={onClose}
    >
      <form
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          if (reason) onSubmit(reason, details.trim());
        }}
        className="w-full max-w-md rounded-[1.5rem] bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="report-title" className="text-lg font-medium text-[#2f312d]">
            Report conversation with {name}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-[#71786e] hover:bg-black/5">
            <X size={18} />
          </button>
        </div>
        <p className="mt-1 text-sm text-[#71786e]">
          The Atelier Folk safety team will look at this conversation. {name} won’t know who reported it.
        </p>
        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Reason</legend>
          {REPORT_REASONS.map((option) => (
            <label
              key={option}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${
                reason === option ? "border-[#788171] bg-[#f1f3ee]" : "border-[#e6e3dc] hover:bg-[#fbfaf7]"
              }`}
            >
              <input
                type="radio"
                name="report-reason"
                value={option}
                checked={reason === option}
                onChange={() => setReason(option)}
                className="mt-0.5 accent-[#2f3b31]"
              />
              {option}
            </label>
          ))}
        </fieldset>
        <textarea
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Anything else we should know? (optional)"
          className="mt-3 w-full resize-none rounded-xl border border-[#dfe3da] bg-[#f8f7f3] px-3 py-2 text-sm outline-none focus:border-[#788171]"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm font-medium text-[#596356] hover:bg-[#f6f5f0]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!reason}
            className="rounded-full bg-[#a3463d] px-5 py-2 text-sm font-medium text-white transition hover:bg-[#8f3c34] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send report
          </button>
        </div>
      </form>
    </div>
  );
}
