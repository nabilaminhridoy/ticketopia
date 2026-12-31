import { apiUrl } from "@/lib/api-url";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { COUNTRIES, ageOn } from "@/lib/kyc";
import { formatDate, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Badge } from "@/components/ui/primitives";
import { ActionButton } from "@/components/dashboard/action-button";
import { signFileToken } from "@/server/storage";

export const dynamic = "force-dynamic";
export const metadata = { title: "KYC" };

export default async function AdminKycPage() {
  await requireAdmin();
  const records = await prisma.identityVerification.findMany({
    orderBy: { submittedAt: "desc" },
    include: { user: { select: { name: true, email: true, createdAt: true } } },
  });
  const pending = records.filter((r) => r.status === "PENDING");
  const decided = records.filter((r) => r.status !== "PENDING");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">KYC</h1>
        <p className="mt-1 text-sm text-slate-500">
          Seller identity reviews. Documents are stored privately; previews use short-lived signed links. Every decision
          is audited.
        </p>
      </div>

      {pending.length === 0 ? (
        <EmptyState title="No pending KYC submissions" description="New seller identity submissions appear here." />
      ) : (
        <div className="space-y-4">
          {pending.map((r) => (
            <div key={r.id} className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <p className="text-sm font-bold text-ink">{r.user.name} · {r.user.email}</p>
                  <p className="text-xs text-slate-400">
                    {r.docType.replaceAll("_", " ")} · doc {r.docNumberMasked} · member since {formatDate(r.user.createdAt)} · submitted {timeAgo(r.submittedAt)}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </div>
              <p className="px-5 pt-3 text-xs text-slate-600">
                Name: {r.fullName ?? "-"} · Born: {r.dateOfBirth ? `${formatDate(r.dateOfBirth)} (age ${ageOn(r.dateOfBirth)})` : "-"} · Nationality: {COUNTRIES[r.nationality] ?? r.nationality}
                {r.expiryDate && r.issueDate ? ` · Issued ${formatDate(r.issueDate)}, expires ${formatDate(r.expiryDate)}` : ""}
                {r.selfieLatitude != null && r.selfieLongitude != null && (
                  <> · <a className="text-brand-600 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${r.selfieLatitude}&mlon=${r.selfieLongitude}#map=15/${r.selfieLatitude}/${r.selfieLongitude}`}>Selfie location</a> (±{Math.round(r.selfieAccuracyM ?? 0)} m)</>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2 px-5 py-3.5">
                <KycFileLink fileId={r.docFrontFileId} label="Front" />
                <KycFileLink fileId={r.docBackFileId} label="Back" />
                <KycFileLink fileId={r.selfieFileId} label="Selfie" />
                <div className="ml-auto flex gap-2">
                  <ActionButton
                    endpoint="/api/kyc/review"
                    body={{ verificationId: r.id, decision: "APPROVED", notes: "Documents reviewed and approved" }}
                    successMessage="KYC approved"
                  >
                    Approve seller
                  </ActionButton>
                  <ActionButton
                    endpoint="/api/kyc/review"
                    body={{ verificationId: r.id, decision: "REJECTED", notes: "Documents unreadable or inconsistent" }}
                    variant="outline"
                    confirmText="Reject this KYC submission?"
                    successMessage="KYC rejected"
                  >
                    Reject
                  </ActionButton>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-ink">Decision history</h2>
        <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-surface shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Document</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Notes</th>
                <th className="px-4 py-3 font-semibold">Decided</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {decided.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-ink">{r.user.name}</td>
                  <td className="px-4 py-3 text-xs">{r.docType.replaceAll("_", " ")} · {r.docNumberMasked}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="max-w-[240px] truncate px-4 py-3 text-xs text-slate-500">{r.reviewNotes ?? "-"}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{r.reviewedAt ? formatDate(r.reviewedAt) : "-"}</td>
                </tr>
              ))}
              {decided.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">No decided records yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function KycFileLink({ fileId, label }: { fileId: string | null; label: string }) {
  if (!fileId) return <Badge tone="gray">{label}: not provided</Badge>;
  const token = signFileToken(fileId, 300);
  return (
    <a
      href={apiUrl(`/api/files/${fileId}?token=${token}`)}
      target="_blank"
      rel="noreferrer"
      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50"
    >
      View {label} (signed 5 min)
    </a>
  );
}
