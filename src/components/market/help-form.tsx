"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Alert } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api-url";

const TOPICS = ["Buying a ticket", "Selling a ticket", "Payment", "Refund", "Cancellation", "Ticket verification", "Account and login", "Other"];

export function HelpForm() {
  const [note, setNote] = React.useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const details = [f.get("phone") && `Phone: ${f.get("phone")}`, f.get("code") && `Transaction code: ${f.get("code")}`].filter(Boolean);
    setBusy(true);
    setNote(null);
    try {
      const res = await apiFetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.get("name"),
          email: f.get("email"),
          subject: `Help Center: ${f.get("topic")}`,
          message: [...details, f.get("message")].join("\n"),
        }),
      });
      const json = await res.json();
      if (json.ok) {
        form.reset();
        setNote({ tone: "green", text: "Your request has been sent." });
      } else setNote({ tone: "red", text: json.error ?? "Could not send your request" });
    } catch {
      setNote({ tone: "red", text: "Network error. Please try again." });
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-xl2 border border-slate-200 bg-surface p-6 shadow-card sm:grid-cols-2 sm:p-8">
      <Field label="Full name" required><Input name="name" required minLength={2} maxLength={100} autoComplete="name" /></Field>
      <Field label="Phone"><PhoneInput name="phone" /></Field>
      <Field label="Email" required><Input name="email" type="email" required maxLength={160} autoComplete="email" /></Field>
      <Field label="Query type" required>
        <Select name="topic" required defaultValue="">
          <option value="" disabled>Select a topic</option>
          {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
      </Field>
      <div className="sm:col-span-2"><Field label="Transaction code (optional)"><Input name="code" maxLength={40} placeholder="TRX-XXXXXXXXXXXX" /></Field></div>
      <div className="sm:col-span-2"><Field label="Message" required><Textarea name="message" required minLength={10} maxLength={3500} rows={5} /></Field></div>
      {note && <div className="sm:col-span-2"><Alert tone={note.tone}>{note.text}</Alert></div>}
      <div className="sm:col-span-2"><Button type="submit" size="lg" disabled={busy}>{busy ? "Sending…" : "Submit request"}</Button></div>
    </form>
  );
}
