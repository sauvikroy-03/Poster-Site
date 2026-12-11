import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  buildCustomPosterPriceMap,
  type CustomPosterPriceMap,
  type CustomPosterTier,
} from "@/lib/custom-poster";

export async function getCustomPosterTiers(options?: {
  includeInactive?: boolean;
}): Promise<CustomPosterTier[]> {
  try {
    const admin = getSupabaseAdmin();
    let query = admin
      .from("custom_poster_data")
      .select(
        "id, size_id, label, width_mm, height_mm, single_price, split_ok, split_price, sort_order, is_active"
      )
      .order("sort_order", { ascending: true })
      .order("width_mm", { ascending: false });

    if (!options?.includeInactive) {
      query = query.eq("is_active", true);
    }

    const { data, error } = await query;

    if (error) {
      console.error("❌ Failed to fetch custom_poster_data:", error.message);
      return [];
    }

    return (data ?? []).map((row) => ({
      id: row.id,
      size_id: row.size_id,
      label: row.label,
      width_mm: Number(row.width_mm),
      height_mm: Number(row.height_mm),
      single_price: Number(row.single_price),
      split_ok: Boolean(row.split_ok),
      split_price:
        row.split_price !== null && row.split_price !== undefined
          ? Number(row.split_price)
          : null,
      sort_order: Number(row.sort_order ?? 0),
      is_active: Boolean(row.is_active),
    }));
  } catch (err) {
    console.error("❌ Custom poster DB loader error:", err);
    return [];
  }
}

export async function getCustomPosterPriceMap(options?: {
  includeInactive?: boolean;
}): Promise<CustomPosterPriceMap> {
  const tiers = await getCustomPosterTiers(options);
  return buildCustomPosterPriceMap(tiers);
}
