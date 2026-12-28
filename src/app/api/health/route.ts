import { prisma } from "@/lib/db";
import { handle, ok } from "@/server/api";

/** GET /api/health - health check (DB + queue). */
export async function GET() {
  const checks: Record<string, string> = {};
  let healthy = true;
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = "up";
  } catch {
    checks.database = "down";
    healthy = false;
  }
  try {
    const queued = await prisma.job.count({ where: { status: "QUEUED" } });
    checks.jobQueue = "up";
    checks.queuedJobs = String(queued);
  } catch {
    checks.jobQueue = "down";
    healthy = false;
  }
  return Response.json(
    {
      ok: healthy,
      service: "ticketopia",
      version: "1.0.0",
      paymentMode: process.env.PAYMENT_MODE === "live" ? "live" : "sandbox",
      providerMode: "SIMULATED (clearly labelled)",
      checks,
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 }
  );
}

export const dynamic = "force-dynamic";
