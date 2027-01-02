"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { ShoppingBag, Loader2 } from "lucide-react";

const LABELS: Record<string, string> = { BKASH: "Pay with bKash", SSLCOMMERZ: "Pay with SSLCommerz" };

export function BuyButton({ listingId, methods, disabled, disabledReason }: { listingId: string; methods: string[]; disabled?: boolean; disabledReason?: string }) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const { push } = useToast();

  async function buy(gateway: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, gateway }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Purchase could not be initiated");
        setLoading(false);
        return;
      }
      push("info", "Purchase created - redirecting to secure checkout…");
      // The payment page belongs to the provider, so leave the app for it
      window.location.assign(json.data.checkoutUrl);
    } catch {
      setError("Network error - please try again");
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="space-y-2">
        {methods.map((m, i) => (
          <Button key={m} variant={i === 0 ? "success" : "outline"} className="w-full rounded-xl py-3" size="lg" onClick={() => buy(m)} disabled={disabled || loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingBag className="h-4 w-4" />}
            {loading ? "Creating order…" : LABELS[m]}
          </Button>
        ))}
      </div>
      {methods.length === 0 && <p className="text-center text-sm text-amber-700">Online payment is not available right now.</p>}
      {disabled && disabledReason && <p className="mt-2 text-center text-xs text-amber-600">{disabledReason}</p>}
      {error && <p className="mt-2 text-center text-xs text-red-600">{error}</p>}
    </div>
  );
}
