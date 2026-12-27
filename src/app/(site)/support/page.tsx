import Link from "next/link";
import { PageShell, Section } from "@/components/market/page-shell";

export const metadata = { title: "Support" };

export default function Page() {
  return (
    <PageShell badge="Support" title="Support" lead="Find help or reach the team.">
      <Section title="What to know">
        <ul className="list-disc space-y-2 pl-5">
        <li>Common questions: <Link href="/faqs" className="text-brand-600 underline">FAQs</Link>.</li>
        <li>Send us a message: <Link href="/contact-us" className="text-brand-600 underline">contact us</Link>.</li>
        <li>Refunds: <Link href="/refund-policy" className="text-brand-600 underline">refund policy</Link>.</li>
        </ul>
      </Section>
    </PageShell>
  );
}
