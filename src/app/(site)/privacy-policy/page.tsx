import { PageShell, Section, P, LI } from "@/components/market/page-shell";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <PageShell badge="Legal" title="Privacy Policy" lead="Version 1.0 · What we collect, why, how long, and who can see it.">
      <Section title="1. Data we collect">
        <LI items={[
          "Account data: name, email, phone, hashed password (Argon2id), role and verification timestamps.",
          "Identity data (sellers): government ID type and number (masked in listings), document images and live selfie - stored privately with strict access controls.",
          "Identity verification also collects date of birth, nationality, document dates and the GPS location where the live selfie is taken.",
          "Ticket data: ticket details, provider identifiers (ticket number/PNR are masked in UI), ticket documents and seller-authority evidence.",
          "Transaction data: purchases, payments, fees, refunds, payouts, fulfillment events and dispute records.",
          "Technical data: session records, IP address and user agent for security auditing; provider operation logs with sensitive fields redacted.",
        ]} />
      </Section>
      <Section title="2. What we never do">
        <LI items={[
          "Never store raw passwords, raw OTPs or gateway secrets in the database or logs.",
          "Never expose ticket QR codes, barcodes or full PNRs through public APIs or insecure channels (email/SMS/push).",
          "Never perform continuous location tracking; location is requested only when a specific feature requires it, with user consent, and GPS is never treated as proof of identity.",
          "Never send sensitive ticket information through notification channels that lack end-to-end protection.",
        ]} />
      </Section>
      <Section title="3. Storage and security">
        <P>
          Files are stored privately (S3-compatible storage with signed download URLs in production; private filesystem
          storage with signed links in this deployment), validated by MIME type and magic bytes, and accessible only
          through short-lived signed URLs. Financial values use exact decimal arithmetic. Sessions are server-side with
          HttpOnly cookies; all admin actions are recorded in an append-only audit log.
        </P>
      </Section>
      <Section title="4. Retention">
        <LI items={[
          "Transaction, ledger and audit records: retained for the statutory period applicable to financial records.",
          "Identity documents: retained while the seller account is active and for dispute-handling needs, then deleted.",
          "Session records: expire after 7 days of inactivity.",
          "Notification delivery logs: retained for operational debugging, with message bodies excluded from logs.",
        ]} />
      </Section>
      <Section title="5. Your rights">
        <P>
          You can access and correct your profile data in the dashboard, control notification channels in preferences,
          request account deletion through support (subject to statutory retention of financial records), and request a
          copy of the personal data associated with your account.
        </P>
      </Section>
      <Section title="6. Third parties">
        <P>
          Payment gateways (bKash/SSLCommerz when configured), SMS/email/push delivery providers, and ticket providers
          receive only the minimum data required for their function - for example, a transfer request contains the masked
          recipient name and operation reference, never your documents. This deployment runs providers in simulated mode;
          no data leaves the platform.
        </P>
      </Section>
    </PageShell>
  );
}
