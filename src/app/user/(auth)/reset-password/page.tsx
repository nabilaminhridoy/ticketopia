"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { PASSWORD_HINT, PASSWORD_PATTERN } from "@/lib/validation";
import { Alert } from "@/components/ui/primitives";
import { KeyRound, Loader2 } from "lucide-react";

function ResetPasswordForm() {
  const [stage, setStage] = React.useState<"request" | "reset">("reset");
  const [email, setEmail] = React.useState(useSearchParams().get("id") ?? "");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();

  async function requestCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await apiFetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: email }),
    });
    const json = await res.json();
    setLoading(false);
    if (json.ok) setStage("reset");
    else setError(json.error ?? "Could not send reset code");
  }

  async function resetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const res = await apiFetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: email, code: form.get("code"), password: form.get("password") }),
    });
    const json = await res.json();
    setLoading(false);
    if (json.ok) {
      router.push("/user/login");
      router.refresh();
    } else {
      setError(json.error ?? "Reset failed");
    }
  }

  return (
    <div className="rounded-xl2 border border-slate-200 bg-surface p-7 shadow-lift backdrop-blur">
      <h1 className="text-xl font-bold text-ink">Reset Password</h1>
      <p className="mt-1 text-sm text-slate-400">
        {stage === "request"
          ? "Enter your email or phone number. We will send a 6-digit code that is valid for 3 minutes."
          : "Enter the 6-digit code and your new password."}
      </p>
      {error && <Alert tone="red" className="mt-4">{error}</Alert>}
      {stage === "request" ? (
        <form onSubmit={requestCode} className="mt-5 space-y-4">
          <Field label="Email or phone" required>
            <Input required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com or 01XXXXXXXXX" className="bg-surface" />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Send reset code
          </Button>
        </form>
      ) : (
        <form onSubmit={resetPassword} className="mt-5 space-y-4">
          <Field label="Email or phone" required>
            <Input required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com or 01XXXXXXXXX" className="bg-surface" />
          </Field>
          <Field label="Reset code" required>
            <Input name="code" required inputMode="numeric" maxLength={6} placeholder="123456" className="bg-surface text-center tracking-[0.3em]" />
          </Field>
          <Field label="New password" required hint={PASSWORD_HINT}>
            <Input name="password" type="password" maxLength={32} pattern={PASSWORD_PATTERN} title={PASSWORD_HINT} required minLength={8} autoComplete="new-password" placeholder="••••••••" className="bg-surface" />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Set new password
          </Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-slate-400">
        Remembered it? <Link href="/user/login" className="font-semibold text-accent-500 hover:underline">Log in</Link>
      </p>
    </div>
  );
}

export default function Page() {
  return <React.Suspense><ResetPasswordForm /></React.Suspense>;
}
