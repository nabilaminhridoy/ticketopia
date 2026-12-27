"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Dialog } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Loader2, Plus } from "lucide-react";

type FieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "time" | "select" | "textarea" | "tel";
  required?: boolean;
  options?: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  max?: string;
  min?: string;
  accept?: string;
};

/**
 * Generic dialog form that POSTs JSON to an endpoint and refreshes.
 * Used for listing creation, handover arrangement, disputes, refunds, research runs.
 */
export function ActionDialog({
  triggerLabel,
  triggerVariant = "primary",
  title,
  endpoint,
  fields,
  submitLabel,
  extra,
  wide,
}: {
  triggerLabel: string;
  triggerVariant?: "primary" | "outline" | "secondary" | "destructive" | "cyan" | "ghost" | "link";
  title: string;
  endpoint: string;
  fields: FieldDef[];
  submitLabel: string;
  extra?: Record<string, unknown>;
  wide?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  const { push } = useToast();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = { ...(extra ?? {}) };
    for (const f of fields) {
      const raw = form.get(f.key);
      if (raw === null || raw === "") continue;
      payload[f.key] = f.type === "number" ? Number(raw) : raw;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({ ok: false, error: "Unexpected response" }));
      if (!res.ok || !json.ok) {
        setError(json.error ?? `Failed (${res.status})`);
        setLoading(false);
        return;
      }
      push("success", `${submitLabel} — success`);
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error");
    }
    setLoading(false);
  }

  return (
    <>
      <Button variant={triggerVariant} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> {triggerLabel}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} wide={wide}>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
          {fields.map((f) => (
            <Field key={f.key} label={f.label} required={f.required} hint={f.hint}>
              {f.type === "select" ? (
                <Select name={f.key} required={f.required}>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              ) : f.type === "textarea" ? (
                <Textarea name={f.key} required={f.required} placeholder={f.placeholder} maxLength={2000} />
              ) : (
                <Input name={f.key} type={f.type} required={f.required} placeholder={f.placeholder} min={f.min} max={f.max} step={f.type === "number" ? "0.01" : undefined} />
              )}
            </Field>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
