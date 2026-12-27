"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Loader2, UploadCloud } from "lucide-react";

const DOC_TYPES = [
  { value: "NID", label: "National ID (NID)" },
  { value: "BIRTH_CERTIFICATE", label: "Birth certificate" },
  { value: "DRIVING_LICENCE", label: "Driving licence" },
  { value: "PASSPORT", label: "Passport" },
];

/** Seller identity verification upload form (multipart, validated server-side). */
export function KycForm({ rejected }: { rejected?: boolean }) {
  const [loading, setLoading] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  const { push } = useToast();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/kyc", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Submission failed");
        setLoading(false);
        return;
      }
      setDone(true);
      push("success", "KYC submitted for review");
      router.refresh();
    } catch {
      setError("Network error");
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <p className="font-semibold">Identity verification submitted.</p>
        <p className="mt-1 text-xs">The trust team will review your documents. You will receive a notification when the decision is made.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {rejected && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">Your previous submission was rejected — please provide clearer document images.</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Document type" required>
          <Select name="docType" required defaultValue="NID">
            {DOC_TYPES.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Document number" required hint="Stored masked; full value never displayed or logged.">
          <Input name="docNumber" required minLength={4} maxLength={40} placeholder="e.g. 1990123456789" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Document front" required hint="JPEG/PNG/WebP/PDF, max 8MB">
          <FileDrop name="docFront" required />
        </Field>
        <Field label="Document back (if applicable)">
          <FileDrop name="docBack" />
        </Field>
        <Field label="Live selfie" required hint="Clear face photo holding nothing">
          <FileDrop name="selfie" required accept="image/*" />
        </Field>
      </div>
      <p className="text-xs text-slate-500">
        Documents are stored privately with encryption at rest and strict access controls. Only authorized trust-team
        reviewers can view them; every view is audited.
      </p>
      <Button type="submit" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />} Submit for review
      </Button>
    </form>
  );
}

function FileDrop({ name, required, accept }: { name: string; required?: boolean; accept?: string }) {
  const [file, setFile] = React.useState<File | null>(null);
  return (
    <label className="flex h-[72px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-xs text-slate-500 hover:border-brand-400 hover:bg-brand-50">
      <UploadCloud className="h-4 w-4 shrink-0" />
      <span className="truncate">{file ? file.name : "Choose file"}</span>
      <input
        type="file"
        name={name}
        required={required}
        accept={accept ?? "image/*,application/pdf"}
        className="hidden"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}
