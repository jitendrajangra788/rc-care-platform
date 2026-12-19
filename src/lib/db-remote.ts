import { randomUUID } from "crypto";
import { Redis } from "@upstash/redis";
import type { DbShape } from "@/lib/types";

const DB_KEY = "rc-care:db";
const LOCK_KEY = "rc-care:db-lock";
const LOCK_TTL_MS = 12_000;

type RemoteClient = {
  get: () => Promise<DbShape | null>;
  set: (db: DbShape) => Promise<void>;
  acquireLock: (token: string) => Promise<boolean>;
  releaseLock: (token: string) => Promise<void>;
};

let client: RemoteClient | null | undefined;

function redisFromEnv(): Redis | null {
  const url =
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.REDIS_URL;
  const token =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.REDIS_TOKEN;
  if (!url || !token) return null;
  // REDIS_URL sometimes is redis:// — Upstash REST needs https REST URL
  if (!url.startsWith("http")) return null;
  return new Redis({ url, token });
}

export function remoteEnvFlags() {
  const url =
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    (process.env.REDIS_URL?.startsWith("http") ? process.env.REDIS_URL : undefined);
  const token =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.REDIS_TOKEN;
  return {
    hasKvUrl: Boolean(process.env.KV_REST_API_URL),
    hasKvToken: Boolean(process.env.KV_REST_API_TOKEN),
    hasUpstashUrl: Boolean(process.env.UPSTASH_REDIS_REST_URL),
    hasUpstashToken: Boolean(process.env.UPSTASH_REDIS_REST_TOKEN),
    hasRedisUrlHttp: Boolean(process.env.REDIS_URL?.startsWith("http")),
    hasRedisToken: Boolean(process.env.REDIS_TOKEN),
    ready: Boolean(url && token && url.startsWith("http")),
  };
}

export function hasRemoteDb(): boolean {
  return remoteEnvFlags().ready;
}

function getClient(): RemoteClient | null {
  if (client !== undefined) return client;
  const redis = redisFromEnv();
  if (!redis) {
    client = null;
    return null;
  }
  client = {
    async get() {
      const raw = await redis.get<DbShape | string>(DB_KEY);
      if (!raw) return null;
      if (typeof raw === "string") {
        return JSON.parse(raw) as DbShape;
      }
      return raw as DbShape;
    },
    async set(db: DbShape) {
      // Store as JSON string for consistent round-trip size/control
      await redis.set(DB_KEY, JSON.stringify(db));
    },
    async acquireLock(token: string) {
      const ok = await redis.set(LOCK_KEY, token, { nx: true, px: LOCK_TTL_MS });
      return ok === "OK";
    },
    async releaseLock(token: string) {
      await redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        [LOCK_KEY],
        [token],
      );
    },
  };
  return client;
}

export async function remoteReadDb(): Promise<DbShape | null> {
  const c = getClient();
  if (!c) return null;
  try {
    return await c.get();
  } catch (err) {
    console.error("[db-remote] read failed", err);
    throw err instanceof Error ? err : new Error("Database read failed");
  }
}

export async function remoteWriteDb(db: DbShape): Promise<boolean> {
  const c = getClient();
  if (!c) return false;
  try {
    await c.set(db);
    return true;
  } catch (err) {
    console.error("[db-remote] write failed", err);
    return false;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function remoteAcquireLock(): Promise<string> {
  const c = getClient();
  if (!c) throw new Error("Database is not configured");
  const token = randomUUID();
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if (await c.acquireLock(token)) return token;
    } catch (err) {
      console.error("[db-remote] lock failed", err);
      throw err instanceof Error ? err : new Error("Database lock failed");
    }
    await sleep(40 + attempt * 8);
  }
  throw new Error("Database is busy. Try again.");
}

export async function remoteReleaseLock(token: string) {
  const c = getClient();
  if (!c) return;
  try {
    await c.releaseLock(token);
  } catch (err) {
    console.error("[db-remote] unlock failed", err);
  }
}

export function remoteStoreLabel(): string {
  if (process.env.KV_REST_API_URL) return "vercel-kv";
  if (process.env.UPSTASH_REDIS_REST_URL) return "upstash";
  if (process.env.REDIS_URL?.startsWith("http")) return "redis-rest";
  return "none";
}
