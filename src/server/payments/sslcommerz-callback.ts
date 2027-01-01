import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/server/audit";
import { markPaymentOutcome } from "@/server/transactions";
import { findSslAttempts, isPaid, validateSsl, type SslRecord } from "@/server/payments/sslcommerz";

export type Outcome = "success" | "failed" | "cancelled" | "review" | "pending";

/**
 * Anyone can POST to a callback URL, so the posted fields only tell us which payment to look up.
 * What happened is decided by asking SSLCommerz directly.
 */
export async function settleSslPayment(kind: string, fields: Record<string, string>): Promise<{ outcome: Outcome; transactionId: string | null }> {
  const payment = await prisma.payment.findUnique({ where: { id: fields.tran_id ?? "" } });
  if (!payment || payment.gateway !== "SSLCOMMERZ") return { outcome: "failed", transactionId: null };
  const transactionId = payment.transactionId;
  if (payment.status === "SUCCEEDED" || payment.status === "REFUNDED") return { outcome: "success", transactionId };

  let record: SslRecord | undefined = fields.val_id ? await validateSsl(fields.val_id) : undefined;
  if (!record || !isPaid(record)) record = (await findSslAttempts(payment.id)).find(isPaid);

  if (record) {
    const matches = record.tran_id === payment.id && record.currency_type === "BDT" && Number(record.currency_amount).toFixed(2) === Number(payment.amount).toFixed(2);
    if (!matches) {
      await audit({ action: "PAYMENT_MISMATCH", entityType: "Payment", entityId: payment.id, meta: { amount: record.currency_amount ?? null, currency: record.currency_type ?? null } });
      return { outcome: "failed", transactionId };
    }
    const raw = { gateway: "sslcommerz", valId: record.val_id, bankTranId: record.bank_tran_id, card: record.card_type, risk: record.risk_level };
    // SSLCommerz advises holding the service for risky payments: an admin decides
    if (String(record.risk_level) === "1") {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "PROCESSING", gatewayRef: record.bank_tran_id, rawPayload: JSON.stringify(raw) } });
      await audit({ action: "PAYMENT_RISK_HOLD", entityType: "Payment", entityId: payment.id, meta: { transactionId } });
      return { outcome: "review", transactionId };
    }
    await markPaymentOutcome({ paymentId: payment.id, status: "SUCCEEDED", gatewayRef: record.bank_tran_id, raw });
    return { outcome: "success", transactionId };
  }

  // Not paid. A notification alone never cancels; the buyer returning from fail or cancel does.
  if (kind !== "fail" && kind !== "cancel") return { outcome: "pending", transactionId };
  await markPaymentOutcome({ paymentId: payment.id, status: kind === "fail" ? "FAILED" : "CANCELLED", raw: { gateway: "sslcommerz" } });
  return { outcome: kind === "fail" ? "failed" : "cancelled", transactionId };
}
