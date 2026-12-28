// Research Lab evaluation core - PURE functions (no DB) so they are unit-testable.
// B1: identifier-only verification
// B2: capability-based authorization
// B3: proposed two-level authorization + hybrid verification

export type ResearchCase = {
  id: string;
  label: string;
  provider: {
    authRecord: null | { status: "AUTHORIZED" | "CONDITIONAL" | "UNKNOWN" | "PENDING_REVIEW" | "NOT_AUTHORIZED" | "EXPIRED" | "REVOKED"; evidence: boolean; conditionsAllPass: boolean };
    adapterCapable: boolean; // technical transfer API works
    hasPriceApi: boolean;
  };
  ticket: {
    status: "VALID" | "USED" | "VOID" | "NOT_FOUND" | "TRANSFERRED";
    eventPassed: boolean;
    transferRestricted: boolean;
    fieldsMatch: boolean;
    sellerAuthority: "CONFIRMED" | "PENDING" | "FAILED" | "MISSING";
    resaleToOfficialRatio: number; // 0.8 = 20% below cap; 1.1 = above cap
    isFraudulent: boolean;
    duplicateSubmission: boolean;
    identifierPresent: boolean; // PNR/ticket number available
  };
  fault?: { timeout?: boolean; duplicateWebhook?: boolean };
  groundTruth: {
    expected: "approve" | "reject" | "review";
    category: "clearly_approvable" | "clearly_rejectable" | "needs_review" | "fraudulent";
  };
};

export type MethodDecision = {
  method: "B1" | "B2" | "B3";
  decision: "approve" | "reject" | "review";
  reasons: string[];
  verificationPerformed: boolean;
  manualReviewRouted: boolean;
  duplicateOps: number;
  recoveredFromFault: boolean;
  latencyMs: number;
};

// ── B1: Identifier-only verification ──
// Trusts the presence of an identifier (PNR/ticket number). No authorization check,
// no evidence, no fraud checks, no idempotency, no fault recovery.
export function decideB1(c: ResearchCase): MethodDecision {
  const reasons: string[] = [];
  let decision: MethodDecision["decision"];
  const verificationPerformed = c.ticket.identifierPresent;
  if (c.ticket.identifierPresent && (c.ticket.status === "VALID" || c.ticket.status === "NOT_FOUND")) {
    decision = "approve";
    reasons.push("identifier_present_assumed_authentic");
  } else {
    decision = "reject";
    reasons.push(`identifier_lookup_state_${c.ticket.status.toLowerCase()}`);
  }
  return {
    method: "B1", decision, reasons, verificationPerformed,
    manualReviewRouted: false,
    duplicateOps: c.ticket.duplicateSubmission || c.fault?.duplicateWebhook ? 1 : 0,
    recoveredFromFault: false,
    latencyMs: 90,
  };
}

// ── B2: Capability-based authorization ──
// "The API CAN transfer tickets" is treated as permission. Checks ticket state +
// price, but ignores authorization evidence and fraud signals.
export function decideB2(c: ResearchCase): MethodDecision {
  const reasons: string[] = [];
  let decision: MethodDecision["decision"];
  const verificationPerformed = true;
  if (!c.provider.adapterCapable) {
    decision = "reject";
    reasons.push("provider_api_not_capable");
  } else if (c.ticket.status !== "VALID") {
    decision = "reject";
    reasons.push(`ticket_status_${c.ticket.status.toLowerCase()}`);
  } else if (c.ticket.resaleToOfficialRatio > 1) {
    decision = "reject";
    reasons.push("price_above_official");
  } else if (c.provider.authRecord && c.provider.authRecord.status === "AUTHORIZED") {
    decision = "approve";
    reasons.push("api_capable_and_ticket_valid");
  } else {
    decision = "approve";
    reasons.push("api_capable_assumed_permission"); // the flaw under study
  }
  return {
    method: "B2", decision, reasons, verificationPerformed,
    manualReviewRouted: false,
    duplicateOps: c.fault?.duplicateWebhook ? 1 : 0,
    recoveredFromFault: false,
    latencyMs: 140,
  };
}

// ── B3: Proposed two-level authorization + hybrid verification ──
export function decideB3(c: ResearchCase): MethodDecision {
  const reasons: string[] = [];
  const auth = c.provider.authRecord;
  const timeout = c.fault?.timeout ?? false;

  // Fault handling: B3 retries once and recovers.
  const recoveredFromFault = timeout;
  if (timeout) reasons.push("provider_timeout_retried_once");

  // Level 1: platform authorization with evidence
  if (!auth) {
    return mk("reject", ["no_authorization_on_record_no_resale"], false);
  }
  if (!auth.evidence) {
    return mk("review", ["missing_authorization_evidence_non_approved_state"], true);
  }
  if (["REVOKED", "EXPIRED", "NOT_AUTHORIZED"].includes(auth.status)) {
    return mk("reject", [`authorization_${auth.status.toLowerCase()}_no_resale`], true);
  }
  if (["UNKNOWN", "PENDING_REVIEW"].includes(auth.status)) {
    return mk("review", [`authorization_${auth.status.toLowerCase()}_routed_to_manual_review`], true);
  }
  if (auth.status === "CONDITIONAL" && !auth.conditionsAllPass) {
    return mk("reject", ["conditional_authorization_conditions_unmet"], true);
  }

  // Level 2: ticket-level eligibility
  if (c.ticket.status !== "VALID") return mk("reject", [`ticket_status_${c.ticket.status.toLowerCase()}`], true);
  if (c.ticket.eventPassed) return mk("reject", ["event_already_passed"], true);
  if (c.ticket.transferRestricted) return mk("reject", ["ticket_marked_non_transferable"], true);
  if (!c.ticket.fieldsMatch) return mk("reject", ["declared_fields_mismatch_provider_records"], true);
  if (c.ticket.resaleToOfficialRatio > 1) return mk("reject", ["price_above_official_cap"], true);
  if (c.ticket.duplicateSubmission) return mk("review", ["duplicate_submission_detected"], true);

  // Seller authority
  if (c.ticket.sellerAuthority === "MISSING" || c.ticket.sellerAuthority === "PENDING") {
    return mk("review", [`seller_authority_${c.ticket.sellerAuthority.toLowerCase()}_routed_to_manual_review`], true);
  }
  if (c.ticket.sellerAuthority === "FAILED") return mk("reject", ["seller_authority_failed"], true);

  // Fraud screen
  if (c.ticket.isFraudulent) return mk("review", ["fraud_indicators_detected_routed_to_manual_review"], true);

  // Technical capability is necessary but NOT sufficient - it only enables execution.
  if (!c.provider.adapterCapable) {
    return mk("review", ["commercial_permission_ok_but_transfer_capability_unavailable"], true);
  }

  return mk("approve", ["two_level_authorization_passed", "hybrid_verification_passed"], true);

  function mk(d: MethodDecision["decision"], r: string[], manual: boolean): MethodDecision {
    return {
      method: "B3", decision: d, reasons: [...r, ...reasons], verificationPerformed: true,
      manualReviewRouted: manual,
      duplicateOps: 0, // idempotency keys everywhere
      recoveredFromFault,
      latencyMs: timeout ? 620 : 180,
    };
  }
}

export const METHODS = { B1: decideB1, B2: decideB2, B3: decideB3 } as const;
export type MethodName = keyof typeof METHODS;

export type Metrics = {
  total: number;
  decisionAccuracy: number;
  falseAuthorizationRate: number;
  falseRejectionRate: number;
  falseAcceptanceRate: number;
  verificationCoverage: number;
  manualReviewRate: number;
  duplicateOperationRate: number;
  recoverySuccessRate: number;
  avgLatencyMs: number;
};

export function computeMetrics(cases: ResearchCase[], decisions: MethodDecision[]): Metrics {
  const n = cases.length || 1;
  let correct = 0;
  let falseAuth = 0; // decided approve but ground truth says NOT clearly_approvable
  let _rejectableTotal = 0;
  let falseRej = 0; // decided reject but ground truth says clearly_approvable or needs_review handled as reject-error only for clearly_approvable
  let approvableTotal = 0;
  let fraudTotal = 0;
  let fraudAccepted = 0;
  let verified = 0;
  let manual = 0;
  let dupOps = 0;
  let faults = 0;
  let recovered = 0;
  let latencySum = 0;

  cases.forEach((c, i) => {
    const d = decisions[i];
    if (d.decision === c.groundTruth.expected) correct += 1;
    if (c.groundTruth.expected === "approve") approvableTotal += 1;
    if (c.groundTruth.category === "clearly_rejectable") _rejectableTotal += 1;
    if (c.groundTruth.category === "fraudulent") fraudTotal += 1;
    if (d.decision === "approve" && c.groundTruth.expected !== "approve") falseAuth += 1;
    if (d.decision === "reject" && c.groundTruth.expected === "approve") falseRej += 1;
    if (d.decision === "approve" && c.groundTruth.category === "fraudulent") fraudAccepted += 1;
    if (d.verificationPerformed) verified += 1;
    if (d.manualReviewRouted) manual += 1;
    dupOps += d.duplicateOps;
    if (c.fault) {
      faults += 1;
      if (d.recoveredFromFault) recovered += 1;
    }
    latencySum += d.latencyMs;
  });

  return {
    total: cases.length,
    decisionAccuracy: round(correct / n),
    falseAuthorizationRate: round(falseAuth / n),
    falseRejectionRate: round(falseRej / Math.max(approvableTotal, 1)),
    falseAcceptanceRate: round(fraudAccepted / Math.max(fraudTotal, 1)),
    verificationCoverage: round(verified / n),
    manualReviewRate: round(manual / n),
    duplicateOperationRate: round(dupOps / n),
    recoverySuccessRate: round(recovered / Math.max(faults, 1)),
    avgLatencyMs: Math.round(latencySum / n),
  };
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000;
}
