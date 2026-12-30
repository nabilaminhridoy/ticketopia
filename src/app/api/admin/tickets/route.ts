import { assertNotOwn } from "@/server/conflict";
import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireAdmin } from "@/server/auth";
import { z } from "zod";
import { manualReviewTicket } from "@/server/verification";

const reviewSchema = z.object({
  ticketId: z.string(),
  decision: z.enum(["VERIFIED", "REJECTED", "RESALE_INELIGIBLE"]),
  notes: z.string().max(1000).optional(),
});

/** GET /api/admin/tickets - verification queue with full decision context. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const tickets = await prisma.ticket.findMany({
      where: status ? { status } : { status: { in: ["REQUIRES_REVIEW", "PENDING_VERIFICATION", "VERIFICATION_UNAVAILABLE"] } },
      orderBy: { createdAt: "asc" },
      include: {
        provider: { select: { name: true, code: true } },
        seller: { select: { name: true, email: true } },
        sellerAuthority: true,
        eligibility: true,
        verifications: { orderBy: { createdAt: "desc" }, take: 1 },
        fraudCheck: true,
      },
      take: 100,
    });
    return ok({ tickets });
  });
}

/** POST /api/admin/tickets - manual review decision. */
export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const input = reviewSchema.parse(await req.json());
    const ticket = await prisma.ticket.findUnique({ where: { id: input.ticketId }, select: { sellerId: true } });
    assertNotOwn(admin.id, ticket?.sellerId);
    await manualReviewTicket({
      ticketId: input.ticketId,
      adminId: admin.id,
      decision: input.decision,
      notes: input.notes ?? "",
    });
    return ok({ decided: true });
  });
}

export const dynamic = "force-dynamic";
