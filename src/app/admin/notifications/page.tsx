import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/primitives";
import { ActionButton } from "@/components/dashboard/action-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications & Support" };

export default async function AdminNotificationsPage() {
  await requireAdmin();
  const [logs, contact, stats, queue] = await Promise.all([
    prisma.notificationDeliveryLog.findMany({ orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.notificationDeliveryLog.groupBy({ by: ["channel", "status"], _count: { _all: true } }),
    prisma.notificationDeliveryLog.count({ where: { status: "QUEUED" } }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Notification & support management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Centralized Notification Management Service — delivery logs across IN_APP / EMAIL / SMS / PUSH channels.
          EMAIL/SMS/PUSH run in simulated mode until provider keys (SMTP / BD SMS gateway / FCM) are configured.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {["IN_APP", "EMAIL", "SMS", "PUSH"].map((ch) => {
          const sent = stats.filter((s) => s.channel === ch && s.status === "SENT").reduce((a, s) => a + s._count._all, 0);
          const sim = stats.filter((s) => s.channel === ch && s.status === "SIMULATED").reduce((a, s) => a + s._count._all, 0);
          return (
            <div key={ch} className="rounded-xl2 border border-slate-200 bg-white px-5 py-4 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{ch}</p>
              <p className="mt-1 text-2xl font-bold text-navy-900">{sent + sim}</p>
              <p className="text-xs text-slate-400">{sent} sent · {sim} simulated</p>
            </div>
          );
        })}
        <div className="rounded-xl2 border border-slate-200 bg-white px-5 py-4 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Queued</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">{queue}</p>
          <p className="text-xs text-slate-400">awaiting background drain</p>
        </div>
      </div>

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Support inbox (contact form)</h2>
        <div className="divide-y divide-slate-100">
          {contact.map((c) => (
            <div key={c.id} className="px-5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-navy-900">{c.subject}</p>
                <div className="flex items-center gap-2">
                  <Badge tone={c.status === "NEW" ? "blue" : c.status === "READ" ? "gray" : "green"}>{c.status}</Badge>
                  <span className="text-xs text-slate-400">{timeAgo(c.createdAt)}</span>
                  {c.status !== "ARCHIVED" && (
                    <ActionButton
                      endpoint="/api/contact"
                      method="PATCH"
                      body={{ id: c.id, status: c.status === "NEW" ? "READ" : "ARCHIVED" }}
                      size="sm"
                      variant="ghost"
                      successMessage="Updated"
                    >
                      {c.status === "NEW" ? "Mark read" : "Archive"}
                    </ActionButton>
                  )}
                </div>
              </div>
              <p className="mt-1 text-sm text-slate-600">{c.message}</p>
              <p className="mt-1 text-xs text-slate-400">{c.name} · {c.email}</p>
            </div>
          ))}
          {contact.length === 0 && <p className="px-5 py-6 text-center text-sm text-slate-400">No support messages</p>}
        </div>
      </section>

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Delivery log</h2>
        <div className="tp-scrollbar overflow-x-auto px-5 py-3">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400">
              <tr>
                <th className="py-2 font-semibold">Channel</th>
                <th className="py-2 font-semibold">Target</th>
                <th className="py-2 font-semibold">Status</th>
                <th className="py-2 font-semibold">Provider</th>
                <th className="py-2 font-semibold">Attempts</th>
                <th className="py-2 font-semibold">When</th>
              </tr>
            </thead>
            <tbody className="text-slate-600">
              {logs.map((l) => (
                <tr key={l.id} className="border-t border-slate-100">
                  <td className="py-2 font-medium">{l.channel}</td>
                  <td className="py-2">{l.target}</td>
                  <td className="py-2"><Badge tone={l.status === "SENT" ? "green" : l.status === "FAILED" ? "red" : "purple"}>{l.status}</Badge></td>
                  <td className="py-2">{l.provider ?? "—"}</td>
                  <td className="py-2">{l.attempts}</td>
                  <td className="py-2 text-slate-400">{timeAgo(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
