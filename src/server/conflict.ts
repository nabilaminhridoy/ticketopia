import { BusinessError } from "@/server/api";

/** Admins can also buy and sell, so another admin must decide anything that involves them. */
export function assertNotOwn(adminId: string, ...partyIds: (string | null | undefined)[]) {
  if (partyIds.includes(adminId)) {
    throw new BusinessError("Another admin must review your own item", { status: 403 });
  }
}
