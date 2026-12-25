import Link from "next/link";
import { prisma } from "@/lib/db";
import { bdt, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/primitives";
import { Plane, Bus, TrainFront, Ship, Clapperboard, Sparkles, MountainSnow, Clock3 } from "lucide-react";

export const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  bus: Bus,
  train: TrainFront,
  ship: Ship,
  flight: Plane,
  movie: Clapperboard,
  event: Sparkles,
  park: MountainSnow,
};

type ListingCardData = {
  id: string;
  code: string;
  title: string;
  categoryKey: string;
  resalePrice: string;
  ticketType: string;
  eventDate: Date | null;
  featured: boolean;
};

export function ListingCard({ listing, feePolicyHint = "Platform fee shown at checkout" }: { listing: ListingCardData; feePolicyHint?: string }) {
  const Icon = CATEGORY_ICONS[listing.categoryKey] ?? Ticket;
  return (
    <Link
      href={`/tickets/${listing.id}`}
      className="group flex flex-col overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift"
    >
      <div className="relative flex h-32 items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700">
        <Icon className="h-10 w-10 text-white/85 transition-transform group-hover:scale-110" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Badge tone="cyan" className="bg-white/90">{listing.categoryKey}</Badge>
          {listing.featured && <Badge tone="amber" className="bg-white/90">Featured</Badge>}
        </div>
        <div className="absolute right-3 top-3">
          <Badge tone={listing.ticketType === "HARDCOPY" ? "gray" : "green"} className="bg-white/90">
            {listing.ticketType === "HARDCOPY" ? "Hardcopy" : "E-ticket"}
          </Badge>
        </div>
      </div>
      <div className="flex flex-1 flex-col px-4 py-3.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-navy-900 group-hover:text-brand-700">{listing.title}</h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
          <Clock3 className="h-3.5 w-3.5" />
          {listing.eventDate ? formatDate(listing.eventDate) : "Date on ticket"}
        </p>
        <div className="mt-auto flex items-end justify-between pt-3">
          <div>
            <p className="text-lg font-bold text-navy-900">{bdt(listing.resalePrice)}</p>
            <p className="text-[11px] text-slate-400">{feePolicyHint}</p>
          </div>
          <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
            View
          </span>
        </div>
      </div>
    </Link>
  );
}

function Ticket(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={props.className}>
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <path d="M13 5v2M13 17v2M13 11v2" />
    </svg>
  );
}

export async function getFeaturedListings(limit = 8): Promise<ListingCardData[]> {
  const rows = await prisma.listing.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    take: limit,
    include: { ticket: true },
  });
  return rows.map((l) => ({
    id: l.id,
    code: l.code,
    title: l.title,
    categoryKey: l.categoryKey,
    resalePrice: l.resalePrice.toString(),
    ticketType: l.ticket.ticketType,
    eventDate: l.ticket.eventDate,
    featured: l.featured,
  }));
}
