import { redis, parse, K } from "./redis";

export interface AuditEntry {
  at: number;
  actorId: string;
  actorName: string;
  action: string;
  target?: string;
  detail?: string;
}

export async function audit(actor: { id: string; name: string }, action: string, target?: string, detail?: string) {
  const entry: AuditEntry = { at: Date.now(), actorId: actor.id, actorName: actor.name, action, target, detail };
  const p = redis().multi();
  p.lpush(K.audit, JSON.stringify(entry));
  p.ltrim(K.audit, 0, 1999);
  await p.exec();
}

export async function recentAudit(limit = 200): Promise<AuditEntry[]> {
  const raw = (await redis().lrange(K.audit, 0, limit - 1)) as unknown[];
  return raw.map((r) => parse<AuditEntry>(r)).filter((r): r is AuditEntry => r !== null);
}

export interface Notice {
  at: number;
  kind: "new_order" | "payment" | "availability" | "system";
  text: string;
  orderId?: string;
}

export async function pushNotice(list: typeof K.notifStaff | typeof K.notifAdmin, n: Omit<Notice, "at">) {
  const p = redis().multi();
  p.lpush(list, JSON.stringify({ ...n, at: Date.now() }));
  p.ltrim(list, 0, 199);
  await p.exec();
}

export async function recentNotices(list: typeof K.notifStaff | typeof K.notifAdmin, limit = 30): Promise<Notice[]> {
  const raw = (await redis().lrange(list, 0, limit - 1)) as unknown[];
  return raw.map((r) => parse<Notice>(r)).filter((r): r is Notice => r !== null);
}
