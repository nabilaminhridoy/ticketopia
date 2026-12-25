import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { bdt, formatDateTime } from "@/lib/utils";
import { StatusBadge, EmptyState, Badge } from "@/components/ui/primitives";
import { PayoutActions } from "@/components/admin/payout-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller Payouts" };

export default async function AdminPayoutsPage() {
  await requireAdmin();
  const payouts = await prisma.sellerPayout.findMany({
    orderBy: { createdAt: "desc" },
    take: 80,
    include: { transaction: { select: { code: true, status: true } }, seller: { select: { name: true, email: true } } },
  });
  const active = payouts.filter((p) => !["PAID", "CANCELLED"].includes(p.status));
  const history = payouts.filter((p) => ["PAID", "CANCELLED"].includes(p.status));
  const totals = await prisma.sellerPayout.aggregate({ where: { status: "PAID" }, _sum: { amount: true } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Seller payout management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Payouts require a COMPLETED transaction and no active dispute. Processing runs through a clearly labelled
          simulated provider; a real bKash/bank payout integration requires its own agreement.
        </p>
      </div>

      <div className="rounded-xl2 border border-slate-200 bg-white px-5 py-3 text-sm shadow-card">
        <span className="text-slate-500">Total disbursed: </span>
        <strong className="text-navy-900">{bdt(totals._sum.amount?.toString() ?? "0")}</strong>
        <span className="text-slate-400"> (all PAID payouts)</span>
      </div>

      {active.length === 0 ? (
        <EmptyState title="Payout queue is clear" description="Payouts enter the queue as transactions complete." />
      ) : (
        <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
          <div className="tp-scrollbar overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">Seller</th>
                  <th className="px-4 py-3 font-semibold">Transaction</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {active.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono text-xs">{p.code}</td>
                    <td className="px-4 py-3 text-xs">{p.seller.name}<span className="block text-slate-400">{p.seller.email}</span></td>
                    <td className="px-4 py-3 text-xs">
                      {p.transaction.code} <StatusBadge status={p.transaction.status} />
                    </td>
                    <td className="px-4 py-3 font-semibold">{bdt(p.amount)}</td>
                    <td className="px-4 py-3 text-xs">{p.method} {p.mode === "SIMULATED" && <Badge tone="purple">simulated</Badge>}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-400">{formatDateTime(p.createdAt)}</td>
                    <td className="px-4 py-3"><PayoutActions payoutId={p.id} status={p.status} code={p.code} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-navy-900">Payout history</h2>
        <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Seller</th>
                <th className="px-4 py-3 font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Processed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-xs">{p.code}</td>
                  <td className="px-4 py-3 text-xs">{p.seller.name}</td>
                  <td className="px-4 py-3 font-semibold">{bdt(p.amount)}</td>
                  <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                  <td className="px-4 py-3 text-xs text-slate-400">{p.processedAt ? formatDateTime(p.processedAt) : "—"}</td>
                </tr>
              ))}
              {history.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">No completed payouts yet</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
