"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, LogOut, LayoutDashboard, Ticket, Settings } from "lucide-react";

const LINKS = [
  { href: "/browse-tickets", label: "Buy Tickets" },
  { href: "/sell-tickets", label: "Sell Tickets" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/safety-and-trust", label: "Safety and Trust" },
  { href: "/help-center", label: "Help Center" },
];

export function MobileNav({ userName, site = "", admin = false }: { userName: string | null; site?: string; admin?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div className="xl:hidden">
      <button onClick={() => setOpen(!open)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-ink cursor-pointer" aria-label="Open menu" aria-expanded={open}>
        <Menu className="h-5 w-5" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-16 z-50 border-b border-slate-200 bg-surface shadow-lift">
          <nav className="mx-auto flex max-w-7xl flex-col px-4 py-3">
            {LINKS.map((l) => (
              <Link key={l.href} href={site + l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
                {l.label}
              </Link>
            ))}
            <div className="px-3 py-2 sm:hidden"><ThemeToggle /></div>
            <hr className="my-2 border-slate-200" />
            {userName ? (
              <>
                <Link href={admin ? "/dashboard" : "/user/dashboard"} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
                  <LayoutDashboard className="h-4 w-4" /> Dashboard
                </Link>
                {!admin && (
                  <Link href="/user/dashboard/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
                    <Settings className="h-4 w-4" /> Profile & Security
                  </Link>
                )}
                <button onClick={logout} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-slate-100">
                  <LogOut className="h-4 w-4" /> Log out
                </button>
              </>
            ) : (
              <>
                <Link href={`${site}/user/login`} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
                  Log in
                </Link>
                <Link href={`${site}/user/register`} onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white">
                  <Ticket className="h-4 w-4" /> Create account
                </Link>
              </>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
