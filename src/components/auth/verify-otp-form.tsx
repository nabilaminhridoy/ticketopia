"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { OTP_TTL_SECONDS } from "@/lib/validation";
import { Alert } from "@/components/ui/primitives";

export function VerifyOtpForm({ next }: { next: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const verify = params.get("verify"); // "email" | "phone": signed-in verification
  const wanted = params.get("next");
  const target = wanted && /^\/(?![\/\\])/.test(wanted) ? wanted : next;
  const [code, setCode] = React.useState("");
  const [note, setNote] = React.useState<{ tone: "red" | "blue"; text: string } | null>(null);

  // Set only for demo accounts, right after their password was accepted
  const [demo, setDemo] = React.useState<string | null>(null);
  React.useEffect(() => { setDemo(sessionStorage.getItem("tp-demo-otp")); }, []);

  // Codes live for three minutes
  const [left, setLeft] = React.useState(OTP_TTL_SECONDS);
  React.useEffect(() => {
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  const bySms = params.get("channel") === "sms";

  async function post(path: string, body: object) {
    try {
      const res = await apiFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!json.ok) setNote({ tone: "red", text: json.error ?? "Something went wrong" });
      if (json.ok && json.data?.demoCode) setDemo(json.data.demoCode);
      return json.ok as boolean;
    } catch {
      setNote({ tone: "red", text: "Network error. Please try again." });
      return false;
    }
  }

  async function send(channel: "EMAIL" | "SMS") {
    if (await post("/api/auth/request-otp", { channel, verify: !!verify })) {
      setLeft(OTP_TTL_SECONDS);
      setNote({ tone: "blue", text: channel === "SMS" ? "Code sent by SMS." : "Code sent by email." });
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await post("/api/auth/verify-otp", { code })) {
      sessionStorage.removeItem("tp-demo-otp");
      router.push(target);
      router.refresh();
    }
  }

  return (
    <div className="rounded-xl2 border border-slate-200 bg-surface p-7">
      <h1 className="text-xl font-bold text-ink">Verify OTP</h1>
      {note && <Alert tone={note.tone} className="mt-4">{note.text}</Alert>}
      {demo && (
        <Alert tone="blue" className="mt-4">
          Demo account code: <button type="button" className="cursor-pointer font-semibold underline" onClick={() => setCode(demo)}>{demo}</button>
        </Alert>
      )}
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <Field label="6-digit code" required>
          <Input required autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} className="bg-surface" />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={code.length !== 6}>Verify</Button>
      </form>
      <p className="mt-3 text-center text-sm text-slate-500">
        {left > 0 ? <>Code expires in <span data-no-translate>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span></> : "The code has expired. Request a new one."}
      </p>
      <div className="mt-3 flex justify-center gap-4 text-sm text-accent-500">
        {verify ? (
          <button type="button" onClick={() => send(verify === "phone" ? "SMS" : "EMAIL")}>Send code</button>
        ) : (
          <button type="button" onClick={() => send(bySms ? "SMS" : "EMAIL")}>Resend code</button>
        )}
      </div>
    </div>
  );
}
