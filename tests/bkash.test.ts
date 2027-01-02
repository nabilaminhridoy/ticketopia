/** bKash flow with a stand-in for their servers. Needs a disposable, seeded database. */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";

import { prisma } from "@/lib/db";
import { createPurchase } from "@/server/transactions";
import { GET as callback } from "@/app/api/payments/bkash/callback/route";

let status: Record<string, unknown> = {}; // what "bKash" knows about the payment
let invoice = "";
const KEYS = ["BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_USERNAME", "BKASH_PASSWORD"];

beforeAll(() => {
  KEYS.forEach((k) => (process.env[k] = "test"));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const reply = (b: unknown) => new Response(JSON.stringify(b));
    if (url.endsWith("/token/grant")) return reply({ id_token: "t", expires_in: 3600 });
    if (url.endsWith("/create")) {
      invoice = JSON.parse(String(init!.body)).merchantInvoiceNumber;
      return reply({ statusCode: "0000", paymentID: `PID-${invoice}`, bkashURL: "https://sandbox.payment.bkash.com/x" });
    }
    return reply(status);
  });
});
afterAll(() => {
  KEYS.forEach((k) => delete process.env[k]);
  vi.unstubAllGlobals();
});

const back = (paymentID: string, s: string) => callback(new Request(`http://localhost/api/payments/bkash/callback?paymentID=${paymentID}&status=${s}`));
const payment = (id: string) => prisma.payment.findUniqueOrThrow({ where: { id }, include: { transaction: true } });

describe("bKash payments", () => {
  it("does not trust the return URL, rejects a wrong amount, then confirms", async () => {
    const buyer = await prisma.user.findUniqueOrThrow({ where: { email: "buyer2@ticketopia.dev" } });
    const listing = await prisma.listing.findFirstOrThrow({ where: { status: "ACTIVE", sellerId: { not: buyer.id }, ticket: { eligibility: { overall: "ELIGIBLE" } }, priceVerificationStatus: "VERIFIED" } });
    const order = await createPurchase({ listingId: listing.id, buyerId: buyer.id, gateway: "BKASH" });
    const pid = `PID-${order.paymentId}`;

    status = { transactionStatus: "Initiated" };
    await back(pid, "success");
    expect((await payment(order.paymentId)).transaction.status).toBe("AWAITING_PAYMENT");

    status = { transactionStatus: "Completed", trxID: "TRX1", amount: "1.00", merchantInvoiceNumber: invoice };
    await back(pid, "success");
    expect((await payment(order.paymentId)).transaction.status).toBe("AWAITING_PAYMENT");

    status = { ...status, amount: Number(order.amountDue).toFixed(2) };
    expect((await back(pid, "success")).status).toBe(303);
    const done = await payment(order.paymentId);
    expect(done.status).toBe("SUCCEEDED");
    expect(done.gatewayRef).toBe(`${pid}:TRX1`);
  });
});
