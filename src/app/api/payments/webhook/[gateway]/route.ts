import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { fail, handle, ok } from "@/server/api";
import { gatewayFor, webhookSignatureFor } from "@/server/payments/gateways";
import { markPaymentOutcome } from "@/server/transactions";
import { z } from "zod";
type GatewayNameT = "MOCK" | "BKASH" | "SSLCOMMERZ";

const payloadSchema = z.object({
  paymentId: z.string(),
  outcome: z.enum(["success", "fail", "cancel"]),
  trxId: z.string().optional(),
});

/**
 * POST /api/payments/webhook/[gateway] - provider webhook receiver.
 * Signature-verified; replay/duplicate-safe (status DUPLICATE recorded);
 * failed verification is stored and rejected. Notifications never roll back payments.
 */
export async function POST(req: Request, { params }: { params: Promise<{ gateway: string }> }) {
  const { gateway } = await params;
  const rawBody = await req.text();
  const signature = req.headers.get("x-signature") ?? "";

  const gw = gateway.toUpperCase() as GatewayNameT;
  if (!["MOCK", "BKASH", "SSLCOMMERZ"].includes(gw)) return fail("Unknown gateway", 404);

  // SSLCommerz has its own verified callbacks; our HMAC must never confirm its payments
  if (gw === "SSLCOMMERZ") return fail("Use the SSLCommerz callback routes", 404);
  if (gw === "MOCK" && process.env.PAYMENT_MODE === "live") return fail("Mock gateway is disabled in live mode", 403);

  const expected = Buffer.from(webhookSignatureFor(rawBody, gw));
  const received = Buffer.from(signature);
  const signatureValid = received.length === expected.length && timingSafeEqual(received, expected);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    parsed = { raw: rawBody.slice(0, 500) };
  }

  await prisma.paymentWebhook.create({
    data: { gateway: gw, signatureValid, payload: JSON.stringify(parsed).slice(0, 5000), status: "RECEIVED" },
  });

  if (!signatureValid) {
    await prisma.paymentWebhook.updateMany({ where: { gateway: gw, signatureValid: false, status: "RECEIVED" }, data: { status: "REJECTED" } });
    return fail("Invalid webhook signature", 401);
  }

  // Duplicate protection: identical processed payloads within 5 minutes are marked DUPLICATE
  const recent = await prisma.paymentWebhook.findMany({ where: { gateway: gw, status: "PROCESSED", createdAt: { gte: new Date(Date.now() - 300000) } }, orderBy: { createdAt: "desc" }, take: 20 });
  const bodyStr = JSON.stringify(parsed);
  if (recent.some((r) => r.payload === bodyStr)) {
    await prisma.paymentWebhook.updateMany({ where: { gateway: gw, signatureValid: true, status: "RECEIVED", payload: bodyStr }, data: { status: "DUPLICATE", processedAt: new Date() } });
    return ok({ duplicate: true });
  }

  const input = payloadSchema.safeParse(parsed);
  if (!input.success) return fail("Malformed webhook payload", 422);

  const payment = await prisma.payment.findUnique({ where: { id: input.data.paymentId } });
  if (!payment) return fail("Unknown payment", 404);
  if (payment.gateway !== gw) return fail("Gateway does not match this payment", 409);

  const outcome = input.data.outcome;
  await markPaymentOutcome({
    paymentId: payment.id,
    status: outcome === "success" ? "SUCCEEDED" : outcome === "fail" ? "FAILED" : "CANCELLED",
    gatewayRef: input.data.trxId ?? payment.gatewayRef ?? undefined,
    raw: { source: "webhook", gateway: gw },
  });
  await prisma.paymentWebhook.updateMany({ where: { gateway: gw, signatureValid: true, status: "RECEIVED", payload: bodyStr }, data: { status: "PROCESSED", processedAt: new Date() } });
  return ok({ processed: true });
}

export const dynamic = "force-dynamic";
