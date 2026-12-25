import { PageShell, Section, P, LI } from "@/components/market/page-shell";
import { Target, ShieldCheck, Compass, Database } from "lucide-react";

export const metadata = { title: "About" };

export default function AboutPage() {
  return (
    <PageShell
      badge="About"
      title="About Ticketopia"
      lead="Ticketopia is building the missing trust layer for ticket resale in Bangladesh: an authorized marketplace where providers decide what may be resold, and every decision is verifiable."
    >
      <Section title="Why we exist">
        <P>
          Second-hand tickets in Bangladesh are usually traded informally — WhatsApp groups, Facebook posts, cash at the
          gate. Buyers have no way to know whether a seller actually owns the ticket or whether the provider even permits
          resale, and sellers have no protection when buyers disappear. Informal resale also violates many providers&apos;
          policies outright.
        </P>
        <P>
          Ticketopia fixes this with an authorization-first model: nothing becomes purchasable unless the provider has
          authorized resale as an intermediary and the specific ticket proves eligible under the provider&apos;s own rules.
        </P>
      </Section>
      <div className="grid gap-5 sm:grid-cols-2">
        {[
          { icon: Target, t: "Our thesis", d: "Two-level authorization — provider authorization plus ticket-level eligibility — meaningfully reduces false authorizations and fraud acceptance compared with identifier-only or capability-only checks." },
          { icon: ShieldCheck, t: "Trust as a product", d: "Verification provenance, evidence references, policy versions and audit trails are first-class data, surfaced to users instead of hidden behind a marketing claim." },
          { icon: Compass, t: "Honest boundaries", d: "We say what we do not do: no primary ticketing, no new inventory, no claims of universal provider verification, no fund custody without payment-partner approval." },
          { icon: Database, t: "Research built-in", d: "An admin-only Research Lab replays synthetic scenarios against baseline and proposed methods and exports the metrics used to evaluate the model." },
        ].map((f) => (
          <div key={f.t} className="rounded-xl2 border border-slate-200 bg-white p-5 shadow-card">
            <f.icon className="h-6 w-6 text-brand-600" />
            <h2 className="mt-3 text-sm font-semibold text-navy-900">{f.t}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.d}</p>
          </div>
        ))}
      </div>
      <Section title="Product principles">
        <LI items={[
          "Authorization before commerce — no evidence, no listing.",
          "Transparent fees and provenance — buyers always see the fee and where verification came from.",
          "Privacy by default — QR codes, PNRs and identity documents are private data with signed access.",
          "Operational honesty — simulated providers are labelled; auto-completion never claims attendance.",
        ]} />
      </Section>
    </PageShell>
  );
}
