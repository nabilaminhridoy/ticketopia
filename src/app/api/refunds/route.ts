import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { requestRefund } from "@/server/refunds";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { saveUpload } from "@/server/storage";

const schema = z.object({
  transactionId: z.string(),
  problemCategory: z.string().min(2).max(80),
  incidentAt: z.string().optional(),
  description: z.string().min(10).max(2000),
});

/** POST /api/refunds - buyer refund request (online copy only; multipart for video evidence). */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = clientIp(req);
    rateLimit(`refund:${ip}`, 6, 3600000);
    const user = await requireUser();

    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await req.formData();
      let videoFileId: string | undefined;
      const video = form.get("video");
      // Check ownership before anything is written to storage
      const own = await prisma.transaction.findFirst({ where: { id: String(form.get("transactionId")), buyerId: user.id }, select: { id: true } });
      if (!own) throw new BusinessError("Not authorized", { status: 403 });
      if (video instanceof File) videoFileId = (await saveUpload(video, user.id)).id;
      const request = await requestRefund({
        transactionId: String(form.get("transactionId")),
        requesterId: user.id,
        problemCategory: String(form.get("problemCategory")),
        incidentAt: form.get("incidentAt") ? new Date(String(form.get("incidentAt"))) : null,
        description: String(form.get("description")),
        videoFileId,
        evidence: {},
      });
      return ok({ refundId: request.id, code: request.code, status: request.status });
    }

    const input = schema.parse(await req.json());
    const request = await requestRefund({
      transactionId: input.transactionId,
      requesterId: user.id,
      problemCategory: input.problemCategory,
      incidentAt: input.incidentAt ? new Date(input.incidentAt) : null,
      description: input.description,
    });
    return ok({ refundId: request.id, code: request.code, status: request.status });
  });
}

/** GET /api/refunds - my refund requests. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const refunds = await prisma.refundRequest.findMany({
      where: { requesterId: user.id },
      orderBy: { createdAt: "desc" },
      include: { transaction: { select: { code: true } }, refundTxns: true },
    });
    return ok({ refunds });
  });
}

export const dynamic = "force-dynamic";
