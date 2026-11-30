import { z } from "zod";
import { route, json, readJson, HttpError } from "@/lib/http";
import { getAccount, hashPassword, requireAccount, safe, saveAccount } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { redis, K } from "@/lib/redis";

const patch = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  active: z.boolean().optional(),
  staffRole: z.enum(["order_manager", "kitchen", "inventory", "general"]).optional(),
  permissions: z.array(z.enum(["orders.view", "orders.confirm", "orders.prepare", "orders.notes", "payments.verify", "availability.manage"])).optional(),
  newPassword: z.string().min(10).max(200).optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const me = await requireAccount("admin");
  const acc = await getAccount(params.id);
  if (!acc) throw new HttpError(404, "Account not found");
  const body = patch.parse(await readJson(req));
  if (acc.id === me.id && body.active === false) throw new HttpError(400, "You cannot deactivate your own account.");
  if (body.name !== undefined) acc.name = body.name;
  if (body.active !== undefined) acc.active = body.active;
  if (acc.role === "staff") {
    if (body.staffRole !== undefined) acc.staffRole = body.staffRole;
    if (body.permissions !== undefined) acc.permissions = body.permissions;
  }
  if (body.newPassword) acc.passwordHash = hashPassword(body.newPassword);
  await saveAccount(acc);
  await audit(me, "staff.update", acc.id, Object.keys(body).filter((k) => k !== "newPassword").join(", ") + (body.newPassword ? " +password reset" : ""));
  void redis;
  void K;
  return json({ account: safe(acc) });
});
