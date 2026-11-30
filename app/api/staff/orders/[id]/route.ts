import { z } from "zod";
import { route, json, readJson } from "@/lib/http";
import { requireAccount } from "@/lib/auth";
import { addNote, changeStatus, paymentAction } from "@/lib/orders";
import { audit } from "@/lib/audit";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("status"),
    to: z.enum(["confirmed", "processing", "ready", "completed", "rejected", "cancelled"]),
    reason: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal("payment"),
    op: z.enum(["confirm", "not_received", "refunded"]),
    note: z.string().trim().max(300).optional(),
  }),
  z.object({ action: z.literal("note"), text: z.string().trim().min(1).max(500) }),
]);

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const me = await requireAccount("staff");
  const body = schema.parse(await readJson(req));
  const id = params.id.toUpperCase();
  let order;
  if (body.action === "status") {
    order = await changeStatus(id, body.to, me, body.reason);
    await audit(me, `order.${body.to}`, id, body.reason);
  } else if (body.action === "payment") {
    order = await paymentAction(id, body.op, me, body.note);
    await audit(me, `payment.${body.op}`, id, body.note);
  } else {
    order = await addNote(id, me, body.text);
    await audit(me, "order.note", id);
  }
  return json({ order });
});
