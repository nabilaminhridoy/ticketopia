import { prisma } from "@/lib/db";
import { handle, ok, rateLimit, clientIp, BusinessError } from "@/server/api";
import { getSessionUser } from "@/server/auth";
import { sendOtp, readChallenge } from "@/server/otp";
import { z } from "zod";

const schema = z.object({ channel: z.enum(["EMAIL", "SMS"]), verify: z.boolean().optional() });

/** Resend or switch channel for a pending code, or (signed in) verify your own email or phone. */
export async function POST(req: Request) {
  return handle(async () => {
    rateLimit(`otp-request:${clientIp(req)}`, 8, 600000);
    const { channel, verify } = schema.parse(await req.json());

    const me = verify ? await getSessionUser() : null;
    if (verify && !me) throw new BusinessError("Sign in first", { status: 401 });
    const challenge = verify ? null : await readChallenge();
    const userId = me?.id ?? challenge?.userId;
    if (!userId) throw new BusinessError("This verification has expired. Please start again.");

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    // SMS can only be a login factor once the number is verified
    if (challenge && challenge.purpose === "LOGIN" && channel === "SMS" && !user.phoneVerifiedAt) {
      throw new BusinessError("Verify your phone number before using it to sign in");
    }
    const purpose = verify ? (channel === "SMS" ? "VERIFY_PHONE" : "VERIFY_EMAIL") : challenge!.purpose;
    if (purpose !== "LOGIN" && (purpose === "VERIFY_PHONE") !== (channel === "SMS")) throw new BusinessError("Wrong channel for this code");
    const code = await sendOtp(user, purpose, channel);
    return ok({ sent: true, demoCode: code });
  });
}

export const dynamic = "force-dynamic";
