// app/api/myorders/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getAuthedClient } from "@/lib/supabase-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const CANCELLABLE_STATUSES = ["pending", "confirmed", "processing"] as const;
type CancellableStatus = (typeof CANCELLABLE_STATUSES)[number];

export async function GET() {
  try {
    const supabase = await getAuthedClient();

    if (!supabase) {
      return NextResponse.json(
        { success: false, message: "Server configuration error: Missing environment variables." },
        { status: 500 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, message: "You must be signed in to view orders." },
        { status: 401 }
      );
    }

    const admin = getSupabaseAdmin();

    const { data, error } = await admin
      .from("orders")
      .select(`
        order_id,
        order_number,
        status,
        payment_status,
        subtotal,
        delivery_charge,
        discount_amount,
        total_amount,
        shipping_address,
        awb_number,
        coupon_code,
        discount_details,
        placed_at,
        order_items (
          order_item_id,
          product_id,
          variant_id,
          prod_name,
          prod_image,
          prod_size,
          prod_material,
          sku,
          unit_price,
          quantity,
          line_total,
          custom_config
        ),
        order_status_history (
          status,
          changed_at
        )
      `)
      .eq("user_id", user.id)
      .eq("payment_status", "paid")
      .order("placed_at", { ascending: false });

    if (error) {
      console.error("❌ Orders Fetch Error:", error.message);
      return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, orders: data ?? [] }, { status: 200 });
  } catch (err: unknown) {
    console.error("❌ Get Orders Route Catch:", err);
    const message = err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await getAuthedClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, message: "Server configuration error: Missing environment variables." },
        { status: 500 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, message: "You must be signed in to cancel an order." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";

    if (!orderId) {
      return NextResponse.json(
        { success: false, message: "orderId is required." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdmin();

    const { data: existingOrder, error: fetchError } = await admin
      .from("orders")
      .select("order_id, user_id, status")
      .eq("order_id", orderId)
      .maybeSingle();

    if (fetchError) {
      console.error("❌ Cancel Order Lookup Error:", fetchError.message);
      return NextResponse.json({ success: false, message: "Could not verify order." }, { status: 400 });
    }

    if (!existingOrder || existingOrder.user_id !== user.id) {
      return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    }

    if (existingOrder.status === "cancelled") {
      return NextResponse.json({ success: false, message: "Order is already cancelled." }, { status: 409 });
    }

    if (!CANCELLABLE_STATUSES.includes(existingOrder.status as CancellableStatus)) {
      return NextResponse.json(
        { success: false, message: "Cannot cancel once printed." },
        { status: 400 }
      );
    }

    const { data: updatedOrder, error: updateError } = await admin
      .from("orders")
      .update({ status: "cancelled" })
      .eq("order_id", orderId)
      .eq("user_id", user.id)
      .in("status", CANCELLABLE_STATUSES)
      .select(
        `
        order_id,
        status,
        order_status_history (
          status,
          changed_at
        )
      `
      )
      .maybeSingle();

    if (updateError) {
      console.error("❌ Cancel Order Update Error:", updateError.message);
      return NextResponse.json(
        { success: false, message: "Failed to cancel order. Please try again." },
        { status: 500 }
      );
    }

    if (!updatedOrder) {
      return NextResponse.json(
        { success: false, message: "Cannot cancel once printed." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        status: updatedOrder.status,
        order_status_history: updatedOrder.order_status_history ?? [],
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    console.error("❌ Cancel Order Route Catch:", err);
    const message = err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}