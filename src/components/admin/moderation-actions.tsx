"use client";
import { ActionButton } from "@/components/dashboard/action-button";
import { ActionDialog } from "@/components/dashboard/action-dialog";

export function ModerationActions({ listingId }: { listingId: string }) {
  return (
    <div className="ml-auto flex gap-2">
      <ActionButton endpoint="/api/admin/listings" body={{ listingId, action: "APPROVE", notes: "Approved after re-verification" }} successMessage="Listing approved & live">
        Approve
      </ActionButton>
      <ActionDialog
        triggerLabel="Reject"
        triggerVariant="outline"
        title="Reject listing"
        endpoint="/api/admin/listings"
        submitLabel="Confirm rejection"
        extra={{ listingId, action: "REJECT" }}
        fields={[{ key: "notes", label: "Rejection reason (shown to seller)", type: "textarea", required: true }]}
      />
    </div>
  );
}
