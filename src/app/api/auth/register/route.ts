import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { hashPassword, generateOtp, sha256, createSession, verifyPassword } from "@/server/auth";
import { z } from "zod";
import { notify, notifyTemplate } from "@/server/notifications";
import { audit } from "@/server/audit";

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().max(160),
  phone: z.string().regex(/^\+?\d{10,15}$/).optional(),
  password: z.string().min(8).regex(/[a-zA-Z]/, "Password must contain a letter").regex(/\d/, "Password must contain a number"),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`register:${ip}`, 5, 600000);

    const body = await req.json();
    const input = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (existing) throw new BusinessError("An account with this email already exists");

    const user = await prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        name: input.name,
        phone: input.phone ?? null,
        passwordHash: await hashPassword(input.password),
        role: "USER",
      },
    });
    await prisma.notificationPreference.create({ data: { userId: user.id, prefs: "{}" } });

    // Email OTP (email verification required before buying)
    const code = generateOtp();
    await prisma.otpCode.create({
      data: { userId: user.id, channel: "EMAIL", purpose: "VERIFY_EMAIL", codeHash: sha256(code), expiresAt: new Date(Date.now() + 10 * 60000) },
    });
    await notifyTemplate(user.id, "auth.otp", { code, name: user.name });
    await notifyTemplate(user.id, "auth.welcome", { name: user.name });
    await audit({ actorId: user.id, action: "USER_REGISTERED", entityType: "User", entityId: user.id, ip });

    return ok({ userId: user.id, email: user.email, message: "Account created. Verify your email with the 6-digit code." });
  });
}

export const dynamic = "force-dynamic";
