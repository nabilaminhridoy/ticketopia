"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, ShoppingBag, PackagePlus, ListPlus, Banknote,
  Bell, UserRound, LogOut, ShieldCheck, RotateCcw, Ticket,
} from "lucide-react";

const LINKS = [
  { href: "/user/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/user/dashboard/purchases", label: "My purchases", icon: ShoppingBag },
  { href: "/user/dashboard/seller", label: "Seller hub", icon: PackagePlus },
  { href: "/user/dashboard/seller/tickets", label: "My tickets", icon: Ticket },
  { href: "/user/dashboard/seller/listings", label: "My listings", icon: ListPlus },
  { href: "/user/dashboard/seller/payouts", label: "Payouts", icon: Banknote },
  { href: "/user/dashboard/refunds", label: "Refunds", icon: RotateCcw },
  { href: "/user/dashboard/notifications", label: "Notifications", icon: Bell },
  { href: "/user/dashboard/profile", label: "Profile & security", icon: UserRound },
];

export function DashboardSidebar({ userName, isAdmin, unread }: { userName: string; isAdmin: boolean; unread: number }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-surface lg:block">
      <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col p-4">
        <div className="mb-4 rounded-xl2 bg-surface px-4 py-3">
          <p className="text-xs text-slate-400">Signed in as</p>
          <p className="truncate text-sm font-semibold text-ink">{userName}</p>
        </div>
        <nav className="flex-1 space-y-1" aria-label="Dashboard navigation">
          {LINKS.map((l) => {
            const active = pathname === l.href || (l.href !== "/user/dashboard" && pathname.startsWith(`${l.href}/`));
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"
                )}
              >
                <l.icon className="h-4 w-4" />
                {l.label}
                {l.href === "/user/dashboard/notifications" && unread > 0 && (
                  <span className="ml-auto rounded-full bg-accent-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{unread}</span>
                )}
              </Link>
            );
          })}
          {isAdmin && (
            <Link href="/admin" className="flex items-center gap-2.5 rounded-lg bg-surface px-3 py-2 text-sm font-medium text-accent-500">
              <ShieldCheck className="h-4 w-4" /> Admin panel
            </Link>
          )}
        </nav>
        <button onClick={logout} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-500 hover:bg-red-50">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </aside>
  );
}
