import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";
import { audit } from "@/server/audit";

const schema = z.object({
  method: z.enum(["BKASH", "BANK"]),
  accountNumber: z.string().min(6).max(40),
  holderName: z.string().min(2).max(120),
  bankName: z.string().max(120).optional(),
  branchCode: z.string().max(20).optional(),
});

/** POST /api/payout-accounts — add a payout account (verification pending). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const input = schema.parse(await req.json());
    if (input.method === "BANK" && !input.bankName) throw new BusinessError("Bank name is required for bank transfers");

    const existing = await prisma.payoutAccount.findMany({ where: { userId: user.id } });
    const mask = `${"*".repeat(Math.max(3, input.accountNumber.length - 3))}${input.accountNumber.slice(-3)}`;
    const account = await prisma.payoutAccount.create({
      data: {
        userId: user.id,
        method: input.method,
        accountMasked: mask,
        holderName: input.holderName,
        bankName: input.bankName ?? null,
        branchCode: input.branchCode ?? null,
        status: "PENDING",
        isDefault: existing.length === 0,
      },
    });
    await audit({ actorId: user.id, action: "PAYOUT_ACCOUNT_ADDED", entityType: "PayoutAccount", entityId: account.id, meta: { method: input.method } });
    return ok({ added: true, id: account.id });
  });
}

/** GET /api/payout-accounts — list own accounts. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const accounts = await prisma.payoutAccount.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, method: true, accountMasked: true, holderName: true, status: true, isDefault: true, createdAt: true },
    });
    return ok({ accounts });
  });
}

export const dynamic = "force-dynamic";
