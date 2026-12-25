import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { bdt, formatDate, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Badge } from "@/components/ui/primitives";
import { ModerationActions } from "@/components/admin/moderation-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Listing Moderation" };

export default async function AdminListingsPage() {
  await requireAdmin();
  const [pending, all] = await Promise.all([
    prisma.listing.findMany({
      where: { status: "PENDING_APPROVAL" },
      orderBy: { createdAt: "asc" },
      include: { ticket: { include: { eligibility: true, provider: { select: { name: true } } } }, seller: { select: { name: true, email: true } } },
    }),
    prisma.listing.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
      include: { ticket: { select: { ticketType: true, eventDate: true } }, seller: { select: { name: true } } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Listing moderation</h1>
        <p className="mt-1 text-sm text-slate-500">
          Approval re-verifies eligibility, price verification and the price policy server-side — approvals cannot bypass
          the policy engine.
        </p>
      </div>

      {pending.length === 0 ? (
        <EmptyState title="Moderation queue is clear" description="New listings pending approval appear here." />
      ) : (
        <div className="space-y-4">
          {pending.map((l) => (
            <div key={l.id} className="rounded-xl2 border border-slate-200 bg-white shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <p className="text-sm font-bold text-navy-900">{l.title}</p>
                  <p className="text-xs text-slate-400">
                    {l.code} · {l.ticket.provider.name} · seller {l.seller.name} · {l.categoryKey} · submitted {timeAgo(l.createdAt)}
                  </p>
                </div>
                <StatusBadge status={l.status} />
              </div>
              <div className="flex flex-wrap items-center gap-4 px-5 py-3.5 text-xs">
                <span>resale <strong className="text-navy-900">{bdt(l.resalePrice)}</strong></span>
                <span>official <strong className="text-navy-900">{bdt(l.officialPrice)}</strong></span>
                <Badge tone={l.priceVerificationStatus === "VERIFIED" ? "green" : "amber"}>price {l.priceVerificationStatus.toLowerCase()}</Badge>
                <Badge tone={l.ticket.eligibility?.overall === "ELIGIBLE" ? "green" : "red"}>eligibility {l.ticket.eligibility?.overall ?? "—"}</Badge>
                <span className="text-slate-400">ref {l.officialPriceRef ?? "—"} · verified {l.officialPriceVerifiedAt ? formatDate(l.officialPriceVerifiedAt) : "—"}</span>
                <ModerationActions listingId={l.id} />
              </div>
            </div>
          ))}
        </div>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-navy-900">All listings</h2>
        <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
          <div className="tp-scrollbar overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Seller</th>
                  <th className="px-4 py-3 font-semibold">Resale / official</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {all.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono text-xs">{l.code}</td>
                    <td className="max-w-[200px] truncate px-4 py-3 font-medium text-navy-900">{l.title}</td>
                    <td className="px-4 py-3 text-xs">{l.seller.name}</td>
                    <td className="px-4 py-3 text-xs">{bdt(l.resalePrice)} / {bdt(l.officialPrice)}</td>
                    <td className="px-4 py-3 text-xs">{l.ticket.ticketType === "HARDCOPY" ? "Hardcopy" : "E-ticket"}</td>
                    <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-400">{formatDate(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
