import { assertNotOwn } from "@/server/conflict";
import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireAdmin } from "@/server/auth";
import { z } from "zod";
import { audit } from "@/server/audit";
import { notify } from "@/server/notifications";

const schema = z.object({
  verificationId: z.string(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  notes: z.string().max(1000).optional(),
});

/** POST /api/kyc/review - admin KYC decision. */
export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const input = schema.parse(await req.json());
    const record = await prisma.identityVerification.findUnique({ where: { id: input.verificationId } });
    if (!record) throw new BusinessError("Verification not found", { status: 404 });
    assertNotOwn(admin.id, record.userId);
    if (record.status !== "PENDING") throw new BusinessError("Verification already decided");

    await prisma.identityVerification.update({
      where: { id: record.id },
      data: { status: input.decision, reviewerId: admin.id, reviewNotes: input.notes ?? null, reviewedAt: new Date() },
    });
    await prisma.sellerProfile.update({
      where: { userId: record.userId },
      data: input.decision === "APPROVED"
        ? { status: "APPROVED", reviewedAt: new Date(), reviewerId: admin.id }
        : { status: "REJECTED", reviewedAt: new Date(), reviewerId: admin.id, notes: input.notes ?? null },
    });
    await notify({
      userId: record.userId,
      category: "VERIFICATION",
      title: `Identity verification ${input.decision.toLowerCase()}`,
      body: input.decision === "APPROVED"
        ? "Your seller identity is approved - you can now submit tickets and create listings."
        : `Your seller identity verification was rejected. ${input.notes ?? ""}`,
    });
    await audit({ actorId: admin.id, actorRole: admin.role, action: `KYC_${input.decision}`, entityType: "IdentityVerification", entityId: record.id, meta: { notes: input.notes } });
    return ok({ decided: true });
  });
}

export const dynamic = "force-dynamic";
