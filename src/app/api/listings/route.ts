import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";
import { createListing, sellerListingAction } from "@/server/listings";

const createSchema = z.object({
  ticketId: z.string(),
  title: z.string().min(5).max(120),
  description: z.string().max(1000).optional(),
  resalePrice: z.number().positive(),
  resaleWindowDays: z.number().int().min(1).max(90).optional(),
});

/** POST /api/listings - create a listing from a verified, eligible ticket. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireApprovedSellerRoute();
    const input = createSchema.parse(await req.json());
    const listing = await createListing({
      sellerId: user.id,
      ticketId: input.ticketId,
      title: input.title,
      description: input.description,
      resalePrice: input.resalePrice,
      resaleWindowDays: input.resaleWindowDays,
    });
    return ok({ listing: { id: listing.id, code: listing.code, status: listing.status } });
  });
}

async function requireApprovedSellerRoute() {
  const user = await requireUser();
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") {
    throw new BusinessError("Seller identity verification (KYC) must be approved before selling", { status: 403 });
  }
  return user;
}

export const dynamic = "force-dynamic";
