import { SiteHeader } from "@/components/market/site-header";
import { SiteFooter } from "@/components/market/site-footer";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect(`${process.env.APP_URL ?? "http://localhost:3000"}/user/dashboard`);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        <AdminSidebar userName={user.name} role={user.role} />
        <div className="min-w-0 flex-1">
          <div className="tp-scrollbar flex gap-2 overflow-x-auto border-b border-slate-200 bg-surface px-4 py-2.5 lg:hidden">
            {[
              ["/dashboard", "Dashboard"], ["/users", "Users"], ["/kyc", "KYC"],
              ["/verification", "Verification"], ["/providers", "Providers"],
              ["/listings", "Listings"], ["/transactions", "Transactions"],
              ["/refunds", "Refunds"], ["/payouts", "Payouts"], ["/disputes", "Disputes"],
              ["/audit", "Audit"], ["/research", "Research"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="whitespace-nowrap rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                {label}
              </a>
            ))}
          </div>
          <main className="px-4 py-6 sm:px-6">{children}</main>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
