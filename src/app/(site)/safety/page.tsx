import { PageShell, Section, P, LI } from "@/components/market/page-shell";
import { Lock, Eye, ShieldAlert, BadgeCheck, ScanSearch, FileSearch } from "lucide-react";

export const metadata = { title: "Safety & Trust" };

export default function SafetyPage() {
  return (
    <PageShell
      badge="Safety & trust"
      title="Safety is a system, not a slogan"
      lead="Ticketopia protects buyers and sellers with explicit, auditable rules — from private ticket storage to payout holds during disputes."
    >
      <div className="grid gap-5 sm:grid-cols-2">
        {[
          { icon: Lock, t: "Private ticket documents", d: "Ticket images, QR codes and PNRs are stored in private storage with signed, short-lived download URLs. They never appear in public listing APIs or insecure notifications." },
          { icon: Eye, t: "Append-only audit log", d: "KYC reviews, listing moderation, refunds, payouts and admin actions are all recorded with actor, time and metadata for accountability." },
          { icon: ShieldAlert, t: "Fraud & duplicate defence", d: "Duplicate PNR/ticket detection, risk scoring on price ratios and account age, and manual-review routing for gray areas." },
          { icon: BadgeCheck, t: "Identity-verified sellers", d: "Government ID plus live selfie, reviewed by humans. Payout accounts are verified before disbursement." },
          { icon: ScanSearch, t: "Two-level authorization", d: "Provider authorization + ticket eligibility, both required. Every listing shows its verification provenance." },
          { icon: FileSearch, t: "Dispute handling", d: "Either party can dispute before the grace window closes. Disputes suspend payouts immediately and are resolved with recorded evidence." },
        ].map((f) => (
          <div key={f.t} className="rounded-xl2 border border-slate-200 bg-white p-5 shadow-card">
            <f.icon className="h-6 w-6 text-brand-600" />
            <h2 className="mt-3 text-sm font-semibold text-navy-900">{f.t}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.d}</p>
          </div>
        ))}
      </div>

      <Section title="Safe handover guidance (hardcopy)">
        <LI items={[
          "Meet at busy public places — mall entrances, metro stations, branded coffee shops. Never share home addresses; the platform only stores a location hint.",
          "Inspect the physical ticket against the listing details before paying the seller directly.",
          "Use courier COD where the operator supports it — the courier fee is recorded separately from the ticket price.",
          "Confirm receipt in your dashboard so the seller's payout path can proceed; if anything is wrong, raise a dispute immediately.",
        ]} />
      </Section>

      <Section title="What Ticketopia never does">
        <LI items={[
          "Does not store raw passwords, OTPs, gateway secrets or full identity documents in logs.",
          "Does not forward the seller's original e-ticket when the provider requires transfer or reissue.",
          "Does not record a seller's ticket price as platform revenue when the buyer paid the seller directly.",
          "Does not perform continuous location tracking — location is requested only for a specific feature, with consent.",
          "Does not auto-complete a transaction while an active dispute exists.",
        ]} />
      </Section>
    </PageShell>
  );
}
