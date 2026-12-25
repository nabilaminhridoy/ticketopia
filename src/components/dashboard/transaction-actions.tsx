"use client";
import * as React from "react";
import { ActionButton } from "./action-button";
import { ActionDialog } from "./action-dialog";

export function TransactionActions({
  txnId, status, ticketType, isBuyer, isSeller, fulfillmentStatus, canDispute, disputeOpen,
}: {
  txnId: string;
  status: string;
  ticketType: string;
  isBuyer: boolean;
  isSeller: boolean;
  fulfillmentStatus: string;
  canDispute: boolean;
  disputeOpen: boolean;
}) {
  const base = `/api/transactions/${txnId}/action`;
  const actions: React.ReactNode[] = [];

  // Seller: trigger provider-approved digital delivery
  if (isSeller && status === "FULFILLMENT_PROCESSING" && ticketType === "ONLINE_COPY") {
    actions.push(
      <ActionButton key="deliver" endpoint={base} body={{ action: "DIGITAL_DELIVERY" }} successMessage="Provider transfer/reissue completed — buyer can download">
        Execute provider transfer / reissue
      </ActionButton>
    );
  }

  // Seller: arrange hardcopy handover
  if (isSeller && ["PAYMENT_CONFIRMED", "FULFILLMENT_PENDING", "FULFILLMENT_PROCESSING"].includes(status) && ticketType === "HARDCOPY") {
    actions.push(
      <ActionDialog
        key="arrange"
        triggerLabel="Arrange handover"
        triggerVariant="secondary"
        title="Arrange handover"
        endpoint={base}
        submitLabel="Arrange"
        extra={{ action: "ARRANGE_HANDOVER" }}
        fields={[
          { key: "method", label: "Method", type: "select", required: true, options: [{ value: "FACE_TO_FACE", label: "Face-to-face (safe public place)" }, { value: "COURIER", label: "Courier (COD supported)" }] },
          { key: "locationHint", label: "Meeting point hint (never a home address)", type: "text", placeholder: "e.g. Star Kabab, Banani branch" },
          { key: "courierName", label: "Courier name (if courier)", type: "text", placeholder: "e.g. Pathao Courier" },
          { key: "courierFee", label: "Courier fee BDT (if courier)", type: "number", min: "0" },
        ]}
      />
    );
  }

  // Seller: acknowledge handover done
  if (isSeller && ["FULFILLMENT_PENDING", "FULFILLMENT_PROCESSING", "ARRANGED", "IN_TRANSIT"].includes(fulfillmentStatus)) {
    actions.push(
      <ActionButton key="ack" endpoint={base} body={{ action: "SELLER_ACK" }} confirmText="Confirm that you handed over the ticket to the buyer?" successMessage="Handover acknowledged — buyer asked to confirm receipt">
        Acknowledge handover complete
      </ActionButton>
    );
  }

  // Buyer: confirm receipt
  if (isBuyer && ["FULFILLED"].includes(fulfillmentStatus) && ["FULFILLED", "AWAITING_COMPLETION"].includes(status)) {
    actions.push(
      <ActionButton key="confirm" endpoint={base} body={{ action: "BUYER_CONFIRM" }} successMessage="Receipt confirmed — completion window starts">
        Confirm receipt
      </ActionButton>
    );
  }

  // Admin/seller: provider confirmation path
  if ((isSeller || isBuyer) && status === "PROVIDER_CONFIRMED" === false && status === "AWAITING_COMPLETION" && ticketType === "ONLINE_COPY") {
    actions.push(
      <ActionButton key="provconfirm" endpoint={base} body={{ action: "PROVIDER_CONFIRM" }} variant="outline" successMessage="Provider confirmed fulfillment">
        Request provider confirmation
      </ActionButton>
    );
  }

  // Either party: dispute
  if ((isBuyer || isSeller) && canDispute && !disputeOpen) {
    actions.push(
      <ActionDialog
        key="dispute"
        triggerLabel="Raise dispute"
        triggerVariant="outline"
        title={`Raise dispute for ${txnId.slice(-8)}`}
        endpoint={base}
        submitLabel="Raise dispute"
        extra={{ action: "DISPUTE" }}
        wide
        fields={[
          {
            key: "category",
            label: "Problem category",
            type: "select",
            required: true,
            options: [
              { value: "TICKET_INVALID", label: "Ticket invalid / not accepted" },
              { value: "NOT_DELIVERED", label: "Not delivered / seller unreachable" },
              { value: "WRONG_DETAILS", label: "Details differ from listing" },
              { value: "PAYMENT_PROBLEM", label: "Payment problem" },
              { value: "OTHER", label: "Other" },
            ],
          },
          { key: "description", label: "Description (min 10 chars)", type: "textarea", required: true, placeholder: "What happened? Include times and any evidence you can provide." },
        ]}
      />
    );
  }
  if (disputeOpen) {
    actions.push(
      <p key="disputehold" className="text-xs font-medium text-amber-700">A dispute is open — payouts are on hold until resolution.</p>
    );
  }

  if (actions.length === 0) return null;
  return <div className="flex flex-wrap gap-2 pt-2">{actions}</div>;
}
