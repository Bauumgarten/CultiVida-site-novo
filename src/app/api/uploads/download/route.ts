import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getSecurityHeaders } from "@/lib/security/headers";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import {
  readPrivateObjectBuffer,
  verifyShortLivedPresignedUrl,
} from "@/server/storage/private-storage";

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const { searchParams } = request.nextUrl;
  const objectId = searchParams.get("objectId");
  const viewer = searchParams.get("viewer");
  const exp = searchParams.get("exp");
  const sig = searchParams.get("sig");

  // Defesa em profundidade: valida HMAC-SHA256 + expiração E valida cookie da sessão do viewer
  const signatureOk = verifyShortLivedPresignedUrl({
    objectId,
    viewerUserId: viewer,
    exp,
    sig,
  });

  if (!signatureOk || !objectId) {
    return secureJsonResponse(
      { error: "URL pré-assinada inválida ou expirada." },
      { status: 403, requestId }
    );
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub || claims.sub !== viewer) {
    return secureJsonResponse(
      { error: "Sessão não corresponde ao destinatário autorizado desta URL pré-assinada." },
      { status: 403, requestId }
    );
  }

  try {
    const obj = await prisma.privateStoredObject.findUnique({
      where: { id: objectId },
    });

    if (!obj) {
      return secureJsonResponse({ error: "Objeto não encontrado." }, { status: 404, requestId });
    }

    const buffer = await readPrivateObjectBuffer({
      objectKey: obj.objectKey,
      expectedSha256: obj.sha256Hash,
    });

    const downloadFilename = `cultivida-${obj.purpose.toLowerCase()}-${obj.id.slice(-8)}.${obj.extension}`;
    const response = new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        ...getSecurityHeaders(),
        "Content-Type": obj.verifiedMimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": `attachment; filename="${downloadFilename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Request-Id": requestId,
      },
    });

    return response;
  } catch {
    return secureJsonResponse(
      { error: "Falha ao recuperar arquivo do cofre privado." },
      { status: 500, requestId }
    );
  }
}
