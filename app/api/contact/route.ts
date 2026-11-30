import { z } from "zod";
import { route, json, readJson, clientIp } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { redis, K } from "@/lib/redis";
import { pushNotice } from "@/lib/audit";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  contact: z.string().trim().min(5).max(120),
  message: z.string().trim().min(5).max(1000),
});

export const POST = route(async (req) => {
  await rateLimit(`contact:${clientIp(req)}`, 5, 3600);
  const body = schema.parse(await readJson(req));
  const p = redis().multi();
  p.lpush(K.messages, JSON.stringify({ ...body, at: Date.now() }));
  p.ltrim(K.messages, 0, 499);
  await p.exec();
  await pushNotice(K.notifAdmin, { kind: "system", text: `New contact message from ${body.name}` });
  return json({ ok: true }, 201);
});
