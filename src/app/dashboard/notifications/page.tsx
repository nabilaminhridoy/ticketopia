import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { timeAgo } from "@/lib/utils";
import { EmptyState, Badge } from "@/components/ui/primitives";
import { NotificationControls } from "@/components/dashboard/notification-preferences";
import { NotificationPreferences } from "@/components/dashboard/notification-preferences";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const [notifications, prefRow] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.notificationPreference.findUnique({ where: { userId: user.id } }),
  ]);
  const prefs = prefRow ? JSON.parse(prefRow.prefs) : {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">In-app inbox, channel preferences and simulated-channel delivery log.</p>
        </div>
        <NotificationControls />
      </div>

      {notifications.length === 0 ? (
        <EmptyState title="No notifications yet" description="Account, transaction and security notifications appear here." />
      ) : (
        <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
          {notifications.map((n) => (
            <div key={n.id} className={`border-b border-slate-100 px-5 py-3.5 last:border-0 ${n.readAt ? "" : "bg-brand-50/40"}`}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-navy-900">{n.title}</p>
                <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
              </div>
              <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>
              <div className="mt-1.5">
                <Badge tone="gray">{n.category}</Badge>
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Channel preferences</h2>
        <div className="px-5 py-4">
          <NotificationPreferences initialPrefs={prefs} />
        </div>
      </section>
    </div>
  );
}
