import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { bdt, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Alert, Badge } from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/client";
import { KycForm } from "@/components/dashboard/kyc-form";
import Link from "next/link";
import { ShieldCheck, PackagePlus, ListPlus, Banknote } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller" };

export default async function SellerHubPage() {
  const user = await requireUser();
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { dateOfBirth: true } });
  const [profile, sales, listings, payouts, payoutsSum] = await Promise.all([
    prisma.sellerProfile.findUnique({ where: { userId: user.id } }),
    prisma.transaction.findMany({ where: { sellerId: user.id }, orderBy: { createdAt: "desc" }, take: 6, include: { listing: { select: { title: true } } } }),
    prisma.listing.count({ where: { sellerId: user.id, status: { in: ["ACTIVE", "PENDING_APPROVAL", "PAUSED"] } } }),
    prisma.sellerPayout.findMany({ where: { sellerId: user.id }, orderBy: { createdAt: "desc" }, take: 4 }),
    prisma.sellerPayout.aggregate({ where: { sellerId: user.id, status: "PAID" }, _sum: { amount: true } }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Seller</h1>
        <p className="mt-1 text-sm text-slate-500">Identity verification, ticket submission, listings and payouts.</p>
      </div>

      {!profile || profile.status === "NONE" || profile.status === "REJECTED" ? (
        <Alert tone="amber" title="Seller identity verification required">
          {profile?.status === "REJECTED"
            ? "Your previous submission was rejected. Review the notes and submit again with clearer documents."
            : "To sell on Ticketopia you must verify your identity with a government ID and a live selfie. This is reviewed by the trust team."}
        </Alert>
      ) : profile.status !== "APPROVED" ? (
        <Alert tone="blue" title="Verification under review">
          Your identity documents were submitted {profile.submittedAt ? timeAgo(profile.submittedAt) : ""} and are awaiting trust-team review. You will be notified when a decision is made.
        </Alert>
      ) : (
        <Alert tone="green" title="Seller verified">
          You can submit tickets, create listings and receive payouts.
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="KYC status" value={<StatusBadge status={profile?.status ?? "NONE"} />} tone="blue" icon={<ShieldCheck className="h-4 w-4" />} />
        <StatCard label="Active listings" value={listings} tone="cyan" icon={<ListPlus className="h-4 w-4" />} />
        <StatCard label="Recent sales" value={sales.length} tone="navy" icon={<PackagePlus className="h-4 w-4" />} />
        <StatCard label="Total paid out" value={bdt(payoutsSum._sum.amount?.toString() ?? "0")} tone="green" icon={<Banknote className="h-4 w-4" />} />
      </div>

      {(!profile || profile.status === "NONE" || profile.status === "REJECTED") && (
        <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
          <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Submit identity verification</h2>
          <div className="px-5 py-4">
            <KycForm name={user.name} dateOfBirth={account?.dateOfBirth?.toISOString().slice(0, 10) ?? null} rejected={profile?.status === "REJECTED"} />
          </div>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Recent sales</h2>
          <Link href="/user/dashboard/seller/listings" className="text-xs font-semibold text-brand-600 hover:underline">My listings</Link>
        </div>
        {sales.length === 0 ? (
          <EmptyState title="No sales yet" description="After your KYC is approved, submit a ticket and create your first listing." />
        ) : (
          <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-surface shadow-card">
            {sales.map((t) => (
              <Link key={t.id} href={`/user/dashboard/purchases/${t.id}`} className="flex items-center justify-between border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{t.listing.title}</p>
                  <p className="text-xs text-slate-400">{t.code} · {timeAgo(t.createdAt)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-sm font-semibold text-ink">{bdt(t.ticketPrice)}</span>
                  <StatusBadge status={t.status} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {payouts.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-ink">Recent payouts</h2>
          <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-surface shadow-card">
            {payouts.map((p) => (
              <div key={p.id} className="flex items-center justify-between border-b border-slate-100 px-4 py-3 last:border-0">
                <div>
                  <p className="text-sm font-medium text-ink">{p.code} · {bdt(p.amount)}</p>
                  <p className="text-xs text-slate-400">{p.method} · {timeAgo(p.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {p.mode === "SIMULATED" && <Badge tone="purple">simulated</Badge>}
                  <StatusBadge status={p.status} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
