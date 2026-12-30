import { requestContext } from "@/server/auth";
import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";
import {
  executeDigitalDelivery, arrangeHandover, sellerAcknowledgeHandover,
  buyerConfirmReceipt, raiseDispute, providerConfirm, cancelTransaction,
} from "@/server/transactions";
import { saveUpload } from "@/server/storage";

const schema = z.object({
  action: z.enum(["DIGITAL_DELIVERY", "ARRANGE_HANDOVER", "SELLER_ACK", "BUYER_CONFIRM", "DISPUTE", "PROVIDER_CONFIRM", "CANCEL"]),
  method: z.enum(["FACE_TO_FACE", "COURIER"]).optional(),
  locationHint: z.string().max(200).optional(),
  courierName: z.string().max(120).optional(),
  courierFee: z.number().nonnegative().optional(),
  category: z.string().max(80).optional(),
  description: z.string().min(10).max(2000).optional(),
  reason: z.string().max(500).optional(),
});

/**
 * POST /api/transactions/[id]/action - workflow mutations on a transaction.
 * Every action re-checks role + ownership server-side.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await params;
    const input = schema.parse(await req.json());

    const txn = await prisma.transaction.findUnique({ where: { id } });
    if (!txn) throw new BusinessError("Transaction not found", { status: 404 });
    const isBuyer = txn.buyerId === user.id;
    const isSeller = txn.sellerId === user.id;
    // Admin powers need an admin panel session, and never apply to the admin's own order
    const isAdmin = (user.role === "ADMIN" || user.role === "SUPER_ADMIN") && !isBuyer && !isSeller && (await requestContext()) !== "user";
    if (!isBuyer && !isSeller && !isAdmin) throw new BusinessError("Not authorized", { status: 403 });

    switch (input.action) {
      case "DIGITAL_DELIVERY": {
        if (!isSeller && !isAdmin) throw new BusinessError("Only the seller or admin can trigger delivery", { status: 403 });
        await executeDigitalDelivery(id, user.id);
        return ok({ done: true });
      }
      case "ARRANGE_HANDOVER": {
        if (!isSeller) throw new BusinessError("Only the seller can arrange handover", { status: 403 });
        await arrangeHandover(id, user.id, {
          method: input.method ?? "FACE_TO_FACE",
          locationHint: input.locationHint,
          courierName: input.courierName,
          courierFee: input.courierFee,
        });
        return ok({ done: true });
      }
      case "SELLER_ACK": {
        if (!isSeller) throw new BusinessError("Only the seller can acknowledge handover", { status: 403 });
        let evidenceFileId: string | undefined;
        if (req.headers.get("content-type")?.includes("multipart/form-data")) {
          const form = await req.formData();
          const f = form.get("evidence");
          if (f instanceof File) evidenceFileId = (await saveUpload(f, user.id)).id;
        }
        await sellerAcknowledgeHandover(id, user.id, evidenceFileId);
        return ok({ done: true });
      }
      case "BUYER_CONFIRM": {
        if (!isBuyer) throw new BusinessError("Only the buyer can confirm receipt", { status: 403 });
        let proofFileId: string | undefined;
        if (req.headers.get("content-type")?.includes("multipart/form-data")) {
          const form = await req.formData();
          const f = form.get("proof");
          if (f instanceof File) proofFileId = (await saveUpload(f, user.id)).id;
        }
        await buyerConfirmReceipt(id, user.id, proofFileId);
        return ok({ done: true });
      }
      case "DISPUTE": {
        if (!input.category || !input.description) throw new BusinessError("Dispute category and description are required");
        const dispute = await raiseDispute({
          transactionId: id,
          userId: user.id,
          category: input.category,
          description: input.description,
        });
        return ok({ disputeId: dispute.id, code: dispute.code });
      }
      case "PROVIDER_CONFIRM": {
        if (!isAdmin && !isSeller) throw new BusinessError("Not authorized", { status: 403 });
        await providerConfirm(id);
        return ok({ done: true });
      }
      case "CANCEL": {
        if (!isAdmin) throw new BusinessError("Only admins can cancel transactions", { status: 403 });
        await cancelTransaction(id, user.id, input.reason ?? "cancelled_by_admin");
        return ok({ done: true });
      }
      default:
        throw new BusinessError("Unknown action");
    }
  });
}

export const dynamic = "force-dynamic";
