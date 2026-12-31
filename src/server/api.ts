import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/server/auth";
import { prisma } from "@/lib/db";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

/** Wrap an API handler with consistent error semantics. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AuthError) return fail(err.message, err.status);
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return fail(first ? `${first.path.join(".")}: ${first.message}` : "Validation failed", 422, {
        issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      });
    }
    if (err instanceof SyntaxError) return fail("Invalid request body", 400);
    if (err instanceof BusinessError) return fail(err.message, err.status ?? 400, { code: err.code });
    console.error("[api] unhandled error:", err);
    return fail("Internal server error", 500);
  }
}

export class BusinessError extends Error {
  status?: number;
  code?: string;
  constructor(message: string, opts?: { status?: number; code?: string }) {
    super(message);
    this.status = opts?.status;
    this.code = opts?.code;
  }
}

// ── In-memory rate limiter (per process; Redis-backed in production) ──
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    throw new BusinessError("Too many requests. Please slow down.", { status: 429, code: "RATE_LIMITED" });
  }
}

/** Forget the count, after a successful attempt. */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  // Earlier entries come from the caller and can be forged; the last one is added by our proxy
  if (fwd) return fwd.split(",").at(-1)!.trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export async function recordAuditSafe(
  action: string,
  opts: { actorId?: string; actorRole?: string; entityType?: string; entityId?: string; ip?: string; userAgent?: string | null; meta?: Record<string, unknown> }
) {
  await prisma.auditEvent.create({
    data: {
      action,
      actorId: opts.actorId ?? null,
      actorRole: opts.actorRole ?? null,
      entityType: opts.entityType ?? null,
      entityId: opts.entityId ?? null,
      ip: opts.ip ?? null,
      userAgent: opts.userAgent?.slice(0, 250) ?? null,
      meta: JSON.stringify(opts.meta ?? {}),
    },
  });
}
