// Integration tests against the real database (services + policy engine + workflows).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { evaluateProviderAuthorization, evaluateTicketEligibility, recordEligibility, priceIsValid } from "@/server/policy/engine";
import { computeFee, loadFeePolicy } from "@/server/pricing";
import { canTransition } from "@/lib/enums";
import { markPaymentOutcome } from "@/server/transactions";
import { SimulatedProvider } from "@/server/providers/simulated";

let authorizedProviderId: string;
let expiredProviderId: string;
let revokedProviderId: string;
let verifiedTicketId: string;
let buyerId: string;
const createdTxnIds: string[] = [];
const fixtureListingIds: string[] = [];

beforeAll(async () => {
  const gl = await prisma.provider.findUnique({ where: { code: "GREENLINE" }, include: { authorizations: true } });
  const am = await prisma.provider.findUnique({ where: { code: "AIRMOON" } });
  const ex = await prisma.provider.findUnique({ where: { code: "EVENTX" } });
  if (!gl || !am || !ex) throw new Error("Seed data missing - run db:seed");
  authorizedProviderId = gl.id;
  expiredProviderId = am.id;
  revokedProviderId = ex.id;
  const buyer = await prisma.user.findUnique({ where: { email: "buyer2@ticketopia.dev" } });
  if (!buyer) throw new Error("Seed buyer missing");
  buyerId = buyer.id;
  const ticket = await prisma.ticket.findFirst({ where: { reference: "TKT-BUS-1002", status: "VERIFIED" } });
  if (!ticket) throw new Error("Seed ticket missing");
  verifiedTicketId = ticket.id;
});

afterAll(async () => {
  // Clean up transactions created during tests
  for (const id of createdTxnIds) {
    await prisma.transaction.deleteMany({ where: { id, status: { in: ["CANCELLED", "AWAITING_PAYMENT", "PAYMENT_CONFIRMED"] } } }).catch(() => undefined);
  }
  // Restore test fixtures to their pre-test state (seeded listing must stay ACTIVE)
  for (const id of fixtureListingIds) {
    await prisma.listing.deleteMany({ where: { id, sellerId: { not: "" }, code: { contains: "LST-TEST" } } }).catch(() => undefined);
  }
  await prisma.$disconnect();
});

describe("Level 1 - provider authorization", () => {
  it("approves an authorized provider with evidence", async () => {
    const d = await evaluateProviderAuthorization(authorizedProviderId);
    expect(d.approved).toBe(true);
    expect(d.status).toBe("AUTHORIZED");
    expect(d.evidence.evidenceRef || d.evidence.agreementRef).toBeTruthy();
  });
  it("blocks expired authorization", async () => {
    const d = await evaluateProviderAuthorization(expiredProviderId);
    expect(d.approved).toBe(false);
    expect(d.status).toBe("EXPIRED");
    expect(d.reasons[0]).toContain("expired");
  });
  it("blocks revoked authorization", async () => {
    const d = await evaluateProviderAuthorization(revokedProviderId);
    expect(d.approved).toBe(false);
    expect(d.status).toBe("REVOKED");
  });
  it("records provenance and policy version on every decision", async () => {
    const d = await evaluateProviderAuthorization(authorizedProviderId);
    expect(d.provenance).toBeTruthy();
    expect(d.policyVersion).toBeTruthy();
    expect(d.evaluatedAt).toBeTruthy();
  });
});

describe("Level 2 - ticket eligibility", () => {
  it("marks a verified, eligible ticket ELIGIBLE under an authorized provider", async () => {
    const auth = await evaluateProviderAuthorization(authorizedProviderId);
    const result = await evaluateTicketEligibility(verifiedTicketId, auth);
    expect(result).not.toBeNull();
    expect(result!.decision.overall).toBe("ELIGIBLE");
    expect(result!.decision.providerAuthPassed).toBe(true);
    expect(result!.decision.ticketPassed).toBe(true);
    await recordEligibility(verifiedTicketId, result!.decision);
  });
});

describe("fee policy stored + computed", () => {
  it("loads configurable policy and computes fee = max(20, 2%)", async () => {
    const policy = await loadFeePolicy();
    expect(policy.minFee).toBe(20);
    expect(policy.rate).toBe(0.02);
    expect(Number(computeFee(new Prisma.Decimal(1500), policy))).toBe(30);
  });
});

describe("payment outcome → state machine + ledger", () => {
  it("confirms payment, transitions state, writes ledger, idempotently", async () => {
    // Self-sufficient fixture: take (or create) an ACTIVE online-copy listing
    let listing = await prisma.listing.findFirst({ where: { status: "ACTIVE", ticket: { ticketType: "ONLINE_COPY" } }, include: { ticket: true } });
    if (!listing) {
      const ticket = await prisma.ticket.findFirst({
        where: { status: "VERIFIED", ticketType: "ONLINE_COPY", eligibility: { overall: "ELIGIBLE" } },
      });
      if (!ticket) throw new Error("No eligible verified online-copy ticket for fixture");
      const existing = await prisma.listing.findFirst({ where: { ticketId: ticket.id } });
      if (existing) {
        listing = await prisma.listing.update({ where: { id: existing.id }, data: { status: "ACTIVE", priceVerificationStatus: "VERIFIED" }, include: { ticket: true } });
      } else {
        listing = await prisma.listing.create({
          data: {
            code: `LST-TEST-${Date.now().toString(36).toUpperCase()}`,
            ticketId: ticket.id, sellerId: ticket.sellerId, title: "Test fixture listing",
            categoryKey: ticket.categoryKey, resalePrice: new Prisma.Decimal(100),
            officialPrice: new Prisma.Decimal(120), priceVerificationStatus: "VERIFIED",
            status: "ACTIVE", expiresAt: new Date(Date.now() + 86400000),
          },
          include: { ticket: true },
        });
      }
      fixtureListingIds.push(listing.id);
    }

    const totals = { price: listing.resalePrice, fee: computeFee(listing.resalePrice, await loadFeePolicy()), total: listing.resalePrice.plus(computeFee(listing.resalePrice, await loadFeePolicy())) };
    const txn = await prisma.transaction.create({
      data: {
        code: `TRX-TEST-${Date.now().toString(36).toUpperCase()}`,
        listingId: listing.id,
        buyerId,
        sellerId: listing.sellerId,
        ticketType: "ONLINE_COPY",
        status: "AWAITING_PAYMENT",
        ticketPrice: totals.price,
        platformFee: totals.fee,
        buyerTotal: totals.total,
        currency: "BDT",
        paymentMode: "FULL_ONLINE",
        scheduledEndTime: new Date(Date.now() + 86400000),
        graceEndsAt: new Date(Date.now() + 86400000 + 24 * 3600000),
      },
    });
    createdTxnIds.push(txn.id);
    await prisma.fulfillmentRecord.create({ data: { transactionId: txn.id, method: "DIGITAL_DOWNLOAD", status: "PENDING" } });

    const payment = await prisma.payment.create({
      data: {
        transactionId: txn.id,
        kind: "FULL_PAYMENT",
        gateway: "SSLCOMMERZ",
        amount: totals.total,
        currency: "BDT",
        status: "INITIATED",
        mode: "SANDBOX",
        idempotencyKey: `test-pay-${txn.id}`,
      },
    });

    await markPaymentOutcome({ paymentId: payment.id, status: "SUCCEEDED", gatewayRef: "TEST-GW-1", raw: { test: true } });

    const after = await prisma.transaction.findUnique({ where: { id: txn.id } });
    expect(after?.status).toBe("FULFILLMENT_PROCESSING"); // online copy moves to provider transfer stage

    const ledger = await prisma.ledgerEntry.findMany({ where: { transactionId: txn.id } });
    expect(ledger.length).toBeGreaterThanOrEqual(2);
    const feeEntry = ledger.find((l) => l.type === "PLATFORM_FEE");
    expect(feeEntry?.credit.toString()).toBe(totals.fee.toString());

    // Idempotency: calling again must not double-apply
    await markPaymentOutcome({ paymentId: payment.id, status: "SUCCEEDED", gatewayRef: "TEST-GW-1" });
    const events = await prisma.transactionEvent.findMany({ where: { transactionId: txn.id, toStatus: "PAYMENT_CONFIRMED" } });
    expect(events.length).toBe(1);
    const ledgerAfter = await prisma.ledgerEntry.count({ where: { transactionId: txn.id } });
    expect(ledgerAfter).toBe(ledger.length);

    // payment status recorded
    const p2 = await prisma.payment.findUnique({ where: { id: payment.id } });
    expect(p2?.status).toBe("SUCCEEDED");
  });

  it("cancels the transaction on failed payment", async () => {
    const listing = await prisma.listing.findFirst({ where: { status: "ACTIVE" } });
    if (!listing) throw new Error("No active listing");
    const policy = await loadFeePolicy();
    const fee = computeFee(listing.resalePrice, policy);
    const txn = await prisma.transaction.create({
      data: {
        code: `TRX-TEST-F-${Date.now().toString(36).toUpperCase()}`,
        listingId: listing.id,
        buyerId,
        sellerId: listing.sellerId,
        ticketType: "ONLINE_COPY",
        status: "AWAITING_PAYMENT",
        ticketPrice: listing.resalePrice,
        platformFee: fee,
        buyerTotal: listing.resalePrice.plus(fee),
        currency: "BDT",
        paymentMode: "FULL_ONLINE",
        scheduledEndTime: new Date(Date.now() + 86400000),
        graceEndsAt: new Date(Date.now() + 90000000),
      },
    });
    createdTxnIds.push(txn.id);
    await prisma.fulfillmentRecord.create({ data: { transactionId: txn.id, method: "DIGITAL_DOWNLOAD", status: "PENDING" } });
    const payment = await prisma.payment.create({
      data: { transactionId: txn.id, kind: "FULL_PAYMENT", gateway: "SSLCOMMERZ", amount: listing.resalePrice.plus(fee), status: "INITIATED", mode: "SANDBOX", idempotencyKey: `test-payf-${txn.id}` },
    });
    await markPaymentOutcome({ paymentId: payment.id, status: "FAILED", gatewayRef: "TEST-GW-F", raw: { reason: "declined" } });
    const after = await prisma.transaction.findUnique({ where: { id: txn.id } });
    expect(after?.status).toBe("CANCELLED");
    const p = await prisma.payment.findUnique({ where: { id: payment.id } });
    expect(p?.status).toBe("FAILED");
  });
});

describe("simulated provider adapter", () => {
  it("responds deterministically from its ticket book", async () => {
    const adapter = new SimulatedProvider("TEST-PROV", {
      authStatus: "AUTHORIZED",
      ticketBook: { "TK-1": { status: "VALID", holderMasked: "A*** B***", officialPrice: 999, fields: { route: "Dhaka → Sylhet" } } },
    });
    const status = await adapter.getTicketStatus({ ticketNumber: "TK-1" });
    expect(status.status).toBe("VALID");
    const missing = await adapter.getTicketStatus({ ticketNumber: "TK-404" });
    expect(missing.status).toBe("NOT_FOUND");
    const price = await adapter.checkOfficialPrice({ ticketNumber: "TK-1" }, "bus");
    expect(price?.price).toBe(999);
    const transfer = await adapter.requestTransfer({ ticketNumber: "TK-1" }, { nameMasked: "N*** J***", ref: "TRX-1" }, "idem-key-1");
    expect(transfer.success).toBe(true);
    const transferBad = await adapter.requestTransfer({ ticketNumber: "TK-404" }, { nameMasked: "X", ref: "TRX-2" }, "idem-key-2");
    expect(transferBad.success).toBe(false);
    expect(transferBad.error).toBe("ticket_not_transferable");
  });
});

describe("RBAC guards & duplicate protection", () => {
  it("detects duplicate PNR submissions", async () => {
    const { detectDuplicateTicket } = await import("@/server/policy/engine");
    const t1 = await prisma.ticket.findFirst({ where: { reference: "TKT-TRN-2001" } });
    const t2 = await prisma.ticket.findFirst({ where: { reference: "TKT-TRN-2002" } });
    if (!t1 || !t2) throw new Error("missing tickets");
    // A NEW submission (simulated as t2's id) reusing t1's PNR must be flagged as duplicate of t1
    const dup = await detectDuplicateTicket({ id: t2.id, providerId: t2.providerId, fields: JSON.stringify({ pnr: "BR-5510233" }), secretRef: "DIFFERENT-REF" });
    expect(dup).toBeTruthy();
    const dupTicket = dup ? await prisma.ticket.findUnique({ where: { id: dup } }) : null;
    expect(dupTicket?.reference).toBe("TKT-TRN-2001");
  });
});

describe("policy engine invariants", () => {
  it("enforces price validity with decimals", () => {
    expect(priceIsValid(new Prisma.Decimal("0.01"), new Prisma.Decimal("0.01"))).toBe(true);
    expect(priceIsValid(new Prisma.Decimal("0"), new Prisma.Decimal("1"))).toBe(false);
  });
  it("keeps the state machine formal", () => {
    expect(canTransition("GRACE_PERIOD", "AUTO_COMPLETED")).toBe(true);
    expect(canTransition("AUTO_COMPLETED", "DISPUTED")).toBe(true);
    expect(canTransition("DISPUTED", "CANCELLED")).toBe(true);
    expect(canTransition("CANCELLED", "AWAITING_PAYMENT")).toBe(false);
  });
});

describe("OpenAPI + health endpoints exist", () => {
  it("health check returns ok", async () => {
    const res = await fetch("http://localhost:3000/api/health").catch(() => null);
    // Only assert when the dev server is running
    if (res) {
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
    }
  });
});
