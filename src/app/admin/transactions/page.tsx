import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { bdt, formatDateTime } from "@/lib/utils";
import { StatusBadge, Badge } from "@/components/ui/primitives";
import { ActionButton } from "@/components/dashboard/action-button";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transactions" };

export default async function AdminTransactionsPage() {
  await requireAdmin();
  const txns = await prisma.transaction.findMany({
    orderBy: { createdAt: "desc" },
    take: 60,
    include: {
      listing: { select: { title: true } },
      buyer: { select: { name: true, email: true } },
      seller: { select: { name: true, email: true } },
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
      disputes: { where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } },
      completion: true,
    },
  });
  const events = await prisma.transactionEvent.findMany({ orderBy: { createdAt: "desc" }, take: 20, include: { transaction: { select: { code: true } } } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Transaction management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Every state transition is validated against the formal state machine and journalled. Admin cancellations are audited.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
        <div className="tp-scrollbar overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Listing</th>
                <th className="px-4 py-3 font-semibold">Buyer → Seller</th>
                <th className="px-4 py-3 font-semibold">Flow</th>
                <th className="px-4 py-3 font-semibold">Amounts</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Grace ends</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {txns.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono text-xs">{t.code}</td>
                  <td className="max-w-[160px] truncate px-4 py-3 text-xs font-medium text-navy-900">{t.listing.title}</td>
                  <td className="px-4 py-3 text-xs">{t.buyer.name} → {t.seller.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone={t.ticketType === "HARDCOPY" ? "gray" : "green"}>{t.ticketType === "HARDCOPY" ? "fee-only" : "full online"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    price {bdt(t.ticketPrice)} · fee {bdt(t.platformFee)}<br />
                    <span className="text-slate-400">total {bdt(t.buyerTotal)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={t.status} />
                    {t.disputes.length > 0 && <Badge tone="red" className="ml-1.5">disputed</Badge>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">{t.graceEndsAt ? formatDateTime(t.graceEndsAt) : "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5">
                      <Link href={`/dashboard/purchases/${t.id}`} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50">
                        View
                      </Link>
                      {!["CANCELLED", "COMPLETED"].includes(t.status) && (
                        <ActionButton
                          endpoint={`/api/transactions/${t.id}/action`}
                          body={{ action: "CANCEL", reason: "cancelled_by_admin" }}
                          size="sm"
                          variant="ghost"
                          confirmText={`Cancel transaction ${t.code}? The listing returns to ACTIVE.`}
                          successMessage="Transaction cancelled"
                        >
                          Cancel
                        </ActionButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Recent state transitions</h2>
        <div className="divide-y divide-slate-100">
          {events.map((e) => (
            <div key={e.id} className="flex items-center justify-between px-5 py-2.5 text-xs">
              <div>
                <span className="font-mono text-slate-500">{e.transaction.code}</span>
                <span className="ml-2 font-medium text-navy-900">{e.fromStatus ?? "∅"} → {e.toStatus}</span>
                {e.reason && <span className="ml-2 text-slate-400">({e.reason})</span>}
              </div>
              <span className="text-slate-400">{e.actor} · {formatDateTime(e.createdAt)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
