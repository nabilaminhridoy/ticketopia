import { PageShell, Section, P, LI } from "@/components/market/page-shell";
import { Badge } from "@/components/ui/primitives";

export const metadata = { title: "Verification Engine" };

const STATUS_GROUPS = [
  {
    title: "Platform-level authorization statuses",
    tone: "blue" as const,
    rows: [
      ["AUTHORIZED", "Evidence-backed authorization in force. Resale may proceed to ticket-level checks."],
      ["CONDITIONAL", "Authorization exists but all listed conditions must pass for each ticket."],
      ["PENDING_REVIEW", "Authorization claim awaiting manual verification — no approval."],
      ["EXPIRED", "Agreement end date passed — resale blocked."],
      ["REVOKED", "Authorization withdrawn — resale blocked."],
      ["NOT_AUTHORIZED", "Provider explicitly does not authorize resale — blocked."],
      ["UNKNOWN", "Insufficient information — no approval granted."],
    ],
  },
  {
    title: "Ticket-level eligibility statuses",
    tone: "cyan" as const,
    rows: [
      ["ELIGIBLE", "Ticket state, policy rules, seller authority and fraud screen all pass."],
      ["REQUIRES_REVIEW", "Gray area (e.g. authority evidence pending, provider check unavailable) — manual review."],
      ["INELIGIBLE", "A ticket-level rule fails — this overrides platform-level authorization."],
      ["UNDETERMINED", "Not yet evaluated."],
    ],
  },
  {
    title: "Ticket verification outcomes",
    tone: "amber" as const,
    rows: [
      ["VERIFIED", "All pipeline stages passed; ticket may be listed after price verification."],
      ["REQUIRES_REVIEW", "Manual review by the trust team."],
      ["RESALE_INELIGIBLE", "Policy engine blocked resale — reason recorded."],
      ["REJECTED", "Failed verification."],
      ["VERIFICATION_UNAVAILABLE", "Provider checks could not be completed — no approval until they can."],
    ],
  },
];

export default function VerificationPage() {
  return (
    <PageShell
      badge="Core research feature"
      title="The two-level verification engine"
      lead="Ticketopia's central research contribution is an evidence-aware, two-level authorization model for second-hand tickets. Both levels must pass — and every decision records its rule, evidence, provenance and policy version."
    >
      <Section title="Level 1 — Platform authorization">
        <P>
          Determines whether the provider has authorized Ticketopia as a resale intermediary. We store scope, permitted
          categories and operations, territory, agreement and evidence references, effective/expiry dates, conditions,
          policy version, verification timestamp and provenance. Missing evidence results in a non-approved state — no
          exceptions.
        </P>
      </Section>
      <Section title="Level 2 — Ticket eligibility">
        <P>
          Determines whether the specific ticket can be resold: ticket status against the provider ledger, category
          match, provider rules (resale windows, restricted routes/events, transfer restrictions), seller authority,
          duplicates and fraud indicators. Ticket-level ineligibility always overrides platform-level authorization.
        </P>
      </Section>

      {STATUS_GROUPS.map((g) => (
        <Section key={g.title} title={g.title}>
          <div className="space-y-2.5">
            {g.rows.map(([s, d]) => (
              <div key={s} className="flex flex-col gap-1 rounded-lg bg-slate-50 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4">
                <Badge tone={g.tone} className="w-fit shrink-0">{s}</Badge>
                <span className="text-sm text-slate-600">{d}</span>
              </div>
            ))}
          </div>
        </Section>
      ))}

      <Section title="Decision rules (hard invariants)">
        <LI items={[
          "No authorization → no resale. Expired → no resale. Revoked → no resale. Unknown → no approval.",
          "Technical transfer support does NOT equal commercial resale permission.",
          "Conditional authorization requires every condition to pass for the specific ticket.",
          "Ticket-level ineligibility overrides platform-level authorization.",
          "Missing evidence results in a non-approved state.",
          "QR, barcode, PNR, screenshot or PDF presence alone cannot prove authenticity or resale eligibility.",
          "Every decision stores: decision, reasons, evidence, policy version, timestamp and the responsible actor/system.",
        ]} />
      </Section>

      <Section title="Provenance is always visible">
        <P>
          The system distinguishes real authorized provider integrations, clearly labelled simulated providers, manual
          admin review and user-submitted evidence. In this deployment every provider integration runs in{" "}
          <strong>simulated mode</strong> — responses are deterministic and labelled <Badge tone="purple">SIMULATED</Badge>,
          never presented as real provider behaviour.
        </P>
      </Section>
    </PageShell>
  );
}
