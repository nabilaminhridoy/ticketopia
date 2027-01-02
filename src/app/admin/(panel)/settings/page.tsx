import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { formatDateTime } from "@/lib/utils";
import { Alert } from "@/components/ui/primitives";
import { SettingsEditor } from "@/components/admin/settings-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await prisma.setting.findMany({ orderBy: { key: "asc" } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Server-side configuration. Every change is validated and audited. Fee policy drives all financial calculations.
        </p>
      </div>

      <Alert tone="blue" title="Fee policy">
        F = max(minFee, rate × resale price). The buyer pays the fee; sellers list free. Changing this takes effect on
        new transactions; historical transactions keep their recorded policy version.
      </Alert>

      <div className="space-y-4">
        {settings.map((s) => (
          <SettingsEditor
            key={s.key}
            settingKey={s.key}
            description={s.description ?? ""}
            value={s.value}
            updatedAt={formatDateTime(s.updatedAt)}
            updatedBy={s.updatedBy ?? "system"}
          />
        ))}
      </div>

      <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Integration configuration (environment)</h2>
        <div className="space-y-2 px-5 py-4 text-sm text-slate-600">
          <p><strong>bKash gateway:</strong> set BKASH_APP_KEY, BKASH_APP_SECRET, BKASH_USERNAME, BKASH_PASSWORD - the adapter refuses to initialize without credentials and never fabricates responses.</p>
          <p><strong>SSLCommerz:</strong> set SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD.</p>
          <p><strong>Email (SMTP):</strong> NOTIFY_EMAIL_MODE=smtp + SMTP_* variables.</p>
          <p><strong>SMS (BD gateway):</strong> NOTIFY_SMS_MODE=live + SMS_* variables.</p>
          <p><strong>Push (FCM):</strong> NOTIFY_PUSH_MODE=fcm + FCM_SERVER_KEY.</p>
          <p><strong>Payments:</strong> set bKash or SSLCommerz credentials; PAYMENT_MODE=sandbox uses their test servers and PAYMENT_MODE=live takes real money.</p>
          <p><strong>Background queue:</strong> the DB-backed job runner swaps to Redis/BullMQ in production by re-implementing enqueue/worker transport.</p>
        </div>
      </section>
    </div>
  );
}
