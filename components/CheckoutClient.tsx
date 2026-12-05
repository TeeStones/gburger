"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { lineTotal, useCart } from "./cart";
import { naira } from "@/lib/format";
import type { BusinessSettings, MenuView } from "@/lib/types";

interface Slot {
  iso: string;
  label: string;
}

export default function CheckoutClient() {
  const router = useRouter();
  const { lines, total, setQty, remove, clear, ready } = useCart();
  const [data, setData] = useState<{ menu: MenuView; settings: BusinessSettings; slots: Slot[] } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [slot, setSlot] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [instructions, setInstructions] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per checkout attempt: a double-tap or retry can never create two orders.
  const idemKey = useRef<string>("");
  if (!idemKey.current && typeof crypto !== "undefined") idemKey.current = crypto.randomUUID();

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/menu", { cache: "no-store" });
        if (!res.ok) throw new Error();
        const d = await res.json();
        if (alive) {
          setData(d);
          setLoadError(false);
          setSlot((cur) => (cur && d.slots.some((s: Slot) => s.iso === cur) ? cur : (d.slots[0]?.iso ?? "")));
        }
      } catch {
        if (alive) setLoadError(true);
      }
    };
    load();
    const t = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  // Which cart lines are no longer orderable right now?
  const problems = useMemo(() => {
    const out: Record<string, string> = {};
    if (!data) return out;
    for (const l of lines) {
      const p = data.menu.products.find((x) => x.id === l.productId);
      if (!p || p.price === null) out[l.key] = "No longer on the menu";
      else if (!p.available) out[l.key] = p.reason ?? "Unavailable";
      else {
        if (p.choice) {
          const o = p.choice.options.find((x) => x.id === l.choice?.id);
          if (!l.choice) out[l.key] = "Choose a flavour: remove this item and add it again";
          else if (!o || !o.available) out[l.key] = `${l.choice.name} is unavailable`;
        }
        const bad = l.extras.find((e) => !data.menu.extras.find((x) => x.id === e.id)?.available);
        if (bad) out[l.key] = `${bad.name} is unavailable`;
        const goneRemoval = l.removed.find((r) => !p.removable.some((x) => x.id === r.id));
        if (goneRemoval) out[l.key] = `${goneRemoval.name} can no longer be removed`;
      }
    }
    return out;
  }, [data, lines]);
  const hasProblems = Object.keys(problems).length > 0;

  // Prices shown here are what the server will charge (live prices), so a stale cart can't show a wrong total.
  const liveTotal = useMemo(() => {
    if (!data) return total;
    return lines.reduce((s, l) => {
      const p = data.menu.products.find((x) => x.id === l.productId);
      return s + lineTotal({ ...l, unitPrice: p?.price ?? l.unitPrice });
    }, 0);
  }, [data, lines, total]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: idemKey.current,
          customer: { name, phone, email },
          slotIso: slot,
          instructions: instructions || undefined,
          items: lines.map((l) => ({
            productId: l.productId,
            qty: l.qty,
            removed: l.removed.map((r) => r.id),
            choiceId: l.choice?.id,
            extras: l.extras.map((x) => ({ id: x.id, qty: x.qty })),
            note: l.note,
          })),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? "We couldn't place your order.");
        // Same cart, new attempt: only keep the key if the server actually created the order.
        idemKey.current = crypto.randomUUID();
        setSubmitting(false);
        return;
      }
      const order = body.order;
      try {
        const mine = JSON.parse(localStorage.getItem("gb_orders") ?? "[]");
        localStorage.setItem("gb_orders", JSON.stringify([{ id: order.id, t: order.trackToken, at: Date.now() }, ...mine].slice(0, 10)));
      } catch {
        /* optional convenience only */
      }
      clear();
      router.push(`/order/${order.id}?t=${order.trackToken}`);
    } catch {
      setError("Network problem. Your order was not placed. Please try again.");
      setSubmitting(false);
    }
  }

  if (ready && lines.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold">Your cart is empty</h1>
        <p className="mt-2 text-zinc-400">Add a burger to get started.</p>
        <Link href="/menu" className="btn-primary mt-6">
          Browse the menu
        </Link>
      </div>
    );
  }

  const s = data?.settings;
  const closed = s && !s.acceptingOrders;

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 lg:grid-cols-[1fr_380px]">
      <form onSubmit={submit} className="space-y-8" noValidate>
        <h1 className="font-display text-4xl font-bold">Checkout</h1>

        {closed && (
          <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-amber-100">
            We aren&apos;t taking online orders right now. You can still call {s?.orderPhone}.
          </p>
        )}
        {loadError && <p role="alert" className="text-red-300">We couldn&apos;t load pickup times. Check your connection and refresh.</p>}

        <section className="glass p-6" aria-labelledby="pickup-h">
          <h2 id="pickup-h" className="font-display text-xl font-bold">
            Pickup
          </h2>
          <p className="mt-1 text-sm text-zinc-400">Pickup only. There is no delivery fee and we don&apos;t deliver.</p>
          {s && (
            <div className="mt-4 rounded-xl bg-white/5 p-4 text-sm">
              <p className="font-semibold">{s.name}</p>
              <p className="text-zinc-300">{s.address}</p>
              <p className="mt-2 text-zinc-400">{s.pickupInstructions}</p>
              <p className="mt-2 text-zinc-400">Typical preparation time: about {s.prepMinutes} minutes.</p>
            </div>
          )}
          <label className="label mt-4" htmlFor="slot">
            Pickup time
          </label>
          <select id="slot" className="field" value={slot} onChange={(e) => setSlot(e.target.value)} required disabled={!data?.slots.length}>
            {data?.slots.map((sl) => (
              <option key={sl.iso} value={sl.iso}>
                {sl.label}
              </option>
            ))}
          </select>
          {data && data.slots.length === 0 && !closed && <p className="mt-2 text-sm text-amber-200">No pickup times are available right now.</p>}
        </section>

        <section className="glass p-6" aria-labelledby="you-h">
          <h2 id="you-h" className="font-display text-xl font-bold">
            Your details
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">
                Name
              </label>
              <input id="name" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
            </div>
            <div>
              <label className="label" htmlFor="phone">
                Phone number
              </label>
              <input id="phone" className="field" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="email">
                Email (optional, for order updates)
              </label>
              <input id="email" type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="ins">
                Special instructions (optional)
              </label>
              <textarea id="ins" className="field" rows={2} maxLength={300} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            </div>
          </div>
        </section>

        <section className="glass p-6" aria-labelledby="pay-h">
          <h2 id="pay-h" className="font-display text-xl font-bold">
            Payment
          </h2>
          <p className="mt-2 text-sm text-zinc-300">
            Pay by bank transfer. After you place the order you&apos;ll see our Moniepoint account details and your order number to use as the transfer reference. Our team confirms your payment and then your order.
          </p>
        </section>

        {error && (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-200">
            {error}
          </p>
        )}
        <button className="btn-primary w-full" type="submit" disabled={submitting || hasProblems || !slot || !name || !phone || Boolean(closed) || !lines.length}>
          {submitting ? "Placing order…" : `Place order · ${naira(liveTotal)}`}
        </button>
        {hasProblems && <p className="text-sm text-amber-200">Remove the unavailable items in your cart to continue.</p>}
      </form>

      <aside aria-labelledby="sum-h" className="glass h-fit p-6 lg:sticky lg:top-24">
        <h2 id="sum-h" className="font-display text-xl font-bold">
          Your order
        </h2>
        <ul className="mt-4 space-y-4">
          {lines.map((l) => (
            <li key={l.key} className="border-b border-white/10 pb-4">
              <div className="flex justify-between gap-3">
                <span className="font-medium">{l.name}</span>
                <span>{naira(lineTotal(l))}</span>
              </div>
              {l.choice && <p className="text-xs text-zinc-300">{l.choice.name}</p>}
              {l.removed.length > 0 && <p className="text-xs text-zinc-400">No {l.removed.map((r) => r.name.toLowerCase()).join(", ")}</p>}
              {l.extras.map((e) => (
                <p key={e.id} className="text-xs text-zinc-400">
                  + {e.qty}× {e.name}
                </p>
              ))}
              {l.note && <p className="text-xs italic text-amber-200">Allergies / unwanted: {l.note}</p>}
              {problems[l.key] && (
                <p role="alert" className="mt-1 text-xs text-red-300">
                  {problems[l.key]}
                </p>
              )}
              <div className="mt-2 flex items-center gap-2">
                <button type="button" className="btn-ghost !min-h-[36px] !px-3 !py-1" aria-label={`Decrease ${l.name}`} onClick={() => setQty(l.key, l.qty - 1)}>
                  −
                </button>
                <span className="w-5 text-center">{l.qty}</span>
                <button type="button" className="btn-ghost !min-h-[36px] !px-3 !py-1" aria-label={`Increase ${l.name}`} onClick={() => setQty(l.key, l.qty + 1)}>
                  +
                </button>
                <button type="button" className="ml-auto text-sm text-zinc-400 underline" onClick={() => remove(l.key)}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-zinc-400">Subtotal</dt>
            <dd>{naira(liveTotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-400">Delivery</dt>
            <dd>Pickup: ₦0</dd>
          </div>
          <div className="flex justify-between pt-2 text-lg font-bold">
            <dt>Total</dt>
            <dd>{naira(liveTotal)}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
