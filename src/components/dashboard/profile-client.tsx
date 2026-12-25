"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Loader2, ShieldCheck, Mail, Smartphone, Send } from "lucide-react";

export function ProfileVerification({ email, phone, emailVerified, phoneVerified }: { email: string; phone: string | null; emailVerified: boolean; phoneVerified: boolean }) {
  const [stage, setStage] = React.useState<"idle" | "email-otp" | "phone-otp">("idle");
  const [code, setCode] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const router = useRouter();
  const { push } = useToast();

  async function send(purpose: "VERIFY_EMAIL" | "VERIFY_PHONE") {
    setLoading(true);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", purpose }),
    });
    const json = await res.json();
    setLoading(false);
    if (json.ok) {
      setStage(purpose === "VERIFY_EMAIL" ? "email-otp" : "phone-otp");
      push("info", "Code sent — in simulated mode it appears in your in-app notifications");
    } else {
      push("error", json.error ?? "Could not send code");
    }
  }

  async function verify(purpose: "VERIFY_EMAIL" | "VERIFY_PHONE") {
    setLoading(true);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", purpose, code }),
    });
    const json = await res.json();
    setLoading(false);
    if (json.ok) {
      push("success", purpose === "VERIFY_EMAIL" ? "Email verified" : "Phone verified");
      setStage("idle");
      setCode("");
      router.refresh();
    } else {
      push("error", json.error ?? "Invalid code");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => send("VERIFY_EMAIL")} disabled={emailVerified || loading}>
          <Mail className="h-4 w-4" /> {emailVerified ? "Email verified" : "Verify email"}
        </Button>
        <Button variant="outline" onClick={() => send("VERIFY_PHONE")} disabled={phoneVerified || !phone || loading}>
          <Smartphone className="h-4 w-4" /> {phoneVerified ? "Phone verified" : phone ? "Verify phone" : "Set phone first"}
        </Button>
      </div>
      {stage !== "idle" && (
        <div className="flex max-w-md items-end gap-2 rounded-lg bg-slate-50 p-3">
          <Field label={`6-digit code for ${stage === "email-otp" ? email : phone}`}>
            <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="123456" className="tracking-[0.3em]" />
          </Field>
          <Button onClick={() => verify(stage === "email-otp" ? "VERIFY_EMAIL" : "VERIFY_PHONE")} disabled={code.length !== 6 || loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Verify
          </Button>
        </div>
      )}
    </div>
  );
}

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [loading, setLoading] = React.useState(false);
  const router = useRouter();
  const { push } = useToast();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.get("name"), phone: form.get("phone") || null }),
      });
      const json = await res.json();
      if (json.ok) {
        push("success", "Profile updated");
        router.refresh();
      } else {
        push("error", json.error ?? "Update failed");
      }
    } catch {
      push("error", "Network error");
    }
    setLoading(false);
  }

  return (
    <form onSubmit={submit} className="grid max-w-xl gap-4 sm:grid-cols-2">
      <Field label="Full name" required>
        <Input name="name" defaultValue={name} required minLength={2} maxLength={100} />
      </Field>
      <Field label="Phone" hint="Changing your phone resets verification.">
        <Input name="phone" type="tel" defaultValue={phone} placeholder="+8801XXXXXXXXX" />
      </Field>
      <div>
        <Button type="submit" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Save changes
        </Button>
      </div>
    </form>
  );
}
