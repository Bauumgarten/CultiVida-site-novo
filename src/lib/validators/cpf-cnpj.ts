export type TaxDocumentKind = "CPF" | "CNPJ";

/**
 * Remove qualquer caractere não numérico.
 */
export function stripNonDigits(value: string): string {
  return value.replace(/\D+/g, "");
}

/**
 * Validação algorítmica real de CPF (Módulo 11 — Receita Federal)
 * Rejeita comprimentos inválidos e sequências repetidas (ex: 111.111.111-11).
 */
export function isValidCPF(input: string): boolean {
  const cpf = stripNonDigits(input);
  if (cpf.length !== 11) {
    return false;
  }

  if (/^(\d)\1{10}$/.test(cpf)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(cpf[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(cpf[9])) {
    return false;
  }

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(cpf[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;

  return remainder === Number(cpf[10]);
}

/**
 * Validação algorítmica real de CNPJ (Módulo 11 — pesos 5..2 / 6..2).
 */
export function isValidCNPJ(input: string): boolean {
  const cnpj = stripNonDigits(input);
  if (cnpj.length !== 14) {
    return false;
  }

  if (/^(\d)\1{13}$/.test(cnpj)) {
    return false;
  }

  const calcDigit = (base: string, weights: readonly number[]): number => {
    let total = 0;
    for (let i = 0; i < weights.length; i++) {
      total += Number(base[i]) * (weights[i] ?? 0);
    }
    const mod = total % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const weightsFirst = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
  const weightsSecond = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

  const d1 = calcDigit(cnpj.slice(0, 12), weightsFirst);
  if (d1 !== Number(cnpj[12])) {
    return false;
  }

  const d2 = calcDigit(cnpj.slice(0, 13), weightsSecond);
  return d2 === Number(cnpj[13]);
}

/**
 * Valida CPF ou CNPJ automaticamente e retorna tipo e dígitos normalizados.
 */
export function parseAndValidateDocument(input: string): {
  valid: boolean;
  type: TaxDocumentKind | null;
  digits: string;
} {
  const digits = stripNonDigits(input);
  if (digits.length === 11 && isValidCPF(digits)) {
    return { valid: true, type: "CPF", digits };
  }
  if (digits.length === 14 && isValidCNPJ(digits)) {
    return { valid: true, type: "CNPJ", digits };
  }
  return { valid: false, type: null, digits };
}

/**
 * Aplica máscara progressiva de CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00).
 */
export function formatCpfOrCnpj(input: string): string {
  const d = stripNonDigits(input).slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/**
 * Mascaramento LGPD para exibição em tela e logs (ex: ***.456.789-**).
 */
export function maskDocumentForDisplay(digitsInput: string): string {
  const d = stripNonDigits(digitsInput);
  if (d.length === 11) {
    return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  }
  if (d.length === 14) {
    return `**.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-**`;
  }
  return "***";
}

/**
 * Máscara brasileira de telefone móvel/fixo: (11) 99999-9999.
 */
export function formatPhoneBR(input: string): string {
  const d = stripNonDigits(input).slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/**
 * Máscara de CEP: 00000-000.
 */
export function formatCep(input: string): string {
  const d = stripNonDigits(input).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

/**
 * Verifica se a data de nascimento é válida e corresponde a titular com >= 18 anos.
 */
export function isAdultBirthDate(isoDate: string, referenceDate: Date = new Date()): boolean {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  const minYear = referenceDate.getUTCFullYear() - 120;
  if (parsed.getUTCFullYear() < minYear) {
    return false;
  }

  let age = referenceDate.getUTCFullYear() - parsed.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - parsed.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < parsed.getUTCDate())
  ) {
    age--;
  }
  return age >= 18;
}
