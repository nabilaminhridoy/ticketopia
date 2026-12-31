import Link from "next/link";
import { getSessionUser } from "@/server/auth";
import { prisma } from "@/lib/db";
import { Ticket, Bell, LayoutDashboard, LogIn, UserRound } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { mainSite } from "@/server/site";
import { MobileNav } from "./mobile-nav";

export const NAV_LINKS = [
  { href: "/browse-tickets", label: "Buy Tickets" },
  { href: "/sell-tickets", label: "Sell Tickets" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/safety-and-trust", label: "Safety and Trust" },
  { href: "/help-center", label: "Help Center" },
];

export async function SiteHeader() {
  const user = await getSessionUser();
  const { admin, site } = await mainSite();
  const home = admin ? "/dashboard" : "/user/dashboard";
  const unread = user ? await prisma.notification.count({ where: { userId: user.id, readAt: null } }) : 0;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-canvas/75 sm:backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link href={site || "/"} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
              <Ticket className="h-5 w-5 text-white" />
            </span>
            <span className="text-lg font-bold tracking-tight text-ink">
              Ticket<span className="text-accent-500">opia</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 xl:flex" aria-label="Main navigation">
            {NAV_LINKS.map((l) => (
              <Link key={l.href} href={site + l.href} className="whitespace-nowrap rounded-full px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block"><ThemeToggle /></div>
          {user ? (
            <>
              <Link
                href={admin ? "/notifications" : "/user/dashboard/notifications"}
                className="relative hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-ink sm:block"
                aria-label={`Notifications (${unread} unread)`}
              >
                <Bell className="h-5 w-5" />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white">{unread}</span>}
              </Link>
              <Link href={home} className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-ink sm:flex">
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <MobileNav userName={user.name} site={site} admin={admin} />
            </>
          ) : (
            <>
              <Link href={`${site}/user/login`} className="hidden items-center gap-1.5 whitespace-nowrap rounded-full px-3 sm:flex py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-ink">
                <LogIn className="h-4 w-4" /> Log in
              </Link>
              <Link href={`${site}/user/register`} className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700">
                <UserRound className="h-4 w-4" /> Sign up
              </Link>
              <MobileNav userName={null} site={site} />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
