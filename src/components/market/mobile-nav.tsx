"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, LogOut, LayoutDashboard, Ticket, Settings } from "lucide-react";

const LINKS = [
  { href: "/tickets", label: "Browse Tickets" },
  { href: "/sell", label: "Sell" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/verification", label: "Verification" },
  { href: "/safety", label: "Safety" },
  { href: "/pricing", label: "Pricing" },
];

export function MobileNav({ userName }: { userName: string | null }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div className="lg:hidden">
      <button onClick={() => setOpen(!open)} className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white cursor-pointer" aria-label="Open menu" aria-expanded={open}>
        <Menu className="h-5 w-5" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-16 z-50 border-b border-white/10 bg-navy-900 shadow-lift">
          <nav className="mx-auto flex max-w-7xl flex-col px-4 py-3">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
                {l.label}
              </Link>
            ))}
            <hr className="my-2 border-white/10" />
            {userName ? (
              <>
                <Link href="/dashboard" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
                  <LayoutDashboard className="h-4 w-4" /> Dashboard
                </Link>
                <Link href="/dashboard/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
                  <Settings className="h-4 w-4" /> Profile & Security
                </Link>
                <button onClick={logout} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-300 hover:bg-white/5">
                  <LogOut className="h-4 w-4" /> Log out
                </button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
                  Log in
                </Link>
                <Link href="/register" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white">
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
