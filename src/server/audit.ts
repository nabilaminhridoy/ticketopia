import "server-only";
import { prisma } from "@/lib/db";

type AuditInput = {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  ip?: string | null;
  userAgent?: string | null;
  meta?: Record<string, unknown>;
};

/** Append-only audit trail. Never throws into business flow. */
export async function audit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditEvent.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        ip: input.ip ?? null,
        userAgent: input.userAgent?.slice(0, 250) ?? null,
        meta: JSON.stringify(input.meta ?? {}),
      },
    });
  } catch (err) {
    console.error("[audit] failed to record event", input.action, err);
  }
}

export async function getSetting<T = unknown>(key: string, fallback: T): Promise<T> {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function setSetting(key: string, value: unknown, updatedBy?: string, description?: string): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    update: { value: JSON.stringify(value), updatedBy: updatedBy ?? null },
    create: { key, value: JSON.stringify(value), updatedBy: updatedBy ?? null, description: description ?? null },
  });
}
