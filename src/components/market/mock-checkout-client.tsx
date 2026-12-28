"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert, Badge, StatusBadge } from "@/components/ui/primitives";
import { ShieldCheck, Smartphone, Landmark, Loader2 } from "lucide-react";

type Info = {
  paymentId: string;
  amount: string;
  kind: string;
  txnCode: string;
  buyerEmail: string;
};

/**
 * MOCK GATEWAY CHECKOUT (sandbox only).
 * Clearly labelled as a simulated gateway - never presented as bKash/SSLCommerz.
 * Disabled entirely when PAYMENT_MODE=live.
 */
export function MockCheckoutClient() {
  const params = useSearchParams();
  const router = useRouter();
  const [info, setInfo] = React.useState<Info | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState<string | null>(null);

  React.useEffect(() => {
    const payment = params.get("payment");
    if (!payment) {
      setError("Missing payment reference");
      return;
    }
    apiFetch("/api/checkout/mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId: payment, outcome: "__lookup_only__" }),
    }).catch(() => undefined);
    // Load payment info from session-scoped API
    apiFetch(`/api/checkout/mock/info?payment=${payment}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.ok) setInfo(json.data);
        else setError(json.error ?? "Payment not found");
      })
      .catch(() => setError("Could not load payment"));
  }, [params]);

  async function choose(outcome: "success" | "fail" | "cancel") {
    if (!info) return;
    setLoading(outcome);
    try {
      const res = await apiFetch("/api/checkout/mock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: info.paymentId, outcome }),
      });
      const json = await res.json();
      if (json.ok) {
        router.push(json.data.redirect);
        router.refresh();
      } else {
        setError(json.error ?? "Checkout failed");
        setLoading(null);
      }
    } catch {
      setError("Network error");
      setLoading(null);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-lg space-y-4">
        <Alert tone="amber" title="SANDBOX / MOCK GATEWAY - simulated payment">
          This page simulates a mobile-financial-services checkout for development and demonstrations.
          It is <strong>not</strong> bKash or SSLCommerz, and no real money moves. When real gateway credentials and
          agreements are configured (PAYMENT_MODE=live), this mock page is disabled entirely.
        </Alert>
        <div className="rounded-xl2 border border-slate-200 bg-surface shadow-lift">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-brand-600" />
              <h1 className="text-sm font-bold text-ink">Mock MFS Checkout</h1>
              <Badge tone="purple">SANDBOX</Badge>
            </div>
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
          </div>
          {error ? (
            <div className="px-5 py-6">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          ) : !info ? (
            <div className="flex items-center justify-center px-5 py-10">
              <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
            </div>
          ) : (
            <div className="px-5 py-4">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Transaction</dt><dd className="font-medium">{info.txnCode}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Paying as</dt><dd className="font-medium">{info.buyerEmail}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Purpose</dt><dd className="font-medium">{info.kind.replaceAll("_", " ")}</dd></div>
                <div className="flex justify-between border-t border-slate-100 pt-2">
                  <dt className="font-semibold text-ink">Amount due</dt>
                  <dd className="text-lg font-bold text-ink">৳{info.amount}</dd>
                </div>
              </dl>
              <div className="mt-5 space-y-2">
                <button
                  onClick={() => choose("success")}
                  disabled={!!loading}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                >
                  <span className="flex items-center gap-2"><Landmark className="h-4 w-4" /> Mock bKash account ·•••001</span>
                  {loading === "success" ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Pay ৳{info.amount}</span>}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => choose("fail")}
                    disabled={!!loading}
                    className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    Simulate failure
                  </button>
                  <button
                    onClick={() => choose("cancel")}
                    disabled={!!loading}
                    className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel payment
                  </button>
                </div>
              </div>
            </div>
          )}
          <div className="border-t border-slate-100 px-5 py-3">
            <p className="text-[11px] text-slate-400">
              The result is processed through the same payment pipeline as a real gateway: verification, state transition,
              ledger entries and notifications. Idempotency prevents double processing.
            </p>
          </div>
        </div>
        <p className="text-center text-xs text-slate-400">
          <a href="/user/dashboard/purchases" className="underline">Back to purchases</a>
        </p>
      </div>
    </div>
  );
}
