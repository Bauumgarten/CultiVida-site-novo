import pino from "pino";

/**
 * Logger estruturado JSON com Pino e mascaramento automático de PII e dados PCI-DSS.
 */
export const logger = pino({
  level: process.env.NODE_ENV === "test" ? "silent" : process.env.LOG_LEVEL ?? "info",
  base: {
    service: "cultivida-platform",
    env: process.env.NODE_ENV ?? "development",
  },
  redact: {
    paths: [
      "password",
      "*.password",
      "currentPassword",
      "newPassword",
      "passwordHash",
      "token",
      "*.token",
      "cardToken",
      "*.cardToken",
      "accessToken",
      "refreshToken",
      "cvv",
      "*.cvv",
      "cvc",
      "securityCode",
      "pan",
      "*.pan",
      "cardNumber",
      "*.cardNumber",
      "cpf",
      "cnpj",
      "documentNumber",
      "headers.authorization",
      "headers.cookie",
    ],
    censor: "[REDACTED]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function createRequestLogger(requestId: string, context?: Record<string, unknown>) {
  return logger.child({
    requestId,
    ...context,
  });
}
