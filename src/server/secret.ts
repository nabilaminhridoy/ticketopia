/** Signing secret. Production refuses a missing, short or placeholder value. */
export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production" && (!s || s.length < 32 || s.startsWith("change-me"))) {
    throw new Error("SESSION_SECRET must be a random string of at least 32 characters");
  }
  return s || "dev-secret";
}
