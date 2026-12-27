import Link from "next/link";
import { PageShell, Section } from "@/components/market/page-shell";

export const metadata = { title: "Safety Guidelines" };

export default function Page() {
  return (
    <PageShell badge="Safety Guidelines" title="Safety Guidelines" lead="Practical steps for buying and selling safely.">
      <Section title="What to know">
        <ul className="list-disc space-y-2 pl-5">
        <li>Never share your password or OTP.</li>
        <li>Keep ticket QR codes and PNRs private.</li>
        <li>Meet in a public place for hardcopy handovers and check the ticket first.</li>
        <li>Raise a dispute before the grace period ends.</li>
        </ul>
      </Section>
    </PageShell>
  );
}
