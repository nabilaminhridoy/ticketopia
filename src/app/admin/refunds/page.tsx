import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { bdt, formatDateTime } from "@/lib/utils";
import { StatusBadge, EmptyState, Badge } from "@/components/ui/primitives";
import { FinanceActions } from "@/components/admin/finance-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Refund Management" };

export default async function AdminRefundsPage() {
  await requireAdmin();
  const refunds = await prisma.refundRequest.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      transaction: { select: { code: true, ticketType: true, ticketPrice: true, platformFee: true, buyerTotal: true, status: true, buyer: { select: { name: true, email: true } } } },
      requester: { select: { name: true, email: true } },
      refundTxns: true,
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Refund management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Approval → processing → processed. Refunds execute through the original payment route with idempotency keys;
          duplicate execution is blocked. Platform fee is ordinarily non-refundable (waive explicitly for
          platform-caused failures).
        </p>
      </div>

      {refunds.length === 0 ? (
        <EmptyState title="No refund requests" description="Buyer refund requests appear here for review." />
      ) : (
        <div className="space-y-4">
          {refunds.map((r) => (
            <div key={r.id} className="rounded-xl2 border border-slate-200 bg-white shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <p className="text-sm font-bold text-navy-900">{r.code} · {r.problemCategory.replaceAll("_", " ").toLowerCase()}</p>
                  <p className="text-xs text-slate-400">
                    {r.transaction.code} ({r.transaction.ticketType === "HARDCOPY" ? "hardcopy" : "e-ticket"}) · requester {r.requester.name} · raised {formatDateTime(r.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {r.refundTxns.length > 0 && <Badge tone="purple">{r.refundTxns.length} refund txn</Badge>}
                  <StatusBadge status={r.status} />
                </div>
              </div>
              <div className="px-5 py-3.5 text-sm">
                <p className="text-slate-600">{r.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  <span>ticket price <strong className="text-navy-900">{bdt(r.transaction.ticketPrice)}</strong></span>
                  <span>fee <strong className="text-navy-900">{bdt(r.transaction.platformFee)}</strong></span>
                  <span>txn status <StatusBadge status={r.transaction.status} /></span>
                  {r.refundTxns.map((rt) => (
                    <span key={rt.id} className="text-slate-500">refund via {rt.gateway}: <StatusBadge status={rt.status} /> {bdt(rt.amount)} · idem {rt.idempotencyKey.slice(-8)}</span>
                  ))}
                  <FinanceActions
                    refund={{ refundId: r.id, status: r.status }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
