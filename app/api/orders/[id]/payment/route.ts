import { z } from "zod";
import { route, json, readJson, clientIp } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { claimPayment, publicOrder } from "@/lib/orders";

const schema = z.object({ token: z.string().min(16).max(64), senderName: z.string().trim().max(80).optional() });

// Customer taps "I've sent the transfer". This does NOT mark the order paid — staff verify on Moniepoint.
export const POST = route<{ id: string }>(async (req, { params }) => {
  await rateLimit(`claim:${clientIp(req)}`, 20, 3600);
  const { token, senderName } = schema.parse(await readJson(req));
  const order = await claimPayment(params.id.toUpperCase(), token, senderName);
  return json({ order: publicOrder(order) });
});
