import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { createShortLivedPresignedUrl } from "@/server/storage/private-storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ objectId: string }> }
) {
  const requestId = resolveRequestId(request);
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Autenticação obrigatória." }, { status: 401, requestId });
  }

  const { objectId } = await context.params;

  try {
    const obj = await prisma.privateStoredObject.findUnique({
      where: { id: objectId },
      include: {
        orderInvoices: { select: { userId: true }, take: 1 },
        paymentProof: { include: { order: { select: { userId: true } } } },
      },
    });

    if (!obj) {
      return secureJsonResponse({ error: "Documento privado não encontrado." }, { status: 404, requestId });
    }

    const isStaff = claims.role === "OPERATOR" || claims.role === "ADMIN";
    const isUploader = obj.uploadedById === claims.sub;
    const isInvoiceOrderOwner = obj.orderInvoices.some((o) => o.userId === claims.sub);
    const isProofOrderOwner = obj.paymentProof?.order.userId === claims.sub;

    if (!isStaff && !isUploader && !isInvoiceOrderOwner && !isProofOrderOwner) {
      await recordAuditLog({
        userId: claims.sub,
        action: "SECURITY_VIOLATION_BLOCKED",
        severity: "WARNING",
        entityType: "PrivateStoredObject",
        entityId: obj.id,
        ipAddress: extractClientIp(request.headers),
        requestId,
        metadata: { reason: "UNAUTHORIZED_PRESIGN_ATTEMPT" },
      });

      return secureJsonResponse(
        { error: "Você não tem autorização para acessar este arquivo privado." },
        { status: 403, requestId }
      );
    }

    const presigned = createShortLivedPresignedUrl({
      objectId: obj.id,
      viewerUserId: claims.sub,
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "PRIVATE_OBJECT_PRESIGNED",
      severity: "INFO",
      entityType: "PrivateStoredObject",
      entityId: obj.id,
      ipAddress: extractClientIp(request.headers),
      requestId,
      metadata: {
        purpose: obj.purpose,
        ttlSeconds: presigned.ttlSeconds,
      },
    });

    return secureJsonResponse(
      {
        presignedUrl: presigned.url,
        expiresAtUnix: presigned.expiresAtUnix,
        expiresInSeconds: presigned.ttlSeconds,
      },
      { requestId }
    );
  } catch {
    return secureJsonResponse({ error: "Erro ao gerar URL pré-assinada." }, { status: 500, requestId });
  }
}
