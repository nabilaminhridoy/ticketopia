"use client";
import { ActionButton } from "./action-button";

/** Seller listing controls - pause/resume/cancel with server-side guards. */
export function ListingActions({ listingId, status }: { listingId: string; status: string }) {
  const base = `/api/listings/${listingId}/action`;
  return (
    <div className="flex gap-1.5">
      {status === "ACTIVE" && (
        <ActionButton endpoint={base} body={{ action: "PAUSE" }} size="sm" variant="outline" successMessage="Listing paused">
          Pause
        </ActionButton>
      )}
      {status === "PAUSED" && (
        <ActionButton endpoint={base} body={{ action: "RESUME" }} size="sm" variant="primary" successMessage="Listing resumed">
          Resume
        </ActionButton>
      )}
      {["ACTIVE", "PAUSED", "PENDING_APPROVAL"].includes(status) && (
        <ActionButton
          endpoint={base}
          body={{ action: "CANCEL" }}
          size="sm"
          variant="ghost"
          confirmText="Cancel this listing? This cannot be undone."
          successMessage="Listing cancelled"
        >
          Cancel
        </ActionButton>
      )}
    </div>
  );
}
