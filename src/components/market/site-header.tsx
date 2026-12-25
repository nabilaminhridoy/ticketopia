import Link from "next/link";
import { getSessionUser } from "@/server/auth";
import { prisma } from "@/lib/db";
import { Ticket, Bell, LayoutDashboard, LogIn, UserRound } from "lucide-react";
import { MobileNav } from "./mobile-nav";

export const NAV_LINKS = [
  { href: "/tickets", label: "Browse Tickets" },
  { href: "/sell", label: "Sell" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/verification", label: "Verification" },
  { href: "/safety", label: "Safety" },
  { href: "/pricing", label: "Pricing" },
];

export async function SiteHeader() {
  const user = await getSessionUser();
  const unread = user ? await prisma.notification.count({ where: { userId: user.id, readAt: null } }) : 0;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-900/95 backdrop-blur supports-[backdrop-filter]:bg-navy-900/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 shadow-[0_2px_10px_rgba(23,91,234,0.5)]">
              <Ticket className="h-5 w-5 text-white" />
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              Ticket<span className="text-cyanx-500">opia</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {NAV_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                href="/dashboard/notifications"
                className="relative hidden rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white sm:block"
                aria-label={`Notifications (${unread} unread)`}
              >
                <Bell className="h-5 w-5" />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyanx-500 px-1 text-[10px] font-bold text-navy-900">{unread}</span>}
              </Link>
              <Link href="/dashboard" className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-white sm:flex">
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              {(user.role === "ADMIN" || user.role === "SUPER_ADMIN") && (
                <Link href="/admin" className="hidden rounded-lg bg-white/10 px-3 py-2 text-sm font-medium text-cyanx-500 hover:bg-white/15 sm:block">
                  Admin
                </Link>
              )}
              <MobileNav userName={user.name} />
            </>
          ) : (
            <>
              <Link href="/login" className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-white">
                <LogIn className="h-4 w-4" /> Log in
              </Link>
              <Link href="/register" className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700">
                <UserRound className="h-4 w-4" /> Sign up
              </Link>
              <MobileNav userName={null} />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
