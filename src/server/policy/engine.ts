import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAdapter, logProviderOperation } from "@/server/providers/registry";
import type { AuthStatusResult } from "@/server/providers/types";
import { sha256 } from "@/server/auth";

// ─────────────────────────────────────────────────────────────────────────────
// Two-level authorization & eligibility policy engine (research contribution).
//
// Level 1 — Platform-level: has the provider authorized Ticketopia as a resale
//           intermediary, backed by verifiable evidence?
// Level 2 — Ticket-level: is THIS ticket eligible for resale under the provider
//           policy, the ticket state and the seller's authority?
//
// Both levels must pass. Technical capability (e.g. an API that CAN transfer a
// ticket) never grants commercial permission. Missing evidence ⇒ non-approved.
// ─────────────────────────────────────────────────────────────────────────────

export type PolicyVersion = string;

export type AuthorizationDecision = {
  status: AuthStatusResult["status"] | "NOT_AUTHORIZED" | "EXPIRED" | "REVOKED";
  approved: boolean;
  reasons: string[];
  evidence: Record<string, unknown>;
  policyVersion: PolicyVersion;
  evaluatedAt: string;
  evaluatedBy: "SYSTEM" | "ADMIN";
  provenance: AuthStatusResult["provenance"] | "MISSING";
};

export type EligibilityDecision = {
  overall: "ELIGIBLE" | "INELIGIBLE" | "REQUIRES_REVIEW" | "UNDETERMINED";
  providerAuthPassed: boolean;
  ticketPassed: boolean;
  sellerAuthorityPassed: boolean;
  reasons: string[];
  policyVersion: PolicyVersion;
  evaluatedAt: string;
  evaluatedBy: "SYSTEM" | "ADMIN";
};

export type ProviderRules = {
  minDaysBeforeEvent?: number;
  restrictedRoutes?: string[];
  restrictedEvents?: string[];
  transferRequired?: boolean;
  reissueRequired?: boolean;
  requiresProviderEligibilityCheck?: boolean;
  maxResaleDiscountPct?: number;
  allowedTicketStatuses?: string[];
};

export function parseRules(json: string): ProviderRules {
  try {
    return JSON.parse(json) as ProviderRules;
  } catch {
    return {};
  }
}

function conditionResults(auth: { conditions: string }): { key: string; label: string; pass: boolean }[] {
  try {
    return JSON.parse(auth.conditions) as { key: string; label: string; pass: boolean }[];
  } catch {
    return [];
  }
}

/**
 * LEVEL 1 — platform-level authorization decision.
 * Pure evaluation of the stored ProviderAuthorization + evidence, plus an optional
 * live provider confirmation through the adapter (recorded as an operation log).
 */
export async function evaluateProviderAuthorization(
  providerId: string,
  opts?: { evaluatedBy?: "SYSTEM" | "ADMIN"; liveCheck?: boolean }
): Promise<AuthorizationDecision> {
  const evaluatedAt = new Date();
  const provider = await prisma.provider.findUnique({
    where: { id: providerId },
    include: {
      authorizations: { orderBy: { createdAt: "desc" }, take: 1, include: { evidence: true } },
    },
  });
  const reasons: string[] = [];
  const policyVersion = provider?.authorizations[0]?.policyVersion ?? "v0";

  const unauthorized = (status: AuthorizationDecision["status"], why: string, provenance: AuthorizationDecision["provenance"] = "SIMULATED"): AuthorizationDecision => {
    reasons.push(why);
    return { status, approved: false, reasons, evidence: {}, policyVersion, evaluatedAt: evaluatedAt.toISOString(), evaluatedBy: opts?.evaluatedBy ?? "SYSTEM", provenance };
  };

  if (!provider) return unauthorized("NOT_AUTHORIZED", "provider_not_found");
  const auth = provider.authorizations[0];
  if (!auth) return unauthorized("NOT_AUTHORIZED", "no_authorization_on_record_no_resale");

  // Evidence gate — missing evidence results in a non-approved state.
  if (!auth.evidenceId || !auth.evidence) {
    return unauthorized("PENDING_REVIEW", "missing_authorization_evidence_non_approved_state", auth.provenance as AuthorizationDecision["provenance"]);
  }

  const now = Date.now();
  const from = auth.effectiveFrom ? new Date(auth.effectiveFrom).getTime() : null;
  const to = auth.effectiveTo ? new Date(auth.effectiveTo).getTime() : null;
  if (auth.status === "REVOKED" || auth.revokedAt) {
    return unauthorized("REVOKED", "authorization_revoked_no_resale", auth.provenance as AuthorizationDecision["provenance"]);
  }
  if (auth.status === "EXPIRED" || (to !== null && to < now)) {
    return unauthorized("EXPIRED", "authorization_expired_no_resale", auth.provenance as AuthorizationDecision["provenance"]);
  }
  if (auth.status === "NOT_AUTHORIZED") {
    return unauthorized("NOT_AUTHORIZED", "provider_explicitly_not_authorized", auth.provenance as AuthorizationDecision["provenance"]);
  }
  if (auth.status === "UNKNOWN") {
    return unauthorized("UNKNOWN", "authorization_unknown_no_approval_granted", auth.provenance as AuthorizationDecision["provenance"]);
  }
  if (auth.status === "PENDING_REVIEW") {
    return unauthorized("PENDING_REVIEW", "authorization_pending_manual_review", auth.provenance as AuthorizationDecision["provenance"]);
  }
  if (from !== null && from > now) {
    return unauthorized("PENDING_REVIEW", "authorization_not_yet_effective", auth.provenance as AuthorizationDecision["provenance"]);
  }

  const conditions = conditionResults(auth);
  const failedConditions = conditions.filter((c) => !c.pass);
  const allConditionsPass = failedConditions.length === 0;

  if (auth.status === "CONDITIONAL") {
    if (!allConditionsPass) {
      return unauthorized("CONDITIONAL", `conditional_authorization_conditions_unmet: ${failedConditions.map((f) => f.key).join(", ")}`, auth.provenance as AuthorizationDecision["provenance"]);
    }
  }

  if (auth.status !== "AUTHORIZED" && auth.status !== "CONDITIONAL") {
    return unauthorized("UNKNOWN", `unrecognized_authorization_status_${auth.status}`, auth.provenance as AuthorizationDecision["provenance"]);
  }

  // Optional live confirmation through the adapter (provenance is recorded either way).
  let live: AuthStatusResult | null = null;
  if (opts?.liveCheck) {
    try {
      const adapter = await getAdapter(providerId);
      const started = Date.now();
      live = await adapter.getAuthorizationStatus();
      await logProviderOperation({
        providerId, type: "GET_AUTH_STATUS", status: "SUCCESS", mode: adapter.mode,
        response: { liveStatus: live.status }, latencyMs: Date.now() - started,
      });
      if (live.status === "REVOKED" || live.status === "EXPIRED" || live.status === "NOT_AUTHORIZED") {
        return unauthorized(live.status, `live_provider_check_denies_authorization (${live.status})`, live.provenance);
      }
    } catch (err) {
      await logProviderOperation({
        providerId, type: "GET_AUTH_STATUS", status: "ERROR", mode: "SIMULATED",
        response: { error: String(err) }, latencyMs: 0,
      });
      reasons.push("live_provider_check_unavailable_recorded_for_review");
    }
  }

  reasons.push("platform_authorization_verified_with_evidence");
  if (auth.status === "CONDITIONAL") reasons.push("all_conditional_requirements_satisfied");
  if (live) reasons.push(`live_provider_status_${live.status.toLowerCase()}`);

  return {
    status: auth.status,
    approved: true,
    reasons,
    evidence: {
      evidenceType: auth.evidence.type,
      evidenceRef: auth.evidence.reference,
      agreementRef: auth.agreementRef,
      permittedCategories: JSON.parse(auth.permittedCategories ?? "[]") as string[],
      permittedOperations: JSON.parse(auth.permittedOperations ?? "[]") as string[],
      territory: auth.territory,
      effectiveFrom: auth.effectiveFrom,
      effectiveTo: auth.effectiveTo,
      provenance: auth.provenance,
      verifiedAt: auth.verifiedAt,
      conditions: conditions.map((c) => ({ key: c.key, pass: c.pass })),
    },
    policyVersion,
    evaluatedAt: evaluatedAt.toISOString(),
    evaluatedBy: opts?.evaluatedBy ?? "SYSTEM",
    provenance: auth.provenance as AuthorizationDecision["provenance"],
  };
}

/**
 * LEVEL 2 — ticket-level eligibility decision. Runs only meaningful after Level 1
 * passes, but is evaluated independently so that "ticket-level ineligibility
 * overrides platform-level authorization" can be demonstrated.
 */
export async function evaluateTicketEligibility(
  ticketId: string,
  authDecision: AuthorizationDecision,
  opts?: { evaluatedBy?: "SYSTEM" | "ADMIN"; liveCheck?: boolean }
): Promise<{ decision: EligibilityDecision; ticket: NonNullable<Awaited<ReturnType<typeof loadTicket>>> } | null> {
  const ticket = await loadTicket(ticketId);
  if (!ticket) return null;

  const evaluatedAt = new Date();
  const policy = await prisma.providerPolicy.findFirst({
    where: { providerId: ticket.providerId, status: "ACTIVE" },
    orderBy: { effectiveFrom: "desc" },
  });
  const rules = parseRules(policy?.rules ?? "{}");
  const policyVersion = policy?.version ?? "v0";
  const reasons: string[] = [];
  const fields = safeParse(ticket.fields) as Record<string, unknown>;

  const providerAuthPassed = authDecision.approved;
  if (!providerAuthPassed) reasons.push(`platform_level_block: ${authDecision.status.toLowerCase()} — ${authDecision.reasons[0] ?? "not approved"}`);

  let ticketPassed = true;
  let sellerAuthorityPassed = false;
  let requiresReview = false;

  // Ticket that is already finally blocked can never pass. SUBMITTED/PENDING_VERIFICATION/
  // REQUIRES_REVIEW are mid-pipeline states — the pipeline itself decides verification,
  // so they are not treated as failures here.
  if (["REJECTED", "RESALE_INELIGIBLE", "VERIFICATION_UNAVAILABLE"].includes(ticket.status)) {
    ticketPassed = false;
    reasons.push(`ticket_status_blocklisted_${ticket.status.toLowerCase()}`);
  }

  // Provider policy window: event must be in the future and within resale window.
  const evDate = ticket.eventDate ? new Date(ticket.eventDate) : null;
  if (!evDate) {
    ticketPassed = false;
    reasons.push("missing_event_date");
  } else if (evDate.getTime() < Date.now()) {
    ticketPassed = false;
    reasons.push("event_already_passed");
  } else if (rules.minDaysBeforeEvent !== undefined) {
    const daysLeft = (evDate.getTime() - Date.now()) / 86400000;
    if (daysLeft < rules.minDaysBeforeEvent) {
      ticketPassed = false;
      reasons.push(`resale_window_violation_min_${rules.minDaysBeforeEvent}_days_before_event`);
    }
  }

  // Route/event restrictions
  const routeKey = String(fields.route ?? fields.origin ?? "");
  if (rules.restrictedRoutes?.some((r) => r && routeKey.toLowerCase().includes(r.toLowerCase()))) {
    ticketPassed = false;
    reasons.push(`route_restricted_by_provider_policy: ${routeKey}`);
  }
  const eventName = String(fields.eventName ?? fields.movie ?? fields.park ?? "");
  if (rules.restrictedEvents?.some((r) => r && eventName.toLowerCase().includes(r.toLowerCase()))) {
    ticketPassed = false;
    reasons.push(`event_restricted_by_provider_policy: ${eventName}`);
  }

  // Transfer restrictions on the ticket itself
  if (fields.transferRestricted === true) {
    ticketPassed = false;
    reasons.push("ticket_marked_non_transferable");
  }

  // Seller authority
  const sa = ticket.sellerAuthority;
  if (!sa) {
    requiresReview = true;
    reasons.push("seller_authority_evidence_missing");
  } else if (sa.status === "CONFIRMED") {
    sellerAuthorityPassed = true;
    reasons.push("seller_authority_confirmed");
  } else if (sa.status === "FAILED") {
    sellerAuthorityPassed = false;
    reasons.push("seller_authority_failed");
  } else {
    requiresReview = true;
    reasons.push(`seller_authority_${sa.status.toLowerCase()}`);
  }

  // Provider-side eligibility confirmation (if the provider requires it)
  if (rules.requiresProviderEligibilityCheck && providerAuthPassed && ticketPassed) {
    try {
      const adapter = await getAdapter(ticket.providerId);
      const started = Date.now();
      const result = await adapter.checkResaleEligibility(
        { ticketNumber: ticket.secretRef || undefined, pnr: fields.pnr ? String(fields.pnr) : undefined },
        ticket.categoryKey,
        evDate
      );
      await logProviderOperation({
        providerId: ticket.providerId, type: "CHECK_ELIGIBILITY", ticketId: ticket.id,
        status: "SUCCESS", mode: adapter.mode, response: { eligible: result.eligible, reason: result.reason },
        latencyMs: Date.now() - started,
      });
      if (!result.eligible) {
        ticketPassed = false;
        reasons.push(`provider_eligibility_denied: ${result.reason}`);
      } else {
        reasons.push("provider_eligibility_confirmed");
      }
    } catch (err) {
      requiresReview = true;
      reasons.push("provider_eligibility_check_unavailable_requires_review");
      await logProviderOperation({
        providerId: ticket.providerId, type: "CHECK_ELIGIBILITY", ticketId: ticket.id,
        status: "ERROR", mode: "SIMULATED", response: { error: String(err) }, latencyMs: 0,
      });
    }
  }

  // Decision combination — ticket-level failure overrides platform approval.
  let overall: EligibilityDecision["overall"];
  if (!providerAuthPassed || !ticketPassed) {
    overall = "INELIGIBLE";
  } else if (requiresReview || !sellerAuthorityPassed) {
    overall = "REQUIRES_REVIEW";
  } else {
    overall = "ELIGIBLE";
  }

  const decision: EligibilityDecision = {
    overall,
    providerAuthPassed,
    ticketPassed,
    sellerAuthorityPassed,
    reasons,
    policyVersion,
    evaluatedAt: evaluatedAt.toISOString(),
    evaluatedBy: opts?.evaluatedBy ?? "SYSTEM",
  };
  return { decision, ticket };
}

async function loadTicket(ticketId: string) {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { sellerAuthority: true },
  });
}

function safeParse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

/** Persist the combined eligibility evaluation for a ticket. */
export async function recordEligibility(ticketId: string, decision: EligibilityDecision): Promise<void> {
  await prisma.resaleEligibility.upsert({
    where: { ticketId },
    update: {
      providerAuthPassed: decision.providerAuthPassed,
      ticketPassed: decision.ticketPassed,
      sellerAuthorityPassed: decision.sellerAuthorityPassed,
      overall: decision.overall,
      reasons: JSON.stringify(decision.reasons),
      policyVersion: decision.policyVersion,
      evaluatedBy: decision.evaluatedBy,
      evaluatedAt: new Date(decision.evaluatedAt),
    },
    create: {
      ticketId,
      providerAuthPassed: decision.providerAuthPassed,
      ticketPassed: decision.ticketPassed,
      sellerAuthorityPassed: decision.sellerAuthorityPassed,
      overall: decision.overall,
      reasons: JSON.stringify(decision.reasons),
      policyVersion: decision.policyVersion,
      evaluatedBy: decision.evaluatedBy,
    },
  });
}

/** Duplicate detection: same provider + ticket number/PNR already submitted. */
export async function detectDuplicateTicket(ticket: { id: string; providerId: string; fields: string; secretRef: string }): Promise<string | null> {
  const fields = safeParse(ticket.fields) as Record<string, unknown>;
  const pnr = fields.pnr ? String(fields.pnr) : null;
  const others = await prisma.ticket.findMany({
    where: { providerId: ticket.providerId, id: { not: ticket.id }, status: { in: ["VERIFIED", "PENDING_VERIFICATION", "REQUIRES_REVIEW"] } },
    select: { id: true, fields: true, secretRef: true },
    take: 200,
  });
  for (const other of others) {
    const of = safeParse(other.fields) as Record<string, unknown>;
    const otherPnr = of.pnr ? String(of.pnr) : null;
    if (pnr && otherPnr && pnr === otherPnr) return other.id;
    if (ticket.secretRef && other.secretRef && ticket.secretRef === other.secretRef) return other.id;
  }
  return null;
}

/** Risk assessment: rule-based, explainable, stored for admin review. */
export async function assessFraud(input: { ticketId?: string; userId?: string; priceRatio?: number; duplicateOf?: string | null; sellerAccountAgeDays?: number }): Promise<{ score: number; level: string; flags: string[] }> {
  const flags: string[] = [];
  let score = 0;
  if (input.duplicateOf) { score += 40; flags.push("duplicate_ticket_detected"); }
  if (input.priceRatio !== undefined && input.priceRatio > 1) { score += 50; flags.push("resale_price_exceeds_official"); }
  if (input.priceRatio !== undefined && input.priceRatio > 0.95 && input.priceRatio <= 1) { score += 10; flags.push("near_cap_pricing"); }
  if (input.sellerAccountAgeDays !== undefined && input.sellerAccountAgeDays < 2) { score += 25; flags.push("brand_new_seller_account"); }
  const level = score >= 50 ? "CRITICAL" : score >= 30 ? "HIGH" : score >= 15 ? "MEDIUM" : "LOW";
  if (input.ticketId) {
    await prisma.fraudAssessment.upsert({
      where: { ticketId: input.ticketId },
      update: { score, level, flags: JSON.stringify(flags) },
      create: { ticketId: input.ticketId, userId: input.userId ?? null, score, level, flags: JSON.stringify(flags) },
    });
  }
  return { score, level, flags };
}

export function idempotencyKeyFor(scope: string, ...parts: (string | number)[]): string {
  return `${scope}:${sha256(parts.join("|")).slice(0, 24)}`;
}

/** Helper used by listing approval — ensures Decimal comparisons never use floats. */
export function priceIsValid(resale: Prisma.Decimal | number, official: Prisma.Decimal | number): boolean {
  const r = new Prisma.Decimal(resale);
  const o = new Prisma.Decimal(official);
  return r.gt(0) && r.lte(o);
}
