import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { secureJsonResponse } from "@/lib/security/session";
import { requireRole } from "@/server/security/rbac";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["OPERATOR", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const [orders, b2bDocuments, b2bInquiries] = await Promise.all([
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 40,
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, role: true } },
          items: true,
          paymentProofs: {
            orderBy: { createdAt: "desc" },
            include: {
              storedObject: {
                select: { id: true, verifiedMimeType: true, extension: true, sizeBytes: true },
              },
            },
          },
          addressChangeRequests: {
            where: { status: "PENDING_REVIEW" },
            orderBy: { createdAt: "desc" },
          },
          timelineEvents: {
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.b2BDocument.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 30,
        include: {
          uploadedBy: { select: { fullName: true, email: true } },
          storedObject: {
            select: { id: true, verifiedMimeType: true, extension: true, sizeBytes: true },
          },
        },
      }),
      prisma.b2BInquiry.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return secureJsonResponse(
      { orders, b2bDocuments, b2bInquiries },
      { requestId: auth.requestId }
    );
  } catch {
    return secureJsonResponse(
      { error: "Erro ao carregar painel operacional." },
      { status: 500, requestId: auth.requestId }
    );
  }
}
