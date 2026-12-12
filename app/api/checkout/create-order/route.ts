import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { createRazorpayOrder, getRazorpayKeyId } from "@/lib/razorpay";
import { calculateDeliveryCharge, type CouponInfo } from "@/lib/coupons-shared";
import { validateCoupon } from "@/lib/coupons";
import { getDeliverySettings } from "@/lib/store-settings";
import {
  formatCustomPosterName,
  getCustomPosterPrice,
  getCustomPosterSku,
  isCustomPosterConfig,
  toCustomConfigJson,
  type CustomPosterConfig,
} from "@/lib/custom-poster";
import { getCustomPosterPriceMap } from "@/lib/custom-poster-db";

const MAX_QUANTITY = 99;

function fail(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

async function getAuthedClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) return null;

  const cookieStore = await cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // ignore if called where cookies can't be set
        }
      },
    },
  });
}

function generateOrderNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = crypto.randomUUID().split("-")[0].toUpperCase();
  return `ORD-${y}${m}${d}-${rand}`;
}

interface CartRow {
  cart_id: string;
  quantity: number;
  custom_config: CustomPosterConfig | null;
  products: {
    prod_id: string;
    prod_name: string;
    prod_slug: string;
    prod_images: string[] | null;
  } | null;
  product_variants: {
    variant_id: string;
    prod_size: string | null;
    prod_material: string | null;
    prod_price: number | string;
    sku: string | null;
    is_in_stock: boolean | string;
  } | null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const couponCode =
      typeof body?.couponCode === "string" && body.couponCode.trim()
        ? body.couponCode
        : null;

    const supabase = await getAuthedClient();
    if (!supabase) return fail("Server configuration error: Missing environment variables.", 500);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) return fail("Please log in to checkout.", 401);

    const { data: address, error: addressError } = await supabase
      .from("user_address")
      .select(
        "id, first_name, last_name, email, phone_country_iso2, phone_dial_code, phone_number, address_line1, landmark, pincode, city, state, country, address_type"
      )
      .eq("user_id", user.id)
      .eq("is_default", true)
      .maybeSingle();

    if (addressError) {
      console.error("❌ Checkout Address Error:", addressError.message);
      return fail(addressError.message, 400);
    }
    if (!address) return fail("Please add a delivery address before checking out.", 400);

    const { data: cartItems, error: cartError } = await supabase
      .from("cart_items")
      .select(
        `
        cart_id,
        quantity,
        custom_config,
        products ( prod_id, prod_name, prod_slug, prod_images ),
        product_variants ( variant_id, prod_size, prod_material, prod_price, sku, is_in_stock )
      `
      )
      .eq("user_id", user.id);

    if (cartError) {
      console.error("❌ Checkout Cart Error:", cartError.message);
      return fail(cartError.message, 400);
    }
    if (!cartItems || cartItems.length === 0) return fail("Your cart is empty.", 400);

    const rows = cartItems as unknown as CartRow[];

    const outOfStock = rows.find((item) => {
      if (isCustomPosterConfig(item.custom_config)) return false;
      const stock = item.product_variants?.is_in_stock;
      return stock === false || stock === "false" || stock == null;
    });
    if (outOfStock) {
      return fail(`"${outOfStock.products?.prod_name ?? "An item"}" is currently out of stock.`, 400);
    }

    const hasCustomItem = rows.some((item) => isCustomPosterConfig(item.custom_config));
    const customPriceMap = hasCustomItem
      ? await getCustomPosterPriceMap({ includeInactive: true })
      : {};

    const subtotal = rows.reduce((sum, item) => {
      const price = isCustomPosterConfig(item.custom_config)
        ? getCustomPosterPrice({
            sizeId: item.custom_config.size_id,
            split: item.custom_config.split,
            material: item.custom_config.material,
            priceMap: customPriceMap,
          })
        : Number(item.product_variants?.prod_price ?? 0);
      const qty = Math.min(item.quantity, MAX_QUANTITY);
      return sum + price * qty;
    }, 0);

    const invalidCustomItem = rows.find((item) => {
      if (!isCustomPosterConfig(item.custom_config)) return false;
      const p = getCustomPosterPrice({
        sizeId: item.custom_config.size_id,
        split: item.custom_config.split,
        material: item.custom_config.material,
        priceMap: customPriceMap,
      });
      return p <= 0;
    });
    if (invalidCustomItem) {
      return fail("Custom poster pricing is unavailable for one or more items in your cart.", 400);
    }

    if (subtotal <= 0) return fail("Invalid cart total.", 400);

    const [deliverySettings, couponResult] = await Promise.all([
      getDeliverySettings(),
      couponCode
        ? validateCoupon({ code: couponCode, userId: user.id, subtotal })
        : Promise.resolve(null),
    ]);

    let discount = 0;
    let appliedCoupon: CouponInfo | null = null;

    if (couponResult) {
      if (!couponResult.ok) return fail(couponResult.message, 400);
      appliedCoupon = couponResult.coupon;
      discount = couponResult.discount;
    }

    const deliveryCharge = calculateDeliveryCharge(subtotal, deliverySettings);
    const totalAmount = Math.max(0, subtotal - discount + deliveryCharge);
    const orderNumber = generateOrderNumber();

    const shippingAddressSnapshot = {
      first_name: address.first_name,
      last_name: address.last_name,
      email: address.email,
      phone_country_iso2: address.phone_country_iso2,
      phone_dial_code: address.phone_dial_code,
      phone_number: address.phone_number,
      address_line1: address.address_line1,
      landmark: address.landmark,
      pincode: address.pincode,
      city: address.city,
      state: address.state,
      country: address.country,
      address_type: address.address_type,
    };

    const admin = getSupabaseAdmin();

    // Mark previous abandoned unpaid orders as failed/cancelled so retries don't leave clutter
    await admin
      .from("orders")
      .update({ status: "cancelled", payment_status: "failed" })
      .eq("user_id", user.id)
      .eq("payment_status", "pending");

    const { data: order, error: orderError } = await admin
      .from("orders")
      .insert({
        user_id: user.id,
        order_number: orderNumber,
        subtotal,
        delivery_charge: deliveryCharge,
        discount_amount: discount,
        total_amount: totalAmount,
        shipping_address: shippingAddressSnapshot,
        coupon_code: appliedCoupon?.coupon_code ?? null,
        discount_details: appliedCoupon
          ? {
              coupon_id: appliedCoupon.coupon_id,
              discount_type: appliedCoupon.discount_type,
              discount_amount: appliedCoupon.discount_amount,
              max_discount_amount: appliedCoupon.max_discount_amount,
              applied_discount: discount,
            }
          : null,
      })
      .select("order_id, order_number")
      .single();

    if (orderError || !order) {
      console.error("❌ Order Insert Error:", orderError?.message);
      return fail("Failed to create order.", 500);
    }

    const orderItemsPayload = rows.map((item) => {
      const qty = Math.min(item.quantity, MAX_QUANTITY);

      if (isCustomPosterConfig(item.custom_config)) {
        const custom = item.custom_config;
        const price = getCustomPosterPrice({
          sizeId: custom.size_id,
          split: custom.split,
          material: custom.material,
          priceMap: customPriceMap,
        });
        return {
          order_id: order.order_id,
          product_id: null,
          variant_id: null,
          prod_name: formatCustomPosterName(custom),
          prod_image: custom.preview_url || custom.original_url,
          prod_size: custom.size_label,
          prod_material: custom.material,
          sku: getCustomPosterSku(custom),
          unit_price: price,
          quantity: qty,
          line_total: price * qty,
          custom_config: toCustomConfigJson(custom),
        };
      }

      const price = Number(item.product_variants?.prod_price ?? 0);
      return {
        order_id: order.order_id,
        product_id: item.products?.prod_id ?? null,
        variant_id: item.product_variants?.variant_id ?? null,
        prod_name: item.products?.prod_name ?? "Unknown product",
        prod_image: item.products?.prod_images?.[0] ?? null,
        prod_size: item.product_variants?.prod_size ?? null,
        prod_material: item.product_variants?.prod_material ?? null,
        sku: item.product_variants?.sku ?? null,
        unit_price: price,
        quantity: qty,
        line_total: price * qty,
        custom_config: null,
      };
    });

    const { error: itemsError } = await admin.from("order_items").insert(orderItemsPayload);

    if (itemsError) {
      console.error("❌ Order Items Insert Error:", itemsError.message);
      await admin.from("orders").delete().eq("order_id", order.order_id);
      return fail("Failed to save order items.", 500);
    }

    let razorpayOrder;
    try {
      razorpayOrder = await createRazorpayOrder({
        amountInPaise: Math.round(totalAmount * 100),
        receipt: order.order_number,
        notes: { order_id: order.order_id, user_id: user.id },
      });
    } catch (rzpError) {
      console.error("❌ Razorpay Order Error:", rzpError);
      await admin.from("orders").delete().eq("order_id", order.order_id);
      return fail("Failed to initiate payment. Please try again.", 502);
    }

    const { error: paymentError } = await admin.from("payments").insert({
      order_id: order.order_id,
      user_id: user.id,
      gateway: "razorpay",
      gateway_order_id: razorpayOrder.id,
      amount: totalAmount,
      currency: razorpayOrder.currency,
      status: "created",
    });

    if (paymentError) {
      console.error("❌ Payment Insert Error:", paymentError.message);
      await admin.from("orders").delete().eq("order_id", order.order_id);
      return fail("Failed to initiate payment. Please try again.", 500);
    }

    return NextResponse.json(
      {
        success: true,
        orderId: order.order_id,
        orderNumber: order.order_number,
        razorpayOrderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        keyId: getRazorpayKeyId(),
        prefill: {
          name: `${address.first_name} ${address.last_name}`,
          email: address.email,
          contact: `${address.phone_dial_code}${address.phone_number}`,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("❌ Create Order Route Catch:", err);
    return fail(err instanceof Error ? err.message : "Internal server error.", 500);
  }
}