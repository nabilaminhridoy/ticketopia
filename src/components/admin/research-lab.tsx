"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Badge, Alert, StatusBadge } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import { Loader2, Play, Download, GitCompareArrows } from "lucide-react";

type Scenario = {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  testCases: string;
  groundTruth: string;
};

type Experiment = {
  id: string;
  code: string;
  name: string;
  method: string;
  status: string;
  scenario: { code: string; name: string };
  createdAt: string | Date;
  results: { id: string; metrics: string; perCase: string; createdAt: string | Date }[];
};

type Metrics = {
  total: number;
  decisionAccuracy: number;
  falseAuthorizationRate: number;
  falseRejectionRate: number;
  falseAcceptanceRate: number;
  verificationCoverage: number;
  manualReviewRate: number;
  duplicateOperationRate: number;
  recoverySuccessRate: number;
  avgLatencyMs: number;
};

export function ResearchLabClient({ scenarios, experiments }: { scenarios: Scenario[]; experiments: Experiment[] }) {
  const [scenarioId, setScenarioId] = React.useState(scenarios[0]?.id ?? "");
  const [method, setMethod] = React.useState("B3");
  const [running, setRunning] = React.useState(false);
  const [selected, setSelected] = React.useState<string | null>(experiments[0]?.id ?? null);
  const router = useRouter();
  const { push } = useToast();

  const experiment = experiments.find((e) => e.id === selected);
  const result = experiment?.results[0];
  const perCase: { caseId: string; label: string; groundTruth: string; decision: string; reasons: string[]; correct: boolean }[] = result ? JSON.parse(result.perCase) : [];

  // best result per method across all experiments (for the comparison matrix)
  const best: Record<string, { metrics: Metrics; scenarioCode: string; experimentCode: string }> = {};
  for (const e of experiments) {
    if (!e.results[0]) continue;
    const m = JSON.parse(e.results[0].metrics) as Metrics;
    if (!best[e.method] || m.decisionAccuracy > best[e.method].metrics.decisionAccuracy) {
      best[e.method] = { metrics: m, scenarioCode: e.scenario.code, experimentCode: e.code };
    }
  }

  async function run() {
    setRunning(true);
    try {
      const res = await apiFetch("/api/research/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId, method, run: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        push("error", json.error ?? "Experiment failed");
      } else {
        push("success", `Experiment ${json.data.experiment.code} completed`);
        setSelected(json.data.experiment.id);
        router.refresh();
      }
    } catch {
      push("error", "Network error");
    }
    setRunning(false);
  }

  function exportJson() {
    if (!experiment || !result) return;
    const payload = {
      experiment: { code: experiment.code, method: experiment.method, scenario: experiment.scenario },
      dataKind: "SYNTHETIC_SIMULATION",
      metrics: JSON.parse(result.metrics),
      perCase,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${experiment.code}-${experiment.method}-results.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
        <h2 className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">
          <Play className="h-4 w-4 text-brand-600" /> Run an experiment
        </h2>
        <div className="flex flex-wrap items-end gap-3 px-5 py-4">
          <div className="min-w-[280px] flex-1">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Scenario</label>
            <Select value={scenarioId} onChange={(e) => setScenarioId(e.target.value)}>
              {scenarios.map((s) => {
                const count = (JSON.parse(s.testCases) as unknown[]).length;
                return (
                  <option key={s.id} value={s.id}>{s.code} — {s.name} ({count} cases)</option>
                );
              })}
            </Select>
            {scenarioId && (
              <p className="mt-1.5 text-xs text-slate-500">{scenarios.find((s) => s.id === scenarioId)?.description}</p>
            )}
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Method</label>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="B1">B1 — identifier-only</option>
              <option value="B2">B2 — capability-based</option>
              <option value="B3">B3 — two-level + hybrid (proposed)</option>
            </Select>
          </div>
          <Button onClick={run} disabled={running || !scenarioId}>
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run experiment
          </Button>
        </div>
      </section>

      {/* Comparison matrix */}
      <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
        <h2 className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">
          <GitCompareArrows className="h-4 w-4 text-brand-600" /> Method comparison (best run per method)
        </h2>
        <div className="tp-scrollbar overflow-x-auto px-5 py-4">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="text-slate-400">
              <tr>
                <th className="py-2 font-semibold">Metric</th>
                <th className="py-2 font-semibold">B1 identifier-only</th>
                <th className="py-2 font-semibold">B2 capability-based</th>
                <th className="py-2 text-brand-700 font-semibold">B3 two-level + hybrid (proposed)</th>
              </tr>
            </thead>
            <tbody className="text-slate-700">
              {[
                ["Decision accuracy", (m: Metrics) => `${(m.decisionAccuracy * 100).toFixed(1)}%`, true],
                ["False authorization rate", (m: Metrics) => `${(m.falseAuthorizationRate * 100).toFixed(1)}%`, false],
                ["False rejection rate", (m: Metrics) => `${(m.falseRejectionRate * 100).toFixed(1)}%`, false],
                ["False acceptance rate (fraud)", (m: Metrics) => `${(m.falseAcceptanceRate * 100).toFixed(1)}%`, false],
                ["Verification coverage", (m: Metrics) => `${(m.verificationCoverage * 100).toFixed(1)}%`, true],
                ["Manual review rate", (m: Metrics) => `${(m.manualReviewRate * 100).toFixed(1)}%`, null],
                ["Duplicate operation rate", (m: Metrics) => `${(m.duplicateOperationRate * 100).toFixed(1)}%`, false],
                ["Recovery success rate", (m: Metrics) => `${(m.recoverySuccessRate * 100).toFixed(1)}%`, true],
                ["Avg latency (ms)", (m: Metrics) => `${m.avgLatencyMs}`, null],
              ].map(([label, fn]) => {
                const get = fn as (m: Metrics) => string;
                const b1 = best.B1?.metrics;
                const b2 = best.B2?.metrics;
                const b3 = best.B3?.metrics;
                return (
                  <tr key={label as string} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{label as string}</td>
                    <td className="py-2">{b1 ? get(b1) : <span className="text-slate-600">run B1</span>}</td>
                    <td className="py-2">{b2 ? get(b2) : <span className="text-slate-600">run B2</span>}</td>
                    <td className="py-2 font-semibold text-brand-700">{b3 ? get(b3) : <span className="text-slate-600">run B3</span>}</td>
                  </tr>
                );
              })}
              <tr className="border-t border-slate-100">
                <td className="py-2 font-medium">Cases evaluated</td>
                <td className="py-2">{best.B1?.metrics.total ?? "—"}</td>
                <td className="py-2">{best.B2?.metrics.total ?? "—"}</td>
                <td className="py-2 font-semibold text-brand-700">{best.B3?.metrics.total ?? "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 px-5 py-2.5">
          <p className="text-[11px] text-slate-400">
            Synthetic benchmark on seeded scenarios. B3 trades a higher manual-review rate for near-zero false
            authorizations and fraud acceptance; B1/B2 exhibit the flaws the proposed model addresses.
          </p>
        </div>
      </section>

      {/* Experiment history + drill-down */}
      <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Experiment history</h2>
        <div className="divide-y divide-slate-100">
          {experiments.length === 0 && <p className="px-5 py-6 text-center text-sm text-slate-400">No experiments yet — run one above.</p>}
          {experiments.map((e) => (
            <button
              key={e.id}
              onClick={() => setSelected(e.id)}
              className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 px-5 py-3 text-left hover:bg-slate-50 ${selected === e.id ? "bg-brand-50/60" : ""}`}
            >
              <div>
                <p className="text-sm font-medium text-ink">{e.code} · {e.name}</p>
                <p className="text-xs text-slate-400">{e.scenario.code} · {formatDateTime(e.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={e.method === "B3" ? "blue" : "gray"}>{e.method}</Badge>
                <StatusBadge status={e.status} />
              </div>
            </button>
          ))}
        </div>
      </section>

      {experiment && result && (
        <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-ink">Per-case results — {experiment.code} ({experiment.method})</h3>
            <Button variant="outline" size="sm" onClick={exportJson}>
              <Download className="h-3.5 w-3.5" /> Export JSON (SYNTHETIC_SIMULATION)
            </Button>
          </div>
          <div className="tp-scrollbar overflow-x-auto px-5 py-4">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="text-slate-400">
                <tr>
                  <th className="py-2 font-semibold">Case</th>
                  <th className="py-2 font-semibold">Ground truth</th>
                  <th className="py-2 font-semibold">Decision</th>
                  <th className="py-2 font-semibold">Reasons</th>
                  <th className="py-2 font-semibold">Correct</th>
                </tr>
              </thead>
              <tbody className="text-slate-700">
                {perCase.map((c) => (
                  <tr key={c.caseId} className="border-t border-slate-100">
                    <td className="py-2">
                      <span className="font-mono font-semibold">{c.caseId}</span>
                      <span className="block text-slate-400">{c.label}</span>
                    </td>
                    <td className="py-2"><Badge tone={c.groundTruth === "approve" ? "green" : c.groundTruth === "reject" ? "red" : "amber"}>{c.groundTruth}</Badge></td>
                    <td className="py-2"><Badge tone={c.decision === "approve" ? "green" : c.decision === "reject" ? "red" : "amber"}>{c.decision}</Badge></td>
                    <td className="max-w-[280px] py-2 text-slate-500">{c.reasons.map((r) => r.replaceAll("_", " ")).join("; ")}</td>
                    <td className="py-2">{c.correct ? <Badge tone="green">✓</Badge> : <Badge tone="red">✗</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Alert tone="gray" className="mx-5 mb-5">
            <span className="text-xs">
              Note: cases where ground truth is &quot;review&quot; can be answered by either &quot;review&quot; (ideal) or a conservative
              &quot;reject&quot;. The B3 method routes them to manual review — the intended behaviour for gray areas.
            </span>
          </Alert>
        </section>
      )}
    </>
  );
}
