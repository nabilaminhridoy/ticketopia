import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { bdt, formatDateTime } from "@/lib/utils";
import { StatusBadge, EmptyState, Alert, Badge } from "@/components/ui/primitives";
import { PayoutAccountForm } from "@/components/dashboard/payout-account-form";
import { StatCard } from "@/components/ui/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payouts" };

export default async function SellerPayoutsPage() {
  const user = await requireUser();
  const [accounts, payouts, totals] = await Promise.all([
    prisma.payoutAccount.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    prisma.sellerPayout.findMany({
      where: { sellerId: user.id },
      orderBy: { createdAt: "desc" },
      include: { transaction: { select: { code: true, status: true } } },
    }),
    prisma.sellerPayout.groupBy({ by: ["status"], where: { sellerId: user.id }, _sum: { amount: true }, _count: { _all: true } }),
  ]);
  const paid = totals.find((t) => t.status === "PAID");
  const pending = totals.filter((t) => ["PENDING", "ELIGIBLE", "PROCESSING", "ON_HOLD"].includes(t.status)).reduce((s, t) => s + Number(t._sum.amount ?? 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Seller payouts</h1>
        <p className="mt-1 text-sm text-slate-500">
          Payouts unlock after transaction completion rules pass and stay on hold during disputes. Disbursement uses a
          clearly labelled simulated payout provider until a real bKash/bank integration is approved.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total paid" value={bdt(paid?._sum.amount?.toString() ?? "0")} tone="green" hint={`${paid?._count._all ?? 0} completed payouts`} />
        <StatCard label="In pipeline" value={bdt(String(pending))} tone="amber" hint="Pending / eligible / processing / on hold" />
        <StatCard label="Verified accounts" value={accounts.filter((a) => a.status === "VERIFIED").length} tone="blue" hint="Required before disbursement" />
      </div>

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Payout accounts</h2>
        <div className="px-5 py-4">
          {accounts.length === 0 ? (
            <Alert tone="blue" title="Add a payout account">Add a verified bKash number or bank account to receive payouts.</Alert>
          ) : (
            <div className="divide-y divide-slate-100">
              {accounts.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium text-navy-900">
                      {a.method === "BKASH" ? "bKash" : `Bank · ${a.bankName ?? ""}`} {a.accountMasked}
                    </p>
                    <p className="text-xs text-slate-400">{a.holderName}{a.isDefault ? " · default" : ""}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </div>
          )}
          <div className="mt-4">
            <PayoutAccountForm />
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-navy-900">Payout history</h2>
        {payouts.length === 0 ? (
          <EmptyState title="No payouts yet" description="Complete a sale to start the payout pipeline." />
        ) : (
          <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
            <div className="tp-scrollbar overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Transaction</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Method</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payouts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-xs">{p.code}</td>
                      <td className="px-4 py-3 text-xs">
                        {p.transaction.code}
                        <StatusBadge status={p.transaction.status} className="ml-2" />
                      </td>
                      <td className="px-4 py-3 font-semibold">{bdt(p.amount)}</td>
                      <td className="px-4 py-3 text-xs">
                        {p.method}
                        {p.mode === "SIMULATED" && <Badge tone="purple" className="ml-1.5">simulated</Badge>}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                      <td className="px-4 py-3 text-xs text-slate-400">{formatDateTime(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
