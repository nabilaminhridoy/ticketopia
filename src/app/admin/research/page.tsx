import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { formatDateTime } from "@/lib/utils";
import { Badge, Alert } from "@/components/ui/primitives";
import { ResearchLabClient } from "@/components/admin/research-lab";

export const dynamic = "force-dynamic";
export const metadata = { title: "Research Lab" };

export default async function AdminResearchPage() {
  await requireAdmin();
  const [scenarios, experiments] = await Promise.all([
    prisma.researchScenario.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.researchExperiment.findMany({
      orderBy: { createdAt: "desc" },
      include: { scenario: { select: { code: true, name: true } }, results: { orderBy: { createdAt: "desc" }, take: 1 } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Research Lab</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Demonstration and evaluation environment for Ticketopia&apos;s thesis contribution: comparing the proposed
          two-level authorization + hybrid verification (B3) against baseline methods — B1 (identifier-only) and B2
          (capability-based) — across controlled synthetic scenarios.
        </p>
      </div>

      <Alert tone="amber" title="Synthetic data — clearly labelled">
        Every scenario, test case and metric below is <strong>synthetic and deterministic</strong>, produced inside this
        platform for method comparison. Nothing here represents real provider performance or real authorization
        decisions, and results are exported with a SYNTHETIC_SIMULATION marker.
      </Alert>

      <ResearchLabClient scenarios={scenarios} experiments={experiments} />

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Metric definitions</h2>
        <div className="grid gap-x-8 gap-y-2 px-5 py-4 text-xs text-slate-600 sm:grid-cols-2">
          <p><strong>Decision accuracy</strong> — share of cases where the method&apos;s decision matches ground truth.</p>
          <p><strong>False authorization rate</strong> — approvals that ground truth says should not have been approved.</p>
          <p><strong>False rejection rate</strong> — rejections of clearly-approvable cases.</p>
          <p><strong>False acceptance rate</strong> — fraudulent cases accepted without review.</p>
          <p><strong>Verification coverage</strong> — share of cases where an actual verification pass ran.</p>
          <p><strong>Manual review rate</strong> — share routed to humans instead of binary auto-decision.</p>
          <p><strong>Duplicate operation rate</strong> — duplicate ops (webhook replays / double transfers) executed.</p>
          <p><strong>Recovery success rate</strong> — share of injected provider faults recovered by the method.</p>
          <p><strong>Processing latency</strong> — mean simulated per-case latency.</p>
        </div>
      </section>
    </div>
  );
}
