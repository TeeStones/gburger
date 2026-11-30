import { route, json } from "@/lib/http";
import { requireAccount } from "@/lib/auth";
import { listOrders } from "@/lib/orders";
import { recentNotices } from "@/lib/audit";
import { K } from "@/lib/redis";
import { lagosParts } from "@/lib/time";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireAccount("admin");
  const orders = await listOrders(500);
  const today = lagosParts(new Date());
  const isToday = (ms: number) => {
    const p = lagosParts(new Date(ms));
    return p.y === today.y && p.m === today.m && p.d === today.d;
  };
  const weekAgo = Date.now() - 7 * 86400000;
  // "Sales" only counts orders whose payment staff have verified and that were not cancelled/rejected.
  const sold = (o: (typeof orders)[number]) => o.payment.status === "confirmed" && !["rejected", "cancelled"].includes(o.status);
  const sum = (xs: typeof orders) => xs.reduce((s, o) => s + o.total, 0);

  const byStatus: Record<string, number> = {};
  for (const o of orders) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;

  const items = new Map<string, number>();
  for (const o of orders.filter(sold)) for (const l of o.lines) items.set(l.name, (items.get(l.name) ?? 0) + l.qty);

  return json({
    today: { orders: orders.filter((o) => isToday(o.createdAt)).length, sales: sum(orders.filter((o) => isToday(o.createdAt) && sold(o))) },
    week: { orders: orders.filter((o) => o.createdAt >= weekAgo).length, sales: sum(orders.filter((o) => o.createdAt >= weekAgo && sold(o))) },
    byStatus,
    refundsDue: orders.filter((o) => o.payment.status === "refund_due").map((o) => ({ id: o.id, total: o.total, name: o.customer.name, phone: o.customer.phone })),
    awaitingPayment: orders.filter((o) => ["awaiting_payment", "proof_submitted"].includes(o.payment.status) && !["rejected", "cancelled", "completed"].includes(o.status)).length,
    topItems: [...items.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, qty]) => ({ name, qty })),
    notices: await recentNotices(K.notifAdmin, 25),
  });
});
