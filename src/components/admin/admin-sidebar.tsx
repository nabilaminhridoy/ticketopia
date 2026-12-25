"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Users, IdCard, ScanSearch, Building2, ListChecks,
  ArrowLeftRight, RotateCcw, Banknote, Scale, Bell, ScrollText, Settings, FlaskConical, LogOut,
} from "lucide-react";

const LINKS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/kyc", label: "KYC review", icon: IdCard },
  { href: "/admin/verification", label: "Ticket verification", icon: ScanSearch },
  { href: "/admin/providers", label: "Providers & authorization", icon: Building2 },
  { href: "/admin/listings", label: "Listing moderation", icon: ListChecks },
  { href: "/admin/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/admin/refunds", label: "Refunds", icon: RotateCcw },
  { href: "/admin/payouts", label: "Payouts", icon: Banknote },
  { href: "/admin/disputes", label: "Disputes", icon: Scale },
  { href: "/admin/notifications", label: "Notifications & support", icon: Bell },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
  { href: "/admin/settings", label: "System settings", icon: Settings },
  { href: "/admin/research", label: "Research Lab", icon: FlaskConical },
];

export function AdminSidebar({ userName, role }: { userName: string; role: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-navy-950 lg:block">
      <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col p-3">
        <div className="mb-3 rounded-xl2 bg-white/5 px-4 py-3">
          <p className="text-[11px] text-slate-400">{role === "SUPER_ADMIN" ? "Super admin" : "Admin"}</p>
          <p className="truncate text-sm font-semibold text-white">{userName}</p>
        </div>
        <nav className="tp-scrollbar flex-1 space-y-0.5 overflow-y-auto" aria-label="Admin navigation">
          {LINKS.map((l) => {
            const active = pathname === l.href || (l.href !== "/admin" && pathname.startsWith(`${l.href}/`));
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                  active ? "bg-brand-600 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
                )}
              >
                <l.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{l.label}</span>
              </Link>
            );
          })}
        </nav>
        <button onClick={logout} className="mt-2 flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-300 hover:bg-white/5">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </aside>
  );
}
