export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAtMs: number;
}

interface SlidingBucket {
  timestamps: number[];
}

const buckets = new Map<string, SlidingBucket>();
let lastCleanupMs = 0;

function cleanupStaleBuckets(nowMs: number, maxWindowMs: number): void {
  if (nowMs - lastCleanupMs < 60_000) {
    return;
  }
  lastCleanupMs = nowMs;
  for (const [key, bucket] of buckets.entries()) {
    const active = bucket.timestamps.filter((t) => nowMs - t < maxWindowMs);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

/**
 * Rate limiter Sliding-Window por chave (IP, conta ou combinação de ambos).
 */
export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitResult {
  const nowMs = params.nowMs ?? Date.now();
  cleanupStaleBuckets(nowMs, Math.max(params.windowMs, 900_000));

  const bucket = buckets.get(params.key) ?? { timestamps: [] };
  const windowStart = nowMs - params.windowMs;
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (bucket.timestamps.length >= params.limit) {
    const oldestInWindow = bucket.timestamps[0] ?? nowMs;
    const resetAtMs = oldestInWindow + params.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    buckets.set(params.key, bucket);

    return {
      allowed: false,
      limit: params.limit,
      remaining: 0,
      retryAfterSeconds,
      resetAtMs,
    };
  }

  bucket.timestamps.push(nowMs);
  buckets.set(params.key, bucket);

  return {
    allowed: true,
    limit: params.limit,
    remaining: Math.max(0, params.limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
    resetAtMs: nowMs + params.windowMs,
  };
}

export function resetRateLimiterForTests(): void {
  buckets.clear();
}

/**
 * Extrai IP real do cliente de cabeçalhos de proxy confiáveis com sanitização.
 */
export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first && first.length <= 64) {
      return first;
    }
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64) {
    return realIp;
  }
  return "127.0.0.1";
}
