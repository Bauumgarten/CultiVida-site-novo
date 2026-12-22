import crypto from "node:crypto";
import { getServerEnv } from "@/lib/env";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/=+$/, "").replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Gera segredo TOTP RFC 6238 (160 bits) em Base32 e URI otpauth:// para apps autenticadores.
 */
export function generateTotpSetup(email: string, issuer = "CultiVida"): {
  secretBase32: string;
  otpauthUrl: string;
} {
  const secretBase32 = encodeBase32(crypto.randomBytes(20));
  const label = encodeURIComponent(`${issuer}:${email}`);
  const otpauthUrl = `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(
    issuer
  )}&algorithm=SHA1&digits=6&period=30`;

  return { secretBase32, otpauthUrl };
}

/**
 * Calcula código TOTP de 6 dígitos para um dado contador de janela de 30s.
 */
export function computeTotpAtCounter(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;

  const binary =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);

  const otp = binary % 1_000_000;
  return otp.toString().padStart(6, "0");
}

/**
 * Verifica código TOTP de 6 dígitos em tempo constante aceitando deriva de ±1 janela (30s).
 */
export function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  nowMs: number = Date.now()
): boolean {
  const normalized = candidateCode.trim();
  if (!/^\d{6}$/.test(normalized)) {
    return false;
  }

  const currentCounter = Math.floor(nowMs / 1000 / 30);
  for (const delta of [-1, 0, 1]) {
    const expected = computeTotpAtCounter(secretBase32, currentCounter + delta);
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(normalized, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }

  return false;
}

/**
 * Cifra o segredo TOTP em repouso com AES-256-GCM autenticado (iv:authTag:ciphertext).
 */
export function encryptTotpSecret(secretBase32: string): string {
  const env = getServerEnv();
  const key = Buffer.from(env.TOTP_ENCRYPTION_KEY_HEX, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([cipher.update(secretBase32, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decifra o segredo TOTP cifrado com AES-256-GCM.
 */
export function decryptTotpSecret(encryptedPayload: string): string {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 3) {
    throw new Error("Formato inválido de segredo TOTP cifrado.");
  }
  const [ivHex, authTagHex, cipherHex] = parts as [string, string, string];
  const env = getServerEnv();
  const key = Buffer.from(env.TOTP_ENCRYPTION_KEY_HEX, "hex");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
