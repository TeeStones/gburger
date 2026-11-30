import { route, json } from "@/lib/http";
import { can, requireAccount, safe } from "@/lib/auth";
import { listOrders } from "@/lib/orders";
import { recentNotices } from "@/lib/audit";
import { K } from "@/lib/redis";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Polled by the staff board every few seconds. Orders live in Redis, so they appear here whether or not the customer's browser is still open.
export const GET = route(async () => {
  const me = await requireAccount("staff");
  const canView = can(me, "orders.view");
  let orders = canView ? await listOrders(300) : [];
  // Kitchen staff (no confirm permission) only see orders the manager has already confirmed.
  if (canView && !can(me, "orders.confirm")) orders = orders.filter((o) => o.status !== "pending_confirmation" && o.status !== "rejected");
  const [notices, settings] = await Promise.all([canView ? recentNotices(K.notifStaff, 20) : [], getSettings()]);
  return json({
    me: safe(me),
    orders,
    notices,
    settings: { name: settings.name, orderPhone: settings.orderPhone, whatsappNumber: settings.whatsappNumber, acceptingOrders: settings.acceptingOrders },
    serverTime: Date.now(),
  });
});
