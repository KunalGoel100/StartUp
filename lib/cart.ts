import { supabase } from "@/lib/supabase";

export type CartItem = {
  dressId: string;
  size: string;
  quantity: number;
};

export const CART_UPDATED_EVENT = "atelier-folk-cart-updated";

export async function readCart(): Promise<CartItem[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return [];
  }

  const { data, error } = await supabase
    .from("cart_items")
    .select("*")
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }

  return (
    data?.map((item) => ({
      dressId: item.dress_id,
      size: item.size,
      quantity: item.quantity,
    })) || []
  );
}

export async function addCartItem(
  dressId: string,
  size: string
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Please login first");
  }

  const { data: existing, error: existingError } =
    await supabase
      .from("cart_items")
      .select("*")
      .eq("user_id", user.id)
      .eq("dress_id", dressId)
      .eq("size", size)
      .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing) {
    const { error } = await supabase
      .from("cart_items")
      .update({
        quantity: existing.quantity + 1,
      })
      .eq("id", existing.id);

    if (error) {
      throw new Error(error.message);
    }
  } else {
    const { error } = await supabase
      .from("cart_items")
      .insert({
        user_id: user.id,
        dress_id: dressId,
        size,
        quantity: 1,
      });

    if (error) {
      throw new Error(error.message);
    }
  }

  window.dispatchEvent(
    new Event(CART_UPDATED_EVENT)
  );
}

export async function updateCartItemQuantity(
  dressId: string,
  size: string,
  quantity: number
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Please login first");
  }

  if (quantity < 1) {
    quantity = 1;
  }

  const { error } = await supabase
    .from("cart_items")
    .update({
      quantity,
    })
    .eq("user_id", user.id)
    .eq("dress_id", dressId)
    .eq("size", size);

  if (error) {
    throw new Error(error.message);
  }

  window.dispatchEvent(
    new Event(CART_UPDATED_EVENT)
  );
}

export async function removeCartItem(
  dressId: string,
  size: string
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Please login first");
  }

  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("user_id", user.id)
    .eq("dress_id", dressId)
    .eq("size", size);

  if (error) {
    throw new Error(error.message);
  }

  window.dispatchEvent(
    new Event(CART_UPDATED_EVENT)
  );
}

export async function clearCart() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Please login first");
  }

  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }

  window.dispatchEvent(
    new Event(CART_UPDATED_EVENT)
  );
}

export async function getCartCount() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return 0;
  }

  const { data, error } = await supabase
    .from("cart_items")
    .select("quantity")
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }

  return (
    data?.reduce(
      (sum, item) => sum + item.quantity,
      0
    ) || 0
  );
}