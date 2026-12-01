"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "./cart";
import { naira } from "@/lib/format";

const NAV = [
  { href: "/menu", label: "Menu" },
  { href: "/location", label: "Find us" },
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export function Header({ phone, tel }: { phone: string; tel: string }) {
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-display text-xl font-bold tracking-tight">
          <span className="text-amber-glow">G</span> BURGER
          <span className="ml-2 hidden text-xs font-medium uppercase tracking-[0.2em] text-zinc-400 sm:inline">by Galaxy</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-sm text-zinc-300 hover:text-white">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a href={tel} className="btn-ghost hidden !py-2 text-sm lg:inline-flex" aria-label={`Call ${phone} to order by phone`}>
            Call {phone}
          </a>
          <Link href="/checkout" className="btn-primary !py-2 text-sm" aria-label={`Cart, ${count} items`}>
            Cart{count > 0 ? ` (${count})` : ""}
          </Link>
          <button
            className="btn-ghost !px-3 !py-2 md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-white/10 px-4 pb-4 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="block py-3 text-zinc-200">
              {n.label}
            </Link>
          ))}
          <a href={tel} className="block py-3 text-amber-glow">
            Call {phone}
          </a>
        </nav>
      )}
    </header>
  );
}

/** Floating cart summary so customers can always reach checkout from the menu. */
export function CartBar() {
  const { count, total, ready } = useCart();
  if (!ready || count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
      <Link
        href="/checkout"
        className="btn-primary mx-auto flex max-w-xl justify-between !rounded-2xl !px-5"
        aria-label={`Go to checkout, ${count} items, ${naira(total)}`}
      >
        <span>
          {count} item{count > 1 ? "s" : ""} in cart
        </span>
        <span>Checkout · {naira(total)}</span>
      </Link>
    </div>
  );
}
