import { PageShell, Section, P, LI, CTALink } from "@/components/market/page-shell";

export const metadata = { title: "How It Works" };

export default function HowItWorksPage() {
  return (
    <PageShell
      badge="Process"
      title="How Ticketopia works"
      lead="Ticketopia is an authorized secondary ticket resale marketplace — not a primary booking platform. Tickets only reach the marketplace after the provider authorizes resale and the individual ticket proves eligible."
    >
      <Section title="1. Every listing starts with provider authorization">
        <P>
          Before any ticket can be listed, we evaluate the provider at platform level: has it authorized Ticketopia as a
          resale intermediary, under what scope, for which categories and territory, backed by verifiable evidence such as
          an agreement, a portal record or a provider API confirmation? Expired, revoked, unknown or evidence-less
          authorization blocks resale. Technical transfer capability never grants commercial permission.
        </P>
      </Section>
      <Section title="2. Then the ticket itself is checked">
        <P>
          Each submitted ticket passes a hybrid verification pipeline: document validation, seller authority evidence,
          provider authorization, ticket-level eligibility (status, transfer restrictions, resale windows, route/event
          restrictions), provider ticket status, duplicate detection and risk assessment. QR codes, PNRs, screenshots or
          PDFs alone never prove authenticity or eligibility.
        </P>
        <LI items={[
          "Verified tickets can proceed to listing with a price check against the official provider price.",
          "Gray-area tickets are routed to manual review by the trust team.",
          "Ineligible tickets are rejected with the exact policy rule recorded.",
        ]} />
      </Section>
      <Section title="3. Selling">
        <LI items={[
          "Identity verification once: government ID plus a live selfie, reviewed by our trust team.",
          "Submit tickets with documents; the engine evaluates each one and records a transparent decision.",
          "Price your ticket: 0 < price ≤ official provider price, with the official price verified through the provider adapter (simulated providers are clearly labelled).",
          "Fulfill the sale: face-to-face handover at a safe public place, courier with COD where supported, or provider-approved transfer/reissue for e-tickets.",
          "Selling is free — the buyer pays the platform fee.",
        ]} />
      </Section>
      <Section title="4. Buying">
        <LI items={[
          "Browse listings that have cleared both authorization levels — every listing shows its verification provenance.",
          "E-tickets: pay the resale price + platform fee online; the ticket is delivered after provider-approved transfer or reissue.",
          "Hardcopy tickets: pay the platform fee online and the ticket price directly to the seller at handover.",
          "After fulfillment, a 24-hour grace window follows the scheduled journey end. If nothing goes wrong, the transaction auto-completes; disputes hold payouts immediately.",
        ]} />
      </Section>
      <Section title="5. Completion, disputes and payouts">
        <P>
          Auto-completion is operational: it does not prove actual travel or attendance. Sellers receive payout eligibility
          after completion, subject to dispute rules. Disputes can be raised by either party and suspend payout eligibility
          while our team reviews the evidence.
        </P>
        <CTALink href="/browse-tickets" label="Browse live tickets" />
      </Section>
    </PageShell>
  );
}
