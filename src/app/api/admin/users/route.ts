import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireAdmin } from "@/server/auth";
import { z } from "zod";
import { audit } from "@/server/audit";
import { notify } from "@/server/notifications";

const patchSchema = z.object({
  userId: z.string(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  role: z.enum(["USER", "ADMIN", "SUPER_ADMIN"]).optional(),
});

/** GET /api/admin/users — user directory with KYC/seller status. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(req.url);
    const q = url.searchParams.get("q") ?? "";
    const users = await prisma.user.findMany({
      where: q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }, { phone: { contains: q, mode: "insensitive" } }] } : {},
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true, name: true, email: true, phone: true, role: true, status: true,
        emailVerifiedAt: true, phoneVerifiedAt: true, createdAt: true,
        sellerProfile: { select: { status: true } },
        _count: { select: { buyerTransactions: true, sellerTransactions: true } },
      },
    });
    return ok({ users });
  });
}

/** PATCH /api/admin/users — suspend/activate, change role (SUPER_ADMIN only for roles). */
export async function PATCH(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const input = patchSchema.parse(await req.json());
    const target = await prisma.user.findUnique({ where: { id: input.userId } });
    if (!target) throw new BusinessError("User not found", { status: 404 });
    if (input.role && admin.role !== "SUPER_ADMIN") {
      throw new BusinessError("Only super admins can change roles", { status: 403 });
    }
    if (target.role !== "USER" && admin.role !== "SUPER_ADMIN") {
      throw new BusinessError("Only super admins can change administrator accounts", { status: 403 });
    }
    if (target.id === admin.id && (input.status === "SUSPENDED" || input.role)) {
      throw new BusinessError("You cannot modify your own account", { status: 400 });
    }
    await prisma.user.update({
      where: { id: target.id },
      data: { status: input.status, role: input.role },
    });
    if (input.status === "SUSPENDED") {
      await prisma.session.deleteMany({ where: { userId: target.id } });
    }
    await notify({ userId: target.id, category: "SECURITY", title: "Account updated", body: `Your account was updated by an administrator (${input.status ?? input.role ?? "change"}).` });
    await audit({ actorId: admin.id, actorRole: admin.role, action: "ADMIN_USER_UPDATED", entityType: "User", entityId: target.id, meta: { status: input.status, role: input.role } });
    return ok({ updated: true });
  });
}

export const dynamic = "force-dynamic";
