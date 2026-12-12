import { supabase } from "@/lib/supabase";

export type DressCategory = {
  id: string;
  name: string;
};

export async function getDressCategories(): Promise<DressCategory[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name")
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Couldn't load dress categories: ${error.message}`);
  }

  return data || [];
}

export async function getBrowsableDressCategories(): Promise<DressCategory[]> {
  const [categoryResult, dressCategoryResult] = await Promise.all([
    supabase.from("categories").select("id, name"),
    supabase.from("dresses").select("category"),
  ]);

  if (categoryResult.error) {
    throw new Error(
      `Couldn't load dress categories: ${categoryResult.error.message}`
    );
  }
  if (dressCategoryResult.error) {
    throw new Error(
      `Couldn't load categories used by dresses: ${dressCategoryResult.error.message}`
    );
  }

  const categoriesByName = new Map<string, DressCategory>();
  (categoryResult.data || []).forEach((category) => {
    categoriesByName.set(category.name.trim().toLowerCase(), category);
  });
  (dressCategoryResult.data || []).forEach(({ category }) => {
    const name = category?.trim() || "Handmade Dresses";
    const key = name.toLowerCase();
    if (!categoriesByName.has(key)) {
      categoriesByName.set(key, { id: `existing-${key}`, name });
    }
  });

  return Array.from(categoriesByName.values()).sort((first, second) =>
    first.name.localeCompare(second.name)
  );
}
