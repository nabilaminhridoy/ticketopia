import "server-only";
import { createSslSession } from "@/server/payments/sslcommerz";
import { createBkashPayment } from "@/server/payments/bkash";
import { availableGateways, type GatewayName } from "@/server/payments/gateways";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BusinessError } from "@/server/api";
import { canTransition, GRACE_HOURS } from "@/lib/enums";
import { loadFeePolicy, computeTotals } from "@/server/pricing";
import { genCode } from "@/lib/utils";
import { notify } from "@/server/notifications";
import { audit } from "@/server/audit";
import { getAdapter, logProviderOperation } from "@/server/providers/registry";
import { idempotencyKeyFor } from "@/server/policy/engine";

// ─────────────────────────────────────────────────────────────────────────────
// Transaction state machine & workflow orchestration.
// Every transition is validated server-side and journalled in TransactionEvent.
// ─────────────────────────────────────────────────────────────────────────────

const OPEN_PAYMENT = ["INITIATED", "PENDING", "PROCESSING"];

export async function transition(
  txnId: string,
  to: string,
  actor: "SYSTEM" | "BUYER" | "SELLER" | "ADMIN",
  reason?: string,
  data?: Record<string, unknown>,
  db: Prisma.TransactionClient = prisma
) {
  const txn = await db.transaction.findUnique({ where: { id: txnId } });
  if (!txn) throw new BusinessError("Transaction not found", { status: 404 });
  if (txn.status === to) return txn; // idempotent
  if (!canTransition(txn.status, to)) {
    throw new BusinessError(`Illegal state transition ${txn.status} → ${to}`, { code: "ILLEGAL_TRANSITION" });
  }
  // Compare-and-set: apply only if nobody else moved the transaction meanwhile
  const moved = await db.transaction.updateMany({
    where: { id: txnId, status: txn.status },
    data: {
      status: to,
      completedAt: to === "COMPLETED" ? new Date() : undefined,
      cancelledAt: to === "CANCELLED" ? new Date() : undefined,
      cancelReason: to === "CANCELLED" ? reason ?? null : undefined,
    },
  });
  if (moved.count !== 1) throw new BusinessError("Transaction changed, please retry", { status: 409 });
  await db.transactionEvent.create({
    data: {
      transactionId: txnId,
      fromStatus: txn.status,
      toStatus: to,
      actor,
      reason: reason ?? null,
      data: JSON.stringify(data ?? {}),
    },
  });
  return db.transaction.findUniqueOrThrow({ where: { id: txnId } });
}

/** Put a reserved listing back on sale. */
async function releaseListing(db: Prisma.TransactionClient, listingId: string) {
  await db.listing.updateMany({ where: { id: listingId, status: "RESERVED" }, data: { status: "ACTIVE" } });
}

/** Cancel unpaid purchases older than `before`, with their open payments, and free the listings. */
export async function expireStalePayments(before: Date) {
  const stale = await prisma.transaction.findMany({ where: { status: "AWAITING_PAYMENT", createdAt: { lt: before }, payments: { none: { status: "PROCESSING" } } }, take: 50 });
  for (const t of stale) {
    await prisma.$transaction(async (tx) => {
      const moved = await tx.transaction.updateMany({
        where: { id: t.id, status: "AWAITING_PAYMENT" },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "payment_timeout" },
      });
      if (moved.count !== 1) return; // paid in the meantime
      await tx.transactionEvent.create({ data: { transactionId: t.id, fromStatus: "AWAITING_PAYMENT", toStatus: "CANCELLED", actor: "SYSTEM", reason: "payment_timeout" } });
      await tx.payment.updateMany({ where: { transactionId: t.id, status: { in: OPEN_PAYMENT } }, data: { status: "CANCELLED" } });
      await releaseListing(tx, t.listingId);
    });
  }
}

/** Buyer purchases an ACTIVE listing. Price/fee computed server-side only. */
export async function createPurchase(input: { listingId: string; buyerId: string; ip?: string; gateway?: GatewayName }) {
  const listing = await prisma.listing.findUnique({
    where: { id: input.listingId },
    include: { ticket: { include: { eligibility: true } }, seller: { include: { sellerProfile: true } } },
  });
  if (!listing) throw new BusinessError("Listing not found", { status: 404 });
  if (listing.status !== "ACTIVE") throw new BusinessError("Listing is not available for purchase");
  if (listing.sellerId === input.buyerId) throw new BusinessError("You cannot buy your own listing");
  if (listing.priceVerificationStatus !== "VERIFIED") throw new BusinessError("Listing price verification is not valid");
  if (!listing.ticket.eligibility || listing.ticket.eligibility.overall !== "ELIGIBLE") {
    throw new BusinessError("Ticket is not resale-eligible");
  }

  const policy = await loadFeePolicy();
  const totals = computeTotals(listing.resalePrice, policy);
  const isHardcopy = listing.ticket.ticketType === "HARDCOPY";

  const scheduledEnd = listing.ticket.scheduledEndTime ?? addHours(listing.ticket.eventDate ?? new Date(), 6);
  const graceEndsAt = addHours(scheduledEnd, GRACE_HOURS);

  const amountDue = isHardcopy ? totals.fee : totals.total;

  const available = availableGateways();
  if (available.length === 0) throw new BusinessError("Online payment is not configured", { status: 503 });
  const gateway = input.gateway ?? available[0];
  if (!available.includes(gateway)) throw new BusinessError("That payment method is not available");

  const { txn, payment } = await prisma.$transaction(async (tx) => {
    // Atomic claim: only one buyer can move the listing out of ACTIVE
    const claim = await tx.listing.updateMany({
      where: { id: listing.id, status: "ACTIVE" },
      data: { status: "RESERVED" },
    });
    if (claim.count !== 1) throw new BusinessError("This listing already has an active purchase in progress", { status: 409 });
    const created = await tx.transaction.create({
      data: {
        code: genCode("TRX"),
        listingId: listing.id,
        buyerId: input.buyerId,
        sellerId: listing.sellerId,
        ticketType: listing.ticket.ticketType,
        status: "AWAITING_PAYMENT",
        ticketPrice: totals.price,
        platformFee: totals.fee,
        buyerTotal: totals.total,
        courierFee: new Prisma.Decimal(0),
        currency: "BDT",
        paymentMode: isHardcopy ? "FEE_ONLY_ONLINE" : "FULL_ONLINE",
        scheduledEndTime: scheduledEnd,
        graceEndsAt,
      },
    });
    await tx.transactionEvent.create({
      data: { transactionId: created.id, toStatus: "AWAITING_PAYMENT", actor: "BUYER", reason: "purchase_initiated" },
    });
    await tx.fulfillmentRecord.create({
      data: {
        transactionId: created.id,
        method: isHardcopy ? "FACE_TO_FACE" : "DIGITAL_DOWNLOAD",
        status: "PENDING",
      },
    });
    // Buyer pays the fee only (hardcopy) or the full amount (online copy)
    const payment = await tx.payment.create({
      data: {
        transactionId: created.id,
        kind: isHardcopy ? "PLATFORM_FEE" : "FULL_PAYMENT",
        gateway,
        amount: amountDue,
        currency: "BDT",
        status: "INITIATED",
        mode: process.env.PAYMENT_MODE === "live" ? "LIVE" : "SANDBOX",
        idempotencyKey: idempotencyKeyFor("pay", created.id, isHardcopy ? "fee" : "full"),
      },
    });
    return { txn: created, payment };
  });

  await notify({
    userId: listing.sellerId,
    category: "TRANSACTION",
    title: "Your listing received a purchase",
    body: `Listing ${listing.title} has a new purchase (${txn.code}) awaiting payment confirmation.`,
    data: { transactionId: txn.id },
  });

  let checkoutUrl = "";
  try {
    const buyer = await prisma.user.findUniqueOrThrow({ where: { id: input.buyerId }, select: { name: true, email: true, phone: true } });
    const session =
      gateway === "BKASH"
        ? await createBkashPayment({ paymentId: payment.id, amount: amountDue.toString(), payer: buyer.phone?.slice(-11) || "ticketopia" })
        : await createSslSession({ paymentId: payment.id, amount: amountDue.toString(), productName: listing.title, customer: buyer });
    await prisma.payment.update({ where: { id: payment.id }, data: { gatewayRef: session.gatewayRef, status: "PENDING" } });
    checkoutUrl = session.redirectUrl;
  } catch (err) {
    // No payment page means no order: release the ticket straight away
    await markPaymentOutcome({ paymentId: payment.id, status: "FAILED", raw: { reason: "session_failed" } });
    throw err;
  }
  return { transaction: txn, paymentId: payment.id, amountDue: amountDue.toString(), checkoutUrl };
}

/** Called by payment callback/webhook. Idempotent; moves txn to PAYMENT_CONFIRMED. */
export async function markPaymentOutcome(input: { paymentId: string; status: "SUCCEEDED" | "FAILED" | "CANCELLED"; gatewayRef?: string; raw?: Record<string, unknown> }) {
  const payment = await prisma.payment.findUnique({ where: { id: input.paymentId }, include: { transaction: { include: { listing: true } } } });
  if (!payment) throw new BusinessError("Payment not found", { status: 404 });
  const succeeded = input.status === "SUCCEEDED";
  const txn = payment.transaction;

  // All writes commit together, so a failure leaves the payment open for a retry
  const result = await prisma.$transaction(async (tx) => {
    // A success may still arrive after a failure or timeout: the money was taken, so record it
    const claim = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: succeeded ? [...OPEN_PAYMENT, "FAILED", "CANCELLED"] : OPEN_PAYMENT } },
      data: {
        status: input.status,
        gatewayRef: input.gatewayRef ?? payment.gatewayRef,
        rawPayload: JSON.stringify(input.raw ?? {}),
      },
    });
    const updated = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (claim.count !== 1) return { updated, outcome: "DUPLICATE" as const };

    const current = await tx.transaction.findUniqueOrThrow({ where: { id: txn.id } });
    if (current.status !== "AWAITING_PAYMENT") {
      return { updated, outcome: succeeded ? ("LATE" as const) : ("DUPLICATE" as const) };
    }

    if (!succeeded) {
      await transition(txn.id, "CANCELLED", "SYSTEM", `payment_${input.status.toLowerCase()}`, undefined, tx);
      await releaseListing(tx, txn.listingId);
      return { updated, outcome: "CANCELLED" as const };
    }

    await transition(txn.id, "PAYMENT_CONFIRMED", "SYSTEM", "payment_confirmed", { gatewayRef: input.gatewayRef }, tx);

    const ledgerRows: Prisma.LedgerEntryCreateManyInput[] = [];
    if (payment.kind === "PLATFORM_FEE") {
      ledgerRows.push({ transactionId: txn.id, type: "PLATFORM_FEE", account: "PLATFORM_REVENUE", credit: payment.amount, currency: "BDT", note: "Platform fee collected online (hardcopy flow)" });
      ledgerRows.push({ transactionId: txn.id, type: "PAYMENT_ACK", account: "BUYER_PAYS", debit: payment.amount, currency: "BDT", note: "Buyer paid platform fee" });
      ledgerRows.push({ transactionId: txn.id, type: "SELLER_TICKET_PRICE", account: "SELLER_RECEIVABLE", credit: txn.ticketPrice, currency: "BDT", note: "Seller receives ticket price directly at handover (not held by platform)" });
    } else {
      ledgerRows.push({ transactionId: txn.id, type: "SELLER_TICKET_PRICE", account: "SELLER_RECEIVABLE", credit: txn.ticketPrice, currency: "BDT", note: "Ticket price collected (online copy)" });
      ledgerRows.push({ transactionId: txn.id, type: "PLATFORM_FEE", account: "PLATFORM_REVENUE", credit: txn.platformFee, currency: "BDT", note: "Platform fee collected (online copy)" });
    }
    await tx.ledgerEntry.createMany({ data: ledgerRows });

    await tx.listing.update({ where: { id: txn.listingId }, data: { status: "SOLD" } });
    await tx.listingEvent.create({ data: { listingId: txn.listingId, type: "SOLD", data: JSON.stringify({ transactionId: txn.id }) } });

    // Move fulfillment forward
    if (txn.ticketType === "ONLINE_COPY") {
      await transition(txn.id, "FULFILLMENT_PROCESSING", "SYSTEM", "provider_transfer_initiated", undefined, tx);
    } else {
      await transition(txn.id, "FULFILLMENT_PENDING", "SYSTEM", "awaiting_physical_handover", undefined, tx);
    }
    return { updated, outcome: "CONFIRMED" as const };
  });
  const updated = result.updated;

  if (result.outcome === "LATE") {
    await audit({ action: "LATE_PAYMENT_NEEDS_REFUND", entityType: "Payment", entityId: payment.id, meta: { transactionId: txn.id } });
    await notify({ userId: txn.buyerId, category: "PAYMENT", title: "Payment received after cancellation", body: `Your payment for ${txn.code} arrived after the order was cancelled. Please contact support for a refund.`, data: { transactionId: txn.id } });
  }
  if (result.outcome !== "CONFIRMED") return updated;

  await notify({ userId: txn.buyerId, category: "PAYMENT", title: "Payment confirmed", body: `Payment for ${txn.code} was confirmed.`, data: { transactionId: txn.id } });
  await notify({ userId: txn.sellerId, category: "PAYMENT", title: "Payment confirmed", body: `Payment for your sale ${txn.code} was confirmed.`, data: { transactionId: txn.id } });
  return updated;
}

/** Online copy: after payment, provider-approved transfer/reissue produces the deliverable. */
export async function executeDigitalDelivery(txnId: string, actorId: string) {
  const txn = await prisma.transaction.findUnique({ where: { id: txnId }, include: { listing: { include: { ticket: true } }, fulfillment: true, buyer: true } });
  if (!txn || !txn.fulfillment) throw new BusinessError("Transaction not found", { status: 404 });
  if (txn.status !== "FULFILLMENT_PROCESSING") throw new BusinessError(`Cannot deliver from state ${txn.status}`);

  const ticket = txn.listing.ticket;
  const fields = safeJson(ticket.fields) as Record<string, unknown>;
  const adapter = await getAdapter(ticket.providerId);
  const idem = idempotencyKeyFor("transfer", txn.id);
  const started = Date.now();

  const activePolicy = await prisma.providerPolicy.findFirst({ where: { providerId: ticket.providerId, status: "ACTIVE" }, orderBy: { effectiveFrom: "desc" } });
  const rules = activePolicy ? safeJson(activePolicy.rules) as Record<string, unknown> : {};
  const needsReissue = rules.reissueRequired === true;
  const lookup = { ticketNumber: ticket.secretRef || undefined, pnr: fields.pnr ? String(fields.pnr) : undefined };

  const result = needsReissue
    ? await adapter.requestReissue(lookup, { nameMasked: maskName(txn.buyer.name), ref: txn.code }, idem)
    : await adapter.requestTransfer(lookup, { nameMasked: maskName(txn.buyer.name), ref: txn.code }, idem);

  await logProviderOperation({
    providerId: ticket.providerId,
    type: needsReissue ? "REQUEST_REISSUE" : "REQUEST_TRANSFER",
    ticketId: ticket.id,
    transactionId: txn.id,
    status: result.success ? "SUCCESS" : "FAILED",
    mode: adapter.mode,
    request: { toHolder: maskName(txn.buyer.name), idempotencyKey: idem },
    response: { operationRef: result.operationRef, error: result.error ?? null },
    latencyMs: Date.now() - started,
    idempotencyKey: idem,
  });

  if (!result.success) {
    throw new BusinessError(`Provider could not ${needsReissue ? "reissue" : "transfer"} the ticket: ${result.error}. Delivery withheld - the seller's original ticket is never forwarded when provider approval is required.`);
  }

  // Persist a transfer/reissue artefact (a synthetic document key - real integrations
  // would store the provider-issued PDF here).
  const artefactKey = `transferred/${txn.code}/${result.newTicketRef ?? result.operationRef}.txt`;
  const file = await prisma.fileObject.create({
    data: {
      ownerUserId: txn.buyerId,
      storageKey: artefactKey,
      originalName: `ticketopia-transferred-${txn.code}.txt`,
      mimeType: "text/plain",
      sizeBytes: 256,
      visibility: "PRIVATE",
    },
  });

  await prisma.fulfillmentRecord.update({
    where: { id: txn.fulfillment.id },
    data: { status: "DELIVERED", digitalFileId: file.id, method: needsReissue ? "EMAIL_DELIVERY" : "DIGITAL_DOWNLOAD" },
  });
  await transition(txnId, "FULFILLED", "SYSTEM", `provider_${needsReissue ? "reissue" : "transfer"}_completed`, { operationRef: result.operationRef });
  await transition(txnId, "AWAITING_COMPLETION", "SYSTEM", "awaiting_grace_period");

  // scheduledEnd+24h handling is done by the AUTO_COMPLETE job; set GRACE immediately
  await setGrace(txnId);

  await notify({
    userId: txn.buyerId,
    category: "FULFILLMENT",
    title: "Your ticket is ready",
    body: `Provider-approved ${needsReissue ? "reissued" : "transferred"} ticket for ${txn.code} is available in your purchases.`,
    data: { transactionId: txnId },
  });
  await audit({ action: "DIGITAL_DELIVERY_EXECUTED", actorId, entityType: "Transaction", entityId: txnId, meta: { operationRef: result.operationRef } });
}

export async function setGrace(txnId: string) {
  const txn = await prisma.transaction.findUnique({ where: { id: txnId } });
  if (!txn) return;
  const graceEndsAt = addHours(txn.scheduledEndTime ?? new Date(), GRACE_HOURS);
  await prisma.transaction.update({ where: { id: txnId }, data: { graceEndsAt } });
  if (canTransition(txn.status, "GRACE_PERIOD")) {
    await transition(txnId, "GRACE_PERIOD", "SYSTEM", `grace_period_until_${graceEndsAt.toISOString()}`);
  }
}

/** Seller handover steps apply only to a paid hardcopy order still awaiting handover. */
function requireHandoverState(txn: { ticketType: string; status: string }) {
  if (txn.ticketType !== "HARDCOPY" || txn.status !== "FULFILLMENT_PENDING") {
    throw new BusinessError("Handover is not possible for this order now", { status: 409 });
  }
}

/** Hardcopy handover acknowledgements. */
export async function arrangeHandover(txnId: string, sellerId: string, input: { method: "FACE_TO_FACE" | "COURIER"; locationHint?: string; courierName?: string; courierFee?: number }) {
  const txn = await prisma.transaction.findUnique({ where: { id: txnId }, include: { fulfillment: true } });
  if (!txn || txn.sellerId !== sellerId) throw new BusinessError("Not authorized for this transaction", { status: 403 });
  if (!txn.fulfillment) throw new BusinessError("Fulfillment record missing");
  requireHandoverState(txn);
  if (txn.fulfillment.status !== "PENDING") throw new BusinessError("Handover is already arranged");
  await prisma.fulfillmentRecord.update({
    where: { id: txn.fulfillment.id },
    data: {
      method: input.method,
      locationHint: input.locationHint ?? null,
      courierName: input.courierName ?? null,
      codAmount: input.method === "COURIER" ? new Prisma.Decimal(input.courierFee ?? 0) : new Prisma.Decimal(0),
      status: input.method === "COURIER" ? "IN_TRANSIT" : "ARRANGED",
    },
  });
  if (input.courierFee && input.courierFee > 0) {
    await prisma.ledgerEntry.create({
      data: { transactionId: txnId, type: "COURIER_FEE", account: "GATEWAY", debit: new Prisma.Decimal(input.courierFee), currency: "BDT", note: "Courier fee recorded separately from ticket price" },
    });
    await prisma.transaction.update({ where: { id: txnId }, data: { courierFee: new Prisma.Decimal(input.courierFee) } });
  }
  await notify({ userId: txn.buyerId, category: "FULFILLMENT", title: "Handover arranged", body: `The seller arranged ${input.method === "COURIER" ? `courier delivery (${input.courierName ?? "courier"})` : "a face-to-face handover"} for ${txn.code}.`, data: { transactionId: txnId } });
}

export async function sellerAcknowledgeHandover(txnId: string, sellerId: string, evidenceFileId?: string) {
  const txn = await prisma.transaction.findUnique({ where: { id: txnId }, include: { fulfillment: true } });
  if (!txn || txn.sellerId !== sellerId || !txn.fulfillment) throw new BusinessError("Not authorized", { status: 403 });
  requireHandoverState(txn);
  await prisma.fulfillmentRecord.update({
    where: { id: txn.fulfillment.id },
    data: { sellerAcknowledgedAt: new Date(), status: "DELIVERED", handoverEvidenceFileId: evidenceFileId ?? null },
  });
  await transition(txnId, "FULFILLED", "SELLER", "seller_acknowledged_handover");
  await transition(txnId, "AWAITING_COMPLETION", "SELLER", "awaiting_buyer_confirmation");
  await setGrace(txnId);
  await notify({ userId: txn.buyerId, category: "FULFILLMENT", title: "Handover acknowledged", body: `The seller acknowledged the handover for ${txn.code}. Please confirm receipt.`, data: { transactionId: txnId } });
}

export async function buyerConfirmReceipt(txnId: string, buyerId: string, proofFileId?: string) {
  const txn = await prisma.transaction.findUnique({ where: { id: txnId }, include: { fulfillment: true } });
  if (!txn || txn.buyerId !== buyerId || !txn.fulfillment) throw new BusinessError("Not authorized", { status: 403 });
  // Receipt can only be confirmed after the ticket was delivered
  if (txn.fulfillment.status !== "DELIVERED") throw new BusinessError("Nothing to confirm yet");
  await prisma.fulfillmentRecord.update({
    where: { id: txn.fulfillment.id },
    data: { buyerConfirmedAt: new Date(), status: "CONFIRMED", handoverEvidenceFileId: proofFileId ?? txn.fulfillment.handoverEvidenceFileId },
  });
  // Operational completion may only happen after grace rules; buyer confirmation
  // moves to AWAITING_COMPLETION/GRACE but completion is job-driven & idempotent.
  if (txn.status === "FULFILLED") {
    await transition(txnId, "AWAITING_COMPLETION", "BUYER", "buyer_confirmed_receipt");
    await setGrace(txnId);
  }
  await notify({ userId: txn.sellerId, category: "FULFILLMENT", title: "Buyer confirmed receipt", body: `The buyer confirmed receipt for ${txn.code}. Payout follows completion rules.`, data: { transactionId: txnId } });
}

/** Auto/manual completion. Idempotent via autoCompleteJobRun + CompletionRecord unique. */
export async function completeTransaction(txnId: string, completionType: "AUTO" | "MANUAL", actorId?: string) {
  const txn = await prisma.transaction.findUnique({ where: { id: txnId }, include: { disputes: true, completion: true } });
  if (!txn) throw new BusinessError("Transaction not found", { status: 404 });
  if (txn.completion) return txn; // idempotent
  if (["COMPLETED", "CANCELLED"].includes(txn.status)) return txn;

  const activeDispute = txn.disputes.find((d) => !["RESOLVED_BUYER", "RESOLVED_SELLER", "REJECTED", "CANCELLED"].includes(d.status));
  if (activeDispute) throw new BusinessError("Cannot complete: active dispute exists", { code: "DISPUTE_ACTIVE" });

  if (completionType === "AUTO") {
    const graceEnd = txn.graceEndsAt ? new Date(txn.graceEndsAt).getTime() : null;
    if (!graceEnd || Date.now() < graceEnd) throw new BusinessError("Grace period not elapsed");
    if (txn.autoCompleteJobRun) return txn;
    await prisma.transaction.update({ where: { id: txnId }, data: { autoCompleteJobRun: true } });
  }

  const fulfilmentOk = await prisma.fulfillmentRecord.findUnique({ where: { transactionId: txnId } });
  if (!fulfilmentOk || !["DELIVERED", "CONFIRMED"].includes(fulfilmentOk.status)) {
    throw new BusinessError("Fulfillment conditions not satisfied for completion", { code: "FULFILLMENT_INCOMPLETE" });
  }

  await prisma.completionRecord.create({
    data: {
      transactionId: txnId,
      scheduledEndTime: txn.scheduledEndTime ?? new Date(),
      graceEndsAt: txn.graceEndsAt ?? new Date(),
      completionType,
      disputeExists: false,
      proofNote: completionType === "AUTO"
        ? "Auto-completed: scheduled end time + 24h grace elapsed with no dispute. Does NOT prove actual travel or attendance."
        : "Manually completed by admin.",
    },
  });

  const toState = txn.status === "GRACE_PERIOD" || txn.status === "AWAITING_COMPLETION" ? "AUTO_COMPLETED" : "COMPLETED";
  if (canTransition(txn.status, toState)) await transition(txnId, toState, completionType === "AUTO" ? "SYSTEM" : "ADMIN", completionType === "AUTO" ? "grace_period_elapsed_auto_completed" : "manual_admin_completion");
  if (canTransition(toState, "COMPLETED") && toState !== "COMPLETED") await transition(txnId, "COMPLETED", "SYSTEM", "completion_recorded");

  // Payout becomes eligible
  const payout = await prisma.sellerPayout.findFirst({ where: { transactionId: txnId } });
  if (payout && payout.status === "PENDING") {
    await prisma.sellerPayout.update({ where: { id: payout.id }, data: { status: "ELIGIBLE", eligibleAt: new Date() } });
  }

  // Seller receives ticket price (recorded as payout leg in the ledger)
  await prisma.ledgerEntry.create({
    data: { transactionId: txnId, type: "SELLER_PAYOUT", account: "SELLER_PAID_DIRECT", debit: txn.ticketPrice, currency: "BDT", note: "Seller ticket price leg settled (payout/disbursement)" },
  });

  await notify({ userId: txn.sellerId, category: "PAYOUT", title: "Payout eligible", body: `Transaction ${txn.code} is completed. Your payout is now eligible for processing.`, data: { transactionId: txnId } });
  await notify({ userId: txn.buyerId, category: "TRANSACTION", title: "Transaction completed", body: `Transaction ${txn.code} is completed.`, data: { transactionId: txnId } });
  return prisma.transaction.findUnique({ where: { id: txnId } });
}

/** Raise a dispute; suspends payout eligibility. */
export async function raiseDispute(input: { transactionId: string; userId: string; category: string; description: string; evidenceFileId?: string }) {
  const txn = await prisma.transaction.findUnique({ where: { id: input.transactionId } });
  if (!txn) throw new BusinessError("Transaction not found", { status: 404 });
  if (txn.buyerId !== input.userId && txn.sellerId !== input.userId) throw new BusinessError("Not a participant of this transaction", { status: 403 });

  if (["AWAITING_PAYMENT", "CANCELLED", "COMPLETED"].includes(txn.status)) {
    throw new BusinessError("A dispute cannot be raised on this order", { status: 409 });
  }

  const active = await prisma.dispute.findFirst({ where: { transactionId: input.transactionId, status: { in: ["OPEN", "UNDER_REVIEW"] } } });
  if (active) throw new BusinessError("A dispute is already open for this transaction");

  const dispute = await prisma.dispute.create({
    data: {
      code: genCode("DSP"),
      transactionId: input.transactionId,
      raisedBy: input.userId,
      category: input.category,
      description: input.description,
      evidence: JSON.stringify(input.evidenceFileId ? { fileId: input.evidenceFileId } : {}),
    },
  });
  await prisma.disputeMessage.create({
    data: { disputeId: dispute.id, senderId: input.userId, author: txn.buyerId === input.userId ? "BUYER" : "SELLER", message: input.description },
  });

  if (canTransition(txn.status, "DISPUTED")) {
    await transition(input.transactionId, "DISPUTED", txn.buyerId === input.userId ? "BUYER" : "SELLER", `dispute_${dispute.code}`);
  }
  await prisma.sellerPayout.updateMany({ where: { transactionId: input.transactionId, status: { in: ["PENDING", "ELIGIBLE", "PROCESSING"] } }, data: { status: "ON_HOLD" } });

  await notify({ userId: txn.sellerId, category: "DISPUTE", title: "Dispute raised", body: `A dispute (${dispute.code}) was raised on ${txn.code}. Payout is on hold.`, data: { transactionId: input.transactionId } });
  await notify({ userId: txn.buyerId, category: "DISPUTE", title: "Dispute recorded", body: `Your dispute (${dispute.code}) on ${txn.code} was recorded.`, data: { transactionId: input.transactionId } });
  return dispute;
}

export async function resolveDispute(input: { disputeId: string; adminId: string; outcome: "RESOLVED_BUYER" | "RESOLVED_SELLER" | "REJECTED"; notes: string }) {
  const dispute = await prisma.dispute.findUnique({ where: { id: input.disputeId }, include: { transaction: true } });
  if (!dispute) throw new BusinessError("Dispute not found", { status: 404 });
  if (!["OPEN", "UNDER_REVIEW"].includes(dispute.status)) throw new BusinessError("Dispute is already decided");
  await prisma.dispute.update({
    where: { id: dispute.id },
    data: { status: input.outcome, resolutionNotes: input.notes, resolvedBy: input.adminId, resolvedAt: new Date() },
  });
  const txn = dispute.transaction;
  if (input.outcome === "RESOLVED_BUYER") {
    // refund path handled by admin via refund module; transaction completes/cancels per decision
    if (canTransition(txn.status, "UNDER_REVIEW")) await transition(txn.id, "UNDER_REVIEW", "ADMIN", "dispute_resolved_for_buyer");
    await prisma.sellerPayout.updateMany({ where: { transactionId: txn.id, status: "ON_HOLD" }, data: { status: "DISPUTED" } });
  } else if (input.outcome === "RESOLVED_SELLER") {
    await completeTransaction(txn.id, "MANUAL", input.adminId);
  } else {
    if (canTransition(txn.status, "GRACE_PERIOD")) await transition(txn.id, "GRACE_PERIOD", "ADMIN", "dispute_rejected_resume_grace");
    await prisma.sellerPayout.updateMany({ where: { transactionId: txn.id, status: "ON_HOLD" }, data: { status: "PENDING" } });
  }
  await prisma.disputeMessage.create({ data: { disputeId: dispute.id, senderId: input.adminId, author: "ADMIN", message: input.notes } });
  await audit({ action: "DISPUTE_RESOLVED", actorId: input.adminId, entityType: "Dispute", entityId: dispute.id, meta: { outcome: input.outcome } });
  await notify({ userId: dispute.raisedBy, category: "DISPUTE", title: "Dispute updated", body: `Dispute ${dispute.code} status: ${input.outcome}.`, data: { transactionId: txn.id } });
}

/** Provider confirmation path (online copy): operational, separate from time-based completion. */
export async function providerConfirm(txnId: string) {
  const txn = await prisma.transaction.findUnique({ where: { id: txnId }, include: { listing: { include: { ticket: true } } } });
  if (!txn) throw new BusinessError("Transaction not found", { status: 404 });
  const ticket = txn.listing.ticket;
  const adapter = await getAdapter(ticket.providerId);
  const op = await prisma.providerOperation.findFirst({ where: { transactionId: txnId, type: { in: ["REQUEST_TRANSFER", "REQUEST_REISSUE"] }, status: "SUCCESS" }, orderBy: { createdAt: "desc" } });
  const ref = op?.idempotencyKey ?? txn.code;
  const result = await adapter.confirmFulfillment(ref);
  await logProviderOperation({ providerId: ticket.providerId, type: "CONFIRM_FULFILLMENT", transactionId: txnId, status: result.confirmed ? "SUCCESS" : "FAILED", mode: adapter.mode, response: { confirmed: result.confirmed }, latencyMs: 120 });
  if (!result.confirmed) throw new BusinessError("Provider did not confirm fulfillment");
  if (canTransition(txn.status, "PROVIDER_CONFIRMED")) {
    await transition(txnId, "PROVIDER_CONFIRMED", "SYSTEM", "provider_confirmed_fulfillment");
  }
  return true;
}

export async function cancelTransaction(txnId: string, actorId: string, reason: string) {
  await prisma.$transaction(async (tx) => {
    const txn = await transition(txnId, "CANCELLED", "ADMIN", reason, undefined, tx);
    await tx.payment.updateMany({ where: { transactionId: txnId, status: { in: OPEN_PAYMENT } }, data: { status: "CANCELLED" } });
    await tx.listing.updateMany({ where: { id: txn.listingId, status: { in: ["RESERVED", "SOLD"] } }, data: { status: "ACTIVE" } });
    await tx.sellerPayout.updateMany({ where: { transactionId: txnId, status: { in: ["PENDING", "ELIGIBLE", "ON_HOLD"] } }, data: { status: "CANCELLED" } });
  });
  await audit({ action: "TRANSACTION_CANCELLED", actorId, entityType: "Transaction", entityId: txnId, meta: { reason } });
}

function addHours(d: Date, h: number): Date {
  return new Date(d.getTime() + h * 3600000);
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return {}; }
}

function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.map((p, i) => (i === 0 ? p : `${p[0]}.`)).join(" ");
}
