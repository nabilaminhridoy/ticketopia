/* eslint-disable no-console */
// Ticketopia background worker - DB-backed job queue runner.
// Documented deviation: no Redis in this environment; the same Job model carries
// idempotency keys, retries and history, and in production the transport swaps to
// BullMQ without touching business services.
import { settlePendingRefunds } from "@/server/refunds";
import { prisma } from "../src/lib/db";
import { enqueue, runDueJobs } from "../src/server/jobs/scheduler";

const TICK_MS = 30000;

async function scheduleRecurring(): Promise<void> {
  const now = new Date();
  const minute = now.toISOString().slice(0, 16); // per-minute idempotency
  const fiveMin = now.toISOString().slice(0, 13) + (Math.floor(now.getUTCMinutes() / 5) === 0 ? "" : "");

  await enqueue("SCHEDULE_AUTO_COMPLETIONS", {}, `sched-autocomplete:${minute}`, { maxAttempts: 5 });
  await enqueue("PROCESS_NOTIFICATIONS", {}, `notif-drain:${minute}`, { maxAttempts: 5 });
  await enqueue("STALE_PAYMENT_CANCEL", {}, `stale-payments:${minute}`, { maxAttempts: 3 });
  // Five-minute cadence jobs
  if (now.getUTCMinutes() % 5 === 0) {
    await enqueue("EXPIRE_LISTINGS", {}, `expire-listings:${fiveMin}`, { maxAttempts: 3 });
    await enqueue("PROVIDER_HEALTH", {}, `provider-health:${fiveMin}`, { maxAttempts: 3 });
  }
}

async function main(): Promise<void> {
  console.log("[worker] Ticketopia background worker started (interval 30s)");
  await scheduleRecurring().catch((e) => console.error("[worker] schedule failed", e));
  await runDueJobs().catch((e) => console.error("[worker] initial tick failed", e));

  setInterval(() => {
    scheduleRecurring().catch((e) => console.error("[worker] schedule failed", e));
    runDueJobs().catch((e) => console.error("[worker] tick failed", e));
  }, TICK_MS);
}

void main();

// Refunds accepted by SSLCommerz are confirmed by asking again later
setInterval(() => { settlePendingRefunds().catch((err) => console.error("[worker] refund check failed", err)); }, 60000);
