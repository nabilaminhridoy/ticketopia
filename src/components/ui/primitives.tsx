import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl2 border border-slate-200 bg-white shadow-card", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1 border-b border-slate-100 px-5 py-4", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-base font-semibold text-navy-900", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-slate-500", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center gap-3 border-t border-slate-100 px-5 py-3.5", className)} {...props} />;
}

// ── Badge ──
const badgeStyles: Record<string, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200",
  navy: "bg-navy-50 text-navy-800 ring-navy-100",
  blue: "bg-brand-50 text-brand-700 ring-brand-100",
  cyan: "bg-cyanx-50 text-cyanx-600 ring-cyanx-100",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
  red: "bg-red-50 text-red-700 ring-red-100",
  purple: "bg-violet-50 text-violet-700 ring-violet-100",
};

export function Badge({ tone = "gray", className, children }: { tone?: keyof typeof badgeStyles; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", badgeStyles[tone], className)}>
      {children}
    </span>
  );
}

// ── Status badge: maps domain statuses to tones ──
const statusTone: Record<string, keyof typeof badgeStyles> = {
  // authorization
  AUTHORIZED: "green", CONDITIONAL: "amber", NOT_AUTHORIZED: "red", UNKNOWN: "gray",
  PENDING_REVIEW: "amber", EXPIRED: "red", REVOKED: "red",
  // ticket
  VERIFIED: "green", REJECTED: "red", RESALE_INELIGIBLE: "red", VERIFICATION_UNAVAILABLE: "gray",
  SUBMITTED: "blue", PENDING_VERIFICATION: "amber", REQUIRES_REVIEW: "amber",
  // listing
  ACTIVE: "green", PAUSED: "amber", DRAFT: "gray",
  PENDING_APPROVAL: "amber", APPROVED: "green", SOLD: "blue", CANCELLED: "gray",
  // eligibility
  ELIGIBLE: "green", INELIGIBLE: "red", UNDETERMINED: "gray",
  // transaction
  AWAITING_PAYMENT: "amber", PAYMENT_CONFIRMED: "blue", FULFILLMENT_PENDING: "blue",
  FULFILLMENT_PROCESSING: "blue", FULFILLED: "blue", AWAITING_COMPLETION: "blue",
  GRACE_PERIOD: "amber", PROVIDER_CONFIRMED: "cyan", AUTO_COMPLETED: "cyan",
  UNDER_REVIEW: "amber", DISPUTED: "red", COMPLETED: "green",
  // money
  SUCCEEDED: "green", FAILED: "red", INITIATED: "blue", PROCESSING: "blue", REFUNDED: "purple",
  PROCESSED: "green", REQUESTED: "blue",
  // KYC/payout
  PENDING: "amber", NONE: "gray", PAID: "green", ON_HOLD: "amber",
  // fulfillment
  UP: "green", DOWN: "red", DEGRADED: "amber", CONFIRMED: "green", DELIVERED: "blue",
  ARRANGED: "blue", IN_TRANSIT: "blue",
  // provenance / mode
  SIMULATED: "purple", SANDBOX: "purple", REAL: "green",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = statusTone[status] ?? "gray";
  return <Badge tone={tone} className={className}>{status.replaceAll("_", " ")}</Badge>;
}

export function EmptyState({ icon, title, description, action }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl2 border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      {icon && <div className="mb-3 text-slate-300">{icon}</div>}
      <h3 className="text-sm font-semibold text-navy-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "blue", title, children, className }: { tone?: "blue" | "amber" | "red" | "green" | "gray"; title?: string; children: React.ReactNode; className?: string }) {
  const tones: Record<string, string> = {
    blue: "bg-brand-50 border-brand-100 text-brand-700",
    amber: "bg-amber-50 border-amber-200 text-amber-800",
    red: "bg-red-50 border-red-200 text-red-700",
    green: "bg-emerald-50 border-emerald-200 text-emerald-800",
    gray: "bg-slate-50 border-slate-200 text-slate-700",
  };
  return (
    <div className={cn("rounded-xl2 border px-4 py-3 text-sm", tones[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={cn(title && "mt-1")}>{children}</div>
    </div>
  );
}
