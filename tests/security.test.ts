/** Security regression tests. Needs a disposable, seeded database in DATABASE_URL. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const http = vi.hoisted(() => ({ jar: new Map<string, string>(), headers: {} as Record<string, string> }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (http.jar.has(n) ? { value: http.jar.get(n) } : undefined),
    set: (n: string, v: string) => { if (v) http.jar.set(n, v); else http.jar.delete(n); },
  }),
  headers: async () => ({ get: (n: string) => http.headers[n] ?? null }),
}));

import { prisma } from "@/lib/db";
import { createSession } from "@/server/auth";
import { clientIp } from "@/server/api";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as forgot } from "@/app/api/auth/forgot-password/route";
import { PATCH, POST as profilePost } from "@/app/api/profile/route";
import { GET as getFile } from "@/app/api/files/[id]/route";
import { POST as refund } from "@/app/api/refunds/route";

const json = (body: unknown, method = "POST") => new Request("http://localhost/api", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const userBy = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });
const updateProfile = (PATCH ?? profilePost) as (r: Request) => Promise<Response>;

async function signIn(email: string, host = "localhost:3000") {
  http.jar.clear();
  http.headers = { host };
  await createSession((await userBy(email)).id);
}

beforeEach(() => { http.jar.clear(); http.headers = { host: "localhost:3000" }; });

describe("security regressions", () => {
  it("F1: an unverified phone number cannot receive a password reset", async () => {
    const buyer = await userBy("buyer2@ticketopia.dev");
    await prisma.user.update({ where: { id: buyer.id }, data: { phoneVerifiedAt: null } });
    await prisma.otpCode.deleteMany({ where: { userId: buyer.id } });
    expect((await forgot(json({ identifier: buyer.phone }))).status).toBe(200); // same reply as an unknown number
    expect(await prisma.otpCode.count({ where: { userId: buyer.id, purpose: "PASSWORD_RESET" } })).toBe(0);
  });

  it("F1: changing the phone number needs the current password", async () => {
    await signIn("buyer2@ticketopia.dev");
    expect((await updateProfile(json({ phone: "+8801999999999" }, "PATCH"))).status).toBe(403);
    expect((await userBy("buyer2@ticketopia.dev")).phone).not.toBe("+8801999999999");
  });

  it("F2: an admin signed in on the main site cannot read another user's file", async () => {
    const owner = await userBy("seller@ticketopia.dev");
    const file = await prisma.fileObject.create({ data: { ownerUserId: owner.id, storageKey: `sec-${Date.now()}.pdf`, originalName: "nid.pdf", mimeType: "application/pdf", sizeBytes: 100 } });
    await signIn("admin@ticketopia.dev");
    const res = await getFile(new Request(`http://localhost/api/files/${file.id}`), { params: Promise.resolve({ id: file.id }) });
    expect(res.status).toBe(403);
    await prisma.fileObject.delete({ where: { id: file.id } });
  });

  it("F3: a forged X-Forwarded-For entry is ignored", () => {
    const req = new Request("http://localhost", { headers: { "x-forwarded-for": "1.1.1.1, 203.0.113.7" } });
    expect(clientIp(req)).toBe("203.0.113.7");
  });

  it("F4: nothing is stored for a refund on someone else's order", async () => {
    await signIn("buyer2@ticketopia.dev");
    const other = await prisma.transaction.findFirstOrThrow({ where: { buyer: { email: "buyer@ticketopia.dev" } } });
    const before = await prisma.fileObject.count();
    const form = new FormData();
    form.set("transactionId", other.id);
    form.set("video", new File([Buffer.from("%PDF-1.4\n".padEnd(200, "x"))], "x.pdf", { type: "application/pdf" }));
    const res = await refund(new Request("http://localhost/api/refunds", { method: "POST", body: form }));
    expect(res.status).toBe(403);
    expect(await prisma.fileObject.count()).toBe(before);
  });

  it("F5: a broken request body is a 400, not a server error", async () => {
    const res = await login(new Request("http://localhost/api", { method: "POST", body: "{oops" }));
    expect(res.status).toBe(400);
  });
});
