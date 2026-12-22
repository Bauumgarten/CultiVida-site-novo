import { type NextRequest } from "next/server";
import type { B2BDocumentType, StoredObjectPurpose } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { secureJsonResponse } from "@/lib/security/session";
import { requireRole } from "@/server/security/rbac";
import { emitPlatformNotification } from "@/server/services/notification-service";
import {
  UploadSecurityError,
  type VerifiedUploadKind,
} from "@/server/storage/magic-bytes";
import { storeValidatedPrivateObject } from "@/server/storage/private-storage";

const VALID_DOC_TYPES = new Set<B2BDocumentType>([
  "NFE_PDF",
  "NFE_XML",
  "CNPJ_CARD",
  "STATE_REGISTRATION",
]);

function mapB2BDocToStorageSpec(docType: B2BDocumentType): {
  purpose: StoredObjectPurpose;
  allowedKinds: readonly VerifiedUploadKind[];
} {
  switch (docType) {
    case "NFE_XML":
      return { purpose: "B2B_NFE_XML", allowedKinds: ["XML_NFE"] };
    case "NFE_PDF":
      return { purpose: "B2B_NFE_PDF", allowedKinds: ["PDF"] };
    case "CNPJ_CARD":
      return { purpose: "B2B_CNPJ_CARD", allowedKinds: ["PDF", "PNG", "JPEG"] };
    case "STATE_REGISTRATION":
      return { purpose: "B2B_STATE_REGISTRATION", allowedKinds: ["PDF", "PNG", "JPEG"] };
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["B2B_RESELLER", "OPERATOR", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const isStaff = auth.claims.role === "OPERATOR" || auth.claims.role === "ADMIN";
  try {
    const documents = await prisma.b2BDocument.findMany({
      where: isStaff ? {} : { uploadedById: auth.claims.sub },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        uploadedBy: { select: { fullName: true, email: true } },
        storedObject: {
          select: {
            id: true,
            verifiedMimeType: true,
            extension: true,
            sizeBytes: true,
          },
        },
      },
    });

    return secureJsonResponse({ documents }, { requestId: auth.requestId });
  } catch {
    return secureJsonResponse({ documents: [] }, { requestId: auth.requestId });
  }
}

export async function POST(request: NextRequest) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const auth = await requireRole(request, ["B2B_RESELLER", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({
    key: `b2b:doc:${auth.claims.sub}`,
    limit: 12,
    windowMs: 900_000,
  });
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Limite de envio de documentos atingido. Aguarde." },
      { status: 429, requestId: auth.requestId }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return secureJsonResponse(
      { error: "Envie o documento como multipart/form-data." },
      { status: 400, requestId: auth.requestId }
    );
  }

  const fileEntry = formData.get("file");
  const rawDocType = String(formData.get("documentType") ?? "").trim().toUpperCase();
  const referenceNumber = String(formData.get("referenceNumber") ?? "").trim().slice(0, 80) || null;
  const b2bInquiryId = String(formData.get("b2bInquiryId") ?? "").trim() || null;

  if (!(fileEntry instanceof File)) {
    return secureJsonResponse(
      { error: "Selecione o arquivo fiscal (PDF, XML, PNG ou JPG)." },
      { status: 400, requestId: auth.requestId }
    );
  }

  if (!VALID_DOC_TYPES.has(rawDocType as B2BDocumentType)) {
    return secureJsonResponse(
      { error: "Tipo de documento B2B inválido." },
      { status: 422, requestId: auth.requestId }
    );
  }

  const docType = rawDocType as B2BDocumentType;
  const storageSpec = mapB2BDocToStorageSpec(docType);

  try {
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const storedBlob = await storeValidatedPrivateObject({
      buffer,
      purpose: storageSpec.purpose,
      allowedKinds: storageSpec.allowedKinds,
    });

    const createdDoc = await prisma.$transaction(async (tx) => {
      const privateObj = await tx.privateStoredObject.create({
        data: {
          uploadedById: auth.claims.sub,
          purpose: storageSpec.purpose,
          bucketName: storedBlob.bucketName,
          objectKey: storedBlob.objectKey,
          verifiedMimeType: storedBlob.verified.mimeType,
          extension: storedBlob.verified.extension,
          sizeBytes: storedBlob.verified.sizeBytes,
          sha256Hash: storedBlob.verified.sha256Hash,
        },
      });

      return tx.b2BDocument.create({
        data: {
          b2bInquiryId,
          uploadedById: auth.claims.sub,
          documentType: docType,
          storedObjectId: privateObj.id,
          referenceNumber,
          status: "PENDING_REVIEW",
        },
      });
    });

    if (docType === "NFE_PDF" || docType === "NFE_XML") {
      await emitPlatformNotification({
        userId: auth.claims.sub,
        userEmail: auth.claims.email,
        type: "INVOICE_UPLOADED",
        title: `Nota Fiscal B2B recebida (${docType === "NFE_XML" ? "XML" : "PDF"})`,
        body: "Seu arquivo fiscal foi validado e está aguardando conferência da operação Cultivida.",
        actionUrl: "/lojista",
        idempotencyKey: `notif:b2b_invoice:${createdDoc.id}`,
      });
    }

    await recordAuditLog({
      userId: auth.claims.sub,
      action: "B2B_DOCUMENT_UPLOADED",
      severity: "INFO",
      entityType: "B2BDocument",
      entityId: createdDoc.id,
      ipAddress: ip,
      requestId: auth.requestId,
      metadata: {
        documentType: docType,
        mimeType: storedBlob.verified.mimeType,
        sizeBytes: storedBlob.verified.sizeBytes,
      },
    });

    return secureJsonResponse(
      {
        message: "Documento B2B validado e salvo em cofre privado (status: PENDING_REVIEW).",
        document: createdDoc,
      },
      { status: 201, requestId: auth.requestId }
    );
  } catch (err) {
    if (err instanceof UploadSecurityError) {
      return secureJsonResponse(
        { error: err.message, code: err.code },
        { status: 400, requestId: auth.requestId }
      );
    }
    return secureJsonResponse(
      { error: "Erro ao processar documento B2B." },
      { status: 500, requestId: auth.requestId }
    );
  }
}
