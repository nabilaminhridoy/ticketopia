import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import { bdt, formatDate, formatDateTime } from "@/lib/utils";
import { Badge, StatusBadge, Alert } from "@/components/ui/primitives";
import { CATEGORY_ICONS } from "@/components/market/listing-card";
import { getSessionUser } from "@/server/auth";
import { computeFee } from "@/server/pricing";
import { availableGateways } from "@/server/payments/gateways";
import { BuyButton } from "@/components/market/buy-button";
import { ShieldCheck, Info, ScanSearch, BadgeCheck, CalendarDays, Clock3, MapPin } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const listing = await prisma.listing.findUnique({ where: { id }, select: { title: true } });
  return { title: listing?.title ?? "Ticket detail" };
}

export default async function TicketDetailPage({ params }: Props) {
  const { id } = await params;
  const listing = await prisma.listing.findUnique({
    where: { id },
    include: {
      ticket: { include: { eligibility: true, provider: true, verifications: { orderBy: { createdAt: "desc" }, take: 1 } } },
      seller: { select: { name: true, createdAt: true, sellerProfile: { select: { status: true, submittedAt: true } } } },
    },
  });
  if (!listing || !["ACTIVE", "SOLD", "PAUSED", "EXPIRED"].includes(listing.status)) notFound();

  const user = await getSessionUser();
  const fields = safeJson(listing.ticket.fields) as Record<string, unknown>;
  const cat = await prisma.category.findUnique({ where: { key: listing.categoryKey } });
  const attrDefs = cat ? ((safeJson(cat.attributes) as { fields?: { key: string; label: string; type: string }[] }).fields ?? []) : [];
  const feePolicyVersion = listing.feePolicyVersion;
  const feeCfg = (safeJson((await prisma.setting.findUnique({ where: { key: "fee_policy" } }))?.value ?? "{}")) as { minFee?: number; rate?: number };
  const fee = computeFee(listing.resalePrice, { version: feePolicyVersion, minFee: feeCfg.minFee ?? 20, rate: feeCfg.rate ?? 0.02 });
  const Icon = CATEGORY_ICONS[listing.categoryKey];
  const verification = listing.ticket.verifications[0];
  const isOwn = user?.id === listing.sellerId;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        {/* Main column */}
        <div>
          <div className="flex items-start gap-4">
            {Icon && (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl2 bg-brand-600 text-white">
                <Icon className="h-7 w-7" />
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{listing.categoryKey}</Badge>
                <Badge tone={listing.ticket.ticketType === "HARDCOPY" ? "gray" : "green"}>
                  {listing.ticket.ticketType === "HARDCOPY" ? "Hardcopy ticket" : "E-ticket (online copy)"}
                </Badge>
                {listing.featured && <Badge tone="amber">Featured</Badge>}
                <StatusBadge status={listing.status} />
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{listing.title}</h1>
              <p className="mt-1 text-sm text-slate-500">
                Provider: {listing.ticket.provider.name} · Listed {formatDate(listing.createdAt)} · Code {listing.code}
              </p>
            </div>
          </div>

          {listing.description && (
            <div className="mt-6 rounded-xl2 border border-slate-200 bg-surface p-5 shadow-card">
              <h2 className="text-sm font-semibold text-ink">About this ticket</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{listing.description}</p>
            </div>
          )}

          {/* Ticket attributes - public fields only */}
          <div className="mt-5 rounded-xl2 border border-slate-200 bg-surface shadow-card">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink">Ticket details</h2>
            </div>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-2">
              {attrDefs.map((a) => (
                <div key={a.key}>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{a.label}</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                    {a.type === "date" && fields[a.key] ? <CalendarDays className="h-3.5 w-3.5 text-slate-400" /> : null}
                    {a.type === "time" && fields[a.key] ? <Clock3 className="h-3.5 w-3.5 text-slate-400" /> : null}
                    {["origin", "destination", "route", "venue"].includes(a.key) && <MapPin className="h-3.5 w-3.5 text-slate-400" />}
                    {formatFieldValue(fields[a.key], a.type)}
                  </dd>
                </div>
              ))}
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Seller</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                  <BadgeCheck className="h-4 w-4 text-emerald-500" />
                  {listing.seller.name}
                  {listing.seller.sellerProfile?.status === "APPROVED" && <Badge tone="green" className="ml-1">KYC verified</Badge>}
                </dd>
              </div>
            </dl>
            <p className="border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[11px] text-slate-400">
              Sensitive identifiers (QR, full PNR, ticket number) are private and never shown on public listings.
            </p>
          </div>

          {/* Verification panel */}
          <div className="mt-5 rounded-xl2 border border-slate-200 bg-surface shadow-card">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
              <ScanSearch className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-ink">Authorization & verification record</h2>
            </div>
            <div className="space-y-3 px-5 py-4 text-sm">
              <Row k="Level 1 - Platform authorization" v={listing.ticket.provider.name} status={listing.ticket.eligibility?.providerAuthPassed ? "AUTHORIZED" : "REQUIRES_REVIEW"} />
              <Row k="Level 2 - Ticket eligibility" v={listing.ticket.eligibility?.overall ?? "UNDETERMINED"} status={listing.ticket.eligibility?.overall ?? "UNDETERMINED"} />
              <Row k="Seller authority" v={verification?.sellerAuthorityStatus ?? "-"} status={verification?.sellerAuthorityStatus ?? "PENDING"} />
              <Row k="Price verification" v={`${listing.priceVerificationStatus} · ref ${listing.officialPriceRef ?? "-"}`} status={listing.priceVerificationStatus} />
              <Row k="Decision provenance" v={verification?.mode === "MANUAL" ? "MANUAL_REVIEW" : "SIMULATED"} status="SIMULATED" />
              <Row k="Policy version" v={verification?.policyVersion ?? "v1"} status="APPROVED" />
            </div>
            <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
              <p className="text-[11px] leading-relaxed text-slate-400">
                Provider authorization and ticket eligibility were evaluated by the Ticketopia policy engine. In this
                environment provider responses come from clearly labelled <strong>simulated providers</strong>; provenance is
                recorded on every decision and is never presented as a real provider integration.
              </p>
            </div>
          </div>
        </div>

        {/* Buy column */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl2 border border-slate-200 bg-surface shadow-lift">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex items-baseline justify-between">
                <p className="text-2xl font-bold text-ink">{bdt(listing.resalePrice)}</p>
                <p className="text-xs text-slate-400">official price {bdt(listing.officialPrice)}</p>
              </div>
              <p className="mt-1 text-xs text-slate-500">Resale price · capped at the provider&apos;s official price</p>
            </div>
            <div className="space-y-2 px-5 py-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Resale price</span>
                <span className="font-medium">{bdt(listing.resalePrice)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Platform fee (max(৳20, 2%))</span>
                <span className="font-medium">{bdt(fee.toString())}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-ink">
                <span className="font-semibold">{listing.ticket.ticketType === "HARDCOPY" ? "Pay online now" : "Buyer total"}</span>
                <span className="font-bold">{bdt(listing.ticket.ticketType === "HARDCOPY" ? fee.toString() : fee.plus(listing.resalePrice).toString())}</span>
              </div>
              {listing.ticket.ticketType === "HARDCOPY" && (
                <Alert tone="amber" className="mt-2">
                  <span className="text-xs leading-relaxed">
                    Hardcopy flow: you pay the <strong>platform fee online</strong>; the <strong>ticket price is paid directly to the seller</strong>{" "}
                    at handover (cash or agreed method). Ticketopia does not collect the seller&apos;s ticket price for hardcopy sales.
                  </span>
                </Alert>
              )}
            </div>
            <div className="border-t border-slate-100 px-5 py-4">
              {listing.status !== "ACTIVE" ? (
                <p className="text-center text-sm font-medium text-slate-500">This listing is {listing.status.toLowerCase()} and not purchasable.</p>
              ) : isOwn ? (
                <Link href="/user/dashboard/seller/listings" className="block rounded-xl bg-surface px-4 py-3 text-center text-sm font-semibold text-ink hover:bg-surface">
                  This is your listing - manage it
                </Link>
              ) : user ? (
                <BuyButton listingId={listing.id} methods={availableGateways()} disabled={!user.emailVerifiedAt} disabledReason="Verify your email before purchasing." />
              ) : (
                <Link href={`/user/login?next=/browse-tickets/${listing.id}`} className="block rounded-xl bg-brand-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-brand-700">
                  Log in to buy
                </Link>
              )}
            </div>
            <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
              <ul className="space-y-1.5 text-[11px] text-slate-500">
                <li className="flex gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Payout held until completion rules pass</li>
                <li className="flex gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Dispute any transaction until 24h after the scheduled end</li>
                <li className="flex gap-1.5"><Info className="h-3.5 w-3.5 text-brand-500" /> Eligibility is policy-dependent - see <Link href="/refund-policy" className="underline">refund policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-4 rounded-xl2 border border-slate-200 bg-surface px-5 py-4 shadow-card text-xs text-slate-500">
            <p className="font-semibold text-ink">Journey timing</p>
            <p className="mt-1.5">
              Scheduled end: {formatDateTime(listing.ticket.scheduledEndTime)}<br />
              Auto-completion: scheduled end + 24h grace, unless a dispute is open.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v, status }: { k: string; v: string; status: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{k}</span>
      <span className="flex items-center gap-2 text-xs font-semibold text-ink">
        {v} <StatusBadge status={status} />
      </span>
    </div>
  );
}

function formatFieldValue(v: unknown, type: string): string {
  if (v === undefined || v === null || v === "") return "-";
  if (type === "date") {
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? String(v) : formatDate(d);
  }
  return String(v);
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return {}; }
}
