import { hash, verify, type Options } from "@node-rs/argon2";
import crypto from "node:crypto";

const ARGON2ID_ALGORITHM = 2 as NonNullable<Options["algorithm"]>; // Argon2id = 2 (NAPI-RS const enum)

const ARGON2ID_OPTIONS: Options = {
  algorithm: ARGON2ID_ALGORITHM,
  memoryCost: 65_536, // 64 MiB (Recomendação OWASP)
  timeCost: 3,
  parallelism: 4,
  outputLen: 32,
};

let cachedDummyHashPromise: Promise<string> | null = null;

/**
 * Gera hash criptográfico forte Argon2id para senhas de usuários.
 */
export async function hashPasswordArgon2id(plainPassword: string): Promise<string> {
  return hash(plainPassword, ARGON2ID_OPTIONS);
}

/**
 * Verifica senha contra hash Argon2id em tempo constante.
 */
export async function verifyPasswordArgon2id(
  storedHash: string,
  plainPassword: string
): Promise<boolean> {
  try {
    return await verify(storedHash, plainPassword);
  } catch {
    return false;
  }
}

/**
 * Executa verificação Argon2id descartável quando um e-mail não existe no banco,
 * equalizando o tempo de resposta para mitigar enumeração de contas por timing side-channel.
 */
export async function consumeDummyPasswordVerify(candidatePassword: string): Promise<void> {
  if (!cachedDummyHashPromise) {
    cachedDummyHashPromise = hashPasswordArgon2id("CultiVida#DummyTimingAnchor2026!");
  }
  const dummyHash = await cachedDummyHashPromise;
  await verifyPasswordArgon2id(dummyHash, candidatePassword);
}

/**
 * Hash SHA-256 determinístico para armazenar tokens opacos (refresh, verificação de e-mail, reset).
 */
export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Gera token opaco de alta entropia (256 bits) codificado em base64url.
 */
export function generateOpaqueToken(byteLength = 32): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = crypto.randomBytes(byteLength).toString("base64url");
  return {
    rawToken,
    tokenHash: sha256Hex(rawToken),
  };
}
