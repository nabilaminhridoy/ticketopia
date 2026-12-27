"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";

const CATEGORIES = ["REGISTRATION", "SECURITY", "TRANSACTION", "PAYMENT", "VERIFICATION", "LISTING", "FULFILLMENT", "REFUND", "PAYOUT", "DISPUTE", "ADMIN"];
const CHANNELS = ["IN_APP", "EMAIL", "SMS", "PUSH"];

export function NotificationPreferences({ initialPrefs }: { initialPrefs: Record<string, Record<string, boolean>> }) {
  const [prefs, setPrefs] = React.useState(initialPrefs);
  const { push } = useToast();

  async function toggle(category: string, channel: string, next: boolean) {
    const merged: Record<string, Record<string, boolean>> = {};
    // carry over current UI state, then flip the one channel
    for (const cat of CATEGORIES) {
      for (const ch of CHANNELS) {
        const current = ch === "IN_APP" ? true : prefs[cat]?.[ch] !== false;
        merged[cat] = merged[cat] ?? {};
        merged[cat][ch] = current;
      }
    }
    merged[category][channel] = next;
    setPrefs((p) => ({ ...p, [category]: { ...p[category], [channel]: next } }));
    const res = await apiFetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefs: merged }),
    });
    if (res.ok) push("success", "Preferences saved");
    else {
      setPrefs(initialPrefs);
      push("error", "Could not save preferences");
    }
  }

  return (
    <div className="tp-scrollbar overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="text-slate-400">
          <tr>
            <th className="py-2 font-semibold">Category</th>
            {CHANNELS.map((c) => (
              <th key={c} className="py-2 text-center font-semibold">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CATEGORIES.map((cat) => (
            <tr key={cat} className="border-t border-slate-100">
              <td className="py-2 font-medium text-slate-700">{cat}</td>
              {CHANNELS.map((ch) => {
                const enabled = ch === "IN_APP" ? true : prefs[cat]?.[ch] !== false;
                return (
                  <td key={ch} className="py-2 text-center">
                    <Toggle on={enabled} disabled={ch === "IN_APP"} onChange={(v) => toggle(cat, ch, v)} label={`${cat} ${ch}`} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Toggle({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`mx-auto flex h-5 w-9 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-brand-600" : "bg-slate-300"}`}
      aria-label={label}
    >
      <span className={`mx-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
    </button>
  );
}

export function NotificationControls() {
  const router = useRouter();
  const { push } = useToast();
  return (
    <Button
      variant="outline"
      onClick={async () => {
        await apiFetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) });
        push("success", "All notifications marked read");
        router.refresh();
      }}
    >
      Mark all read
    </Button>
  );
}
