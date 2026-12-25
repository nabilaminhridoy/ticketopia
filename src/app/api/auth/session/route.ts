import { handle, ok, BusinessError } from "@/server/api";
import { getSessionUser, generateOtp, sha256, requireUser } from "@/server/auth";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { notifyTemplate } from "@/server/notifications";
import { audit } from "@/server/audit";

/** GET /api/auth/session — current session user (idempotent, safe for client refresh). */
export async function GET() {
  return handle(async () => {
    const user = await getSessionUser();
    if (!user) return ok({ user: null });
    const sellerProfile = await prisma.sellerProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
    return ok({ user: { ...user, sellerStatus: sellerProfile?.status ?? "NONE" } });
  });
}

/** POST /api/auth/session — generic OTP actions: send / verify / verify-phone. */
const otpAction = z.object({
  action: z.enum(["send", "verify"]),
  purpose: z.enum(["VERIFY_EMAIL", "VERIFY_PHONE", "PASSWORD_RESET"]),
  code: z.string().regex(/^\d{6}$/).optional(),
});

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const { action, purpose, code } = otpAction.parse(await req.json());

    if (action === "send") {
      const latest = await prisma.otpCode.findFirst({
        where: { userId: user.id, purpose },
        orderBy: { createdAt: "desc" },
      });
      if (latest && Date.now() - latest.createdAt.getTime() < 60000) {
        throw new BusinessError("Please wait 60 seconds before requesting another code", { code: "OTP_THROTTLED" });
      }
      const otp = generateOtp();
      await prisma.otpCode.create({
        data: { userId: user.id, channel: purpose === "VERIFY_PHONE" ? "PHONE" : "EMAIL", purpose, codeHash: sha256(otp), expiresAt: new Date(Date.now() + 10 * 60000) },
      });
      await notifyTemplate(user.id, "auth.otp", { code: otp, name: user.name });
      return ok({ sent: true, message: "Verification code sent. Simulated channels write the code to in-app notifications." });
    }

    if (!code) throw new BusinessError("Code is required");
    const record = await prisma.otpCode.findFirst({
      where: { userId: user.id, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!record) throw new BusinessError("No valid code found — request a new one");
    if (record.attempts >= 5) throw new BusinessError("Too many attempts — request a new code");
    if (record.codeHash !== sha256(code)) {
      await prisma.otpCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      throw new BusinessError("Incorrect code", { code: "OTP_INVALID" });
    }
    await prisma.otpCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } });

    if (purpose === "VERIFY_EMAIL") {
      await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    } else if (purpose === "VERIFY_PHONE") {
      if (!user.phone) throw new BusinessError("Add a phone number to your profile first");
      await prisma.user.update({ where: { id: user.id }, data: { phoneVerifiedAt: new Date() } });
    }
    await audit({ actorId: user.id, action: `OTP_VERIFIED_${purpose}`, entityType: "User", entityId: user.id });
    return ok({ verified: true, purpose });
  });
}

export const dynamic = "force-dynamic";
