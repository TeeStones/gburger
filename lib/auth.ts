import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redis, parse, K } from "./redis";
import { HttpError } from "./http";
import type { Account, Permission, SafeAccount, StaffRole } from "./types";

export type Portal = "staff" | "admin";
const COOKIE: Record<Portal, string> = { staff: "gb_staff", admin: "gb_admin" };
const TTL_SEC: Record<Portal, number> = { staff: 12 * 3600, admin: 4 * 3600 };

export const ALL_PERMISSIONS: Permission[] = [
  "orders.view",
  "orders.confirm",
  "orders.prepare",
  "orders.notes",
  "payments.verify",
  "availability.manage",
];

export const ROLE_PRESETS: Record<StaffRole, Permission[]> = {
  order_manager: ["orders.view", "orders.confirm", "orders.prepare", "orders.notes", "payments.verify"],
  kitchen: ["orders.view", "orders.prepare", "orders.notes"],
  inventory: ["availability.manage"],
  general: ["orders.view"],
};

// ---------------------------------------------------------------- passwords
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length, { N: 16384, r: 8, p: 1 });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---------------------------------------------------------------- accounts
export const safe = (a: Account): SafeAccount => {
  const { passwordHash: _omit, ...rest } = a;
  void _omit;
  return rest;
};

export async function getAccount(id: string): Promise<Account | null> {
  return parse<Account>(await redis().hget(K.accounts, id));
}

export async function getAccountByEmail(email: string): Promise<Account | null> {
  const id = await redis().hget<string>(K.accountByEmail, email.toLowerCase());
  return id ? getAccount(String(id)) : null;
}

export async function listAccounts(): Promise<Account[]> {
  const raw = (await redis().hgetall(K.accounts)) as Record<string, unknown> | null;
  return Object.values(raw ?? {})
    .map((v) => parse<Account>(v))
    .filter((a): a is Account => a !== null)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function createAccount(input: {
  email: string;
  name: string;
  password: string;
  role: "admin" | "staff";
  staffRole?: StaffRole;
  permissions?: Permission[];
}): Promise<Account> {
  const email = input.email.toLowerCase();
  const id = randomUUID();
  // Reserve the email atomically (HSETNX) so two concurrent sign-ups cannot create duplicates.
  const reserved = await redis().hsetnx(K.accountByEmail, email, id);
  if (!reserved) throw new HttpError(409, "An account with that email already exists");
  const staffRole = input.staffRole ?? "general";
  const account: Account = {
    id,
    email,
    name: input.name,
    role: input.role,
    staffRole,
    permissions: input.role === "admin" ? ALL_PERMISSIONS : (input.permissions ?? ROLE_PRESETS[staffRole]),
    active: true,
    passwordHash: hashPassword(input.password),
    createdAt: Date.now(),
  };
  await redis().hset(K.accounts, { [id]: JSON.stringify(account) });
  return account;
}

export async function saveAccount(a: Account): Promise<void> {
  await redis().hset(K.accounts, { [a.id]: JSON.stringify(a) });
}

// ---------------------------------------------------------------- sessions
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function startSession(portal: Portal, account: Account): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await redis().set(K.session(sha(token)), JSON.stringify({ accountId: account.id, portal, at: Date.now() }), {
    ex: TTL_SEC[portal],
  });
  const jar = await cookies();
  jar.set(COOKIE[portal], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: TTL_SEC[portal],
  });
  account.lastLoginAt = Date.now();
  await saveAccount(account);
}

export async function endSession(portal: Portal): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE[portal])?.value;
  if (token) await redis().del(K.session(sha(token)));
  jar.delete(COOKIE[portal]);
}

/** Returns the signed-in account for a portal, or null. Always re-checks the account is still active. */
export async function currentAccount(portal: Portal): Promise<Account | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE[portal])?.value;
  if (!token) return null;
  const sess = parse<{ accountId: string; portal: Portal }>(await redis().get(K.session(sha(token))));
  if (!sess || sess.portal !== portal) return null;
  const account = await getAccount(sess.accountId);
  if (!account || !account.active) return null;
  if (portal === "admin" && account.role !== "admin") return null;
  return account;
}

export const can = (a: Account, p: Permission) => a.role === "admin" || a.permissions.includes(p);

/** Server-side authorisation guard for API routes. */
export async function requireAccount(portal: Portal, permission?: Permission): Promise<Account> {
  const a = await currentAccount(portal);
  if (!a) throw new HttpError(401, "Please sign in");
  if (permission && !can(a, permission)) throw new HttpError(403, "You do not have permission to do that");
  return a;
}
