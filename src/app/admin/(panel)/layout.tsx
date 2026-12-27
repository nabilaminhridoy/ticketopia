import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect(`${process.env.APP_URL ?? "http://localhost:3000"}/user/dashboard`);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <div className="border-b border-slate-200 bg-surface">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 sm:px-6">
          <a href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 text-ink"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M13 5v2M13 17v2M13 11v2" /></svg>
            </span>
            <span className="font-bold tracking-tight text-ink">Ticket<span className="text-accent-500">opia</span></span>
          </a>
          <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-accent-500">Admin panel</span>
          <div className="ml-auto"><ThemeToggle /></div>
        </div>
      </div>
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
    </div>
  );
}
