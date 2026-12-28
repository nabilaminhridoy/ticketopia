import { PageShell, Section, P } from "@/components/market/page-shell";

export const metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <PageShell badge="Legal" title="Terms of Service" lead="Version 1.0 · Demonstration deployment - the text below defines the operational contract enforced by the platform.">
      <Section title="1. What Ticketopia is">
        <P>
          Ticketopia operates an authorized secondary ticket resale marketplace. It facilitates transactions between
          buyers and sellers of previously issued tickets. Ticketopia is not a primary ticketing platform, does not issue
          new tickets or new primary inventory, and is not the operator of any transport, cinema, event or park service.
        </P>
      </Section>
      <Section title="2. Authorization and eligibility">
        <P>
          A listing may become publicly purchasable only when (a) the ticket provider has authorized Ticketopia as a
          resale intermediary, evidenced by verifiable records, and (b) the specific ticket passes ticket-level
          eligibility under the provider&apos;s policy and the seller demonstrates legitimate authority over the ticket.
          Ticketopia does not claim universal provider verification or guaranteed ticket validity beyond the recorded
          checks. Technical capability of a provider system never constitutes commercial resale permission.
        </P>
      </Section>
      <Section title="3. Seller obligations">
        <P>
          Sellers must complete identity verification, hold legitimate authority over the ticket, provide truthful ticket
          details and original purchase information, price within policy (resale price must satisfy 0 &lt; price ≤ official
          provider price), and fulfill transactions in accordance with the agreed fulfillment method. Sellers must not
          submit tickets that are non-transferable under provider policy, counterfeit, already used, or not theirs to
          resell.
        </P>
      </Section>
      <Section title="4. Buyer obligations">
        <P>
          Buyers must complete payment as described for the relevant flow (full online payment for e-tickets; platform fee
          online and ticket price directly to the seller for hardcopy), meet at safe public locations for physical
          handovers, and raise disputes within the dispute window (scheduled journey end + 24 hours) with accurate
          information and evidence.
        </P>
      </Section>
      <Section title="5. Fees">
        <P>
          Listing is free for sellers. Buyers pay a platform fee F = max(৳20, 2% × resale price) in addition to the resale
          price for e-ticket purchases, or the fee alone online for hardcopy purchases. Courier fees, where applicable, are
          separate and recorded distinctly. The active fee policy version is stored with each transaction.
        </P>
      </Section>
      <Section title="6. Refunds, disputes and completion">
        <P>
          Ordinary ticket-price refunds apply to eligible Online Copy transactions through the original payment route.
          Hardcopy ticket-price refunds are not provided by the platform because the platform does not collect the
          seller&apos;s ticket price; complaints are handled through disputes. The platform fee is ordinarily
          non-refundable, subject to applicable law and payment-provider requirements, with a platform-caused-failure
          exception. Auto-completion after the grace period is an operational state and does not prove travel or
          attendance. An open dispute suspends payout eligibility.
        </P>
      </Section>
      <Section title="7. Prohibited use">
        <P>
          Users must not attempt to sell tickets without authorization, submit fraudulent documents, manipulate
          verification systems, exploit payment races or duplicate submissions, scrape private ticket data, or use the
          platform for money laundering or other unlawful activity. Violations lead to suspension and, where required,
          reporting to the relevant authorities.
        </P>
      </Section>
      <Section title="8. Liability and availability">
        <P>
          The service is provided on an as-available basis. Ticketopia records every decision, operation and state
          transition for auditability but does not guarantee uninterrupted provider availability; when provider checks
          cannot be completed, tickets remain non-approved. Nothing in these terms creates custody of buyer or seller
          funds beyond what the configured payment partner explicitly supports.
        </P>
      </Section>
      <Section title="9. Changes">
        <P>
          Policy versions are versioned and stored; material changes are announced on the platform. Continued use after a
          change constitutes acceptance.
        </P>
      </Section>
    </PageShell>
  );
}
