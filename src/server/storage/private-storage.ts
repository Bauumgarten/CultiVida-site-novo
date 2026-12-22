import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { StoredObjectPurpose } from "@prisma/client";
import { getServerEnv } from "@/lib/env";
import {
  inspectAndValidateUploadBuffer,
  type VerifiedFilePayload,
  type VerifiedUploadKind,
} from "./magic-bytes";

export const PRESIGNED_URL_TTL_SECONDS = 120; // 2 minutos estritos

/**
 * Diretório privado isolado FORA de `public/` para armazenamento de blobs em modo self-hosted/dev.
 * Em nuvem (S3/R2/GCS), o adaptador assina contra o bucket privado configurado.
 */
function getPrivateVaultRoot(): string {
  return path.resolve(process.cwd(), ".private-storage");
}

function buildUuidObjectKey(purpose: StoredObjectPurpose, ext: string): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const uuid = crypto.randomUUID();
  return `private/${purpose.toLowerCase()}/${year}/${month}/${uuid}.${ext}`;
}

function sanitizeObjectKeyPath(objectKey: string): string {
  if (!/^private\/[a-z0-9_]+\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(pdf|png|jpg|xml)$/.test(objectKey)) {
    throw new Error("Chave de objeto privado inválida (proteção contra Path Traversal).");
  }
  const vaultRoot = getPrivateVaultRoot();
  const resolved = path.resolve(vaultRoot, objectKey);
  if (!resolved.startsWith(vaultRoot)) {
    throw new Error("Tentativa de Path Traversal bloqueada.");
  }
  return resolved;
}

export interface StoredPrivateBlobResult {
  bucketName: string;
  objectKey: string;
  verified: VerifiedFilePayload;
}

/**
 * Valida magic bytes, renomeia com UUIDv4 e grava no Object Storage Privado (nunca em `public/`).
 */
export async function storeValidatedPrivateObject(params: {
  buffer: Buffer;
  purpose: StoredObjectPurpose;
  allowedKinds: readonly VerifiedUploadKind[];
}): Promise<StoredPrivateBlobResult> {
  const env = getServerEnv();
  const verified = inspectAndValidateUploadBuffer({
    buffer: params.buffer,
    allowedKinds: params.allowedKinds,
  });

  const objectKey = buildUuidObjectKey(params.purpose, verified.extension);
  const fullPath = sanitizeObjectKeyPath(objectKey);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer, { mode: 0o600 });

  return {
    bucketName: env.PRIVATE_STORAGE_BUCKET,
    objectKey,
    verified,
  };
}

/**
 * Lê os bytes de um objeto privado validando integridade SHA-256.
 */
export async function readPrivateObjectBuffer(params: {
  objectKey: string;
  expectedSha256?: string;
}): Promise<Buffer> {
  const fullPath = sanitizeObjectKeyPath(params.objectKey);
  const buffer = await fs.readFile(fullPath);

  if (params.expectedSha256) {
    const actualHash = crypto.createHash("sha256").update(buffer).digest("hex");
    if (actualHash !== params.expectedSha256) {
      throw new Error("Falha na verificação de integridade SHA-256 do objeto privado.");
    }
  }

  return buffer;
}

/**
 * Gera URL pré-assinada HMAC-SHA256 de curta duração (120s) vinculada ao `objectId` e `viewerId`.
 */
export function createShortLivedPresignedUrl(params: {
  objectId: string;
  viewerUserId: string;
  ttlSeconds?: number;
  nowSeconds?: number;
}): {
  url: string;
  expiresAtUnix: number;
  ttlSeconds: number;
} {
  const env = getServerEnv();
  const ttl = Math.min(300, Math.max(30, params.ttlSeconds ?? PRESIGNED_URL_TTL_SECONDS));
  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expiresAtUnix = nowSec + ttl;

  const canonical = `obj:${params.objectId};viewer:${params.viewerUserId};exp:${expiresAtUnix}`;
  const sig = crypto
    .createHmac("sha256", env.PRIVATE_STORAGE_SIGNING_SECRET)
    .update(canonical, "utf8")
    .digest("hex");

  const url = `/api/uploads/download?objectId=${encodeURIComponent(
    params.objectId
  )}&viewer=${encodeURIComponent(params.viewerUserId)}&exp=${expiresAtUnix}&sig=${sig}`;

  return {
    url,
    expiresAtUnix,
    ttlSeconds: ttl,
  };
}

/**
 * Verifica assinatura criptográfica e expiração de uma URL pré-assinada em tempo constante.
 */
export function verifyShortLivedPresignedUrl(params: {
  objectId: string | null;
  viewerUserId: string | null;
  exp: string | null;
  sig: string | null;
  nowSeconds?: number;
}): boolean {
  if (!params.objectId || !params.viewerUserId || !params.exp || !params.sig) {
    return false;
  }
  if (!/^\d+$/.test(params.exp) || !/^[0-9a-f]{64}$/.test(params.sig)) {
    return false;
  }

  const expiresAtUnix = Number(params.exp);
  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (nowSec > expiresAtUnix) {
    return false;
  }

  const env = getServerEnv();
  const canonical = `obj:${params.objectId};viewer:${params.viewerUserId};exp:${expiresAtUnix}`;
  const expectedHex = crypto
    .createHmac("sha256", env.PRIVATE_STORAGE_SIGNING_SECRET)
    .update(canonical, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const receivedBuf = Buffer.from(params.sig, "hex");

  return (
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf)
  );
}
