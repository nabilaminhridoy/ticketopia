import "server-only";
import { prisma } from "@/lib/db";
import { completeTransaction } from "@/server/transactions";
import { createPayoutRowsForTransaction } from "@/server/payouts";
import { getAdapter } from "@/server/providers/registry";

// ─────────────────────────────────────────────────────────────────────────────
// DB-backed job runner (documented deviation: the sandbox has no Redis, so a
// BullMQ-compatible Job table + in-process scheduler is used; the Job model
// keeps idempotency keys, retries and audit history. Swapping in BullMQ means
// enqueuing the same `type`+`payload` to Redis in production.)
// ─────────────────────────────────────────────────────────────────────────────

const globalForJobs = globalThis as unknown as { tpScheduler?: NodeJS.Timeout };

export function startScheduler(): void {
  if (globalForJobs.tpScheduler) return;
  console.log("[jobs] scheduler started (interval 30s)");
  globalForJobs.tpScheduler = setInterval(() => {
    runDueJobs().catch((err) => console.error("[jobs] tick failed", err));
  }, 30000);
  // Run once shortly after boot
  setTimeout(() => runDueJobs().catch(() => undefined), 4000);
}

export async function runDueJobs(): Promise<void> {
  const now = new Date();
  const due = await prisma.job.findMany({
    where: { status: { in: ["QUEUED", "FAILED"] }, runAt: { lte: now } },
    orderBy: { runAt: "asc" },
    take: 25,
  });
  for (const job of due) {
    const claimed = await prisma.job.updateMany({
      where: { id: job.id, status: { in: ["QUEUED", "FAILED"] } },
      data: { status: "RUNNING", lockedAt: now, attempts: { increment: 1 } },
    });
    if (claimed.count === 0) continue; // another worker claimed it
    try {
      await executeJob(job.type, JSON.parse(job.payload ?? "{}"), job.idempotencyKey);
      await prisma.job.update({ where: { id: job.id }, data: { status: "DONE", doneAt: new Date(), lastError: null } });
    } catch (err) {
      const attempts = job.attempts + 1;
      const giveUp = attempts >= job.maxAttempts;
      await prisma.job.update({
        where: { id: job.id },
        data: { status: giveUp ? "FAILED" : "QUEUED", runAt: new Date(Date.now() + 60000 * attempts), lastError: String(err).slice(0, 500) },
      });
    }
  }
}

export async function enqueue(type: string, payload: Record<string, unknown>, idempotencyKey: string, opts?: { runAt?: Date; maxAttempts?: number }) {
  return prisma.job.upsert({
    where: { idempotencyKey },
    update: { payload: JSON.stringify(payload), runAt: opts?.runAt ?? new Date() },
    create: { type, payload: JSON.stringify(payload), idempotencyKey, runAt: opts?.runAt ?? new Date(), maxAttempts: opts?.maxAttempts ?? 3 },
  });
}

async function executeJob(type: string, payload: Record<string, unknown>, idempotencyKey: string): Promise<void> {
  switch (type) {
    case "AUTO_COMPLETE": {
      const txnId = String(payload.transactionId);
      const txn = await prisma.transaction.findUnique({ where: { id: txnId } });
      if (!txn) return;
      if (["COMPLETED", "CANCELLED"].includes(txn.status)) return;
      await completeTransaction(txnId, "AUTO");
      break;
    }
    case "EXPIRE_LISTINGS": {
      const expired = await prisma.listing.findMany({ where: { status: "ACTIVE", expiresAt: { lt: new Date() } }, take: 100 });
      for (const l of expired) {
        await prisma.listing.update({ where: { id: l.id }, data: { status: "EXPIRED" } });
        await prisma.listingEvent.create({ data: { listingId: l.id, type: "EXPIRED", data: "{}" } });
      }
      break;
    }
    case "SCHEDULE_AUTO_COMPLETIONS": {
      // Find transactions in grace/awaiting states whose grace has ended and schedule AUTO_COMPLETE jobs
      const txns = await prisma.transaction.findMany({
        where: { status: { in: ["AWAITING_COMPLETION", "GRACE_PERIOD", "FULFILLED"] }, graceEndsAt: { lt: new Date() }, autoCompleteJobRun: false },
        take: 100,
      });
      for (const t of txns) {
        await enqueue("AUTO_COMPLETE", { transactionId: t.id }, `auto-complete:${t.id}`, { maxAttempts: 5 });
        await createPayoutRowsForTransaction(t.id).catch(() => undefined);
      }
      break;
    }
    case "PROCESS_NOTIFICATIONS": {
      // Simulated SMTP/SMS/push drain: queued → sent/simulated
      const queued = await prisma.notificationDeliveryLog.findMany({ where: { status: "QUEUED" }, take: 50 });
      for (const q of queued) {
        await prisma.notificationDeliveryLog.update({ where: { id: q.id }, data: { status: "SIMULATED", attempts: q.attempts + 1 } });
      }
      break;
    }
    case "PROVIDER_HEALTH": {
      const providers = await prisma.provider.findMany({ where: { status: "ACTIVE" } });
      for (const p of providers) {
        try {
          const adapter = await getAdapter(p.id);
          const health = await adapter.getHealth();
          await prisma.provider.update({ where: { id: p.id }, data: { healthStatus: health.status, lastHealthCheckAt: new Date() } });
        } catch {
          await prisma.provider.update({ where: { id: p.id }, data: { healthStatus: "DOWN", lastHealthCheckAt: new Date() } });
        }
      }
      break;
    }
    case "STALE_PAYMENT_CANCEL": {
      // Cancel transactions stuck in AWAITING_PAYMENT for > 2h
      const stale = await prisma.transaction.findMany({
        where: { status: "AWAITING_PAYMENT", createdAt: { lt: new Date(Date.now() - 2 * 3600000) } },
        take: 50,
      });
      for (const t of stale) {
        await prisma.transaction.update({ where: { id: t.id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "payment_timeout" } });
        await prisma.transactionEvent.create({ data: { transactionId: t.id, fromStatus: "AWAITING_PAYMENT", toStatus: "CANCELLED", actor: "SYSTEM", reason: "payment_timeout" } });
      }
      break;
    }
    default:
      console.warn(`[jobs] unknown job type ${type} (${idempotencyKey})`);
  }
}
