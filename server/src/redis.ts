import { Redis } from "ioredis";
import { getConfig } from "./index.js";

const REDIS_URL = getConfig("redisUrl") || process.env.REDIS_URL || "redis://localhost:6379";

// ─── Singleton Redis client ────────────────────────────────────────────────────

let redisInstance: Redis | null = null;

export function getRedis(): Redis {
  if (!redisInstance) {
    redisInstance = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 3,
      retryStrategy(times: number) {
        const delay = Math.min(times * 200, 2000);
        console.warn(`[Redis] Connection attempt ${times}, retrying in ${delay}ms...`);
        return delay;
      },
      lazyConnect: true,
    });

    redisInstance.on("connect", () => console.log("[Redis] Connected"));
    redisInstance.on("error", (err: Error) => console.error("[Redis] Error:", err.message));
    redisInstance.on("close", () => console.warn("[Redis] Connection closed"));
  }
  return redisInstance;
}

// ─── Pub/Sub helpers ───────────────────────────────────────────────────────────

export async function publish(channel: string, message: unknown): Promise<void> {
  const redis = getRedis();
  const payload = typeof message === "string" ? message : JSON.stringify(message);
  await redis.publish(channel, payload);
}

export async function subscribe(
  channel: string,
  handler: (message: string) => void
): Promise<() => void> {
  const redis = getRedis();
  const sub = redis.duplicate();
  await sub.subscribe(channel);
  sub.on("message", (_ch: string, msg: string) => handler(msg));
  return () => {
    sub.unsubscribe(channel);
    sub.quit();
  };
}

// ─── Job queue helpers (simple list-based) ─────────────────────────────────────

export async function enqueue(queue: string, job: unknown): Promise<void> {
  const redis = getRedis();
  const payload = typeof job === "string" ? job : JSON.stringify(job);
  await redis.lpush(queue, payload);
}

export async function dequeue(queue: string): Promise<string | null> {
  const redis = getRedis();
  return redis.rpop(queue);
}

export async function queueLength(queue: string): Promise<number> {
  const redis = getRedis();
  return redis.llen(queue);
}

// ─── Cache helpers ─────────────────────────────────────────────────────────────

export async function cacheGet(key: string): Promise<string | null> {
  const redis = getRedis();
  return redis.get(`cortex:cache:${key}`);
}

export async function cacheSet(key: string, value: string, ttlSeconds = 3600): Promise<void> {
  const redis = getRedis();
  await redis.set(`cortex:cache:${key}`, value, "EX", ttlSeconds);
}

// ─── Shutdown ──────────────────────────────────────────────────────────────────

export async function disconnectRedis(): Promise<void> {
  if (redisInstance) {
    await redisInstance.quit();
    redisInstance = null;
  }
}
