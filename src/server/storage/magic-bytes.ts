import crypto from "node:crypto";

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export type VerifiedUploadKind = "PDF" | "PNG" | "JPEG" | "XML_NFE";

export interface VerifiedFilePayload {
  kind: VerifiedUploadKind;
  mimeType: "application/pdf" | "image/png" | "image/jpeg" | "application/xml";
  extension: "pdf" | "png" | "jpg" | "xml";
  sizeBytes: number;
  sha256Hash: string;
}

export class UploadSecurityError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "UploadSecurityError";
    this.code = code;
  }
}

function startsWithBytes(buf: Buffer, expected: readonly number[]): boolean {
  if (buf.length < expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (buf[i] !== expected[i]) return false;
  }
  return true;
}

/**
 * Validador binário por Magic Bytes + Anti-XXE / Anti-XSS para uploads privados.
 * Jamais confia em `file.type` ou extensão enviada pelo navegador.
 */
export function inspectAndValidateUploadBuffer(params: {
  buffer: Buffer;
  allowedKinds: readonly VerifiedUploadKind[];
  maxBytes?: number;
}): VerifiedFilePayload {
  const maxBytes = params.maxBytes ?? MAX_UPLOAD_SIZE_BYTES;
  const { buffer, allowedKinds } = params;

  if (!buffer || buffer.length === 0) {
    throw new UploadSecurityError("EMPTY_FILE", "O arquivo enviado está vazio.");
  }

  if (buffer.length > maxBytes) {
    throw new UploadSecurityError(
      "FILE_TOO_LARGE",
      `O arquivo excede o tamanho máximo permitido de ${Math.round(maxBytes / (1024 * 1024))} MB.`
    );
  }

  const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");

  // 1. PDF: %PDF- (0x25 0x50 0x44 0x46 0x2D)
  if (startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    if (!allowedKinds.includes("PDF")) {
      throw new UploadSecurityError("FORBIDDEN_TYPE", "Arquivos PDF não são aceitos neste campo.");
    }
    const asciiSample = buffer.subarray(0, Math.min(buffer.length, 65_536)).toString("latin1");
    if (/\/JavaScript\b|\/JS\b|\/Launch\b/i.test(asciiSample)) {
      throw new UploadSecurityError(
        "MALICIOUS_PDF_SCRIPT",
        "PDF bloqueado por conter ações ativas/scripts embutidos."
      );
    }
    return {
      kind: "PDF",
      mimeType: "application/pdf",
      extension: "pdf",
      sizeBytes: buffer.length,
      sha256Hash,
    };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    if (!allowedKinds.includes("PNG")) {
      throw new UploadSecurityError("FORBIDDEN_TYPE", "Imagens PNG não são aceitas neste campo.");
    }
    return {
      kind: "PNG",
      mimeType: "image/png",
      extension: "png",
      sizeBytes: buffer.length,
      sha256Hash,
    };
  }

  // 3. JPEG: FF D8 FF
  if (startsWithBytes(buffer, [0xff, 0xd8, 0xff])) {
    if (!allowedKinds.includes("JPEG")) {
      throw new UploadSecurityError("FORBIDDEN_TYPE", "Imagens JPG não são aceitas neste campo.");
    }
    return {
      kind: "JPEG",
      mimeType: "image/jpeg",
      extension: "jpg",
      sizeBytes: buffer.length,
      sha256Hash,
    };
  }

  // 4. XML NFe (exclusivo para documentos fiscais B2B — com blindagem estrita contra XXE e SVG/HTML)
  const textHead = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("utf8").trimStart();
  const normalizedHead = textHead.replace(/^\uFEFF/, ""); // remove BOM UTF-8 se presente

  if (
    normalizedHead.startsWith("<?xml") ||
    normalizedHead.startsWith("<nfeProc") ||
    normalizedHead.startsWith("<NFe")
  ) {
    if (!allowedKinds.includes("XML_NFE")) {
      throw new UploadSecurityError(
        "FORBIDDEN_TYPE",
        "Arquivos XML são aceitos exclusivamente para Nota Fiscal Eletrônica (NFe B2B)."
      );
    }

    const fullXml = buffer.toString("utf8");
    if (/<!DOCTYPE\b|<!ENTITY\b|<script\b|<svg\b|<html\b/i.test(fullXml)) {
      throw new UploadSecurityError(
        "XXE_OR_XSS_BLOCKED",
        "XML bloqueado por conter declarações DTD/ENTITY proibidas (proteção Anti-XXE)."
      );
    }

    if (!/<NFe\b|<nfeProc\b|<infNFe\b/.test(fullXml)) {
      throw new UploadSecurityError(
        "INVALID_NFE_SCHEMA",
        "O arquivo XML não possui estrutura válida de Nota Fiscal Eletrônica (NFe)."
      );
    }

    return {
      kind: "XML_NFE",
      mimeType: "application/xml",
      extension: "xml",
      sizeBytes: buffer.length,
      sha256Hash,
    };
  }

  throw new UploadSecurityError(
    "UNSUPPORTED_MAGIC_BYTES",
    "Formato de arquivo inválido ou não suportado pela verificação de assinatura binária (magic bytes)."
  );
}
