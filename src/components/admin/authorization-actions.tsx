"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/client";
import { Field, Select, Textarea, Input } from "@/components/ui/input";
import { Loader2, Settings2, FilePlus2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";

const STATUSES = ["AUTHORIZED", "NOT_AUTHORIZED", "CONDITIONAL", "UNKNOWN", "PENDING_REVIEW", "EXPIRED", "REVOKED"];

export function AuthorizationActions({ providerId, providerCode, currentStatus, currentRules }: { providerId: string; providerCode: string; currentStatus: string; currentRules: string }) {
  const [open, setOpen] = React.useState<"auth" | "policy" | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  const { push } = useToast();

  async function submitAuth(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const payload: Record<string, unknown> = { providerId, authorizationStatus: form.get("authorizationStatus") };
    if (form.get("evidenceType")) {
      payload.evidence = {
        type: form.get("evidenceType"),
        reference: form.get("evidenceReference"),
        summary: form.get("evidenceSummary"),
      };
    }
    try {
      const res = await apiFetch("/api/admin/listings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Update failed");
        setLoading(false);
        return;
      }
      push("success", `Authorization updated for ${providerCode}`);
      setOpen(null);
      router.refresh();
    } catch {
      setError("Network error");
    }
    setLoading(false);
  }

  async function submitPolicy(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/admin/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId, policyRules: form.get("policyRules") }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Policy update failed");
        setLoading(false);
        return;
      }
      push("success", `New policy version created for ${providerCode}`);
      setOpen(null);
      router.refresh();
    } catch {
      setError("Network error");
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => setOpen("auth")}>
        <Settings2 className="h-3.5 w-3.5" /> Authorization & evidence
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setOpen("policy")}>
        <FilePlus2 className="h-3.5 w-3.5" /> New policy version
      </Button>

      <Dialog open={open === "auth"} onClose={() => setOpen(null)} title={`Authorization — ${providerCode}`} wide>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <form onSubmit={submitAuth} className="space-y-4">
          <Field label="Authorization status" required hint={`Current status: ${currentStatus}. Unauthorized statuses block resale at Level 1.`}>
            <Select name="authorizationStatus" defaultValue={currentStatus}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
              ))}
            </Select>
          </Field>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold text-slate-600">Evidence (required for approval — engine rejects evidence-less authorization)</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Evidence type">
                <Select name="evidenceType" defaultValue="AGREEMENT">
                  {["AGREEMENT", "LETTER", "PORTAL_RECORD", "API_RESPONSE", "MANUAL_NOTE"].map((t) => (
                    <option key={t} value={t}>{t.replaceAll("_", " ")}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Reference">
                <Input name="evidenceReference" placeholder="e.g. AGREEMENT-2026-001" />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Summary">
                  <Textarea name="evidenceSummary" rows={2} placeholder="What evidence supports this authorization?" />
                </Field>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(null)}>Cancel</Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} <Save className="h-4 w-4" /> Save authorization
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={open === "policy"} onClose={() => setOpen(null)} title={`New policy version — ${providerCode}`} wide>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <form onSubmit={submitPolicy} className="space-y-4">
          <Field label="Rules JSON" required hint='Keys: minDaysBeforeEvent, restrictedRoutes, restrictedEvents, transferRequired, reissueRequired, requiresProviderEligibilityCheck, maxResaleDiscountPct. Previous version is superseded automatically.'>
            <Textarea name="policyRules" rows={8} defaultValue={currentRules} className="font-mono text-xs" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(null)}>Cancel</Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Create version
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

