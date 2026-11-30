import { route, json } from "@/lib/http";
import { requireAccount } from "@/lib/auth";
import { recentAudit } from "@/lib/audit";
import { redis, parse, K } from "@/lib/redis";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  await requireAccount("admin");
  if (req.nextUrl.searchParams.get("kind") === "messages") {
    const raw = (await redis().lrange(K.messages, 0, 99)) as unknown[];
    return json({ messages: raw.map((r) => parse<{ name: string; contact: string; message: string; at: number }>(r)).filter(Boolean) });
  }
  return json({ entries: await recentAudit(200) });
});
