import { Badge } from "@/components/ui/primitives";
import Link from "next/link";

export function PageShell({ title, lead, badge, children }: { title: string; lead?: string; badge?: string; children: React.ReactNode }) {
  return (
    <div className="bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          {badge && <Badge tone="blue">{badge}</Badge>}
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-navy-900">{title}</h1>
          {lead && <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">{lead}</p>}
        </div>
      </div>
      <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">{children}</div>
    </div>
  );
}

export function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl2 border border-slate-200 bg-white p-6 shadow-card">
      {title && <h2 className="text-lg font-bold text-navy-900">{title}</h2>}
      <div className={title ? "mt-3 space-y-3" : "space-y-3"}>{children}</div>
    </section>
  );
}

export function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-relaxed text-slate-600">{children}</p>;
}

export function LI({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((t, i) => (
        <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
          {t}
        </li>
      ))}
    </ul>
  );
}

export function CTALink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-block rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-700">
      {label}
    </Link>
  );
}
