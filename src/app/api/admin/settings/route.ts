import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireAdmin, requireRole } from "@/server/auth";
import { z } from "zod";
import { audit } from "@/server/audit";
import { setSetting } from "@/server/audit";

/** GET /api/admin/settings — system settings + contact inbox + delivery logs. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(req.url);
    const view = url.searchParams.get("view") ?? "settings";
    if (view === "audit") {
      await requireAdmin();
      const events = await prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 150 });
      return ok({ auditEvents: events });
    }
    if (view === "notifications") {
      const logs = await prisma.notificationDeliveryLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
      const contact = await prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
      const stats = await prisma.notificationDeliveryLog.groupBy({ by: ["channel", "status"], _count: { _all: true } });
      return ok({ deliveryLogs: logs, contactMessages: contact, channelStats: stats });
    }
    const settings = await prisma.setting.findMany({ orderBy: { key: "asc" } });
    return ok({ settings });
  });
}

const schema = z.object({
  key: z.string().min(1).max(80),
  value: z.unknown(),
  description: z.string().max(300).optional(),
});

/** PUT /api/admin/settings — update a system setting (audited). */
export async function PUT(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const input = schema.parse(await req.json());
    if (input.key === "fee_policy") {
      const v = input.value as { version?: string; minFee?: number; rate?: number };
      if (!v || typeof v.minFee !== "number" || typeof v.rate !== "number" || v.minFee < 0 || v.rate <= 0 || v.rate > 0.5) {
        throw new BusinessError("fee_policy requires numeric minFee ≥ 0 and 0 < rate ≤ 0.5");
      }
    }
    await setSetting(input.key, input.value, admin.id, input.description);
    await audit({ actorId: admin.id, actorRole: admin.role, action: "SETTING_UPDATED", entityType: "Setting", entityId: input.key, meta: { value: input.value } });
    return ok({ updated: true });
  });
}

export const dynamic = "force-dynamic";
