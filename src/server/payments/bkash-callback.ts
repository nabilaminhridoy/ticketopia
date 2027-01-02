import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/server/audit";
import { markPaymentOutcome } from "@/server/transactions";
import { executeBkash, queryBkash, type BkashResult } from "@/server/payments/bkash";
import type { Outcome } from "@/server/payments/sslcommerz-callback";

/** The callback URL only names the payment. bKash itself is asked what happened. */
export async function settleBkashPayment(paymentID: string, status: string): Promise<{ outcome: Outcome; transactionId: string | null }> {
  const payment = paymentID ? await prisma.payment.findFirst({ where: { gateway: "BKASH", gatewayRef: { startsWith: paymentID } } }) : null;
  if (!payment || payment.gatewayRef!.split(":")[0] !== paymentID) return { outcome: "failed", transactionId: null };
  const transactionId = payment.transactionId;
  if (payment.status === "SUCCEEDED" || payment.status === "REFUNDED") return { outcome: "success", transactionId };

  // "execute" takes the money; if its reply is unclear, query the payment instead
  let result: BkashResult | undefined = status === "success" ? await executeBkash(paymentID).catch(() => undefined) : undefined;
  if (result?.transactionStatus !== "Completed") result = await queryBkash(paymentID);

  if (result.transactionStatus === "Completed" && result.trxID) {
    if (result.merchantInvoiceNumber !== payment.id || Number(result.amount).toFixed(2) !== Number(payment.amount).toFixed(2)) {
      await audit({ action: "PAYMENT_MISMATCH", entityType: "Payment", entityId: payment.id, meta: { amount: result.amount ?? null } });
      return { outcome: "failed", transactionId };
    }
    // Both ids are needed to refund later
    await markPaymentOutcome({ paymentId: payment.id, status: "SUCCEEDED", gatewayRef: `${paymentID}:${result.trxID}`, raw: { gateway: "bkash", trxID: result.trxID } });
    return { outcome: "success", transactionId };
  }

  if (status !== "failure" && status !== "cancel") return { outcome: "pending", transactionId };
  await markPaymentOutcome({ paymentId: payment.id, status: status === "cancel" ? "CANCELLED" : "FAILED", raw: { gateway: "bkash" } });
  return { outcome: status === "cancel" ? "cancelled" : "failed", transactionId };
}
