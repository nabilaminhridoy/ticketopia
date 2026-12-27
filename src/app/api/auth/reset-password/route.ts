import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { hashPassword, sha256 } from "@/server/auth";
import { z } from "zod";
import { strongPassword } from "@/lib/validation";
import { audit } from "@/server/audit";
import { notify } from "@/server/notifications";

const schema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/),
  password: strongPassword,
});

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`reset:${ip}`, 8, 600000);
    const input = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user) throw new BusinessError("Invalid code or account", { status: 400 });

    const record = await prisma.otpCode.findFirst({
      where: { userId: user.id, purpose: "PASSWORD_RESET", consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    // Five attempts per code
    const attempt = record && (await prisma.otpCode.updateMany({ where: { id: record.id, attempts: { lt: 5 } }, data: { attempts: { increment: 1 } } }));
    if (!record || attempt?.count !== 1 || record.codeHash !== sha256(input.code)) {
      throw new BusinessError("Invalid or expired code");
    }
    await prisma.$transaction([
      prisma.otpCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } }),
      prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.password) } }),
      prisma.session.deleteMany({ where: { userId: user.id } }), // invalidate all sessions
    ]);
    await notify({ userId: user.id, category: "SECURITY", title: "Password changed", body: "Your password was reset. All sessions were signed out. If this was not you, contact support immediately." });
    await audit({ actorId: user.id, action: "PASSWORD_RESET_COMPLETED", entityType: "User", entityId: user.id, ip });
    return ok({ reset: true });
  });
}

export const dynamic = "force-dynamic";
