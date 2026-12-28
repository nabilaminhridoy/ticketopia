import "server-only";
import { Prisma } from "@prisma/client";
import { getSetting } from "@/server/audit";
import { FEE_MIN_BDT, FEE_RATE, FEE_POLICY_VERSION } from "@/lib/enums";

export type FeePolicy = { version: string; minFee: number; rate: number };

/** Load the configurable fee policy. Default: F = max(20, 0.02 × P). */
export async function loadFeePolicy(): Promise<FeePolicy> {
  const cfg = await getSetting<{ version: string; minFee: number; rate: number } | null>("fee_policy", null);
  if (cfg && typeof cfg.minFee === "number" && typeof cfg.rate === "number") return cfg;
  return { version: FEE_POLICY_VERSION, minFee: FEE_MIN_BDT, rate: FEE_RATE };
}

/**
 * Platform fee. All arithmetic uses Decimal - never floats.
 * F = max(minFee, rate × P)
 */
export function computeFee(price: Prisma.Decimal | number, policy: FeePolicy): Prisma.Decimal {
  const p = new Prisma.Decimal(price);
  if (!p.gt(0)) throw new Error("Price must be greater than zero");
  const pct = p.mul(policy.rate);
  return Prisma.Decimal.max(new Prisma.Decimal(policy.minFee), pct).toDecimalPlaces(2);
}

export function computeTotals(price: Prisma.Decimal | number, policy: FeePolicy): { price: Prisma.Decimal; fee: Prisma.Decimal; total: Prisma.Decimal } {
  const fee = computeFee(price, policy);
  const total = new Prisma.Decimal(price).plus(fee).toDecimalPlaces(2);
  return { price: new Prisma.Decimal(price).toDecimalPlaces(2), fee, total };
}
