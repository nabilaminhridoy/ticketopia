"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Alert, Badge, StatusBadge } from "@/components/ui/primitives";
import { Loader2, UploadCloud, FileSearch } from "lucide-react";

export type CategoryDef = {
  key: string;
  name: string;
  attributes: { fields: { key: string; label: string; type: string; required: boolean }[] };
  ticketTypes: string[];
};

export type ProviderDef = { id: string; name: string; categoryKey: string; authStatus: string; provenance: string };

type DecisionResult = {
  reference: string;
  decision: string;
  reasons: string[];
  riskScore: number;
  riskFlags: string[];
  duplicateOf: string | null;
};

/** Seller ticket submission with category-specific attributes + hybrid verification pipeline output. */
export function TicketSubmitForm({ categories, providers }: { categories: CategoryDef[]; providers: ProviderDef[] }) {
  const [categoryKey, setCategoryKey] = React.useState(categories[0]?.key ?? "");
  const [ticketType, setTicketType] = React.useState("HARDCOPY");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<DecisionResult | null>(null);
  const router = useRouter();
  const { push } = useToast();

  const category = categories.find((c) => c.key === categoryKey);
  const catProviders = providers.filter((p) => p.categoryKey === categoryKey);
  const [providerId, setProviderId] = React.useState("");

  React.useEffect(() => {
    setProviderId(catProviders[0]?.id ?? "");
  }, [categoryKey]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    // Build category fields JSON
    const fields: Record<string, string> = {};
    for (const f of category?.attributes.fields ?? []) {
      const v = form.get(`field_${f.key}`);
      if (v) fields[f.key] = String(v);
    }
    form.set("fields", JSON.stringify(fields));
    form.set("categoryKey", categoryKey);
    form.set("ticketType", ticketType);
    form.set("providerId", providerId);

    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiFetch("/api/tickets", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Submission failed");
        setLoading(false);
        return;
      }
      setResult(json.data);
      push("info", `Verification pipeline completed: ${json.data.decision}`);
      router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Network error — please try again");
    }
    setLoading(false);
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {result && (
        <div className="rounded-xl2 border border-slate-200 bg-surface p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSearch className="h-5 w-5 text-brand-600" />
              <h3 className="text-sm font-bold text-ink">Verification pipeline result — {result.reference}</h3>
            </div>
            <StatusBadge status={result.decision} />
          </div>
          <ul className="mt-3 space-y-1.5">
            {result.reasons.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-slate-600">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                {r.replaceAll("_", " ")}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <Badge tone={result.riskScore >= 30 ? "red" : result.riskScore >= 15 ? "amber" : "green"}>risk score {result.riskScore}</Badge>
            {result.riskFlags.map((f) => (
              <Badge key={f} tone="amber">{f.replaceAll("_", " ")}</Badge>
            ))}
            {result.duplicateOf && <Badge tone="red">duplicate of another submission</Badge>}
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            QR, barcode, PNR, screenshot or PDF presence alone never proves authenticity or resale eligibility — decisions
            are made by the two-level policy engine and recorded with evidence and provenance.
          </p>
        </div>
      )}

      {error && <Alert tone="red" title="Submission failed">{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" required>
          <Select value={categoryKey} onChange={(e) => setCategoryKey(e.target.value)} required>
            {categories.map((c) => (
              <option key={c.key} value={c.key}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Provider / operator" required hint="Only providers for this category are shown; their authorization status is evaluated by the engine.">
          <Select value={providerId} onChange={(e) => setProviderId(e.target.value)} required>
            {catProviders.length === 0 && <option value="">No provider registered for this category</option>}
            {catProviders.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.authStatus.replaceAll("_", " ").toLowerCase()})</option>
            ))}
          </Select>
        </Field>
        <Field label="Ticket type" required>
          <Select value={ticketType} onChange={(e) => setTicketType(e.target.value)}>
            <option value="HARDCOPY">Hardcopy (physical ticket)</option>
            <option value="ONLINE_COPY">Online copy (e-ticket / PDF)</option>
          </Select>
        </Field>
        <Field label="Original purchase price (৳)" required>
          <Input name="originalPrice" type="number" min="1" step="0.01" required placeholder="e.g. 1200" />
        </Field>
        <Field label="Event / travel date & time" required hint="Drives resale window rules and auto-completion scheduling.">
          <Input name="eventDate" type="datetime-local" required />
        </Field>
        <Field label="Authority method" required hint="How you prove the ticket is yours to resell.">
          <Select name="authorityMethod" required defaultValue="BOOKING_REFERENCE">
            <option value="BOOKING_REFERENCE">Booking reference (cross-checked with provider)</option>
            <option value="PURCHASE_RECEIPT">Purchase receipt</option>
            <option value="MEMBER_ACCOUNT">Provider member account</option>
            <option value="TRANSFER_DEED">Transfer deed</option>
          </Select>
        </Field>
        <Field label="Booking / purchase reference" hint="Masked after submission; used for provider cross-check.">
          <Input name="bookingRef" maxLength={40} placeholder="e.g. BK-2024-883742" />
        </Field>
        <Field label="Ticket number (if available)">
          <Input name="ticketNumber" maxLength={40} placeholder="Optional" />
        </Field>
        <Field label="PNR (if available)">
          <Input name="pnr" maxLength={30} placeholder="Optional" />
        </Field>
        <Field label="Purchaser name (as on ticket)">
          <Input name="purchaserName" maxLength={80} placeholder="Optional" />
        </Field>
      </div>

      {category && (
        <div className="rounded-xl2 border border-slate-200 bg-slate-50/60 p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{category.name} details</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {category.attributes.fields.map((f) => (
              <Field key={f.key} label={f.label} required={f.required}>
                {f.type === "date" ? (
                  <Input type="date" name={`field_${f.key}`} required={f.required} />
                ) : f.type === "time" ? (
                  <Input type="time" name={`field_${f.key}`} required={f.required} />
                ) : (
                  <Input type="text" name={`field_${f.key}`} required={f.required} />
                )}
              </Field>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl2 border border-slate-200 bg-surface p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Ticket documents</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { name: "front", label: "Front image", required: true, accept: "image/*" },
            { name: "back", label: "Back image (hardcopy)", accept: "image/*" },
            { name: "pdf", label: "Original PDF", accept: "application/pdf" },
            { name: "screenshot", label: "Screenshot", accept: "image/*" },
            { name: "qr", label: "QR / barcode image", accept: "image/*" },
            { name: "authorityEvidence", label: "Authority evidence", accept: "image/*,application/pdf" },
          ].map((f) => (
            <Field key={f.name} label={f.label} required={f.required} hint="JPEG/PNG/WebP/PDF · max 8MB">
              <FileSlot name={f.name} required={f.required} accept={f.accept} />
            </Field>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Documents are private: never shown on public listings, excluded from public APIs, delivered only through
          signed, short-lived URLs.
        </p>
      </div>

      <Field label="Notes for reviewers (optional)">
        <Textarea name="notes" rows={2} maxLength={500} placeholder="Anything the review team should know…" />
      </Field>

      <Button type="submit" size="lg" disabled={loading || !providerId}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
        {loading ? "Running verification pipeline…" : "Submit for verification"}
      </Button>
    </form>
  );
}

function FileSlot({ name, required, accept }: { name: string; required?: boolean; accept?: string }) {
  const [file, setFile] = React.useState<File | null>(null);
  return (
    <label className="flex h-[68px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-xs text-slate-500 hover:border-brand-400 hover:bg-brand-50">
      <UploadCloud className="h-4 w-4 shrink-0" />
      <span className="truncate">{file ? file.name : "Choose file"}</span>
      <input type="file" name={name} required={required} accept={accept} className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
    </label>
  );
}
