"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/primitives";

export function VerifyOtpForm({ next }: { next: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const verify = params.get("verify"); // "email" | "phone": signed-in verification
  const wanted = params.get("next");
  const target = wanted && /^\/(?![\/\\])/.test(wanted) ? wanted : next;
  const [code, setCode] = React.useState("");
  const [note, setNote] = React.useState<{ tone: "red" | "blue"; text: string } | null>(null);

  async function post(path: string, body: object) {
    try {
      const res = await apiFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!json.ok) setNote({ tone: "red", text: json.error ?? "Something went wrong" });
      return json.ok as boolean;
    } catch {
      setNote({ tone: "red", text: "Network error. Please try again." });
      return false;
    }
  }

  async function send(channel: "EMAIL" | "SMS") {
    if (await post("/api/auth/request-otp", { channel, verify: !!verify })) {
      setNote({ tone: "blue", text: channel === "SMS" ? "Code sent by SMS." : "Code sent by email." });
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await post("/api/auth/verify-otp", { code })) {
      router.push(target);
      router.refresh();
    }
  }

  return (
    <div className="rounded-xl2 border border-slate-200 bg-surface p-7">
      <h1 className="text-xl font-bold text-ink">Enter your code</h1>
      {note && <Alert tone={note.tone} className="mt-4">{note.text}</Alert>}
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <Field label="6-digit code" required>
          <Input required autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} className="bg-surface" />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={code.length !== 6}>Verify</Button>
      </form>
      <div className="mt-4 flex justify-center gap-4 text-sm text-accent-500">
        {verify !== "phone" && <button type="button" onClick={() => send("EMAIL")}>Send by email</button>}
        {verify !== "email" && <button type="button" onClick={() => send("SMS")}>Send by SMS</button>}
      </div>
    </div>
  );
}
