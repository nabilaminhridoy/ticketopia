import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp } from "@/server/api";
import { createSession, verifyPassword } from "@/server/auth";
import { z } from "zod";
import { notifyTemplate } from "@/server/notifications";
import { audit } from "@/server/audit";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`login:${ip}`, 10, 300000); // brute-force guard

    const input = loginSchema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });

    // Uniform failure — do not leak whether the email exists.
    const valid = user ? await verifyPassword(input.password, user.passwordHash) : false;
    if (!user || !valid) throw Object.assign(new Error("Invalid email or password"), { status: 401 });

    if (user.status !== "ACTIVE") throw Object.assign(new Error("Account suspended. Contact support."), { status: 403 });

    await createSession(user.id, ip, req.headers.get("user-agent") ?? undefined);
    await audit({ actorId: user.id, actorRole: user.role, action: "USER_LOGIN", entityType: "User", entityId: user.id, ip });

    return ok({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: !!user.emailVerifiedAt },
      redirect: user.role === "ADMIN" || user.role === "SUPER_ADMIN" ? "/admin" : "/dashboard",
    });
  });
}

export const dynamic = "force-dynamic";
