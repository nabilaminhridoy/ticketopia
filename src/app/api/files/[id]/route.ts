import { handle, BusinessError, ok } from "@/server/api";
import { getSessionUser, requestContext } from "@/server/auth";
import { verifyFileToken, streamFile, signFileToken } from "@/server/storage";
import { prisma } from "@/lib/db";

/**
 * GET /api/files/[id]?token=... - signed, short-lived private download.
 * Ownership rules: owner, buyer of the transaction (digital deliverable), or admin.
 */
/** Reviewing other people's documents is an admin panel power. */
async function canReviewFiles(role: string) {
  return (role === "ADMIN" || role === "SUPER_ADMIN") && (await requestContext()) !== "user";
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const url = new URL(req.url);
    const token = url.searchParams.get("token");

    const user = await getSessionUser();
    const file = await prisma.fileObject.findUnique({ where: { id } });
    if (!file) throw new BusinessError("File not found", { status: 404 });

    // Authorized paths:
    // 1. Valid signed token (already issued after ownership check)
    // 2. File owner
    // 3. Admin
    // 4. Buyer whose transaction delivered this file (digitalFileId)
    // 5. Staff reviewing KYC/ticket documents (admin-only)
    if (token) {
      if (!verifyFileToken(id, token)) throw new BusinessError("Invalid or expired link", { status: 403 });
      return streamFile(id);
    }
    if (!user) throw new BusinessError("Authentication required", { status: 401 });
    if (user.id === file.ownerUserId || (await canReviewFiles(user.role))) {
      return streamFile(id);
    }
    const txn = await prisma.fulfillmentRecord.findFirst({ where: { digitalFileId: id }, include: { transaction: true } });
    if (txn && txn.transaction.buyerId === user.id) {
      await prisma.fulfillmentRecord.update({ where: { id: txn.id }, data: { downloadCount: { increment: 1 } } });
      return streamFile(id);
    }
    throw new BusinessError("Not authorized for this file", { status: 403 });
  });
}

/** POST /api/files/[id] - issue a fresh signed URL for an owned file. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const user = await getSessionUser();
    if (!user) throw new BusinessError("Authentication required", { status: 401 });
    const file = await prisma.fileObject.findUnique({ where: { id } });
    if (!file) throw new BusinessError("File not found", { status: 404 });
    if (file.ownerUserId !== user.id && !(await canReviewFiles(user.role))) {
      const txn = await prisma.fulfillmentRecord.findFirst({ where: { digitalFileId: id }, include: { transaction: true } });
      if (!txn || txn.transaction.buyerId !== user.id) throw new BusinessError("Not authorized", { status: 403 });
    }
    const token = signFileToken(id, 300);
    return ok({ url: `/api/files/${id}?token=${token}`, expiresIn: 300 });
  });
}

export const dynamic = "force-dynamic";
