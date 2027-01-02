import { NextResponse } from "next/server";
import { rateLimit, clientIp } from "@/server/api";
import { settleBkashPayment } from "@/server/payments/bkash-callback";

/** bKash sends the buyer's browser back here with ?paymentID=&status= */
export async function GET(req: Request) {
  const url = new URL(req.url);
  let result: Awaited<ReturnType<typeof settleBkashPayment>> = { outcome: "pending", transactionId: null };
  try {
    rateLimit(`bkash:${clientIp(req)}`, 60, 60000);
    result = await settleBkashPayment(url.searchParams.get("paymentID") ?? "", url.searchParams.get("status") ?? "");
  } catch (err) {
    console.error("[bkash]", err); // the order stays open until checked or timed out
  }
  const app = process.env.APP_URL || url.origin;
  const path = result.transactionId ? `/user/dashboard/purchases/${result.transactionId}` : "/user/dashboard/purchases";
  return NextResponse.redirect(`${app}${path}?payment=${result.outcome}`, 303);
}

export const dynamic = "force-dynamic";
