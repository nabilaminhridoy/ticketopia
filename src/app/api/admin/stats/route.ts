import { prisma } from "@/lib/db";
import { handle, ok } from "@/server/api";
import { requireAdmin } from "@/server/auth";

/** GET /api/admin/stats — dashboard statistics computed from live data. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const [users, buyers, sellers, pendingKyc, pendingVerification, pendingListings, activeTxns, disputes, refunds, payoutsOnHold, revenueAgg, providers, contactNew] = await Promise.all([
      prisma.user.count(),
      prisma.transaction.findMany({ select: { buyerId: true }, distinct: ["buyerId"] }),
      prisma.sellerProfile.count({ where: { status: "APPROVED" } }),
      prisma.identityVerification.count({ where: { status: "PENDING" } }),
      prisma.ticket.count({ where: { status: { in: ["PENDING_VERIFICATION", "REQUIRES_REVIEW"] } } }),
      prisma.listing.count({ where: { status: "PENDING_APPROVAL" } }),
      prisma.transaction.count({ where: { status: { in: ["AWAITING_PAYMENT", "PAYMENT_CONFIRMED", "FULFILLMENT_PENDING", "FULFILLMENT_PROCESSING", "FULFILLED", "AWAITING_COMPLETION", "GRACE_PERIOD"] } } }),
      prisma.dispute.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
      prisma.refundRequest.count({ where: { status: { in: ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING"] } } }),
      prisma.sellerPayout.count({ where: { status: { in: ["PENDING", "ELIGIBLE", "ON_HOLD"] } } }),
      prisma.ledgerEntry.aggregate({ where: { account: "PLATFORM_REVENUE", type: "PLATFORM_FEE" }, _sum: { credit: true } }),
      prisma.provider.findMany({ select: { code: true, name: true, healthStatus: true, authorizations: { select: { status: true }, take: 1 } } }),
      prisma.contactMessage.count({ where: { status: "NEW" } }),
    ]);

    return ok({
      totalUsers: users,
      buyers: buyers.length,
      sellers,
      pendingKyc,
      pendingVerification,
      pendingListings,
      activeTransactions: activeTxns,
      openDisputes: disputes,
      activeRefunds: refunds,
      payoutsOnHold,
      platformRevenue: revenueAgg._sum.credit?.toString() ?? "0",
      providers: providers.map((p) => ({ code: p.code, name: p.name, health: p.healthStatus, auth: p.authorizations[0]?.status ?? "NONE" })),
      newContactMessages: contactNew,
    });
  });
}

export const dynamic = "force-dynamic";
