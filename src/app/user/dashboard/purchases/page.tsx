import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/server/auth";

export const metadata = { title: "Purchases" };
export const dynamic = "force-dynamic";

export default async function PurchasesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/user/login?next=/user/dashboard/purchases");
  const rows = await prisma.transaction.findMany({
    where: { buyerId: user.id },
    include: { listing: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-ink">Purchases</h1>
      {rows.length === 0 ? (
        <p className="rounded-xl2 border border-slate-200 bg-surface p-8 text-center text-sm text-slate-500">No purchases yet</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl2 border border-slate-200 bg-surface">
          {rows.map((t) => (
            <li key={t.id}>
              <Link href={`/user/dashboard/purchases/${t.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">{t.listing.title}</span>
                  <span className="text-xs text-slate-500">{t.code} · {t.createdAt.toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" })}</span>
                </span>
                <span className="flex items-center gap-3 text-sm">
                  <span className="font-semibold text-ink">৳{Number(t.buyerTotal).toLocaleString("en-BD")}</span>
                  <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">{t.status.replace(/_/g, " ")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
