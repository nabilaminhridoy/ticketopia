import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth";
import { prisma } from "@/lib/db";
import { DashboardSidebar } from "@/components/dashboard/sidebar";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/user/login?next=/user/dashboard");
  const [unread, sellerProfile] = await Promise.all([
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.sellerProfile.findUnique({ where: { userId: user.id } }),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <div className="border-b border-slate-200 bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <a href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4.5 w-5 h-5 text-ink"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M13 5v2M13 17v2M13 11v2" /></svg>
            </span>
            <span className="font-bold tracking-tight text-ink">Ticket<span className="text-accent-500">opia</span></span>
          </a>
          <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-accent-500">Dashboard</span>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <DashboardSidebar userName={user.name} isAdmin={user.role === "ADMIN" || user.role === "SUPER_ADMIN"} unread={unread} />
        <div className="min-w-0 flex-1 border-l border-slate-100 lg:border-l-0">
          {/* mobile nav strip */}
          <div className="tp-scrollbar flex gap-2 overflow-x-auto border-b border-slate-200 bg-surface px-4 py-2.5 lg:hidden">
            {[
              ["/user/dashboard", "Overview"], ["/user/dashboard/purchases", "Purchases"],
              ["/user/dashboard/seller/tickets", "Tickets"], ["/user/dashboard/seller/listings", "Listings"],
              ["/user/dashboard/seller/payouts", "Payouts"], ["/user/dashboard/refunds", "Refunds"],
              ["/user/dashboard/notifications", "Notifications"], ["/user/dashboard/profile", "Profile"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="whitespace-nowrap rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                {label}
              </a>
            ))}
          </div>
          <main className="px-4 py-6 sm:px-6">{children}</main>
        </div>
      </div>
      {sellerProfile?.status === "SUBMITTED" && (
        <div className="sticky bottom-0 border-t border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-800">
          Your seller identity verification is under review — selling unlocks once approved.
        </div>
      )}
    </div>
  );
}
