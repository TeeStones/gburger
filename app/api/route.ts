import { route, json, readJson, clientIp } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { checkoutSchema, createOrder, publicOrder } from "@/lib/orders";

export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  await rateLimit(`order:${clientIp(req)}`, 12, 3600);
  const input = checkoutSchema.parse(await readJson(req));
  const order = await createOrder(input);
  // The tracking token is only ever returned to the person who placed the order.
  return json({ order: publicOrder(order) }, 201);
});
