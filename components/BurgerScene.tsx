"use client";

import { useEffect, useRef } from "react";

const LAYERS: { name: string; bg: string; edge: string; cls?: string; t?: number }[] = [
  { name: "bun", bg: "radial-gradient(circle at 35% 30%, #f0b45a, #c9812a 70%)", edge: "#9a5f1a", t: 18 },
  { name: "patty", bg: "radial-gradient(circle at 40% 35%, #6b3a22, #3a1d10 75%)", edge: "#24110a", t: 20 },
  { name: "cheese", bg: "linear-gradient(135deg, #ffd23f, #ffb020)", edge: "#d48a0a", cls: "cheese", t: 6 },
  { name: "onions", bg: "radial-gradient(circle at 50% 50%, #e9b85a, #b9852e 80%)", edge: "#8a5f1c", t: 8 },
  { name: "slaw", bg: "radial-gradient(circle at 45% 40%, #f6f1dc, #cfd9a0 85%)", edge: "#9fae6a", t: 10 },
  { name: "sauce", bg: "radial-gradient(circle at 50% 50%, #ffcf45, #e0a800 85%)", edge: "#a67c00", t: 5 },
  {
    name: "bun-top",
    bg: "radial-gradient(circle at 30% 25%, #ffd58a, #d98a2b 65%)",
    edge: "#a35f13",
    t: 24,
  },
];

/**
 * Real scroll-driven 3D: the burger rotates and its layers separate in depth as the visitor scrolls through the section.
 * Implemented with CSS 3D transforms (no WebGL download), updated with one rAF-throttled passive listener.
 * Honors prefers-reduced-motion (no listeners attached; CSS shows a static pose).
 */
export default function BurgerScene() {
  const scene = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const captions = useRef<(HTMLParagraphElement | null)[]>([]);

  useEffect(() => {
    const sc = scene.current;
    const st = stage.current;
    if (!sc || !st) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;

    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = sc.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const p = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 0;
      st.style.setProperty("--p", p.toFixed(4));
      captions.current.forEach((el, i) => {
        if (!el) return;
        const start = i / 3;
        const on = p >= start - 0.05 && p < start + 1 / 3;
        el.style.opacity = on ? "1" : "0";
        el.style.transform = on ? "translate3d(0,0,0)" : "translate3d(0,16px,0)";
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onMove = (e: PointerEvent) => {
      st.style.setProperty("--px", ((e.clientX / window.innerWidth - 0.5) * 2).toFixed(3));
      st.style.setProperty("--py", ((e.clientY / window.innerHeight - 0.5) * 2).toFixed(3));
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    if (!coarse) window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const copy = [
    ["Smashed, not shaped.", "Every patty is pressed fresh on the grill for a crisp, caramelised edge."],
    ["Built in layers.", "House coleslaw, seasoned grilled onions and our signature sauces on a soft potato bun."],
    ["Ready when you are.", "Order online, pay by transfer, collect at Wuse 2 at the time you pick."],
  ];

  return (
    <section ref={scene} className="scene" aria-label="Burger anatomy">
      <div className="scene-sticky">
        <div ref={stage} className="stage" style={{ ["--p" as string]: 0.2 }}>
          <div className="burger" aria-hidden="true">
            {LAYERS.map((l, i) => (
              <div
                key={l.name}
                className={`layer ${l.cls ?? ""}`}
                style={{ ["--i" as string]: i, ["--bg-layer" as string]: l.bg, ["--edge" as string]: l.edge, ["--t" as string]: l.t ?? 12 }}
              />
            ))}
          </div>
          <span className="float-chip chip left-0 top-[12%]" style={{ ["--s" as string]: -90 }}>
            100% halal beef
          </span>
          <span className="float-chip chip right-0 top-[30%]" style={{ ["--s" as string]: -50 }}>
            made fresh daily
          </span>
          <span className="float-chip chip bottom-[14%] left-[6%]" style={{ ["--s" as string]: -130 }}>
            soft potato bun
          </span>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-10 mx-auto max-w-xl px-6 text-center">
          {copy.map(([h, p], i) => (
            <p
              key={h}
              ref={(el) => {
                captions.current[i] = el;
              }}
              className="absolute inset-x-6 bottom-0 transition duration-500 motion-reduce:static motion-reduce:mb-3"
              style={{ opacity: i === 0 ? 1 : 0 }}
            >
              <span className="block font-display text-2xl font-bold text-white sm:text-3xl">{h}</span>
              <span className="mt-1 block text-zinc-300">{p}</span>
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
