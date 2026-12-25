import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { createHash, randomBytes, timingSafeEqual, createHmac } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import type { Role } from "@/lib/enums";

const ARGON_OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
const SESSION_COOKIE = "tp_session";
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function hmacSign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, ARGON_OPTS);
}

export async function verifyPassword(plain: string, hashStr: string): Promise<boolean> {
  try {
    return await verify(hashStr, plain);
  } catch {
    return false;
  }
}

export function generateOtp(): string {
  return String(100000 + Math.floor(Math.random() * 900000));
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

export function constantTimeEquals(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// ── Sessions ──

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: string;
  emailVerifiedAt: Date | null;
  phone: string | null;
  phoneVerifiedAt: Date | null;
};

export async function createSession(userId: string, ip?: string, userAgent?: string): Promise<string> {
  const token = randomToken();
  const res = await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      ip: ip ?? null,
      userAgent: userAgent?.slice(0, 250) ?? null,
    },
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(Date.now() + SESSION_TTL_MS),
  });
  return res.id;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  }
  store.delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  const u = session.user;
  if (u.status !== "ACTIVE") return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role as Role,
    status: u.status,
    emailVerifiedAt: u.emailVerifiedAt,
    phone: u.phone,
    phoneVerifiedAt: u.phoneVerifiedAt,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("Authentication required", 401);
  return user;
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) throw new AuthError("Insufficient permissions", 403);
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  return requireRole("ADMIN", "SUPER_ADMIN");
}

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/** Server-side seller authorization: a seller is a USER with an APPROVED SellerProfile. */
export async function requireApprovedSeller(): Promise<SessionUser> {
  const user = await requireUser();
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") {
    throw new AuthError("Seller identity verification (KYC) must be approved before selling", 403);
  }
  return user;
}
