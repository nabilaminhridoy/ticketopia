"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Loader2, Save } from "lucide-react";

export function SettingsEditor({ settingKey, description, value, updatedAt, updatedBy }: { settingKey: string; description: string; value: string; updatedAt: string; updatedBy: string }) {
  const [val, setVal] = React.useState(value);
  const [loading, setLoading] = React.useState(false);
  const router = useRouter();
  const { push } = useToast();
  const dirty = val !== value;

  async function save() {
    setLoading(true);
    try {
      const parsed = JSON.parse(val);
      const res = await apiFetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: settingKey, value: parsed }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        push("success", `${settingKey} saved`);
        router.refresh();
      } else {
        push("error", json.error ?? "Save failed");
      }
    } catch {
      push("error", "Value must be valid JSON");
    }
    setLoading(false);
  }

  return (
    <div className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <div>
          <p className="font-mono text-sm font-bold text-ink">{settingKey}</p>
          <p className="text-xs text-slate-400">{description}</p>
        </div>
        <p className="text-[11px] text-slate-400">updated {updatedAt} · by {updatedBy}</p>
      </div>
      <div className="px-5 py-4">
        <Textarea aria-label="Setting value (JSON)" value={val} onChange={(e) => setVal(e.target.value)} rows={Math.min(10, val.split("\n").length + 1)} className="font-mono text-xs" />
        <div className="mt-3 flex justify-end">
          <Button onClick={save} disabled={!dirty || loading} size="sm">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save {settingKey}
          </Button>
        </div>
      </div>
    </div>
  );
}
