import { headers } from "next/headers";
import { requestContext } from "@/server/auth";

/** Prefix for links to the main site: empty there, its full origin on the admin subdomain. */
export async function mainSite(): Promise<{ admin: boolean; site: string }> {
  if ((await requestContext()) !== "admin") return { admin: false, site: "" };
  const host = (await headers()).get("host") ?? "";
  return { admin: true, site: process.env.APP_URL || `//${host.replace(/^admin\./, "")}` };
}
