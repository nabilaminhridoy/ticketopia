import { handle, ok } from "@/server/api";
import { getSessionUser } from "@/server/auth";
import { prisma } from "@/lib/db";

/** GET /api/auth/session — current session user (idempotent, safe for client refresh). */
export async function GET() {
  return handle(async () => {
    const user = await getSessionUser();
    if (!user) return ok({ user: null });
    const sellerProfile = await prisma.sellerProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
    return ok({ user: { ...user, sellerStatus: sellerProfile?.status ?? "NONE" } });
  });
}

export const dynamic = "force-dynamic";
