import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { formatDate, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Alert } from "@/components/ui/primitives";
import { TicketSubmitForm, type CategoryDef, type ProviderDef } from "@/components/dashboard/ticket-submit-form";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Tickets" };

export default async function SellerTicketsPage() {
  const user = await requireUser();
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-navy-900">My tickets</h1>
        <Alert tone="amber" title="Seller verification required">
          Ticket submission unlocks once your identity verification is approved.{" "}
          <Link href="/dashboard/seller" className="font-semibold underline">Go to seller hub</Link>
        </Alert>
      </div>
    );
  }

  const [cats, provs, tickets] = await Promise.all([
    prisma.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.provider.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, include: { authorizations: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true } } } }),
    prisma.ticket.findMany({
      where: { sellerId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        provider: { select: { name: true } },
        eligibility: true,
        verifications: { orderBy: { createdAt: "desc" }, take: 1 },
        listing: { select: { id: true, code: true, status: true } },
      },
    }),
  ]);

  const categories: CategoryDef[] = cats.map((c) => ({
    key: c.key,
    name: c.name,
    attributes: safeParse(c.attributes, { fields: [] } as CategoryDef["attributes"]),
    ticketTypes: safeParse<string[]>(c.ticketTypes, ["HARDCOPY", "ONLINE_COPY"]),
  }));
  const providers: ProviderDef[] = provs.map((p) => ({
    id: p.id,
    name: p.name,
    categoryKey: p.categoryKey,
    authStatus: p.authorizations[0]?.status ?? "UNKNOWN",
    provenance: "SIMULATED",
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">My tickets</h1>
        <p className="mt-1 text-sm text-slate-500">Submit tickets for verification. Only VERIFIED + ELIGIBLE tickets can be listed.</p>
      </div>

      <section className="rounded-xl2 border border-slate-200 bg-white p-5 shadow-card">
        <h2 className="mb-4 text-sm font-semibold text-navy-900">Submit a ticket</h2>
        <TicketSubmitForm categories={categories} providers={providers} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-navy-900">Submitted tickets ({tickets.length})</h2>
        {tickets.length === 0 ? (
          <EmptyState title="No tickets yet" description="Your submitted tickets and their verification decisions appear here." />
        ) : (
          <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
            <div className="tp-scrollbar overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Reference</th>
                    <th className="px-4 py-3 font-semibold">Category / provider</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Event date</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Eligibility</th>
                    <th className="px-4 py-3 font-semibold">Listing</th>
                    <th className="px-4 py-3 font-semibold">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tickets.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-xs">{t.reference}</td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-navy-900">{t.provider.name}</span>
                        <span className="block text-xs text-slate-400">{t.categoryKey}</span>
                      </td>
                      <td className="px-4 py-3 text-xs">{t.ticketType === "HARDCOPY" ? "Hardcopy" : "E-ticket"}</td>
                      <td className="px-4 py-3 text-xs">{formatDate(t.eventDate)}</td>
                      <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                      <td className="px-4 py-3">{t.eligibility ? <StatusBadge status={t.eligibility.overall} /> : <span className="text-xs text-slate-400">—</span>}</td>
                      <td className="px-4 py-3">
                        {t.listing ? (
                          <Link href={`/tickets/${t.listing.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                            {t.listing.status.toLowerCase()}
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">none</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">{timeAgo(t.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function safeParse<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}
