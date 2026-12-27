import Link from "next/link";
import { prisma } from "@/lib/db";
import { ListingCard } from "@/components/market/listing-card";
import { Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/primitives";
import { Search, SearchX } from "lucide-react";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Browse Tickets" };

type Props = { searchParams: Promise<{ q?: string; category?: string; type?: string; max?: string; sort?: string }> };

export default async function TicketsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const where: Prisma.ListingWhereInput = { status: "ACTIVE" };
  if (sp.q) {
    where.OR = [
      { title: { contains: sp.q, mode: "insensitive" } },
      { description: { contains: sp.q, mode: "insensitive" } },
      { ticket: { fields: { contains: sp.q, mode: "insensitive" } } },
    ];
  }
  if (sp.category) where.categoryKey = sp.category;
  if (sp.type === "HARDCOPY" || sp.type === "ONLINE_COPY") where.ticket = { ticketType: sp.type };
  if (sp.max && Number.isFinite(Number(sp.max))) {
    where.resalePrice = { lte: new Prisma.Decimal(sp.max) };
  }

  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    sp.sort === "price_asc" ? [{ resalePrice: "asc" }]
    : sp.sort === "price_desc" ? [{ resalePrice: "desc" }]
    : [{ featured: "desc" }, { createdAt: "desc" }];

  const [listings, categories, total] = await Promise.all([
    prisma.listing.findMany({ where, orderBy, take: 60, include: { ticket: true } }),
    prisma.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.listing.count({ where }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Browse tickets</h1>
          <p className="mt-1 text-sm text-slate-500">{total} live listing{total === 1 ? "" : "s"} · all cleared by two-level authorization</p>
        </div>
        <form className="flex flex-wrap items-center gap-2" action="/browse-tickets">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={sp.q ?? ""} placeholder="Search…" className="pl-9" aria-label="Search tickets" />
          </div>
          <Select name="category" defaultValue={sp.category ?? ""} className="w-40" aria-label="Filter by category">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.key} value={c.key}>{c.name}</option>
            ))}
          </Select>
          <Select name="type" defaultValue={sp.type ?? ""} className="w-36" aria-label="Filter by ticket type">
            <option value="">All types</option>
            <option value="ONLINE_COPY">E-ticket</option>
            <option value="HARDCOPY">Hardcopy</option>
          </Select>
          <Select name="sort" defaultValue={sp.sort ?? ""} className="w-44" aria-label="Sort listings">
            <option value="">Newest first</option>
            <option value="price_asc">Price: low → high</option>
            <option value="price_desc">Price: high → low</option>
          </Select>
          <button type="submit" className="h-10 cursor-pointer rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
            Apply
          </button>
        </form>
      </div>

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
            icon={<SearchX className="h-10 w-10" />}
            title="No matching listings"
            description="Try a different search, or another category. New eligible listings appear here as soon as they clear moderation."
            action={
              <Link href="/browse-tickets" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                Clear filters
              </Link>
            }
          />
        </div>
      )}
    </div>
  );
}
