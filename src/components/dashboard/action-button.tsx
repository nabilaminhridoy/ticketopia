"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

type Props = {
  endpoint: string;
  body: Record<string, unknown>;
  method?: "POST" | "PATCH" | "PUT";
  confirmText?: string;
  successMessage?: string;
  multipart?: FormData;
  onDone?: () => void;
} & Omit<ButtonProps, "onClick">;

/** Generic action button: posts JSON/multipart to an API endpoint and refreshes. */
export function ActionButton({ endpoint, body, method = "POST", confirmText, successMessage, multipart, onDone, children, ...btn }: Props) {
  const [loading, setLoading] = React.useState(false);
  const router = useRouter();
  const { push } = useToast();

  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setLoading(true);
    try {
      const res = await apiFetch(endpoint, {
        method,
        ...(multipart ? { body: multipart } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      const json = await res.json().catch(() => ({ ok: false, error: "Unexpected response" }));
      if (!res.ok || !json.ok) {
        push("error", json.error ?? `Request failed (${res.status})`);
        setLoading(false);
        return;
      }
      push("success", successMessage ?? "Done");
      onDone?.();
      router.refresh();
    } catch {
      push("error", "Network error");
    }
    setLoading(false);
  }

  return (
    <Button {...btn} onClick={run} disabled={btn.disabled || loading}>
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </Button>
  );
}
