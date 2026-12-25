import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { formatDate, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Badge, Alert } from "@/components/ui/primitives";
import { VerificationActions } from "@/components/admin/verification-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ticket Verification" };

export default async function AdminVerificationPage() {
  await requireAdmin();
  const tickets = await prisma.ticket.findMany({
    where: { status: { in: ["REQUIRES_REVIEW", "PENDING_VERIFICATION", "VERIFICATION_UNAVAILABLE"] } },
    orderBy: { createdAt: "asc" },
    include: {
      provider: { select: { name: true, code: true } },
      seller: { select: { name: true, email: true } },
      sellerAuthority: true,
      eligibility: true,
      verifications: { orderBy: { createdAt: "desc" }, take: 1 },
      fraudCheck: true,
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Ticket verification review</h1>
        <p className="mt-1 text-sm text-slate-500">
          Gray-area tickets routed to manual review by the policy engine. Your decision is recorded as provenance
          MANUAL_REVIEW with the notes in the audit trail.
        </p>
      </div>

      <Alert tone="blue" title="Decision guidance">
        Check provider authorization status, seller authority evidence, risk flags and duplicates. Approving a ticket
        re-runs the eligibility evaluation with ADMIN provenance before it can be listed.
      </Alert>

      {tickets.length === 0 ? (
        <EmptyState title="Review queue is clear" description="No tickets are waiting for manual review." />
      ) : (
        <div className="space-y-4">
          {tickets.map((t) => {
            const v = t.verifications[0];
            const reasons: string[] = v ? JSON.parse(v.reasons) : [];
            const flags: string[] = v ? JSON.parse(v.riskFlags) : [];
            const evidence = v ? JSON.parse(v.evidence) : {};
            return (
              <div key={t.id} className="rounded-xl2 border border-slate-200 bg-white shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                  <div>
                    <p className="text-sm font-bold text-navy-900">{t.reference} · {t.provider.name}</p>
                    <p className="text-xs text-slate-400">
                      {t.seller.name} ({t.seller.email}) · {t.categoryKey} · {t.ticketType === "HARDCOPY" ? "Hardcopy" : "E-ticket"} · event {formatDate(t.eventDate)} · original ৳{Number(t.originalPrice).toLocaleString()} · submitted {timeAgo(t.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
                <div className="grid gap-4 px-5 py-4 lg:grid-cols-2">
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold uppercase tracking-wide text-slate-400">Pipeline evidence</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={v?.providerAuthStatus === "AUTHORIZED" ? "green" : "amber"}>auth: {v?.providerAuthStatus ?? "—"}</Badge>
                      <Badge tone={t.eligibility?.overall === "ELIGIBLE" ? "green" : "amber"}>eligibility: {t.eligibility?.overall ?? "—"}</Badge>
                      <Badge tone={t.sellerAuthority?.status === "CONFIRMED" ? "green" : "amber"}>authority: {t.sellerAuthority?.status ?? "MISSING"}</Badge>
                      <Badge tone={(t.fraudCheck?.score ?? 0) >= 30 ? "red" : "green"}>risk {t.fraudCheck?.score ?? v?.riskScore ?? 0}</Badge>
                      {v?.duplicateOfTicketId && <Badge tone="red">duplicate</Badge>}
                    </div>
                    <ul className="mt-1 space-y-1">
                      {reasons.map((r, i) => (
                        <li key={i} className="text-slate-600">• {r.replaceAll("_", " ")}</li>
                      ))}
                    </ul>
                    {flags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {flags.map((f) => (
                          <Badge key={f} tone="amber">{f.replaceAll("_", " ")}</Badge>
                        ))}
                      </div>
                    )}
                    {evidence.providerAuthorization && (
                      <p className="text-slate-400">provenance: {String((evidence.providerAuthorization as Record<string, unknown>).provenance ?? "—")}</p>
                    )}
                  </div>
                  <div className="flex items-start justify-end">
                    <VerificationActions ticketId={t.id} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
