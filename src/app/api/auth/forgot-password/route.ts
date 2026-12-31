import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp } from "@/server/api";
import { generateOtp, sha256 } from "@/server/auth";
import { z } from "zod";
import { ATTEMPT_WINDOW_MS, MAX_ATTEMPTS, OTP_TTL_SECONDS, parseIdentifier } from "@/lib/validation";
import { audit } from "@/server/audit";

const schema = z.object({ identifier: z.string().trim().min(3).max(160) });

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`forgot:${ip}`, 30, ATTEMPT_WINDOW_MS);
    const id = parseIdentifier(schema.parse(await req.json()).identifier);
    rateLimit(`forgot-account:${id.key}`, MAX_ATTEMPTS, ATTEMPT_WINDOW_MS);
    const found = await prisma.user.findUnique({ where: id.where });
    // An unverified number may belong to someone else, so it can never reset a password
    const user = found && (id.channel === "EMAIL" || found.phoneVerifiedAt) ? found : null;

    // Uniform response regardless of account existence (no user enumeration).
    if (user) {
      const code = generateOtp();
      await prisma.otpCode.create({
        data: { userId: user.id, channel: id.channel, purpose: "PASSWORD_RESET", codeHash: sha256(code), expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000) },
      });
      // Simulated delivery: a signed-out user cannot read an in-app inbox
      const mode = (id.channel === "SMS" ? process.env.NOTIFY_SMS_MODE : process.env.NOTIFY_EMAIL_MODE) || "simulated";
      if (mode === "simulated") console.log(`[simulated ${id.channel}] PASSWORD_RESET code for ${id.key}: ${code}`);
      await audit({ actorId: user.id, action: "PASSWORD_RESET_REQUESTED", entityType: "User", entityId: user.id, ip });
    }
    return ok({ sent: true, message: "If the account exists, a reset code has been sent (see the server log in simulated mode)." });
  });
}

export const dynamic = "force-dynamic";
