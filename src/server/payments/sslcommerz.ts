import "server-only";
import { BusinessError } from "@/server/api";

// https://sslcommerz.com/integration-document/ (v4, hosted checkout)

export const sslcommerzConfigured = () => !!(process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWORD);

const host = () => (process.env.PAYMENT_MODE === "live" ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com");

function credentials() {
  if (!sslcommerzConfigured()) throw new BusinessError("SSLCommerz credentials are not configured", { code: "GATEWAY_UNCONFIGURED" });
  return { store_id: process.env.SSLCOMMERZ_STORE_ID!, store_passwd: process.env.SSLCOMMERZ_STORE_PASSWORD! };
}

async function call(path: string, init?: RequestInit): Promise<Record<string, any>> {
  const res = await fetch(host() + path, { ...init, signal: AbortSignal.timeout(30000), cache: "no-store" });
  if (!res.ok) throw new BusinessError("SSLCommerz is not reachable right now", { status: 502 });
  return res.json();
}

const query = (path: string, params: Record<string, string>) => call(`${path}?${new URLSearchParams({ ...params, ...credentials(), format: "json" })}`);

/** Where SSLCommerz sends the buyer's browser and its server notification. */
export function callbackUrl(kind: "success" | "fail" | "cancel" | "ipn") {
  const api = process.env.NEXT_PUBLIC_API_URL || `${process.env.APP_URL || "http://localhost:3000"}/api`;
  return `${api}/payments/sslcommerz/${kind}`;
}

export async function createSslSession(input: { paymentId: string; amount: string; productName: string; customer: { name: string; email: string; phone: string | null } }) {
  const body = new URLSearchParams({
    ...credentials(),
    total_amount: Number(input.amount).toFixed(2),
    currency: "BDT",
    tran_id: input.paymentId,
    success_url: callbackUrl("success"),
    fail_url: callbackUrl("fail"),
    cancel_url: callbackUrl("cancel"),
    ipn_url: callbackUrl("ipn"),
    cus_name: input.customer.name.slice(0, 50),
    cus_email: input.customer.email.slice(0, 50),
    cus_add1: "Bangladesh",
    cus_city: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: input.customer.phone ?? "01700000000",
    shipping_method: "NO",
    num_of_item: "1",
    product_name: input.productName.slice(0, 255),
    product_category: "ticket",
    product_profile: "general",
  });
  const json = await call("/gwprocess/v4/api.php", { method: "POST", body });
  if (json.status !== "SUCCESS" || !json.GatewayPageURL) {
    throw new BusinessError(`SSLCommerz could not start the payment: ${json.failedreason || "unknown reason"}`, { status: 502 });
  }
  return { redirectUrl: String(json.GatewayPageURL), gatewayRef: String(json.sessionkey) };
}

export type SslRecord = { status?: string; tran_id?: string; val_id?: string; bank_tran_id?: string; currency_type?: string; currency_amount?: string; risk_level?: string | number; card_type?: string };

export const isPaid = (r: SslRecord) => r.status === "VALID" || r.status === "VALIDATED";

export const validateSsl = (valId: string) => query("/validator/api/validationserverAPI.php", { val_id: valId }) as Promise<SslRecord>;

/** All attempts SSLCommerz knows for one of our payment ids. */
export async function findSslAttempts(paymentId: string): Promise<SslRecord[]> {
  const json = await query("/validator/api/merchantTransIDvalidationAPI.php", { tran_id: paymentId });
  if (json.APIConnect !== "DONE") throw new BusinessError("SSLCommerz query failed", { status: 502 });
  return json.element ?? [];
}

export async function refundSsl(input: { bankTranId: string; amount: string; reference: string }) {
  const json = await query("/validator/api/merchantTransIDvalidationAPI.php", {
    bank_tran_id: input.bankTranId,
    refund_amount: Number(input.amount).toFixed(2),
    refund_remarks: "Ticketopia approved refund",
    refe_id: input.reference.slice(0, 50),
  });
  if (json.APIConnect !== "DONE" || !["success", "processing"].includes(json.status) || !json.refund_ref_id) {
    throw new BusinessError(`SSLCommerz refused the refund: ${json.errorReason || json.APIConnect}`);
  }
  return String(json.refund_ref_id);
}

export async function refundStatus(refundRefId: string): Promise<string> {
  const json = await query("/validator/api/merchantTransIDvalidationAPI.php", { refund_ref_id: refundRefId });
  return String(json.status ?? "");
}
