/** Identity verification rules, shared by the form and the server. */
export const COUNTRIES: Record<string, string> = {
  BD: "Bangladesh", IN: "India", PK: "Pakistan", NP: "Nepal", BT: "Bhutan", LK: "Sri Lanka", MV: "Maldives",
  MM: "Myanmar", CN: "China", JP: "Japan", KR: "South Korea", MY: "Malaysia", SG: "Singapore", SA: "Saudi Arabia",
  AE: "United Arab Emirates", GB: "United Kingdom", US: "United States", CA: "Canada", AU: "Australia", OTHER: "Other",
};

export const DOC_NAMES: Record<string, string> = {
  NID: "NID", BIRTH_CERTIFICATE: "Birth Certificate", DRIVING_LICENCE: "Driving License", PASSPORT: "Passport",
};

/** Whole years old today, by the calendar in Dhaka. */
export function ageOn(dob: Date, now = new Date()): number {
  const today = new Date(now.getTime() + 6 * 3600000);
  const age = today.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday = today.getUTCMonth() < dob.getUTCMonth() || (today.getUTCMonth() === dob.getUTCMonth() && today.getUTCDate() < dob.getUTCDate());
  return beforeBirthday ? age - 1 : age;
}

export function allowedDocTypes(nationality: string, age: number): string[] {
  if (nationality !== "BD") return ["PASSPORT"];
  return age < 18 ? ["BIRTH_CERTIFICATE"] : ["NID", "DRIVING_LICENCE"];
}

export const needsDates = (t: string) => t === "DRIVING_LICENCE" || t === "PASSPORT";
export const needsBack = (t: string) => t === "NID" || t === "DRIVING_LICENCE";

export const NUMBER_RULES: Record<string, { pattern: string; hint: string }> = {
  BIRTH_CERTIFICATE: { pattern: "[0-9]{17}", hint: "17 digits" },
  NID: { pattern: "([0-9]{10}|[0-9]{13}|[0-9]{17})", hint: "10, 13 or 17 digits" },
  DRIVING_LICENCE: { pattern: "[A-Za-z0-9\\-]{5,20}", hint: "5 to 20 letters and numbers" },
  PASSPORT: { pattern: "[A-Za-z0-9]{6,12}", hint: "6 to 12 letters and numbers" },
};
