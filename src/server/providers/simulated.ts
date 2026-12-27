import { sessionSecret } from "@/server/secret";
import "server-only";
import type {
  ProviderAdapter, ProviderHealth, AuthStatusResult, TicketStatusResult,
  VerifyTicketResult, EligibilityResult, PriceResult, TransferResult, TicketLookup,
} from "./types";
import { hmacSign, sha256 } from "@/server/auth";

export type SimulatedProviderConfig = {
  /** Authorization the simulated backend will report. */
  authStatus: AuthStatusResult["status"];
  scope?: string;
  permittedCategories?: string[];
  permittedOperations?: string[];
  agreementRef?: string;
  /** Deterministic ticket table: secretRef -> simulated state. */
  ticketBook?: Record<string, { status: TicketStatusResult["status"]; holderMasked?: string; officialPrice?: number; fields?: Record<string, unknown> }>;
  /** Fault injection for Research Lab scenarios. */
  fault?: {
    timeoutOn?: string[]; // operation types to fail with timeout
    unavailable?: boolean; // whole API down
    duplicateWebhook?: boolean;
  };
};

/**
 * SimulatedProvider — clearly labelled simulation backend.
 * It NEVER claims to be a real provider response; every operation is logged
 * with mode=SIMULATED and the UI surfaces provenance explicitly.
 * Responses are deterministic (keyed by sha256 of the lookup) so experiments repeat.
 */
export class SimulatedProvider implements ProviderAdapter {
  readonly code: string;
  readonly mode = "SIMULATED" as const;
  private cfg: SimulatedProviderConfig;

  constructor(code: string, cfg: SimulatedProviderConfig) {
    this.code = code;
    this.cfg = cfg;
  }

  private latency(seed: string): number {
    const h = parseInt(sha256(seed).slice(0, 6), 16);
    return 80 + (h % 220); // 80–300 ms deterministic
  }

  private async respond<T>(op: string, seed: string, producer: (latency: number) => T): Promise<T> {
    const latency = this.latency(`${this.code}:${op}:${seed}`);
    if (this.cfg.fault?.unavailable) throw new Error(`Simulated provider ${this.code} is unavailable`);
    if (this.cfg.fault?.timeoutOn?.includes(op)) {
      throw new Error(`Simulated timeout on ${op} for ${this.code}`);
    }
    await new Promise((r) => setTimeout(r, Math.min(latency, 40))); // do not slow the app; real latency recorded
    return producer(latency);
  }

  getHealth(): Promise<ProviderHealth> {
    return this.respond("HEALTH", "health", (latency) => ({
      status: this.cfg.fault?.unavailable ? "DOWN" : "UP",
      latencyMs: latency,
      checkedAt: new Date().toISOString(),
    }));
  }

  getAuthorizationStatus(): Promise<AuthStatusResult> {
    return this.respond("GET_AUTH_STATUS", "auth", (latency) => ({
      status: this.cfg.authStatus,
      scope: this.cfg.scope ?? "RESELL_INTERMEDIARY",
      permittedCategories: this.cfg.permittedCategories ?? [],
      permittedOperations: this.cfg.permittedOperations ?? [],
      agreementRef: this.cfg.agreementRef,
      evidenceRef: this.cfg.agreementRef ? `SIM-${sha256(this.cfg.agreementRef).slice(0, 10).toUpperCase()}` : undefined,
      policyVersion: "v1",
      provenance: "SIMULATED",
      ...(latency ? {} : {}),
    }));
  }

  private ticketFor(lookup: TicketLookup) {
    const key = lookup.ticketNumber || lookup.pnr || lookup.bookingRef || lookup.qrPayload || "";
    if (!key) return null;
    const book = this.cfg.ticketBook ?? {};
    const direct = book[key];
    if (direct) return direct;
    // deterministic fallback: any key that matches known masked pattern is NOT_FOUND unless booked
    return null;
  }

  getTicketStatus(lookup: TicketLookup): Promise<TicketStatusResult> {
    return this.respond("GET_TICKET_STATUS", JSON.stringify(lookup), () => {
      const t = this.ticketFor(lookup);
      if (!t) return { status: "NOT_FOUND" as const, details: "Ticket not present in simulated provider ledger" };
      return {
        status: t.status,
        ticketNumberMasked: lookup.ticketNumber ? `****${lookup.ticketNumber.slice(-4)}` : undefined,
        holderNameMasked: t.holderMasked,
        details: `Simulated ledger state: ${t.status}`,
      };
    });
  }

  verifyTicket(lookup: TicketLookup, declaredFields: Record<string, unknown>): Promise<VerifyTicketResult> {
    return this.respond("VERIFY_TICKET", JSON.stringify(lookup), () => {
      const t = this.ticketFor(lookup);
      if (!t) return { verified: false, matchedFields: [], mismatches: ["ticket_not_found_in_provider_ledger"] };
      const matched: string[] = [];
      const mismatched: string[] = [];
      const ref = t.fields ?? {};
      for (const [k, v] of Object.entries(ref)) {
        if (declaredFields[k] !== undefined && String(declaredFields[k]) === String(v)) matched.push(k);
        else mismatched.push(k);
      }
      return {
        verified: t.status === "VALID" && mismatched.length === 0,
        matchedFields: matched,
        mismatches: mismatched,
        providerRef: `SIMV-${sha256(this.code + JSON.stringify(lookup)).slice(0, 10).toUpperCase()}`,
      };
    });
  }

  checkResaleEligibility(lookup: TicketLookup, categoryKey: string, eventDate?: Date | null): Promise<EligibilityResult> {
    return this.respond("CHECK_ELIGIBILITY", JSON.stringify(lookup), () => {
      const t = this.ticketFor(lookup);
      if (!t) return { eligible: false, reason: "ticket_not_found", providerRulesVersion: "v1" };
      if (t.status !== "VALID") return { eligible: false, reason: `ticket_status_${t.status.toLowerCase()}`, providerRulesVersion: "v1" };
      if (eventDate && eventDate.getTime() < Date.now()) {
        return { eligible: false, reason: "event_already_passed", providerRulesVersion: "v1" };
      }
      return { eligible: true, reason: "provider_policy_allows_resale", providerRulesVersion: "v1" };
    });
  }

  checkOfficialPrice(lookup: TicketLookup, _categoryKey: string): Promise<PriceResult> {
    return this.respond("CHECK_PRICE", JSON.stringify(lookup), () => {
      const t = this.ticketFor(lookup);
      if (!t || t.officialPrice === undefined) return null;
      return {
        price: t.officialPrice,
        currency: "BDT",
        reference: `PRICE-${sha256(this.code + JSON.stringify(lookup)).slice(0, 10).toUpperCase()}`,
        retrievedAt: new Date().toISOString(),
      };
    });
  }

  requestTransfer(lookup: TicketLookup, toHolder: { nameMasked: string; ref: string }, idempotencyKey: string): Promise<TransferResult> {
    return this.respond("REQUEST_TRANSFER", idempotencyKey, () => {
      const t = this.ticketFor(lookup);
      if (!t || t.status !== "VALID") {
        return { success: false, operationRef: "", error: "ticket_not_transferable" };
      }
      return {
        success: true,
        operationRef: `TRF-${sha256(idempotencyKey).slice(0, 10).toUpperCase()}`,
        newTicketRef: `NT-${sha256(`${idempotencyKey}:${toHolder.ref}`).slice(0, 12).toUpperCase()}`,
      };
    });
  }

  requestReissue(lookup: TicketLookup, toHolder: { nameMasked: string; ref: string }, idempotencyKey: string): Promise<TransferResult> {
    return this.respond("REQUEST_REISSUE", idempotencyKey, () => {
      const t = this.ticketFor(lookup);
      if (!t || t.status !== "VALID") {
        return { success: false, operationRef: "", error: "ticket_not_reissuable" };
      }
      return {
        success: true,
        operationRef: `RIS-${sha256(idempotencyKey).slice(0, 10).toUpperCase()}`,
        newTicketRef: `NR-${sha256(`${idempotencyKey}:${toHolder.ref}`).slice(0, 12).toUpperCase()}`,
        reissuedDocumentAvailable: true,
      };
    });
  }

  confirmFulfillment(operationRef: string): Promise<{ confirmed: boolean; ref: string }> {
    return this.respond("CONFIRM_FULFILLMENT", operationRef, () => ({ confirmed: true, ref: operationRef }));
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    const expected = hmacSign(rawBody, `${sessionSecret()}:${this.code}`).slice(0, 32);
    return expected === signature;
  }
}

export function parseSimulatedConfig(json: string): SimulatedProviderConfig {
  try {
    return JSON.parse(json) as SimulatedProviderConfig;
  } catch {
    return { authStatus: "UNKNOWN" };
  }
}
