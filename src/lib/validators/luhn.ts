import { stripNonDigits } from "./cpf-cnpj";

export type SupportedCardBrandId =
  | "visa"
  | "master"
  | "elo"
  | "amex"
  | "diners"
  | "hipercard"
  | "aura"
  | "discover"
  | "unknown";

export type PrismaCardBrandEnum =
  | "VISA"
  | "MASTERCARD"
  | "ELO"
  | "AMEX"
  | "DINERS"
  | "HIPERCARD"
  | "AURA"
  | "DISCOVER"
  | "OTHER";

export interface DetectedCardBrand {
  id: SupportedCardBrandId;
  prismaEnum: PrismaCardBrandEnum;
  label: string;
  cvvLength: 3 | 4;
  maxDigits: 14 | 15 | 16 | 19;
  accentHex: string;
}

const BRANDS: Record<SupportedCardBrandId, DetectedCardBrand> = {
  visa: {
    id: "visa",
    prismaEnum: "VISA",
    label: "Visa",
    cvvLength: 3,
    maxDigits: 16,
    accentHex: "#1A56DB",
  },
  master: {
    id: "master",
    prismaEnum: "MASTERCARD",
    label: "Mastercard",
    cvvLength: 3,
    maxDigits: 16,
    accentHex: "#C2410C",
  },
  elo: {
    id: "elo",
    prismaEnum: "ELO",
    label: "Elo",
    cvvLength: 3,
    maxDigits: 16,
    accentHex: "#B45309",
  },
  amex: {
    id: "amex",
    prismaEnum: "AMEX",
    label: "Amex",
    cvvLength: 4,
    maxDigits: 15,
    accentHex: "#163A52",
  },
  diners: {
    id: "diners",
    prismaEnum: "DINERS",
    label: "Diners Club",
    cvvLength: 3,
    maxDigits: 14,
    accentHex: "#0F4C5C",
  },
  hipercard: {
    id: "hipercard",
    prismaEnum: "HIPERCARD",
    label: "Hipercard",
    cvvLength: 3,
    maxDigits: 16,
    accentHex: "#9E3B24",
  },
  aura: {
    id: "aura",
    prismaEnum: "AURA",
    label: "Aura",
    cvvLength: 3,
    maxDigits: 19,
    accentHex: "#6D28D9",
  },
  discover: {
    id: "discover",
    prismaEnum: "DISCOVER",
    label: "Discover",
    cvvLength: 3,
    maxDigits: 16,
    accentHex: "#C86D25",
  },
  unknown: {
    id: "unknown",
    prismaEnum: "OTHER",
    label: "Cartão",
    cvvLength: 3,
    maxDigits: 16,
    accentHex: "#1F5C38",
  },
};

export const ALL_DISPLAY_CARD_BRANDS = [
  BRANDS.visa,
  BRANDS.master,
  BRANDS.elo,
  BRANDS.amex,
  BRANDS.diners,
  BRANDS.hipercard,
  BRANDS.aura,
  BRANDS.discover,
] as const;

const ELO_PREFIXES = [
  "401178",
  "401179",
  "431274",
  "438935",
  "451416",
  "457393",
  "457631",
  "457632",
  "504175",
  "627780",
  "636297",
  "636368",
  "636369",
  "506699",
  "5067",
  "509",
  "650",
  "6516",
  "6550",
];

/**
 * Detecta todas as 8 bandeiras exigidas pela Cultivida:
 * Visa, Mastercard, Elo, Amex, Diners, Hipercard, Aura e Discover.
 */
export function detectCardBrand(rawInput: string): DetectedCardBrand {
  const digits = stripNonDigits(rawInput);
  if (!digits) return BRANDS.unknown;

  if (digits.startsWith("5078")) {
    return BRANDS.aura;
  }
  if (ELO_PREFIXES.some((prefix) => digits.startsWith(prefix))) {
    return BRANDS.elo;
  }
  if (/^(606282|3841)/.test(digits)) {
    return BRANDS.hipercard;
  }
  if (/^3(0[0-5]|[68]\d)/.test(digits)) {
    return BRANDS.diners;
  }
  if (/^3[47]/.test(digits)) {
    return BRANDS.amex;
  }
  if (/^(6011|65|64[4-9]|622(12[6-9]|1[3-9]\d|[2-8]\d{2}|9[01]\d|92[0-5]))/.test(digits)) {
    return BRANDS.discover;
  }
  if (/^(5[1-5]|2(2[2-9][1-9]|2[3-9]\d|[3-6]\d{2}|7[01]\d|720))/.test(digits)) {
    return BRANDS.master;
  }
  if (/^4/.test(digits)) {
    return BRANDS.visa;
  }
  return BRANDS.unknown;
}

export function mapPaymentMethodCodeToBrandEnum(code: string): PrismaCardBrandEnum {
  const clean = code.trim().toLowerCase();
  if (clean.includes("visa")) return "VISA";
  if (clean.includes("master")) return "MASTERCARD";
  if (clean.includes("elo")) return "ELO";
  if (clean.includes("amex") || clean.includes("american")) return "AMEX";
  if (clean.includes("diners")) return "DINERS";
  if (clean.includes("hiper")) return "HIPERCARD";
  if (clean.includes("aura")) return "AURA";
  if (clean.includes("discover")) return "DISCOVER";
  return "OTHER";
}

export function isValidLuhn(rawInput: string): boolean {
  const digits = stripNonDigits(rawInput);
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }
  if (/^(\d)\1+$/.test(digits)) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

export function isValidCardExpiry(
  expMonth: number,
  expYearInput: number,
  now: Date = new Date()
): boolean {
  if (!Number.isInteger(expMonth) || expMonth < 1 || expMonth > 12) {
    return false;
  }

  const fullYear = expYearInput < 100 ? 2000 + expYearInput : expYearInput;
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  if (fullYear < currentYear || fullYear > currentYear + 25) {
    return false;
  }

  if (fullYear === currentYear && expMonth < currentMonth) {
    return false;
  }

  return true;
}

export function formatCardNumberUI(rawInput: string): string {
  const brand = detectCardBrand(rawInput);
  const digits = stripNonDigits(rawInput).slice(0, brand.maxDigits);

  if (brand.id === "amex") {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)]
      .filter(Boolean)
      .join(" ");
  }
  if (brand.id === "diners") {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 14)]
      .filter(Boolean)
      .join(" ");
  }

  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}
