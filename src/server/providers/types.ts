// Provider adapter contract. Every provider integration (real or simulated)
// implements this interface. The platform only talks to providers through it.

export type ProviderMode = "SIMULATED" | "REAL";

export type TicketLookup = {
  ticketNumber?: string;
  pnr?: string;
  qrPayload?: string;
  bookingRef?: string;
};

export type ProviderHealth = { status: "UP" | "DOWN" | "DEGRADED"; latencyMs: number; checkedAt: string };

export type AuthStatusResult = {
  status:
    | "AUTHORIZED" | "NOT_AUTHORIZED" | "CONDITIONAL"
    | "UNKNOWN" | "PENDING_REVIEW" | "EXPIRED" | "REVOKED";
  scope?: string;
  permittedCategories?: string[];
  permittedOperations?: string[];
  territory?: string;
  agreementRef?: string;
  evidenceRef?: string;
  policyVersion?: string;
  provenance: "REAL_INTEGRATION" | "SIMULATED" | "MANUAL_REVIEW" | "USER_SUBMITTED";
};

export type TicketStatusResult = {
  status: "VALID" | "VOID" | "USED" | "CANCELLED" | "NOT_FOUND" | "TRANSFERRED";
  ticketNumberMasked?: string;
  holderNameMasked?: string;
  details?: string;
};

export type VerifyTicketResult = {
  verified: boolean;
  matchedFields: string[];
  mismatches: string[];
  providerRef?: string;
};

export type EligibilityResult = {
  eligible: boolean;
  reason: string;
  providerRulesVersion?: string;
  conditions?: { key: string; label: string; pass: boolean }[];
};

export type PriceResult = { price: number; currency: string; reference: string; retrievedAt: string } | null;

export type TransferResult = {
  success: boolean;
  operationRef: string;
  newTicketRef?: string;
  error?: string;
  reissuedDocumentAvailable?: boolean;
};

export interface ProviderAdapter {
  readonly code: string;
  readonly mode: ProviderMode;
  getHealth(): Promise<ProviderHealth>;
  getAuthorizationStatus(): Promise<AuthStatusResult>;
  getTicketStatus(lookup: TicketLookup): Promise<TicketStatusResult>;
  verifyTicket(lookup: TicketLookup, declaredFields: Record<string, unknown>): Promise<VerifyTicketResult>;
  checkResaleEligibility(lookup: TicketLookup, categoryKey: string, eventDate?: Date | null): Promise<EligibilityResult>;
  checkOfficialPrice(lookup: TicketLookup, categoryKey: string): Promise<PriceResult>;
  requestTransfer(lookup: TicketLookup, toHolder: { nameMasked: string; ref: string }, idempotencyKey: string): Promise<TransferResult>;
  requestReissue(lookup: TicketLookup, toHolder: { nameMasked: string; ref: string }, idempotencyKey: string): Promise<TransferResult>;
  confirmFulfillment(operationRef: string): Promise<{ confirmed: boolean; ref: string }>;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}

export const PROVIDER_CAPABILITIES = [
  "GET_AUTH_STATUS", "GET_TICKET_STATUS", "VERIFY_TICKET", "CHECK_ELIGIBILITY",
  "CHECK_PRICE", "REQUEST_TRANSFER", "REQUEST_REISSUE", "CONFIRM_FULFILLMENT", "WEBHOOK",
] as const;
export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number];
