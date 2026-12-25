import "server-only";
import { prisma } from "@/lib/db";
import { genCode } from "@/lib/utils";
import { METHODS, computeMetrics, type ResearchCase, type MethodName, type MethodDecision } from "@/server/policy/research";
import { audit } from "@/server/audit";

/**
 * Research Lab service. Executes experiments against SYNTHETIC test cases.
 * Results describe the decision LOGIC, not real provider behaviour, and are
 * always labelled as simulation output.
 */

export async function runExperiment(experimentId: string) {
  const exp = await prisma.researchExperiment.findUnique({ where: { id: experimentId }, include: { scenario: true } });
  if (!exp) throw new Error("Experiment not found");
  await prisma.researchExperiment.update({ where: { id: experimentId }, data: { status: "RUNNING", startedAt: new Date() } });

  const cases = JSON.parse(exp.scenario.testCases) as ResearchCase[];
  const fn = METHODS[exp.method as MethodName];
  if (!fn) {
    await prisma.researchExperiment.update({ where: { id: experimentId }, data: { status: "FAILED", finishedAt: new Date() } });
    throw new Error(`Unknown method ${exp.method}`);
  }

  const started = Date.now();
  const decisions: MethodDecision[] = cases.map((c) => fn(c));
  const metrics = computeMetrics(cases, decisions);
  const perCase = cases.map((c, i) => ({
    caseId: c.id,
    label: c.label,
    groundTruth: c.groundTruth.expected,
    category: c.groundTruth.category,
    decision: decisions[i].decision,
    reasons: decisions[i].reasons,
    manualReviewRouted: decisions[i].manualReviewRouted,
    duplicateOps: decisions[i].duplicateOps,
    recoveredFromFault: decisions[i].recoveredFromFault,
    latencyMs: decisions[i].latencyMs,
    correct: decisions[i].decision === c.groundTruth.expected,
  }));

  await prisma.researchResult.create({
    data: {
      experimentId: exp.id,
      metrics: JSON.stringify({ ...metrics, wallTimeMs: Date.now() - started, dataKind: "SYNTHETIC_SIMULATION" }),
      perCase: JSON.stringify(perCase),
    },
  });
  await prisma.researchExperiment.update({ where: { id: experimentId }, data: { status: "COMPLETED", finishedAt: new Date() } });
  await audit({ action: "RESEARCH_EXPERIMENT_RUN", entityType: "ResearchExperiment", entityId: exp.id, meta: { method: exp.method, scenario: exp.scenario.code, dataKind: "SYNTHETIC" } });
  return { metrics, perCase };
}

export async function createExperiment(scenarioId: string, method: MethodName, name?: string) {
  const scenario = await prisma.researchScenario.findUnique({ where: { id: scenarioId } });
  if (!scenario) throw new Error("Scenario not found");
  return prisma.researchExperiment.create({
    data: {
      code: genCode("EXP"),
      name: name ?? `${scenario.code} × ${method}`,
      scenarioId,
      method,
      status: "QUEUED",
    },
  });
}
