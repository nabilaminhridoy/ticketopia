"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Loader2, Plus } from "lucide-react";

/** Add payout account (bKash / bank). Verification is done by the trust team. */
export function PayoutAccountForm() {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [method, setMethod] = React.useState("BKASH");
  const router = useRouter();
  const { push } = useToast();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/payout-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          accountNumber: form.get("accountNumber"),
          holderName: form.get("holderName"),
          bankName: form.get("bankName") || undefined,
          branchCode: form.get("branchCode") || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Failed to add account");
        setLoading(false);
        return;
      }
      push("success", "Payout account added - pending verification");
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error");
    }
    setLoading(false);
  }

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Add payout account
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl2 border border-slate-200 bg-slate-50/60 p-4">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Method" required>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="BKASH">bKash</option>
            <option value="BANK">Bank transfer</option>
          </Select>
        </Field>
        <Field label={method === "BKASH" ? "bKash number" : "Account number"} required>
          <Input name="accountNumber" required minLength={6} maxLength={40} placeholder={method === "BKASH" ? "01XXXXXXXXX" : "Account no."} />
        </Field>
        <Field label="Account holder name" required>
          <Input name="holderName" required maxLength={120} placeholder="Full name" />
        </Field>
        {method === "BANK" && (
          <>
            <Field label="Bank name" required>
              <Input name="bankName" required maxLength={120} placeholder="e.g. BRAC Bank" />
            </Field>
            <Field label="Branch / routing code">
              <Input name="branchCode" maxLength={20} placeholder="Optional" />
            </Field>
          </>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button type="submit" disabled={loading}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />} Save account
        </Button>
      </div>
    </form>
  );
}
