import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  DEFAULT_DELIVERY_SETTINGS,
  type DeliverySettings,
} from "@/lib/coupons-shared";

export async function getDeliverySettings(): Promise<DeliverySettings> {
  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("store_settings")
      .select("delivery_charge, free_delivery_threshold, is_delivery_active")
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("❌ Failed to fetch store_settings:", error.message);
      return DEFAULT_DELIVERY_SETTINGS;
    }

    if (!data) {
      return DEFAULT_DELIVERY_SETTINGS;
    }

    return {
      delivery_charge: Number(data.delivery_charge ?? DEFAULT_DELIVERY_SETTINGS.delivery_charge),
      free_delivery_threshold:
        data.free_delivery_threshold !== null &&
        data.free_delivery_threshold !== undefined
          ? Number(data.free_delivery_threshold)
          : null,
      is_delivery_active: Boolean(data.is_delivery_active),
    };
  } catch (err) {
    console.error("❌ Store settings loader error:", err);
    return DEFAULT_DELIVERY_SETTINGS;
  }
}
