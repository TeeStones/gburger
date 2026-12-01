"use client";

import { useCallback, useEffect, useState } from "react";
import { AvailabilityPanel, LoginForm, api, useStatusMsg } from "./portal-shared";
import { naira, timeLabel } from "@/lib/format";
import type { BusinessSettings, Extra, Permission, Product, SafeAccount } from "@/lib/types";

type Tab = "overview" | "menu" | "availability" | "settings" | "staff" | "audit" | "messages";
const TABS: [Tab, string][] = [
  ["overview", "Overview"],
  ["menu", "Menu & prices"],
  ["availability", "Availability"],
  ["settings", "Business settings"],
  ["staff", "Staff accounts"],
  ["audit", "Audit log"],
  ["messages", "Messages"],
];

export default function AdminApp() {
  const [state, setState] = useState<"loading" | "out" | "in">("loading");
  const [tab, setTab] = useState<Tab>("overview");

  const check = useCallback(async () => {
    const r = await api("/api/admin/overview");
    setState(r.status === 401 ? "out" : "in");
  }, []);
  useEffect(() => {
    check();
  }, [check]);

  if (state === "loading") return <p className="p-10 text-zinc-400">Loading…</p>;
  if (state === "out") return <LoginForm portal="admin" title="Admin sign in" onDone={check} />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Admin · G Burger</h1>
        <button
          className="btn-ghost !py-2 text-sm"
          onClick={async () => {
            await api("/api/auth/admin/logout", { method: "POST", body: {} });
            setState("out");
          }}
        >
          Sign out
        </button>
      </header>
      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`btn !py-2 text-sm ${tab === k ? "bg-white text-black" : "border border-white/15 text-zinc-300 hover:bg-white/10"}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === "overview" && <Overview />}
        {tab === "menu" && <MenuEditor />}
        {tab === "availability" && <AvailabilityPanel base="/api/admin/availability" />}
        {tab === "settings" && <SettingsForm />}
        {tab === "staff" && <StaffManager />}
        {tab === "audit" && <Audit />}
        {tab === "messages" && <Messages />}
      </div>
    </div>
  );
}

function Overview() {
  const [d, setD] = useState<{
    today: { orders: number; sales: number };
    week: { orders: number; sales: number };
    byStatus: Record<string, number>;
    refundsDue: { id: string; total: number; name: string; phone: string }[];
    awaitingPayment: number;
    topItems: { name: string; qty: number }[];
    notices: { at: number; text: string }[];
  } | null>(null);
  useEffect(() => {
    const load = async () => {
      const r = await api<NonNullable<typeof d>>("/api/admin/overview");
      if (r.ok) setD(r.data);
    };
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  if (!d) return <p className="text-zinc-400">Loading…</p>;
  const Stat = ({ label, value }: { label: string; value: string | number }) => (
    <div className="glass p-5">
      <p className="text-sm text-zinc-400">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold">{value}</p>
    </div>
  );
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Orders today" value={d.today.orders} />
        <Stat label="Verified sales today" value={naira(d.today.sales)} />
        <Stat label="Verified sales, 7 days" value={naira(d.week.sales)} />
        <Stat label="Awaiting payment check" value={d.awaitingPayment} />
      </div>
      {d.refundsDue.length > 0 && (
        <section className="rounded-xl border border-red-500/50 bg-red-500/10 p-4">
          <h2 className="font-display text-lg font-bold text-red-100">Refunds due</h2>
          <ul className="mt-2 text-sm">{d.refundsDue.map((r) => <li key={r.id}>{r.id} · {r.name} · {r.phone} · {naira(r.total)}</li>)}</ul>
        </section>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="glass p-5">
          <h2 className="font-display text-lg font-bold">Top items (paid orders)</h2>
          <ul className="mt-2 text-sm">{d.topItems.length ? d.topItems.map((t) => <li key={t.name} className="flex justify-between border-b border-white/5 py-1"><span>{t.name}</span><span>{t.qty}</span></li>) : <li className="text-zinc-400">No paid orders yet.</li>}</ul>
        </section>
        <section className="glass p-5">
          <h2 className="font-display text-lg font-bold">Recent activity</h2>
          <ul className="mt-2 space-y-1 text-sm">{d.notices.length ? d.notices.map((n, i) => <li key={i}><span className="text-zinc-500">{timeLabel(n.at)}</span> {n.text}</li>) : <li className="text-zinc-400">Nothing yet.</li>}</ul>
        </section>
      </div>
    </div>
  );
}

function MenuEditor() {
  const [cat, setCat] = useState<{ products: Product[]; extras: Extra[] } | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const { show, node } = useStatusMsg();
  const load = useCallback(async () => {
    const r = await api<{ products: Product[]; extras: Extra[] }>("/api/admin/catalog");
    if (r.ok) {
      setCat(r.data);
      const p: Record<string, string> = {};
      r.data.products.forEach((x) => (p[`products:${x.id}`] = x.price === null ? "" : String(x.price)));
      r.data.extras.forEach((x) => (p[`extras:${x.id}`] = String(x.price)));
      setPrices(p);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function save(kind: "products" | "extras", id: string) {
    const raw = prices[`${kind}:${id}`]?.trim() ?? "";
    const n = raw === "" ? null : Number(raw);
    if (n !== null && (!Number.isInteger(n) || n < 0)) return show("err", "Enter a whole number of naira, e.g. 5800");
    if (kind === "extras" && n === null) return show("err", "Extras need a price");
    const r = await api(`/api/admin/catalog/${kind}/${id}`, { method: "PATCH", body: { price: n } });
    show(r.ok ? "ok" : "err", r.ok ? "Price saved" : (r.data.error ?? "Could not save"));
    load();
  }
  if (!cat) return <p className="text-zinc-400">Loading…</p>;
  const row = (kind: "products" | "extras", id: string, name: string) => (
    <li key={`${kind}:${id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3">
      <span className="font-medium">{name}</span>
      <span className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`p-${kind}-${id}`}>Price in naira for {name}</label>
        <span className="text-zinc-400">₦</span>
        <input id={`p-${kind}-${id}`} className="field !w-32" inputMode="numeric" value={prices[`${kind}:${id}`] ?? ""} placeholder="not set" onChange={(e) => setPrices((p) => ({ ...p, [`${kind}:${id}`]: e.target.value }))} />
        <button className="btn-primary !py-2 text-sm" onClick={() => save(kind, id)}>Save</button>
      </span>
    </li>
  );
  return (
    <div className="space-y-6">
      {node}
      <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">Items with no price are hidden from ordering (customers see “Price coming soon”). Set each price to switch it on.</p>
      <section><h2 className="font-display text-xl font-bold">Menu items</h2><ul className="mt-3 space-y-2">{cat.products.map((p) => row("products", p.id, p.name))}</ul></section>
      <section><h2 className="font-display text-xl font-bold">Extras</h2><ul className="mt-3 space-y-2">{cat.extras.map((p) => row("extras", p.id, p.name))}</ul></section>
    </div>
  );
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

function SettingsForm() {
  const [s, setS] = useState<BusinessSettings | null>(null);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const { show, node } = useStatusMsg();
  useEffect(() => {
    (async () => {
      const r = await api<{ settings: BusinessSettings }>("/api/admin/settings");
      if (r.ok) {
        setS(r.data.settings);
        setLat(r.data.settings.lat === null ? "" : String(r.data.settings.lat));
        setLng(r.data.settings.lng === null ? "" : String(r.data.settings.lng));
      }
    })();
  }, []);
  if (!s) return <p className="text-zinc-400">Loading…</p>;
  const set = <K extends keyof BusinessSettings>(k: K, v: BusinessSettings[K]) => setS({ ...s, [k]: v });
  const text = (k: keyof BusinessSettings, label: string, hint?: string) => (
    <div>
      <label className="label" htmlFor={`s-${k}`}>{label}</label>
      <input id={`s-${k}`} className="field" value={String(s[k] ?? "")} onChange={(e) => set(k, e.target.value as never)} />
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
  const num = (k: "prepMinutes" | "slotIntervalMin" | "maxOrdersPerSlot", label: string) => (
    <div>
      <label className="label" htmlFor={`s-${k}`}>{label}</label>
      <input id={`s-${k}`} type="number" className="field" value={s[k]} onChange={(e) => set(k, Number(e.target.value))} />
    </div>
  );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const la = lat.trim() === "" ? null : Number(lat);
    const lo = lng.trim() === "" ? null : Number(lng);
    if ((la !== null && Number.isNaN(la)) || (lo !== null && Number.isNaN(lo))) return show("err", "Latitude/longitude must be numbers");
    const r = await api<{ settings: BusinessSettings }>("/api/admin/settings", { method: "PUT", body: { ...s, lat: la, lng: lo } });
    show(r.ok ? "ok" : "err", r.ok ? "Settings saved" : (r.data.error ?? "Could not save"));
  }
  return (
    <form onSubmit={save} className="space-y-8">
      {node}
      <section className="glass grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="font-display text-xl font-bold sm:col-span-2">Business & contact</h2>
        {text("name", "Business name")}
        {text("tagline", "Tagline")}
        {text("orderPhone", "Phone-order number")}
        {text("whatsappNumber", "WhatsApp number for order hand-off", "Digits only with country code, e.g. 2348039928099")}
        {text("email", "Email")}
        {text("instagram", "Instagram handle")}
      </section>
      <section className="glass grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="font-display text-xl font-bold sm:col-span-2">Location & Google Maps</h2>
        {text("address", "Full address")}
        {text("locationNote", "Location description")}
        <div>
          <label className="label" htmlFor="s-lat">Latitude</label>
          <input id="s-lat" className="field" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Enter from Google Maps" />
        </div>
        <div>
          <label className="label" htmlFor="s-lng">Longitude</label>
          <input id="s-lng" className="field" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="Enter from Google Maps" />
        </div>
        {text("placeId", "Google Place ID (optional)")}
        {text("mapsUrl", "Google Maps place link (optional)")}
        <p className="text-xs text-zinc-500 sm:col-span-2">In Google Maps, right-click the exact spot of the restaurant and click the coordinates to copy them. Until set, directions use the address text.</p>
      </section>
      <section className="glass grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="font-display text-xl font-bold sm:col-span-2">Pickup</h2>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="s-pi">Pickup instructions</label>
          <textarea id="s-pi" className="field" rows={2} value={s.pickupInstructions} onChange={(e) => set("pickupInstructions", e.target.value)} />
        </div>
        {num("prepMinutes", "Preparation time (minutes)")}
        {num("slotIntervalMin", "Pickup slot length (minutes)")}
        {num("maxOrdersPerSlot", "Max orders per pickup slot")}
        <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-amber-500" checked={s.acceptingOrders} onChange={(e) => set("acceptingOrders", e.target.checked)} /> Accepting online orders</label>
        <label className="flex min-h-[44px] items-center gap-3 sm:col-span-2"><input type="checkbox" className="h-5 w-5 accent-amber-500" checked={s.requirePaymentBeforePreparing} onChange={(e) => set("requirePaymentBeforePreparing", e.target.checked)} /> Require confirmed payment before staff can start preparing</label>
      </section>
      <section className="glass p-6">
        <h2 className="font-display text-xl font-bold">Opening hours (Lagos time, 24-hour)</h2>
        <div className="mt-4 space-y-2">
          {DAYS.map((d) => (
            <div key={d} className="flex flex-wrap items-center gap-3">
              <span className="w-12 uppercase text-zinc-400">{d}</span>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-amber-500" checked={s.hours[d].closed} onChange={(e) => setS({ ...s, hours: { ...s.hours, [d]: { ...s.hours[d], closed: e.target.checked } } })} /> Closed</label>
              <input aria-label={`${d} opens`} className="field !w-28" value={s.hours[d].open} onChange={(e) => setS({ ...s, hours: { ...s.hours, [d]: { ...s.hours[d], open: e.target.value } } })} />
              <span>to</span>
              <input aria-label={`${d} closes`} className="field !w-28" value={s.hours[d].close} onChange={(e) => setS({ ...s, hours: { ...s.hours, [d]: { ...s.hours[d], close: e.target.value } } })} />
            </div>
          ))}
        </div>
      </section>
      <section className="glass grid gap-4 p-6 sm:grid-cols-3">
        <h2 className="font-display text-xl font-bold sm:col-span-3">Bank transfer details shown to customers</h2>
        {(["bankName", "accountNumber", "accountName"] as const).map((k) => (
          <div key={k}>
            <label className="label" htmlFor={`b-${k}`}>{k === "bankName" ? "Bank" : k === "accountNumber" ? "Account number" : "Account name"}</label>
            <input id={`b-${k}`} className="field" value={s.bank[k]} onChange={(e) => setS({ ...s, bank: { ...s.bank, [k]: e.target.value } })} />
          </div>
        ))}
      </section>
      <button className="btn-primary">Save settings</button>
    </form>
  );
}

function StaffManager() {
  const [accounts, setAccounts] = useState<SafeAccount[]>([]);
  const [all, setAll] = useState<Permission[]>([]);
  const [presets, setPresets] = useState<Record<string, Permission[]>>({});
  const [form, setForm] = useState({ email: "", name: "", password: "", staffRole: "kitchen" });
  const { show, node } = useStatusMsg();
  const load = useCallback(async () => {
    const r = await api<{ accounts: SafeAccount[]; allPermissions: Permission[]; presets: Record<string, Permission[]> }>("/api/admin/staff");
    if (r.ok) {
      setAccounts(r.data.accounts);
      setAll(r.data.allPermissions);
      setPresets(r.data.presets);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function patch(id: string, body: unknown, msg: string) {
    const r = await api(`/api/admin/staff/${id}`, { method: "PATCH", body });
    show(r.ok ? "ok" : "err", r.ok ? msg : (r.data.error ?? "Failed"));
    load();
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/staff", { method: "POST", body: form });
    show(r.ok ? "ok" : "err", r.ok ? "Account created" : (r.data.error ?? "Failed"));
    if (r.ok) setForm({ email: "", name: "", password: "", staffRole: "kitchen" });
    load();
  }
  return (
    <div className="space-y-8">
      {node}
      <ul className="space-y-3">
        {accounts.map((a) => (
          <li key={a.id} className="glass p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{a.name} <span className="text-sm text-zinc-400">{a.email}</span></p>
                <p className="text-xs text-zinc-400">{a.role === "admin" ? "Administrator" : a.staffRole.replace("_", " ")} · {a.active ? "Active" : "Deactivated"}{a.lastLoginAt ? ` · last sign-in ${timeLabel(a.lastLoginAt)}` : ""}</p>
              </div>
              <div className="flex gap-2">
                <button className="btn-ghost !py-2 text-sm" onClick={() => { const p = window.prompt("New password (at least 10 characters)"); if (p) patch(a.id, { newPassword: p }, "Password changed"); }}>Change password</button>
                <button className="btn-ghost !py-2 text-sm" onClick={() => patch(a.id, { active: !a.active }, a.active ? "Deactivated" : "Reactivated")}>{a.active ? "Deactivate" : "Reactivate"}</button>
              </div>
            </div>
            {a.role === "staff" && (
              <fieldset className="mt-3">
                <legend className="text-xs text-zinc-400">What this account can do</legend>
                <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
                  {all.map((p) => (
                    <label key={p} className="flex min-h-[36px] items-center gap-2 text-sm">
                      <input type="checkbox" className="h-4 w-4 accent-amber-500" checked={a.permissions.includes(p)} onChange={(e) => patch(a.id, { permissions: e.target.checked ? [...a.permissions, p] : a.permissions.filter((x) => x !== p) }, "Permissions updated")} />
                      {p}
                    </label>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  Role preset:
                  {Object.keys(presets).map((r) => <button key={r} className="chip hover:bg-white/10" onClick={() => patch(a.id, { staffRole: r, permissions: presets[r] }, "Role applied")}>{r.replace("_", " ")}</button>)}
                </div>
              </fieldset>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={create} className="glass grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-display text-xl font-bold sm:col-span-2">Add an individual staff account</h2>
        <div><label className="label" htmlFor="n-name">Name</label><input id="n-name" className="field" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div><label className="label" htmlFor="n-email">Email (used to sign in)</label><input id="n-email" type="email" className="field" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><label className="label" htmlFor="n-pw">Password (10+ characters)</label><input id="n-pw" type="password" className="field" required minLength={10} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <div><label className="label" htmlFor="n-role">Role</label><select id="n-role" className="field" value={form.staffRole} onChange={(e) => setForm({ ...form, staffRole: e.target.value })}><option value="order_manager">Order manager</option><option value="kitchen">Kitchen</option><option value="inventory">Inventory</option><option value="general">General</option></select></div>
        <button className="btn-primary sm:col-span-2">Create account</button>
      </form>
    </div>
  );
}

function Audit() {
  const [rows, setRows] = useState<{ at: number; actorName: string; action: string; target?: string; detail?: string }[]>([]);
  useEffect(() => {
    api<{ entries: typeof rows }>("/api/admin/audit").then((r) => r.ok && setRows(r.data.entries));
  }, []);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-zinc-400"><tr><th className="py-2 pr-3">When</th><th className="pr-3">Who</th><th className="pr-3">Action</th><th>Detail</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-white/5"><td className="py-1.5 pr-3 whitespace-nowrap">{timeLabel(r.at)}</td><td className="pr-3">{r.actorName}</td><td className="pr-3">{r.action}{r.target ? ` · ${r.target}` : ""}</td><td className="text-zinc-400">{r.detail}</td></tr>)}</tbody>
      </table>
      {!rows.length && <p className="text-zinc-400">No activity recorded yet.</p>}
    </div>
  );
}

function Messages() {
  const [rows, setRows] = useState<{ name: string; contact: string; message: string; at: number }[]>([]);
  useEffect(() => {
    api<{ messages: typeof rows }>("/api/admin/audit?kind=messages").then((r) => r.ok && setRows(r.data.messages));
  }, []);
  return (
    <ul className="space-y-3">
      {rows.map((m, i) => <li key={i} className="glass p-4"><p className="font-semibold">{m.name} <span className="text-sm text-zinc-400">{m.contact} · {timeLabel(m.at)}</span></p><p className="mt-1 text-zinc-300">{m.message}</p></li>)}
      {!rows.length && <li className="text-zinc-400">No messages yet.</li>}
    </ul>
  );
}
