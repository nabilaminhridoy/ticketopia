import { PageShell, Section, P, LI } from "@/components/market/page-shell";

export const metadata = { title: "Refund Policy" };

export default function RefundPolicyPage() {
  return (
    <PageShell
      badge="Policy"
      title="Refund & dispute policy"
      lead="Effective: current version · Applies to all Ticketopia transactions · Currency: BDT (৳)"
    >
      <Section title="1. Scope — hardcopy vs online copy">
        <P>
          Ordinary ticket-price refunds are available only for eligible <strong>Online Copy</strong> (e-ticket)
          transactions, because Ticketopia collects the full amount through its payment gateway in that flow.
        </P>
        <P>
          For <strong>Hardcopy</strong> transactions, the buyer pays the platform fee online but settles the ticket price
          directly with the seller. Ticketopia therefore does not hold the seller&apos;s ticket price and cannot issue an
          ordinary refund of it — hardcopy problems are handled through the complaint and dispute flow instead.
        </P>
      </Section>
      <Section title="2. How to request an online-copy refund">
        <LI items={[
          "Open the transaction in your dashboard and choose “Request refund”.",
          "Provide the transaction ID, ticket ID, problem category, incident date/time and a description.",
          "Attach video or other supporting evidence where available.",
          "One refund request per transaction — duplicates are blocked automatically.",
        ]} />
        <P>
          Statuses progress through: Requested → Under Review → Approved → Processing → Processed, or Failed/Rejected.
          <strong> Approval is not the same as a processed refund</strong> — the refund completes only when the gateway
          confirms settlement back to the original payment route.
        </P>
      </Section>
      <Section title="3. What is refunded">
        <LI items={[
          "The ticket price portion is refunded to the original payment route (gateway and underlying method are recorded separately).",
          "The platform fee is ordinarily non-refundable, subject to applicable law and payment-provider requirements.",
          "Exception: where the failure was platform-caused (e.g. provider transfer failed through no seller fault), the fee may also be refunded at admin discretion and is recorded distinctly in the ledger.",
          "Duplicate refund execution is prevented with idempotency keys; a refund that already succeeded cannot be re-run.",
        ]} />
      </Section>
      <Section title="4. Disputes (both flows)">
        <LI items={[
          "Either party may raise a dispute before the grace window closes (scheduled journey end + 24 hours).",
          "An open dispute immediately puts the seller's payout on hold.",
          "Disputes are reviewed with the evidence you supply; outcomes are recorded with notes in the audit trail.",
          "Resolutions: resolved for buyer (refund path), resolved for seller (completion path), or rejected (grace resumes).",
        ]} />
      </Section>
      <Section title="5. Auto-completion disclaimer">
        <P>
          Transactions auto-complete 24 hours after the category-specific scheduled journey end if no dispute exists and
          fulfillment conditions are satisfied. <strong>Auto-completion is an operational state and does not prove actual
          travel or attendance.</strong> If you discover a problem after auto-completion, contact support — dispute
          windows may still be considered case-by-case.
        </P>
      </Section>
    </PageShell>
  );
}
