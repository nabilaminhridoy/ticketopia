import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { hashPassword } from "@/server/auth";
import { z } from "zod";
import { personalEmail, bdPhone, strongPassword } from "@/lib/validation";
import { notify, notifyTemplate } from "@/server/notifications";
import { sendOtp } from "@/server/otp";
import { audit } from "@/server/audit";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: personalEmail,
  phone: bdPhone,
  password: strongPassword,
});

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`register:${ip}`, 5, 600000);

    const body = await req.json();
    const input = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (existing) throw new BusinessError("An account with this email already exists");

    if (await prisma.user.findUnique({ where: { phone: input.phone } })) throw new BusinessError("An account with this phone number already exists");

    const user = await prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        name: input.name,
        phone: input.phone,
        passwordHash: await hashPassword(input.password),
        role: "USER",
      },
    });
    await prisma.notificationPreference.create({ data: { userId: user.id, prefs: "{}" } });

    // Email verification code
    await sendOtp(user, "VERIFY_EMAIL", "EMAIL");
    await notifyTemplate(user.id, "auth.welcome", { name: user.name });
    await audit({ actorId: user.id, action: "USER_REGISTERED", entityType: "User", entityId: user.id, ip });

    return ok({ userId: user.id, email: user.email, message: "Account created. Verify your email with the 6-digit code." });
  });
}

export const dynamic = "force-dynamic";
