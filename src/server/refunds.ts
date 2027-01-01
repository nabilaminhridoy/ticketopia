import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BusinessError } from "@/server/api";
import { genCode } from "@/lib/utils";
import { refundStatus } from "@/server/payments/sslcommerz";
import { gatewayFor, type GatewayName } from "@/server/payments/gateways";
import { notify } from "@/server/notifications";
import { audit } from "@/server/audit";
import { idempotencyKeyFor } from "@/server/policy/engine";

/** Buyer requests an ordinary ticket-price refund - Online Copy transactions only. */
export async function requestRefund(input: {
  transactionId: string;
  requesterId: string;
  problemCategory: string;
  incidentAt?: Date | null;
  description: string;
  videoFileId?: string;
  evidence?: Record<string, unknown>;
}) {
  const txn = await prisma.transaction.findUnique({ where: { id: input.transactionId }, include: { refundRequests: true } });
  if (!txn || txn.buyerId !== input.requesterId) throw new BusinessError("Transaction not found", { status: 404 });

  if (txn.ticketType !== "ONLINE_COPY") {
    throw new BusinessError("Ordinary ticket-price refunds apply to Online Copy transactions only. Ticketopia does not collect the seller's ticket price for hardcopy sales - please use the dispute flow instead.", { code: "REFUND_TYPE_NOT_ELIGIBLE" });
  }
  if (["CANCELLED"].includes(txn.status)) throw new BusinessError("Transaction is cancelled");

  const paid = await prisma.payment.findFirst({ where: { transactionId: txn.id, kind: "FULL_PAYMENT", status: "SUCCEEDED" } });
  if (!paid) throw new BusinessError("There is no completed payment to refund");
  const released = await prisma.sellerPayout.findFirst({ where: { transactionId: txn.id, status: { in: ["PROCESSING", "PAID"] } } });
  if (released) throw new BusinessError("The seller has already been paid. Please contact support.");
  const already = txn.refundRequests.find((r) => !["REJECTED", "FAILED"].includes(r.status));
  if (already) throw new BusinessError("A refund request already exists for this transaction", { code: "DUPLICATE_REFUND_REQUEST" });

  const request = await prisma.refundRequest.create({
    data: {
      code: genCode("RFD"),
      transactionId: input.transactionId,
      requesterId: input.requesterId,
      problemCategory: input.problemCategory,
      incidentAt: input.incidentAt ?? null,
      description: input.description.slice(0, 2000),
      videoFileId: input.videoFileId ?? null,
      evidence: JSON.stringify(input.evidence ?? {}),
    },
  });
  await notify({ userId: txn.sellerId, category: "REFUND", title: "Refund requested", body: `A refund request (${request.code}) was raised on ${txn.code}.` });
  await audit({ action: "REFUND_REQUESTED", actorId: input.requesterId, entityType: "RefundRequest", entityId: request.id });
  return request;
}

export async function reviewRefund(input: { refundId: string; adminId: string; action: "UNDER_REVIEW" | "APPROVE" | "REJECT"; notes?: string; waiveFee?: boolean }) {
  const refund = await prisma.refundRequest.findUnique({ where: { id: input.refundId }, include: { transaction: true } });
  if (!refund) throw new BusinessError("Refund request not found", { status: 404 });
  if (["PROCESSED", "REJECTED"].includes(refund.status)) throw new BusinessError("Refund request is already finalized");

  if (input.action === "UNDER_REVIEW") {
    await prisma.refundRequest.update({ where: { id: refund.id }, data: { status: "UNDER_REVIEW", reviewerId: input.adminId } });
    return { status: "UNDER_REVIEW" };
  }
  if (input.action === "REJECT") {
    await prisma.refundRequest.update({ where: { id: refund.id }, data: { status: "REJECTED", reviewerId: input.adminId, reviewNotes: input.notes ?? null, decidedAt: new Date() } });
    await audit({ action: "REFUND_REJECTED", actorId: input.adminId, entityType: "RefundRequest", entityId: refund.id });
    await notify({ userId: refund.requesterId, category: "REFUND", title: "Refund rejected", body: `Refund ${refund.code} was rejected. ${input.notes ?? ""}` });
    return { status: "REJECTED" };
  }

  // APPROVE → PROCESSING → execute → PROCESSED (approval is NOT the same as processed)

  const payment = await prisma.payment.findFirst({
    where: { transactionId: refund.transactionId, kind: "FULL_PAYMENT", status: "SUCCEEDED" },
    orderBy: { createdAt: "desc" },
  });
  if (!payment) throw new BusinessError("No successful original payment found to refund", { code: "NO_ORIGINAL_PAYMENT" });

  const alreadyRefunded = await prisma.refundTransaction.findFirst({ where: { refundRequestId: refund.id, status: "SUCCEEDED" } });
  if (alreadyRefunded) throw new BusinessError("Duplicate refund execution blocked (idempotency)", { code: "DUPLICATE_REFUND_EXECUTION" });

  // Claim the request so two approvals cannot both send money
  const claim = await prisma.refundRequest.updateMany({
    where: { id: refund.id, status: { in: ["REQUESTED", "UNDER_REVIEW", "FAILED"] } },
    data: { status: "PROCESSING", reviewerId: input.adminId, reviewNotes: input.notes ?? null },
  });
  if (claim.count !== 1) throw new BusinessError("Refund is already being processed", { status: 409 });
  // A refunded order must not also be paid out to the seller
  const released = await prisma.sellerPayout.findFirst({ where: { transactionId: refund.transactionId, status: { in: ["PROCESSING", "PAID"] } } });
  if (released) {
    await prisma.refundRequest.update({ where: { id: refund.id }, data: { status: "FAILED" } });
    throw new BusinessError("The seller has already been paid for this order", { status: 409 });
  }
  await prisma.sellerPayout.updateMany({ where: { transactionId: refund.transactionId }, data: { status: "ON_HOLD" } });

  const gateway = gatewayFor((payment.gateway as GatewayName) ?? "MOCK");
  const refundAmount = new Prisma.Decimal(refund.transaction.ticketPrice); // fee is ordinarily non-refundable
  const idem = idempotencyKeyFor("refund", refund.id, refundAmount.toString());

  const rt = await prisma.refundTransaction.upsert({
    where: { idempotencyKey: idem },
    update: { status: "PROCESSING" },
    create: {
      refundRequestId: refund.id,
      paymentId: payment.id,
      gateway: gateway.name,
      amount: refundAmount,
      status: "PROCESSING",
      idempotencyKey: idem,
      mode: gateway.mode,
    },
  });

  try {
    const result = await gateway.refund({ gatewayRef: payment.gatewayRef ?? payment.id, amount: refundAmount, idempotencyKey: idem });
    const done = result.status === "SUCCEEDED";
    await prisma.refundTransaction.update({ where: { id: rt.id }, data: { status: result.status, gatewayRef: result.gatewayRef, rawPayload: JSON.stringify({ ...result.raw, waiveFee: !!input.waiveFee }) } });
    if (!done) return { status: "PROCESSING" };
    await finishRefund(rt.id);
    return { status: "PROCESSED" };
  } catch (err) {
    await prisma.refundTransaction.update({ where: { id: rt.id }, data: { status: "FAILED", rawPayload: JSON.stringify({ error: String(err) }) } });
    await prisma.refundRequest.update({ where: { id: refund.id }, data: { status: "FAILED" } });
    throw new BusinessError(`Refund execution failed: ${String(err)}`, { code: "REFUND_EXECUTION_FAILED" });
  }
}

/** Record a refund the gateway has confirmed. Safe to call twice. */
async function finishRefund(refundTransactionId: string) {
  const rt = await prisma.refundTransaction.findUniqueOrThrow({ where: { id: refundTransactionId }, include: { refundRequest: { include: { transaction: true } } } });
  const refund = rt.refundRequest;
  const claim = await prisma.refundRequest.updateMany({ where: { id: refund.id, status: "PROCESSING" }, data: { status: "PROCESSED", decidedAt: new Date() } });
  if (claim.count !== 1) return;
  await prisma.refundTransaction.update({ where: { id: rt.id }, data: { status: "SUCCEEDED" } });
  if (rt.paymentId) await prisma.payment.update({ where: { id: rt.paymentId }, data: { status: "REFUNDED" } });
  await prisma.ledgerEntry.create({ data: { transactionId: refund.transactionId, type: "REFUND", account: "REFUND_OUT", debit: rt.amount, currency: "BDT", note: `Refund ${refund.code} through original payment route (${rt.gateway})` } });
  if (JSON.parse(rt.rawPayload).waiveFee) {
    await prisma.ledgerEntry.create({ data: { transactionId: refund.transactionId, type: "REFUND", account: "PLATFORM_REVENUE", debit: refund.transaction.platformFee, currency: "BDT", note: "Platform fee refunded (platform-caused failure exception)" } });
  }
  await notify({ userId: refund.requesterId, category: "REFUND", title: "Refund processed", body: `Refund ${refund.code} of ৳${rt.amount.toString()} was processed to your original payment route.`, data: { transactionId: refund.transactionId } });
  await audit({ action: "REFUND_PROCESSED", entityType: "RefundRequest", entityId: refund.id, meta: { amount: rt.amount.toString(), gateway: rt.gateway } });
}

/** Called by the worker: ask SSLCommerz about refunds it has accepted but not yet completed. */
export async function settlePendingRefunds() {
  const pending = await prisma.refundTransaction.findMany({ where: { gateway: "SSLCOMMERZ", status: "PROCESSING", gatewayRef: { not: null } }, take: 20 });
  for (const rt of pending) {
    const status = await refundStatus(rt.gatewayRef!);
    if (status === "refunded") await finishRefund(rt.id);
    else if (status === "cancelled") {
      await prisma.refundTransaction.update({ where: { id: rt.id }, data: { status: "FAILED" } });
      await prisma.refundRequest.update({ where: { id: rt.refundRequestId }, data: { status: "FAILED" } });
    }
  }
}
