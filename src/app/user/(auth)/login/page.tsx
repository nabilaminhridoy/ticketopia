"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/primitives";
import { LogIn, Loader2, MailCheck } from "lucide-react";

function LoginForm() {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/user/dashboard";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: form.get("identifier"), password: form.get("password") }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Login failed");
        setLoading(false);
        return;
      }
      if (json.data?.demoCode) sessionStorage.setItem("tp-demo-otp", json.data.demoCode);
      else sessionStorage.removeItem("tp-demo-otp");
      router.push(`/user/verify-otp?channel=${json.data?.channel === "SMS" ? "sms" : "email"}&next=${encodeURIComponent(next)}`);
      router.refresh();
    } catch {
      setError("Network error - please try again");
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl2 border border-slate-200 bg-surface p-7 shadow-lift backdrop-blur">
      <h1 className="text-xl font-bold text-ink">Login</h1>
      <p className="mt-1 text-sm text-slate-400">Log in to buy tickets or manage your listings.</p>
      {error && <Alert tone="red" className="mt-4">{error}</Alert>}
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <Field label="Email or phone" required>
          <Input name="identifier" required autoComplete="username" placeholder="you@gmail.com or 01XXXXXXXXX" className="bg-surface" />
        </Field>
        <Field label="Password" required>
          <Input name="password" type="password" required autoComplete="current-password" placeholder="••••••••" className="bg-surface" />
        </Field>
        <div className="flex justify-end">
          <Link href="/user/forgot-password" className="text-xs font-medium text-accent-500 hover:underline">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} Log in
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-400">
        New to Ticketopia? <Link href="/user/register" className="font-semibold text-accent-500 hover:underline">Create an account</Link>
      </p>
      {process.env.NODE_ENV !== "production" && (
        <div className="mt-5 rounded-lg bg-slate-100 px-4 py-3 text-[11px] leading-relaxed text-slate-400">
          <p className="font-semibold text-slate-600"><MailCheck className="mr-1 inline h-3.5 w-3.5" />Demo accounts (seed data):</p>
          <p className="mt-1">buyer@ticketopia.dev / Buyer#Pass1</p>
          <p>seller@ticketopia.dev / Seller#Pass1 (KYC approved)</p>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={<div className="h-80 animate-pulse rounded-xl2 bg-slate-100" />}>
      <LoginForm />
    </React.Suspense>
  );
}
