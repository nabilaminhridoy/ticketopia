import { PageShell, Section, P } from "@/components/market/page-shell";
import { ContactForm } from "@/components/market/contact-form";
import { Mail, MessageSquare, MapPin } from "lucide-react";

export const metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <PageShell
      badge="Support"
      title="Contact Ticketopia"
      lead="Questions about a transaction, verification decision, payout or dispute? Send us the details and we will trace it in the audit trail."
    >
      <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
        <ContactForm />
        <div className="space-y-4">
          {[
            { icon: Mail, t: "Email", d: "support@ticketopia.dev" },
            { icon: MessageSquare, t: "Disputes & refunds", d: "Include the transaction code (TRX-…) — decisions are traceable end-to-end." },
            { icon: MapPin, t: "Office", d: "Dhaka, Bangladesh" },
          ].map((c) => (
            <div key={c.t} className="rounded-xl2 border border-slate-200 bg-white p-5 shadow-card">
              <c.icon className="h-5 w-5 text-brand-600" />
              <h2 className="mt-2 text-sm font-semibold text-navy-900">{c.t}</h2>
              <p className="mt-1 text-sm text-slate-600">{c.d}</p>
            </div>
          ))}
          <div className="rounded-xl2 border border-slate-200 bg-slate-50 p-5">
            <P>Response time target: 2 business days. Security-sensitive reports are handled with priority.</P>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
