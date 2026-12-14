"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Info, Lock, X } from "lucide-react";
import ChatAvatar from "@/components/chat/ChatAvatar";
import MessageBubble from "@/components/chat/MessageBubble";
import MessageComposer, { type SendResult } from "@/components/chat/MessageComposer";
import {
  activityLabel,
  canEditMessage,
  formatPrice,
  formatSeparator,
  isOnline,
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

const GROUP_GAP_MS = 5 * 60 * 1000; // bubbles closer than this join into one run
const SEPARATOR_GAP_MS = 30 * 60 * 1000; // show a time line after a longer pause

type ChatWindowProps = {
  conversation: ChatConversation;
  messages: ChatMessage[];
  loading: boolean;
  myId: string;
  now: number;
  otherIsTyping: boolean;
  otherInChat: boolean;
  onBack: () => void;
  onSend: (body: string, files: File[], replyToId: string | null) => Promise<SendResult>;
  onEdit: (messageId: string, body: string) => Promise<SendResult>;
  onDelete: (messageId: string) => void;
  onReport: (reason: string, details: string) => Promise<boolean>;
  onToggleBlock: () => Promise<void>;
  onTyping: () => void;
};

export default function ChatWindow({
  conversation,
  messages,
  loading,
  myId,
  now,
  otherIsTyping,
  otherInChat,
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
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { otherUser, dress } = conversation;
  const blocked = conversation.blockedByMe;
  const online = !blocked && isOnline(otherUser, otherInChat, now);
  const firstName = otherUser.name.split(" ")[0];

  const byId = new Map(messages.map((message) => [message.id, message]));
  const editingMessage = editingId ? byId.get(editingId) ?? null : null;
  const replyingToMessage = replyingToId ? byId.get(replyingToId) ?? null : null;
  const authorName = (message: ChatMessage) => (message.senderId === myId ? "You" : otherUser.name);

  // Newest message in view when a chat opens or messages finish loading…
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [conversation.id, loading]);

  // …and glide down when new messages or "typing…" arrive.
  const lastSeenConversation = useRef<string | null>(null);
  useEffect(() => {
    if (lastSeenConversation.current !== conversation.id) {
      lastSeenConversation.current = conversation.id;
      return;
    }
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, otherIsTyping, conversation.id]);

  useEffect(() => {
    setEditingId(null);
    setReplyingToId(null);
    setDetailsOpen(false);
    setNotice("");
  }, [conversation.id]);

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

  // "Seen" / "Sent" under my newest message, like Instagram.
  const lastMessage = messages[messages.length - 1];
  const showStatusFor =
    lastMessage && lastMessage.senderId === myId && !lastMessage.pending && !lastMessage.deletedAt ? lastMessage.id : null;
  const seen =
    showStatusFor && conversation.otherLastReadAt
      ? new Date(conversation.otherLastReadAt).getTime() >= new Date(lastMessage.createdAt).getTime()
      : false;

  const subtitle =
    conversation.myRole === "buyer"
      ? ["Maker on Atelier Folk", otherUser.city].filter(Boolean).join(" · ")
      : ["Customer", otherUser.city].filter(Boolean).join(" · ");

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-white">
      {/* Header */}
      <header className="relative z-20 flex items-center gap-3 border-b border-[#efefef] px-4 py-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to messages"
          className="-ml-1 rounded-full p-1 text-black md:hidden"
        >
          <ArrowLeft size={24} />
        </button>
        <Link href={`/profile?id=${otherUser.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          <ChatAvatar user={otherUser} size="sm" online={online} />
          <span className="min-w-0">
            <span className="block truncate text-base font-semibold text-black">{otherUser.name}</span>
            <span aria-live="polite" className="block truncate text-xs text-[#737373]">
              {blocked ? "Blocked" : activityLabel(otherUser, otherInChat, otherIsTyping, now)}
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setDetailsOpen((open) => !open)}
          aria-label="Conversation details"
          aria-expanded={detailsOpen}
          className={`rounded-full p-1.5 ${detailsOpen ? "text-black" : "text-black hover:text-[#737373]"}`}
        >
          <Info size={24} strokeWidth={detailsOpen ? 2.4 : 1.8} />
        </button>
      </header>

      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 bg-[#fafafa] px-4 py-2 text-sm text-black">
          {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss" className="rounded-full p-1 text-[#737373] hover:text-black">
            <X size={14} />
          </button>
        </div>
      )}

      {detailsOpen ? (
        <DetailsPanel
          conversation={conversation}
          onReport={() => setReportOpen(true)}
          onToggleBlock={async () => {
            if (!blocked && !window.confirm(`Block ${otherUser.name}? Neither of you will be able to send messages.`)) return;
            await onToggleBlock();
            setNotice(blocked ? `${otherUser.name} is unblocked.` : `${otherUser.name} is blocked.`);
            setDetailsOpen(false);
          }}
        />
      ) : (
        <>
          {/* Thread */}
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-2 pt-6"
            aria-label={`Conversation with ${otherUser.name}`}
            role="log"
          >
            {/* Instagram-style profile intro at the top of the thread */}
            <div className="mb-8 flex flex-col items-center text-center">
              <ChatAvatar user={otherUser} size="lg" />
              <p className="mt-3 text-xl font-semibold text-black">{otherUser.name}</p>
              <p className="text-sm text-[#737373]">{subtitle}</p>
              <Link
                href={`/profile?id=${otherUser.id}`}
                className="mt-4 rounded-lg bg-[#efefef] px-4 py-1.5 text-sm font-semibold text-black transition hover:bg-[#dbdbdb]"
              >
                View profile
              </Link>
              {dress && (
                <Link
                  href={`/collections/${dress.id}`}
                  className="mt-5 flex w-full max-w-xs items-center gap-3 rounded-2xl border border-[#efefef] p-2 text-left transition hover:bg-[#fafafa]"
                >
                  {dress.imageUrl ? (
                    <img src={dress.imageUrl} alt="" className="h-14 w-11 rounded-lg object-cover" />
                  ) : (
                    <span className="h-14 w-11 rounded-lg bg-[#efefef]" />
                  )}
                  <span className="min-w-0">
                    <span className="block text-xs text-[#737373]">Chatting about</span>
                    <span className="block truncate text-sm font-semibold text-black">{dress.title}</span>
                    <span className="block text-xs text-[#737373]">{formatPrice(dress.price)}</span>
                  </span>
                </Link>
              )}
              <p className="mt-4 flex max-w-sm items-start gap-1.5 text-xs leading-5 text-[#737373]">
                <Lock size={12} className="mt-[3px] shrink-0" />
                <span>
                  Only you and {firstName} can see this chat. Never share phone numbers, addresses or payment
                  details. Pay only through Atelier Folk.
                </span>
              </p>
            </div>

            {loading && <p className="py-6 text-center text-sm text-[#737373]">Loading messages…</p>}

            {messages.map((message, index) => {
              const prev = messages[index - 1];
              const next = messages[index + 1];
              const time = new Date(message.createdAt).getTime();
              const showSeparator = !prev || time - new Date(prev.createdAt).getTime() > SEPARATOR_GAP_MS;
              const joinsPrev =
                !!prev && !showSeparator && prev.senderId === message.senderId && time - new Date(prev.createdAt).getTime() < GROUP_GAP_MS;
              const nextSeparated = !next || new Date(next.createdAt).getTime() - time > SEPARATOR_GAP_MS;
              const joinsNext =
                !!next && !nextSeparated && next.senderId === message.senderId && new Date(next.createdAt).getTime() - time < GROUP_GAP_MS;
              const quotedMessage = message.replyToId ? byId.get(message.replyToId) : undefined;
              const isMine = message.senderId === myId;

              return (
                <Fragment key={message.id}>
                  {showSeparator && (
                    <p className="py-3 text-center text-xs font-medium text-[#737373]">{formatSeparator(message.createdAt)}</p>
                  )}
                  <div className={`rounded-2xl transition-colors duration-700 ${highlightId === message.id ? "bg-[#fff6d6]" : ""}`}>
                    <MessageBubble
                      message={message}
                      isMine={isMine}
                      other={otherUser}
                      isFirstInGroup={!joinsPrev}
                      isLastInGroup={!joinsNext}
                      canEdit={canEditMessage(message, myId, now)}
                      isBeingEdited={message.id === editingId}
                      quoted={
                        message.replyToId
                          ? quotedMessage && !quotedMessage.deletedAt
                            ? { authorName: authorName(quotedMessage), text: quotedMessage.body || "Photo" }
                            : { authorName: "", text: "Original message was unsent" }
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
                        if (window.confirm("Unsend this message? It will be removed for everyone.")) {
                          onDelete(message.id);
                          if (editingId === message.id) setEditingId(null);
                        }
                      }}
                      onOpenImage={setOpenImage}
                    />
                  </div>
                  {message.id === showStatusFor && (
                    <p className="-mt-1 mb-2 pr-1 text-right text-xs text-[#737373]">{seen ? "Seen" : "Sent"}</p>
                  )}
                </Fragment>
              );
            })}

            {otherIsTyping && !blocked && (
              <div className="mb-2 flex items-end gap-2" aria-label={`${otherUser.name} is typing`}>
                <ChatAvatar user={otherUser} size="xs" />
                <div className="flex gap-1 rounded-[22px] bg-[#efefef] px-4 py-3.5">
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      className="h-2 w-2 animate-bounce rounded-full bg-[#a8a8a8]"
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
            blockedNotice={blocked ? `You blocked ${otherUser.name}. You can't message each other.` : null}
            onUnblock={async () => {
              await onToggleBlock();
              setNotice(`${otherUser.name} is unblocked.`);
            }}
            onTyping={onTyping}
            onSend={async (body, files, replyToId) => {
              const result = await onSend(body, files, replyToId);
              if (result.ok) setReplyingToId(null);
              return result;
            }}
            onSaveEdit={async (body) => {
              if (!editingId) return { ok: true };
              const result = await onEdit(editingId, body);
              if (result.ok) setEditingId(null);
              return result;
            }}
            onCancelEdit={() => setEditingId(null)}
            onCancelReply={() => setReplyingToId(null)}
          />
        </>
      )}

      {reportOpen && (
        <ReportDialog
          name={otherUser.name}
          onClose={() => setReportOpen(false)}
          onSubmit={async (reason, details) => {
            const sent = await onReport(reason, details);
            setReportOpen(false);
            setDetailsOpen(false);
            setNotice(
              sent
                ? "Thanks for reporting. Our team will review this conversation."
                : "The report couldn't be sent. Please try again."
            );
          }}
        />
      )}

      {openImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo"
          onClick={() => setOpenImage(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setOpenImage(null)}
            aria-label="Close photo"
            className="absolute right-4 top-4 rounded-full p-2 text-white hover:bg-white/10"
          >
            <X size={26} />
          </button>
          <img
            src={openImage.url}
            alt=""
            onClick={(event) => event.stopPropagation()}
            className="max-h-full max-w-full rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
}

function DetailsPanel({
  conversation,
  onReport,
  onToggleBlock,
}: {
  conversation: ChatConversation;
  onReport: () => void;
  onToggleBlock: () => void;
}) {
  const { otherUser, dress } = conversation;
  const row = "flex w-full items-center px-5 py-3.5 text-left text-[15px] hover:bg-[#fafafa]";
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <p className="px-5 pb-2 pt-5 text-base font-semibold text-black">Details</p>
      <Link href={`/profile?id=${otherUser.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-[#fafafa]">
        <ChatAvatar user={otherUser} size="md" />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-black">{otherUser.name}</span>
          <span className="block text-sm text-[#737373]">
            {conversation.myRole === "buyer" ? "Maker" : "Customer"}
            {otherUser.city ? ` · ${otherUser.city}` : ""}
          </span>
        </span>
      </Link>
      {dress && (
        <Link href={`/collections/${dress.id}`} className={`${row} gap-3`}>
          {dress.imageUrl ? (
            <img src={dress.imageUrl} alt="" className="h-12 w-10 rounded-md object-cover" />
          ) : (
            <span className="h-12 w-10 rounded-md bg-[#efefef]" />
          )}
          <span className="min-w-0">
            <span className="block truncate font-semibold text-black">{dress.title}</span>
            <span className="block text-sm text-[#737373]">{formatPrice(dress.price)} · View dress</span>
          </span>
        </Link>
      )}
      <div className="mt-3 border-t border-[#efefef] pt-2">
        <button type="button" onClick={onReport} className={`${row} text-[#ed4956]`}>
          Report
        </button>
        <button type="button" onClick={onToggleBlock} className={`${row} text-[#ed4956]`}>
          {conversation.blockedByMe ? "Unblock" : "Block"}
        </button>
      </div>
      <p className="flex items-start gap-1.5 px-5 py-4 text-xs leading-5 text-[#737373]">
        <Lock size={12} className="mt-[3px] shrink-0" />
        Only you and {otherUser.name.split(" ")[0]} can see this chat. If you report it, the Atelier Folk safety
        team can review it.
      </p>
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
  onSubmit: (reason: string, details: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);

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
      className="absolute inset-0 z-40 flex items-end justify-center bg-black/50 p-3 sm:items-center"
      onClick={onClose}
    >
      <form
        onClick={(event) => event.stopPropagation()}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!reason || sending) return;
          setSending(true);
          await onSubmit(reason, details.trim());
          setSending(false);
        }}
        className="w-full max-w-md overflow-hidden rounded-xl bg-white"
      >
        <div className="flex items-center justify-between border-b border-[#efefef] px-4 py-3">
          <span className="w-6" />
          <h2 id="report-title" className="text-base font-semibold text-black">Report</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-black">
            <X size={22} />
          </button>
        </div>
        <p className="px-4 pb-1 pt-4 font-semibold text-black">Why are you reporting this chat with {name}?</p>
        <p className="px-4 text-sm text-[#737373]">{name} won’t know who reported it.</p>
        <fieldset className="mt-3">
          <legend className="sr-only">Reason</legend>
          {REPORT_REASONS.map((option) => (
            <label key={option} className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#efefef] px-4 py-3 text-sm text-black hover:bg-[#fafafa]">
              {option}
              <input
                type="radio"
                name="report-reason"
                value={option}
                checked={reason === option}
                onChange={() => setReason(option)}
                className="h-4 w-4 shrink-0 accent-[#0095f6]"
              />
            </label>
          ))}
        </fieldset>
        <div className="border-t border-[#efefef] px-4 py-3">
          <textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Anything else we should know? (optional)"
            className="w-full resize-none rounded-lg border border-[#dbdbdb] px-3 py-2 text-sm outline-none focus:border-[#a8a8a8]"
          />
          <button
            type="submit"
            disabled={!reason || sending}
            className="mt-2 w-full rounded-lg bg-[#0095f6] py-2 text-sm font-semibold text-white transition hover:bg-[#1877f2] disabled:opacity-40"
          >
            {sending ? "Sending…" : "Submit report"}
          </button>
        </div>
      </form>
    </div>
  );
}
