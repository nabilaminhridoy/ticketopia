"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { X, CheckCircle2, AlertCircle, Info } from "lucide-react";

// ── Table ──
export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="tp-scrollbar overflow-x-auto rounded-xl2 border border-slate-200 bg-white shadow-card">
      <table className={cn("w-full text-left text-sm", className)} {...props} />
    </div>
  );
}

export function THead({ children }: { children: React.ReactNode }) {
  return <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">{children}</thead>;
}

export function TH({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn("whitespace-nowrap px-4 py-3 font-semibold", className)} {...props} />;
}

export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-t border-slate-100 transition-colors hover:bg-slate-50/60", className)} {...props} />;
}

export function TD({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-4 py-3 align-middle text-slate-700", className)} {...props} />;
}

// ── Dialog (accessible enough for this context; portal-free overlay) ──
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn("relative z-10 tp-fade-up w-full rounded-xl2 bg-white shadow-lift", wide ? "max-w-2xl" : "max-w-md")}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-navy-900">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer" aria-label="Close dialog">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

// ── Toast context ──
type Toast = { id: number; kind: "success" | "error" | "info"; message: string };
const ToastCtx = React.createContext<{ push: (kind: Toast["kind"], message: string) => void }>({ push: () => undefined });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const push = React.useCallback((kind: Toast["kind"], message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="tp-fade-up pointer-events-auto flex items-start gap-2.5 rounded-xl2 border border-slate-200 bg-white px-4 py-3 shadow-lift">
            {t.kind === "success" && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />}
            {t.kind === "error" && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />}
            {t.kind === "info" && <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />}
            <p className="text-sm text-slate-700">{t.message}</p>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return React.useContext(ToastCtx);
}

// ── Tabs ──
export function Tabs({ tabs, active, onChange }: { tabs: { key: string; label: string; count?: number }[]; active: string; onChange: (k: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl2 border border-slate-200 bg-white p-1 shadow-card">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={cn(
            "cursor-pointer rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors",
            active === t.key ? "bg-navy-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          {t.label}
          {t.count !== undefined && <span className={cn("ml-1.5 rounded-full px-1.5 py-0.5 text-[10px]", active === t.key ? "bg-white/20" : "bg-slate-100 text-slate-500")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ── Copyable / client helpers used across dashboards ──
export function StatCard({ label, value, hint, tone = "navy", icon }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "navy" | "blue" | "cyan" | "green" | "amber" | "red"; icon?: React.ReactNode }) {
  const tones: Record<string, string> = {
    navy: "bg-navy-900 text-white",
    blue: "bg-brand-600 text-white",
    cyan: "bg-cyanx-500 text-navy-900",
    green: "bg-emerald-600 text-white",
    amber: "bg-amber-500 text-white",
    red: "bg-red-600 text-white",
  };
  return (
    <div className="rounded-xl2 border border-slate-200 bg-white shadow-card">
      <div className="flex items-start justify-between px-5 pt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {icon && <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", tones[tone])}>{icon}</span>}
      </div>
      <p className="px-5 pb-2 pt-1 text-2xl font-bold tracking-tight text-navy-900">{value}</p>
      {hint && <p className="px-5 pb-4 text-xs text-slate-400">{hint}</p>}
      {!hint && <div className="pb-3" />}
    </div>
  );
}
