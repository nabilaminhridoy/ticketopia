import { apiUrl } from "@/lib/api-url";
import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { notFound } from "next/navigation";
import { bdt, formatDateTime, maskName } from "@/lib/utils";
import { StatusBadge, Alert, Badge } from "@/components/ui/primitives";
import { TransactionActions } from "@/components/dashboard/transaction-actions";
import { TransactionTimeline } from "@/components/dashboard/transaction-timeline";
import { RefundDialog } from "@/components/dashboard/refund-dialog";
import { Download } from "lucide-react";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ payment?: string }> };

export default async function PurchaseDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const txn = await prisma.transaction.findUnique({
    where: { id },
    include: {
      listing: { include: { ticket: { include: { provider: { select: { name: true, code: true } } } } } },
      buyer: { select: { name: true, email: true } },
      seller: { select: { name: true, email: true } },
      events: { orderBy: { createdAt: "asc" } },
      fulfillment: true,
      completion: true,
      payments: { orderBy: { createdAt: "desc" } },
      refundRequests: { include: { refundTxns: true } },
      payouts: true,
      disputes: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!txn) notFound();
  const isBuyer = txn.buyerId === user.id;
  const isSeller = txn.sellerId === user.id;
  if (!isBuyer && !isSeller && user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") notFound();

  const ledger = await prisma.ledgerEntry.findMany({ where: { transactionId: txn.id }, orderBy: { createdAt: "asc" } });
  const disputeOpen = txn.disputes.some((d) => ["OPEN", "UNDER_REVIEW"].includes(d.status));
  const digitalFile = txn.fulfillment?.digitalFileId;
  const canDispute = !disputeOpen && !["CANCELLED", "COMPLETED"].includes(txn.status) === false ? false : !disputeOpen && !["CANCELLED"].includes(txn.status);
  const canRequestRefund = isBuyer && txn.ticketType === "ONLINE_COPY" && txn.refundRequests.filter((r) => !["REJECTED", "FAILED"].includes(r.status)).length === 0 && ["PAYMENT_CONFIRMED", "FULFILLMENT_PROCESSING", "FULFILLED", "AWAITING_COMPLETION", "GRACE_PERIOD", "AUTO_COMPLETED", "COMPLETED", "DISPUTED", "UNDER_REVIEW"].includes(txn.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-ink">{txn.code}</h1>
            <StatusBadge status={txn.status} />
            <Badge tone="gray">{txn.ticketType === "HARDCOPY" ? "Hardcopy flow" : "E-ticket flow"}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">{txn.listing.title} · provider {txn.listing.ticket.provider.name}</p>
        </div>
        <div className="rounded-xl2 border border-slate-200 bg-surface px-5 py-3 shadow-card">
          <p className="text-[11px] uppercase tracking-wide text-slate-400">{txn.paymentMode === "FEE_ONLY_ONLINE" ? "Paid online (fee)" : "Buyer total"}</p>
          <p className="text-xl font-bold text-ink">{bdt(txn.paymentMode === "FEE_ONLY_ONLINE" ? txn.platformFee : txn.buyerTotal)}</p>
        </div>
      </div>

      {sp.payment === "failed" && <Alert tone="red" title="Payment failed">The payment was not completed. The transaction was cancelled - you can start a new purchase.</Alert>}
      {sp.payment === "cancelled" && <Alert tone="amber" title="Payment cancelled">You cancelled the payment. The transaction was closed.</Alert>}
      {sp.payment === "review" && <Alert tone="amber" title="Payment under review">Your payment was received and is being checked. Please do not pay again.</Alert>}
      {sp.payment === "pending" && <Alert tone="amber" title="Payment not confirmed yet">We could not confirm the payment yet. Check back in a few minutes before trying again.</Alert>}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {/* Financial breakdown */}
          <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
            <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Financial breakdown</h2>
            <div className="space-y-2 px-5 py-4 text-sm">
              <Row k="Resale price (seller receives)" v={bdt(txn.ticketPrice)} />
              <Row k="Platform fee (buyer pays)" v={bdt(txn.platformFee)} />
              {txn.courierFee.gt(0) && <Row k="Courier fee (separate)" v={bdt(txn.courierFee)} />}
              <Row k="Buyer total" v={bdt(txn.buyerTotal)} bold />
              {txn.ticketType === "HARDCOPY" && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Hardcopy: the ticket price is settled <strong>directly with the seller</strong> at handover - it is not collected, held or refunded by Ticketopia.
                </p>
              )}
            </div>
            <div className="border-t border-slate-100 px-5 py-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ledger entries</p>
              <div className="space-y-1.5">
                {ledger.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-600">{l.type.replaceAll("_", " ")} · {l.account.replaceAll("_", " ")}</span>
                    <span className={l.credit.gt(0) ? "font-semibold text-emerald-600" : "font-semibold text-slate-700"}>
                      {l.credit.gt(0) ? `+${bdt(l.credit)}` : `−${bdt(l.debit)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Payments */}
          <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
            <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Payments</h2>
            {txn.payments.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">No payment records yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {txn.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{p.kind.replaceAll("_", " ")} · {bdt(p.amount)}</p>
                      <p className="text-xs text-slate-400">{p.gateway} · {p.method ?? "method pending"} · ref {p.gatewayRef ?? "-"} · {p.mode}</p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Fulfillment */}
          <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
            <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Fulfillment</h2>
            {txn.fulfillment ? (
              <div className="space-y-2 px-5 py-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Method</span>
                  <span className="font-medium">{txn.fulfillment.method.replaceAll("_", " ")}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Status</span>
                  <StatusBadge status={txn.fulfillment.status} />
                </div>
                {txn.fulfillment.locationHint && (
                  <p className="text-xs text-slate-500">Meeting point (hint only, no home addresses): {txn.fulfillment.locationHint}</p>
                )}
                {txn.fulfillment.courierName && (
                  <p className="text-xs text-slate-500">Courier: {txn.fulfillment.courierName} {txn.fulfillment.codAmount.gt(0) && `· COD ${bdt(txn.fulfillment.codAmount)}`}</p>
                )}
                {txn.fulfillment.sellerAcknowledgedAt && <p className="text-xs text-emerald-600">Seller acknowledged: {formatDateTime(txn.fulfillment.sellerAcknowledgedAt)}</p>}
                {txn.fulfillment.buyerConfirmedAt && <p className="text-xs text-emerald-600">Buyer confirmed: {formatDateTime(txn.fulfillment.buyerConfirmedAt)}</p>}
                {digitalFile && isBuyer && (
                  <div className="mt-2 rounded-lg bg-brand-50 px-3 py-2.5">
                    <p className="text-xs font-semibold text-brand-700">Provider-approved deliverable</p>
                    <a href={apiUrl(`/api/files/${digitalFile}`)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:underline">
                      <Download className="h-3.5 w-3.5" /> Download ticket ({txn.fulfillment.downloadCount} downloads)
                    </a>
                    <p className="mt-1 text-[10px] text-brand-600/70">Delivered only after provider-approved transfer/reissue - never a forwarded original.</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="px-5 py-4 text-sm text-slate-500">No fulfillment record.</p>
            )}
          </section>

          {/* Disputes & refunds */}
          <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
            <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Disputes & refunds</h2>
            <div className="space-y-3 px-5 py-4">
              {txn.disputes.map((d) => (
                <div key={d.id} className="rounded-lg bg-slate-50 px-3.5 py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-ink">{d.code} · {d.category}</p>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{d.description}</p>
                  {d.resolutionNotes && <p className="mt-1 text-xs text-slate-500">Resolution: {d.resolutionNotes}</p>}
                </div>
              ))}
              {txn.refundRequests.map((r) => (
                <div key={r.id} className="rounded-lg bg-slate-50 px-3.5 py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-ink">{r.code} · refund ({r.problemCategory})</p>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{r.description}</p>
                  {r.refundTxns.map((rt) => (
                    <p key={rt.id} className="mt-1 text-xs text-slate-500">Refund txn {rt.gatewayRef ?? "-"}: {rt.status} · {bdt(rt.amount)} via {rt.gateway}</p>
                  ))}
                </div>
              ))}
              {txn.disputes.length === 0 && txn.refundRequests.length === 0 && (
                <p className="text-sm text-slate-500">No disputes or refund requests on this transaction.</p>
              )}
              <TransactionActions
                txnId={txn.id}
                status={txn.status}
                ticketType={txn.ticketType}
                isBuyer={isBuyer}
                isSeller={isSeller}
                fulfillmentStatus={txn.fulfillment?.status ?? "PENDING"}
                canDispute={canDispute}
                disputeOpen={disputeOpen}
              />
              {canRequestRefund && (
                <RefundDialog
                  transactionId={txn.id}
                  transactionCode={txn.code}
                  ticketPrice={txn.ticketPrice.toString()}
                />
              )}
            </div>
          </section>
        </div>

        {/* Side column */}
        <div className="space-y-6">
          <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
            <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Parties & timing</h2>
            <div className="space-y-2 px-5 py-4 text-sm">
              <Row k="Buyer" v={isBuyer ? `${txn.buyer.name} (you)` : maskName(txn.buyer.name)} />
              <Row k="Seller" v={isSeller ? `${txn.seller.name} (you)` : maskName(txn.seller.name)} />
              <Row k="Created" v={formatDateTime(txn.createdAt)} />
              <Row k="Scheduled end" v={formatDateTime(txn.scheduledEndTime)} />
              <Row k="Grace ends" v={formatDateTime(txn.graceEndsAt)} />
              {txn.completion && <Row k="Completed" v={`${txn.completion.completionType} · ${formatDateTime(txn.completion.completedAt)}`} />}
            </div>
            {txn.completion && (
              <p className="border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[11px] text-slate-500">{txn.completion.proofNote}</p>
            )}
          </section>

          <TransactionTimeline events={txn.events} />

          {isSeller && txn.payouts.length > 0 && (
            <section className="rounded-xl2 border border-slate-200 bg-surface shadow-card">
              <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-ink">Your payout</h2>
              {txn.payouts.map((p) => (
                <div key={p.id} className="flex items-center justify-between px-5 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-ink">{p.code}</p>
                    <p className="text-xs text-slate-400">{p.method} · {bdt(p.amount)}</p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-500">{k}</span>
      <span className={bold ? "font-bold text-ink" : "font-medium text-ink"}>{v}</span>
    </div>
  );
}
