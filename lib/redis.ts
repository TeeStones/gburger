import { Redis } from "@upstash/redis";

let client: Redis | null = null;

/**
 * Redis is the ONLY persistent store in this project (Upstash Redis over REST, which works on Vercel).
 * Credentials are read on the server only and are never sent to the browser.
 */
export function redis(): Redis {
  if (client) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    throw new Error("Redis is not configured. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");
  }
  client = new Redis({ url, token });
  return client;
}

/** Upstash auto-parses JSON strings on read, so values may come back as objects or strings. */
export function parse<T>(v: unknown): T | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") {
    try {
      return JSON.parse(v) as T;
    } catch {
      return null;
    }
  }
  return v as T;
}

/** Key map. Everything persistent lives under these keys. */
export const K = {
  settings: "business:settings",
  seeded: "meta:seeded:v1",
  products: "h:products", // hash: id -> JSON
  extras: "h:extras",
  ingredients: "h:ingredients",
  availability: "h:availability", // hash: "product:id" | "extra:id" | "ingredient:id" -> Availability
  accounts: "h:accounts", // hash: id -> JSON
  accountByEmail: "h:accounts:email", // hash: email -> id
  session: (hash: string) => `session:${hash}`,
  order: (id: string) => `order:${id}`,
  orderRev: (id: string) => `order:${id}:rev`,
  orderSeq: "order:seq",
  ordersAll: "orders:all", // zset: score = createdAt
  idem: (k: string) => `idem:${k}`,
  slot: (key: string) => key, // already prefixed "slot:YYYYMMDD:HHMM"
  audit: "audit:log",
  notifStaff: "notifications:staff",
  notifAdmin: "notifications:admin",
  messages: "contact:messages",
} as const;
