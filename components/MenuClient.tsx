"use client";

import { useCallback, useEffect, useState } from "react";
import { Tilt } from "./motion";
import { useCart } from "./cart";
import { naira } from "@/lib/format";
import type { CatalogEntryView, MenuView } from "@/lib/types";

export default function MenuClient() {
  const [menu, setMenu] = useState<MenuView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<CatalogEntryView | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/menu", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setMenu(data.menu);
      setError(null);
    } catch {
      setError("We couldn't refresh the menu. Check your connection.");
    }
  }, []);

  // Near-real-time availability: refresh every 15s and whenever the tab regains focus.
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  const groups: { title: string; key: CatalogEntryView["category"] }[] = [
    { title: "Burgers", key: "burgers" },
    { title: "Sides", key: "sides" },
    { title: "G Cafe", key: "cafe" },
    { title: "Milk Shakes", key: "shakes" },
    { title: "Drinks", key: "drinks" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-4xl font-bold sm:text-5xl">Menu</h1>
      <p className="mt-2 text-zinc-400">Pickup only. Pick a time at checkout.</p>
      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {!menu && !error && <p className="mt-10 text-zinc-400">Loading menu…</p>}
      {menu &&
        groups.map((g) => {
          const items = menu.products.filter((p) => p.category === g.key);
          if (!items.length) return null;
          return (
            <section key={g.key} className="mt-10" aria-labelledby={`h-${g.key}`}>
              <h2 id={`h-${g.key}`} className="font-display text-2xl font-bold">
                {g.title}
              </h2>
              <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" style={{ perspective: "1200px" }}>
                {items.map((p) => (
                  <li key={p.id}>
                    <Tilt className={`glass flex h-full flex-col p-6 ${p.available ? "" : "opacity-60"}`}>
                      <h3 className="font-display text-xl font-bold">{p.name}</h3>
                      <p className="mt-2 flex-1 text-sm text-zinc-400">{p.description}</p>
                      {p.available && p.without.length > 0 && (
                        <p className="mt-3 text-xs text-amber-glow">Today without: {p.without.join(", ")}</p>
                      )}
                      <div className="mt-4 flex items-center justify-between gap-3">
                        <span className="font-semibold text-amber-glow">{p.price === null ? "Price coming soon" : naira(p.price)}</span>
                        {p.available ? (
                          <button className="btn-primary !px-4 !py-2 text-sm" onClick={() => setPicked(p)}>
                            Add
                          </button>
                        ) : (
                          <span className="chip" role="status">
                            {p.reason}
                          </span>
                        )}
                      </div>
                    </Tilt>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      {menu && picked && <Customise product={picked} menu={menu} onClose={() => setPicked(null)} />}
    </div>
  );
}

function Customise({ product, menu, onClose }: { product: CatalogEntryView; menu: MenuView; onClose: () => void }) {
  const { add } = useCart();
  const [qty, setQty] = useState(1);
  const [removed, setRemoved] = useState<string[]>([]);
  const [extras, setExtras] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [choiceId, setChoiceId] = useState("");
  const showExtras = product.category === "burgers";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const extraList = showExtras ? menu.extras : [];
  const perUnit = (product.price ?? 0) + extraList.reduce((s, e) => s + e.price * (extras[e.id] ?? 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Customise ${product.name}`}>
      <div className="glass max-h-[92vh] w-full max-w-lg overflow-y-auto !rounded-b-none bg-ink-800 p-6 sm:!rounded-b-[20px]">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-2xl font-bold">{product.name}</h2>
          <button className="btn-ghost !px-3 !py-1 text-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {product.choice && (
          <fieldset className="mt-5">
            <legend className="label">Choose a {product.choice.label.toLowerCase()} (required)</legend>
            <div className="grid grid-cols-2 gap-2">
              {product.choice.options.map((o) => (
                <label key={o.id} className={`flex min-h-[44px] items-center gap-3 rounded-xl border px-3 ${o.available ? "border-white/10" : "border-white/5 text-zinc-500"}`}>
                  <input type="radio" name="choice" className="h-5 w-5 accent-amber-500" disabled={!o.available} checked={choiceId === o.id} onChange={() => setChoiceId(o.id)} />
                  <span>
                    {o.name}
                    {!o.available && <span className="block text-xs">Out of stock</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {product.removable.length > 0 && (
          <fieldset className="mt-5">
            <legend className="label">Leave out</legend>
            <div className="grid gap-2">
              {product.removable.map((r) => (
                <label key={r.id} className="flex min-h-[44px] items-center gap-3 rounded-xl border border-white/10 px-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-amber-500"
                    checked={removed.includes(r.id)}
                    onChange={(e) => setRemoved((cur) => (e.target.checked ? [...cur, r.id] : cur.filter((x) => x !== r.id)))}
                  />
                  No {r.name.toLowerCase()}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {extraList.length > 0 && (
          <fieldset className="mt-5">
            <legend className="label">Extras</legend>
            <div className="grid gap-2">
              {extraList.map((e) => (
                <div key={e.id} className="flex min-h-[44px] items-center justify-between rounded-xl border border-white/10 px-3 py-2">
                  <span className={e.available ? "" : "text-zinc-500"}>
                    {e.name} <span className="text-zinc-400">+{naira(e.price)}</span>
                    {!e.available && <span className="ml-2 text-xs">({e.reason})</span>}
                  </span>
                  {e.available && (
                    <span className="flex items-center gap-2">
                      <button className="btn-ghost !min-h-[36px] !px-3 !py-1" aria-label={`Fewer ${e.name}`} onClick={() => setExtras((c) => ({ ...c, [e.id]: Math.max(0, (c[e.id] ?? 0) - 1) }))}>
                        −
                      </button>
                      <span aria-live="polite" className="w-5 text-center">
                        {extras[e.id] ?? 0}
                      </span>
                      <button className="btn-ghost !min-h-[36px] !px-3 !py-1" aria-label={`More ${e.name}`} onClick={() => setExtras((c) => ({ ...c, [e.id]: Math.min(5, (c[e.id] ?? 0) + 1) }))}>
                        +
                      </button>
                    </span>
                  )}
                </div>
              ))}
            </div>
          </fieldset>
        )}

        <label className="label mt-5" htmlFor="note">
          Allergies, unwanted ingredients
        </label>
        <input id="note" className="field" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g no onions, nut allergy" />

        <div className="mt-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button className="btn-ghost !px-3" aria-label="Decrease quantity" onClick={() => setQty((q) => Math.max(1, q - 1))}>
              −
            </button>
            <span className="w-6 text-center" aria-live="polite">
              {qty}
            </span>
            <button className="btn-ghost !px-3" aria-label="Increase quantity" onClick={() => setQty((q) => Math.min(20, q + 1))}>
              +
            </button>
          </div>
          <button
            className="btn-primary"
            disabled={Boolean(product.choice) && !choiceId}
            onClick={() => {
              add({
                choice: product.choice?.options.find((o) => o.id === choiceId),
                productId: product.id,
                name: product.name,
                unitPrice: product.price ?? 0,
                qty,
                removed: product.removable.filter((r) => removed.includes(r.id)),
                extras: extraList.filter((e) => (extras[e.id] ?? 0) > 0).map((e) => ({ id: e.id, name: e.name, price: e.price, qty: extras[e.id] })),
                note: note.trim() || undefined,
              });
              onClose();
            }}
          >
            Add · {naira(perUnit * qty)}
          </button>
        </div>
      </div>
    </div>
  );
}
