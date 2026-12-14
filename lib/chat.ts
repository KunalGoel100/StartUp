// Chat types and display helpers. Data loading lives in lib/chat-api.ts.

export type ChatUser = {
  id: string;
  name: string;
  avatarUrl: string | null;
  city: string | null;
  lastSeenAt: string | null;
};

export type ChatAttachment = {
  id: string; // storage path
  url: string; // short-lived signed link (or a local preview while sending)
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
  replyToId: string | null;
  kind: "text" | "greeting";
  // Only for a message this browser is still sending.
  pending?: "sending";
};

export type ChatConversation = {
  id: string;
  myRole: "buyer" | "seller";
  otherUser: ChatUser;
  otherLastReadAt: string | null;
  dress: { id: string; title: string; price: string; imageUrl: string | null } | null;
  lastMessageAt: string;
  lastMessage: {
    body: string;
    senderId: string;
    hasPhotos: boolean;
    deleted: boolean;
  } | null;
  unreadCount: number;
  blockedByMe: boolean;
};

// Limits for picture uploads (the storage bucket enforces them too).
export const MAX_IMAGES_PER_MESSAGE = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// How long after sending a message it can still be edited (also enforced in the database).
export const EDIT_WINDOW_MS = 15 * 60 * 1000;
// Someone counts as "Active now" if seen in the last 2 minutes.
export const ONLINE_WINDOW_MS = 2 * 60 * 1000;

export function canEditMessage(message: ChatMessage, myId: string, now = Date.now()) {
  return (
    message.senderId === myId &&
    message.kind === "text" &&
    !message.deletedAt &&
    !message.pending &&
    message.body.trim().length > 0 &&
    now - new Date(message.createdAt).getTime() < EDIT_WINDOW_MS
  );
}

export function isOnline(user: ChatUser, inChatNow: boolean, now = Date.now()) {
  if (inChatNow) return true;
  return Boolean(user.lastSeenAt && now - new Date(user.lastSeenAt).getTime() < ONLINE_WINDOW_MS);
}

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dayDiff(iso: string, now = new Date()) {
  const date = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((startOf(now) - startOf(date)) / 86_400_000);
}

// "6:04 PM", "Yesterday 6:04 PM", "Mon 6:04 PM", "12 Dec 2026, 6:04 PM"
export function formatSeparator(iso: string, now = new Date()) {
  const days = dayDiff(iso, now);
  const time = formatTime(iso);
  if (days === 0) return time;
  if (days === 1) return `Yesterday ${time}`;
  if (days < 7) return `${new Date(iso).toLocaleDateString([], { weekday: "short" })} ${time}`;
  return `${new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}, ${time}`;
}

// Instagram-style short age: "now", "5m", "3h", "2d", "4w"
export function shortAge(iso: string, now = Date.now()) {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
}

export function activityLabel(user: ChatUser, inChatNow: boolean, isTyping: boolean, now = Date.now()) {
  if (isTyping) return "Typing…";
  if (isOnline(user, inChatNow, now)) return "Active now";
  if (!user.lastSeenAt) return "";
  const age = shortAge(user.lastSeenAt, now);
  return age === "now" ? "Active now" : `Active ${age} ago`;
}

export function previewText(conversation: ChatConversation, myId: string) {
  const last = conversation.lastMessage;
  if (!last) return "Say hello 👋";
  const mine = last.senderId === myId;
  if (last.deleted) return mine ? "You unsent a message" : "Unsent a message";
  const prefix = mine ? "You: " : "";
  if (last.body.trim()) return prefix + last.body.trim();
  return mine ? "You sent a photo" : "Sent a photo";
}

export function formatPrice(price: string | null | undefined) {
  if (!price) return "";
  const value = Number(price);
  return Number.isFinite(value) ? `₹${value.toLocaleString("en-IN")}` : price;
}
