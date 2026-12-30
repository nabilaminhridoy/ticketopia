import { SiteHeader } from "@/components/market/site-header";
import { SiteFooter } from "@/components/market/site-footer";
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
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <DashboardSidebar userName={user.name} unread={unread} />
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
          Your seller identity verification is under review - selling unlocks once approved.
        </div>
      )}
      <SiteFooter />
    </div>
  );
}
