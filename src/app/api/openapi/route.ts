import { ok } from "@/server/api";

/** GET /api/openapi — OpenAPI 3.0 description of the Ticketopia REST API. */
export async function GET() {
  const spec = {
    openapi: "3.0.3",
    info: {
      title: "Ticketopia API",
      version: "1.0.0",
      description:
        "REST API for the Ticketopia authorized secondary ticket resale marketplace. All money values are BDT. Mutating endpoints require a session cookie (HttpOnly); permissions are enforced server-side.",
    },
    servers: [{ url: "/", description: "Same-origin deployment" }],
    paths: {
      "/api/auth/register": { post: { summary: "Register account", tags: ["auth"] } },
      "/api/auth/login": { post: { summary: "Log in (session cookie)", tags: ["auth"] } },
      "/api/auth/logout": { post: { summary: "Log out", tags: ["auth"] } },
      "/api/auth/session": {
        get: { summary: "Current session", tags: ["auth"] },
        post: { summary: "OTP send/verify (email & phone)", tags: ["auth"] },
      },
      "/api/auth/verify-otp": { post: { summary: "Verify email OTP after registration", tags: ["auth"] } },
      "/api/auth/forgot-password": { post: { summary: "Request password reset code", tags: ["auth"] } },
      "/api/auth/reset-password": { post: { summary: "Reset password with code", tags: ["auth"] } },
      "/api/profile": {
        get: { summary: "Own profile", tags: ["profile"] },
        patch: { summary: "Update profile / notification prefs", tags: ["profile"] },
      },
      "/api/kyc": { post: { summary: "Submit seller identity verification (multipart)", tags: ["kyc"] } },
      "/api/kyc/review": { post: { summary: "Admin KYC decision", tags: ["kyc", "admin"] } },
      "/api/payout-accounts": {
        get: { summary: "List payout accounts", tags: ["payout"] },
        post: { summary: "Add payout account (bKash/bank)", tags: ["payout"] },
      },
      "/api/tickets": {
        get: { summary: "Own submitted tickets", tags: ["tickets"] },
        post: { summary: "Submit ticket for hybrid verification (multipart)", tags: ["tickets"] },
      },
      "/api/listings": { post: { summary: "Create listing from verified eligible ticket", tags: ["listings"] } },
      "/api/listings/{id}/action": { post: { summary: "Pause / resume / cancel listing", tags: ["listings"] } },
      "/api/transactions": {
        get: { summary: "Own transactions", tags: ["transactions"] },
        post: { summary: "Initiate purchase of an ACTIVE listing", tags: ["transactions"] },
      },
      "/api/transactions/{id}/action": {
        post: {
          summary: "Workflow actions: DIGITAL_DELIVERY, ARRANGE_HANDOVER, SELLER_ACK, BUYER_CONFIRM, DISPUTE, PROVIDER_CONFIRM, CANCEL",
          tags: ["transactions"],
        },
      },
      "/api/checkout/mock": { post: { summary: "Mock gateway checkout outcome (sandbox only; disabled when PAYMENT_MODE=live)", tags: ["payments"] } },
      "/api/payments/webhook/{gateway}": { post: { summary: "Gateway webhook (HMAC signature verified, replay-safe)", tags: ["payments"] } },
      "/api/refunds": {
        get: { summary: "Own refund requests", tags: ["refunds"] },
        post: { summary: "Request refund (online copy only)", tags: ["refunds"] },
      },
      "/api/notifications": {
        get: { summary: "In-app inbox", tags: ["notifications"] },
        post: { summary: "Mark notifications read", tags: ["notifications"] },
      },
      "/api/files/{id}": {
        get: { summary: "Download private file via signed token or ownership", tags: ["files"] },
        post: { summary: "Issue a fresh signed URL (300s TTL)", tags: ["files"] },
      },
      "/api/admin/stats": { get: { summary: "Admin dashboard statistics", tags: ["admin"] } },
      "/api/admin/users": {
        get: { summary: "User directory", tags: ["admin"] },
        patch: { summary: "Suspend / activate / change role (roles: super admin)", tags: ["admin"] },
      },
      "/api/admin/tickets": {
        get: { summary: "Verification review queue", tags: ["admin"] },
        post: { summary: "Manual ticket review decision", tags: ["admin"] },
      },
      "/api/admin/listings": {
        get: { summary: "Moderation queue (view=listings) or provider registry (view=providers)", tags: ["admin"] },
        post: { summary: "Moderate listing / update provider authorization, evidence, policy", tags: ["admin"] },
      },
      "/api/admin/finance": {
        get: { summary: "Payout / refund / dispute queues", tags: ["admin"] },
        post: { summary: "Payout processing, refund review, dispute resolution", tags: ["admin"] },
      },
      "/api/admin/settings": {
        get: { summary: "Settings / audit log / notification logs", tags: ["admin"] },
        put: { summary: "Update a system setting (e.g. fee_policy)", tags: ["admin"] },
      },
      "/api/research/experiments": {
        get: { summary: "Research scenarios & experiments (admin)", tags: ["research"] },
        post: { summary: "Create and run a B1/B2/B3 experiment (admin)", tags: ["research"] },
      },
      "/api/health": { get: { summary: "Health check", tags: ["system"] } },
      "/api/contact": { post: { summary: "Public contact form", tags: ["system"] } },
    },
  };
  return ok(spec);
}

export const dynamic = "force-dynamic";
