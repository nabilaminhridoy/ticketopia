import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { formatDate, formatDateTime, timeAgo } from "@/lib/utils";
import { StatusBadge, EmptyState, Badge, Alert } from "@/components/ui/primitives";
import { AuthorizationActions } from "@/components/admin/authorization-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Providers & Authorization" };

export default async function AdminProvidersPage() {
  await requireAdmin();
  const providers = await prisma.provider.findMany({
    include: {
      authorizations: { orderBy: { createdAt: "desc" }, take: 1, include: { evidence: true } },
      policies: { orderBy: { effectiveFrom: "desc" } },
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Provider management & authorization</h1>
        <p className="mt-1 text-sm text-slate-500">
          Platform-level authorization registry: evidence, status transitions, policy versions and adapter configuration.
          Every change is audited; simulated adapters stay clearly labelled.
        </p>
      </div>

      <Alert tone="amber" title="Never invent authorization">
        Setting a provider to AUTHORIZED without verifiable evidence is prohibited — the engine refuses approvals without
        an evidence record, and manual decisions are stamped provenance MANUAL_REVIEW.
      </Alert>

      <div className="space-y-4">
        {providers.map((p) => {
          const auth = p.authorizations[0];
          return (
            <div key={p.id} className="rounded-xl2 border border-slate-200 bg-white shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <p className="text-sm font-bold text-navy-900">{p.name} <span className="font-mono text-xs text-slate-400">{p.code}</span></p>
                  <p className="text-xs text-slate-400">
                    {p.categoryKey} · adapter {p.adapterType} · health {p.healthStatus} · checked {p.lastHealthCheckAt ? timeAgo(p.lastHealthCheckAt) : "never"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={p.status === "ACTIVE" ? "green" : "gray"}>{p.status}</Badge>
                  {auth ? <StatusBadge status={auth.status} /> : <Badge tone="gray">NO AUTH RECORD</Badge>}
                </div>
              </div>

              {auth ? (
                <div className="grid gap-4 px-5 py-4 text-xs lg:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="font-semibold uppercase tracking-wide text-slate-400">Authorization record</p>
                    <p className="text-slate-600">Scope: {auth.scope} · territory {auth.territory}</p>
                    <p className="text-slate-600">Effective {formatDate(auth.effectiveFrom)} → {formatDate(auth.effectiveTo)}</p>
                    <p className="text-slate-600">Provenance: <Badge tone="purple">{auth.provenance}</Badge> · policy {auth.policyVersion}</p>
                    <p className="text-slate-600">Verified: {auth.verifiedAt ? formatDateTime(auth.verifiedAt) : "not verified"} {auth.revokedAt && `· revoked ${formatDate(auth.revokedAt)}`}</p>
                    {auth.evidence ? (
                      <p className="text-slate-600">Evidence: {auth.evidence.type} · <span className="font-mono">{auth.evidence.reference}</span> · verified by admin {auth.evidence.verifiedAt ? formatDateTime(auth.evidence.verifiedAt) : ""}</p>
                    ) : (
                      <p className="font-semibold text-red-600">Missing evidence — engine will refuse approval</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold uppercase tracking-wide text-slate-400">Policy versions</p>
                    {p.policies.map((pol) => (
                      <p key={pol.id} className="text-slate-600">
                        {pol.version} · <StatusBadge status={pol.status} /> · from {formatDate(pol.effectiveFrom)}
                      </p>
                    ))}
                    <details className="mt-1">
                      <summary className="cursor-pointer text-slate-500 underline">Current rules JSON</summary>
                      <pre className="mt-1 max-h-32 overflow-auto rounded bg-slate-50 p-2 text-[10px] text-slate-600">{p.policies[0]?.rules ?? "{}"}</pre>
                    </details>
                  </div>
                </div>
              ) : (
                <p className="px-5 py-4 text-xs text-slate-500">No authorization record — resale is blocked until one exists with evidence.</p>
              )}

              <div className="border-t border-slate-100 px-5 py-3.5">
                <AuthorizationActions providerId={p.id} providerCode={p.code} currentStatus={auth?.status ?? "PENDING_REVIEW"} currentRules={p.policies[0]?.rules ?? "{}"} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
