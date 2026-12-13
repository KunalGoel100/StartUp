// Chat types, helpers and DEMO data.
//
// The chat screens are built against these types. Right now they run on the
// demo data below so the interface can be reviewed without a database.
// When the Supabase tables (conversations, messages) are added, only the
// data-loading parts change; the components stay the same.

export type ChatUser = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  city?: string | null;
  isOnline: boolean;
  lastSeenAt: string | null; // ISO time, used when offline
};

export type ChatAttachment = {
  id: string;
  url: string;
  name: string;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  attachments: ChatAttachment[];
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  status: "sending" | "sent" | "read";
  replyToId?: string | null;
};

export type ChatConversation = {
  id: string;
  otherUser: ChatUser;
  dress: {
    id: string;
    title: string;
    price: string;
    imageUrl?: string | null;
  } | null;
  unreadCount: number;
  isTyping: boolean;
  blockedByMe?: boolean;
};

// Suggestions shown in an empty conversation.
export const QUICK_REPLIES = [
  "Is this dress still available?",
  "Can you customise the size?",
  "What fabric is it made of?",
  "How long will it take to make?",
];

export const DEMO_ME_ID = "me";

// Limits for picture uploads (also enforce these in the storage bucket later).
export const MAX_IMAGES_PER_MESSAGE = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// How long after sending a message it can still be edited.
export const EDIT_WINDOW_MS = 15 * 60 * 1000;

export function canEditMessage(message: ChatMessage, myId: string, now = Date.now()) {
  return (
    message.senderId === myId &&
    !message.deletedAt &&
    message.body.trim().length > 0 &&
    now - new Date(message.createdAt).getTime() < EDIT_WINDOW_MS
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function formatDayLabel(iso: string, now = new Date()) {
  const date = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return date.toLocaleDateString([], { weekday: "long" });
  return date.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

export function formatListTime(iso: string, now = new Date()) {
  const label = formatDayLabel(iso, now);
  if (label === "Today") return formatTime(iso);
  if (label === "Yesterday") return label;
  return new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" });
}

export function presenceLabel(user: ChatUser, isTyping: boolean, now = Date.now()) {
  if (isTyping) return "typing…";
  if (user.isOnline) return "Online";
  if (!user.lastSeenAt) return "Offline";
  const minutes = Math.floor((now - new Date(user.lastSeenAt).getTime()) / 60_000);
  if (minutes < 1) return "Last seen just now";
  if (minutes < 60) return `Last seen ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours} h ago`;
  return `Last seen ${formatDayLabel(user.lastSeenAt).toLowerCase()}`;
}

export function previewText(message: ChatMessage | undefined, myId: string) {
  if (!message) return "No messages yet";
  const prefix = message.senderId === myId ? "You: " : "";
  if (message.deletedAt) return `${prefix}Message deleted`;
  if (message.body.trim()) return prefix + message.body.trim();
  const count = message.attachments.length;
  return `${prefix}📷 ${count === 1 ? "Photo" : `${count} photos`}`;
}

// ---------------------------------------------------------------------------
// Demo data (times are relative to "now" so the screens always look fresh)
// ---------------------------------------------------------------------------

const minutesAgo = (now: number, m: number) => new Date(now - m * 60_000).toISOString();

export function createDemoData(now = Date.now()) {
  const conversations: ChatConversation[] = [
    {
      id: "c-meera",
      otherUser: {
        id: "u-meera",
        name: "Meera Kapoor",
        city: "New Delhi",
        isOnline: true,
        lastSeenAt: null,
      },
      dress: {
        id: "petal-03",
        title: "Petal No. 03",
        price: "₹7,400",
        imageUrl: "https://placehold.co/160x200/e3c7c0/7a5a5b?text=Petal",
      },
      unreadCount: 2,
      isTyping: false,
    },
    {
      id: "c-aisha",
      otherUser: {
        id: "u-aisha",
        name: "Aisha Verma",
        city: "Mumbai",
        isOnline: false,
        lastSeenAt: minutesAgo(now, 42),
      },
      dress: {
        id: "linen-study",
        title: "The Linen Study",
        price: "₹4,800",
        imageUrl: "https://placehold.co/160x200/ddd5c5/5d6a57?text=Linen",
      },
      unreadCount: 0,
      isTyping: false,
    },
    {
      id: "c-sophia",
      otherUser: {
        id: "u-sophia",
        name: "Sophia Rao",
        city: "Hyderabad",
        isOnline: false,
        lastSeenAt: minutesAgo(now, 60 * 26),
      },
      dress: {
        id: "dusk-collection",
        title: "Dusk Collection",
        price: "₹6,200",
        imageUrl: "https://placehold.co/160x200/c6b8ad/4f4946?text=Dusk",
      },
      unreadCount: 0,
      isTyping: false,
    },
  ];

  const msg = (
    id: string,
    conversationId: string,
    senderId: string,
    body: string,
    minutes: number,
    extra: Partial<ChatMessage> = {}
  ): ChatMessage => ({
    id,
    conversationId,
    senderId,
    body,
    attachments: [],
    createdAt: minutesAgo(now, minutes),
    editedAt: null,
    deletedAt: null,
    status: "read",
    ...extra,
  });

  const messages: ChatMessage[] = [
    // Meera — active conversation with a photo and an edited message
    msg("m1", "c-meera", DEMO_ME_ID, "Hi Meera! I love Petal No. 03. Is it available in size S?", 60 * 25),
    msg("m2", "c-meera", "u-meera", "Hello! Thank you so much 🌸 Yes, I can make it in S. It takes about 18 days.", 60 * 24.8),
    msg("m3", "c-meera", DEMO_ME_ID, "Lovely. Could you share a close-up of the fabric?", 60 * 24.5),
    msg("m4", "c-meera", "u-meera", "Here is the cotton-silk up close:", 35, {
      attachments: [
        { id: "a1", url: "https://placehold.co/600x450/e3c7c0/7a5a5b?text=Fabric+close-up", name: "fabric.jpg" },
        { id: "a2", url: "https://placehold.co/600x450/d7b7b0/6b4f50?text=Panel+detail", name: "panel.jpg" },
      ],
    }),
    msg("m5", "c-meera", DEMO_ME_ID, "That looks beautiful. Can the sleeves be a little longer?", 12, {
      editedAt: minutesAgo(now, 11),
    }),
    msg("m6", "c-meera", "u-meera", "Of course! I can add 3 cm at no extra cost.", 6, { status: "sent" }),
    msg("m7", "c-meera", "u-meera", "Shall I start on it this week?", 5, { status: "sent" }),

    // Aisha
    msg("m8", "c-aisha", DEMO_ME_ID, "Does the linen shrink after washing?", 60 * 3),
    msg("m9", "c-aisha", "u-aisha", "It's pre-washed, so it won't shrink. Just wash cold and dry in shade.", 60 * 2.5),
    msg("m10", "c-aisha", DEMO_ME_ID, "Perfect, thank you!", 50, { status: "read" }),

    // Sophia
    msg("m11", "c-sophia", "u-sophia", "Hi! Your order is packed and ships tomorrow 📦", 60 * 27),
    msg("m12", "c-sophia", DEMO_ME_ID, "Yay, thanks Sophia!", 60 * 26.5, { deletedAt: null }),
  ];

  return { conversations, messages };
}

export const DEMO_AUTO_REPLIES = [
  "Thank you! Let me check and get back to you shortly.",
  "Sounds good 😊",
  "Yes, that's possible. I'll share a photo once it's ready.",
  "Great question! It's fully lined, so it isn't see-through.",
];
