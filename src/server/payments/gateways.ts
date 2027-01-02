import "server-only";
import type { Prisma } from "@prisma/client";
import { BusinessError } from "@/server/api";
import { bkashConfigured, refundBkash } from "@/server/payments/bkash";
import { refundSsl, sslcommerzConfigured } from "@/server/payments/sslcommerz";

/** Only real providers, each in its own sandbox or live environment (PAYMENT_MODE). */
export type GatewayName = "BKASH" | "SSLCOMMERZ";

export function availableGateways(): GatewayName[] {
  return [...(bkashConfigured() ? ["BKASH" as const] : []), ...(sslcommerzConfigured() ? ["SSLCOMMERZ" as const] : [])];
}

export function gatewayFor(name: string) {
  const mode = process.env.PAYMENT_MODE === "live" ? ("LIVE" as const) : ("SANDBOX" as const);
  if (name === "SSLCOMMERZ") {
    return {
      name, mode,
      /** SSLCommerz accepts the request here and confirms completion later. */
      async refund(input: { gatewayRef: string; amount: Prisma.Decimal; idempotencyKey: string }) {
        const ref = await refundSsl({ bankTranId: input.gatewayRef, amount: input.amount.toString(), reference: input.idempotencyKey });
        return { status: "PROCESSING" as const, gatewayRef: ref, raw: { gateway: "sslcommerz" } };
      },
    };
  }
  if (name === "BKASH") {
    return {
      name, mode,
      async refund(input: { gatewayRef: string; amount: Prisma.Decimal; idempotencyKey: string }) {
        const [paymentID, trxID] = input.gatewayRef.split(":");
        const ref = await refundBkash({ paymentID, trxID, amount: input.amount.toString() });
        return { status: "SUCCEEDED" as const, gatewayRef: ref, raw: { gateway: "bkash" } };
      },
    };
  }
  throw new BusinessError("This order was paid through a gateway that is no longer supported");
}
