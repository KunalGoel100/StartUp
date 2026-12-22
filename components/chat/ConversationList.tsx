"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import ChatAvatar from "@/components/chat/ChatAvatar";
import { isOnline, previewText, shortAge, type ChatConversation } from "@/lib/chat";

type Filter = "all" | "customers" | "enquiries";

type ConversationListProps = {
  conversations: ChatConversation[];
  activeId: string | null;
  myId: string;
  myName: string;
  typingIn: Set<string>;
  now: number;
  onSelect: (id: string) => void;
};

export default function ConversationList({
  conversations,
  activeId,
  myId,
  myName,
  typingIn,
  now,
  onSelect,
}: ConversationListProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const normalized = query.trim().toLowerCase();

  const hasCustomers = conversations.some((c) => c.myRole === "seller");
  const hasEnquiries = conversations.some((c) => c.myRole === "buyer");

  const visible = conversations
    .filter((c) =>
      filter === "customers" ? c.myRole === "seller" : filter === "enquiries" ? c.myRole === "buyer" : true
    )
    .filter((c) =>
      [c.otherUser.name, c.dress?.title].filter(Boolean).some((v) => v!.toLowerCase().includes(normalized))
    );

  const tabs: { id: Filter; label: string; show: boolean }[] = [
    { id: "all", label: "All", show: true },
    { id: "customers", label: "Customers", show: hasCustomers },
    { id: "enquiries", label: "My enquiries", show: hasEnquiries },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="px-5 pb-2 pt-6">
        <p className="truncate text-xl font-bold tracking-tight text-[#000]">{myName}</p>
        <label className="mt-4 flex items-center gap-2 rounded-lg bg-cream px-3 py-2">
          <Search size={16} className="shrink-0 text-muted-ink" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            aria-label="Search conversations"
            className="min-w-0 flex-1 bg-transparent text-sm text-charcoal outline-none placeholder:text-muted-ink"
          />
        </label>
      </div>

      <div className="flex items-center justify-between px-5 pb-1 pt-3">
        <h1 className="text-base font-bold text-charcoal">Messages</h1>
      </div>

      {(hasCustomers && hasEnquiries) && (
        <div className="flex gap-2 px-5 pb-2 pt-1" role="tablist" aria-label="Filter conversations">
          {tabs
            .filter((tab) => tab.show)
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                  filter === tab.id ? "bg-terracotta text-white" : "bg-cream text-charcoal hover:bg-sage-soft"
                }`}
              >
                {tab.label}
              </button>
            ))}
        </div>
      )}

      <ul className="min-h-0 flex-1 overflow-y-auto pb-3" aria-label="Conversations">
        {visible.length === 0 && (
          <li className="px-6 py-12 text-center text-sm text-muted-ink">
            {conversations.length === 0 ? (
              <>
                <span className="block text-base font-semibold text-charcoal">No messages yet</span>
                <span className="mt-1 block">Open a dress and tap “Chat with Seller” to start a conversation.</span>
              </>
            ) : (
              "No conversations match your search."
            )}
          </li>
        )}

        {visible.map((conversation) => {
          const isActive = conversation.id === activeId;
          const unread = conversation.unreadCount > 0;
          const typing = typingIn.has(conversation.id);
          const online = !conversation.blockedByMe && isOnline(conversation.otherUser, false, now);

          return (
            <li key={conversation.id}>
              <button
                type="button"
                onClick={() => onSelect(conversation.id)}
                aria-current={isActive ? "true" : undefined}
                className={`flex w-full items-center gap-3 px-5 py-2 text-left transition ${
                  isActive ? "bg-cream" : "hover:bg-ivory"
                }`}
              >
                <ChatAvatar user={conversation.otherUser} size="md" online={online} />
                <span className="min-w-0 flex-1">
                  <span className={`flex items-center gap-1.5 text-sm ${unread ? "font-bold" : "font-normal"} text-charcoal`}>
                    <span className="truncate">{conversation.otherUser.name}</span>
                    {conversation.myRole === "seller" && (
                      <span className="shrink-0 rounded bg-cream px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-muted-ink">
                        Customer
                      </span>
                    )}
                  </span>
                  <span className={`mt-0.5 flex items-center gap-1 text-[13px] ${unread ? "font-semibold text-charcoal" : "text-muted-ink"}`}>
                    {conversation.blockedByMe ? (
                      <span className="truncate italic">Blocked</span>
                    ) : typing ? (
                      <span className="truncate">Typing…</span>
                    ) : (
                      <span className="truncate">{previewText(conversation, myId)}</span>
                    )}
                    <span className="shrink-0">· {shortAge(conversation.lastMessageAt, now)}</span>
                  </span>
                  {conversation.dress && (
                    <span className="mt-0.5 block truncate text-xs text-[#a8a8a8]">{conversation.dress.title}</span>
                  )}
                </span>
                {unread && (
                  <span
                    aria-label={`${conversation.unreadCount} unread`}
                    className="h-2 w-2 shrink-0 rounded-full bg-terracotta"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
