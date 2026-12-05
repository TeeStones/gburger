"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AvailabilityPanel, LoginForm, api, useStatusMsg } from "./portal-shared";
import { naira, timeLabel } from "@/lib/format";
import type { Order, OrderStatus, SafeAccount } from "@/lib/types";

interface Poll {
  me: SafeAccount;
  orders: Order[];
  notices: { at: number; text: string; kind: string; orderId?: string }[];
  settings: { name: string; orderPhone: string; whatsappNumber: string; acceptingOrders: boolean };
}

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_confirmation: "New · needs confirmation",
  confirmed: "Confirmed",
  processing: "Preparing",
  ready: "Ready for pickup",
  completed: "Collected",
  rejected: "Rejected",
  cancelled: "Cancelled",
};
const STATUS_COLOR: Record<OrderStatus, string> = {
  pending_confirmation: "bg-amber-500/20 text-amber-200 border-amber-500/50",
  confirmed: "bg-sky-500/20 text-sky-200 border-sky-500/50",
  processing: "bg-violet-500/20 text-violet-200 border-violet-500/50",
  ready: "bg-emerald-500/20 text-emerald-200 border-emerald-500/50",
  completed: "bg-zinc-500/20 text-zinc-300 border-zinc-500/50",
  rejected: "bg-red-500/20 text-red-200 border-red-500/50",
  cancelled: "bg-red-500/20 text-red-200 border-red-500/50",
};
const PAY_LABEL: Record<string, string> = {
  awaiting_payment: "Awaiting payment",
  proof_submitted: "Customer says paid · VERIFY",
  confirmed: "Payment confirmed",
  refund_due: "REFUND DUE",
  refunded: "Refunded",
  unpaid_closed: "Unpaid · closed",
};
const OPEN: OrderStatus[] = ["pending_confirmation", "confirmed", "processing", "ready"];

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    o.start();
    o.stop(ctx.currentTime + 0.65);
  } catch {
    /* audio may be blocked until the user interacts */
  }
}

export default function StaffApp() {
  const [state, setState] = useState<"loading" | "out" | "in">("loading");
  const [poll, setPoll] = useState<Poll | null>(null);
  const [tab, setTab] = useState<"active" | "past" | "availability">("active");
  const [sound, setSound] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const refresh = useCallback(async () => {
    const r = await api<Poll>("/api/staff/orders");
    if (r.status === 401) return setState("out");
    if (!r.ok) return; // keep showing the last good data on a transient error
    setPoll(r.data);
    setState("in");
    const pendingIds = r.data.orders.filter((o) => o.status === "pending_confirmation").map((o) => o.id);
    if (seen.current === null) seen.current = new Set(r.data.orders.map((o) => o.id));
    else {
      const fresh = r.data.orders.filter((o) => !seen.current!.has(o.id));
      fresh.forEach((o) => seen.current!.add(o.id));
      if (fresh.length) {
        setBanner(`New order ${fresh.map((o) => o.id).join(", ")}`);
        if (soundRef.current) beep();
      }
    }
    document.title = pendingIds.length ? `(${pendingIds.length}) Staff · G Burger` : "Staff · G Burger";
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  async function logout() {
    await api("/api/auth/staff/logout", { method: "POST", body: {} });
    seen.current = null;
    setPoll(null);
    setState("out");
  }

  if (state === "loading") return <p className="p-10 text-zinc-400">Loading…</p>;
  if (state === "out") return <LoginForm portal="staff" title="Staff sign in" onDone={refresh} />;
  if (!poll) return null;

  const perms: string[] = poll.me.role === "admin" ? ["all"] : poll.me.permissions;
  const canAvail = poll.me.role === "admin" || perms.includes("availability.manage");
  const canView = poll.me.role === "admin" || perms.includes("orders.view");
  const activeCount = poll.orders.filter((o) => OPEN.includes(o.status)).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Staff · {poll.settings.name}</h1>
          <p className="text-sm text-zinc-400">
            {poll.me.name} · {poll.me.role === "admin" ? "Administrator" : poll.me.staffRole.replace("_", " ")}
            {!poll.settings.acceptingOrders && <span className="ml-2 text-amber-300">Online orders are paused</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-zinc-300">
            <input type="checkbox" className="h-5 w-5 accent-amber-500" checked={sound} onChange={(e) => setSound(e.target.checked)} />
            Alert sound
          </label>
          <button className="btn-ghost !py-2 text-sm" onClick={logout}>Sign out</button>
        </div>
      </header>

      {banner && (
        <div role="alert" className="mt-4 flex items-center justify-between rounded-xl border border-amber-500/60 bg-amber-500/15 p-3 text-amber-100">
          <span className="font-semibold">{banner}</span>
          <button className="underline" onClick={() => setBanner(null)}>Dismiss</button>
        </div>
      )}

      <div className="mt-6 flex gap-2" role="tablist" aria-label="Staff sections">
        {canView && (
          <>
            <TabBtn on={tab === "active"} onClick={() => setTab("active")}>Active orders{activeCount ? ` (${activeCount})` : ""}</TabBtn>
            <TabBtn on={tab === "past"} onClick={() => setTab("past")}>Past orders</TabBtn>
          </>
        )}
        {canAvail && <TabBtn on={tab === "availability"} onClick={() => setTab("availability")}>Availability</TabBtn>}
      </div>

      <div className="mt-6">
        {tab === "active" && canView && <Orders orders={poll.orders.filter((o) => OPEN.includes(o.status))} poll={poll} onChanged={refresh} />}
        {tab === "past" && canView && <PastOrders orders={poll.orders.filter((o) => !OPEN.includes(o.status))} poll={poll} onChanged={refresh} />}
        {tab === "availability" && canAvail && <AvailabilityPanel base="/api/staff/availability" />}
        {!canView && !canAvail && <p className="text-zinc-400">Your account has no permissions yet. Ask the administrator.</p>}
      </div>
    </div>
  );
}

function TabBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button role="tab" aria-selected={on} onClick={onClick} className={`btn !py-2 text-sm ${on ? "bg-white text-black" : "border border-white/15 text-zinc-300 hover:bg-white/10"}`}>
      {children}
    </button>
  );
}

function Orders({ orders, poll, onChanged }: { orders: Order[]; poll: Poll; onChanged: () => void }) {
  const sorted = useMemo(() => [...orders].sort((a, b) => new Date(a.pickup.slotIso).getTime() - new Date(b.pickup.slotIso).getTime()), [orders]);
  if (!sorted.length) return <p className="rounded-xl border border-white/10 p-8 text-center text-zinc-400">No active orders. New orders appear here automatically.</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {sorted.map((o) => <OrderCard key={o.id} o={o} poll={poll} onChanged={onChanged} />)}
    </div>
  );
}

function PastOrders({ orders, poll, onChanged }: { orders: Order[]; poll: Poll; onChanged: () => void }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [date, setDate] = useState("");
  const shown = orders.filter((o) => {
    if (status && o.status !== status) return false;
    if (date && new Date(o.createdAt + 3600000).toISOString().slice(0, 10) !== date) return false;
    if (q) {
      const hay = `${o.id} ${o.customer.name} ${o.customer.phone}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="q">Search</label>
          <input id="q" className="field" placeholder="Order no., name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="st">Status</label>
          <select id="st" className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="completed">Collected</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="dt">Date placed</label>
          <input id="dt" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      {!shown.length ? <p className="text-zinc-400">No matching orders.</p> : <div className="grid gap-4 lg:grid-cols-2">{shown.map((o) => <OrderCard key={o.id} o={o} poll={poll} onChanged={onChanged} />)}</div>}
    </div>
  );
}

function OrderCard({ o, poll, onChanged }: { o: Order; poll: Poll; onChanged: () => void }) {
  const me = poll.me;
  const can = (p: string) => me.role === "admin" || me.permissions.includes(p as never);
  const { show, node } = useStatusMsg();
  const [reasonFor, setReasonFor] = useState<null | "rejected" | "cancelled">(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function patch(body: unknown, okMsg: string) {
    setBusy(true);
    const r = await api(`/api/staff/orders/${o.id}`, { method: "PATCH", body });
    setBusy(false);
    if (!r.ok) show("err", r.data.error ?? "Could not update");
    else {
      show("ok", okMsg);
      setReasonFor(null);
      setReason("");
      setNote("");
    }
    onChanged();
  }
  const status = (to: string, msg: string) => patch({ action: "status", to }, msg);

  const summary = `Order ${o.id} · ${o.customer.name} ${o.customer.phone} · pickup ${o.pickup.slotLabel}\n${o.lines.map((l) => `${l.qty}x ${l.name}${l.choice ? ` (${l.choice})` : ""}${l.removed.length ? ` (no ${l.removed.join(", ")})` : ""}${l.extras.length ? ` +${l.extras.map((e) => `${e.qty}x ${e.name}`).join(", ")}` : ""}${l.note ? ` [NOTE: ${l.note}]` : ""}`).join("\n")}\nTotal ${naira(o.total)} · payment: ${PAY_LABEL[o.payment.status]}`;
  const wa = `https://wa.me/${poll.settings.whatsappNumber}?text=${encodeURIComponent(summary)}`;
  const pay = o.payment.status;
  const open = OPEN.includes(o.status);

  return (
    <article className="glass p-5" aria-label={`Order ${o.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-bold">{o.id} · {o.customer.name}</h3>
          <p className="text-sm text-zinc-400">
            <a className="text-amber-glow" href={`tel:${o.customer.phone}`}>{o.customer.phone}</a>
            {o.customer.email && <> · {o.customer.email}</>} · placed {timeLabel(o.createdAt)}
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_COLOR[o.status]}`}>{STATUS_LABEL[o.status]}</span>
      </div>

      <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-sm">
        <strong>PICKUP</strong> · {o.pickup.slotLabel}
      </p>

      <ul className="mt-3 space-y-2 text-sm">
        {o.lines.map((l, i) => (
          <li key={i}>
            <span className="font-semibold">{l.qty}× {l.name}</span> <span className="text-zinc-400">{naira(l.lineTotal)}</span>
            {l.choice && <span className="block text-sky-200">{l.choice}</span>}
            {l.removed.length > 0 && <span className="block text-amber-200">NO {l.removed.join(", ").toUpperCase()}</span>}
            {l.extras.map((e) => <span key={e.id} className="block text-emerald-200">+ {e.qty}× {e.name}</span>)}
            {l.note && <span className="block font-semibold text-amber-200">ALLERGIES / NOTES: {l.note}</span>}
          </li>
        ))}
      </ul>
      {o.instructions && <p className="mt-2 rounded-lg border border-white/10 p-2 text-sm"><strong>Instructions:</strong> {o.instructions}</p>}

      <p className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>Subtotal {naira(o.subtotal)} · Delivery fee ₦0 (pickup) · <strong>Total {naira(o.total)}</strong></span>
        <span className={`rounded-full border px-2 py-0.5 text-xs ${pay === "confirmed" ? "border-emerald-500/50 text-emerald-200" : pay === "refund_due" || pay === "proof_submitted" ? "border-red-500/60 bg-red-500/10 text-red-200" : "border-white/20 text-zinc-300"}`}>
          {PAY_LABEL[pay]}
        </span>
      </p>
      {o.payment.claimedSenderName && pay !== "confirmed" && <p className="text-xs text-zinc-400">Sender name given: {o.payment.claimedSenderName}</p>}
      {o.rejectReason && <p className="mt-2 text-sm text-red-200">Reason: {o.rejectReason}</p>}

      {node && <div className="mt-3">{node}</div>}

      <div className="mt-4 flex flex-wrap gap-2">
        {can("payments.verify") && (pay === "awaiting_payment" || pay === "proof_submitted") && open && (
          <>
            <button disabled={busy} className="btn-primary !py-2 text-sm" onClick={() => patch({ action: "payment", op: "confirm" }, "Payment confirmed")}>Payment received</button>
            {pay === "proof_submitted" && <button disabled={busy} className="btn-ghost !py-2 text-sm" onClick={() => patch({ action: "payment", op: "not_received" }, "Marked as not received")}>Not received</button>}
          </>
        )}
        {can("payments.verify") && pay === "refund_due" && (
          <button disabled={busy} className="btn-primary !py-2 text-sm" onClick={() => patch({ action: "payment", op: "refunded" }, "Marked as refunded")}>Refund sent</button>
        )}
        {o.status === "pending_confirmation" && can("orders.confirm") && (
          <>
            <button disabled={busy} className="btn-primary !py-2 text-sm" onClick={() => status("confirmed", "Order confirmed")}>Confirm order</button>
            <button disabled={busy} className="btn-ghost !py-2 text-sm" onClick={() => setReasonFor("rejected")}>Reject</button>
          </>
        )}
        {o.status === "confirmed" && can("orders.prepare") && <button disabled={busy} className="btn-primary !py-2 text-sm" onClick={() => status("processing", "Marked as preparing")}>Start preparing</button>}
        {o.status === "processing" && can("orders.prepare") && <button disabled={busy} className="btn-primary !py-2 text-sm" onClick={() => status("ready", "Marked ready")}>Mark ready</button>}
        {o.status === "ready" && can("orders.prepare") && <button disabled={busy} className="btn-primary !py-2 text-sm" onClick={() => status("completed", "Order completed")}>Collected</button>}
        {open && o.status !== "pending_confirmation" && can("orders.confirm") && <button disabled={busy} className="btn-ghost !py-2 text-sm" onClick={() => setReasonFor("cancelled")}>Cancel</button>}
        <a className="btn-ghost !py-2 text-sm" href={wa} target="_blank" rel="noopener noreferrer">Send to WhatsApp ({poll.settings.orderPhone})</a>
      </div>

      {reasonFor && (
        <div className="mt-3 rounded-xl border border-white/15 p-3">
          <label className="label" htmlFor={`r-${o.id}`}>Reason for {reasonFor === "rejected" ? "rejecting" : "cancelling"} (the customer will see this)</label>
          <input id={`r-${o.id}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoFocus />
          {o.payment.status === "confirmed" && <p className="mt-2 text-xs text-amber-200">This order is already paid, so it will be added to the refund queue.</p>}
          <div className="mt-2 flex gap-2">
            <button className="btn-primary !py-2 text-sm" disabled={busy || !reason.trim()} onClick={() => patch({ action: "status", to: reasonFor, reason }, `Order ${reasonFor}`)}>
              Confirm {reasonFor === "rejected" ? "rejection" : "cancellation"}
            </button>
            <button className="btn-ghost !py-2 text-sm" onClick={() => setReasonFor(null)}>Back</button>
          </div>
        </div>
      )}

      {can("orders.notes") && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-zinc-400">Internal notes ({o.staffNotes.length}) · history</summary>
          <ul className="mt-2 space-y-1 text-zinc-300">
            {o.staffNotes.map((n, i) => <li key={i}><span className="text-zinc-500">{timeLabel(n.at)} {n.by}:</span> {n.text}</li>)}
          </ul>
          <div className="mt-2 flex gap-2">
            <input aria-label="Add internal note" className="field" placeholder="Add a note (staff only)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            <button className="btn-ghost !py-2 text-sm" disabled={!note.trim() || busy} onClick={() => patch({ action: "note", text: note }, "Note added")}>Add</button>
          </div>
          <ul className="mt-3 space-y-0.5 text-xs text-zinc-500">
            {o.history.map((h, i) => <li key={i}>{timeLabel(h.at)} · {h.type} {h.from ? `${h.from.replace(/_/g, " ")} → ` : ""}{(h.to ?? "").replace(/_/g, " ")} · {h.by}{h.note ? ` · ${h.note}` : ""}</li>)}
          </ul>
        </details>
      )}
    </article>
  );
}
