import Link from "next/link";
import { prisma } from "@/lib/db";
import { ListingCard, getFeaturedListings, CATEGORY_ICONS } from "@/components/market/listing-card";
import { Badge } from "@/components/ui/primitives";
import {
  Search, ShieldCheck, BadgeCheck, ScanSearch, ArrowRight,
  ShieldAlert, Lock, Eye, Globe, CheckCircle2, ChevronRight,
} from "lucide-react";

export const dynamic = "force-dynamic";

const FAQS = [
  { q: "Is Ticketopia a primary ticket booking platform?", a: "No. Ticketopia only facilitates the resale of previously issued tickets. We never generate new primary inventory, and every listing must pass a two-level authorization check before it becomes purchasable." },
  { q: "How do you know a ticket can legally be resold?", a: "We check two levels: (1) the provider has authorized Ticketopia as a resale intermediary with verifiable evidence, and (2) the specific ticket is eligible under the provider's resale policy — status, transfer rules, event windows and seller authority." },
  { q: "Does an API that can transfer tickets mean resale is allowed?", a: "No — and we treat that distinction as a core rule. Technical transfer capability never grants commercial permission. That is why platform-level authorization and ticket-level eligibility are evaluated separately." },
  { q: "What fees do I pay?", a: "Sellers list for free. Buyers pay the resale price plus a transparent platform fee: max(৳20, 2% of the resale price). For hardcopy tickets, the ticket price is paid directly to the seller at handover — Ticketopia only collects the fee online." },
  { q: "What if my ticket can't be verified?", a: "It never becomes purchasable. Verification-unavailable or review-required tickets stay off the marketplace, and you will see exactly which policy rule stopped them." },
  { q: "Is my ticket's QR code publicly visible?", a: "Never. Ticket documents, QR codes and PNRs are stored privately with signed, short-lived download links and are excluded from all public listing APIs." },
];

export default async function HomePage() {
  const [featured, categories, stats] = await Promise.all([
    getFeaturedListings(8),
    prisma.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.provider.count({ where: { authorizations: { some: { status: { in: ["AUTHORIZED", "CONDITIONAL"] } } } } }),
  ]);

  return (
    <>
      {/* ── Hero ── */}
      <section className="relative overflow-hidden bg-navy-900 tp-hero-grid">
        <div className="absolute -right-40 -top-40 h-96 w-96 rounded-full bg-brand-600/25 blur-3xl" />
        <div className="absolute -left-32 bottom-0 h-80 w-80 rounded-full bg-cyanx-500/15 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
            <div className="tp-fade-up">
              <Badge tone="cyan" className="border border-white/20 bg-white/10 text-cyanx-500">
                <ShieldCheck className="h-3.5 w-3.5" /> Authorization-first resale marketplace
              </Badge>
              <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
                Your Ticket,
                <br />
                <span className="bg-gradient-to-r from-brand-500 via-cyanx-500 to-cyanx-500 bg-clip-text text-transparent">A New Journey.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">
                Bangladesh&apos;s authorized secondary ticket marketplace. Sell the tickets you can&apos;t use, buy with confidence
                — every listing is cleared by our two-level provider authorization engine before it goes live.
              </p>

              {/* Search */}
              <form action="/tickets" className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    name="q"
                    placeholder="Search route, event, cinema, airline…"
                    className="h-12 w-full rounded-xl border border-white/15 bg-white/95 pl-10 pr-4 text-sm text-slate-900 shadow-lift placeholder:text-slate-400 focus:border-cyanx-500 focus:outline-none focus:ring-2 focus:ring-cyanx-500/40"
                    aria-label="Search tickets"
                  />
                </div>
                <button type="submit" className="h-12 cursor-pointer rounded-xl bg-brand-600 px-7 text-sm font-semibold text-white shadow-lift transition-colors hover:bg-brand-500">
                  Search tickets
                </button>
              </form>
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-cyanx-500" /> Providers with verified authorization: {stats}</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-cyanx-500" /> BDT pricing, transparent fees</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-cyanx-500" /> Private ticket documents</span>
              </div>
            </div>

            {/* Trust card */}
            <div className="tp-fade-up rounded-xl2 border border-white/10 bg-white/[0.06] p-6 backdrop-blur">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-cyanx-500">Two-level authorization</h2>
              <div className="mt-4 space-y-4">
                {[
                  { icon: Globe, title: "Level 1 — Platform authorization", body: "The provider has authorized Ticketopia as a resale intermediary with evidence: agreements, portal records or API confirmations. Expired, revoked or unknown authorization blocks resale." },
                  { icon: ScanSearch, title: "Level 2 — Ticket eligibility", body: "The specific ticket is checked: status, transfer restrictions, event windows, seller authority, duplicates and fraud indicators." },
                  { icon: ShieldAlert, title: "Decision transparency", body: "Every decision records the rule, the evidence and its provenance — real integration, simulated provider, manual review or user-submitted." },
                ].map((s) => (
                  <div key={s.title} className="flex gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-cyanx-500">
                      <s.icon className="h-4.5 w-4.5 h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{s.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{s.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Categories ── */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="tp-scrollbar flex gap-3 overflow-x-auto pb-1">
            {categories.map((c) => {
              const Icon = CATEGORY_ICONS[c.key] ?? ScanSearch;
              return (
                <Link
                  key={c.key}
                  href={`/categories/${c.key}`}
                  className="flex min-w-[150px] flex-col gap-2 rounded-xl2 border border-slate-200 bg-slate-50/60 px-4 py-3.5 transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:bg-brand-50 hover:shadow-card"
                >
                  <Icon className="h-5 w-5 text-brand-600" />
                  <span className="text-sm font-semibold text-navy-900">{c.name}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Featured listings ── */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-navy-900">Featured eligible listings</h2>
            <p className="mt-1.5 text-sm text-slate-500">Cleared by the authorization engine — provider approved, ticket eligible, price verified.</p>
          </div>
          <Link href="/tickets" className="hidden items-center gap-1 text-sm font-semibold text-brand-600 hover:underline sm:flex">
            Browse all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {featured.length > 0 ? (
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        ) : (
          <div className="mt-7 rounded-xl2 border border-dashed border-slate-300 bg-white px-6 py-14 text-center text-sm text-slate-500">
            No live listings yet — be the first to sell.
          </div>
        )}
        <div className="mt-6 text-center sm:hidden">
          <Link href="/tickets" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
            Browse all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">How Ticketopia works</h2>
            <p className="mt-3 text-slate-500">One marketplace, two journeys — selling is free, buying takes seconds.</p>
          </div>
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            {[
              {
                role: "For sellers",
                color: "from-brand-600 to-brand-700",
                steps: [
                  "Verify your identity (government ID + selfie) once — approvals are reviewed by our trust team.",
                  "Submit your ticket with its documents. QR, PNR or a PDF alone never proves eligibility — our engine checks the provider's authorization and the ticket's own resale rules.",
                  "Once verified, set your price (never above the provider's official price) and publish — listing is free.",
                  "Fulfill the sale: hand over in person at a safe public place, ship via courier, or let the provider transfer the e-ticket.",
                ],
              },
              {
                role: "For buyers",
                color: "from-cyanx-600 to-cyanx-500",
                steps: [
                  "Browse listings that have already passed two-level authorization — every listing shows its verification provenance.",
                  "Pay online: for e-tickets you pay the full amount; for hardcopy tickets you pay only the platform fee and settle the ticket price at handover.",
                  "E-tickets are delivered after provider-approved transfer or reissue — never as a forwarded original.",
                  "Every journey has a completion window: report problems as a dispute and payouts are held while it is reviewed.",
                ],
              },
            ].map((col) => (
              <div key={col.role} className="rounded-xl2 border border-slate-200 bg-slate-50/60 p-6">
                <span className={`inline-block rounded-lg bg-gradient-to-r ${col.color} px-3.5 py-1.5 text-sm font-semibold text-white`}>{col.role}</span>
                <ol className="mt-5 space-y-4">
                  {col.steps.map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-cyanx-500">{i + 1}</span>
                      <p className="text-sm leading-relaxed text-slate-600">{s}</p>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Verification engine ── */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <Badge tone="blue">Research-backed</Badge>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
              A verification engine, not a rubber stamp
            </h2>
            <p className="mt-4 leading-relaxed text-slate-600">
              Ticketopia&apos;s core research contribution is an evidence-aware, two-level authorization model. We compare it
              against weaker baselines — identifier-only checks and &quot;the API can do it, so it&apos;s fine&quot; thinking — and
              measure decision accuracy, false authorizations, false rejections, fraud acceptance and recovery from provider failures.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                "Provider authorization with expiry, revocation, territory and conditions",
                "Ticket-level rules: status, transfer restrictions, resale windows, duplicates",
                "Seller authority evidence — booking references, receipts, transfer deeds",
                "Risk scoring with manual review routing for gray areas",
                "Full audit trail: every decision stores its rule, evidence and policy version",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5 text-sm text-slate-600">
                  <BadgeCheck className="mt-0.5 h-4.5 w-5 h-5 shrink-0 text-emerald-500" />
                  {t}
                </li>
              ))}
            </ul>
            <Link href="/verification" className="mt-7 inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-navy-800">
              Explore the verification engine <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="rounded-xl2 border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Decision record (example)</span>
              <Badge tone="green">ELIGIBLE</Badge>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              {[
                ["Level 1 — Provider", "Green Line Paribahan · AUTHORIZED · evidence GL-RA-2025-014", "text-emerald-600"],
                ["Level 2 — Ticket", "VALID in provider ledger · transfer allowed · 6 days to travel", "text-emerald-600"],
                ["Seller authority", "Booking reference confirmed", "text-emerald-600"],
                ["Price policy", "৳1,100 ≤ official ৳1,200 · verified via provider (simulated)", "text-emerald-600"],
                ["Provenance", "SIMULATED provider — clearly labelled, never presented as real", "text-violet-600"],
              ].map(([k, v, tone]) => (
                <div key={k} className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{k}</span>
                  <span className={`text-right text-xs font-medium ${tone}`}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Safety ── */}
      <section className="border-y border-slate-200 bg-navy-950">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Safety & trust, by design</h2>
            <p className="mt-3 text-slate-400">Money, identity and tickets are protected with explicit, auditable rules.</p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Lock, title: "Private ticket storage", body: "Documents live in private storage with signed, expiring links. QR codes never appear in public APIs." },
              { icon: Eye, title: "Auditable admin actions", body: "KYC approvals, listing moderation, refunds and payouts are all recorded in an append-only audit log." },
              { icon: ShieldAlert, title: "Fraud & duplicates", body: "Duplicate PNR detection, risk scoring and manual review routing stop resubmission tricks early." },
              { icon: BadgeCheck, title: "Held payouts", body: "Seller payouts unlock only after completion rules pass and stay on hold during disputes." },
            ].map((f) => (
              <div key={f.title} className="rounded-xl2 border border-white/10 bg-white/[0.05] p-5">
                <f.icon className="h-6 w-6 text-cyanx-500" />
                <h3 className="mt-3 text-sm font-semibold text-white">{f.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold tracking-tight text-navy-900">Frequently asked questions</h2>
          <p className="mt-2 text-sm text-slate-500">The short version. Full answers on the <Link href="/faq" className="font-semibold text-brand-600 hover:underline">FAQ page</Link>.</p>
        </div>
        <div className="mt-8 divide-y divide-slate-200 rounded-xl2 border border-slate-200 bg-white shadow-card">
          {FAQS.map((f) => (
            <details key={f.q} className="group px-5">
              <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-sm font-semibold text-navy-900">
                {f.q}
                <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" />
              </summary>
              <p className="pb-4 text-sm leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── Seller CTA ── */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="relative overflow-hidden rounded-xl2 bg-gradient-to-r from-brand-700 via-brand-600 to-cyanx-600 px-8 py-12 shadow-lift">
          <div className="tp-hero-grid absolute inset-0 opacity-40" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-white">Can&apos;t use a ticket? Sell it safely.</h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-brand-100">
                Listing is free. Your identity is verified once. Your ticket is checked against the provider&apos;s resale
                policy before it ever reaches the marketplace — and buyers pay the platform fee, not you.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link href="/sell" className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-brand-700 shadow-sm transition-colors hover:bg-brand-50">
                Start selling
              </Link>
              <Link href="/how-it-works" className="rounded-xl border border-white/40 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10">
                How selling works
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
