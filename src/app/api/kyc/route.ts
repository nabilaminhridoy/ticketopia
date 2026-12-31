import { prisma } from "@/lib/db";
import { handle, ok, BusinessError, rateLimit, clientIp } from "@/server/api";
import { requireUser, hmacSign, constantTimeEquals } from "@/server/auth";
import { sessionSecret } from "@/server/secret";
import { z } from "zod";
import { saveUpload } from "@/server/storage";
import { audit } from "@/server/audit";
import { notify } from "@/server/notifications";
import { DOC_TYPES } from "@/lib/enums";
import { COUNTRIES, DOC_NAMES, NUMBER_RULES, ageOn, allowedDocTypes, needsBack, needsDates } from "@/lib/kyc";

const SELFIE_WINDOW_MS = 5 * 60000;
const sign = (userId: string, expires: string) => hmacSign(`selfie.${userId}.${expires}`, sessionSecret());

const submitSchema = z.object({
  nationality: z.string().refine((v) => v in COUNTRIES, "Select a nationality"),
  docType: z.enum(DOC_TYPES),
  docNumber: z.string().trim().max(20),
  issueDate: z.iso.date().optional(),
  expiryDate: z.iso.date().optional(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0),
  selfieToken: z.string().max(200),
});

/** GET - short-lived token, issued when the person opens the live camera. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const expires = String(Date.now() + SELFIE_WINDOW_MS);
    return ok({ selfieToken: `${expires}.${sign(user.id, expires)}` });
  });
}

/** POST - seller identity verification submission (multipart). */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    const user = await requireUser();
    rateLimit(`kyc:${user.id}`, 6, 3600000);

    const form = await req.formData();
    const text = (k: string) => (typeof form.get(k) === "string" && form.get(k) !== "" ? form.get(k) : undefined);
    if (!text("latitude") || !text("longitude")) throw new BusinessError("Location is required for the live selfie");
    const input = submitSchema.parse(Object.fromEntries(
      ["nationality", "docType", "docNumber", "issueDate", "expiryDate", "latitude", "longitude", "accuracy", "selfieToken"].map((k) => [k, text(k)])
    ));

    const [expires, signature] = input.selfieToken.split(".");
    if (!signature || !constantTimeEquals(signature, sign(user.id, expires)) || Number(expires) < Date.now()) {
      throw new BusinessError("The live selfie has expired. Please take it again.");
    }

    // Name and date of birth always come from the account, never from the request
    const account = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { name: true, dateOfBirth: true } });
    if (!account.dateOfBirth) throw new BusinessError("Add your date of birth in your profile first");
    if (!allowedDocTypes(input.nationality, ageOn(account.dateOfBirth)).includes(input.docType)) {
      throw new BusinessError("This document type is not accepted for your age and nationality");
    }
    const rule = NUMBER_RULES[input.docType];
    if (!new RegExp(`^${rule.pattern}$`).test(input.docNumber)) {
      throw new BusinessError(`${DOC_NAMES[input.docType]} number must be ${rule.hint}`);
    }
    const today = new Date().toISOString().slice(0, 10);
    if (needsDates(input.docType)) {
      if (!input.issueDate || !input.expiryDate) throw new BusinessError("Issue date and expiry date are required");
      if (input.issueDate > today) throw new BusinessError("Issue date cannot be in the future");
      if (input.expiryDate <= today || input.expiryDate <= input.issueDate) throw new BusinessError("This document has expired or its dates are wrong");
    }

    const front = form.get("docFront");
    const back = form.get("docBack");
    const selfie = form.get("selfie");
    if (!(front instanceof File)) throw new BusinessError("The front of your document is required");
    if (needsBack(input.docType) && !(back instanceof File)) throw new BusinessError("The back of your document is required");
    if (!(selfie instanceof File) || selfie.type !== "image/jpeg") throw new BusinessError("A live selfie is required");

    const open = await prisma.identityVerification.findFirst({ where: { userId: user.id, status: { in: ["PENDING", "APPROVED"] } } });
    if (open) throw new BusinessError("Your identity verification is already submitted", { status: 409 });

    const frontSaved = await saveUpload(front, user.id);
    const backSaved = needsBack(input.docType) ? await saveUpload(back as File, user.id) : null;
    const selfieSaved = await saveUpload(selfie, user.id);

    const n = input.docNumber;
    const masked = `${n.slice(0, 4)}${"*".repeat(Math.max(2, n.length - 7))}${n.slice(-3)}`;
    const record = await prisma.identityVerification.create({
      data: {
        userId: user.id,
        fullName: account.name,
        dateOfBirth: account.dateOfBirth,
        nationality: input.nationality,
        docType: input.docType,
        docNumberMasked: masked,
        issueDate: needsDates(input.docType) ? new Date(input.issueDate!) : null,
        expiryDate: needsDates(input.docType) ? new Date(input.expiryDate!) : null,
        docFrontFileId: frontSaved.id,
        docBackFileId: backSaved?.id ?? null,
        selfieFileId: selfieSaved.id,
        selfieLatitude: input.latitude,
        selfieLongitude: input.longitude,
        selfieAccuracyM: input.accuracy,
        selfieCapturedAt: new Date(),
        status: "PENDING",
      },
    });
    const profile = { status: "SUBMITTED", submittedAt: new Date(), nidMasked: masked };
    await prisma.sellerProfile.upsert({ where: { userId: user.id }, update: profile, create: { userId: user.id, ...profile } });
    await notify({ userId: user.id, category: "VERIFICATION", title: "KYC submitted", body: "Your seller identity verification was submitted and is pending trust-team review." });
    await audit({ actorId: user.id, action: "KYC_SUBMITTED", entityType: "IdentityVerification", entityId: record.id, ip, meta: { docType: input.docType } });
    return ok({ submitted: true, verificationId: record.id });
  });
}

export const dynamic = "force-dynamic";
