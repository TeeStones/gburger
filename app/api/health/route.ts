import { route, json } from "@/lib/http";
import { K, redis, redisEnvNames } from "@/lib/redis";

export const dynamic = "force-dynamic";

// Self-check: shows which Redis variable NAMES exist (never values), whether Redis answers, and whether setup has run.
export const GET = route(async () => {
  const envVarNamesFound = redisEnvNames();
  let redisStatus = "ok";
  let menuSeeded: boolean | null = null;
  try {
    await redis().ping();
    menuSeeded = Boolean(await redis().exists(K.seeded));
  } catch (e) {
    redisStatus = "FAILED: " + (e instanceof Error ? e.message.slice(0, 140) : "unknown");
  }
  return json({ redis: redisStatus, menuSeeded, envVarNamesFound });
});
