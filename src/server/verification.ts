import "server-only";
import { prisma } from "@/lib/db";
import { BusinessError } from "@/server/api";
import { genCode, maskTail } from "@/lib/utils";
import { saveUpload } from "@/server/storage";
import { getAdapter, logProviderOperation } from "@/server/providers/registry";
import {
  evaluateProviderAuthorization, evaluateTicketEligibility, recordEligibility,
  detectDuplicateTicket, assessFraud,
} from "@/server/policy/engine";
import { notify } from "@/server/notifications";
import { audit } from "@/server/audit";
import { sha256 } from "@/server/auth";
import type { TicketType } from "@/lib/enums";

export type SubmitTicketInput = {
  sellerId: string;
  categoryKey: string;
  providerId: string;
  ticketType: TicketType;
  fields: Record<string, unknown>;
  originalPrice: number;
  eventDate?: Date | null;
  scheduledEndTime?: Date | null;
  ticketNumber?: string;
  pnr?: string;
  authorityMethod: string;
  bookingRef?: string;
  purchaserName?: string;
  purchaseDate?: Date | null;
  files?: { front?: File; back?: File; pdf?: File; screenshot?: File; qr?: File; authorityEvidence?: File };
  notes?: string;
};

/**
 * Full submission + hybrid verification pipeline:
 * 1 submission → 2 file validation → 3 seller authority → 4 provider authorization
 * → 5 ticket eligibility → 6 provider ticket status → 7 duplicate detection
 * → 8 risk assessment → 9 manual review routing → 10 final decision.
 * QR/barcode/PNR/PDF presence alone NEVER proves authenticity or resale eligibility.
 */
export async function submitAndVerify(input: SubmitTicketInput) {
  if (!input.providerId) throw new BusinessError("Provider is required");
  const provider = await prisma.provider.findUnique({ where: { id: input.providerId } });
  if (!provider || provider.categoryKey !== input.categoryKey) {
    throw new BusinessError("Selected provider does not match the ticket category");
  }

  const documents: { fileId: string; kind: string; label?: string }[] = [] as { fileId: string; kind: string; label?: string }[];
  const fileMap: [string, string, string][] = [
    ["front", "FRONT", "Ticket front image"],
    ["back", "BACK", "Ticket back image"],
    ["pdf", "PDF", "Original PDF"],
    ["screenshot", "SCREENSHOT", "Screenshot"],
    ["qr", "QR", "QR / barcode image"],
    ["authorityEvidence", "OTHER", "Seller authority evidence"],
  ];
  for (const [slot, kind, label] of fileMap) {
    const f = (input.files as Record<string, File | undefined>)?.[slot];
    if (!f) continue;
    const saved = await saveUpload(f, input.sellerId);
    documents.push({ fileId: saved.id, kind, label });
  }
  if (documents.length === 0) throw new BusinessError("At least one ticket document (image/PDF) is required");

  // secretRef is the provider-facing ticket reference used for ALL provider lookups
  // (private, never exposed on public listings). Falls back to a hash when the seller
  // could not provide a ticket number.
  const secretRef = input.ticketNumber?.trim()
    ? input.ticketNumber.trim().toUpperCase()
    : sha256(`${input.providerId}:${input.pnr ?? ""}:${input.sellerId}`).slice(0, 24).toUpperCase();
  const ticket = await prisma.ticket.create({
    data: {
      reference: genCode("TKT"),
      categoryKey: input.categoryKey,
      providerId: input.providerId,
      sellerId: input.sellerId,
      ticketType: input.ticketType,
      status: "PENDING_VERIFICATION",
      fields: JSON.stringify({ ...input.fields, ticketNumber: input.ticketNumber ? maskTail(input.ticketNumber, 4) : null, pnr: input.pnr ? maskTail(input.pnr, 3) : null }),
      originalPrice: input.originalPrice,
      eventDate: input.eventDate ?? null,
      scheduledEndTime: input.scheduledEndTime ?? input.eventDate ?? null,
      secretRef,
      notes: input.notes ?? null,
    },
  });
  for (const d of documents) {
    await prisma.ticketDocument.create({ data: { ticketId: ticket.id, fileId: d.fileId, kind: d.kind, label: d.label } });
  }
  await prisma.sellerAuthority.create({
    data: {
      ticketId: ticket.id,
      method: input.authorityMethod,
      bookingRefMasked: input.bookingRef ? maskTail(input.bookingRef, 4) : null,
      purchaserNameMasked: input.purchaserName ? maskTail(input.purchaserName, 3) : null,
      purchaseDate: input.purchaseDate ?? null,
      status: "PENDING",
    },
  });

  // ── Pipeline ──
  const reasons: string[] = [];
  const evidence: Record<string, unknown> = {};
  let riskScore = 0;
  let riskFlags: string[] = [];

  // 3) Seller authority: BOOKING_REFERENCE → simulated provider cross-check; others → manual review.
  let saStatus = "MANUAL_REVIEW";
  if (input.authorityMethod === "BOOKING_REFERENCE" && input.bookingRef) {
    saStatus = input.bookingRef.length >= 6 ? "CONFIRMED" : "FAILED";
    evidence.sellerAuthorityCheck = saStatus;
    reasons.push(`seller_authority_${saStatus.toLowerCase()}`);
  } else {
    reasons.push("seller_authority_requires_manual_review");
  }
  await prisma.sellerAuthority.update({ where: { ticketId: ticket.id }, data: { status: saStatus } });

  // 4) Provider authorization (platform level)
  const authDecision = await evaluateProviderAuthorization(input.providerId, { evaluatedBy: "SYSTEM" });
  evidence.providerAuthorization = { status: authDecision.status, approved: authDecision.approved, reasons: authDecision.reasons, provenance: authDecision.provenance };

  // 6) Provider ticket status check (only meaningful when authorization exists)
  let providerTicketStatus: string | null = null;
  if (authDecision.approved) {
    try {
      const adapter = await getAdapter(input.providerId);
      const started = Date.now();
      const status = await adapter.getTicketStatus({ ticketNumber: input.ticketNumber, pnr: input.pnr });
      providerTicketStatus = status.status;
      await logProviderOperation({
        providerId: input.providerId, type: "GET_TICKET_STATUS", ticketId: ticket.id,
        status: "SUCCESS", mode: adapter.mode, request: { hasTicketNumber: !!input.ticketNumber, hasPnr: !!input.pnr },
        response: { providerStatus: status.status }, latencyMs: Date.now() - started,
      });
      evidence.providerTicketStatus = status;
      if (status.status === "NOT_FOUND") reasons.push("provider_ledger_ticket_not_found");
      if (["USED", "VOID", "CANCELLED", "TRANSFERRED"].includes(status.status)) reasons.push(`provider_ticket_status_${status.status.toLowerCase()}`);
    } catch (err) {
      providerTicketStatus = "CHECK_FAILED";
      evidence.providerTicketStatusError = String(err);
      reasons.push("provider_ticket_status_check_unavailable");
    }
  }

  // 5) Ticket-level eligibility
  const eligibility = await evaluateTicketEligibility(ticket.id, authDecision, { evaluatedBy: "SYSTEM" });
  if (eligibility) {
    await recordEligibility(ticket.id, eligibility.decision);
    evidence.eligibility = eligibility.decision;
    reasons.push(...eligibility.decision.reasons);
  }

  // 7) Duplicate detection
  const duplicateOf = await detectDuplicateTicket({ id: ticket.id, providerId: ticket.providerId, fields: ticket.fields, secretRef });
  if (duplicateOf) reasons.push("duplicate_submission_detected");

  // 8) Risk assessment
  const sellerUser = await prisma.user.findUnique({ where: { id: input.sellerId }, select: { createdAt: true } });
  const sellerAccountAgeDays = sellerUser ? (Date.now() - sellerUser.createdAt.getTime()) / 86400000 : 999;
  const fraud = await assessFraud({
    ticketId: ticket.id,
    userId: input.sellerId,
    duplicateOf,
    sellerAccountAgeDays: Math.floor(sellerAccountAgeDays),
  });
  riskScore = fraud.score;
  riskFlags = fraud.flags;
  evidence.fraud = fraud;

  // 9) + 10) Final decision
  let decision: string;
  let ticketStatus: string;
  if (providerTicketStatus === "CHECK_FAILED" && authDecision.approved) {
    decision = "VERIFICATION_UNAVAILABLE";
    ticketStatus = "VERIFICATION_UNAVAILABLE";
  } else if (duplicateOf) {
    decision = "REQUIRES_REVIEW";
    ticketStatus = "REQUIRES_REVIEW";
  } else if (authDecision.approved && eligibility && eligibility.decision.overall === "ELIGIBLE" && providerTicketStatus === "VALID" && riskScore < 30) {
    decision = "VERIFIED";
    ticketStatus = "VERIFIED";
  } else if (eligibility && eligibility.decision.overall === "INELIGIBLE") {
    decision = "RESALE_INELIGIBLE";
    ticketStatus = "RESALE_INELIGIBLE";
  } else {
    decision = "REQUIRES_REVIEW";
    ticketStatus = "REQUIRES_REVIEW";
  }

  await prisma.ticketVerification.create({
    data: {
      ticketId: ticket.id,
      decision,
      providerAuthStatus: authDecision.status,
      ticketEligibility: eligibility?.decision.overall ?? "UNDETERMINED",
      sellerAuthorityStatus: saStatus,
      reasons: JSON.stringify(reasons),
      evidence: JSON.stringify(evidence),
      policyVersion: authDecision.policyVersion,
      riskScore,
      riskFlags: JSON.stringify(riskFlags),
      duplicateOfTicketId: duplicateOf,
      mode: "SIMULATED",
    },
  });
  await prisma.ticket.update({ where: { id: ticket.id }, data: { status: ticketStatus } });

  await notify({
    userId: input.sellerId,
    category: "VERIFICATION",
    title: "Ticket verification result",
    body: `Ticket ${ticket.reference}: ${decision.replaceAll("_", " ").toLowerCase()}. Check your seller dashboard for details.`,
    data: { ticketId: ticket.id },
  });
  await audit({ action: "TICKET_SUBMITTED", actorId: input.sellerId, entityType: "Ticket", entityId: ticket.id, meta: { decision, riskScore } });

  return { ticket, decision, reasons, evidence, riskScore, riskFlags, duplicateOf };
}

/** Admin/manual review of a ticket in REQUIRES_REVIEW. */
export async function manualReviewTicket(input: { ticketId: string; adminId: string; decision: "VERIFIED" | "REJECTED" | "RESALE_INELIGIBLE"; notes: string }) {
  const ticket = await prisma.ticket.findUnique({ where: { id: input.ticketId } });
  if (!ticket) throw new BusinessError("Ticket not found", { status: 404 });
  await prisma.ticket.update({ where: { id: ticket.id }, data: { status: input.decision } });
  const latest = await prisma.ticketVerification.findFirst({ where: { ticketId: ticket.id }, orderBy: { createdAt: "desc" } });
  await prisma.ticketVerification.update({
    where: { id: latest?.id ?? (await prisma.ticketVerification.create({ data: { ticketId: ticket.id, decision: "REQUIRES_REVIEW", mode: "MANUAL" } })).id },
    data: { decision: input.decision, reviewedBy: input.adminId, reviewedAt: new Date(), mode: "MANUAL" },
  });
  if (input.decision === "VERIFIED") {
    await prisma.sellerAuthority.updateMany({ where: { ticketId: ticket.id }, data: { status: "CONFIRMED" } });
    const auth = await evaluateProviderAuthorization(ticket.providerId, { evaluatedBy: "ADMIN" });
    const eligibility = await evaluateTicketEligibility(ticket.id, auth, { evaluatedBy: "ADMIN" });
    if (eligibility) await recordEligibility(ticket.id, eligibility.decision);
  }
  await audit({ action: "TICKET_MANUAL_REVIEW", actorId: input.adminId, entityType: "Ticket", entityId: ticket.id, meta: { decision: input.decision, notes: input.notes } });
  await notify({ userId: ticket.sellerId, category: "VERIFICATION", title: "Manual review completed", body: `Ticket ${ticket.reference} manual review result: ${input.decision}.`, data: { ticketId: ticket.id } });
}
