import { getCurrentUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export const WISHLIST_UPDATED_EVENT = "atelier-folk-wishlist-updated";

export async function readWishlistDressIds(): Promise<string[]> {
  const user = await getCurrentUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("wishlist")
    .select("dress_id")
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  return (data || []).map((item) => String(item.dress_id));
}

export async function addWishlistItem(dressId: string) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Please login first");

  const { data: existingItem, error: existingItemError } = await supabase
    .from("wishlist")
    .select("id")
    .eq("user_id", user.id)
    .eq("dress_id", dressId)
    .limit(1)
    .maybeSingle();

  if (existingItemError) throw new Error(existingItemError.message);

  if (!existingItem) {
    const { error } = await supabase.from("wishlist").insert({
      user_id: user.id,
      dress_id: dressId,
    });

    if (error) throw new Error(error.message);
  }

  window.dispatchEvent(new Event(WISHLIST_UPDATED_EVENT));
}

export async function removeWishlistItem(dressId: string) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Please login first");

  const { error } = await supabase
    .from("wishlist")
    .delete()
    .eq("user_id", user.id)
    .eq("dress_id", dressId);

  if (error) throw new Error(error.message);
  window.dispatchEvent(new Event(WISHLIST_UPDATED_EVENT));
}
