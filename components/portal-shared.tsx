"use client";

import { useCallback, useEffect, useState } from "react";

export async function api<T = Record<string, unknown>>(
  url: string,
  opts: { method?: string; body?: unknown } = {},
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  try {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
    let data: unknown = {};
    try {
      data = await res.json();
    } catch {
      /* non-JSON error */
    }
    return { ok: res.ok, status: res.status, data: data as T & { error?: string } };
  } catch {
    return { ok: false, status: 0, data: { error: "Network problem. Check your connection." } as T & { error?: string } };
  }
}

export function LoginForm({ portal, title, onDone }: { portal: "staff" | "admin"; title: string; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await api(`/api/auth/${portal}/login`, { method: "POST", body: { email, password } });
    setBusy(false);
    if (r.ok) onDone();
    else setErr(r.data.error ?? "Could not sign in");
  }

  return (
    <div className="mx-auto grid min-h-[80vh] max-w-sm place-items-center px-4">
      <form onSubmit={submit} className="glass w-full space-y-4 p-6">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <details className="text-sm text-zinc-400">
          <summary className="cursor-pointer">Individual account? Enter your email</summary>
          <label className="label mt-2" htmlFor="email">Email (leave blank for the shared panel login)</label>
          <input id="email" className="field" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </details>
        <div>
          <label className="label" htmlFor="pw">Password</label>
          <input id="pw" className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}

export function useStatusMsg() {
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const show = useCallback((kind: "ok" | "err", text: string) => setMsg({ kind, text }), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(t);
  }, [msg]);
  const node = msg ? (
    <p role={msg.kind === "err" ? "alert" : "status"} className={`rounded-xl border p-3 text-sm ${msg.kind === "err" ? "border-red-500/40 bg-red-500/10 text-red-200" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"}`}>
      {msg.text}
    </p>
  ) : null;
  return { show, node };
}

type Status = "available" | "unavailable" | "out_of_stock";
interface AvailData {
  ingredients: { id: string; name: string }[];
  products: { id: string; name: string; priced: boolean; effective: string | null }[];
  extras: { id: string; name: string }[];
  availability: Record<string, Status>;
}

const STATUS_LABEL: Record<Status, string> = { available: "Available", unavailable: "Unavailable", out_of_stock: "Out of stock" };
const STATUS_STYLE: Record<Status, string> = {
  available: "bg-emerald-500/20 text-emerald-200 border-emerald-500/50",
  unavailable: "bg-amber-500/20 text-amber-200 border-amber-500/50",
  out_of_stock: "bg-red-500/20 text-red-200 border-red-500/50",
};

/** Simple, obvious three-state toggles. Shared by the staff portal and the admin portal. */
export function AvailabilityPanel({ base }: { base: "/api/staff/availability" | "/api/admin/availability" }) {
  const [data, setData] = useState<AvailData | null>(null);
  const { show, node } = useStatusMsg();

  const load = useCallback(async () => {
    const r = await api<AvailData>(base);
    if (r.ok) setData(r.data);
    else show("err", r.data.error ?? "Could not load");
  }, [base, show]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // pick up changes made on another device
    return () => clearInterval(t);
  }, [load]);

  async function set(kind: "ingredient" | "product" | "extra", id: string, status: Status) {
    const r = await api<{ affected?: { name: string; available: boolean }[] }>(base, { method: "POST", body: { kind, id, status } });
    if (!r.ok) return show("err", r.data.error ?? "Could not update");
    const aff = r.data.affected ?? [];
    show("ok", aff.length ? `Updated. Now ${aff.map((a) => `${a.name}: ${a.available ? "orderable" : "unavailable to customers"}`).join("; ")}` : "Updated. Customers see this within seconds.");
    load();
  }

  if (!data) return <p className="text-zinc-400">Loading…</p>;

  // Plain render function (not a component) so buttons keep keyboard focus across refreshes.
  const row = (kind: "ingredient" | "product" | "extra", id: string, name: string, note?: string | null) => {
    const cur: Status = data.availability[`${kind}:${id}`] ?? "available";
    return (
      <li key={`${kind}:${id}`} className="flex flex-col gap-2 rounded-xl border border-white/10 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">{name}</p>
          <p className="text-xs text-zinc-400">
            Status: <span className={`rounded-full border px-2 py-0.5 ${STATUS_STYLE[cur]}`}>{STATUS_LABEL[cur]}</span>
            {note && <span className="ml-2 text-amber-200">Customers see: {note}</span>}
          </p>
        </div>
        <div className="flex gap-2" role="group" aria-label={`Set ${name}`}>
          {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
            <button key={s} className={`btn !min-h-[40px] !rounded-xl border !px-3 !py-1.5 text-xs ${cur === s ? STATUS_STYLE[s] : "border-white/15 text-zinc-300 hover:bg-white/10"}`} aria-pressed={cur === s} onClick={() => cur !== s && set(kind, id, s)}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-8">
      {node}
      <section>
        <h2 className="font-display text-xl font-bold">Ingredients</h2>
        <p className="text-sm text-zinc-400">If an essential ingredient (patty, bun, cheese on cheese burgers) is off, the burgers that need it disappear from the customer menu. Optional ones (sauce, slaw, onions) are simply left out.</p>
        <ul className="mt-3 space-y-2">{data.ingredients.map((i) => row("ingredient", i.id, i.name))}</ul>
      </section>
      <section>
        <h2 className="font-display text-xl font-bold">Menu items</h2>
        <ul className="mt-3 space-y-2">{data.products.map((p) => row("product", p.id, p.name, p.effective))}</ul>
      </section>
      <section>
        <h2 className="font-display text-xl font-bold">Extras</h2>
        <ul className="mt-3 space-y-2">{data.extras.map((e) => row("extra", e.id, e.name))}</ul>
      </section>
    </div>
  );
}
