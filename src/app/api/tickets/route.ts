import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { requireApprovedSeller, requireUser } from "@/server/auth";
import { submitAndVerify } from "@/server/verification";
import { prisma } from "@/lib/db";
import { CATEGORY_KEYS } from "@/lib/enums";

/**
 * POST /api/tickets — seller submits a ticket for verification (multipart/form-data).
 * JSON fields: categoryKey, providerId, ticketType, fields (JSON string), originalPrice,
 * eventDate, authorityMethod, bookingRef, purchaserName, purchaseDate, ticketNumber, pnr, notes.
 * Files: front, back, pdf, screenshot, qr, authorityEvidence.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`ticket-submit:${ip}`, 10, 3600000);
    const seller = await requireApprovedSeller();

    const form = await req.formData();
    const categoryKey = String(form.get("categoryKey") ?? "");
    const providerId = String(form.get("providerId") ?? "");
    const ticketType = String(form.get("ticketType") ?? "");
    if (!CATEGORY_KEYS.includes(categoryKey as never)) throw new BusinessError("Invalid category");
    if (!["HARDCOPY", "ONLINE_COPY"].includes(ticketType)) throw new BusinessError("Invalid ticket type");

    let fields: Record<string, unknown> = {};
    const fieldsRaw = form.get("fields");
    if (typeof fieldsRaw === "string" && fieldsRaw.trim()) {
      try { fields = JSON.parse(fieldsRaw); } catch { throw new BusinessError("fields must be valid JSON"); }
    }
    const originalPrice = Number(form.get("originalPrice"));
    if (!Number.isFinite(originalPrice) || originalPrice <= 0) throw new BusinessError("Original price must be a positive number");

    const eventDateRaw = form.get("eventDate");
    const eventDate = eventDateRaw ? new Date(String(eventDateRaw)) : null;
    if (!eventDate || Number.isNaN(eventDate.getTime())) throw new BusinessError("A valid event/travel date is required");

    const result = await submitAndVerify({
      sellerId: seller.id,
      categoryKey,
      providerId,
      ticketType: ticketType as "HARDCOPY" | "ONLINE_COPY",
      fields,
      originalPrice,
      eventDate,
      authorityMethod: String(form.get("authorityMethod") ?? "BOOKING_REFERENCE"),
      bookingRef: form.get("bookingRef") ? String(form.get("bookingRef")) : undefined,
      purchaserName: form.get("purchaserName") ? String(form.get("purchaserName")) : undefined,
      purchaseDate: form.get("purchaseDate") ? new Date(String(form.get("purchaseDate"))) : null,
      ticketNumber: form.get("ticketNumber") ? String(form.get("ticketNumber")) : undefined,
      pnr: form.get("pnr") ? String(form.get("pnr")) : undefined,
      notes: form.get("notes") ? String(form.get("notes")) : undefined,
      files: {
        front: form.get("front") instanceof File ? (form.get("front") as File) : undefined,
        back: form.get("back") instanceof File ? (form.get("back") as File) : undefined,
        pdf: form.get("pdf") instanceof File ? (form.get("pdf") as File) : undefined,
        screenshot: form.get("screenshot") instanceof File ? (form.get("screenshot") as File) : undefined,
        qr: form.get("qr") instanceof File ? (form.get("qr") as File) : undefined,
        authorityEvidence: form.get("authorityEvidence") instanceof File ? (form.get("authorityEvidence") as File) : undefined,
      },
    });

    return ok({
      ticketId: result.ticket.id,
      reference: result.ticket.reference,
      decision: result.decision,
      reasons: result.reasons,
      riskScore: result.riskScore,
      riskFlags: result.riskFlags,
      duplicateOf: result.duplicateOf,
    });
  });
}

/** GET /api/tickets — seller's own tickets. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const tickets = await prisma.ticket.findMany({
      where: { sellerId: user.id },
      orderBy: { createdAt: "desc" },
      include: { eligibility: true, verifications: { orderBy: { createdAt: "desc" }, take: 1 }, provider: { select: { name: true } }, listing: { select: { id: true, status: true } } },
    });
    return ok({ tickets });
  });
}

export const dynamic = "force-dynamic";
