import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp } from "@/server/api";
import { generateOtp, sha256 } from "@/server/auth";
import { z } from "zod";
import { notifyTemplate } from "@/server/notifications";
import { audit } from "@/server/audit";

const schema = z.object({ email: z.string().email() });

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`forgot:${ip}`, 5, 600000);
    const { email } = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    // Uniform response regardless of account existence (no user enumeration).
    if (user) {
      const code = generateOtp();
      await prisma.otpCode.create({
        data: { userId: user.id, channel: "EMAIL", purpose: "PASSWORD_RESET", codeHash: sha256(code), expiresAt: new Date(Date.now() + 15 * 60000) },
      });
      await notifyTemplate(user.id, "auth.otp", { code, name: user.name });
      await audit({ actorId: user.id, action: "PASSWORD_RESET_REQUESTED", entityType: "User", entityId: user.id, ip });
    }
    return ok({ sent: true, message: "If the account exists, a reset code has been sent (check in-app notifications in simulated mode)." });
  });
}

export const dynamic = "force-dynamic";
