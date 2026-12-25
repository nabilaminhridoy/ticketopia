import { prisma } from "@/lib/db";
import { bdt, timeAgo } from "@/lib/utils";
import { StatCard } from "@/components/ui/client";
import { StatusBadge, Alert, Badge } from "@/components/ui/primitives";
import Link from "next/link";
import {
  Users, IdCard, ScanSearch, ListChecks, ArrowLeftRight, Scale,
  RotateCcw, Banknote, TrendingUp, Building2, Bell, ShieldAlert,
} from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin Dashboard" };

export default async function AdminDashboardPage() {
  const [
    totalUsers, buyers, sellers, pendingKyc, pendingVerification, pendingListings,
    activeTxns, openDisputes, activeRefunds, payoutsQueue, revenue, providers,
    newContacts, notificationsSent, fraudAlerts, recentEvents,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.transaction.findMany({ select: { buyerId: true }, distinct: ["buyerId"] }),
    prisma.sellerProfile.count({ where: { status: "APPROVED" } }),
    prisma.identityVerification.count({ where: { status: "PENDING" } }),
    prisma.ticket.count({ where: { status: { in: ["PENDING_VERIFICATION", "REQUIRES_REVIEW"] } } }),
    prisma.listing.count({ where: { status: "PENDING_APPROVAL" } }),
    prisma.transaction.count({ where: { status: { in: ["AWAITING_PAYMENT", "PAYMENT_CONFIRMED", "FULFILLMENT_PENDING", "FULFILLMENT_PROCESSING", "FULFILLED", "AWAITING_COMPLETION", "GRACE_PERIOD"] } } }),
    prisma.dispute.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
    prisma.refundRequest.count({ where: { status: { in: ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING"] } } }),
    prisma.sellerPayout.count({ where: { status: { in: ["PENDING", "ELIGIBLE", "ON_HOLD", "PROCESSING"] } } }),
    prisma.ledgerEntry.aggregate({ where: { account: "PLATFORM_REVENUE", type: "PLATFORM_FEE" }, _sum: { credit: true } }),
    prisma.provider.findMany({ select: { code: true, name: true, healthStatus: true, authorizations: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true } } } }),
    prisma.contactMessage.count({ where: { status: "NEW" } }),
    prisma.notificationDeliveryLog.count(),
    prisma.fraudAssessment.count({ where: { level: { in: ["HIGH", "CRITICAL"] } } }),
    prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Admin dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">All statistics are computed live from the database — no static numbers.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={totalUsers} tone="navy" icon={<Users className="h-4 w-4" />} hint={`${buyers.length} buyers · ${sellers} approved sellers`} />
        <StatCard label="Pending KYC" value={pendingKyc} tone="amber" icon={<IdCard className="h-4 w-4" />} hint={<Link href="/admin/kyc" className="underline">Review queue</Link>} />
        <StatCard label="Pending verification" value={pendingVerification} tone="blue" icon={<ScanSearch className="h-4 w-4" />} hint={<Link href="/admin/verification" className="underline">Manual review</Link>} />
        <StatCard label="Pending listings" value={pendingListings} tone="cyan" icon={<ListChecks className="h-4 w-4" />} hint={<Link href="/admin/listings" className="underline">Moderate</Link>} />
        <StatCard label="Active transactions" value={activeTxns} tone="green" icon={<ArrowLeftRight className="h-4 w-4" />} />
        <StatCard label="Open disputes" value={openDisputes} tone="red" icon={<Scale className="h-4 w-4" />} />
        <StatCard label="Active refunds" value={activeRefunds} tone="amber" icon={<RotateCcw className="h-4 w-4" />} />
        <StatCard label="Payouts in queue" value={payoutsQueue} tone="blue" icon={<Banknote className="h-4 w-4" />} />
        <StatCard label="Platform revenue" value={bdt(revenue._sum.credit?.toString() ?? "0")} tone="green" icon={<TrendingUp className="h-4 w-4" />} hint="Platform fees collected" />
        <StatCard label="Fraud alerts" value={fraudAlerts} tone="red" icon={<ShieldAlert className="h-4 w-4" />} hint="HIGH/CRITICAL risk assessments" />
        <StatCard label="Notifications sent" value={notificationsSent} tone="cyan" icon={<Bell className="h-4 w-4" />} hint="All channels incl. simulated" />
        <StatCard label="New support messages" value={newContacts} tone="navy" icon={<Bell className="h-4 w-4" />} hint={<Link href="/admin/notifications" className="underline">Support inbox</Link>} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
          <h2 className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">
            <Building2 className="h-4 w-4 text-brand-600" /> Provider authorization status
          </h2>
          <div className="divide-y divide-slate-100">
            {providers.map((p) => (
              <div key={p.code} className="flex items-center justify-between px-5 py-2.5">
                <div>
                  <p className="text-sm font-medium text-navy-900">{p.name}</p>
                  <p className="text-xs text-slate-400">{p.code} · health {p.healthStatus}</p>
                </div>
                <div className="flex items-center gap-2">
                  {p.authorizations[0] ? <StatusBadge status={p.authorizations[0].status} /> : <Badge tone="gray">NONE</Badge>}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-100 px-5 py-2.5">
            <Link href="/admin/providers" className="text-xs font-semibold text-brand-600 hover:underline">Manage authorizations, evidence & policies →</Link>
          </div>
        </section>

        <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
          <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Recent audit events</h2>
          <div className="divide-y divide-slate-100">
            {recentEvents.map((e) => (
              <div key={e.id} className="flex items-center justify-between px-5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-navy-900">{e.action.replaceAll("_", " ")}</p>
                  <p className="text-xs text-slate-400">{e.entityType ?? "system"} · {e.actorRole ?? e.actorId ?? "system"}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-400">{timeAgo(e.createdAt)}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-100 px-5 py-2.5">
            <Link href="/admin/audit" className="text-xs font-semibold text-brand-600 hover:underline">Full audit log →</Link>
          </div>
        </section>
      </div>

      <Alert tone="gray" title="Research Lab">
        Evaluate the two-level authorization model against baseline methods (B1 identifier-only, B2 capability-based,
        B3 proposed) with synthetic scenarios. <Link href="/admin/research" className="font-semibold underline">Open Research Lab</Link>
      </Alert>
    </div>
  );
}
