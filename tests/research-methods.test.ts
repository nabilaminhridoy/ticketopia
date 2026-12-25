// Unit tests for the research decision methods (pure functions, no DB).
import { describe, it, expect } from "vitest";
import { decideB1, decideB2, decideB3, computeMetrics, type ResearchCase } from "@/server/policy/research";

const approvable: ResearchCase = {
  id: "T1", label: "clean approvable",
  provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true },
  ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true },
  groundTruth: { expected: "approve", category: "clearly_approvable" },
};

describe("B1 identifier-only baseline", () => {
  it("approves anything with a plausible identifier, even unauthorized providers", () => {
    const c: ResearchCase = {
      ...approvable,
      provider: { authRecord: null, adapterCapable: true, hasPriceApi: true },
      groundTruth: { expected: "reject", category: "clearly_rejectable" },
    };
    expect(decideB1(c).decision).toBe("approve"); // the flaw
  });
  it("never routes anything to manual review", () => {
    expect(decideB1(approvable).manualReviewRouted).toBe(false);
  });
});

describe("B2 capability-based baseline", () => {
  it("approves an API-capable provider with NO authorization record", () => {
    const c: ResearchCase = {
      ...approvable,
      provider: { authRecord: null, adapterCapable: true, hasPriceApi: true },
      groundTruth: { expected: "reject", category: "clearly_rejectable" },
    };
    expect(decideB2(c).decision).toBe("approve"); // the flaw under study
  });
  it("rejects when the API is not capable even if authorization exists", () => {
    const c: ResearchCase = { ...approvable, provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: false, hasPriceApi: true } };
    expect(decideB2(c).decision).toBe("reject");
  });
  it("accepts fraudulent tickets that pass status/price checks", () => {
    const c: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, isFraudulent: true, fieldsMatch: false } };
    const d = decideB2(c);
    expect(d.decision).toBe("approve");
  });
});

describe("B3 proposed two-level + hybrid", () => {
  it("approves a fully clean case", () => {
    expect(decideB3(approvable).decision).toBe("approve");
  });
  it("rejects missing authorization", () => {
    const c: ResearchCase = { ...approvable, provider: { ...approvable.provider, authRecord: null } };
    expect(decideB3(c).decision).toBe("reject");
  });
  it("routes missing evidence to review (non-approved state)", () => {
    const c: ResearchCase = { ...approvable, provider: { ...approvable.provider, authRecord: { status: "AUTHORIZED", evidence: false, conditionsAllPass: true } } };
    const d = decideB3(c);
    expect(d.decision).toBe("review");
    expect(d.manualReviewRouted).toBe(true);
  });
  it("rejects expired/revoked/not-authorized", () => {
    for (const status of ["EXPIRED", "REVOKED", "NOT_AUTHORIZED"] as const) {
      const c: ResearchCase = { ...approvable, provider: { ...approvable.provider, authRecord: { status, evidence: true, conditionsAllPass: true } } };
      expect(decideB3(c).decision).toBe("reject");
    }
  });
  it("rejects unmet conditional authorization", () => {
    const c: ResearchCase = { ...approvable, provider: { ...approvable.provider, authRecord: { status: "CONDITIONAL", evidence: true, conditionsAllPass: false } } };
    expect(decideB3(c).decision).toBe("reject");
  });
  it("routes pending/unknown authorization to review", () => {
    for (const status of ["UNKNOWN", "PENDING_REVIEW"] as const) {
      const c: ResearchCase = { ...approvable, provider: { ...approvable.provider, authRecord: { status, evidence: false, conditionsAllPass: true } } };
      expect(decideB3(c).decision).toBe("review");
    }
  });
  it("ticket-level failures override platform approval", () => {
    const used: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, status: "USED" } };
    expect(decideB3(used).decision).toBe("reject");
    const transferRestricted: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, transferRestricted: true } };
    expect(decideB3(transferRestricted).decision).toBe("reject");
    const overpriced: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, resaleToOfficialRatio: 1.2 } };
    expect(decideB3(overpriced).decision).toBe("reject");
    const eventPassed: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, eventPassed: true } };
    expect(decideB3(eventPassed).decision).toBe("reject");
  });
  it("routes fraudulent tickets and missing authority to review, failed authority to reject", () => {
    const fraud: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, isFraudulent: true } };
    expect(decideB3(fraud).decision).toBe("review");
    const missing: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, sellerAuthority: "MISSING" } };
    expect(decideB3(missing).decision).toBe("review");
    const failed: ResearchCase = { ...approvable, ticket: { ...approvable.ticket, sellerAuthority: "FAILED" } };
    expect(decideB3(failed).decision).toBe("reject");
  });
  it("recovers from provider timeouts and never duplicates operations", () => {
    const c: ResearchCase = { ...approvable, fault: { timeout: true, duplicateWebhook: true } };
    const d = decideB3(c);
    expect(d.recoveredFromFault).toBe(true);
    expect(d.duplicateOps).toBe(0);
  });
  it("capability unavailability does NOT grant approval but routes to review", () => {
    const c: ResearchCase = { ...approvable, provider: { ...approvable.provider, adapterCapable: false } };
    const d = decideB3(c);
    expect(d.decision).toBe("review");
    expect(d.reasons.join(" ")).toContain("capability");
  });
});

describe("metrics", () => {
  it("computes accuracy and fraud acceptance correctly", () => {
    const cases: ResearchCase[] = [
      approvable,
      { ...approvable, id: "T2", provider: { authRecord: null, adapterCapable: true, hasPriceApi: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
      { ...approvable, id: "T3", ticket: { ...approvable.ticket, isFraudulent: true, fieldsMatch: false }, groundTruth: { expected: "review", category: "fraudulent" } },
    ];
    const decisions = [decideB3(cases[0]), decideB3(cases[1]), decideB3(cases[2])];
    const m = computeMetrics(cases, decisions);
    expect(m.total).toBe(3);
    expect(m.decisionAccuracy).toBeCloseTo(2 / 3, 3);
    expect(m.falseAuthorizationRate).toBe(0);
    expect(m.falseAcceptanceRate).toBe(0);
    expect(m.recoverySuccessRate).toBe(0); // no faults injected
  });
});
