import type { AuditAction, AuditSeverity, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

const SENSITIVE_META_KEYS = new Set([
  "password",
  "passwordhash",
  "currentpassword",
  "newpassword",
  "token",
  "accesstoken",
  "refreshtoken",
  "secret",
  "totpsecret",
  "pan",
  "cardnumber",
  "cvv",
  "cvc",
  "securitycode",
  "authorization",
]);

/**
 * Sanitiza recursivamente metadados de auditoria removendo qualquer segredo ou dado sensível.
 */
export function sanitizeAuditMetadata(
  input: Record<string, unknown> | undefined
): Prisma.InputJsonObject | undefined {
  if (!input) return undefined;

  const clean: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, value] of Object.entries(input)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (SENSITIVE_META_KEYS.has(normalized)) {
      clean[key] = "[REDACTED]";
      continue;
    }

    if (value === null || value === undefined) {
      clean[key] = null;
    } else if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      clean[key] = value;
    } else if (Array.isArray(value)) {
      clean[key] = value.map((v) =>
        typeof v === "string" || typeof v === "number" || typeof v === "boolean"
          ? v
          : String(v)
      );
    } else if (typeof value === "object") {
      clean[key] = sanitizeAuditMetadata(value as Record<string, unknown>) ?? {};
    }
  }

  return clean as Prisma.InputJsonObject;
}

export interface RecordAuditParams {
  userId?: string | null;
  action: AuditAction;
  severity?: AuditSeverity;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Persiste evento na tabela `AuditLog` garantindo que segredos/PAN/CVV jamais sejam gravados.
 */
export async function recordAuditLog(params: RecordAuditParams): Promise<void> {
  try {
    const sanitized = sanitizeAuditMetadata(params.metadata);
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        severity: params.severity ?? "INFO",
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        ipAddress: params.ipAddress?.slice(0, 64) ?? null,
        userAgent: params.userAgent?.slice(0, 512) ?? null,
        requestId: params.requestId?.slice(0, 64) ?? null,
        metadata: sanitized,
      },
    });
  } catch (error) {
    // Nunca vaza detalhes internos para o cliente, apenas registra falha operacional
    console.error("[CultiVida AuditLog Warning] Falha ao gravar log de auditoria:", {
      action: params.action,
      entityType: params.entityType,
      reason: error instanceof Error ? error.message : "unknown",
    });
  }
}
