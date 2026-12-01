import { redis } from "./redis";
import { HttpError } from "./http";

/** Fixed-window limiter backed by Redis INCR (atomic). Throws 429 when the limit is exceeded. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<void> {
  const k = `rl:${key}`;
  const r = redis();
  const n = await r.incr(k);
  if (n === 1) await r.expire(k, windowSec);
  if (n > limit) throw new HttpError(429, "Too many attempts. Please wait a few minutes and try again.");
}

export async function clearRateLimit(key: string): Promise<void> {
  await redis().del(`rl:${key}`);
}
