import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { bdt, formatDateTime } from "@/lib/utils";
import { StatusBadge, EmptyState, Alert } from "@/components/ui/primitives";
import { timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Refunds" };

export default async function RefundsPage() {
  const user = await requireUser();
  const refunds = await prisma.refundRequest.findMany({
    where: { requesterId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      transaction: { select: { code: true, ticketType: true, ticketPrice: true, platformFee: true, listing: { select: { title: true } } } },
      refundTxns: true,
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Refund requests</h1>
        <p className="mt-1 text-sm text-slate-500">
          Ordinary ticket-price refunds apply to eligible Online Copy transactions. Approval is not the same as a
          processed refund — the refund completes when the gateway settles back to the original payment route.
        </p>
      </div>

      <Alert tone="gray" title="Hardcopy transactions">
        For hardcopy purchases the ticket price is paid directly to the seller and never held by Ticketopia, so no
        ordinary platform ticket-price refund exists for that flow — use the dispute path on the transaction page.
      </Alert>

      {refunds.length === 0 ? (
        <EmptyState title="No refund requests" description="If a purchase goes wrong, request a refund from the transaction page." />
      ) : (
        <div className="space-y-4">
          {refunds.map((r) => (
            <div key={r.id} className="rounded-xl2 border border-slate-200 bg-white shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <p className="text-sm font-bold text-navy-900">{r.code} · {r.problemCategory.replaceAll("_", " ").toLowerCase()}</p>
                  <p className="text-xs text-slate-400">{r.transaction.code} · {r.transaction.listing.title} · {timeAgo(r.createdAt)}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>
              <div className="px-5 py-3.5 text-sm">
                <p className="text-slate-600">{r.description}</p>
                <div className="mt-2 grid gap-2 text-xs text-slate-500 sm:grid-cols-3">
                  <span>Ticket price: <strong className="text-navy-900">{bdt(r.transaction.ticketPrice)}</strong></span>
                  <span>Platform fee (ordinarily non-refundable): <strong className="text-navy-900">{bdt(r.transaction.platformFee)}</strong></span>
                  <span>Incident: {formatDateTime(r.incidentAt)}</span>
                </div>
                {r.reviewNotes && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Review note: {r.reviewNotes}</p>}
                {r.refundTxns.map((rt) => (
                  <p key={rt.id} className="mt-2 text-xs text-slate-500">
                    Gateway refund {rt.gatewayRef ?? "—"} · {rt.status} · {bdt(rt.amount)} via {rt.gateway} ({rt.mode})
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
