"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export interface CartLine {
  key: string;
  productId: string;
  name: string;
  unitPrice: number;
  qty: number;
  removed: { id: string; name: string }[];
  choice?: { id: string; name: string };
  extras: { id: string; name: string; price: number; qty: number }[];
  note?: string;
}

interface CartCtx {
  lines: CartLine[];
  count: number;
  total: number;
  ready: boolean;
  add: (l: Omit<CartLine, "key">) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

const Ctx = createContext<CartCtx | null>(null);
const STORAGE = "gb_cart_v1";

export const lineTotal = (l: CartLine) => (l.unitPrice + l.extras.reduce((s, e) => s + e.price * e.qty, 0)) * l.qty;

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE);
      if (raw) setLines(JSON.parse(raw));
    } catch {
      /* ignore corrupted storage */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE, JSON.stringify(lines));
    } catch {
      /* storage may be blocked; the cart then lives only in memory */
    }
  }, [lines, ready]);

  const add = useCallback((l: Omit<CartLine, "key">) => {
    setLines((cur) => {
      const sig = JSON.stringify([l.productId, l.removed.map((r) => r.id).sort(), l.extras.map((e) => [e.id, e.qty]).sort(), l.note ?? "", l.choice?.id ?? ""]);
      const hit = cur.find((c) => c.key === sig);
      if (hit) return cur.map((c) => (c.key === sig ? { ...c, qty: Math.min(20, c.qty + l.qty) } : c));
      return [...cur, { ...l, key: sig }];
    });
  }, []);
  const setQty = useCallback(
    (key: string, qty: number) =>
      setLines((cur) => (qty <= 0 ? cur.filter((c) => c.key !== key) : cur.map((c) => (c.key === key ? { ...c, qty: Math.min(20, qty) } : c)))),
    [],
  );
  const remove = useCallback((key: string) => setLines((cur) => cur.filter((c) => c.key !== key)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartCtx>(
    () => ({
      lines,
      ready,
      count: lines.reduce((s, l) => s + l.qty, 0),
      total: lines.reduce((s, l) => s + lineTotal(l), 0),
      add,
      setQty,
      remove,
      clear,
    }),
    [lines, ready, add, setQty, remove, clear],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
