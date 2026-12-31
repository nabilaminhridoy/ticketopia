import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, resetRateLimit, clientIp, BusinessError } from "@/server/api";
import { requestContext, hashPassword, verifyPassword } from "@/server/auth";
import { z } from "zod";
import { ATTEMPT_WINDOW_MS, MAX_ATTEMPTS, parseIdentifier } from "@/lib/validation";
import { sendOtp } from "@/server/otp";

const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(160),
  password: z.string().min(1),
});

let dummyHash: Promise<string> | undefined;

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`login:${ip}`, 30, ATTEMPT_WINDOW_MS); // one address may be shared by many people

    const input = loginSchema.parse(await req.json());
    const id = parseIdentifier(input.identifier);
    const user = await prisma.user.findUnique({ where: id.where });
    // Per account, so email and phone share the same five attempts
    const limitKey = `login-account:${user?.id ?? id.key}`;
    rateLimit(limitKey, MAX_ATTEMPTS, ATTEMPT_WINDOW_MS);

    // Uniform failure - do not leak whether the email exists.
    // Hash even when there is no account, so response time does not reveal which exist
    dummyHash ??= hashPassword("no-such-account");
    const valid = await verifyPassword(input.password, user?.passwordHash ?? (await dummyHash));
    if (!user || !valid) throw new BusinessError("Invalid email, phone or password", { status: 401 });

    if (user.status !== "ACTIVE") throw new BusinessError("Account suspended. Contact support.", { status: 403 });

    const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
    if ((await requestContext()) === "admin" && !isAdmin) throw new BusinessError("Invalid email, phone or password", { status: 401 });

    resetRateLimit(limitKey);

    // No session yet: every login needs a one-time code
    const code = await sendOtp(user, "LOGIN", id.channel);
    return ok({ otpRequired: true, demoCode: code, channel: id.channel });
  });
}

export const dynamic = "force-dynamic";
