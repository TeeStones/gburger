import { z } from "zod";
import { route, json, readJson, HttpError, clientIp } from "@/lib/http";
import { rateLimit, clearRateLimit } from "@/lib/rate-limit";
import { getAccountByEmail, hashPassword, safe, startSession, verifyPassword } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { DEFAULT_LOGIN } from "@/lib/login-defaults";

// Email is optional: leaving it blank signs in to the shared panel account with the panel password.
const schema = z.object({ email: z.string().trim().max(120).optional(), password: z.string().min(1).max(200) });
// Wrong identity takes as long as a wrong password (no timing leak).
const DUMMY = hashPassword("not-a-real-password");

export const POST = route<{ portal: string }>(async (req, { params }) => {
  const portal = params.portal;
  if (portal !== "staff" && portal !== "admin") throw new HttpError(404, "Not found");
  const input = schema.parse(await readJson(req));
  const email = (input.email || DEFAULT_LOGIN[portal]).toLowerCase();
  // No second factor exists, so guessing is throttled hard: per account AND per IP.
  const accountKey = `login:${portal}:${email}`;
  await rateLimit(`login:${portal}:ip:${clientIp(req)}`, 15, 900);
  await rateLimit(accountKey, 8, 900);

  const account = await getAccountByEmail(email);
  const ok = account ? verifyPassword(input.password, account.passwordHash) : (verifyPassword(input.password, DUMMY), false);
  if (!account || !ok || !account.active || (portal === "admin" && account.role !== "admin")) {
    throw new HttpError(401, "Incorrect password");
  }
  await clearRateLimit(accountKey);
  await startSession(portal, account);
  await audit(account, `${portal}.login`);
  return json({ account: safe(account) });
});
