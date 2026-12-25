import { handle, ok, BusinessError } from "@/server/api";
import { requireUser } from "@/server/auth";
import { z } from "zod";
import { sellerListingAction } from "@/server/listings";

const schema = z.object({ action: z.enum(["PAUSE", "RESUME", "CANCEL"]) });

/** POST /api/listings/[id]/action — seller pause/resume/cancel. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await params;
    const { action } = schema.parse(await req.json());
    await sellerListingAction({ listingId: id, sellerId: user.id, action });
    return ok({ done: true, action });
  });
}

export const dynamic = "force-dynamic";
