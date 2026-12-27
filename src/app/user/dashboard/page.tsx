import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { bdt, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Alert } from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/client";
import { ShoppingBag, PackagePlus, Bell, Banknote } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  const [purchases, sales, unread, sellerProfile, payouts] = await Promise.all([
    prisma.transaction.findMany({ where: { buyerId: user.id }, orderBy: { createdAt: "desc" }, take: 5, include: { listing: { select: { title: true } } } }),
    prisma.transaction.findMany({ where: { sellerId: user.id }, orderBy: { createdAt: "desc" }, take: 5, include: { listing: { select: { title: true } } } }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.sellerProfile.findUnique({ where: { userId: user.id } }),
    prisma.sellerPayout.findMany({ where: { sellerId: user.id, status: { in: ["ELIGIBLE", "PROCESSING", "PAID"] } }, orderBy: { createdAt: "desc" }, take: 4 }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Welcome back, {user.name.split(" ")[0]}</h1>
        <p className="mt-1 text-sm text-slate-500">Your purchases, sales and account status at a glance.</p>
      </div>

      {!user.emailVerifiedAt && (
        <Alert tone="amber" title="Verify your email to buy tickets">
          Open your inbox for the 6-digit code (or re-send it from Profile & security → email verification).
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Purchases" value={purchases.length} tone="blue" icon={<ShoppingBag className="h-4 w-4" />} hint="Recent activity below" />
        <StatCard label="Sales" value={sales.length} tone="cyan" icon={<PackagePlus className="h-4 w-4" />} hint={sellerProfile?.status === "APPROVED" ? "Seller hub active" : "Seller verification required"} />
        <StatCard label="Unread notifications" value={unread} tone="amber" icon={<Bell className="h-4 w-4" />} />
        <StatCard label="Eligible payouts" value={payouts.filter((p) => p.status === "ELIGIBLE").length} tone="green" icon={<Banknote className="h-4 w-4" />} hint={payouts.find((p) => p.status === "PAID") ? "Recent payout paid" : "Complete a sale to receive payouts"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Recent purchases</h2>
            <Link href="/user/dashboard/purchases" className="text-xs font-semibold text-brand-600 hover:underline">View all</Link>
          </div>
          {purchases.length === 0 ? (
            <EmptyState title="No purchases yet" description="Browse verified listings and buy with confidence." action={<Link href="/browse-tickets" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Browse tickets</Link>} />
          ) : (
            <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-surface shadow-card">
              {purchases.map((t) => (
                <Link key={t.id} href={`/user/dashboard/purchases/${t.id}`} className="flex items-center justify-between border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{t.listing.title}</p>
                    <p className="text-xs text-slate-400">{t.code} · {timeAgo(t.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-semibold text-ink">{bdt(t.buyerTotal)}</span>
                    <StatusBadge status={t.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Recent sales</h2>
            <Link href="/user/dashboard/seller" className="text-xs font-semibold text-brand-600 hover:underline">Seller hub</Link>
          </div>
          {sales.length === 0 ? (
            <EmptyState
              title="No sales yet"
              description={sellerProfile?.status === "APPROVED" ? "Submit a ticket to create your first listing." : "Complete seller verification to start selling."}
              action={<Link href="/user/dashboard/seller/tickets" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Sell a ticket</Link>}
            />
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
      </div>
    </div>
  );
}
