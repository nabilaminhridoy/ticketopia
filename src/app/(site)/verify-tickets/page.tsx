import Link from "next/link";
import { PageShell, Section } from "@/components/market/page-shell";

export const metadata = { title: "Verify Tickets" };

export default function Page() {
  return (
    <PageShell badge="Verify Tickets" title="Verify Tickets" lead="Tickets are checked before they can be listed.">
      <Section title="What to know">
        <ul className="list-disc space-y-2 pl-5">
        <li>Sellers submit a ticket from the <Link href="/user/dashboard/seller/tickets" className="text-brand-600 underline">seller dashboard</Link>.</li>
        <li>Read how checks work on the <Link href="/verification-process" className="text-brand-600 underline">verification process</Link> page.</li>
        </ul>
      </Section>
    </PageShell>
  );
}
