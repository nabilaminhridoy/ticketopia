import "server-only";
import { prisma } from "@/lib/db";
import { SimulatedProvider, parseSimulatedConfig } from "./simulated";
import type { ProviderAdapter } from "./types";

const registry = new Map<string, { adapter: ProviderAdapter; builtAt: number }>();
const ADAPTER_TTL_MS = 60_000; // re-read provider config at most once per minute

/**
 * Resolve the adapter for a provider. In this build every external provider is a
 * SimulatedProvider configured from the Provider row's config JSON. A REAL adapter
 * (e.g. a railway API client) implements the same ProviderAdapter interface and is
 * registered here once credentials/agreements exist — never before.
 */
export async function getAdapter(providerId: string): Promise<ProviderAdapter> {
  const cached = registry.get(providerId);
  if (cached && Date.now() - cached.builtAt < ADAPTER_TTL_MS) return cached.adapter;

  const provider = await prisma.provider.findUnique({ where: { id: providerId } });
  if (!provider) throw new Error(`Unknown provider ${providerId}`);

  if (provider.adapterType === "REAL") {
    // Placeholder until a real, authorized integration exists. Simulated fallback
    // is NOT used to pretend a real integration exists.
    throw new Error(`Provider ${provider.code} is configured as REAL but no real adapter is registered. Integration requires signed provider credentials.`);
  }

  const cfg = parseSimulatedConfig(provider.capabilities ?? "{}");
  const adapter = new SimulatedProvider(provider.code, cfg);
  registry.set(providerId, { adapter, builtAt: Date.now() });
  return adapter;
}

export function invalidateAdapter(providerId: string): void {
  registry.delete(providerId);
}

/** Log every provider operation with latency, mode and payload references. */
export async function logProviderOperation(input: {
  providerId: string;
  type: string;
  ticketId?: string;
  transactionId?: string;
  status: "SUCCESS" | "FAILED" | "TIMEOUT" | "ERROR";
  mode: "REAL" | "SIMULATED";
  request?: Record<string, unknown>;
  response?: Record<string, unknown>;
  latencyMs?: number;
  idempotencyKey?: string;
}): Promise<void> {
  await prisma.providerOperation.create({
    data: {
      providerId: input.providerId,
      type: input.type,
      ticketId: input.ticketId ?? null,
      transactionId: input.transactionId ?? null,
      status: input.status,
      mode: input.mode,
      request: JSON.stringify(maskSensitive(input.request ?? {})),
      response: JSON.stringify(maskSensitive(input.response ?? {})),
      latencyMs: Math.round(input.latencyMs ?? 0),
      idempotencyKey: input.idempotencyKey ?? null,
    },
  });
}

/** Never log QR payloads, full PNRs or identity data. */
function maskSensitive(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (/qr|barcode|secret|password|token|nid|selfie/i.test(k)) {
      out[k] = "[REDACTED]";
    } else if (typeof v === "string" && v.length > 24) {
      out[k] = `${v.slice(0, 6)}…[truncated]`;
    } else {
      out[k] = v;
    }
  }
  return out;
}
