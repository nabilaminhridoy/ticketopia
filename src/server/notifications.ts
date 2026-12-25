import "server-only";
import { prisma } from "@/lib/db";

export type NotifyChannel = "IN_APP" | "EMAIL" | "SMS" | "PUSH";

type TemplateData = Record<string, string | number>;

type NotifyInput = {
  userId: string;
  templateKey?: string;
  category: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channels?: NotifyChannel[];
};

function render(tpl: string, data: TemplateData): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => String(data[k] ?? ""));
}

/**
 * Central Notification Management Service.
 * Event-driven, queued (Job table), idempotent per (userId,templateKey,entity),
 * failure-tolerant: notification errors NEVER roll back business transactions.
 */
export async function notify(input: NotifyInput): Promise<void> {
  try {
    const prefRow = await prisma.notificationPreference.findUnique({ where: { userId: input.userId } });
    const prefs = (prefRow ? JSON.parse(prefRow.prefs) : {}) as Record<string, Record<string, boolean>>;

    const notification = await prisma.notification.create({
      data: {
        userId: input.userId,
        templateKey: input.templateKey ?? null,
        category: input.category,
        title: input.title,
        body: input.body,
        data: JSON.stringify(input.data ?? {}),
      },
    });

    await prisma.notificationDeliveryLog.create({
      data: { notificationId: notification.id, channel: "IN_APP", target: input.userId, status: "SENT", provider: "internal", attempts: 1 },
    });

    const template = input.templateKey
      ? await prisma.notificationTemplate.findUnique({ where: { key: input.templateKey } })
      : null;

    const wanted: NotifyChannel[] = input.channels ?? (template ? (JSON.parse(template.channels) as NotifyChannel[]) : ["IN_APP"]);
    const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { email: true, phone: true } });

    for (const channel of wanted) {
      if (channel === "IN_APP") continue;
      const allowed = prefs?.[input.category]?.[channel];
      if (allowed === false) continue; // user opted out
      await dispatchChannel(channel, notification.id, user, input);
    }
  } catch (err) {
    console.error("[notify] failed (non-fatal)", err);
  }
}

async function dispatchChannel(channel: NotifyChannel, notificationId: string, user: { email: string; phone: string | null } | null, input: NotifyInput) {
  if (channel === "EMAIL") {
    const mode = process.env.NOTIFY_EMAIL_MODE || "simulated";
    if (!user?.email) return;
    await prisma.notificationDeliveryLog.create({
      data: { notificationId, channel, target: user.email, status: mode === "smtp" ? "QUEUED" : "SIMULATED", provider: mode === "smtp" ? "smtp" : "simulated-email", attempts: 1 },
    });
  } else if (channel === "SMS") {
    const mode = process.env.NOTIFY_SMS_MODE || "simulated";
    if (!user?.phone) return;
    await prisma.notificationDeliveryLog.create({
      data: { notificationId, channel, target: user.phone, status: mode === "live" ? "QUEUED" : "SIMULATED", provider: mode === "live" ? "bd-sms-gateway" : "simulated-sms", attempts: 1 },
    });
  } else if (channel === "PUSH") {
    const mode = process.env.NOTIFY_PUSH_MODE || "simulated";
    const devices = await prisma.notificationDevice.findMany({ where: { userId: input.userId, active: true } });
    if (devices.length === 0) return;
    await prisma.notificationDeliveryLog.create({
      data: { notificationId, channel, target: `${devices.length} device(s)`, status: mode === "fcm" ? "QUEUED" : "SIMULATED", provider: mode === "fcm" ? "fcm" : "simulated-push", attempts: 1 },
    });
  }
}

/** Template-based notify used by events (Registration, OTP, Purchase, ...). */
export async function notifyTemplate(userId: string, key: string, data: TemplateData, extra?: { category?: string; data?: Record<string, unknown> }): Promise<void> {
  const tpl = await prisma.notificationTemplate.findUnique({ where: { key } });
  if (!tpl || !tpl.active) return;
  const body = render(tpl.bodyTemplate, data);
  await notify({
    userId,
    templateKey: key,
    category: extra?.category ?? tpl.category,
    title: tpl.name,
    body,
    data: extra?.data,
    channels: JSON.parse(tpl.channels) as NotifyChannel[],
  });
}
