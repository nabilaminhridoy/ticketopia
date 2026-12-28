import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";

/** GET /api/checkout/mock/info?payment=... - payment info for the mock checkout page (buyer only). */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    const paymentId = url.searchParams.get("payment");
    if (!paymentId) throw new BusinessError("Missing payment reference");
    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { transaction: { include: { buyer: { select: { email: true } } } } } });
    if (!payment) throw new BusinessError("Payment not found", { status: 404 });
    if (payment.transaction.buyerId !== user.id) throw new BusinessError("Not authorized", { status: 403 });
    if (!["INITIATED", "PENDING"].includes(payment.status)) throw new BusinessError("Payment already finalized");
    return ok({
      paymentId: payment.id,
      amount: payment.amount.toString(),
      kind: payment.kind,
      txnCode: payment.transaction.code,
      buyerEmail: payment.transaction.buyer.email,
    });
  });
}

export const dynamic = "force-dynamic";
