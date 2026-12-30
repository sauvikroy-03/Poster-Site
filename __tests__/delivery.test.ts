import { describe, it, expect } from "vitest";
import { calculateDeliveryCharge } from "../lib/coupons-shared";

const settings = {
  delivery_charge: 69,
  free_delivery_threshold: 299,
  is_delivery_active: true,
};

describe("calculateDeliveryCharge", () => {
  it("charges ₹69 when subtotal is below or equal to ₹299", () => {
    expect(calculateDeliveryCharge(200, settings)).toBe(69);
    expect(calculateDeliveryCharge(299, settings)).toBe(69);
  });

  it("is FREE when subtotal is above ₹299", () => {
    expect(calculateDeliveryCharge(300, settings)).toBe(0);
  });

  it("is 0 when cart is empty", () => {
    expect(calculateDeliveryCharge(0, settings)).toBe(0);
  });

  it("is 0 when delivery is inactive", () => {
    expect(
      calculateDeliveryCharge(200, { ...settings, is_delivery_active: false })
    ).toBe(0);
  });
});
