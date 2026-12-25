"use client";
import { ActionButton } from "@/components/dashboard/action-button";
import { ActionDialog } from "@/components/dashboard/action-dialog";

export function PayoutActions({ payoutId, status, code }: { payoutId: string; status: string; code: string }) {
  const base = "/api/admin/finance";
  return (
    <div className="flex flex-wrap gap-1.5">
      {["PENDING", "ON_HOLD"].includes(status) && (
        <ActionButton endpoint={base} body={{ kind: "payout", payoutId, action: "APPROVE" }} size="sm" variant="outline" successMessage="Payout marked eligible">
          Approve
        </ActionButton>
      )}
      {status === "ELIGIBLE" && (
        <ActionButton endpoint={base} body={{ kind: "payout", payoutId, action: "PROCESS" }} size="sm" variant="primary" successMessage="Payout processing via simulated provider">
          Start processing
        </ActionButton>
      )}
      {status === "PROCESSING" && (
        <>
          <ActionButton endpoint={base} body={{ kind: "payout", payoutId, action: "MARK_PAID" }} size="sm" variant="primary" successMessage="Payout marked paid + ledger entry">
            Mark paid
          </ActionButton>
          <ActionButton endpoint={base} body={{ kind: "payout", payoutId, action: "FAIL", notes: "Simulated provider rejected disbursement" }} size="sm" variant="outline" successMessage="Payout marked failed">
            Fail
          </ActionButton>
        </>
      )}
      {!["PAID", "FAILED", "CANCELLED"].includes(status) && (
        <ActionDialog
          triggerLabel="Hold"
          triggerVariant="ghost"
          title={`Hold payout ${code}`}
          endpoint={base}
          submitLabel="Place on hold"
          extra={{ kind: "payout", payoutId, action: "HOLD" }}
          fields={[{ key: "notes", label: "Reason", type: "textarea" }]}
        />
      )}
    </div>
  );
}
