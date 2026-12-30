import { assertNotOwn } from "@/server/conflict";
import { prisma } from "@/lib/db";
import { handle, ok } from "@/server/api";
import { requireAdmin } from "@/server/auth";
import { z } from "zod";
import { processPayout } from "@/server/payouts";
import { reviewRefund } from "@/server/refunds";
import { resolveDispute } from "@/server/transactions";

const payoutSchema = z.object({
  kind: z.literal("payout"),
  payoutId: z.string(),
  action: z.enum(["APPROVE", "PROCESS", "MARK_PAID", "FAIL", "HOLD"]),
  notes: z.string().max(500).optional(),
});

const refundSchema = z.object({
  kind: z.literal("refund"),
  refundId: z.string(),
  action: z.enum(["UNDER_REVIEW", "APPROVE", "REJECT"]),
  notes: z.string().max(500).optional(),
  waiveFee: z.boolean().optional(),
});

const disputeSchema = z.object({
  kind: z.literal("dispute"),
  disputeId: z.string(),
  outcome: z.enum(["RESOLVED_BUYER", "RESOLVED_SELLER", "REJECTED"]),
  notes: z.string().min(5).max(2000),
});

const bodySchema = z.discriminatedUnion("kind", [payoutSchema, refundSchema, disputeSchema]);

/** POST /api/admin/finance - payout, refund and dispute decisions (audited). */
export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const input = bodySchema.parse(await req.json());
    const select = { transaction: { select: { buyerId: true, sellerId: true } } };
    const item =
      input.kind === "payout" ? await prisma.sellerPayout.findUnique({ where: { id: input.payoutId }, select })
      : input.kind === "refund" ? await prisma.refundRequest.findUnique({ where: { id: input.refundId }, select })
      : await prisma.dispute.findUnique({ where: { id: input.disputeId }, select });
    assertNotOwn(admin.id, item?.transaction?.buyerId, item?.transaction?.sellerId);
    if (input.kind === "payout") {
      const payout = await processPayout({ payoutId: input.payoutId, adminId: admin.id, action: input.action, notes: input.notes });
      return ok({ payout });
    }
    if (input.kind === "refund") {
      const result = await reviewRefund({ refundId: input.refundId, adminId: admin.id, action: input.action, notes: input.notes, waiveFee: input.waiveFee });
      return ok({ refund: result });
    }
    await resolveDispute({ disputeId: input.disputeId, adminId: admin.id, outcome: input.outcome, notes: input.notes });
    return ok({ resolved: true });
  });
}

/** GET /api/admin/finance - queues for payouts, refunds, disputes. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(req.url);
    const view = url.searchParams.get("view") ?? "payouts";
    if (view === "refunds") {
      const refunds = await prisma.refundRequest.findMany({
        where: { status: { in: ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING", "FAILED"] } },
        orderBy: { createdAt: "asc" },
        include: { transaction: { select: { code: true, ticketType: true, ticketPrice: true, platformFee: true, buyerTotal: true, status: true } }, requester: { select: { name: true, email: true } }, refundTxns: true },
      });
      return ok({ refunds });
    }
    if (view === "disputes") {
      const disputes = await prisma.dispute.findMany({
        where: { status: { in: ["OPEN", "UNDER_REVIEW"] } },
        orderBy: { createdAt: "asc" },
        include: { transaction: { select: { code: true, ticketType: true, status: true, ticketPrice: true } }, raiser: { select: { name: true, email: true } }, messages: { orderBy: { createdAt: "asc" } } },
      });
      return ok({ disputes });
    }
    const payouts = await prisma.sellerPayout.findMany({
      where: { status: { in: ["PENDING", "ELIGIBLE", "PROCESSING", "ON_HOLD", "FAILED"] } },
      orderBy: { createdAt: "asc" },
      include: { transaction: { select: { code: true, status: true, ticketPrice: true } }, seller: { select: { name: true, email: true } } },
    });
    return ok({ payouts });
  });
}

export const dynamic = "force-dynamic";
