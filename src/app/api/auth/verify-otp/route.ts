import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { createSession, requestContext } from "@/server/auth";
import { consumeOtp, clearChallenge } from "@/server/otp";
import { z } from "zod";
import { audit } from "@/server/audit";

const schema = z.object({ code: z.string().regex(/^\d{6}$/) });

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`otp:${ip}`, 30, 900000);
    const { code } = schema.parse(await req.json());
    const { userId, purpose, channel } = await consumeOtp(code);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.status !== "ACTIVE") throw new BusinessError("Account suspended", { status: 403 });
    const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
    if (purpose === "LOGIN" && ((await requestContext()) === "admin") !== isAdmin) throw new BusinessError("Not allowed", { status: 403 });

    await prisma.user.update({ where: { id: userId }, data: channel === "SMS" ? { phoneVerifiedAt: new Date() } : { emailVerifiedAt: new Date() } });

    // Sessions start at login, or for a new buyer/seller confirming their email
    if (purpose === "LOGIN" || (purpose === "VERIFY_EMAIL" && !isAdmin)) {
      await createSession(userId, ip, req.headers.get("user-agent") ?? undefined);
    }
    await clearChallenge();
    await audit({ actorId: userId, actorRole: user.role, action: purpose === "LOGIN" ? "USER_LOGIN" : `${channel}_VERIFIED`, entityType: "User", entityId: userId, ip });
    return ok({ verified: true });
  });
}

export const dynamic = "force-dynamic";
