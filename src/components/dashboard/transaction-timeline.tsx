import { formatDateTime } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/primitives";

export function TransactionTimeline({ events }: { events: { id: string; fromStatus: string | null; toStatus: string; actor: string; reason: string | null; createdAt: Date }[] }) {
  return (
    <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
      <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">State timeline</h2>
      <ol className="px-5 py-4">
        {events.map((e, i) => (
          <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
            {i < events.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-slate-200" aria-hidden />}
            <span className="relative mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center">
              <span className={`h-2 w-2 rounded-full ${i === events.length - 1 ? "bg-brand-600" : "bg-slate-300"}`} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {e.fromStatus && <span className="text-xs text-slate-400">{e.fromStatus.replaceAll("_", " ").toLowerCase()} →</span>}
                <StatusBadge status={e.toStatus} />
                <span className="text-[10px] font-medium uppercase text-slate-400">{e.actor}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">{e.reason ?? ""}</p>
              <p className="text-[10px] text-slate-400">{formatDateTime(e.createdAt)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
