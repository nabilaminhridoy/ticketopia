import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";
import { createPurchase } from "@/server/transactions";
import { prisma } from "@/lib/db";

const schema = z.object({ listingId: z.string(), gateway: z.enum(["BKASH", "SSLCOMMERZ"]).optional() });

/** POST /api/transactions - buyer initiates a purchase. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    if (!user.emailVerifiedAt) throw new BusinessError("Verify your email before purchasing", { status: 403 });
    const { listingId, gateway } = schema.parse(await req.json());
    const result = await createPurchase({ listingId, gateway, buyerId: user.id, ip: req.headers.get("x-forwarded-for") ?? undefined });
    return ok(result);
  });
}

/** GET /api/transactions - buyer or seller transaction list. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const txns = await prisma.transaction.findMany({
      where: { OR: [{ buyerId: user.id }, { sellerId: user.id }] },
      orderBy: { createdAt: "desc" },
      include: { listing: { select: { title: true, code: true } } },
      take: 100,
    });
    return ok({ transactions: txns });
  });
}

export const dynamic = "force-dynamic";
