import "server-only";
import { randomInt } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { BusinessError, rateLimit, resetRateLimit } from "@/server/api";
import { sha256, hmacSign, constantTimeEquals, cookieOptions } from "@/server/auth";
import { demoCode } from "@/server/demo";
import { ATTEMPT_WINDOW_MS, MAX_ATTEMPTS, OTP_TTL_SECONDS } from "@/lib/validation";
import { sessionSecret } from "@/server/secret";

export type OtpPurpose = "LOGIN" | "VERIFY_EMAIL" | "VERIFY_PHONE";
export type OtpChannel = "EMAIL" | "SMS";
const CHALLENGE = "tp_otp";
const TTL_MS = OTP_TTL_SECONDS * 1000;
// The pending step outlives a code, so an expired code can be resent
const CHALLENGE_MS = ATTEMPT_WINDOW_MS;

/** Create and deliver a code, and remember in a signed cookie what it is for. */
export async function sendOtp(user: { id: string; email: string; phone: string | null }, purpose: OtpPurpose, channel: OtpChannel) {
  rateLimit(`otp-send:${user.id}`, MAX_ATTEMPTS, ATTEMPT_WINDOW_MS);
  const target = channel === "SMS" ? user.phone : user.email;
  if (!target) throw new BusinessError("No phone number on this account");
  const mode = (channel === "SMS" ? process.env.NOTIFY_SMS_MODE : process.env.NOTIFY_EMAIL_MODE) || "simulated";
  if (mode !== "simulated") throw new BusinessError(`Real ${channel} delivery is not connected yet`, { status: 503 });

  const code = String(randomInt(100000, 1000000));
  await prisma.otpCode.updateMany({ where: { userId: user.id, purpose, consumedAt: null }, data: { consumedAt: new Date() } });
  await prisma.otpCode.create({ data: { userId: user.id, channel, purpose, codeHash: sha256(code), expiresAt: new Date(Date.now() + TTL_MS) } });
  // Simulated delivery: the server console is the inbox
  console.log(`[simulated ${channel}] ${purpose} code for ${target}: ${code}`);

  const body = `${user.id}.${purpose}.${channel}.${Date.now() + CHALLENGE_MS}`;
  (await cookies()).set(CHALLENGE, `${body}.${hmacSign(body, sessionSecret())}`, { ...cookieOptions(), maxAge: CHALLENGE_MS / 1000 });
  return demoCode(user.email, code);
}

export async function readChallenge(): Promise<{ userId: string; purpose: OtpPurpose; channel: OtpChannel } | null> {
  const [userId, purpose, channel, expires, signature] = ((await cookies()).get(CHALLENGE)?.value ?? "").split(".");
  if (!signature || !constantTimeEquals(signature, hmacSign(`${userId}.${purpose}.${channel}.${expires}`, sessionSecret()))) return null;
  return Number(expires) > Date.now() ? { userId, purpose: purpose as OtpPurpose, channel: channel as OtpChannel } : null;
}

/** Check the code for the pending challenge. Each code allows five attempts and one use. */
export async function consumeOtp(code: string) {
  const challenge = await readChallenge();
  if (!challenge) throw new BusinessError("This verification has expired. Please start again.");
  rateLimit(`otp-verify:${challenge.userId}`, MAX_ATTEMPTS, ATTEMPT_WINDOW_MS);
  const record = await prisma.otpCode.findFirst({
    where: { userId: challenge.userId, purpose: challenge.purpose, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!record) throw new BusinessError("No valid code found. Request a new one.");
  const attempt = await prisma.otpCode.updateMany({ where: { id: record.id, consumedAt: null, attempts: { lt: 5 } }, data: { attempts: { increment: 1 } } });
  if (attempt.count !== 1) throw new BusinessError("Too many attempts. Request a new code.");
  if (record.codeHash !== sha256(code)) throw new BusinessError("Incorrect code", { code: "OTP_INVALID" });
  const used = await prisma.otpCode.updateMany({ where: { id: record.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (used.count !== 1) throw new BusinessError("Code already used");
  resetRateLimit(`otp-verify:${challenge.userId}`);
  resetRateLimit(`otp-send:${challenge.userId}`);
  return { ...challenge, channel: record.channel as OtpChannel };
}

export async function clearChallenge() {
  (await cookies()).set(CHALLENGE, "", { ...cookieOptions(), maxAge: 0 });
}
