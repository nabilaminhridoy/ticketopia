import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { bdt, formatDateTime, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Alert, Badge } from "@/components/ui/primitives";
import { ListingActions } from "@/components/dashboard/listing-actions";
import { ActionDialog } from "@/components/dashboard/action-dialog";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Listings" };

export default async function SellerListingsPage() {
  const user = await requireUser();
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
  const listings = await prisma.listing.findMany({
    where: { sellerId: user.id },
    orderBy: { createdAt: "desc" },
    include: { ticket: { include: { eligibility: true, provider: { select: { name: true } } } } },
  });
  const listable = await prisma.ticket.findMany({
    where: { sellerId: user.id, status: "VERIFIED", eligibility: { overall: "ELIGIBLE" } },
    include: { provider: { select: { name: true } } },
  });
  const eligibleTickets = listable.filter((t) => {
    const l = listings.find((x) => x.ticketId === t.id);
    return !l || ["REJECTED", "CANCELLED", "EXPIRED"].includes(l.status);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">My listings</h1>
        <p className="mt-1 text-sm text-slate-500">Listings go live after admin moderation. Resale price is capped at the verified official price.</p>
      </div>

      {!profile || profile.status !== "APPROVED" ? (
        <Alert tone="amber" title="Seller verification required">Complete identity verification to create listings.</Alert>
      ) : eligibleTickets.length > 0 ? (
        <section className="rounded-xl2 border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="mb-3 text-sm font-semibold text-navy-900">Create a listing</h2>
          <div className="space-y-3">
            {eligibleTickets.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-navy-900">{t.reference} · {t.provider.name}</p>
                  <p className="text-xs text-slate-400">
                    {t.categoryKey} · {t.ticketType === "HARDCOPY" ? "Hardcopy" : "E-ticket"} · event {formatDateOnly(t.eventDate)} · original ৳{Number(t.originalPrice).toLocaleString()}
                  </p>
                </div>
                <ActionDialog
                  triggerLabel="Create listing"
                  triggerVariant="outline"
                  title={`Create listing for ${t.reference}`}
                  endpoint="/api/listings"
                  submitLabel="Submit for approval"
                  extra={{ ticketId: t.id }}
                  wide
                  fields={[
                    { key: "title", label: "Listing title", type: "text", required: true, placeholder: "e.g. Dhaka → Chattogram Business Class" },
                    { key: "resalePrice", label: "Resale price (৳) — must be ≤ official provider price", type: "number", required: true },
                    { key: "description", label: "Description", type: "textarea" },
                  ]}
                />
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            The official price is verified through the provider adapter at submission time (clearly labelled simulated
            provider in this deployment). Listings stay pending until the price verification succeeds and an admin approves.
          </p>
        </section>
      ) : (
        <Alert tone="blue" title="No listable tickets">
          Submit tickets first — a ticket becomes listable when it is VERIFIED and the policy engine marks it ELIGIBLE.{" "}
          <Link href="/dashboard/seller/tickets" className="font-semibold underline">Submit a ticket</Link>
        </Alert>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-navy-900">All listings ({listings.length})</h2>
        {listings.length === 0 ? (
          <EmptyState title="No listings yet" description="Create your first listing from a verified, eligible ticket above." />
        ) : (
          <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
            <div className="tp-scrollbar overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Title</th>
                    <th className="px-4 py-3 font-semibold">Price</th>
                    <th className="px-4 py-3 font-semibold">Official</th>
                    <th className="px-4 py-3 font-semibold">Price check</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Expires</th>
                    <th className="px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {listings.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-xs">{l.code}</td>
                      <td className="max-w-[220px] px-4 py-3">
                        <Link href={`/tickets/${l.id}`} className="block truncate font-medium text-navy-900 hover:text-brand-700">{l.title}</Link>
                        <span className="text-xs text-slate-400">{l.ticket.provider.name} · {timeAgo(l.createdAt)}</span>
                      </td>
                      <td className="px-4 py-3 font-semibold">{bdt(l.resalePrice)}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{bdt(l.officialPrice)}</td>
                      <td className="px-4 py-3"><Badge tone={l.priceVerificationStatus === "VERIFIED" ? "green" : "amber"}>{l.priceVerificationStatus.toLowerCase()}</Badge></td>
                      <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                      <td className="px-4 py-3 text-xs text-slate-400">{formatDateTime(l.expiresAt)}</td>
                      <td className="px-4 py-3">
                        <ListingActions listingId={l.id} status={l.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {listings.some((l) => l.moderationNotes) && (
          <div className="mt-3 rounded-xl2 border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <strong>Moderator notes:</strong>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              {listings.filter((l) => l.moderationNotes).map((l) => (
                <li key={l.id}>{l.code}: {l.moderationNotes}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function formatDateOnly(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
