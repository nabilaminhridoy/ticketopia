import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireUser, sha256, generateOtp } from "@/server/auth";
import { z } from "zod";
import { audit } from "@/server/audit";
import { notify, notifyTemplate } from "@/server/notifications";

const updateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  phone: z.string().regex(/^\+?\d{10,15}$/).nullable().optional(),
  avatarFileId: z.string().optional(),
  prefs: z.record(z.record(z.boolean())).optional(),
});

/** GET/PATCH /api/profile — profile read & update, notification preferences. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const full = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true, name: true, email: true, phone: true, emailVerifiedAt: true, phoneVerifiedAt: true,
        role: true, createdAt: true, notificationPref: true, sellerProfile: true,
      },
    });
    return ok({ user: full });
  });
}

export async function PATCH(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const input = updateSchema.parse(await req.json());

    if (input.prefs) {
      const existing = await prisma.notificationPreference.findUnique({ where: { userId: user.id } });
      const current = existing ? (JSON.parse(existing.prefs) as Record<string, Record<string, boolean>>) : {};
      // Deep-merge per category/channel so partial patches are safe.
      const merged: Record<string, Record<string, boolean>> = { ...current };
      for (const [cat, channels] of Object.entries(input.prefs)) {
        merged[cat] = { ...(merged[cat] ?? {}), ...channels };
      }
      await prisma.notificationPreference.upsert({
        where: { userId: user.id },
        update: { prefs: JSON.stringify(merged) },
        create: { userId: user.id, prefs: JSON.stringify(merged) },
      });
    }
    const data: Record<string, unknown> = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.phone !== undefined) {
      if (user.phone && input.phone && user.phone !== input.phone) {
        data.phone = input.phone;
        data.phoneVerifiedAt = null; // re-verification required on change
      } else if (input.phone) {
        data.phone = input.phone;
      }
    }
    if (input.avatarFileId) {
      const f = await prisma.fileObject.findUnique({ where: { id: input.avatarFileId } });
      if (!f || (f.ownerUserId && f.ownerUserId !== user.id)) throw new BusinessError("Invalid avatar file", { status: 400 });
      data.avatarFileId = input.avatarFileId;
    }
    await prisma.user.update({ where: { id: user.id }, data });
    await audit({ actorId: user.id, action: "PROFILE_UPDATED", entityType: "User", entityId: user.id });

    // If a new phone was set, start phone verification automatically
    if (data.phone) {
      const otp = generateOtp();
      await prisma.otpCode.create({
        data: { userId: user.id, channel: "PHONE", purpose: "VERIFY_PHONE", codeHash: sha256(otp), expiresAt: new Date(Date.now() + 10 * 60000) },
      });
      await notifyTemplate(user.id, "auth.otp", { code: otp, name: user.name });
      await notify({ userId: user.id, category: "SECURITY", title: "Verify your phone", body: "A verification code was generated for your new phone number." });
    }
    return ok({ updated: true });
  });
}

export const dynamic = "force-dynamic";
