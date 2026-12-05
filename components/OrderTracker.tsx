"use client";

import { useCallback, useEffect, useState } from "react";
import { naira, timeLabel } from "@/lib/format";
import type { BusinessSettings, Order } from "@/lib/types";

type PublicOrder = Omit<Order, "staffNotes">;

const STEPS: { key: Order["status"]; label: string }[] = [
  { key: "pending_confirmation", label: "Received" },
  { key: "confirmed", label: "Confirmed" },
  { key: "processing", label: "Preparing" },
  { key: "ready", label: "Ready for pickup" },
  { key: "completed", label: "Collected" },
];

export default function OrderTracker({ id, token, settings }: { id: string; token: string; settings: BusinessSettings }) {
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sender, setSender] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(id)}?t=${encodeURIComponent(token)}`, { cache: "no-store" });
      if (res.status === 404) return setError("We couldn't find that order. Check the link you were given.");
      if (!res.ok) throw new Error();
      setOrder((await res.json()).order);
      setError(null);
    } catch {
      setError((e) => e ?? "Couldn't refresh. Retrying…");
    }
  }, [id, token]);

  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  async function claim() {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(id)}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, senderName: sender || undefined }),
      });
      const b = await res.json();
      if (res.ok) setOrder(b.order);
      else setError(b.error ?? "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard may be blocked */
    }
  }

  if (error && !order) return <p role="alert" className="mx-auto max-w-xl px-4 py-24 text-center text-red-200">{error}</p>;
  if (!order) return <p className="mx-auto max-w-xl px-4 py-24 text-center text-zinc-400">Loading your order…</p>;

  const closed = ["rejected", "cancelled"].includes(order.status);
  const stepIndex = STEPS.findIndex((s) => s.key === order.status);
  const pay = order.payment.status;
  const wa = `https://wa.me/${settings.whatsappNumber}?text=${encodeURIComponent(`Hi, I just placed order ${order.id} on the G Burger website.`)}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <p className="chip">Order {order.id}</p>
      <h1 className="mt-3 font-display text-4xl font-bold">
        {order.status === "pending_confirmation" && "Order received"}
        {order.status === "confirmed" && "Order confirmed"}
        {order.status === "processing" && "We're preparing your order"}
        {order.status === "ready" && "Ready for pickup!"}
        {order.status === "completed" && "Order collected. Enjoy!"}
        {order.status === "rejected" && "Order not accepted"}
        {order.status === "cancelled" && "Order cancelled"}
      </h1>
      <p className="mt-2 text-zinc-400" aria-live="polite">
        Pickup {order.pickup.slotLabel} · Updates automatically
      </p>

      {closed ? (
        <div role="status" className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-100">
          {order.rejectReason && <p>Reason: {order.rejectReason}</p>}
          {pay === "refund_due" && <p className="mt-2 font-semibold">You already paid, so a refund of {naira(order.total)} is due. Our team will contact you on {order.customer.phone}.</p>}
          {pay === "refunded" && <p className="mt-2">Your refund of {naira(order.total)} has been sent.</p>}
          {pay === "unpaid_closed" && <p className="mt-2">You were not charged. If you did send a transfer, please call {settings.orderPhone}.</p>}
        </div>
      ) : (
        <ol className="mt-8 grid grid-cols-5 gap-2" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s.key} className="text-center text-xs" aria-current={i === stepIndex ? "step" : undefined}>
              <div className={`mx-auto mb-2 h-2 rounded-full ${i <= stepIndex ? "bg-gradient-to-r from-amber-glow to-amber-hot" : "bg-white/10"}`} />
              <span className={i <= stepIndex ? "text-white" : "text-zinc-500"}>{s.label}</span>
            </li>
          ))}
        </ol>
      )}

      {!closed && (pay === "awaiting_payment" || pay === "proof_submitted") && (
        <section className="glass mt-8 p-6" aria-labelledby="pay">
          <h2 id="pay" className="font-display text-xl font-bold">
            {pay === "awaiting_payment" ? "Pay by bank transfer" : "Waiting for payment confirmation"}
          </h2>
          {pay === "awaiting_payment" && (
            <>
              <p className="mt-2 text-sm text-zinc-300">Send exactly <strong>{naira(order.total)}</strong> to the account below and use <strong>{order.id}</strong> as the transfer narration.</p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-xl bg-white/5 p-3">
                  <dt className="text-zinc-400">Bank</dt>
                  <dd className="font-semibold">{settings.bank.bankName}</dd>
                </div>
                <div className="rounded-xl bg-white/5 p-3">
                  <dt className="text-zinc-400">Account number</dt>
                  <dd className="flex items-center justify-between font-semibold">
                    {settings.bank.accountNumber}
                    <button className="ml-2 text-xs text-volt underline" onClick={() => copy(settings.bank.accountNumber, "acct")}>
                      {copied === "acct" ? "Copied" : "Copy"}
                    </button>
                  </dd>
                </div>
                <div className="rounded-xl bg-white/5 p-3">
                  <dt className="text-zinc-400">Account name</dt>
                  <dd className="font-semibold">{settings.bank.accountName}</dd>
                </div>
              </dl>
              <label className="label mt-5" htmlFor="sender">
                Name on the account you paid from (optional, helps us find it)
              </label>
              <input id="sender" className="field" value={sender} onChange={(e) => setSender(e.target.value)} maxLength={80} />
              <button className="btn-primary mt-4" onClick={claim} disabled={busy}>
                {busy ? "Sending…" : "I've sent the transfer"}
              </button>
              <p className="mt-3 text-xs text-zinc-500">Your order is not paid until our team sees the transfer in the Moniepoint account.</p>
            </>
          )}
          {pay === "proof_submitted" && <p className="mt-2 text-sm text-zinc-300">Thanks. Our team is checking the transfer. This page will update as soon as it&apos;s confirmed.</p>}
        </section>
      )}
      {!closed && pay === "confirmed" && <p className="mt-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-100">Payment confirmed. Thank you!</p>}

      <section className="glass mt-8 p-6" aria-labelledby="items">
        <h2 id="items" className="font-display text-xl font-bold">
          Your items
        </h2>
        <ul className="mt-3 space-y-3 text-sm">
          {order.lines.map((l, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span>
                {l.qty}× {l.name}{l.choice ? ` (${l.choice})` : ""}
                {l.note && <span className="block text-xs text-amber-200">Note: {l.note}</span>}
                {l.removed.length > 0 && <span className="block text-xs text-zinc-400">No {l.removed.join(", ").toLowerCase()}</span>}
                {l.extras.map((e) => (
                  <span key={e.id} className="block text-xs text-zinc-400">+ {e.qty}× {e.name}</span>
                ))}
              </span>
              <span>{naira(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex justify-between border-t border-white/10 pt-3 font-bold">
          <span>Total (pickup, no delivery fee)</span>
          <span>{naira(order.total)}</span>
        </p>
      </section>

      <section className="glass mt-6 p-6 text-sm">
        <h2 className="font-display text-xl font-bold">Collect at</h2>
        <p className="mt-2">{settings.name}, {settings.address}</p>
        <p className="mt-1 text-zinc-400">{settings.pickupInstructions}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a className="btn-ghost" href="/location">Map &amp; directions</a>
          <a className="btn-ghost" href={`tel:+234${settings.orderPhone.replace(/\D/g, "").replace(/^0/, "")}`}>Call {settings.orderPhone}</a>
          <a className="btn-ghost" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp us</a>
        </div>
      </section>

      <details className="mt-6 text-sm text-zinc-400">
        <summary className="cursor-pointer">Order history</summary>
        <ul className="mt-2 space-y-1">
          {order.history.map((h, i) => (
            <li key={i}>{timeLabel(h.at)} · {(h.to ?? "").replace(/_/g, " ")}</li>
          ))}
        </ul>
      </details>
      <p className="mt-6 text-xs text-zinc-500">Keep this page&apos;s link. It&apos;s how you track your order.</p>
    </div>
  );
}
