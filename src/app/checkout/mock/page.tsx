import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth";
import { MockCheckoutClient } from "@/components/market/mock-checkout-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sandbox checkout" };

export default async function MockCheckoutPage() {
  const user = await getSessionUser();
  if (!user) redirect("/user/login?next=/checkout/mock");
  return <MockCheckoutClient />;
}
