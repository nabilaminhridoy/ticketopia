import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { sha256, createSession } from "@/server/auth";
import { z } from "zod";
import { audit } from "@/server/audit";

const schema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/),
  purpose: z.enum(["VERIFY_EMAIL", "VERIFY_PHONE", "PASSWORD_RESET"]).default("VERIFY_EMAIL"),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`otp:${ip}`, 12, 600000);
    const input = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user) throw new BusinessError("Invalid code", { status: 400 });

    const record = await prisma.otpCode.findFirst({
      where: { userId: user.id, purpose: input.purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!record) throw new BusinessError("No valid code found — request a new one");
    if (record.attempts >= 5) throw new BusinessError("Too many attempts — request a new code");
    if (record.codeHash !== sha256(input.code)) {
      await prisma.otpCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      throw new BusinessError("Incorrect code", { code: "OTP_INVALID" });
    }

    await prisma.otpCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } });
    if (input.purpose === "VERIFY_EMAIL") {
      await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    }

    // Log the user in after verification (registration flow).
    await createSession(user.id, ip, req.headers.get("user-agent") ?? undefined);
    await audit({ actorId: user.id, action: "EMAIL_VERIFIED", entityType: "User", entityId: user.id, ip });
    return ok({ verified: true, redirect: user.role === "USER" ? "/dashboard" : "/admin" });
  });
}

export const dynamic = "force-dynamic";
