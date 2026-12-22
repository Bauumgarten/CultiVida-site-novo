import Redis from "ioredis";
import { logger } from "./logger";

let redisClient: Redis | null = null;
let redisDisabledUntilMs = 0;

// Estruturas locais resilientes para fallback quando daemon Redis não está configurado em dev
const memoryCache = new Map<string, { value: string; expiresAtMs: number }>();
const memoryLocks = new Map<string, { ownerToken: string; expiresAtMs: number }>();
const memoryQueues = new Map<string, string[]>();

function getOrInitRedis(): Redis | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url || Date.now() < redisDisabledUntilMs) {
    return null;
  }

  if (!redisClient) {
    redisClient = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1200,
      lazyConnect: true,
      enableOfflineQueue: false,
    });

    redisClient.on("error", (err) => {
      redisDisabledUntilMs = Date.now() + 30_000;
      logger.warn({ reason: err.message }, "Redis indisponível; ativando fallback em memória por 30s");
    });
  }

  return redisClient;
}

export async function pingRedis(): Promise<{
  mode: "redis" | "in-memory-fallback";
  healthy: boolean;
  latencyMs: number;
}> {
  const start = Date.now();
  const client = getOrInitRedis();
  if (!client) {
    return { mode: "in-memory-fallback", healthy: true, latencyMs: Date.now() - start };
  }

  try {
    if (client.status === "wait") {
      await client.connect();
    }
    const pong = await client.ping();
    return {
      mode: "redis",
      healthy: pong === "PONG",
      latencyMs: Date.now() - start,
    };
  } catch {
    redisDisabledUntilMs = Date.now() + 30_000;
    return { mode: "in-memory-fallback", healthy: true, latencyMs: Date.now() - start };
  }
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  const client = getOrInitRedis();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      const raw = await client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      // Fallback para memória
    }
  }

  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return JSON.parse(entry.value) as T;
}

export async function cacheSetJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const serialized = JSON.stringify(value);
  const client = getOrInitRedis();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      await client.set(key, serialized, "EX", ttlSeconds);
      return;
    } catch {
      // Fallback para memória
    }
  }

  memoryCache.set(key, {
    value: serialized,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
  });
}

export async function acquireIdempotencyLock(
  lockKey: string,
  ownerToken: string,
  ttlMs = 60_000
): Promise<boolean> {
  const client = getOrInitRedis();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      const res = await client.set(`lock:${lockKey}`, ownerToken, "PX", ttlMs, "NX");
      return res === "OK";
    } catch {
      // Fallback para memória
    }
  }

  const now = Date.now();
  const existing = memoryLocks.get(lockKey);
  if (existing && existing.expiresAtMs > now) {
    return false;
  }
  memoryLocks.set(lockKey, { ownerToken, expiresAtMs: now + ttlMs });
  return true;
}

export async function releaseIdempotencyLock(
  lockKey: string,
  ownerToken: string
): Promise<void> {
  const client = getOrInitRedis();
  if (client) {
    try {
      const current = await client.get(`lock:${lockKey}`);
      if (current === ownerToken) {
        await client.del(`lock:${lockKey}`);
      }
      return;
    } catch {
      // Fallback
    }
  }

  const existing = memoryLocks.get(lockKey);
  if (existing?.ownerToken === ownerToken) {
    memoryLocks.delete(lockKey);
  }
}

export async function enqueueBackgroundJob(
  queueName: string,
  payload: Record<string, unknown>
): Promise<void> {
  const serialized = JSON.stringify({
    ...payload,
    enqueuedAt: new Date().toISOString(),
  });

  const client = getOrInitRedis();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      await client.lpush(`queue:${queueName}`, serialized);
      return;
    } catch {
      // Fallback
    }
  }

  const list = memoryQueues.get(queueName) ?? [];
  list.unshift(serialized);
  if (list.length > 500) list.length = 500;
  memoryQueues.set(queueName, list);
}
