import { z } from "zod";

/** Only personal mailbox providers. Company and institution domains are refused. */
export const PERSONAL_EMAIL_DOMAINS = [
  "gmail.com", "yahoo.com", "ymail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com",
];

export const personalEmail = z
  .string().trim().toLowerCase().email("Enter a valid email address").max(160)
  .refine((v) => PERSONAL_EMAIL_DOMAINS.includes(v.split("@")[1]), "Use a personal email such as Gmail, Yahoo or Outlook");

/** Stored as +88 followed by 11 digits that start with 01. */
export const bdPhone = z.string().regex(/^\+8801\d{9}$/, "Enter an 11-digit mobile number starting with 01");

export const strongPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(32, "Password must be at most 32 characters")
  .regex(/[A-Z]/, "Password needs an uppercase letter")
  .regex(/[a-z]/, "Password needs a lowercase letter")
  .regex(/\d/, "Password needs a number")
  .regex(/[^A-Za-z0-9\s]/, "Password needs a special character");

/** Same rules for the browser's own form checks. */
export const PASSWORD_PATTERN = "(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\\s]).{8,32}";
export const PASSWORD_HINT = "8-32 characters with uppercase, lowercase, number and special character.";

export const MAX_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MS = 15 * 60000;
export const OTP_TTL_SECONDS = 180;

/** "Email or phone" field: 01XXXXXXXXX, +8801... and 8801... all mean the same number. */
export function parseIdentifier(value: string) {
  const text = value.trim().toLowerCase();
  if (text.includes("@")) return { channel: "EMAIL" as const, where: { email: text }, key: text };
  const phone = `+88${text.replace(/[\s-]/g, "").replace(/^\+?88/, "")}`;
  return { channel: "SMS" as const, where: { phone }, key: phone };
}
