import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BusinessError } from "@/server/api";
import { genCode } from "@/lib/utils";
import { getAdapter, logProviderOperation } from "@/server/providers/registry";
import { priceIsValid } from "@/server/policy/engine";
import { loadFeePolicy, computeFee } from "@/server/pricing";
import { notify } from "@/server/notifications";
import { audit } from "@/server/audit";
import { FEE_POLICY_VERSION } from "@/lib/enums";

/** Create a listing from a VERIFIED, ELIGIBLE ticket. Official price is verified through the provider adapter (clearly labelled simulated). */
export async function createListing(input: { sellerId: string; ticketId: string; title: string; description?: string; resalePrice: number; resaleWindowDays?: number }) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: input.ticketId },
    include: { eligibility: true, provider: true },
  });
  if (!ticket || ticket.sellerId !== input.sellerId) throw new BusinessError("Ticket not found", { status: 404 });
  if (ticket.status !== "VERIFIED") throw new BusinessError("Ticket must be VERIFIED before listing");
  if (!ticket.eligibility || ticket.eligibility.overall !== "ELIGIBLE") {
    throw new BusinessError("Ticket resale eligibility is not ELIGIBLE — listing blocked by policy engine");
  }
  const existing = await prisma.listing.findUnique({ where: { ticketId: ticket.id } });
  if (existing && !["REJECTED", "CANCELLED", "EXPIRED"].includes(existing.status)) {
    throw new BusinessError("This ticket already has a listing");
  }

  // Official price verification — only ever as strong as its source; provenance is stored.
  const fields = safeJson(ticket.fields) as Record<string, unknown>;
  let officialPrice: Prisma.Decimal | null = null;
  let officialPriceRef: string | null = null;
  let priceStatus: "VERIFIED" | "UNVERIFIED" | "PENDING" = "PENDING";

  try {
    const adapter = await getAdapter(ticket.providerId);
    const started = Date.now();
    const priceResult = await adapter.checkOfficialPrice(
      { ticketNumber: ticket.secretRef || undefined, pnr: fields.pnr ? String(fields.pnr) : undefined },
      ticket.categoryKey
    );
    await logProviderOperation({
      providerId: ticket.providerId, type: "CHECK_PRICE", ticketId: ticket.id,
      status: priceResult ? "SUCCESS" : "FAILED", mode: adapter.mode,
      response: { price: priceResult?.price ?? null }, latencyMs: Date.now() - started,
    });
    if (priceResult) {
      officialPrice = new Prisma.Decimal(priceResult.price);
      officialPriceRef = priceResult.reference;
      priceStatus = "VERIFIED";
    }
  } catch (err) {
    priceStatus = "PENDING";
    await logProviderOperation({ providerId: ticket.providerId, type: "CHECK_PRICE", ticketId: ticket.id, status: "ERROR", mode: "SIMULATED", response: { error: String(err) }, latencyMs: 0 });
  }

  if (!officialPrice || priceStatus !== "VERIFIED") {
    throw new BusinessError("Official provider price is unavailable — listing stays pending until the price can be verified.", { code: "PRICE_UNAVAILABLE" });
  }

  const verifiedOfficialPrice = officialPrice;
  const resale = new Prisma.Decimal(input.resalePrice);
  if (!priceIsValid(resale, verifiedOfficialPrice)) {
    throw new BusinessError(`Resale price must satisfy 0 < price ≤ official price (${verifiedOfficialPrice.toString()} BDT)`, { code: "PRICE_POLICY_VIOLATION" });
  }

  const feePolicy = await loadFeePolicy();
  const fee = computeFee(resale, feePolicy);
  const expiresAt = new Date(Date.now() + (input.resaleWindowDays ?? 30) * 86400000);

  const listing = await prisma.listing.create({
    data: {
      code: genCode("LST"),
      ticketId: ticket.id,
      sellerId: input.sellerId,
      title: input.title.slice(0, 120),
      description: input.description?.slice(0, 1000),
      categoryKey: ticket.categoryKey,
      resalePrice: resale,
      officialPrice,
      currency: "BDT",
      officialPriceRef,
      officialPriceVerifiedAt: new Date(),
      priceVerificationStatus: priceStatus,
      feePolicyVersion: FEE_POLICY_VERSION,
      status: "PENDING_APPROVAL",
      expiresAt,
    },
  });
  await prisma.listingEvent.create({ data: { listingId: listing.id, type: "CREATED", actorId: input.sellerId, data: JSON.stringify({ priceSource: `SIMULATED_PROVIDER:${ticket.provider.code}`, fee: fee.toString() }) } });
  await audit({ action: "LISTING_CREATED", actorId: input.sellerId, entityType: "Listing", entityId: listing.id, meta: { priceSource: `SIMULATED_PROVIDER:${ticket.provider.code}` } });
  return listing;
}

export async function moderateListing(input: { listingId: string; adminId: string; action: "APPROVE" | "REJECT"; notes?: string }) {
  const listing = await prisma.listing.findUnique({ where: { id: input.listingId }, include: { ticket: { include: { eligibility: true } } } });
  if (!listing) throw new BusinessError("Listing not found", { status: 404 });
  if (listing.status !== "PENDING_APPROVAL" && listing.status !== "APPROVED") {
    throw new BusinessError(`Listing in state ${listing.status} cannot be moderated`);
  }

  // Re-verify policy gates at approval time
  if (!listing.ticket.eligibility || listing.ticket.eligibility.overall !== "ELIGIBLE") {
    await prisma.listing.update({ where: { id: listing.id }, data: { status: "REJECTED", moderationNotes: "Eligibility no longer ELIGIBLE at approval time" } });
    throw new BusinessError("Blocked: ticket eligibility is no longer ELIGIBLE");
  }
  if (listing.priceVerificationStatus !== "VERIFIED") {
    throw new BusinessError("Blocked: official price verification is missing or expired");
  }
  if (!priceIsValid(listing.resalePrice, listing.officialPrice)) {
    throw new BusinessError("Blocked: resale price violates price policy");
  }

  if (input.action === "APPROVE") {
    await prisma.listing.update({
      where: { id: listing.id },
      data: { status: "ACTIVE", approvedBy: input.adminId, approvedAt: new Date(), moderationNotes: input.notes ?? null },
    });
    await prisma.listingEvent.create({ data: { listingId: listing.id, type: "APPROVED", actorId: input.adminId } });
    await notify({ userId: listing.sellerId, category: "LISTING", title: "Listing approved", body: `Your listing "${listing.title}" is now live on the marketplace.`, data: { listingId: listing.id } });
  } else {
    await prisma.listing.update({ where: { id: listing.id }, data: { status: "REJECTED", moderationNotes: input.notes ?? "Rejected by moderator" } });
    await prisma.listingEvent.create({ data: { listingId: listing.id, type: "REJECTED", actorId: input.adminId } });
    await notify({ userId: listing.sellerId, category: "LISTING", title: "Listing rejected", body: `Your listing "${listing.title}" was rejected. ${input.notes ?? ""}`, data: { listingId: listing.id } });
  }
  await audit({ action: `LISTING_${input.action}`, actorId: input.adminId, entityType: "Listing", entityId: listing.id, meta: { notes: input.notes } });
}

export async function sellerListingAction(input: { listingId: string; sellerId: string; action: "PAUSE" | "RESUME" | "CANCEL" }) {
  const listing = await prisma.listing.findUnique({ where: { id: input.listingId } });
  if (!listing || listing.sellerId !== input.sellerId) throw new BusinessError("Listing not found", { status: 404 });

  const allowed: Record<string, { from: string[]; to: string }> = {
    PAUSE: { from: ["ACTIVE"], to: "PAUSED" },
    RESUME: { from: ["PAUSED"], to: "ACTIVE" },
    CANCEL: { from: ["ACTIVE", "PAUSED", "PENDING_APPROVAL"], to: "CANCELLED" },
  };
  const rule = allowed[input.action];
  if (!rule.from.includes(listing.status)) throw new BusinessError(`Cannot ${input.action.toLowerCase()} a listing in state ${listing.status}`);
  await prisma.listing.update({ where: { id: listing.id }, data: { status: rule.to } });
  await prisma.listingEvent.create({ data: { listingId: listing.id, type: input.action, actorId: input.sellerId } });
  return true;
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return {}; }
}
