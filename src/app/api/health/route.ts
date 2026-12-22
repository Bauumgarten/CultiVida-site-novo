import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { resolveRequestId, secureJsonResponse } from "@/lib/security/session";
import { pingRedis } from "@/server/infra/redis";

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const env = getServerEnv();

  let dbHealthy = false;
  let dbLatencyMs = 0;
  const dbStart = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
    dbLatencyMs = Date.now() - dbStart;
  } catch {
    dbHealthy = false;
    dbLatencyMs = Date.now() - dbStart;
  }

  const redisStatus = await pingRedis();

  return secureJsonResponse(
    {
      status: dbHealthy ? "healthy" : "degraded",
      service: "cultivida-produtos-naturais",
      location: "Garibaldi/RS",
      requestId,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: {
        postgresql: {
          healthy: dbHealthy,
          latencyMs: dbLatencyMs,
        },
        redis: redisStatus,
        paymentGateway: {
          provider: env.PAYMENT_GATEWAY_PROVIDER,
          configured: Boolean(env.MP_ACCESS_TOKEN),
        },
        privateObjectStorage: {
          bucket: env.PRIVATE_STORAGE_BUCKET,
          isolatedFromPublic: true,
        },
      },
    },
    { status: dbHealthy ? 200 : 207, requestId }
  );
}
