import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import { secureJsonResponse } from "@/lib/security/session";
import { requireRole } from "@/server/security/rbac";
import { emitPlatformNotification } from "@/server/services/notification-service";
import { UploadSecurityError } from "@/server/storage/magic-bytes";
import { storeValidatedPrivateObject } from "@/server/storage/private-storage";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const auth = await requireRole(request, ["OPERATOR", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const { orderId } = await context.params;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return secureJsonResponse(
      { error: "Envie a Nota Fiscal em multipart/form-data." },
      { status: 400, requestId: auth.requestId }
    );
  }

  const fileEntry = formData.get("file");
  const invoiceNumber = String(formData.get("invoiceNumber") ?? "").trim().slice(0, 60) || null;
  if (!(fileEntry instanceof File)) {
    return secureJsonResponse(
      { error: "Anexe o arquivo PDF ou XML da Nota Fiscal." },
      { status: 400, requestId: auth.requestId }
    );
  }

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { user: { select: { email: true, phone: true } } },
    });

    if (!order) {
      return secureJsonResponse({ error: "Pedido não encontrado." }, { status: 404, requestId: auth.requestId });
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const storedBlob = await storeValidatedPrivateObject({
      buffer,
      purpose: "ORDER_INVOICE",
      allowedKinds: ["PDF", "XML_NFE"],
    });

    const privateObj = await prisma.$transaction(async (tx) => {
      const obj = await tx.privateStoredObject.create({
        data: {
          uploadedById: auth.claims.sub,
          purpose: "ORDER_INVOICE",
          bucketName: storedBlob.bucketName,
          objectKey: storedBlob.objectKey,
          verifiedMimeType: storedBlob.verified.mimeType,
          extension: storedBlob.verified.extension,
          sizeBytes: storedBlob.verified.sizeBytes,
          sha256Hash: storedBlob.verified.sha256Hash,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          invoiceObjectId: obj.id,
          ...(invoiceNumber ? { invoiceNumber } : {}),
        },
      });

      return obj;
    });

    await emitPlatformNotification({
      userId: order.userId,
      userEmail: order.user.email,
      userPhone: order.user.phone,
      orderId: order.id,
      type: "INVOICE_UPLOADED",
      title: `Nota Fiscal disponível — Pedido #${order.orderNumber}`,
      body: "Sua Nota Fiscal foi anexada com segurança e está disponível para download na sua conta.",
      actionUrl: "/conta",
      idempotencyKey: `notif:order_invoice:${privateObj.id}`,
    });

    await recordAuditLog({
      userId: auth.claims.sub,
      action: "ORDER_INVOICE_ATTACHED",
      severity: "INFO",
      entityType: "Order",
      entityId: order.id,
      ipAddress: extractClientIp(request.headers),
      requestId: auth.requestId,
      metadata: { orderNumber: order.orderNumber, objectId: privateObj.id },
    });

    return secureJsonResponse(
      { message: "Nota Fiscal anexada ao pedido e cliente notificado!" },
      { status: 201, requestId: auth.requestId }
    );
  } catch (err) {
    if (err instanceof UploadSecurityError) {
      return secureJsonResponse({ error: err.message }, { status: 400, requestId: auth.requestId });
    }
    return secureJsonResponse({ error: "Erro ao anexar NF." }, { status: 500, requestId: auth.requestId });
  }
}
