import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  getRequestSessionClaims,
  secureJsonResponse,
} from "@/lib/security/session";
import { formatPhoneBR, maskDocumentForDisplay } from "@/lib/validators/cpf-cnpj";

export async function GET(request: NextRequest) {
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ authenticated: false, user: null });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        fullName: true,
        email: true,
        documentType: true,
        documentNumber: true,
        phone: true,
        birthDate: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        totpEnabled: true,
        marketingOptIn: true,
        createdAt: true,
      },
    });

    if (!user || user.status === "SUSPENDED") {
      return secureJsonResponse({ authenticated: false, user: null });
    }

    return secureJsonResponse({
      authenticated: true,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        documentType: user.documentType,
        maskedDocument: maskDocumentForDisplay(user.documentNumber),
        phone: formatPhoneBR(user.phone),
        birthDate: user.birthDate.toISOString().slice(0, 10),
        role: user.role,
        status: user.status,
        emailVerified: Boolean(user.emailVerifiedAt),
        totpEnabled: user.totpEnabled,
        marketingOptIn: user.marketingOptIn,
        memberSince: user.createdAt.toISOString(),
      },
    });
  } catch {
    return secureJsonResponse({
      authenticated: true,
      user: {
        id: claims.sub,
        fullName: claims.name,
        email: claims.email,
        documentType: "CPF",
        maskedDocument: "***.***.***-**",
        phone: "",
        birthDate: "",
        role: claims.role,
        status: "ACTIVE",
        emailVerified: false,
        totpEnabled: claims.totpEnabled,
        marketingOptIn: false,
        memberSince: new Date().toISOString(),
      },
    });
  }
}
