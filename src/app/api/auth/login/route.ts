import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { requestContext, verifyPassword } from "@/server/auth";
import { z } from "zod";
import { sendOtp } from "@/server/otp";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`login:${ip}`, 10, 300000); // brute-force guard

    const input = loginSchema.parse(await req.json());
    rateLimit(`login-account:${input.email.toLowerCase()}`, 10, 900000); // per account, whatever the IP
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });

    // Uniform failure - do not leak whether the email exists.
    const valid = user ? await verifyPassword(input.password, user.passwordHash) : false;
    if (!user || !valid) throw new BusinessError("Invalid email or password", { status: 401 });

    if (user.status !== "ACTIVE") throw new BusinessError("Account suspended. Contact support.", { status: 403 });

    const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
    if (((await requestContext()) === "admin") !== isAdmin) throw new BusinessError("Invalid email or password", { status: 401 });

    // No session yet: every login needs a one-time code
    const code = await sendOtp(user, "LOGIN", "EMAIL");
    return ok({ otpRequired: true, demoCode: code });
  });
}

export const dynamic = "force-dynamic";
