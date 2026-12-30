import { assertNotOwn } from "@/server/conflict";
import { prisma } from "@/lib/db";
import { handle, ok, BusinessError } from "@/server/api";
import { requireAdmin } from "@/server/auth";
import { z } from "zod";
import { audit } from "@/server/audit";
import { moderateListing } from "@/server/listings";
import { notify } from "@/server/notifications";
import { invalidateAdapter } from "@/server/providers/registry";

const moderateSchema = z.object({ listingId: z.string(), action: z.enum(["APPROVE", "REJECT"]), notes: z.string().max(1000).optional() });

const providerSchema = z.object({
  providerId: z.string(),
  authorizationStatus: z.enum(["AUTHORIZED", "NOT_AUTHORIZED", "CONDITIONAL", "UNKNOWN", "PENDING_REVIEW", "EXPIRED", "REVOKED"]).optional(),
  evidence: z.object({ type: z.enum(["AGREEMENT", "LETTER", "PORTAL_RECORD", "API_RESPONSE", "MANUAL_NOTE"]), reference: z.string().min(2).max(120), summary: z.string().max(500) }).optional(),
  policyRules: z.string().max(4000).optional(),
  adapterType: z.enum(["SIMULATED", "REAL"]).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

/** GET /api/admin/listings - moderation queue + provider registry. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(req.url);
    const view = url.searchParams.get("view") ?? "listings";
    if (view === "providers") {
      const providers = await prisma.provider.findMany({
        include: {
          authorizations: { orderBy: { createdAt: "desc" }, take: 1, include: { evidence: true } },
          policies: { where: { status: "ACTIVE" } },
        },
        orderBy: { createdAt: "asc" },
      });
      return ok({ providers });
    }
    const listings = await prisma.listing.findMany({
      where: { status: url.searchParams.get("status") ? String(url.searchParams.get("status")) : "PENDING_APPROVAL" },
      orderBy: { createdAt: "asc" },
      include: {
        ticket: { include: { eligibility: true, provider: { select: { name: true } }, seller: { select: { name: true } } } },
        seller: { select: { name: true, email: true } },
      },
    });
    return ok({ listings });
  });
}

/** POST /api/admin/listings - moderate a listing OR update provider authorization/policy. */
export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const raw = await req.json();
    if ("listingId" in raw) {
      const input = moderateSchema.parse(raw);
      const listing = await prisma.listing.findUnique({ where: { id: input.listingId }, select: { sellerId: true } });
      assertNotOwn(admin.id, listing?.sellerId);
      await moderateListing({ listingId: input.listingId, adminId: admin.id, action: input.action, notes: input.notes });
      return ok({ moderated: true });
    }
    const input = providerSchema.parse(raw);
    const provider = await prisma.provider.findUnique({ where: { id: input.providerId } });
    if (!provider) throw new BusinessError("Provider not found", { status: 404 });

    const data: Record<string, unknown> = {};
    if (input.status) data.status = input.status;
    if (input.adapterType) data.adapterType = input.adapterType;
    if (input.authorizationStatus) {
      const latestAuth = await prisma.providerAuthorization.findFirst({ where: { providerId: provider.id }, orderBy: { createdAt: "desc" } });
      let evidenceId: string | undefined = undefined;
      if (input.evidence) {
        const ev = await prisma.authorizationEvidence.create({
          data: {
            providerId: provider.id,
            type: input.evidence.type,
            reference: input.evidence.reference,
            summary: input.evidence.summary,
            submittedBy: "admin",
            verifiedBy: admin.id,
            verifiedAt: new Date(),
          },
        });
        evidenceId = ev.id;
      }
      if (latestAuth) {
        await prisma.providerAuthorization.update({
          where: { id: latestAuth.id },
          data: {
            status: input.authorizationStatus,
            verifiedAt: new Date(),
            revokedAt: input.authorizationStatus === "REVOKED" ? new Date() : null,
            ...(evidenceId ? { evidenceId, agreementRef: input.evidence?.reference } : {}),
            provenance: "MANUAL_REVIEW",
          },
        });
      }
      // Keep the simulated adapter config aligned so the registry reflects the new state.
      if (provider.adapterType === "SIMULATED") {
        try {
          const cfg = JSON.parse(provider.capabilities ?? "{}") as Record<string, unknown>;
          cfg.authStatus = input.authorizationStatus ?? cfg.authStatus;
          await prisma.provider.update({ where: { id: provider.id }, data: { capabilities: JSON.stringify(cfg) } });
        } catch { /* ignore malformed config */ }
        invalidateAdapter(provider.id);
      }
    }
    if (input.policyRules) {
      let parsedRules: unknown;
      try { parsedRules = JSON.parse(input.policyRules); } catch { throw new BusinessError("policyRules must be valid JSON"); }
      await prisma.providerPolicy.updateMany({ where: { providerId: provider.id, status: "ACTIVE" }, data: { status: "SUPERSEDED" } });
      await prisma.providerPolicy.create({
        data: {
          providerId: provider.id,
          version: `v${(await prisma.providerPolicy.count({ where: { providerId: provider.id } })) + 1}`,
          rules: JSON.stringify(parsedRules),
          status: "ACTIVE",
        },
      });
    }
    if (Object.keys(data).length > 0) {
      await prisma.provider.update({ where: { id: provider.id }, data });
    }
    await audit({ actorId: admin.id, actorRole: admin.role, action: "ADMIN_PROVIDER_UPDATED", entityType: "Provider", entityId: provider.id, meta: { authorizationStatus: input.authorizationStatus, policyUpdated: !!input.policyRules } });
    return ok({ updated: true });
  });
}

export const dynamic = "force-dynamic";
