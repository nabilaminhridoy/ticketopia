import { PageShell, Section, P, LI, CTALink } from "@/components/market/page-shell";

export const metadata = { title: "Fees & Pricing" };

function priceTable() {
  const rows = [500, 1000, 1200, 2000, 5000].map((p) => {
    const fee = Math.max(20, Math.round(p * 0.02 * 100) / 100);
    return { p, fee, total: p + fee };
  });
  return rows;
}

export default function PricingPage() {
  const rows = priceTable();
  return (
    <PageShell
      badge="Transparent fees"
      title="One fee, shown before you pay"
      lead="Sellers list for free. Buyers pay the resale price plus a platform fee: F = max(৳20, 2% × P). No hidden charges, no commissions on hardcopy cash settlements."
    >
      <Section title="Fee examples">
        <div className="overflow-x-auto rounded-xl2 border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Resale price (P)</th>
                <th className="px-4 py-3 font-semibold">Platform fee (F)</th>
                <th className="px-4 py-3 font-semibold">Buyer total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((r) => (
                <tr key={r.p}>
                  <td className="px-4 py-3 font-medium text-navy-900">৳{r.p.toLocaleString()}</td>
                  <td className="px-4 py-3 text-slate-600">৳{r.fee.toLocaleString()}</td>
                  <td className="px-4 py-3 font-semibold text-brand-700">৳{r.total.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>The fee is configurable by the platform; the active policy version is stored on every listing and transaction for auditability.</P>
      </Section>

      <Section title="Payment flows">
        <LI items={[
          "E-tickets (online copy): buyer pays resale price + fee online through the configured gateway (sandbox/mock in this deployment; bKash and SSLCommerz adapters are credential-gated).",
          "Hardcopy tickets: buyer pays only the platform fee online; the ticket price is paid directly to the seller at handover or via courier COD. Ticketopia does not collect or hold the seller's ticket price for hardcopy sales.",
          "Courier fees are recorded separately from ticket prices in the financial ledger.",
        ]} />
      </Section>

      <Section title="What the fee pays for">
        <LI items={[
          "Running the two-level authorization engine and provider integrations for every listing.",
          "Human trust-team review of identities, tickets and disputes.",
          "Private document storage, audit logging and security infrastructure.",
          "Customer support and dispute handling.",
        ]} />
      </Section>

      <Section title="Refunds">
        <P>
          Ordinary ticket-price refunds apply to eligible Online Copy transactions only, because for hardcopy sales the
          platform never collects the ticket price. The platform fee is ordinarily non-refundable, subject to applicable
          law and payment-provider requirements, with a platform-caused-failure exception. See the refund policy for details.
        </P>
        <CTALink href="/refund-policy" label="Read the refund policy" />
      </Section>
    </PageShell>
  );
}
