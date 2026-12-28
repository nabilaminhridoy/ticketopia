import { PageShell, Section } from "@/components/market/page-shell";

export const metadata = { title: "Cancellation Policy" };

export default function Page() {
  return (
    <PageShell title="Cancellation Policy" lead="When an order or a listing can be cancelled, and what happens next.">
      <Section title="Unpaid orders">
        <ul className="list-disc space-y-2 pl-5">
          <li>An order that is not paid within 2 hours is cancelled automatically, and the ticket goes back on sale.</li>
          <li>A failed or cancelled payment also cancels the order.</li>
        </ul>
      </Section>
      <Section title="Paid orders">
        <ul className="list-disc space-y-2 pl-5">
          <li>A buyer cannot cancel a paid order directly.</li>
          <li>For an online copy, request a refund from the transaction page. For a hardcopy, raise a dispute before the grace window closes.</li>
          <li>Ticketopia may cancel an order after review, for example when fraud is found or the ticket cannot be delivered.</li>
        </ul>
      </Section>
      <Section title="Seller listings">
        <ul className="list-disc space-y-2 pl-5">
          <li>A seller can pause or cancel a listing before a buyer starts a purchase.</li>
          <li>A listing with a purchase in progress cannot be withdrawn.</li>
        </ul>
      </Section>
      <Section title="Money back">
        <ul className="list-disc space-y-2 pl-5">
          <li>Refunds follow the Refund Policy. The platform fee is ordinarily non-refundable.</li>
        </ul>
      </Section>
    </PageShell>
  );
}
