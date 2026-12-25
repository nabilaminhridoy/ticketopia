import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { z } from "zod";
import { audit } from "@/server/audit";
import { requireAdmin } from "@/server/auth";

/** POST /api/contact — public contact form → support queue. */
const postSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().max(160),
  subject: z.string().min(2).max(150),
  message: z.string().min(10).max(4000),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`contact:${ip}`, 5, 3600000);
    const input = postSchema.parse(await req.json());
    const record = await prisma.contactMessage.create({ data: input });
    await audit({ action: "CONTACT_MESSAGE_RECEIVED", entityType: "ContactMessage", entityId: record.id, ip });
    return ok({ received: true });
  });
}

/** PATCH /api/contact — admin updates support message status. */
const patchSchema = z.object({ id: z.string(), status: z.enum(["NEW", "READ", "ARCHIVED"]) });

export async function PATCH(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const input = patchSchema.parse(await req.json());
    const updated = await prisma.contactMessage.update({ where: { id: input.id }, data: { status: input.status } }).catch(() => null);
    if (!updated) throw new BusinessError("Message not found", { status: 404 });
    await audit({ actorId: admin.id, actorRole: admin.role, action: "SUPPORT_MESSAGE_UPDATED", entityType: "ContactMessage", entityId: input.id, meta: { status: input.status } });
    return ok({ updated: true });
  });
}

export const dynamic = "force-dynamic";
