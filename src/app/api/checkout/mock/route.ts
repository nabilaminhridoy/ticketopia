import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";
import { markPaymentOutcome } from "@/server/transactions";
import { gatewayFor } from "@/server/payments/gateways";
import { webhookSignatureFor } from "@/server/payments/gateways";
import { audit } from "@/server/audit";

const schema = z.object({
  paymentId: z.string(),
  outcome: z.enum(["success", "fail", "cancel"]),
  trxId: z.string().max(60).optional(),
});

/**
 * POST /api/checkout/mock — MOCK GATEWAY ONLY (sandbox).
 * Simulates the gateway redirect outcome the user chose on the mock checkout page.
 * This endpoint refuses to operate when PAYMENT_MODE=live, so a mock response can
 * never masquerade as a real bKash/SSLCommerz confirmation.
 */
export async function POST(req: Request) {
  return handle(async () => {
    if (process.env.PAYMENT_MODE === "live") {
      throw new BusinessError("Mock checkout is disabled in live payment mode", { status: 403, code: "LIVE_MODE" });
    }
    const user = await requireUser();
    const { paymentId, outcome, trxId } = schema.parse(await req.json());
    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { transaction: true } });
    if (!payment) throw new BusinessError("Payment not found", { status: 404 });
    if (payment.transaction.buyerId !== user.id) throw new BusinessError("Not authorized", { status: 403 });
    if (payment.gateway !== "MOCK") throw new BusinessError("Not a mock payment", { status: 409 });
    if (payment.status !== "INITIATED" && payment.status !== "PENDING") throw new BusinessError("Payment already finalized");

    const gateway = gatewayFor("MOCK");
    const verified = await gateway.verifyCallback({ paymentId, gatewayRef: payment.gatewayRef ?? paymentId, params: { outcome, trxId: trxId ?? "" } });

    await markPaymentOutcome({
      paymentId,
      status: verified.status === "SUCCEEDED" ? "SUCCEEDED" : verified.status === "FAILED" ? "FAILED" : "CANCELLED",
      gatewayRef: payment.gatewayRef ?? `MOCK-${paymentId}`,
      raw: verified.raw,
    });
    await audit({ actorId: user.id, action: "MOCK_PAYMENT_OUTCOME", entityType: "Payment", entityId: paymentId, meta: { outcome, mode: "SANDBOX" } });

    return ok({
      status: verified.status,
      redirect: verified.status === "SUCCEEDED" ? `/user/dashboard/purchases/${payment.transactionId}` : `/user/dashboard/purchases/${payment.transactionId}?payment=${verified.status.toLowerCase()}`,
    });
  });
}

export const dynamic = "force-dynamic";
