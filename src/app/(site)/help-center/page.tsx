import Link from "next/link";
import { PageShell } from "@/components/market/page-shell";
import { HelpForm } from "@/components/market/help-form";

export const metadata = { title: "Help Center" };

const TOPICS = [
  { href: "/faqs", title: "FAQs", text: "Answers to common questions." },
  { href: "/refund-policy", title: "Refund Policy", text: "When and how money is returned." },
  { href: "/cancellation-policy", title: "Cancellation Policy", text: "When an order or listing can be cancelled." },
];

export default function Page() {
  return (
    <PageShell title="Help Center" lead="Tell us what you need help with and our team will get back to you.">
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {TOPICS.map((t) => (
          <Link key={t.href} href={t.href} className="rounded-xl2 border border-slate-200 bg-surface p-5 transition hover:shadow-lift">
            <span className="block text-sm font-semibold text-ink">{t.title}</span>
            <span className="mt-1 block text-sm text-slate-600">{t.text}</span>
          </Link>
        ))}
      </div>
      <HelpForm />
    </PageShell>
  );
}
