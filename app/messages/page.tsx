"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import ConversationList from "@/components/chat/ConversationList";
import ChatWindow from "@/components/chat/ChatWindow";
import {
  createDemoData,
  DEMO_AUTO_REPLIES,
  DEMO_ME_ID,
  type ChatConversation,
  type ChatMessage,
} from "@/lib/chat";

// DEMO MODE: everything on this page runs in the browser with sample data so
// the interface can be reviewed. Nothing is saved or sent to anyone yet.
// The Supabase version will replace the handlers below (send / edit / delete /
// upload / presence) with real database, storage and realtime calls.

export default function MessagesPage() {
  const [ready, setReady] = useState(false);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const timers = useRef<number[]>([]);
  const objectUrls = useRef<string[]>([]);
  const replyIndex = useRef(0);
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;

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

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  // Load demo data after mount (times depend on the viewer's clock).
  useEffect(() => {
    const demo = createDemoData();
    let convs = demo.conversations;
    let openId: string | null = window.matchMedia("(min-width: 768px)").matches
      ? convs[0]?.id ?? null
      : null;

    // Arriving from a dress page: /messages?dress=…&title=…&seller=…&size=…
    const params = new URLSearchParams(window.location.search);
    const dressId = params.get("dress");
    if (dressId) {
      const title = params.get("title") || "this dress";
      const size = params.get("size");
      const existing = convs.find((c) => c.dress?.id === dressId);
      if (existing) {
        openId = existing.id;
      } else {
        const newConversation: ChatConversation = {
          id: `c-${dressId}`,
          otherUser: {
            id: `u-${dressId}`,
            name: params.get("seller") || "The maker",
            isOnline: true,
            lastSeenAt: null,
          },
          dress: {
            id: dressId,
            title,
            price: params.get("price") || "",
            imageUrl: params.get("image"),
          },
          unreadCount: 0,
          isTyping: false,
        };
        convs = [newConversation, ...convs];
        openId = newConversation.id;
      }
      setDraft(`Hi! I'm interested in “${title}”${size ? ` in size ${size}` : ""}. `);
    }

    setConversations(convs);
    setMessages(demo.messages);
    setActiveId(openId);
    setReady(true);

    const pendingTimers = timers.current;
    const urls = objectUrls.current;
    return () => {
      pendingTimers.forEach((t) => window.clearTimeout(t));
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Opening a conversation remembers where the unread messages start
  // (for the "New messages" line) and then marks it as read.
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);
  useEffect(() => {
    if (!activeId) return;
    const conversation = conversations.find((c) => c.id === activeId);
    const unread = conversation?.unreadCount ?? 0;
    if (unread > 0) {
      const theirs = messages.filter((m) => m.conversationId === activeId && m.senderId !== DEMO_ME_ID);
      setFirstUnreadId(theirs[theirs.length - unread]?.id ?? null);
    } else {
      setFirstUnreadId(null);
    }
    setConversations((current) =>
      current.map((c) => (c.id === activeId && c.unreadCount ? { ...c, unreadCount: 0 } : c))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, ready]);

  const lastMessages = useMemo(() => {
    const result: Record<string, ChatMessage | undefined> = {};
    for (const message of messages) result[message.conversationId] = message;
    return result;
  }, [messages]);

  const active = conversations.find((c) => c.id === activeId) ?? null;
  const activeMessages = useMemo(
    () => messages.filter((m) => m.conversationId === activeId),
    [messages, activeId]
  );

  const patchConversation = useCallback((id: string, patch: Partial<ChatConversation>) => {
    setConversations((current) => current.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const patchOtherUser = useCallback((id: string, patch: Partial<ChatConversation["otherUser"]>) => {
    setConversations((current) =>
      current.map((c) => (c.id === id ? { ...c, otherUser: { ...c.otherUser, ...patch } } : c))
    );
  }, []);

  // Demo only: pretend the other person reads the message and answers.
  const simulateReply = useCallback(
    (conversationId: string) => {
      const conversation = conversations.find((c) => c.id === conversationId);
      if (conversation?.blockedByMe) return;
      const wasOnline = conversation?.otherUser.isOnline ?? true;
      const comeOnlineDelay = wasOnline ? 0 : 2500;

      if (!wasOnline) later(() => patchOtherUser(conversationId, { isOnline: true, lastSeenAt: null }), comeOnlineDelay);

      later(() => {
        setMessages((current) =>
          current.map((m) =>
            m.conversationId === conversationId && m.senderId === DEMO_ME_ID && m.status !== "sending"
              ? { ...m, status: "read" }
              : m
          )
        );
        patchConversation(conversationId, { isTyping: true });
      }, comeOnlineDelay + 1200);

      later(() => {
        const body = DEMO_AUTO_REPLIES[replyIndex.current++ % DEMO_AUTO_REPLIES.length];
        setMessages((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            conversationId,
            senderId: conversation?.otherUser.id ?? "other",
            body,
            attachments: [],
            createdAt: new Date().toISOString(),
            editedAt: null,
            deletedAt: null,
            status: "sent",
          },
        ]);
        setConversations((current) =>
          current.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  isTyping: false,
                  // A reply in a chat you are not looking at shows as unread.
                  unreadCount: c.id === activeIdRef.current ? 0 : c.unreadCount + 1,
                }
              : c
          )
        );
      }, comeOnlineDelay + 3600);
    },
    [conversations, later, patchConversation, patchOtherUser]
  );

  function handleSend(body: string, files: File[], replyToId: string | null) {
    if (!activeId) return;
    const attachments = files.map((file) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.push(url);
      return { id: crypto.randomUUID(), url, name: file.name };
    });
    const id = crypto.randomUUID();
    setMessages((current) => [
      ...current,
      {
        id,
        conversationId: activeId,
        senderId: DEMO_ME_ID,
        body,
        attachments,
        createdAt: new Date().toISOString(),
        editedAt: null,
        deletedAt: null,
        status: "sending",
        replyToId,
      },
    ]);
    setDraft("");
    later(
      () => setMessages((current) => current.map((m) => (m.id === id ? { ...m, status: "sent" } : m))),
      attachments.length ? 900 : 400
    );
    simulateReply(activeId);
  }

  function handleEdit(messageId: string, body: string) {
    setMessages((current) =>
      current.map((m) => (m.id === messageId ? { ...m, body, editedAt: new Date().toISOString() } : m))
    );
  }

  function handleDelete(messageId: string) {
    setMessages((current) =>
      current.map((m) =>
        m.id === messageId ? { ...m, body: "", attachments: [], deletedAt: new Date().toISOString() } : m
      )
    );
  }

  function handleToggleBlock() {
    if (!activeId) return;
    setConversations((current) =>
      current.map((c) =>
        c.id === activeId ? { ...c, blockedByMe: !c.blockedByMe, isTyping: false } : c
      )
    );
  }

  // Demo only: the real version saves the report for the safety team to review.
  const [reports, setReports] = useState<{ conversationId: string; reason: string; details: string }[]>([]);
  function handleReport(reason: string, details: string) {
    if (!activeId) return;
    setReports((current) => [...current, { conversationId: activeId, reason, details }]);
  }
  void reports;

  const totalUnread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <>
      <SiteHeader />
      <main
        style={{ "--header-h": `${headerHeight}px` } as React.CSSProperties}
        className="bg-[#f8f7f3] px-0 pb-0 pt-[var(--header-h)] text-[#252823] sm:px-4 sm:pb-4 sm:pt-[calc(var(--header-h)+0.75rem)] lg:px-8"
      >
        <div className="mx-auto mb-2 hidden h-6 max-w-6xl items-center justify-between px-1 md:flex">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#879080]">
            Inbox{totalUnread > 0 ? ` · ${totalUnread} unread` : ""}
          </p>
          <p className="rounded-full border border-[#e8dcc6] bg-[#fbf6ec] px-3 py-1 text-[11px] text-[#8a6d3f]">
            Preview with demo data. Messages aren’t saved yet
          </p>
        </div>

        <div className="mx-auto grid h-[calc(100dvh-var(--header-h))] max-w-6xl overflow-hidden border-black/5 bg-white sm:h-[calc(100dvh-var(--header-h)-1.75rem)] sm:rounded-[1.75rem] sm:border sm:shadow-[0_20px_60px_rgba(42,49,39,0.07)] md:h-[calc(100dvh-var(--header-h)-3.75rem)] md:grid-cols-[minmax(280px,340px)_1fr]">
          {!ready ? (
            <div className="col-span-full flex items-center justify-center text-sm text-[#71786e]">
              Loading messages…
            </div>
          ) : (
            <>
              <aside
                className={`min-h-0 border-r border-black/5 ${active ? "hidden md:block" : "block"}`}
              >
                <ConversationList
                  conversations={conversations}
                  lastMessages={lastMessages}
                  activeId={activeId}
                  myId={DEMO_ME_ID}
                  onSelect={setActiveId}
                />
              </aside>

              <section className={`min-h-0 ${active ? "block" : "hidden md:block"}`}>
                {active ? (
                  <ChatWindow
                    conversation={active}
                    messages={activeMessages}
                    myId={DEMO_ME_ID}
                    initialDraft={draft}
                    onBack={() => setActiveId(null)}
                    onSend={handleSend}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    onReport={handleReport}
                    onToggleBlock={handleToggleBlock}
                    firstUnreadId={firstUnreadId}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#f3f1ea] p-8 text-center">
                    <MessageCircle size={34} className="text-[#a5ab9f]" />
                    <p className="text-lg font-medium text-[#2f312d]">Your conversations</p>
                    <p className="max-w-xs text-sm text-[#71786e]">
                      Pick a conversation to chat with a maker about sizes, fabric or custom changes.
                    </p>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}
