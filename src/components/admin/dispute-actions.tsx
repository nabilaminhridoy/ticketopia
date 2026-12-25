"use client";
import { ActionDialog } from "@/components/dashboard/action-dialog";

export function DisputeActions({ disputeId }: { disputeId: string }) {
  const base = "/api/admin/finance";
  return (
    <div className="flex flex-wrap gap-1.5">
      <ActionDialog
        triggerLabel="Resolve for buyer"
        triggerVariant="primary"
        title="Resolve dispute — buyer"
        endpoint={base}
        submitLabel="Resolve"
        extra={{ kind: "dispute", disputeId, outcome: "RESOLVED_BUYER" }}
        fields={[{ key: "notes", label: "Resolution note (posted to dispute thread + audit)", type: "textarea", required: true }]}
      />
      <ActionDialog
        triggerLabel="Resolve for seller"
        triggerVariant="outline"
        title="Resolve dispute — seller"
        endpoint={base}
        submitLabel="Resolve & complete"
        extra={{ kind: "dispute", disputeId, outcome: "RESOLVED_SELLER" }}
        fields={[{ key: "notes", label: "Resolution note", type: "textarea", required: true }]}
      />
      <ActionDialog
        triggerLabel="Reject dispute"
        triggerVariant="destructive"
        title="Reject dispute"
        endpoint={base}
        submitLabel="Reject & resume grace"
        extra={{ kind: "dispute", disputeId, outcome: "REJECTED" }}
        fields={[{ key: "notes", label: "Reason", type: "textarea", required: true }]}
      />
    </div>
  );
}
