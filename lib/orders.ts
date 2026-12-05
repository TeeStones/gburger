import { randomBytes } from "node:crypto";
import { z } from "zod";
import { redis, parse, K } from "./redis";
import { HttpError } from "./http";
import { getSettings } from "./settings";
import { buildMenuView, getCatalog } from "./menu";
import { generateSlots } from "./time";
import { naira, normalizePhone } from "./format";
import { pushNotice } from "./audit";
import { emailCustomerStatus, emailStaffNewOrder } from "./notify";
import type { Account, Order, OrderLine, OrderStatus, PaymentStatus } from "./types";
import { can } from "./auth";

// ---------------------------------------------------------------------------
// Checkout validation
// ---------------------------------------------------------------------------
export const checkoutSchema = z.object({
  idempotencyKey: z.string().min(16).max(80),
  customer: z.object({
    name: z.string().trim().min(2, "Please enter your name").max(80),
    phone: z.string().trim().min(1, "Please enter your phone number"),
    email: z.string().trim().email("Enter a valid email").max(120).optional().or(z.literal("")),
  }),
  slotIso: z.string().min(10),
  instructions: z.string().trim().max(300).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().max(60),
        qty: z.number().int().min(1).max(20),
        removed: z.array(z.string().max(60)).max(12).default([]),
        choiceId: z.string().max(60).optional(),
        extras: z.array(z.object({ id: z.string().max(60), qty: z.number().int().min(1).max(5) })).max(6).default([]),
        note: z.string().trim().max(200).optional(),
      }),
    )
    .min(1, "Your cart is empty")
    .max(25),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

const newToken = () => randomBytes(16).toString("hex");

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------
export async function getOrder(id: string): Promise<Order | null> {
  return parse<Order>(await redis().get(K.order(id)));
}

export async function listOrders(limit = 300): Promise<Order[]> {
  const r = redis();
  const ids = (await r.zrange(K.ordersAll, 0, limit - 1, { rev: true })) as string[];
  if (!ids.length) return [];
  const raw = (await r.mget(...ids.map((id) => K.order(String(id))))) as unknown[];
  return raw.map((v) => parse<Order>(v)).filter((o): o is Order => o !== null);
}

/** What a customer may see: no internal staff notes. */
export function publicOrder(o: Order) {
  const { staffNotes: _n, history, ...rest } = o;
  void _n;
  return { ...rest, history: history.filter((h) => h.type !== "note") };
}

// ---------------------------------------------------------------------------
// Create (server-side pricing + availability re-check + atomic slot capacity + idempotency)
// ---------------------------------------------------------------------------
export async function createOrder(raw: CheckoutInput): Promise<Order> {
  const input = checkoutSchema.parse(raw);
  const r = redis();
  const settings = await getSettings();
  if (!settings.acceptingOrders) throw new HttpError(409, "We are not taking online orders right now.");

  const phone = normalizePhone(input.customer.phone);
  if (!phone) throw new HttpError(400, "Enter a valid Nigerian mobile number, e.g. 0803 123 4567");

  // Idempotency: a double-click or network retry returns the same order instead of creating a second one.
  const idemKey = K.idem(input.idempotencyKey);
  const claimed = await r.set(idemKey, "pending", { nx: true, ex: 86400 });
  if (!claimed) {
    for (let i = 0; i < 6; i++) {
      const v = await r.get<string>(idemKey);
      if (v && v !== "pending") {
        const existing = await getOrder(String(v));
        if (existing) return existing;
      }
      await new Promise((res) => setTimeout(res, 300));
    }
    throw new HttpError(409, "Your order is still being processed. Please check your order link in a moment.");
  }

  let slotKey: string | null = null;
  try {
    // 1. Pickup slot must be one we are currently offering.
    const slot = generateSlots(settings).find((s) => s.iso === input.slotIso);
    if (!slot) throw new HttpError(409, "That pickup time is no longer available. Please choose another.");

    // 2. Re-validate every line against live availability and live prices.
    const cat = await getCatalog();
    const view = buildMenuView(cat);
    const lines: OrderLine[] = [];
    for (const it of input.items) {
      const p = view.products.find((x) => x.id === it.productId);
      if (!p || p.price === null) throw new HttpError(409, "An item in your cart is no longer on the menu.");
      if (!p.available) throw new HttpError(409, `${p.name} is not available right now (${p.reason}). Please remove it.`);
      let choiceName: string | undefined;
      if (p.choice) {
        const o = p.choice.options.find((x) => x.id === it.choiceId);
        if (!o) throw new HttpError(409, `${p.name}: please choose a ${p.choice.label.toLowerCase()}.`);
        if (!o.available) throw new HttpError(409, `${o.name} is not available right now. Please choose another ${p.choice.label.toLowerCase()}.`);
        choiceName = o.name;
      }
      const removedNames: string[] = [];
      for (const rid of it.removed) {
        const opt = p.removable.find((x) => x.id === rid);
        if (!opt) throw new HttpError(409, `${p.name}: that ingredient can't be removed or is already unavailable.`);
        removedNames.push(opt.name);
      }
      const extraLines: OrderLine["extras"] = [];
      for (const ex of it.extras) {
        if (p.category !== "burgers") throw new HttpError(409, "Extras can only be added to burgers.");
        const e = view.extras.find((x) => x.id === ex.id);
        if (!e) throw new HttpError(409, "An extra in your cart is no longer available.");
        if (!e.available) throw new HttpError(409, `${e.name} is not available right now. Please remove it.`);
        extraLines.push({ id: e.id, name: e.name, price: e.price, qty: ex.qty });
      }
      const perUnit = p.price + extraLines.reduce((s, e) => s + e.price * e.qty, 0);
      lines.push({
        productId: p.id,
        name: p.name,
        qty: it.qty,
        unitPrice: p.price,
        removed: removedNames,
        extras: extraLines,
        note: it.note || undefined,
        choice: choiceName,
        lineTotal: perUnit * it.qty,
      });
    }
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);

    // 3. Reserve pickup capacity atomically (INCR is atomic: concurrent orders can never exceed the cap).
    const used = await r.incr(K.slot(slot.key));
    slotKey = slot.key;
    if (used === 1) await r.expire(K.slot(slot.key), 172800);
    if (used > settings.maxOrdersPerSlot) {
      throw new HttpError(409, "That pickup time just filled up. Please choose another.");
    }

    // 4. Persist.
    const seq = await r.incr(K.orderSeq);
    const id = `GB-${String(seq).padStart(5, "0")}`;
    const now = Date.now();
    const order: Order = {
      id,
      rev: 1,
      trackToken: newToken(),
      createdAt: now,
      updatedAt: now,
      customer: { name: input.customer.name, phone, email: input.customer.email || undefined },
      lines,
      subtotal,
      total: subtotal, // pickup only: no delivery fee
      fulfilment: "pickup",
      pickup: { slotIso: slot.iso, slotLabel: slot.label, slotKey: slot.key },
      instructions: input.instructions || undefined,
      status: "pending_confirmation",
      payment: { method: "bank_transfer", status: "awaiting_payment" },
      history: [{ at: now, type: "order", to: "pending_confirmation", by: "customer" }],
      staffNotes: [],
    };
    const tx = r.multi();
    tx.set(K.order(id), JSON.stringify(order));
    tx.set(K.orderRev(id), "1");
    tx.zadd(K.ordersAll, { score: now, member: id });
    tx.set(idemKey, id, { ex: 86400 });
    await tx.exec();

    await pushNotice(K.notifStaff, { kind: "new_order", text: `New pickup order ${id} from ${order.customer.name}`, orderId: id });
    await pushNotice(K.notifAdmin, { kind: "new_order", text: `New order ${id}`, orderId: id });
    await emailStaffNewOrder(order).catch(() => {});
    await emailCustomerStatus(order, siteUrl()).catch(() => {});
    return order;
  } catch (err) {
    // Roll back so the customer can retry with the same idempotency key.
    await r.del(idemKey).catch(() => {});
    if (slotKey) await r.decr(K.slot(slotKey)).catch(() => {});
    throw err;
  }
}

export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "";

// ---------------------------------------------------------------------------
// Safe mutation: compare-and-set on a revision counter in a Lua script, so two staff members
// pressing buttons at the same moment can never silently overwrite each other.
// ---------------------------------------------------------------------------
const CAS = `
if redis.call('GET', KEYS[2]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], ARGV[3])
return 1
`;

export async function mutateOrder(id: string, fn: (o: Order) => void): Promise<Order> {
  const r = redis();
  for (let attempt = 0; attempt < 4; attempt++) {
    const cur = await getOrder(id);
    if (!cur) throw new HttpError(404, "Order not found");
    const next: Order = structuredClone(cur);
    fn(next); // throws HttpError for invalid transitions
    next.rev = cur.rev + 1;
    next.updatedAt = Date.now();
    const ok = await r.eval(CAS, [K.order(id), K.orderRev(id)], [String(cur.rev), JSON.stringify(next), String(next.rev)]);
    if (Number(ok) === 1) return next;
  }
  throw new HttpError(409, "Someone else just updated this order. Refresh and try again.");
}

// ---------------------------------------------------------------------------
// Workflow
// pending_confirmation -> confirmed -> processing -> ready -> completed
// rejected (from pending) and cancelled (from any open state) are terminal.
// ---------------------------------------------------------------------------
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  pending_confirmation: ["confirmed", "rejected", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  rejected: [],
  cancelled: [],
};
const CONFIRM_STEPS: OrderStatus[] = ["confirmed", "rejected", "cancelled"];

export const isOpen = (s: OrderStatus) => NEXT[s].length > 0;
export const allowedNext = (s: OrderStatus) => NEXT[s];

function setPayment(o: Order, to: PaymentStatus, by: string, note?: string) {
  if (o.payment.status === to) return;
  o.history.push({ at: Date.now(), type: "payment", from: o.payment.status, to, by, note });
  o.payment.status = to;
}

export async function changeStatus(id: string, to: OrderStatus, actor: Account, reason?: string): Promise<Order> {
  const needed = CONFIRM_STEPS.includes(to) ? "orders.confirm" : "orders.prepare";
  if (!can(actor, needed)) throw new HttpError(403, "You do not have permission to do that");
  const settings = await getSettings();
  let from: OrderStatus = "pending_confirmation";

  const updated = await mutateOrder(id, (o) => {
    from = o.status;
    if (!NEXT[o.status].includes(to)) {
      throw new HttpError(409, `An order that is "${o.status.replace(/_/g, " ")}" cannot move to "${to.replace(/_/g, " ")}".`);
    }
    if ((to === "rejected" || to === "cancelled") && !reason?.trim()) {
      throw new HttpError(400, "Please give a reason so the customer can be told.");
    }
    if (to === "processing" && settings.requirePaymentBeforePreparing && o.payment.status !== "confirmed") {
      throw new HttpError(409, "Payment has not been confirmed yet. Check the Moniepoint transfer and confirm payment first.");
    }
    o.history.push({ at: Date.now(), type: "order", from: o.status, to, by: actor.name, note: reason });
    o.status = to;
    if (to === "rejected" || to === "cancelled") {
      o.rejectReason = reason!.trim();
      // Never silently keep a customer's money: paid orders go to a visible refund queue.
      setPayment(o, o.payment.status === "confirmed" ? "refund_due" : "unpaid_closed", actor.name);
    }
  });

  // Free the pickup slot if the order won't be collected.
  if (to === "rejected" || to === "cancelled") {
    await redis().decr(K.slot(updated.pickup.slotKey)).catch(() => {});
  }
  void from;
  await emailCustomerStatus(updated, siteUrl()).catch(() => {});
  return updated;
}

export async function claimPayment(id: string, token: string, senderName?: string): Promise<Order> {
  return mutateOrder(id, (o) => {
    if (o.trackToken !== token) throw new HttpError(403, "Invalid order link");
    if (!isOpen(o.status)) throw new HttpError(409, "This order is closed.");
    if (o.payment.status === "awaiting_payment") {
      setPayment(o, "proof_submitted", "customer", senderName ? `Sender: ${senderName}` : undefined);
      o.payment.claimedAt = Date.now();
      o.payment.claimedSenderName = senderName?.slice(0, 80) || undefined;
    }
  }).then(async (o) => {
    await pushNotice(K.notifStaff, { kind: "payment", text: `${o.id}: customer says they have paid ${naira(o.total)}. Verify on Moniepoint.`, orderId: o.id });
    return o;
  });
}

export async function paymentAction(
  id: string,
  action: "confirm" | "not_received" | "refunded",
  actor: Account,
  note?: string,
): Promise<Order> {
  if (!can(actor, "payments.verify")) throw new HttpError(403, "You do not have permission to verify payments");
  return mutateOrder(id, (o) => {
    if (action === "confirm") {
      if (!["awaiting_payment", "proof_submitted"].includes(o.payment.status)) {
        throw new HttpError(409, "Payment is not waiting for confirmation.");
      }
      if (!isOpen(o.status)) throw new HttpError(409, "This order is closed.");
      setPayment(o, "confirmed", actor.name, note);
      o.payment.confirmedAt = Date.now();
      o.payment.confirmedBy = actor.name;
    } else if (action === "not_received") {
      if (o.payment.status !== "proof_submitted") throw new HttpError(409, "Nothing to reject.");
      setPayment(o, "awaiting_payment", actor.name, note || "Transfer not found");
    } else {
      if (o.payment.status !== "refund_due") throw new HttpError(409, "No refund is due on this order.");
      setPayment(o, "refunded", actor.name, note);
    }
  });
}

export async function addNote(id: string, actor: Account, text: string): Promise<Order> {
  if (!can(actor, "orders.notes")) throw new HttpError(403, "You do not have permission to add notes");
  return mutateOrder(id, (o) => {
    o.staffNotes.push({ at: Date.now(), by: actor.name, text: text.slice(0, 500) });
  });
}
