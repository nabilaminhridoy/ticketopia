import "server-only";
import { BusinessError } from "@/server/api";

// bKash Tokenized Checkout v1.2.0-beta: https://developer.bka.sh

const KEYS = ["BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_USERNAME", "BKASH_PASSWORD"] as const;
export const bkashConfigured = () => KEYS.every((k) => !!process.env[k]);

const base = () => `https://tokenized.${process.env.PAYMENT_MODE === "live" ? "pay" : "sandbox"}.bka.sh/v1.2.0-beta/tokenized/checkout`;

export type BkashResult = { statusCode?: string; statusMessage?: string; paymentID?: string; bkashURL?: string; id_token?: string; expires_in?: number; transactionStatus?: string; trxID?: string; refundTrxID?: string; amount?: string; currency?: string; merchantInvoiceNumber?: string };

async function post(path: string, headers: Record<string, string>, body: unknown): Promise<BkashResult> {
  const res = await fetch(base() + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
    cache: "no-store",
  });
  if (!res.ok) throw new BusinessError("bKash is not reachable right now", { status: 502 });
  return res.json();
}

// Tokens last an hour and bKash limits how often they may be requested
let token: { value: string; until: number } | null = null;

async function call(path: string, body: unknown) {
  if (!bkashConfigured()) throw new BusinessError("bKash credentials are not configured", { code: "GATEWAY_UNCONFIGURED" });
  if (!token || token.until < Date.now()) {
    const grant = await post("/token/grant", { username: process.env.BKASH_USERNAME!, password: process.env.BKASH_PASSWORD! }, { app_key: process.env.BKASH_APP_KEY, app_secret: process.env.BKASH_APP_SECRET });
    if (!grant.id_token) throw new BusinessError("bKash refused the credentials", { status: 502 });
    token = { value: grant.id_token, until: Date.now() + ((grant.expires_in ?? 3600) - 120) * 1000 };
  }
  return post(path, { Authorization: token.value, "X-APP-Key": process.env.BKASH_APP_KEY! }, body);
}

export async function createBkashPayment(input: { paymentId: string; amount: string; payer: string }) {
  const api = process.env.NEXT_PUBLIC_API_URL || `${process.env.APP_URL || "http://localhost:3000"}/api`;
  const res = await call("/create", {
    mode: "0011",
    payerReference: input.payer,
    callbackURL: `${api}/payments/bkash/callback`,
    amount: Number(input.amount).toFixed(2),
    currency: "BDT",
    intent: "sale",
    merchantInvoiceNumber: input.paymentId,
  });
  if (res.statusCode !== "0000" || !res.bkashURL || !res.paymentID) {
    throw new BusinessError(`bKash could not start the payment: ${res.statusMessage || "unknown reason"}`, { status: 502 });
  }
  return { redirectUrl: res.bkashURL, gatewayRef: res.paymentID };
}

export const executeBkash = (paymentID: string) => call("/execute", { paymentID });
export const queryBkash = (paymentID: string) => call("/payment/status", { paymentID });

export async function refundBkash(input: { paymentID: string; trxID: string; amount: string }) {
  const res = await call("/payment/refund", { paymentID: input.paymentID, trxID: input.trxID, amount: Number(input.amount).toFixed(2), sku: "ticket", reason: "Ticketopia approved refund" });
  if (res.transactionStatus !== "Completed" || !res.refundTrxID) throw new BusinessError(`bKash refused the refund: ${res.statusMessage || "unknown reason"}`);
  return res.refundTrxID;
}
