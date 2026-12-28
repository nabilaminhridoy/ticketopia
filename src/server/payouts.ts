import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BusinessError } from "@/server/api";
import { genCode } from "@/lib/utils";
import { notify } from "@/server/notifications";
import { audit } from "@/server/audit";

/**
 * Seller payout lifecycle. Payout depends on transaction completion + dispute rules.
 * Disbursement runs through a clearly labelled simulated payout provider; a real
 * bKash/bank payout integration requires its own provider agreement.
 */

export async function ensurePayoutRow(transactionId: string, sellerId: string, amount: Prisma.Decimal, method: string, payoutAccountId?: string) {
  const existing = await prisma.sellerPayout.findFirst({ where: { transactionId } });
  if (existing) return existing;
  return prisma.sellerPayout.create({
    data: { code: genCode("PYT"), sellerId, transactionId, method, payoutAccountId: payoutAccountId ?? null, amount, status: "PENDING", mode: "SIMULATED" },
  });
}

export async function createPayoutRowsForTransaction(transactionId: string) {
  const txn = await prisma.transaction.findUnique({ where: { id: transactionId }, include: { seller: { include: { sellerProfile: true, payoutAccounts: true } } } });
  if (!txn) return null;
  // Hardcopy buyers pay the seller directly, so the platform holds nothing to pay out
  if (txn.ticketType !== "ONLINE_COPY") return null;
  const defaultAccount = txn.seller.payoutAccounts.find((a) => a.isDefault && a.status === "VERIFIED") ?? txn.seller.payoutAccounts.find((a) => a.status === "VERIFIED");
  const method = defaultAccount?.method ?? "BKASH";
  return ensurePayoutRow(transactionId, txn.sellerId, txn.ticketPrice, method, defaultAccount?.id);
}

export async function processPayout(input: { payoutId: string; adminId: string; action: "APPROVE" | "PROCESS" | "MARK_PAID" | "FAIL" | "HOLD"; notes?: string }) {
  const payout = await prisma.sellerPayout.findUnique({ where: { id: input.payoutId }, include: { transaction: true, seller: true } });
  if (!payout) throw new BusinessError("Payout not found", { status: 404 });

  if (["APPROVE", "PROCESS", "MARK_PAID"].includes(input.action)) {
    const refund = await prisma.refundRequest.findFirst({ where: { transactionId: payout.transactionId, status: { notIn: ["REJECTED", "FAILED"] } } });
    if (refund) throw new BusinessError("Payout blocked: the order has a refund", { code: "REFUND_ACTIVE" });
  }

  switch (input.action) {
    case "APPROVE": {
      if (payout.status !== "PENDING" && payout.status !== "ON_HOLD") throw new BusinessError(`Cannot approve payout in state ${payout.status}`);
      const dispute = await prisma.dispute.findFirst({ where: { transactionId: payout.transactionId, status: { in: ["OPEN", "UNDER_REVIEW"] } } });
      if (dispute) throw new BusinessError("Payout blocked: active dispute on the transaction", { code: "DISPUTE_ACTIVE" });
      if (payout.transaction.status !== "COMPLETED") throw new BusinessError("Payout requires a COMPLETED transaction", { code: "TXN_NOT_COMPLETED" });
      await prisma.sellerPayout.update({ where: { id: payout.id }, data: { status: "ELIGIBLE", eligibleAt: new Date() } });
      break;
    }
    case "PROCESS": {
      if (payout.status !== "ELIGIBLE") throw new BusinessError(`Cannot process payout in state ${payout.status}`);
      await prisma.sellerPayout.update({ where: { id: payout.id }, data: { status: "PROCESSING" } });
      // Simulated payout provider - clearly labelled.
      const ok = Math.abs(new Prisma.Decimal(payout.amount).toNumber()) > 0;
      if (!ok) throw new BusinessError("Payout amount invalid");
      break;
    }
    case "MARK_PAID": {
      if (payout.status !== "PROCESSING") throw new BusinessError(`Cannot mark paid from state ${payout.status}`);
      await prisma.sellerPayout.update({ where: { id: payout.id }, data: { status: "PAID", processedAt: new Date() } });
      await prisma.ledgerEntry.create({
        data: { transactionId: payout.transactionId, type: "SELLER_PAYOUT", account: "SELLER_PAID_DIRECT", debit: payout.amount, currency: "BDT", note: `Payout ${payout.code} disbursed via simulated ${payout.method}` },
      });
      await notify({ userId: payout.sellerId, category: "PAYOUT", title: "Payout sent", body: `Payout ${payout.code} of ৳${new Prisma.Decimal(payout.amount).toString()} was disbursed (simulated ${payout.method}).` });
      break;
    }
    case "FAIL": {
      await prisma.sellerPayout.update({ where: { id: payout.id }, data: { status: "FAILED", failureReason: input.notes ?? "Payout provider rejected the disbursement" } });
      break;
    }
    case "HOLD": {
      await prisma.sellerPayout.update({ where: { id: payout.id }, data: { status: "ON_HOLD" } });
      break;
    }
  }
  await audit({ action: `PAYOUT_${input.action}`, actorId: input.adminId, entityType: "SellerPayout", entityId: payout.id, meta: { notes: input.notes } });
  return prisma.sellerPayout.findUnique({ where: { id: payout.id } });
}
