"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import ChatAvatar from "@/components/chat/ChatAvatar";
import {
  formatListTime,
  previewText,
  type ChatConversation,
  type ChatMessage,
} from "@/lib/chat";

type ConversationListProps = {
  conversations: ChatConversation[];
  lastMessages: Record<string, ChatMessage | undefined>;
  activeId: string | null;
  myId: string;
  onSelect: (id: string) => void;
};

export default function ConversationList({
  conversations,
  lastMessages,
  activeId,
  myId,
  onSelect,
}: ConversationListProps) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();

  const sorted = [...conversations].sort((a, b) => {
    // A brand-new conversation (no messages yet) goes to the top.
    const aTime = lastMessages[a.id]?.createdAt ?? "~";
    const bTime = lastMessages[b.id]?.createdAt ?? "~";
    return aTime === bTime ? 0 : aTime < bTime ? 1 : -1;
  });

  const visible = sorted.filter((conversation) =>
    [conversation.otherUser.name, conversation.dress?.title]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(normalized))
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-black/5 px-4 pb-4 pt-5 sm:px-5">
        <h1 className="text-2xl font-medium tracking-[-0.04em] text-[#252823]">Messages</h1>
        <label className="mt-4 flex items-center gap-2 rounded-full border border-[#dfe3da] bg-[#f8f7f3] px-3.5 py-2">
          <Search size={16} className="shrink-0 text-[#788171]" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search makers or dresses"
            aria-label="Search conversations"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#959a94]"
          />
        </label>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Conversations">
        {visible.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-[#71786e]">
            {conversations.length === 0
              ? "No conversations yet. Open a dress and tap “Chat with Seller”."
              : "No conversations match your search."}
          </li>
        )}

        {visible.map((conversation) => {
          const last = lastMessages[conversation.id];
          const isActive = conversation.id === activeId;
          const hasUnread = conversation.unreadCount > 0;

          return (
            <li key={conversation.id}>
              <button
                type="button"
                onClick={() => onSelect(conversation.id)}
                aria-current={isActive ? "true" : undefined}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition ${
                  isActive ? "bg-[#eef0ea]" : "hover:bg-[#f6f5f0]"
                }`}
              >
                <ChatAvatar user={conversation.otherUser} showPresence={!conversation.blockedByMe} />

                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-sm ${hasUnread ? "font-semibold" : "font-medium"} text-[#2f312d]`}>
                      {conversation.otherUser.name}
                    </span>
                    {last && (
                      <span className={`shrink-0 text-[11px] ${hasUnread ? "font-semibold text-[#3f7d52]" : "text-[#8b9088]"}`}>
                        {formatListTime(last.createdAt)}
                      </span>
                    )}
                  </span>

                  {conversation.dress && (
                    <span className="mt-0.5 block truncate text-[11px] uppercase tracking-[0.12em] text-[#899083]">
                      {conversation.dress.title}
                    </span>
                  )}

                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-[13px] ${hasUnread ? "text-[#2f312d]" : "text-[#71786e]"}`}>
                      {conversation.blockedByMe ? (
                        <span className="italic">Blocked</span>
                      ) : conversation.isTyping ? (
                        <span className="italic text-[#3f7d52]">typing…</span>
                      ) : (
                        previewText(last, myId)
                      )}
                    </span>
                    {hasUnread && (
                      <span
                        aria-label={`${conversation.unreadCount} unread`}
                        className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#3f7d52] px-1.5 text-[11px] font-semibold text-white"
                      >
                        {conversation.unreadCount}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
