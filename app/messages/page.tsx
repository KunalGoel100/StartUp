"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import SiteHeader from "@/components/SiteHeader";
import ConversationList from "@/components/chat/ConversationList";
import ChatWindow from "@/components/chat/ChatWindow";
import type { SendResult } from "@/components/chat/MessageComposer";
import { supabase } from "@/lib/supabase";
import type { ChatConversation, ChatMessage } from "@/lib/chat";
import {
  blockUser,
  deleteMessage,
  describeChatError,
  editMessage,
  getCurrentUserId,
  loadInbox,
  loadMessages,
  markConversationRead,
  reportConversation,
  sendMessage,
  startConversation,
  toChatMessages,
  unblockUser,
  type MessageRow,
} from "@/lib/chat-api";

type Status = "loading" | "signed-out" | "ready" | "error";

export default function MessagesPage() {
  const [status, setStatus] = useState<Status>("loading");
  const [pageError, setPageError] = useState("");
  const [myId, setMyId] = useState<string | null>(null);
  const [myName, setMyName] = useState("Messages");
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [typingIn, setTypingIn] = useState<Set<string>>(new Set());
  const [otherInChat, setOtherInChat] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;
  const myIdRef = useRef<string | null>(null);
  myIdRef.current = myId;
  const chatChannel = useRef<RealtimeChannel | null>(null);
  const lastTypingSent = useRef(0);
  const typingTimers = useRef(new Map<string, number>());
  const inboxRefreshTimer = useRef<number | null>(null);

  // The site header is fixed and its height changes with screen width,
  // so measure it and size the chat to fill the rest of the screen.
  const [headerHeight, setHeaderHeight] = useState(120);
  useEffect(() => {
    const nav = document.querySelector("nav");
    if (!nav) return;
    const update = () => setHeaderHeight(Math.ceil(nav.getBoundingClientRect().height));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshInbox = useCallback(async () => {
    try {
      const inbox = await loadInbox();
      setConversations((current) => {
        // Keep the open chat marked as read while you're looking at it.
        return inbox.map((c) => (c.id === activeIdRef.current ? { ...c, unreadCount: 0 } : c)).concat(
          current.filter((c) => c.id === activeIdRef.current && !inbox.some((i) => i.id === c.id))
        );
      });
    } catch (error) {
      console.error(error);
    }
  }, []);

  const scheduleInboxRefresh = useCallback(() => {
    if (inboxRefreshTimer.current) window.clearTimeout(inboxRefreshTimer.current);
    inboxRefreshTimer.current = window.setTimeout(() => void refreshInbox(), 400);
  }, [refreshInbox]);

  // 1. Who am I, and open the chat for ?dress=… or ?c=…
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const userId = await getCurrentUserId();
      if (cancelled) return;
      if (!userId) {
        setStatus("signed-out");
        return;
      }
      setMyId(userId);

      const { data: me } = await supabase.from("profiles").select("name").eq("id", userId).maybeSingle();
      if (me?.name) setMyName(me.name);

      const params = new URLSearchParams(window.location.search);
      let openId = params.get("c");
      const dressId = params.get("dress");
      if (dressId) {
        try {
          openId = await startConversation(dressId);
        } catch (error) {
          setPageError(describeChatError(error).message);
        }
      }
      if (dressId || params.get("c")) window.history.replaceState(null, "", "/messages");

      try {
        const inbox = await loadInbox();
        if (cancelled) return;
        setConversations(inbox);
        if (!openId && window.matchMedia("(min-width: 768px)").matches) openId = inbox[0]?.id ?? null;
        setActiveId(openId);
        setStatus("ready");
      } catch (error) {
        console.error(error);
        setPageError(describeChatError(error).message);
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Live updates for all my chats (the database only sends rows I'm allowed to see).
  useEffect(() => {
    if (!myId) return;
    const channel = supabase
      .channel(`inbox:${myId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, async (payload) => {
        const row = (payload.new ?? {}) as MessageRow;
        if (!row.id) return;
        if (row.conversation_id === activeIdRef.current) {
          const [message] = await toChatMessages([row]);
          setMessages((current) => {
            const exists = current.some((m) => m.id === message.id);
            return exists ? current.map((m) => (m.id === message.id ? message : m)) : [...current, message];
          });
          if (row.sender_id !== myIdRef.current) {
            void markConversationRead(row.conversation_id);
            clearTyping(row.conversation_id);
          }
        } else if (row.sender_id !== myIdRef.current) {
          clearTyping(row.conversation_id);
        }
        scheduleInboxRefresh();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations" }, () => {
        scheduleInboxRefresh();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId, scheduleInboxRefresh]);

  function clearTyping(conversationId: string) {
    const timer = typingTimers.current.get(conversationId);
    if (timer) window.clearTimeout(timer);
    typingTimers.current.delete(conversationId);
    setTypingIn((current) => {
      if (!current.has(conversationId)) return current;
      const next = new Set(current);
      next.delete(conversationId);
      return next;
    });
  }

  // 3. Open a chat: load its messages, mark it read, join its private channel
  //    for "typing…" and "Active now".
  useEffect(() => {
    if (!activeId || !myId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setMessagesLoading(true);
    setMessages([]);
    setOtherInChat(false);
    loadMessages(activeId)
      .then((loaded) => {
        if (!cancelled) setMessages(loaded);
      })
      .catch((error) => console.error(error))
      .finally(() => {
        if (!cancelled) setMessagesLoading(false);
      });
    void markConversationRead(activeId);
    setConversations((current) => current.map((c) => (c.id === activeId ? { ...c, unreadCount: 0 } : c)));

    let channel: RealtimeChannel | null = null;
    (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase.channel(`chat:${activeId}`, {
        config: { private: true, presence: { key: myId }, broadcast: { self: false } },
      });
      channel
        .on("presence", { event: "sync" }, () => {
          const state = channel!.presenceState();
          setOtherInChat(Object.keys(state).some((key) => key !== myId));
        })
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          const conversationId = activeId;
          if (payload?.userId === myId) return;
          setTypingIn((current) => new Set(current).add(conversationId));
          const old = typingTimers.current.get(conversationId);
          if (old) window.clearTimeout(old);
          typingTimers.current.set(
            conversationId,
            window.setTimeout(() => clearTyping(conversationId), 4000)
          );
        })
        .subscribe(async (state) => {
          if (state === "SUBSCRIBED") await channel!.track({ online_at: new Date().toISOString() });
        });
      chatChannel.current = channel;
    })();

    return () => {
      cancelled = true;
      chatChannel.current = null;
      if (channel) void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, myId]);

  const active = conversations.find((c) => c.id === activeId) ?? null;

  function handleTyping() {
    const nowMs = Date.now();
    if (nowMs - lastTypingSent.current < 2500 || !chatChannel.current) return;
    lastTypingSent.current = nowMs;
    void chatChannel.current.send({ type: "broadcast", event: "typing", payload: { userId: myId } });
  }

  async function handleSend(body: string, files: File[], replyToId: string | null): Promise<SendResult> {
    if (!activeId || !myId) return { ok: false, message: "Please sign in again." };
    const tempId = `temp-${crypto.randomUUID()}`;
    const previews = files.map((file) => ({ id: tempId + file.name, url: URL.createObjectURL(file), name: file.name }));
    setMessages((current) => [
      ...current,
      {
        id: tempId,
        conversationId: activeId,
        senderId: myId,
        body,
        attachments: previews,
        createdAt: new Date().toISOString(),
        editedAt: null,
        deletedAt: null,
        replyToId,
        kind: "text",
        pending: "sending",
      },
    ]);
    try {
      const saved = await sendMessage({ conversationId: activeId, myId, body, files, replyToId });
      setMessages((current) => {
        const withoutTemp = current.filter((m) => m.id !== tempId);
        return withoutTemp.some((m) => m.id === saved.id) ? withoutTemp : [...withoutTemp, saved];
      });
      scheduleInboxRefresh();
      return { ok: true };
    } catch (error) {
      setMessages((current) => current.filter((m) => m.id !== tempId));
      const described = describeChatError(error);
      return { ok: false, safety: described.safety, message: described.message };
    } finally {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    }
  }

  async function handleEdit(messageId: string, body: string): Promise<SendResult> {
    try {
      await editMessage(messageId, body);
      setMessages((current) =>
        current.map((m) => (m.id === messageId ? { ...m, body, editedAt: new Date().toISOString() } : m))
      );
      return { ok: true };
    } catch (error) {
      const described = describeChatError(error);
      return { ok: false, safety: described.safety, message: described.message };
    }
  }

  async function handleDelete(messageId: string) {
    try {
      await deleteMessage(messageId);
      setMessages((current) =>
        current.map((m) =>
          m.id === messageId ? { ...m, body: "", attachments: [], deletedAt: new Date().toISOString() } : m
        )
      );
      scheduleInboxRefresh();
    } catch (error) {
      window.alert(describeChatError(error).message);
    }
  }

  async function handleToggleBlock() {
    if (!active || !myId) return;
    try {
      if (active.blockedByMe) await unblockUser(myId, active.otherUser.id);
      else await blockUser(myId, active.otherUser.id);
      setConversations((current) =>
        current.map((c) => (c.otherUser.id === active.otherUser.id ? { ...c, blockedByMe: !active.blockedByMe } : c))
      );
    } catch (error) {
      window.alert(describeChatError(error).message);
    }
  }

  async function handleReport(reason: string, details: string) {
    if (!activeId) return false;
    try {
      await reportConversation(activeId, reason, details);
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  return (
    <>
      <SiteHeader />
      <main
        style={{ "--header-h": `${headerHeight}px` } as React.CSSProperties}
        className="bg-[#fafafa] px-0 pb-0 pt-[var(--header-h)] text-black sm:px-4 sm:pb-4 sm:pt-[calc(var(--header-h)+0.75rem)] lg:px-8"
      >
        <div className="mx-auto grid h-[calc(100dvh-var(--header-h))] max-w-6xl overflow-hidden border-[#dbdbdb] bg-white sm:h-[calc(100dvh-var(--header-h)-1.75rem)] sm:rounded-xl sm:border md:grid-cols-[minmax(300px,380px)_1fr]">
          {status === "loading" && (
            <div className="col-span-full flex items-center justify-center text-sm text-[#737373]">Loading messages…</div>
          )}

          {status === "signed-out" && (
            <CenteredMessage
              title="Log in to see your messages"
              text="Chat privately with makers about sizes, fabric and custom changes."
              action={{ href: "/login", label: "Log in" }}
            />
          )}

          {status === "error" && (
            <CenteredMessage
              title="Messages couldn't be loaded"
              text={pageError || "Please refresh the page to try again."}
            />
          )}

          {status === "ready" && myId && (
            <>
              <aside className={`min-h-0 border-r border-[#dbdbdb] ${active ? "hidden md:block" : "block"}`}>
                {pageError && (
                  <p role="alert" className="mx-4 mt-4 rounded-lg bg-[#fff1f2] px-3 py-2 text-sm text-[#b4232f]">
                    {pageError}
                  </p>
                )}
                <ConversationList
                  conversations={conversations}
                  activeId={activeId}
                  myId={myId}
                  myName={myName}
                  typingIn={typingIn}
                  now={now}
                  onSelect={setActiveId}
                />
              </aside>

              <section className={`min-h-0 ${active ? "block" : "hidden md:block"}`}>
                {active ? (
                  <ChatWindow
                    conversation={active}
                    messages={messages}
                    loading={messagesLoading}
                    myId={myId}
                    now={now}
                    otherIsTyping={typingIn.has(active.id)}
                    otherInChat={otherInChat}
                    onBack={() => setActiveId(null)}
                    onSend={handleSend}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    onReport={handleReport}
                    onToggleBlock={handleToggleBlock}
                    onTyping={handleTyping}
                  />
                ) : (
                  <CenteredMessage
                    icon
                    title="Your messages"
                    text="Send private messages to a maker about a dress you love."
                    action={{ href: "/#discover", label: "Browse dresses" }}
                  />
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}

function CenteredMessage({
  icon,
  title,
  text,
  action,
}: {
  icon?: boolean;
  title: string;
  text: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="col-span-full flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
      {icon && (
        <span className="mb-2 flex h-24 w-24 items-center justify-center rounded-full border-2 border-black">
          <MessageCircle size={46} strokeWidth={1.4} />
        </span>
      )}
      <p className="text-xl font-normal text-black">{title}</p>
      <p className="max-w-xs text-sm text-[#737373]">{text}</p>
      {action && (
        <Link
          href={action.href}
          className="mt-3 rounded-lg bg-[#0095f6] px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-[#1877f2]"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
