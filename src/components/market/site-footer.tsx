import Link from "next/link";
import { Ticket, ShieldCheck, MapPin, Mail } from "lucide-react";

const COLS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Marketplace",
    links: [
      { href: "/tickets", label: "Browse tickets" },
      { href: "/categories/bus", label: "Bus tickets" },
      { href: "/categories/train", label: "Train tickets" },
      { href: "/categories/movie", label: "Movie tickets" },
      { href: "/categories/flight", label: "Flight tickets" },
      { href: "/sell", label: "Sell a ticket" },
    ],
  },
  {
    title: "Trust & Policy",
    links: [
      { href: "/verification", label: "Verification engine" },
      { href: "/safety", label: "Safety & trust" },
      { href: "/refund-policy", label: "Refund policy" },
      { href: "/pricing", label: "Fees & pricing" },
      { href: "/terms", label: "Terms of service" },
      { href: "/privacy", label: "Privacy policy" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About Ticketopia" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/faq", label: "FAQ" },
      { href: "/contact", label: "Contact" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="bg-navy-950 text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
                <Ticket className="h-5 w-5 text-white" />
              </span>
              <span className="text-lg font-bold tracking-tight text-white">
                Ticket<span className="text-cyanx-500">opia</span>
              </span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed">
              Authorized secondary ticket resale for Bangladesh. Every listing passes a two-level authorization check:
              the provider must authorize Ticketopia as a resale intermediary, and the individual ticket must be eligible
              for resale under the provider&apos;s policy.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs">
              <ShieldCheck className="h-4 w-4 text-cyanx-500" />
              <span>Authorization-first marketplace. No authorization → no resale.</span>
            </div>
            <div className="mt-3 space-y-1.5 text-xs">
              <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-slate-500" /> Dhaka, Bangladesh</p>
              <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-slate-500" /> support@ticketopia.dev</p>
            </div>
          </div>
          {COLS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-white">{col.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm transition-colors hover:text-cyanx-500">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <hr className="my-10 border-white/10" />
        <div className="flex flex-col items-start justify-between gap-4 text-xs sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Ticketopia. Your Ticket, A New Journey.</p>
          <p className="max-w-xl leading-relaxed text-slate-500">
            Ticketopia facilitates authorized resale of previously issued tickets. It is not a primary booking platform and
            does not issue new tickets. Ticket eligibility depends on each provider&apos;s resale policy.
          </p>
        </div>
      </div>
    </footer>
  );
}
