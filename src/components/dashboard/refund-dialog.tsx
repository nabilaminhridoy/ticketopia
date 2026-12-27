"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Dialog } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/primitives";
import { Loader2, RotateCcw } from "lucide-react";

/** Online-copy refund request dialog — explains the hardcopy boundary explicitly. */
export function RefundDialog({ transactionId, transactionCode, ticketPrice }: { transactionId: string; transactionCode: string; ticketPrice: string }) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  const { push } = useToast();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId,
          problemCategory: form.get("problemCategory"),
          incidentAt: form.get("incidentAt"),
          description: form.get("description"),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Refund request failed");
        setLoading(false);
        return;
      }
      push("success", `Refund request ${json.data.code} submitted`);
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error");
    }
    setLoading(false);
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <RotateCcw className="h-4 w-4" /> Request refund
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Refund request — ${transactionCode}`} wide>
        <Alert tone="blue" className="mb-4">
          <span className="text-xs leading-relaxed">
            Ordinary ticket-price refunds apply to <strong>Online Copy</strong> transactions only. The refundable amount is
            the ticket price (৳{ticketPrice}); the platform fee is ordinarily non-refundable, subject to law and
            payment-provider requirements, with a platform-caused-failure exception.
          </span>
        </Alert>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
          <Field label="Problem category" required>
            <Select name="problemCategory" required>
              <option value="TICKET_NOT_TRANSFERRED">Ticket never transferred / not delivered</option>
              <option value="TICKET_INVALID">Provider rejected the ticket</option>
              <option value="EVENT_CANCELLED">Event/journey cancelled</option>
              <option value="DUPLICATE_PAYMENT">Duplicate payment</option>
              <option value="OTHER">Other</option>
            </Select>
          </Field>
          <Field label="Incident date/time">
            <Input name="incidentAt" type="datetime-local" />
          </Field>
          <Field label="Description" required hint="Min 10 characters. Attach video evidence via dashboard dispute flow if available.">
            <Textarea name="description" required minLength={10} rows={4} placeholder="Describe the problem…" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Submit request
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
