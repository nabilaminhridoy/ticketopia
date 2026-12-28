"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/client";
import { Send, Loader2 } from "lucide-react";

export function ContactForm() {
  const [loading, setLoading] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const { push } = useToast();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    try {
      const res = await apiFetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"), email: form.get("email"), subject: form.get("subject"), message: form.get("message"),
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setDone(true);
        push("success", "Message received - our team will reply by email.");
      } else {
        push("error", json.error ?? "Could not send message");
      }
    } catch {
      push("error", "Network error - please try again");
    }
    setLoading(false);
  }

  if (done) {
    return (
      <div className="rounded-xl2 border border-emerald-200 bg-emerald-50 px-5 py-6 text-sm text-emerald-800">
        <p className="font-semibold">Message received.</p>
        <p className="mt-1">It is stored in the support queue and visible to the admin team. We reply by email.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-xl2 border border-slate-200 bg-surface p-6 shadow-card">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" required>
          <Input name="name" required maxLength={100} placeholder="Full name" />
        </Field>
        <Field label="Email" required>
          <Input name="email" type="email" required maxLength={160} placeholder="you@example.com" />
        </Field>
      </div>
      <Field label="Subject" required>
        <Input name="subject" required maxLength={150} placeholder="e.g. Transaction TRX-XXXX question" />
      </Field>
      <Field label="Message" required hint="Include transaction codes (TRX-…) and ticket codes (TKT-…) when relevant.">
        <Textarea name="message" required maxLength={4000} rows={6} placeholder="How can we help?" />
      </Field>
      <Button type="submit" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Send message
      </Button>
    </form>
  );
}
