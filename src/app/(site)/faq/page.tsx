import { PageShell, Section } from "@/components/market/page-shell";

export const metadata = { title: "FAQ" };

const FAQS: { q: string; a: string }[] = [
  { q: "What is Ticketopia?", a: "An authorized secondary ticket resale marketplace for Bangladesh. Sellers list tickets they legitimately own; buyers purchase them after both the provider and the specific ticket pass our two-level authorization checks. We are not a primary booking platform and never issue new tickets." },
  { q: "Which providers are supported?", a: "Providers are configurable per category (bus, train, ship, flight, movie, event, park). In this deployment each provider integration runs in clearly labelled simulated mode so the full workflow can be demonstrated end-to-end. Real integrations require signed provider agreements and credentials before any live status is claimed." },
  { q: "How do I know a listing is legitimate?", a: "Every listing page shows its verification record: platform authorization status with evidence, ticket eligibility result, seller authority status, price verification and decision provenance. If a listing is live, it cleared those gates." },
  { q: "Can any ticket be resold here?", a: "No — and that is the point. A genuine ticket may still be ineligible: it may be non-transferable, outside the provider's resale window, for a restricted event, or the seller may not hold valid authority. The engine blocks those with the exact reason recorded." },
  { q: "Why is my ticket stuck in 'Requires review'?", a: "Gray areas — pending authorization, unavailable provider checks, missing authority evidence, duplicate detection or elevated risk score — are routed to human review instead of being auto-approved or auto-rejected. You will see the decision in your dashboard." },
  { q: "How do payments work?", a: "E-tickets: buyer pays resale price + platform fee online. Hardcopy: buyer pays the platform fee online and the ticket price directly to the seller at handover (or courier COD where supported). Gateways run in sandbox/mock mode in this deployment; bKash and SSLCommerz adapters activate with real credentials." },
  { q: "Is my payment data safe?", a: "Secrets live only in server-side environment configuration, never in the browser. Webhooks are signature-verified, payments are idempotent to prevent double charges, and reconciliation records every gateway interaction." },
  { q: "What happens after I buy an e-ticket?", a: "The platform requests a provider-approved transfer or reissue to your name — the seller's original ticket is never simply forwarded. Once the provider confirms, the new ticket appears in your dashboard as a secure download." },
  { q: "When do I report a problem?", a: "Any time before the grace window closes: the transaction stays disputable until 24 hours after the category-specific scheduled journey end. An open dispute immediately holds the seller's payout." },
  { q: "Are QR codes public?", a: "Never. Ticket documents, QR codes, barcodes and full PNRs are private assets with signed, expiring download links, excluded from all public APIs and never sent through insecure notification channels." },
  { q: "Do you store my identity documents forever?", a: "Identity documents are kept in private storage with strict access controls for as long as required by trust-and-safety policy, never logged, and never exposed through public endpoints." },
  { q: "How do seller payouts work?", a: "After the transaction completes (fulfillment + grace rules passed, no active dispute), the payout becomes eligible, is reviewed by the platform, and is disbursed to your verified bKash or bank account. Payout processing in this deployment uses a clearly labelled simulated provider." },
  { q: "Can I get a refund?", a: "Ordinary ticket-price refunds apply to eligible online-copy transactions; hardcopy issues go through the dispute flow because the platform never collected the ticket price. The platform fee is ordinarily non-refundable, subject to law and payment-provider requirements, with a platform-caused-failure exception." },
];

export default function FaqPage() {
  return (
    <PageShell badge="Support" title="Frequently asked questions" lead="Everything about buying, selling, verification, payments and disputes.">
      <div className="space-y-4">
        {FAQS.map((f, i) => (
          <details key={f.q} className="group rounded-xl2 border border-slate-200 bg-white shadow-card" open={i === 0}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-navy-900">
              {f.q}
              <span className="text-slate-400 transition-transform group-open:rotate-90">›</span>
            </summary>
            <p className="px-5 pb-4 text-sm leading-relaxed text-slate-600">{f.a}</p>
          </details>
        ))}
      </div>
      <Section title="Still stuck?">
        <p className="text-sm text-slate-600">Use the contact page — include your transaction code (TRX-…) and we will look at the audit trail directly.</p>
      </Section>
    </PageShell>
  );
}
