import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { bdt, formatDateTime } from "@/lib/utils";
import { StatusBadge, EmptyState, Badge } from "@/components/ui/primitives";
import { DisputeActions } from "@/components/admin/dispute-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dispute Management" };

export default async function AdminDisputesPage() {
  await requireAdmin();
  const [open, resolved] = await Promise.all([
    prisma.dispute.findMany({
      where: { status: { in: ["OPEN", "UNDER_REVIEW"] } },
      orderBy: { createdAt: "asc" },
      include: {
        transaction: { select: { code: true, ticketType: true, status: true, ticketPrice: true, buyer: { select: { name: true } }, seller: { select: { name: true } } } },
        raiser: { select: { name: true, email: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
    }),
    prisma.dispute.findMany({
      where: { status: { in: ["RESOLVED_BUYER", "RESOLVED_SELLER", "REJECTED", "CANCELLED"] } },
      orderBy: { resolvedAt: "desc" },
      take: 20,
      include: { transaction: { select: { code: true } }, raiser: { select: { name: true } } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Dispute management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Open disputes hold seller payouts immediately. Resolutions: buyer (refund path), seller (completion path) or
          rejected (grace resumes).
        </p>
      </div>

      {open.length === 0 ? (
        <EmptyState title="No open disputes" description="Disputes raised by buyers or sellers appear here." />
      ) : (
        <div className="space-y-4">
          {open.map((d) => (
            <div key={d.id} className="rounded-xl2 border border-slate-200 bg-white shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <p className="text-sm font-bold text-navy-900">{d.code} · {d.category.replaceAll("_", " ").toLowerCase()}</p>
                  <p className="text-xs text-slate-400">
                    {d.transaction.code} ({bdt(d.transaction.ticketPrice)}) · buyer {d.transaction.buyer.name} · seller {d.transaction.seller.name} · raised by {d.raiser.name} · {formatDateTime(d.createdAt)}
                  </p>
                </div>
                <StatusBadge status={d.status} />
              </div>
              <div className="space-y-2 px-5 py-4">
                {d.messages.map((m) => (
                  <div key={m.id} className={`rounded-lg px-3.5 py-2.5 text-sm ${m.author === "ADMIN" ? "bg-brand-50 text-brand-800" : "bg-slate-50 text-slate-700"}`}>
                    <span className="text-[10px] font-bold uppercase text-slate-400">{m.author}</span>
                    <p className="mt-0.5">{m.message}</p>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {d.transaction.status && <Badge tone="gray">txn: {d.transaction.status.toLowerCase()}</Badge>}
                  <DisputeActions disputeId={d.id} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-navy-900">Resolved disputes</h2>
        <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Transaction</th>
                <th className="px-4 py-3 font-semibold">Raised by</th>
                <th className="px-4 py-3 font-semibold">Outcome</th>
                <th className="px-4 py-3 font-semibold">Resolved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {resolved.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-mono text-xs">{d.code}</td>
                  <td className="px-4 py-3 text-xs">{d.transaction.code}</td>
                  <td className="px-4 py-3 text-xs">{d.raiser.name}</td>
                  <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                  <td className="px-4 py-3 text-xs text-slate-400">{d.resolvedAt ? formatDateTime(d.resolvedAt) : "—"}</td>
                </tr>
              ))}
              {resolved.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">No resolved disputes yet</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
