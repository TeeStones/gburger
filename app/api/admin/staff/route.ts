import { z } from "zod";
import { route, json, readJson } from "@/lib/http";
import { ALL_PERMISSIONS, ROLE_PRESETS, createAccount, listAccounts, requireAccount, safe } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const create = z.object({
  email: z.string().trim().email().max(120),
  name: z.string().trim().min(2).max(80),
  password: z.string().min(10, "Use at least 10 characters").max(200),
  staffRole: z.enum(["order_manager", "kitchen", "inventory", "general"]),
  permissions: z.array(z.enum(["orders.view", "orders.confirm", "orders.prepare", "orders.notes", "payments.verify", "availability.manage"])).optional(),
});

export const GET = route(async () => {
  await requireAccount("admin");
  const accounts = await listAccounts();
  return json({ accounts: accounts.map(safe), presets: ROLE_PRESETS, allPermissions: ALL_PERMISSIONS });
});

export const POST = route(async (req) => {
  const me = await requireAccount("admin");
  const body = create.parse(await readJson(req));
  const acc = await createAccount({ ...body, role: "staff" });
  await audit(me, "staff.create", acc.id, `${acc.email} (${acc.staffRole})`);
  return json({ account: safe(acc) }, 201);
});
