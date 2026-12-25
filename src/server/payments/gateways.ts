import "server-only";
import { Prisma } from "@prisma/client";
type PaymentStatusT = "INITIATED" | "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "CANCELLED" | "REFUNDED";
import { prisma } from "@/lib/db";
import { BusinessError } from "@/server/api";
import { hmacSign } from "@/server/auth";

// ─────────────────────────────────────────────────────────────────────────────
// Payment provider abstraction.
// - MockGateway (this build): sandbox/mock, clearly labelled; NEVER claims a real
//   bKash/SSLCommerz response in LIVE mode.
// - BkashGateway / SslcommerzGateway: interfaces implemented, credentials-driven;
//   without credentials they refuse to initialize (documented limitation).
// Every gateway call is idempotent via payment.idempotencyKey.
// ─────────────────────────────────────────────────────────────────────────────

export type GatewayName = "MOCK" | "BKASH" | "SSLCOMMERZ";

export interface PaymentGateway {
  readonly name: GatewayName;
  readonly mode: "SANDBOX" | "LIVE" | "SIMULATED";
  /** Create a payment session; returns a redirect URL (mock: internal checkout page). */
  createSession(input: { paymentId: string; amount: Prisma.Decimal; currency: string; callbackUrl: string }): Promise<{ redirectUrl: string; gatewayRef: string }>;
  /** Verify the outcome of a gateway redirect/callback. */
  verifyCallback(input: { paymentId: string; gatewayRef: string; params: Record<string, string> }): Promise<{ status: PaymentStatusT; raw: Record<string, unknown> }>;
  /** Refund an already-successful payment. Idempotent by refundIdempotencyKey. */
  refund(input: { gatewayRef: string; amount: Prisma.Decimal; idempotencyKey: string }): Promise<{ status: "SUCCEEDED" | "FAILED" | "PROCESSING"; gatewayRef: string; raw?: Record<string, unknown> }>;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}

export function gatewayFor(name: GatewayName): PaymentGateway {
  if (name === "MOCK") return new MockGateway();
  if (name === "BKASH") return new BkashGateway();
  if (name === "SSLCOMMERZ") return new SslcommerzGateway();
  throw new BusinessError(`Unknown gateway ${name}`);
}

/**
 * Mock gateway — deterministic sandbox behaviour for development and demos.
 * Success/failure is driven by an explicit user action on the internal checkout
 * page, never by silent auto-success in the payment path itself.
 */
class MockGateway implements PaymentGateway {
  readonly name = "MOCK" as const;
  readonly mode: "SANDBOX" | "LIVE" | "SIMULATED" = process.env.PAYMENT_MODE === "live" ? "LIVE" : "SANDBOX";

  async createSession(input: { paymentId: string; amount: Prisma.Decimal; currency: string; callbackUrl: string }) {
    const gatewayRef = `MOCKPAY-${hmacSign(input.paymentId, process.env.SESSION_SECRET || "dev").slice(0, 14).toUpperCase()}`;
    return { redirectUrl: `/checkout/mock?payment=${input.paymentId}&ref=${gatewayRef}`, gatewayRef };
  }

  async verifyCallback(input: { paymentId: string; gatewayRef: string; params: Record<string, string> }): Promise<{ status: PaymentStatusT; raw: Record<string, unknown> }> {
    const outcome = params_outcome(input.params);
    if (outcome === "success") {
      return { status: 'SUCCEEDED', raw: { gateway: "mock", ref: input.gatewayRef, verified: true, trxId: input.params.trxId ?? "" } };
    }
    if (outcome === "fail") return { status: 'FAILED', raw: { gateway: "mock", ref: input.gatewayRef, reason: input.params.reason ?? "declined" } };
    return { status: 'CANCELLED', raw: { gateway: "mock", ref: input.gatewayRef, reason: "user_cancelled" } };
  }

  async refund(input: { gatewayRef: string; amount: Prisma.Decimal; idempotencyKey: string }) {
    return { status: "SUCCEEDED" as const, gatewayRef: `MOCKREFUND-${hmacSign(input.idempotencyKey, process.env.SESSION_SECRET || "dev").slice(0, 12).toUpperCase()}`, raw: { gateway: "mock", amount: input.amount.toString() } };
  }

  verifyWebhookSignature(rawBody: string, signature: string) {
    return hmacSign(rawBody, process.env.SESSION_SECRET || "dev").slice(0, 32) === signature;
  }
}

class BkashGateway implements PaymentGateway {
  readonly name = "BKASH" as const;
  readonly mode: "SANDBOX" | "LIVE" | "SIMULATED" = process.env.PAYMENT_MODE === "live" ? "LIVE" : "SANDBOX";

  private requireCreds() {
    if (!process.env.BKASH_APP_KEY || !process.env.BKASH_APP_SECRET || !process.env.BKASH_USERNAME || !process.env.BKASH_PASSWORD) {
      throw new BusinessError("bKash credentials are not configured. Set BKASH_* environment variables — the platform will not fabricate gateway responses.", { code: "GATEWAY_UNCONFIGURED" });
    }
  }

  async createSession(_input: { paymentId: string; amount: Prisma.Decimal; currency: string; callbackUrl: string }): Promise<{ redirectUrl: string; gatewayRef: string }> { this.requireCreds(); throw new BusinessError("bKash live integration pending provider agreement & credentials.", { code: "GATEWAY_NOT_INTEGRATED" }); }
  async verifyCallback(_input: { paymentId: string; gatewayRef: string; params: Record<string, string> }): Promise<{ status: PaymentStatusT; raw: Record<string, unknown> }> { this.requireCreds(); throw new BusinessError("bKash integration pending.", { code: "GATEWAY_NOT_INTEGRATED" }); }
  async refund(_input: { gatewayRef: string; amount: Prisma.Decimal; idempotencyKey: string }): Promise<{ status: "SUCCEEDED" | "FAILED" | "PROCESSING"; gatewayRef: string; raw?: Record<string, unknown> }> { this.requireCreds(); throw new BusinessError("bKash integration pending.", { code: "GATEWAY_NOT_INTEGRATED" }); }
  verifyWebhookSignature(_raw: string, _sig: string) { return false; }
}

class SslcommerzGateway implements PaymentGateway {
  readonly name = "SSLCOMMERZ" as const;
  readonly mode: "SANDBOX" | "LIVE" | "SIMULATED" = process.env.PAYMENT_MODE === "live" ? "LIVE" : "SANDBOX";

  private requireCreds() {
    if (!process.env.SSLCOMMERZ_STORE_ID || !process.env.SSLCOMMERZ_STORE_PASSWORD) {
      throw new BusinessError("SSLCommerz credentials are not configured. Set SSLCOMMERZ_* environment variables.", { code: "GATEWAY_UNCONFIGURED" });
    }
  }

  async createSession(_input: { paymentId: string; amount: Prisma.Decimal; currency: string; callbackUrl: string }): Promise<{ redirectUrl: string; gatewayRef: string }> { this.requireCreds(); throw new BusinessError("SSLCommerz integration pending credentials.", { code: "GATEWAY_NOT_INTEGRATED" }); }
  async verifyCallback(_input: { paymentId: string; gatewayRef: string; params: Record<string, string> }): Promise<{ status: PaymentStatusT; raw: Record<string, unknown> }> { this.requireCreds(); throw new BusinessError("SSLCommerz integration pending.", { code: "GATEWAY_NOT_INTEGRATED" }); }
  async refund(_input: { gatewayRef: string; amount: Prisma.Decimal; idempotencyKey: string }): Promise<{ status: "SUCCEEDED" | "FAILED" | "PROCESSING"; gatewayRef: string; raw?: Record<string, unknown> }> { this.requireCreds(); throw new BusinessError("SSLCommerz integration pending.", { code: "GATEWAY_NOT_INTEGRATED" }); }
  verifyWebhookSignature(_raw: string, _sig: string) { return false; }
}

function params_outcome(params: Record<string, string>): "success" | "fail" | "cancel" {
  const v = (params.outcome ?? params.status ?? "").toLowerCase();
  if (v === "success" || v === "succeeded") return "success";
  if (v === "fail" || v === "failed") return "fail";
  return "cancel";
}

export function webhookSignatureFor(rawBody: string, gateway: string): string {
  return hmacSign(rawBody, `${process.env.SESSION_SECRET}:${gateway}`).slice(0, 32);
}
