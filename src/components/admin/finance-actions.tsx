"use client";
import * as React from "react";
import { ActionButton } from "@/components/dashboard/action-button";
import { ActionDialog } from "@/components/dashboard/action-dialog";

export function FinanceActions({ refund }: { refund: { refundId: string; status: string } }) {
  const base = "/api/admin/finance";
  const id = refund.refundId;
  if (["PROCESSED", "REJECTED"].includes(refund.status)) return null;
  return (
    <div className="ml-auto flex flex-wrap gap-1.5">
      {refund.status === "REQUESTED" && (
        <ActionButton endpoint={base} body={{ kind: "refund", refundId: id, action: "UNDER_REVIEW" }} size="sm" variant="outline" successMessage="Moved to under review">
          Under review
        </ActionButton>
      )}
      {["REQUESTED", "UNDER_REVIEW"].includes(refund.status) && (
        <>
          <ActionDialog
            triggerLabel="Approve & refund"
            triggerVariant="primary"
            title="Approve refund"
            endpoint={base}
            submitLabel="Execute refund"
            extra={{ kind: "refund", refundId: id, action: "APPROVE" }}
            fields={[{ key: "notes", label: "Decision note", type: "textarea" }]}
          />
          <ActionDialog
            triggerLabel="Approve + waive fee"
            triggerVariant="outline"
            title="Approve refund (platform-caused failure exception)"
            endpoint={base}
            submitLabel="Execute refund with fee waiver"
            extra={{ kind: "refund", refundId: id, action: "APPROVE", waiveFee: true }}
            fields={[{ key: "notes", label: "Justification (required for fee waiver)", type: "textarea", required: true }]}
          />
          <ActionDialog
            triggerLabel="Reject"
            triggerVariant="destructive"
            title="Reject refund"
            endpoint={base}
            submitLabel="Confirm rejection"
            extra={{ kind: "refund", refundId: id, action: "REJECT" }}
            fields={[{ key: "notes", label: "Reason", type: "textarea", required: true }]}
          />
        </>
      )}
    </div>
  );
}
