import { describe, expect, it } from "vitest";
import { computeFeeSplit, paymentShareText } from "@/lib/payments";

describe("LUNARA payment split", () => {
  it("keeps the entry fee and deducts the developer fee", () => {
    expect(computeFeeSplit(20000, 5)).toEqual({
      gross: 20000,
      platformFee: 1000,
      netAmount: 19000,
    });
  });

  it("rounds the fee to the nearest naira", () => {
    expect(computeFeeSplit(15500, 5)).toEqual({
      gross: 15500,
      platformFee: 775,
      netAmount: 14725,
    });
    expect(computeFeeSplit(999, 5)).toEqual({
      gross: 999,
      platformFee: 50,
      netAmount: 949,
    });
  });

  it("never takes more than the gross amount", () => {
    expect(computeFeeSplit(1000, 150)).toEqual({
      gross: 1000,
      platformFee: 1000,
      netAmount: 0,
    });
  });

  it("handles a zero fee and negative input safely", () => {
    expect(computeFeeSplit(5000, 0)).toEqual({
      gross: 5000,
      platformFee: 0,
      netAmount: 5000,
    });
    expect(computeFeeSplit(-100, 5)).toEqual({
      gross: 0,
      platformFee: 0,
      netAmount: 0,
    });
  });

  it("puts the amount and payment link in the WhatsApp text", () => {
    const text = paymentShareText(
      "Lekki Cup",
      "Yaba Rovers",
      20000,
      "https://lunara.ng/pay/abc",
    );
    expect(text).toContain("Yaba Rovers");
    expect(text).toContain("Lekki Cup");
    expect(text).toContain("₦20,000");
    expect(text).toContain("https://lunara.ng/pay/abc");
    expect(text.toLowerCase()).toContain("lunara");
  });
});
