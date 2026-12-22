import { isValidLuhn } from "@/lib/validators/luhn";

export class PciSecurityViolationError extends Error {
  public readonly violationField: string;

  constructor(field: string, reason: string) {
    super(`Violação PCI-DSS bloqueada (${field}): ${reason}`);
    this.name = "PciSecurityViolationError";
    this.violationField = field;
  }
}

const FORBIDDEN_CARD_KEYS = new Set([
  "pan",
  "cardnumber",
  "card_number",
  "numerocartao",
  "numero_cartao",
  "cvv",
  "cvc",
  "cvv2",
  "cid",
  "securitycode",
  "security_code",
  "codigoseguranca",
  "track1",
  "track2",
  "pinblock",
]);

/**
 * Guardrail PCI-DSS obrigatório para rotas de carteira e checkout.
 * Bloqueia imediatamente qualquer payload que tente enviar número completo do cartão (PAN)
 * ou código de segurança (CVV/CVC) ao backend da CultiVida.
 */
export function assertNoRawCardData(payload: unknown, currentPath = "body"): void {
  if (payload === null || payload === undefined) {
    return;
  }

  if (typeof payload === "string") {
    const candidates = payload.match(/(?:\d[\s-]*){13,19}/g);
    if (candidates) {
      for (const candidate of candidates) {
        const digitsOnly = candidate.replace(/\D+/g, "");
        if (digitsOnly.length >= 13 && digitsOnly.length <= 19 && isValidLuhn(digitsOnly)) {
          throw new PciSecurityViolationError(
            currentPath,
            "Número completo de cartão (PAN) detectado no payload. Use exclusivamente tokenização Mercado Pago no cliente."
          );
        }
      }
    }
    return;
  }

  if (Array.isArray(payload)) {
    payload.forEach((item, index) => {
      assertNoRawCardData(item, `${currentPath}[${index}]`);
    });
    return;
  }

  if (typeof payload === "object") {
    for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
      const normalizedKey = key.toLowerCase().replace(/[^a-z0-9_]/g, "");
      if (FORBIDDEN_CARD_KEYS.has(normalizedKey)) {
        throw new PciSecurityViolationError(
          `${currentPath}.${key}`,
          `Campo sensível de cartão proibido no servidor (${key}).`
        );
      }
      assertNoRawCardData(value, `${currentPath}.${key}`);
    }
  }
}
