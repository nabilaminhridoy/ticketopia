import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireAdmin } from "@/server/auth";
import { z } from "zod";
import { createExperiment, runExperiment } from "@/server/research";
import { audit } from "@/server/audit";

const schema = z.object({
  scenarioId: z.string(),
  method: z.enum(["B1", "B2", "B3"]),
  name: z.string().max(120).optional(),
  run: z.boolean().default(true),
});

/** POST /api/research/experiments - create (and optionally run) an experiment. Admin only. */
export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const input = schema.parse(await req.json());
    const exp = await createExperiment(input.scenarioId, input.method, input.name);
    let result: { metrics: unknown; perCase: unknown } | null = null;
    if (input.run) {
      const r = await runExperiment(exp.id);
      result = { metrics: r.metrics, perCase: r.perCase.length };
    }
    await audit({ actorId: admin.id, actorRole: admin.role, action: "RESEARCH_EXPERIMENT_CREATED", entityType: "ResearchExperiment", entityId: exp.id, meta: { method: input.method, run: input.run } });
    return ok({ experiment: exp, result });
  });
}

/** GET /api/research/experiments - experiment & result list. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const experiments = await prisma.researchExperiment.findMany({
      orderBy: { createdAt: "desc" },
      include: { scenario: { select: { code: true, name: true } }, results: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    const scenarios = await prisma.researchScenario.findMany({ orderBy: { createdAt: "asc" } });
    return ok({ experiments, scenarios });
  });
}

export const dynamic = "force-dynamic";
