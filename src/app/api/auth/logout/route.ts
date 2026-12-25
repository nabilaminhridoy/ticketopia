import { handle, ok } from "@/server/api";
import { destroySession, getSessionUser } from "@/server/auth";
import { audit } from "@/server/audit";

export async function POST() {
  return handle(async () => {
    const user = await getSessionUser();
    await destroySession();
    if (user) await audit({ actorId: user.id, action: "USER_LOGOUT", entityType: "User", entityId: user.id });
    return ok({ loggedOut: true });
  });
}

export const dynamic = "force-dynamic";
