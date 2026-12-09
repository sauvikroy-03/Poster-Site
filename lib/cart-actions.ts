import { toast } from "@/components/ui/toast";
import { notifyCartUpdated } from "@/lib/cart-events";
import { playMechanicalClick, playStampSound } from "@/lib/sounds";
import type ProjectDataInterface from "@/types/ItemDetails";

export type ProductVariant = ProjectDataInterface["product_variants"][number];

export function isVariantInStock(variant: ProductVariant | undefined | null): boolean {
  if (!variant) return false;
  const stock = variant.is_in_stock as unknown;
  return stock !== false && stock !== "false" && stock != null;
}

export function getSizeOptions(variants: ProductVariant[] = []): ProductVariant[] {
  const bySize = new Map<string, ProductVariant>();

  for (const v of variants) {
    const existing = bySize.get(v.prod_size);
    if (!existing || Number(v.prod_price) < Number(existing.prod_price)) {
      bySize.set(v.prod_size, v);
    }
  }

  return Array.from(bySize.values()).sort(
    (a, b) => Number(a.prod_price) - Number(b.prod_price)
  );
}

export async function addVariantToCart(params: {
  prodId: string;
  prodName: string;
  variant: ProductVariant;
  quantity?: number;
}): Promise<boolean> {
  const quantity = params.quantity ?? 1;

  try {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prod_id: params.prodId,
        variant_id: params.variant.variant_id,
        quantity,
      }),
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 401) {
      toast.add({
        type: "warning",
        title: "Please Sign in",
        description: "You need to be signed in to add items to your cart.",
      });
      return false;
    }

    if (!res.ok || !data.success) {
      toast.add({
        type: "error",
        title: "Could not add to cart",
        description: data.message || "Please try again.",
      });
      return false;
    }

    playStampSound();
    notifyCartUpdated();
    toast.add({
      type: "success",
      title: "Item added to cart",
      description: `${params.prodName} · ${params.variant.prod_size} · Qty ${quantity}`,
    });
    return true;
  } catch {
    toast.add({
      type: "error",
      title: "Something went wrong",
      description: "Please try again.",
    });
    return false;
  }
}

export function triggerAddClickSound() {
  playMechanicalClick();
}
