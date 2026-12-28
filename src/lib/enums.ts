// Central status/enum constants. Statuses are strings rather than Prisma enums,
// so every status column is a string validated against these maps.

export const ROLES = ["USER", "ADMIN", "SUPER_ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const CATEGORY_KEYS = ["bus", "train", "ship", "flight", "movie", "event", "park"] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export const TICKET_TYPES = ["HARDCOPY", "ONLINE_COPY"] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

export const TICKET_STATUSES = [
  "SUBMITTED", "PENDING_VERIFICATION", "REQUIRES_REVIEW", "VERIFIED",
  "REJECTED", "RESALE_INELIGIBLE", "VERIFICATION_UNAVAILABLE",
] as const;

export const AUTH_STATUSES = [
  "AUTHORIZED", "NOT_AUTHORIZED", "CONDITIONAL", "UNKNOWN",
  "PENDING_REVIEW", "EXPIRED", "REVOKED",
] as const;
export type AuthStatus = (typeof AUTH_STATUSES)[number];

export const ELIGIBILITY_STATUSES = ["ELIGIBLE", "INELIGIBLE", "REQUIRES_REVIEW", "UNDETERMINED"] as const;
export type EligibilityStatus = (typeof ELIGIBILITY_STATUSES)[number];

export const LISTING_STATUSES = [
  "DRAFT", "PENDING_APPROVAL", "APPROVED", "ACTIVE", "RESERVED", "PAUSED",
  "REJECTED", "EXPIRED", "SOLD", "CANCELLED",
] as const;

export const TXN_STATUSES = [
  "AWAITING_PAYMENT", "PAYMENT_CONFIRMED", "FULFILLMENT_PENDING", "FULFILLMENT_PROCESSING",
  "FULFILLED", "AWAITING_COMPLETION", "GRACE_PERIOD", "PROVIDER_CONFIRMED",
  "AUTO_COMPLETED", "UNDER_REVIEW", "DISPUTED", "COMPLETED", "CANCELLED",
] as const;
export type TxnStatus = (typeof TXN_STATUSES)[number];

export const PAYMENT_STATUSES = ["INITIATED", "PENDING", "PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED", "REFUNDED"] as const;

export const REFUND_STATUSES = ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING", "PROCESSED", "FAILED", "REJECTED"] as const;

export const PAYOUT_STATUSES = ["PENDING", "ON_HOLD", "ELIGIBLE", "PROCESSING", "PAID", "FAILED", "DISPUTED", "CANCELLED"] as const;

export const PROVENANCE = ["REAL_INTEGRATION", "SIMULATED", "MANUAL_REVIEW", "USER_SUBMITTED"] as const;
export type Provenance = (typeof PROVENANCE)[number];

export const DOC_TYPES = ["NID", "BIRTH_CERTIFICATE", "DRIVING_LICENCE", "PASSPORT"] as const;

export const SELLER_AUTHORITY_METHODS = ["BOOKING_REFERENCE", "MEMBER_ACCOUNT", "PURCHASE_RECEIPT", "TRANSFER_DEED"] as const;

export const ID_DOC_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

// ── Fee policy ──
export const FEE_POLICY_VERSION = "v1";
// F = max(20, 0.02 × P)  - configurable via Setting key "fee_policy"
export const FEE_MIN_BDT = 20;
export const FEE_RATE = 0.02;

// ── Auto-completion ──
export const GRACE_HOURS = 24;

// ── Transaction state machine (legal transitions) ──
export const TXN_TRANSITIONS: Record<string, string[]> = {
  AWAITING_PAYMENT: ["PAYMENT_CONFIRMED", "CANCELLED"],
  PAYMENT_CONFIRMED: ["FULFILLMENT_PENDING", "FULFILLMENT_PROCESSING", "UNDER_REVIEW", "CANCELLED"],
  FULFILLMENT_PENDING: ["FULFILLMENT_PROCESSING", "FULFILLED", "UNDER_REVIEW", "CANCELLED"],
  FULFILLMENT_PROCESSING: ["FULFILLED", "UNDER_REVIEW", "CANCELLED"],
  FULFILLED: ["AWAITING_COMPLETION", "UNDER_REVIEW", "CANCELLED"],
  AWAITING_COMPLETION: ["GRACE_PERIOD", "PROVIDER_CONFIRMED", "COMPLETED", "UNDER_REVIEW", "DISPUTED", "CANCELLED"],
  GRACE_PERIOD: ["AUTO_COMPLETED", "COMPLETED", "DISPUTED", "UNDER_REVIEW", "CANCELLED"],
  PROVIDER_CONFIRMED: ["COMPLETED", "DISPUTED", "UNDER_REVIEW"],
  AUTO_COMPLETED: ["COMPLETED", "DISPUTED", "UNDER_REVIEW"],
  UNDER_REVIEW: ["DISPUTED", "COMPLETED", "CANCELLED", "GRACE_PERIOD", "AWAITING_COMPLETION"],
  DISPUTED: ["UNDER_REVIEW", "COMPLETED", "CANCELLED", "GRACE_PERIOD"],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransition(from: string, to: string): boolean {
  return (TXN_TRANSITIONS[from] ?? []).includes(to);
}

export function feeForPrice(price: number, rate = FEE_RATE, min = FEE_MIN_BDT): number {
  if (!Number.isFinite(price) || price <= 0) throw new Error("Price must be > 0");
  return Math.max(min, Math.round(price * rate * 100) / 100);
}

export function buyerTotalFor(price: number, fee: number): number {
  return Math.round((price + fee) * 100) / 100;
}

// Category scheduled-end-time rules (auto-completion basis)
export const CATEGORY_END_RULES: Record<string, string> = {
  bus: "travel_date + departure_time + 2h",
  train: "travel_date + departure_time + 4h",
  ship: "departure_date + departure_time + 6h",
  flight: "departure_date + departure_time + 3h",
  movie: "show_date + show_time + 3h",
  event: "event_date + end_time + 6h",
  park: "visit_date + session_end_time + 2h",
};
