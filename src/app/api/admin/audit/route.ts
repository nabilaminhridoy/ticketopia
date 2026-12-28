import { prisma } from "@/lib/db";
import { handle, ok } from "@/server/api";
import { requireRole } from "@/server/auth";

/** GET /api/admin/audit - global audit records (super admin sees all; admin sees platform actions). */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireRole("ADMIN", "SUPER_ADMIN");
    const url = new URL(req.url);
    const take = Math.min(Number(url.searchParams.get("take") ?? 100), 200);
    const actionFilter = url.searchParams.get("action");
    const events = await prisma.auditEvent.findMany({
      where: actionFilter ? { action: { contains: actionFilter, mode: "insensitive" } } : {},
      orderBy: { createdAt: "desc" },
      take,
      include: { actor: user.role === "SUPER_ADMIN" ? { select: { name: true, email: true, role: true } } : undefined } as never,
    });
    return ok({ events });
  });
}

export const dynamic = "force-dynamic";
