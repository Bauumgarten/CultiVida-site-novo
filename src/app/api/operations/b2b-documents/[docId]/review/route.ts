import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import { secureJsonResponse } from "@/lib/security/session";
import { b2bDocumentReviewSchema } from "@/lib/validators/schemas";
import { requireRole } from "@/server/security/rbac";
import { emitPlatformNotification } from "@/server/services/notification-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ docId: string }> }
) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const auth = await requireRole(request, ["OPERATOR", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const { docId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId: auth.requestId });
  }

  const parsed = b2bDocumentReviewSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Decisão inválida.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId: auth.requestId }
    );
  }

  try {
    const doc = await prisma.b2BDocument.findUnique({
      where: { id: docId },
      include: { uploadedBy: { select: { id: true, email: true, phone: true } } },
    });

    if (!doc) {
      return secureJsonResponse(
        { error: "Documento B2B não encontrado." },
        { status: 404, requestId: auth.requestId }
      );
    }

    const updated = await prisma.b2BDocument.update({
      where: { id: doc.id },
      data: {
        status: parsed.data.decision,
        rejectionReason:
          parsed.data.decision === "REJECTED" ? parsed.data.rejectionReason ?? null : null,
        reviewedById: auth.claims.sub,
        reviewedAt: new Date(),
      },
    });

    await emitPlatformNotification({
      userId: doc.uploadedById,
      userEmail: doc.uploadedBy.email,
      userPhone: doc.uploadedBy.phone,
      type: "DOCUMENT_REVIEWED",
      title:
        parsed.data.decision === "APPROVED"
          ? `Documento B2B aprovado (${doc.documentType})`
          : `Documento B2B recusado (${doc.documentType})`,
      body:
        parsed.data.decision === "APPROVED"
          ? "Documento fiscal homologado pela equipe comercial Cultivida!"
          : `Motivo: ${parsed.data.rejectionReason}. Envie uma versão corrigida no portal Oi, Lojista!.`,
      actionUrl: "/lojista",
      idempotencyKey: `notif:b2b_doc_rev:${doc.id}:${updated.updatedAt.getTime()}`,
    });

    await recordAuditLog({
      userId: auth.claims.sub,
      action: "B2B_DOCUMENT_REVIEWED",
      severity: parsed.data.decision === "APPROVED" ? "INFO" : "WARNING",
      entityType: "B2BDocument",
      entityId: doc.id,
      ipAddress: extractClientIp(request.headers),
      requestId: auth.requestId,
      metadata: {
        documentType: doc.documentType,
        decision: parsed.data.decision,
        rejectionReason: parsed.data.rejectionReason ?? null,
      },
    });

    return secureJsonResponse(
      { message: "Revisão documental registrada com sucesso!", document: updated },
      { requestId: auth.requestId }
    );
  } catch {
    return secureJsonResponse(
      { error: "Erro ao revisar documento B2B." },
      { status: 500, requestId: auth.requestId }
    );
  }
}
