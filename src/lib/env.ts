import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string()
    .min(10)
    .default("postgresql://cultivida:cultivida_dev_pwd_change_me@localhost:5432/cultivida_db?schema=public"),
  REDIS_URL: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().default("https://cultividabr.com.br"),
  JWT_AUDIENCE: z.string().default("cultividabr-web"),
  TOTP_ENCRYPTION_KEY_HEX: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "TOTP_ENCRYPTION_KEY_HEX deve ter 64 caracteres hexadecimais (32 bytes)"),
  PRIVATE_STORAGE_SIGNING_SECRET: z.string().min(32),
  PRIVATE_STORAGE_BUCKET: z.string().default("cultivida-private-vault"),
  PRIVATE_STORAGE_S3_ENDPOINT: z.string().url().optional(),
  PAYMENT_GATEWAY_PROVIDER: z.enum(["MERCADOPAGO", "STRIPE", "PAGARME"]).default("MERCADOPAGO"),
  MP_ACCESS_TOKEN: z.string().min(10),
  MP_WEBHOOK_SECRET: z.string().min(16),
  MP_NOTIFICATION_URL: z.string().url().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  PAGARME_SECRET_KEY: z.string().optional(),
  PAGARME_WEBHOOK_SECRET: z.string().optional(),
  WHATSAPP_CLOUD_API_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  VIACEP_BASE_URL: z.string().url().default("https://viacep.com.br/ws"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_CHECKOUT_MAX: z.coerce.number().int().positive().default(15),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_MP_PUBLIC_KEY: z
    .string()
    .min(8)
    .default("TEST-00000000-0000-0000-0000-000000000000"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const isProdRuntime =
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build";

  const raw = {
    NODE_ENV: process.env.NODE_ENV ?? "development",
    DATABASE_URL:
      process.env.DATABASE_URL ??
      (isProdRuntime
        ? undefined
        : "postgresql://cultivida:cultivida_dev_pwd_change_me@localhost:5432/cultivida_db?schema=public"),
    REDIS_URL: process.env.REDIS_URL || undefined,
    JWT_ACCESS_SECRET:
      process.env.JWT_ACCESS_SECRET ??
      (isProdRuntime
        ? undefined
        : "dev_only_cultivida_jwt_access_secret_min_32_chars_safe_fallback"),
    JWT_REFRESH_SECRET:
      process.env.JWT_REFRESH_SECRET ??
      (isProdRuntime
        ? undefined
        : "dev_only_cultivida_jwt_refresh_secret_min_32_chars_safe_fallback"),
    JWT_ISSUER: process.env.JWT_ISSUER ?? "https://cultividabr.com.br",
    JWT_AUDIENCE: process.env.JWT_AUDIENCE ?? "cultividabr-web",
    TOTP_ENCRYPTION_KEY_HEX:
      process.env.TOTP_ENCRYPTION_KEY_HEX ??
      (isProdRuntime
        ? undefined
        : "4f8a2c91e7b305d61a94c8e27f3b60d19e5c4a8271b0f3e6d8a2c5b7e90134f2"),
    PRIVATE_STORAGE_SIGNING_SECRET:
      process.env.PRIVATE_STORAGE_SIGNING_SECRET ??
      (isProdRuntime
        ? undefined
        : "dev_only_cultivida_private_storage_presign_hmac_secret_2026_rs"),
    PRIVATE_STORAGE_BUCKET:
      process.env.PRIVATE_STORAGE_BUCKET ?? "cultivida-private-vault",
    PRIVATE_STORAGE_S3_ENDPOINT: process.env.PRIVATE_STORAGE_S3_ENDPOINT || undefined,
    PAYMENT_GATEWAY_PROVIDER:
      (process.env.PAYMENT_GATEWAY_PROVIDER as "MERCADOPAGO" | "STRIPE" | "PAGARME" | undefined) ??
      "MERCADOPAGO",
    MP_ACCESS_TOKEN:
      process.env.MP_ACCESS_TOKEN ??
      (isProdRuntime ? undefined : "TEST-0000000000000000-000000-cultivida-dev-token"),
    MP_WEBHOOK_SECRET:
      process.env.MP_WEBHOOK_SECRET ??
      (isProdRuntime ? undefined : "dev_only_mp_webhook_hmac_secret_cultivida"),
    MP_NOTIFICATION_URL: process.env.MP_NOTIFICATION_URL || undefined,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || undefined,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || undefined,
    PAGARME_SECRET_KEY: process.env.PAGARME_SECRET_KEY || undefined,
    PAGARME_WEBHOOK_SECRET: process.env.PAGARME_WEBHOOK_SECRET || undefined,
    WHATSAPP_CLOUD_API_TOKEN: process.env.WHATSAPP_CLOUD_API_TOKEN || undefined,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || undefined,
    VIACEP_BASE_URL: process.env.VIACEP_BASE_URL ?? "https://viacep.com.br/ws",
    RATE_LIMIT_WINDOW_MS: process.env.RATE_LIMIT_WINDOW_MS ?? "900000",
    RATE_LIMIT_AUTH_MAX: process.env.RATE_LIMIT_AUTH_MAX ?? "10",
    RATE_LIMIT_CHECKOUT_MAX: process.env.RATE_LIMIT_CHECKOUT_MAX ?? "15",
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    NEXT_PUBLIC_MP_PUBLIC_KEY:
      process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? "TEST-00000000-0000-0000-0000-000000000000",
  };

  const parsed = serverEnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`[Cultivida Env Error] Variáveis de ambiente inválidas: ${issues}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
