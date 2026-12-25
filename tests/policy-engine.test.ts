// Unit tests: fee policy, state machine, money safety.
import { describe, it, expect } from "vitest";
import { Prisma } from "@prisma/client";
import { canTransition, feeForPrice, buyerTotalFor, CATEGORY_END_RULES, GRACE_HOURS } from "@/lib/enums";
import { computeFee, computeTotals } from "@/server/pricing";
import { priceIsValid } from "@/server/policy/engine";

const policy = { version: "v1", minFee: 20, rate: 0.02 };

describe("fee policy F = max(20, 0.02×P)", () => {
  it("applies the ৳20 floor for small prices", () => {
    expect(Number(computeFee(new Prisma.Decimal(500), policy))).toBe(20);
    expect(Number(computeFee(new Prisma.Decimal(1000), policy))).toBe(20);
    expect(feeForPrice(1000)).toBe(20);
  });
  it("applies 2% above the floor", () => {
    expect(Number(computeFee(new Prisma.Decimal(1200), policy))).toBe(24);
    expect(Number(computeFee(new Prisma.Decimal(2000), policy))).toBe(40);
    expect(feeForPrice(2000)).toBe(40);
  });
  it("rejects non-positive prices", () => {
    expect(() => computeFee(new Prisma.Decimal(0), policy)).toThrow();
    expect(() => feeForPrice(-5)).toThrow();
  });
  it("computes buyer totals with exact decimal arithmetic", () => {
    const t = computeTotals(new Prisma.Decimal("1199.99"), policy);
    expect(t.price.toString()).toBe("1199.99");
    expect(Number(t.fee)).toBe(24); // 0.02 × 1199.99 = 23.9998 → 24.00 (2dp)
    expect(Number(t.total)).toBe(1223.99);
    expect(buyerTotalFor(1000, 20)).toBe(1020);
  });
});

describe("transaction state machine", () => {
  it("allows the legal happy path", () => {
    expect(canTransition("AWAITING_PAYMENT", "PAYMENT_CONFIRMED")).toBe(true);
    expect(canTransition("PAYMENT_CONFIRMED", "FULFILLMENT_PROCESSING")).toBe(true);
    expect(canTransition("FULFILLMENT_PROCESSING", "FULFILLED")).toBe(true);
    expect(canTransition("FULFILLED", "AWAITING_COMPLETION")).toBe(true);
    expect(canTransition("AWAITING_COMPLETION", "GRACE_PERIOD")).toBe(true);
    expect(canTransition("GRACE_PERIOD", "AUTO_COMPLETED")).toBe(true);
    expect(canTransition("AUTO_COMPLETED", "COMPLETED")).toBe(true);
  });
  it("forbids illegal jumps", () => {
    expect(canTransition("AWAITING_PAYMENT", "COMPLETED")).toBe(false);
    expect(canTransition("AWAITING_PAYMENT", "DISPUTED")).toBe(false);
    expect(canTransition("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransition("FULFILLED", "PAYMENT_CONFIRMED")).toBe(false);
  });
  it("supports dispute handling from grace and review states", () => {
    expect(canTransition("GRACE_PERIOD", "DISPUTED")).toBe(true);
    expect(canTransition("DISPUTED", "UNDER_REVIEW")).toBe(true);
    expect(canTransition("UNDER_REVIEW", "COMPLETED")).toBe(true);
  });
});

describe("price policy", () => {
  it("0 < resale ≤ official", () => {
    expect(priceIsValid(new Prisma.Decimal(1100), new Prisma.Decimal(1200))).toBe(true);
    expect(priceIsValid(new Prisma.Decimal(1200), new Prisma.Decimal(1200))).toBe(true);
    expect(priceIsValid(new Prisma.Decimal(0), new Prisma.Decimal(1200))).toBe(false);
    expect(priceIsValid(new Prisma.Decimal(1201), new Prisma.Decimal(1200))).toBe(false);
    expect(priceIsValid(new Prisma.Decimal(-5), new Prisma.Decimal(1200))).toBe(false);
  });
});

describe("category completion rules", () => {
  it("defines scheduled end rules for all 7 categories", () => {
    for (const key of ["bus", "train", "ship", "flight", "movie", "event", "park"]) {
      expect(CATEGORY_END_RULES[key]).toBeTruthy();
    }
    expect(GRACE_HOURS).toBe(24);
  });
});
