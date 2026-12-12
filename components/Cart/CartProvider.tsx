"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { toast } from "@/components/ui/toast";
import type { CartItemData } from "@/components/Cart/Item";
import {
  DEFAULT_DELIVERY_SETTINGS,
  calculateDeliveryCharge,
  checkCouponForSubtotal,
  type CouponInfo,
  type DeliverySettings,
} from "@/lib/coupons-shared";
import {
  buildCustomPosterPriceMap,
  getCustomPosterPrice,
  isCustomPosterConfig,
  type CustomPosterPriceMap,
  type CustomPosterTier,
} from "@/lib/custom-poster";
import { notifyCartUpdated } from "@/lib/cart-events";

const DEBOUNCE_MS = 200;

async function requestAvailableCoupons(signal?: AbortSignal): Promise<CouponInfo[] | null> {
  const res = await fetch("/api/coupon", { cache: "no-store", signal });
  if (!res.ok) return null;
  const data = await res.json();
  return data.success && Array.isArray(data.coupons) ? (data.coupons as CouponInfo[]) : null;
}

type CartContextValue = {
  items: CartItemData[];
  subtotal: number;
  itemCount: number;
  updateQuantity: (cartId: string, quantity: number) => void;
  removeItem: (cartId: string) => Promise<void>;
  /** Fires any pending quantity updates now and waits for them.
   *  Resolves true only if everything is saved on the server. */
  flush: () => Promise<boolean>;

  // Coupon & Delivery
  coupon: CouponInfo | null;
  discount: number;
  deliveryCharge: number;
  deliverySettings: DeliverySettings;
  total: number;
  couponWarning: string | null;
  availableCoupons: CouponInfo[];
  couponsLoading: boolean;
  customPrices: CustomPosterPriceMap;
  applyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  removeCoupon: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}

export function CartProvider({
  initialItems,
  initialAvailableCoupons,
  initialCustomPrices,
  initialDeliverySettings,
  children,
}: {
  initialItems: CartItemData[];
  initialAvailableCoupons?: CouponInfo[];
  initialCustomPrices?: CustomPosterPriceMap;
  initialDeliverySettings?: DeliverySettings;
  children: React.ReactNode;
}) {
  const [items, setItems] = useState(initialItems);
  const [customPrices, setCustomPrices] = useState<CustomPosterPriceMap>(
    initialCustomPrices ?? {}
  );
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings>(
    initialDeliverySettings ?? DEFAULT_DELIVERY_SETTINGS
  );
  const [coupon, setCoupon] = useState<CouponInfo | null>(null);
  const [availableCoupons, setAvailableCoupons] = useState<CouponInfo[]>(
    initialAvailableCoupons ?? []
  );
  const [couponsLoading, setCouponsLoading] = useState(
    initialAvailableCoupons === undefined && initialItems.length > 0
  );

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Per-item bookkeeping, keyed by cart_id
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const lastSynced = useRef(
    new Map(initialItems.map((i) => [i.cart_id, i.quantity]))
  );
  const requestSeq = useRef(new Map<string, number>());
  // quantities the user has set that the server doesn't know about yet
  const pending = useRef(new Map<string, number>());
  // PATCH requests currently on the wire
  const inflight = useRef(new Set<Promise<boolean>>());

  const setQty = useCallback((cartId: string, quantity: number) => {
    setItems((prev) =>
      prev.map((i) => (i.cart_id === cartId ? { ...i, quantity } : i))
    );
  }, []);

  // Returns true if the server accepted the update
  const sync = useCallback(
    async (cartId: string, quantity: number): Promise<boolean> => {
      const seq = (requestSeq.current.get(cartId) ?? 0) + 1;
      requestSeq.current.set(cartId, seq);

      const rollback = () => {
        // only roll back if no newer request has been fired since
        if (requestSeq.current.get(cartId) === seq) {
          setQty(cartId, lastSynced.current.get(cartId)!);
        }
      };

      try {
        const res = await fetch("/api/cart", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cart_id: cartId, quantity }),
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          toast.add({
            type: "error",
            description: data.message || "Failed to update quantity.",
          });
          rollback();
          return false;
        }

        if (requestSeq.current.get(cartId) === seq) {
          lastSynced.current.set(cartId, quantity);
          notifyCartUpdated();
        }
        return true;
      } catch {
        toast.add({
          type: "error",
          description: "Something went wrong. Please try again.",
        });
        rollback();
        return false;
      }
    },
    [setQty]
  );

  const runSync = useCallback(
    (cartId: string, quantity: number) => {
      pending.current.delete(cartId);
      const p = sync(cartId, quantity);
      inflight.current.add(p);
      p.finally(() => inflight.current.delete(p));
      return p;
    },
    [sync]
  );

  const updateQuantity = useCallback(
    (cartId: string, quantity: number) => {
      setQty(cartId, quantity); // instant UI + instant summary

      if (quantity === lastSynced.current.get(cartId)) {
        pending.current.delete(cartId);
      } else {
        pending.current.set(cartId, quantity);
      }

      const existing = timers.current.get(cartId);
      if (existing) clearTimeout(existing);

      timers.current.set(
        cartId,
        setTimeout(() => {
          timers.current.delete(cartId);
          const q = pending.current.get(cartId);
          if (q !== undefined && q !== lastSynced.current.get(cartId)) {
            runSync(cartId, q);
          }
        }, DEBOUNCE_MS)
      );
    },
    [setQty, runSync]
  );

  const flush = useCallback(async (): Promise<boolean> => {
    // cancel debounce timers and fire everything pending right now
    timers.current.forEach((t) => clearTimeout(t));
    timers.current.clear();

    for (const [id, q] of Array.from(pending.current)) {
      if (q !== lastSynced.current.get(id)) {
        runSync(id, q);
      } else {
        pending.current.delete(id);
      }
    }

    const results = await Promise.all(Array.from(inflight.current));
    return results.every(Boolean);
  }, [runSync]);

  const removeItem = useCallback(async (cartId: string) => {
    const timer = timers.current.get(cartId);
    if (timer) clearTimeout(timer);
    timers.current.delete(cartId);
    pending.current.delete(cartId);

    const index = itemsRef.current.findIndex((i) => i.cart_id === cartId);
    const removed = itemsRef.current[index];
    if (!removed) return;

    setItems((prev) => prev.filter((i) => i.cart_id !== cartId));

    try {
      const res = await fetch("/api/cart", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart_id: cartId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      notifyCartUpdated();
      toast.add({ type: "success", description: "Item removed from cart" });
    } catch (e) {
      toast.add({
        type: "error",
        description:
          e instanceof Error && e.message ? e.message : "Failed to remove item.",
      });
      // put it back where it was
      setItems((prev) => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, removed);
        return next;
      });
    }
  }, []);

  useEffect(() => {
    if (initialAvailableCoupons !== undefined || initialItems.length === 0) return;
    const controller = new AbortController();

    requestAvailableCoupons(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted && list) {
          setAvailableCoupons(list);
        }
      })
      .catch(() => {
        // Ignore abort or transient coupon-list fetch error; manual code entry still works
      })
      .finally(() => {
        if (!controller.signal.aborted) setCouponsLoading(false);
      });

    return () => controller.abort();
  }, [initialAvailableCoupons, initialItems.length]);

  // Fallback load of custom poster prices if omitted on mount when custom items exist
  useEffect(() => {
    if (
      initialCustomPrices !== undefined ||
      !initialItems.some((i) => isCustomPosterConfig(i.custom_config))
    ) {
      return;
    }

    const controller = new AbortController();
    fetch("/api/custom-posters", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.success && Array.isArray(data.sizes)) {
          setCustomPrices(buildCustomPosterPriceMap(data.sizes as CustomPosterTier[]));
        }
      })
      .catch(() => {
        // ignore abort or transient fetch error
      });

    return () => controller.abort();
  }, [initialCustomPrices, initialItems]);

  // Fallback load of delivery settings from store_settings if omitted
  useEffect(() => {
    if (initialDeliverySettings !== undefined) return;

    const controller = new AbortController();
    fetch("/api/store-settings", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.success && data.deliverySettings) {
          setDeliverySettings(data.deliverySettings as DeliverySettings);
        }
      })
      .catch(() => {
        // Keep DEFAULT_DELIVERY_SETTINGS on transient fetch error
      });

    return () => controller.abort();
  }, [initialDeliverySettings]);

  const applyCoupon = useCallback(
    async (code: string) => {
      // make sure the server sees the same quantities as the screen
      const synced = await flush();
      if (!synced) {
        return {
          ok: false,
          message: "Couldn't save your cart changes. Try again.",
        };
      }
      try {
        const res = await fetch("/api/coupon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ promoCode: code }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          void requestAvailableCoupons()
            .then((list) => {
              if (list) setAvailableCoupons(list);
            })
            .catch(() => {});
          return { ok: false, message: data.message || "Invalid promo code." };
        }
        setCoupon(data.coupon as CouponInfo);
        return { ok: true, message: `${data.coupon.coupon_code} applied` };
      } catch {
        return { ok: false, message: "Something went wrong. Please try again." };
      }
    },
    [flush]
  );

  const removeCoupon = useCallback(() => setCoupon(null), []);

  const value = useMemo<CartContextValue>(() => {
    const subtotal = items.reduce((sum, i) => {
      const unitPrice = isCustomPosterConfig(i.custom_config)
        ? getCustomPosterPrice({
            sizeId: i.custom_config.size_id,
            split: i.custom_config.split,
            material: i.custom_config.material,
            priceMap: customPrices,
          })
        : Number(i.product_variants?.prod_price ?? 0);
      return sum + unitPrice * i.quantity;
    }, 0);
    // re-checked on every change, so lowering quantities below the
    // coupon's minimum drops the discount and shows a warning
    const check = coupon ? checkCouponForSubtotal(coupon, subtotal) : null;
    const discount = check?.valid ? check.discount : 0;
    const deliveryCharge = calculateDeliveryCharge(subtotal, deliverySettings);

    return {
      items,
      updateQuantity,
      removeItem,
      flush,
      subtotal,
      itemCount: items.reduce((n, i) => n + i.quantity, 0),
      coupon,
      discount,
      deliveryCharge,
      deliverySettings,
      couponWarning: check && !check.valid ? check.reason ?? null : null,
      availableCoupons,
      couponsLoading,
      customPrices,
      total: Math.max(0, subtotal - discount + deliveryCharge),
      applyCoupon,
      removeCoupon,
    };
  }, [
    items,
    customPrices,
    deliverySettings,
    coupon,
    availableCoupons,
    couponsLoading,
    updateQuantity,
    removeItem,
    flush,
    applyCoupon,
    removeCoupon,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}