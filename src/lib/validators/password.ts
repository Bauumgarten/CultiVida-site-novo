export interface PasswordStrengthReport {
  score: 0 | 1 | 2 | 3 | 4 | 5;
  label: "Muito fraca" | "Fraca" | "Razoável" | "Forte" | "Excelente";
  isCompliant: boolean;
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
    noCommonPatterns: boolean;
  };
}

const WEAK_SUBSTRINGS = [
  "123456",
  "abcdef",
  "qwerty",
  "senha123",
  "password",
  "cultivida123",
];

/**
 * Avalia força e conformidade de senha segundo política OWASP ASVS + requisitos CultiVida:
 * Mínimo 10 caracteres, letra maiúscula, letra minúscula, número, símbolo e ausência de sequências triviais.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthReport {
  const checks = {
    minLength: password.length >= 10 && password.length <= 128,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-z0-9\s]/.test(password),
    noCommonPatterns:
      password.length > 0 &&
      !WEAK_SUBSTRINGS.some((sub) => password.toLowerCase().includes(sub)) &&
      !/(.)\1{3,}/.test(password),
  };

  let rawPoints = 0;
  if (checks.minLength) rawPoints++;
  if (checks.hasUppercase && checks.hasLowercase) rawPoints++;
  if (checks.hasNumber) rawPoints++;
  if (checks.hasSymbol) rawPoints++;
  if (password.length >= 14 && checks.noCommonPatterns) rawPoints++;

  const isCompliant =
    checks.minLength &&
    checks.hasUppercase &&
    checks.hasLowercase &&
    checks.hasNumber &&
    checks.hasSymbol &&
    checks.noCommonPatterns;

  const score = Math.min(5, Math.max(0, isCompliant ? Math.max(4, rawPoints) : Math.min(3, rawPoints))) as PasswordStrengthReport["score"];

  const labels: Record<PasswordStrengthReport["score"], PasswordStrengthReport["label"]> = {
    0: "Muito fraca",
    1: "Muito fraca",
    2: "Fraca",
    3: "Razoável",
    4: "Forte",
    5: "Excelente",
  };

  return {
    score,
    label: labels[score],
    isCompliant,
    checks,
  };
}
