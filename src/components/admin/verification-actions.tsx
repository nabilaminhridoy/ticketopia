"use client";
import * as React from "react";
import { ActionDialog } from "@/components/dashboard/action-dialog";

/** Manual ticket review decision dialog with notes (audited). */
export function VerificationActions({ ticketId }: { ticketId: string }) {
  return (
    <div className="flex flex-col gap-2">
      <ActionDialog
        triggerLabel="Verify"
        triggerVariant="primary"
        title={`Manual review — verify ticket ${ticketId.slice(-8)}`}
        endpoint="/api/admin/tickets"
        submitLabel="Confirm verification"
        extra={{ ticketId, decision: "VERIFIED" }}
        fields={[{ key: "notes", label: "Review notes", type: "textarea", placeholder: "What did you check? (recorded in audit log)" }]}
      />
      <div className="flex gap-2">
        <ActionDialog
          triggerLabel="Reject"
          triggerVariant="outline"
          title={`Manual review — reject ticket ${ticketId.slice(-8)}`}
          endpoint="/api/admin/tickets"
          submitLabel="Confirm rejection"
          extra={{ ticketId, decision: "REJECTED" }}
          fields={[{ key: "notes", label: "Rejection reason", type: "textarea", required: true }]}
        />
        <ActionDialog
          triggerLabel="Mark ineligible"
          triggerVariant="destructive"
          title={`Manual review — block resale for ${ticketId.slice(-8)}`}
          endpoint="/api/admin/tickets"
          submitLabel="Confirm block"
          extra={{ ticketId, decision: "RESALE_INELIGIBLE" }}
          fields={[{ key: "notes", label: "Reason", type: "textarea", required: true }]}
        />
      </div>
    </div>
  );
}
