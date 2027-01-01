import { NextResponse } from "next/server";
import { fail, rateLimit, clientIp } from "@/server/api";
import { settleSslPayment } from "@/server/payments/sslcommerz-callback";

const KINDS = ["success", "fail", "cancel", "ipn"];

/** SSLCommerz posts here: the buyer's browser (success, fail, cancel) and its own server (ipn). */
export async function POST(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!KINDS.includes(kind)) return fail("Not found", 404);
  let result;
  try {
    rateLimit(`sslcz:${clientIp(req)}`, 120, 60000);
    const fields = Object.fromEntries([...(await req.formData())].map(([k, v]) => [k, String(v)]));
    result = await settleSslPayment(kind, fields);
  } catch (err) {
    console.error("[sslcommerz]", err);
    // A 500 makes the problem visible; the order stays open until validated or timed out
    if (kind === "ipn") return fail("Could not verify the payment", 500);
    result = { outcome: "pending" as const, transactionId: null };
  }
  if (kind === "ipn") return NextResponse.json({ ok: true, outcome: result.outcome });
  const app = process.env.APP_URL || new URL(req.url).origin;
  const path = result.transactionId ? `/user/dashboard/purchases/${result.transactionId}` : "/user/dashboard/purchases";
  // 303 turns the gateway's POST into a normal GET, which carries the session cookie
  return NextResponse.redirect(`${app}${path}?payment=${result.outcome}`, 303);
}

export const dynamic = "force-dynamic";
