"use client";
import { ActionButton } from "@/components/dashboard/action-button";

export function UserActions({ userId, status, role }: { userId: string; status: string; role: string }) {
  return (
    <div className="flex gap-1.5">
      {status === "ACTIVE" ? (
        <ActionButton
          endpoint="/api/admin/users"
          method="PATCH"
          body={{ userId, status: "SUSPENDED" }}
          size="sm"
          variant="outline"
          confirmText={`Suspend this ${role.toLowerCase()} account? All sessions will be terminated.`}
          successMessage="User suspended"
        >
          Suspend
        </ActionButton>
      ) : (
        <ActionButton endpoint="/api/admin/users" method="PATCH" body={{ userId, status: "ACTIVE" }} size="sm" variant="primary" successMessage="User reactivated">
          Activate
        </ActionButton>
      )}
    </div>
  );
}

// Placeholder for super-admin role change UI (server enforces SUPER_ADMIN only).
export function SignOutUsers() {
  return null;
}
