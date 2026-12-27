import Link from "next/link";
import { prisma } from "@/lib/db";
import { ListingCard } from "@/components/market/listing-card";
import { EmptyState } from "@/components/ui/primitives";
import { CATEGORY_ICONS } from "@/components/market/listing-card";
import { notFound } from "next/navigation";
import { CATEGORY_KEYS } from "@/lib/enums";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ category: string }> };

export default async function CategoryPage({ params }: Props) {
  const { category } = await params;
  if (!CATEGORY_KEYS.includes(category as never)) notFound();
  const cat = await prisma.category.findUnique({ where: { key: category } });
  if (!cat) notFound();

  const listings = await prisma.listing.findMany({
    where: { status: "ACTIVE", categoryKey: category },
    orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    take: 40,
    include: { ticket: true },
  });

  const Icon = CATEGORY_ICONS[category];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex items-center gap-4">
        {Icon && (
          <span className="flex h-14 w-14 items-center justify-center rounded-xl2 bg-brand-50 text-brand-600">
            <Icon className="h-7 w-7" />
          </span>
        )}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{cat.name} tickets</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{cat.description}</p>
        </div>
      </div>

      <p className="mt-4 text-xs text-slate-400">
        {listings.length} live listing{listings.length === 1 ? "" : "s"} ·{" "}
        <Link href="/browse-tickets" className="font-semibold text-brand-600 hover:underline">clear category filter</Link>
      </p>

      {listings.length > 0 ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {listings.map((l) => (
            <ListingCard
              key={l.id}
              listing={{
                id: l.id, code: l.code, title: l.title, categoryKey: l.categoryKey,
                resalePrice: l.resalePrice.toString(), ticketType: l.ticket.ticketType,
                eventDate: l.ticket.eventDate, featured: l.featured,
              }}
            />
          ))}
        </div>
      ) : (
        <div className="mt-8">
          <EmptyState
            title={`No live ${cat.name.toLowerCase()} listings right now`}
            description="Listings appear here after provider authorization, ticket verification, price verification and admin approval."
            action={
              <Link href="/sell-tickets" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                Sell a {cat.name.toLowerCase()} ticket
              </Link>
            }
          />
        </div>
      )}
    </div>
  );
}
