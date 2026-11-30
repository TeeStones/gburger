import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { route, json, readJson, HttpError, clientIp } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { redis, K } from "@/lib/redis";
import { seedMenuIfEmpty } from "@/lib/menu";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { createAccount, getAccountByEmail, hashPassword, saveAccount } from "@/lib/auth";
import { DEFAULT_LOGIN } from "@/lib/login-defaults";

const schema = z.object({
  adminPassword: z.string().min(12, "Admin password: use at least 12 characters").max(200).optional(),
  staffPassword: z.string().min(10, "Staff password: use at least 10 characters").max(200).optional(),
});

/**
 * Bootstrap + password recovery, protected by SETUP_TOKEN (header: x-setup-token).
 * Seeds the menu/settings once, and creates or RESETS the shared panel accounts from the passwords in the request body.
 * Passwords are hashed with scrypt before storage; they are never written to code, git or logs.
 */
export const POST = route(async (req) => {
  await rateLimit(`setup:${clientIp(req)}`, 10, 3600);
  const expected = process.env.SETUP_TOKEN;
  if (!expected || expected.length < 16) throw new HttpError(503, "SETUP_TOKEN is not configured (use at least 16 characters).");
  const a = Buffer.from(req.headers.get("x-setup-token") ?? "");
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(403, "Forbidden");

  const body = schema.parse(await readJson(req));
  const seeded = await seedMenuIfEmpty();
  await redis().set(K.settings, JSON.stringify(DEFAULT_SETTINGS), { nx: true });

  const done: string[] = [];
  for (const [portal, password, name, role] of [
    ["admin", body.adminPassword, "Administrator", "admin"],
    ["staff", body.staffPassword, "Staff", "staff"],
  ] as const) {
    if (!password) continue;
    const email = DEFAULT_LOGIN[portal];
    const existing = await getAccountByEmail(email);
    if (existing) {
      existing.passwordHash = hashPassword(password);
      existing.active = true;
      await saveAccount(existing);
      done.push(`${portal}: password reset`);
    } else {
      await createAccount({ email, name, password, role, staffRole: role === "staff" ? "order_manager" : undefined });
      done.push(`${portal}: created`);
    }
  }
  return json({ ok: true, seeded, accounts: done });
});
