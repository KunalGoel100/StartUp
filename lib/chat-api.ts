// Everything the chat screens need from Supabase.
// Database rules (who can read what, blocked words, edit window…) live in
// supabase/migrations/*chat*.sql — these calls just use them.

import { supabase } from "@/lib/supabase";
import type { ChatAttachment, ChatConversation, ChatMessage } from "@/lib/chat";
import { PERSONAL_INFO_LABELS, type PersonalInfoKind } from "@/lib/chat-safety";

const BUCKET = "chat-images";
const SIGNED_URL_SECONDS = 60 * 60;

type InboxRow = {
  id: string;
  my_role: "buyer" | "seller";
  other_user_id: string;
  other_user_name: string | null;
  other_user_avatar: string | null;
  other_user_city: string | null;
  other_user_last_seen_at: string | null;
  other_last_read_at: string | null;
  dress_id: string | null;
  dress_title: string | null;
  dress_price: string | null;
  dress_image: string | null;
  last_message_at: string;
  last_message_body: string | null;
  last_message_sender_id: string | null;
  last_message_has_photos: boolean;
  last_message_deleted: boolean;
  unread_count: number;
  blocked_by_me: boolean;
};

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  attachment_paths: string[];
  reply_to_id: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  kind: "text" | "greeting";
};

const MESSAGE_COLUMNS =
  "id, conversation_id, sender_id, body, attachment_paths, reply_to_id, created_at, edited_at, deleted_at, kind";

export async function getCurrentUserId() {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function loadInbox(): Promise<ChatConversation[]> {
  const { data, error } = await supabase.rpc("my_conversations");
  if (error) throw error;
  return ((data ?? []) as InboxRow[]).map((row) => ({
    id: row.id,
    myRole: row.my_role,
    otherUser: {
      id: row.other_user_id,
      name: row.other_user_name?.trim() || (row.my_role === "seller" ? "Customer" : "Maker"),
      avatarUrl: row.other_user_avatar || null,
      city: row.other_user_city || null,
      lastSeenAt: row.other_user_last_seen_at,
    },
    otherLastReadAt: row.other_last_read_at,
    dress: row.dress_id
      ? {
          id: row.dress_id,
          title: row.dress_title || "Dress",
          price: row.dress_price || "",
          imageUrl: row.dress_image,
        }
      : null,
    lastMessageAt: row.last_message_at,
    lastMessage: row.last_message_sender_id
      ? {
          body: row.last_message_body || "",
          senderId: row.last_message_sender_id,
          hasPhotos: row.last_message_has_photos,
          deleted: row.last_message_deleted,
        }
      : null,
    unreadCount: Number(row.unread_count) || 0,
    blockedByMe: row.blocked_by_me,
  }));
}

export async function startConversation(dressId: string) {
  const { data, error } = await supabase.rpc("start_conversation", { p_dress_id: dressId });
  if (error) throw error;
  return data as string;
}

// Private photos are opened with short-lived signed links.
const signedUrlCache = new Map<string, { url: string; expires: number }>();

async function signPaths(paths: string[]) {
  const now = Date.now();
  const missing = paths.filter((path) => {
    const cached = signedUrlCache.get(path);
    return !cached || cached.expires < now + 60_000;
  });
  if (missing.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(missing, SIGNED_URL_SECONDS);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) {
        signedUrlCache.set(item.path, { url: item.signedUrl, expires: now + SIGNED_URL_SECONDS * 1000 });
      }
    }
  }
}

export async function toChatMessages(rows: MessageRow[]): Promise<ChatMessage[]> {
  await signPaths(rows.flatMap((row) => row.attachment_paths ?? []));
  return rows.map((row) => ({
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body ?? "",
    attachments: (row.attachment_paths ?? []).map(
      (path): ChatAttachment => ({
        id: path,
        url: signedUrlCache.get(path)?.url ?? "",
        name: path.split("/").pop() || "photo",
      })
    ),
    createdAt: row.created_at,
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
    replyToId: row.reply_to_id,
    kind: row.kind ?? "text",
  }));
}

export async function loadMessages(conversationId: string, limit = 200) {
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return toChatMessages(((data ?? []) as MessageRow[]).reverse());
}

export async function loadMessage(messageId: string) {
  const { data, error } = await supabase.from("messages").select(MESSAGE_COLUMNS).eq("id", messageId).maybeSingle();
  if (error || !data) return null;
  return (await toChatMessages([data as MessageRow]))[0];
}

export async function sendMessage(options: {
  conversationId: string;
  myId: string;
  body: string;
  files: File[];
  replyToId: string | null;
}) {
  const paths: string[] = [];
  for (const file of options.files) {
    const path = `${options.conversationId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      contentType: file.type || "image/jpeg",
      upsert: false,
    });
    if (error) {
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
      throw new Error("A picture couldn't be uploaded. Please try again.");
    }
    paths.push(path);
  }

  const { data, error } = await supabase
    .from("messages")
    .insert({
      conversation_id: options.conversationId,
      sender_id: options.myId,
      body: options.body,
      attachment_paths: paths,
      reply_to_id: options.replyToId,
    })
    .select(MESSAGE_COLUMNS)
    .single();

  if (error) {
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    throw error;
  }
  return (await toChatMessages([data as MessageRow]))[0];
}

export async function editMessage(messageId: string, body: string) {
  const { error } = await supabase.rpc("edit_message", { p_message_id: messageId, p_body: body });
  if (error) throw error;
}

export async function deleteMessage(messageId: string) {
  const { data, error } = await supabase.rpc("delete_message", { p_message_id: messageId });
  if (error) throw error;
  const paths = (data as string[] | null) ?? [];
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
}

export async function markConversationRead(conversationId: string) {
  await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId });
}

export async function blockUser(myId: string, otherId: string) {
  const { error } = await supabase.from("user_blocks").insert({ blocker_id: myId, blocked_id: otherId });
  if (error && error.code !== "23505") throw error; // already blocked is fine
}

export async function unblockUser(myId: string, otherId: string) {
  const { error } = await supabase.from("user_blocks").delete().eq("blocker_id", myId).eq("blocked_id", otherId);
  if (error) throw error;
}

export async function reportConversation(conversationId: string, reason: string, details: string) {
  const { error } = await supabase.rpc("report_conversation", {
    p_conversation_id: conversationId,
    p_reason: reason,
    p_details: details,
  });
  if (error) throw error;
}

export async function touchLastSeen() {
  await supabase.rpc("touch_last_seen");
}

// Turns database errors into words people understand.
export function describeChatError(error: unknown): { safety?: string; message: string } {
  const raw: string =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : String(error ?? "");
  const personal = raw.match(/personal_info:(\w+)/);
  if (personal) {
    const label = PERSONAL_INFO_LABELS[personal[1] as PersonalInfoKind] ?? "personal details";
    return { safety: label, message: `This message looks like it contains ${label}.` };
  }
  if (raw.includes("blocked:")) return { message: "You can't send messages in this conversation." };
  if (raw.includes("rate_limited")) return { message: "You're sending messages too quickly. Please wait a moment." };
  if (raw.includes("edit_window")) return { message: "Messages can only be edited for 15 minutes after sending." };
  if (raw.includes("yourself about your own dress")) return { message: "This is your own dress, so there's no one to message." };
  if (raw.includes("Dress not found")) return { message: "This dress is no longer available." };
  if (/fetch|network/i.test(raw)) return { message: "You seem to be offline. Check your connection and try again." };
  return { message: raw || "Something went wrong. Please try again." };
}
