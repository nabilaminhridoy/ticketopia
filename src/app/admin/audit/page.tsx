import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit Log" };

export default async function AdminAuditPage() {
  await requireAdmin();
  const events = await prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 150 });
  const actors = await prisma.user.findMany({ where: { id: { in: events.map((e) => e.actorId).filter((x): x is string => !!x) } }, select: { id: true, name: true, email: true } });
  const nameOf = (id: string | null) => (id ? actors.find((a) => a.id === id)?.name ?? id.slice(0, 10) : "system");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Audit log</h1>
        <p className="mt-1 text-sm text-slate-500">
          Append-only record of administrative and security-relevant actions: actor, role, target, IP and metadata.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
        <div className="tp-scrollbar overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Actor</th>
                <th className="px-4 py-3 font-semibold">Target</th>
                <th className="px-4 py-3 font-semibold">IP</th>
                <th className="px-4 py-3 font-semibold">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((e) => {
                let meta: Record<string, unknown> = {};
                try { meta = JSON.parse(e.meta); } catch { /* ignore */ }
                return (
                  <tr key={e.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <Badge tone={e.action.startsWith("ADMIN") || e.action.startsWith("KYC") ? "blue" : e.action.includes("REJECT") || e.action.includes("CANCEL") ? "red" : "gray"}>
                        {e.action.replaceAll("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {nameOf(e.actorId)}
                      <span className="block text-slate-400">{e.actorRole ?? "—"}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {e.entityType ?? "—"}
                      <span className="block font-mono text-slate-400">{e.entityId?.slice(-12) ?? ""}</span>
                      {Object.keys(meta).length > 0 && (
                        <span className="block text-slate-400">{JSON.stringify(meta).slice(0, 60)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">{e.ip ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-400">{formatDateTime(e.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
