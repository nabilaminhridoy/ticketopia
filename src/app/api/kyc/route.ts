import { prisma } from "@/lib/db";
import { handle, ok, BusinessError, rateLimit, clientIp } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";
import { saveUpload } from "@/server/storage";
import { audit } from "@/server/audit";
import { notify } from "@/server/notifications";
import { DOC_TYPES } from "@/lib/enums";

const submitSchema = z.object({
  docType: z.enum(DOC_TYPES),
  docNumber: z.string().min(4).max(40),
});

/** POST /api/kyc - seller identity verification submission (multipart). */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`kyc:${ip}`, 6, 3600000);
    const user = await requireUser();

    const form = await req.formData();
    const parsed = submitSchema.parse({
      docType: form.get("docType"),
      docNumber: form.get("docNumber"),
    });
    const front = form.get("docFront");
    const back = form.get("docBack");
    const selfie = form.get("selfie");
    if (!(front instanceof File) || !(selfie instanceof File)) {
      throw new BusinessError("Document front image and live selfie are required");
    }
    if (back && !(back instanceof File)) throw new BusinessError("Invalid back image");

    const frontSaved = await saveUpload(front, user.id);
    const selfieSaved = await saveUpload(selfie, user.id);
    const backSaved = back instanceof File ? await saveUpload(back, user.id) : null;

    const mask = (v: string) => `${v.slice(0, 4)}${"*".repeat(Math.max(2, v.length - 7))}${v.slice(-3)}`;
    const record = await prisma.identityVerification.create({
      data: {
        userId: user.id,
        docType: parsed.docType,
        docNumberMasked: mask(parsed.docNumber),
        docFrontFileId: frontSaved.id,
        docBackFileId: backSaved?.id ?? null,
        selfieFileId: selfieSaved.id,
        status: "PENDING",
      },
    });
    await prisma.sellerProfile.upsert({
      where: { userId: user.id },
      update: { status: "SUBMITTED", submittedAt: new Date(), nidMasked: mask(parsed.docNumber) },
      create: { userId: user.id, status: "SUBMITTED", submittedAt: new Date(), nidMasked: mask(parsed.docNumber) },
    });
    await notify({ userId: user.id, category: "VERIFICATION", title: "KYC submitted", body: "Your seller identity verification was submitted and is pending trust-team review." });
    await audit({ actorId: user.id, action: "KYC_SUBMITTED", entityType: "IdentityVerification", entityId: record.id, ip, meta: { docType: parsed.docType } });
    return ok({ submitted: true, verificationId: record.id });
  });
}

export const dynamic = "force-dynamic";
