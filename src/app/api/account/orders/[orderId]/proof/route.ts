import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { emitPlatformNotification } from "@/server/services/notification-service";
import { assertOrderStateTransition } from "@/server/services/order-state-machine";
import { UploadSecurityError } from "@/server/storage/magic-bytes";
import { storeValidatedPrivateObject } from "@/server/storage/private-storage";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({ key: `upload:proof:${claims.sub}`, limit: 8, windowMs: 900_000 });
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Muitos envios de comprovante em sequência. Aguarde." },
      { status: 429, requestId }
    );
  }

  const { orderId } = await context.params;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return secureJsonResponse({ error: "Envie o comprovante como multipart/form-data." }, { status: 400, requestId });
  }

  const fileEntry = formData.get("file");
  const notesEntry = formData.get("notes");
  if (!(fileEntry instanceof File)) {
    return secureJsonResponse({ error: "Selecione um arquivo PDF, JPG ou PNG." }, { status: 400, requestId });
  }

  const notes = typeof notesEntry === "string" ? notesEntry.trim().slice(0, 300) : null;

  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: claims.sub },
      include: { user: { select: { email: true, phone: true } } },
    });

    if (!order) {
      return secureJsonResponse({ error: "Pedido não encontrado." }, { status: 404, requestId });
    }

    if (order.status !== "PENDING_PAYMENT" && order.status !== "PAYMENT_UNDER_REVIEW") {
      return secureJsonResponse(
        { error: "Este pedido não está aguardando comprovante de pagamento." },
        { status: 400, requestId }
      );
    }

    // Verifica permissão de transição (NUNCA transiciona para PAID — apenas PAYMENT_UNDER_REVIEW!)
    if (order.status === "PENDING_PAYMENT") {
      assertOrderStateTransition({
        actor: claims.role,
        fromStatus: order.status,
        toStatus: "PAYMENT_UNDER_REVIEW",
        isOrderOwner: true,
        viaProofSubmission: true,
      });
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const storedBlob = await storeValidatedPrivateObject({
      buffer,
      purpose: "PAYMENT_PROOF",
      allowedKinds: ["PDF", "PNG", "JPEG"],
    });

    const proof = await prisma.$transaction(async (tx) => {
      const privateObj = await tx.privateStoredObject.create({
        data: {
          uploadedById: claims.sub,
          purpose: "PAYMENT_PROOF",
          bucketName: storedBlob.bucketName,
          objectKey: storedBlob.objectKey,
          verifiedMimeType: storedBlob.verified.mimeType,
          extension: storedBlob.verified.extension,
          sizeBytes: storedBlob.verified.sizeBytes,
          sha256Hash: storedBlob.verified.sha256Hash,
        },
      });

      const createdProof = await tx.paymentProofSubmission.create({
        data: {
          orderId: order.id,
          submittedById: claims.sub,
          storedObjectId: privateObj.id,
          notes,
          status: "PENDING_REVIEW",
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "PAYMENT_UNDER_REVIEW",
          proofStatus: "PENDING_REVIEW",
        },
      });

      await tx.orderTimelineEvent.create({
        data: {
          orderId: order.id,
          actorId: claims.sub,
          fromStatus: order.status,
          toStatus: "PAYMENT_UNDER_REVIEW",
          title: "Comprovante manual enviado para análise operacional",
          description: `Arquivo ${storedBlob.verified.extension.toUpperCase()} validado e armazenado em cofre privado.`,
        },
      });

      return createdProof;
    });

    await emitPlatformNotification({
      userId: claims.sub,
      userEmail: order.user.email,
      userPhone: order.user.phone,
      orderId: order.id,
      type: "PROOF_SUBMITTED",
      title: `Comprovante em análise — Pedido #${order.orderNumber}`,
      body: "Recebemos seu comprovante com segurança! Nossa equipe validará o pagamento em breve.",
      actionUrl: "/conta",
      idempotencyKey: `notif:proof:${proof.id}`,
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "PAYMENT_PROOF_UPLOADED",
      severity: "INFO",
      entityType: "PaymentProofSubmission",
      entityId: proof.id,
      ipAddress: ip,
      requestId,
      metadata: {
        orderNumber: order.orderNumber,
        mimeType: storedBlob.verified.mimeType,
        sizeBytes: storedBlob.verified.sizeBytes,
      },
    });

    return secureJsonResponse(
      {
        message:
          "Comprovante validado e enviado para análise operacional (status: PENDING_REVIEW).",
        proof: {
          id: proof.id,
          status: proof.status,
          createdAt: proof.createdAt,
        },
      },
      { status: 201, requestId }
    );
  } catch (err) {
    if (err instanceof UploadSecurityError) {
      return secureJsonResponse({ error: err.message, code: err.code }, { status: 400, requestId });
    }
    return secureJsonResponse(
      { error: "Erro ao processar envio seguro do comprovante." },
      { status: 500, requestId }
    );
  }
}
