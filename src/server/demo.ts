/** Seeded demo accounts. Their login code may be shown on the Verify OTP page. */
const DEMO_EMAILS = new Set(
  ["superadmin", "admin", "seller", "newseller", "buyer", "buyer2"].map((n) => `${n}@ticketopia.dev`)
);

/** Off in production unless SHOW_DEMO_OTP=true, because the demo passwords are public. */
export function demoCode(email: string, code: string): string | undefined {
  const enabled = process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_OTP === "true";
  return enabled && DEMO_EMAILS.has(email.toLowerCase()) ? code : undefined;
}
