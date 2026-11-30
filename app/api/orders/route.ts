import { route, json, HttpError } from "@/lib/http";
import { getOrder, publicOrder } from "@/lib/orders";
import { timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const order = await getOrder(params.id.toUpperCase());
  const a = Buffer.from(token);
  const b = Buffer.from(order?.trackToken ?? "x".repeat(32));
  // Same error for "no such order" and "wrong token" so order numbers can't be probed.
  if (!order || a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(404, "Order not found");
  return json({ order: publicOrder(order) });
});
