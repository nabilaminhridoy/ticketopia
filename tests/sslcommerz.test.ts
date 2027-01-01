/** SSLCommerz flow with a stand-in for their servers. Needs a disposable, seeded database. */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
vi.mock("server-only", () => ({}));

import { prisma } from "@/lib/db";
import { createPurchase, expireStalePayments } from "@/server/transactions";
import { POST as callback } from "@/app/api/payments/sslcommerz/[kind]/route";

let paid: Record<string, unknown> | null = null; // what "SSLCommerz" knows about the payment
const sent: URLSearchParams[] = [];
const reply = (b: unknown) => new Response(JSON.stringify(b));

beforeAll(() => {
  process.env.SSLCOMMERZ_STORE_ID = "test";
  process.env.SSLCOMMERZ_STORE_PASSWORD = "test";
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.includes("gwprocess")) {
      sent.push(init!.body as URLSearchParams);
      return reply({ status: "SUCCESS", sessionkey: "S1", GatewayPageURL: "https://sandbox.sslcommerz.com/pay/S1" });
    }
    if (url.includes("validationserverAPI")) return reply(paid ?? { status: "INVALID_TRANSACTION" });
    return reply({ APIConnect: "DONE", element: paid ? [paid] : [] });
  });
});
afterAll(() => {
  delete process.env.SSLCOMMERZ_STORE_ID;
  delete process.env.SSLCOMMERZ_STORE_PASSWORD;
  vi.unstubAllGlobals();
});

async function order() {
  paid = null;
  const buyer = await prisma.user.findUniqueOrThrow({ where: { email: "buyer2@ticketopia.dev" } });
  const listing = await prisma.listing.findFirstOrThrow({ where: { status: "ACTIVE", sellerId: { not: buyer.id }, ticket: { eligibility: { overall: "ELIGIBLE" } }, priceVerificationStatus: "VERIFIED" } });
  const res = await createPurchase({ listingId: listing.id, buyerId: buyer.id });
  return { ...res, listingId: listing.id };
}
const post = (kind: string, fields: Record<string, string>) =>
  callback(new Request(`http://localhost/api/payments/sslcommerz/${kind}`, { method: "POST", body: new URLSearchParams(fields) }), { params: Promise.resolve({ kind }) });
const record = (id: string, amount: string, extra = {}) => ({ status: "VALID", tran_id: id, val_id: "V1", bank_tran_id: "B1", currency_type: "BDT", currency_amount: amount, risk_level: "0", ...extra });
const state = async (id: string) => prisma.payment.findUniqueOrThrow({ where: { id }, include: { transaction: true } });
const release = (before = new Date(Date.now() + 1000)) => expireStalePayments(before);

describe("SSLCommerz payments", () => {
  it("opens the hosted page, ignores forged success, rejects a wrong amount, then confirms", async () => {
    const o = await order();
    expect(o.checkoutUrl).toContain("sslcommerz.com");
    expect(sent.at(-1)!.get("tran_id")).toBe(o.paymentId);

    await post("success", { tran_id: o.paymentId, status: "VALID", val_id: "forged" });
    expect((await state(o.paymentId)).status).toBe("PENDING");

    paid = record(o.paymentId, "1.00");
    await post("success", { tran_id: o.paymentId, val_id: "V1" });
    expect((await state(o.paymentId)).transaction.status).toBe("AWAITING_PAYMENT");

    paid = record(o.paymentId, o.amountDue);
    const res = await post("success", { tran_id: o.paymentId, val_id: "V1" });
    expect(res.status).toBe(303);
    const done = await state(o.paymentId);
    expect(done.status).toBe("SUCCEEDED");
    expect(done.gatewayRef).toBe("B1");
    expect(done.transaction.status).not.toBe("AWAITING_PAYMENT");
  });

  it("does not cancel an order SSLCommerz says was paid", async () => {
    const o = await order();
    paid = record(o.paymentId, o.amountDue);
    await post("cancel", { tran_id: o.paymentId });
    expect((await state(o.paymentId)).status).toBe("SUCCEEDED");
  });

  it("holds a risky payment and keeps its order from timing out", async () => {
    const o = await order();
    paid = record(o.paymentId, o.amountDue, { risk_level: "1" });
    await post("ipn", { tran_id: o.paymentId, val_id: "V1" });
    await release();
    const held = await state(o.paymentId);
    expect(held.status).toBe("PROCESSING");
    expect(held.transaction.status).toBe("AWAITING_PAYMENT");
  });

  it("releases the ticket when the buyer cancels", async () => {
    const o = await order();
    await post("cancel", { tran_id: o.paymentId });
    expect((await state(o.paymentId)).transaction.status).toBe("CANCELLED");
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: o.listingId } })).status).toBe("ACTIVE");
  });
});
