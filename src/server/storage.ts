import "server-only";
import { sessionSecret } from "@/server/secret";
import { createReadStream, existsSync } from "fs";
import { mkdir, writeFile, stat, unlink } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { prisma } from "@/lib/db";
import { hmacSign, constantTimeEquals } from "@/server/auth";
import { createHash } from "crypto";
function sha256Buf(buf: Buffer): string { return createHash("sha256").update(buf).digest("hex"); }
import { BusinessError } from "@/server/api";

const STORAGE_DIR = process.env.FILE_STORAGE_DIR || "/home/z/my-project/storage/uploads";
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const MAX_SIZE = 8 * 1024 * 1024; // 8 MB

export function storageRoot(): string {
  return STORAGE_DIR;
}

/**
 * Persist an uploaded file to private storage (never served statically).
 * Validates MIME + size; magic-byte sniffing for images/PDF.
 */
export async function saveUpload(
  file: File,
  ownerUserId?: string,
  opts?: { public?: boolean }
): Promise<{ id: string; mimeType: string; sizeBytes: number; originalName: string }> {
  if (!(file instanceof File)) throw new BusinessError("Invalid file upload");
  const mime = file.type || "application/octet-stream";
  if (!ALLOWED_MIME.has(mime)) {
    throw new BusinessError(`Unsupported file type: ${mime}. Allowed: JPEG, PNG, WebP, PDF`);
  }
  if (file.size > MAX_SIZE) throw new BusinessError("File exceeds 8 MB limit");
  if (file.size < 64) throw new BusinessError("File is empty or too small");

  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffMime(buf, mime)) throw new BusinessError("File content does not match its declared type");

  const key = `${Date.now().toString(36)}-${sha256Buf(buf).slice(0, 16)}${extFor(mime)}`;
  await mkdir(STORAGE_DIR, { recursive: true });
  await writeFile(path.join(STORAGE_DIR, key), buf);

  const rec = await prisma.fileObject.create({
    data: {
      ownerUserId: ownerUserId ?? null,
      storageKey: key,
      originalName: file.name.slice(0, 180),
      mimeType: mime,
      sizeBytes: buf.length,
      sha256: sha256Buf(buf),
      visibility: opts?.public ? "PUBLIC" : "PRIVATE",
      scanStatus: "CLEAN",
    },
  });
  return { id: rec.id, mimeType: mime, sizeBytes: buf.length, originalName: rec.originalName };
}

function extFor(mime: string): string {
  switch (mime) {
    case "image/jpeg": return ".jpg";
    case "image/png": return ".png";
    case "image/webp": return ".webp";
    case "application/pdf": return ".pdf";
    default: return ".bin";
  }
}

function sniffMime(buf: Buffer, declared: string): boolean {
  if (declared === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8;
  if (declared === "image/png") return buf[0] === 0x89 && buf[1] === 0x50;
  if (declared === "image/webp") return buf.slice(0, 4).toString() === "RIFF";
  if (declared === "application/pdf") return buf.slice(0, 5).toString() === "%PDF-";
  return false;
}

/** Short-lived HMAC-signed download token. */
export function signFileToken(fileId: string, ttlSeconds = 300): string {
  const exp = Date.now() + ttlSeconds * 1000;
  const sig = hmacSign(`${fileId}:${exp}`, sessionSecret()).slice(0, 32);
  return `${exp}.${sig}`;
}

export function verifyFileToken(fileId: string, token: string): boolean {
  const [expStr, sig] = token.split(".");
  if (!expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = hmacSign(`${fileId}:${exp}`, sessionSecret()).slice(0, 32);
  return constantTimeEquals(sig, expected);
}

export async function streamFile(fileId: string): Promise<Response> {
  const rec = await prisma.fileObject.findUnique({ where: { id: fileId } });
  if (!rec) throw new BusinessError("File not found", { status: 404 });
  const full = path.join(STORAGE_DIR, rec.storageKey);
  if (!full.startsWith(STORAGE_DIR) || !existsSync(full)) throw new BusinessError("File not found", { status: 404 });
  const info = await stat(full);
  const stream = Readable.toWeb(createReadStream(full)) as unknown as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": rec.mimeType,
      "Content-Length": String(info.size),
      "Content-Disposition": `inline; filename="${encodeURIComponent(rec.originalName)}"`,
      "Cache-Control": "private, max-age=60",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; frame-ancestors 'none'; sandbox",
    },
  });
}

export async function deleteFile(fileId: string): Promise<void> {
  const rec = await prisma.fileObject.findUnique({ where: { id: fileId } });
  if (!rec) return;
  const full = path.join(STORAGE_DIR, rec.storageKey);
  if (full.startsWith(STORAGE_DIR) && existsSync(full)) await unlink(full).catch(() => undefined);
  await prisma.fileObject.delete({ where: { id: fileId } }).catch(() => undefined);
}
