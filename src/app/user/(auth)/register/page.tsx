"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { PASSWORD_HINT, PASSWORD_PATTERN } from "@/lib/validation";
import { Alert } from "@/components/ui/primitives";
import { UserRoundPlus, Loader2, ShieldCheck } from "lucide-react";

export default function RegisterPage() {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [otp, setOtp] = React.useState("");
  const [verifying, setVerifying] = React.useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"), email: form.get("email"), phone: form.get("phone"), password: form.get("password"),
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Registration failed");
        setLoading(false);
        return;
      }
      setSentTo(String(form.get("email")));
      setLoading(false);
    } catch {
      setError("Network error — please try again");
      setLoading(false);
    }
  }

  async function verifyOtp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setVerifying(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: sentTo, code: otp, purpose: "VERIFY_EMAIL" }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Invalid code");
        setVerifying(false);
        return;
      }
      router.push("/user/dashboard");
      router.refresh();
    } catch {
      setError("Network error — please try again");
      setVerifying(false);
    }
  }

  React.useEffect(() => {
    if (sentTo) router.push(`/user/verify-otp?email=${encodeURIComponent(sentTo)}`);
  }, [sentTo, router]);

  if (sentTo) {
    return (
      <div className="rounded-xl2 border border-slate-200 bg-surface p-7 shadow-lift backdrop-blur">
        <h1 className="text-xl font-bold text-ink">Register</h1>
        <p className="mt-1 text-sm text-slate-400">
          We sent a 6-digit code to <strong className="text-ink">{sentTo}</strong>. In simulated email mode, the code is
          written to the in-app notifications and delivery logs.
        </p>
        {error && <Alert tone="red" className="mt-4">{error}</Alert>}
        <form onSubmit={verifyOtp} className="mt-5 space-y-4">
          <Field label="Verification code" required>
            <Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="123456" className="bg-surface text-center text-lg tracking-[0.4em]" />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={verifying || otp.length !== 6}>
            {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Verify & continue
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">Check the notifications bell after logging in if you did not receive an email.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl2 border border-slate-200 bg-surface p-7 shadow-lift backdrop-blur">
      <h1 className="text-xl font-bold text-ink">Register</h1>
      <p className="mt-1 text-sm text-slate-400">One account for buying and selling. Email verification required.</p>
      {error && <Alert tone="red" className="mt-4">{error}</Alert>}
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <Field label="Full name" required>
          <Input name="name" required maxLength={100} placeholder="Your name" className="bg-surface" />
        </Field>
        <Field label="Email" required>
          <Input name="email" type="email" required maxLength={160} placeholder="you@gmail.com" className="bg-surface" />
        </Field>
        <Field label="Phone" required>
          <PhoneInput name="phone" required />
        </Field>
        <Field label="Password" required hint={PASSWORD_HINT}>
          <Input name="password" type="password" required minLength={8} maxLength={32} pattern={PASSWORD_PATTERN} title={PASSWORD_HINT} autoComplete="new-password" placeholder="••••••••" className="bg-surface" />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserRoundPlus className="h-4 w-4" />} Create account
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-400">
        Already have an account? <Link href="/user/login" className="font-semibold text-accent-500 hover:underline">Log in</Link>
      </p>
    </div>
  );
}
