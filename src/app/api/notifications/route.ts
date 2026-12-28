import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";

/** GET /api/notifications - in-app inbox. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    const unreadOnly = url.searchParams.get("unread") === "1";
    const notifications = await prisma.notification.findMany({
      where: { userId: user.id, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const unread = await prisma.notification.count({ where: { userId: user.id, readAt: null } });
    return ok({ notifications, unread });
  });
}

const schema = z.object({ ids: z.array(z.string()).optional(), all: z.boolean().optional() });

/** POST /api/notifications - mark read (specific ids or all). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const input = schema.parse(await req.json());
    if (input.all) {
      await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
      return ok({ markedAll: true });
    }
    if (!input.ids?.length) throw new BusinessError("Provide notification ids or all=true");
    await prisma.notification.updateMany({ where: { id: { in: input.ids }, userId: user.id }, data: { readAt: new Date() } });
    return ok({ marked: input.ids.length });
  });
}

export const dynamic = "force-dynamic";
