import Link from "next/link";
import { PageShell, Section } from "@/components/market/page-shell";

export const metadata = { title: "Cookies Policy" };

export default function Page() {
  return (
    <PageShell badge="Cookies Policy" title="Cookies Policy" lead="How Ticketopia uses cookies.">
      <Section title="What to know">
        <ul className="list-disc space-y-2 pl-5">
        <li>We set a session cookie to keep you signed in.</li>
        <li>It is HttpOnly and lasts up to 7 days.</li>
        <li>Blocking it means you cannot sign in.</li>
        </ul>
      </Section>
    </PageShell>
  );
}
