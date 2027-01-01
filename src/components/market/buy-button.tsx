"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { ShoppingBag, Loader2 } from "lucide-react";

export function BuyButton({ listingId, disabled, disabledReason }: { listingId: string; disabled?: boolean; disabledReason?: string }) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  const { push } = useToast();

  async function buy() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Purchase could not be initiated");
        setLoading(false);
        return;
      }
      push("info", "Purchase created - redirecting to secure checkout…");
      // SSLCommerz is another website, so leave the app for it
      if (json.data.checkoutUrl.startsWith("http")) window.location.assign(json.data.checkoutUrl);
      else router.push(json.data.checkoutUrl);
    } catch {
      setError("Network error - please try again");
      setLoading(false);
    }
  }

  return (
    <div>
      <Button variant="success" className="w-full rounded-xl py-3" size="lg" onClick={buy} disabled={disabled || loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingBag className="h-4 w-4" />}
        {loading ? "Creating order…" : "Buy now"}
      </Button>
      {disabled && disabledReason && <p className="mt-2 text-center text-xs text-amber-600">{disabledReason}</p>}
      {error && <p className="mt-2 text-center text-xs text-red-600">{error}</p>}
    </div>
  );
}
