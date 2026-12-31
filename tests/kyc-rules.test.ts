import { describe, it, expect } from "vitest";
import { ageOn, allowedDocTypes, NUMBER_RULES } from "@/lib/kyc";

const ok = (type: string, value: string) => new RegExp(`^${NUMBER_RULES[type].pattern}$`).test(value);

describe("identity verification rules", () => {
  it("counts age by birthday in Dhaka", () => {
    const born = new Date("2009-01-01");
    expect(ageOn(born, new Date("2026-12-31T12:00:00Z"))).toBe(17);
    expect(ageOn(born, new Date("2026-12-31T19:00:00Z"))).toBe(18); // already 1 January in Dhaka
  });
  it("picks documents by nationality and age", () => {
    expect(allowedDocTypes("BD", 17)).toEqual(["BIRTH_CERTIFICATE"]);
    expect(allowedDocTypes("BD", 18)).toEqual(["NID", "DRIVING_LICENCE"]);
    expect(allowedDocTypes("IN", 30)).toEqual(["PASSPORT"]);
  });
  it("checks number lengths", () => {
    for (const n of [10, 13, 17]) expect(ok("NID", "1".repeat(n))).toBe(true);
    expect(ok("NID", "1".repeat(12))).toBe(false);
    expect(ok("BIRTH_CERTIFICATE", "1".repeat(17))).toBe(true);
    expect(ok("BIRTH_CERTIFICATE", "1".repeat(16))).toBe(false);
  });
});
