import { PageShell, Section, P, LI, CTALink } from "@/components/market/page-shell";
import { Badge } from "@/components/ui/primitives";

export const metadata = { title: "Sell Tickets" };

export default function SellPage() {
  return (
    <PageShell
      badge="For sellers"
      title="Sell your ticket safely"
      lead="Listing is free. Buyers pay the platform fee. Your ticket is checked against the provider's resale policy before it ever becomes purchasable — if resale is not authorized, we will tell you exactly why."
    >
      <Section title="What you can sell">
        <P>Only tickets that pass both authorization levels:</P>
        <LI items={[
          "The provider has authorized Ticketopia as a resale intermediary (with evidence).",
          "Your specific ticket is eligible: valid status, transfer permitted, within the resale window, and you can prove your authority over it.",
        ]} />
        <P>
          Hardcopy tickets (physical documents) and online copies (e-tickets/PDFs) are both supported, with different
          payment and fulfillment flows.
        </P>
      </Section>
      <Section title="Steps to your first sale">
        <ol className="space-y-4">
          {[
            ["Verify your identity", "Government ID (NID, birth certificate, driving licence or passport) plus a live selfie. Our trust team reviews every submission before selling unlocks."],
            ["Submit your ticket", "Upload the ticket documents, add the identifiers you have (ticket number, PNR, booking reference) and your original purchase details."],
            ["Automatic + manual verification", "The engine checks provider authorization, ticket eligibility, duplicates and fraud signals. Gray areas go to human review — you see the decision and its reasons."],
            ["Set your price", "Resale price must satisfy 0 < price ≤ official provider price. The official price is verified through the provider adapter and shown to buyers for transparency."],
            ["Fulfill & get paid", "Arrange handover or courier (hardcopy), or the provider transfer/reissue runs automatically (e-ticket). Payout eligibility follows completion rules and stays on hold during disputes."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-sm font-bold text-accent-500">{i + 1}</span>
              <div>
                <h3 className="text-sm font-semibold text-ink">{t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="Fee model">
        <P>
          <Badge tone="green">F = max(৳20, 2% × resale price)</Badge> — paid by the buyer on top of your resale price. You
          keep the resale price minus nothing. For hardcopy sales the ticket price is settled directly with the buyer;
          Ticketopia never holds it.
        </P>
      </Section>
      <div className="flex flex-wrap gap-3">
        <CTALink href="/user/register" label="Create a seller account" />
        <CTALink href="/how-it-works" label="See the full process" />
      </div>
    </PageShell>
  );
}
