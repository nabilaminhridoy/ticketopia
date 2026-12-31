import { prisma } from "@/lib/db";
import { handle, ok, BusinessError, rateLimit } from "@/server/api";
import { requireUser, verifyPassword } from "@/server/auth";
import { z } from "zod";
import { ageOn } from "@/lib/kyc";
import { bdPhone, ATTEMPT_WINDOW_MS, MAX_ATTEMPTS } from "@/lib/validation";
import { audit } from "@/server/audit";

const updateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  phone: bdPhone.nullable().optional(),
  currentPassword: z.string().max(200).optional(),
  dateOfBirth: z.iso.date().optional(),
  avatarFileId: z.string().optional(),
  prefs: z.record(z.string(), z.record(z.string(), z.boolean())).optional(),
});

/** GET/PATCH /api/profile - profile read & update, notification preferences. */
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
    if (input.dateOfBirth) {
      const age = ageOn(new Date(input.dateOfBirth));
      if (age < 0 || age > 120) throw new BusinessError("Enter a valid date of birth");
      data.dateOfBirth = new Date(input.dateOfBirth);
    }
    // Name and date of birth are what was checked against the documents, so they lock
    const locked = await prisma.identityVerification.findFirst({ where: { userId: user.id, status: { in: ["PENDING", "APPROVED"] } } });
    if (locked) {
      const current = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      const born = current.dateOfBirth?.toISOString().slice(0, 10);
      if ((input.name !== undefined && input.name !== current.name) || (input.dateOfBirth && born && input.dateOfBirth !== born)) {
        throw new BusinessError("Name and date of birth are locked after identity verification is submitted");
      }
    }
    if (input.phone) {
      const owner = await prisma.user.findUnique({ where: { phone: input.phone } });
      if (owner && owner.id !== user.id) throw new BusinessError("An account with this phone number already exists");
    }
    if (input.phone && input.phone !== user.phone) {
      rateLimit(`phone-change:${user.id}`, MAX_ATTEMPTS, ATTEMPT_WINDOW_MS);
      const account = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      if (!(await verifyPassword(input.currentPassword ?? "", account.passwordHash))) {
        throw new BusinessError("Enter your current password to change your phone number", { status: 403 });
      }
    }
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

    return ok({ updated: true });
  });
}

export const dynamic = "force-dynamic";
