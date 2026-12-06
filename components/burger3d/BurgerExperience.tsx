"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import BurgerScene from "../BurgerScene";
import { STEPS } from "./config";

// three, R3F, drei, GSAP and Lenis only download when the 3D scene is actually used.
const BurgerStage = dynamic(() => import("./BurgerStage"), { ssr: false, loading: () => null });

type Mode = "checking" | "3d" | "css";

function canRun3D(): boolean {
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
    if (nav.connection?.saveData) return false;
    if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return false;
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("[burger] 3D scene failed, using the CSS version instead.", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Scroll-driven 3D burger build. Falls back to the CSS version when WebGL2 is missing,
 * motion is reduced, data-saver is on, the model fails to load, or the GPU context is lost.
 */
export default function BurgerExperience() {
  const [mode, setMode] = useState<Mode>("checking");
  const [section, setSection] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setMode(canRun3D() ? "3d" : "css");
  }, []);

  if (mode === "css") return <BurgerScene />;

  return (
    <section
      ref={setSection}
      aria-label="How a G Burger is built"
      className="relative"
      style={{ height: mode === "3d" ? "820vh" : "100vh" }}
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(60% 50% at 50% 55%, rgba(255,176,32,0.14), transparent 70%)" }} />
        {mode === "3d" && section && (
          <Boundary onError={() => setMode("css")}>
            <BurgerStage trigger={section} onFail={() => setMode("css")} />
          </Boundary>
        )}
      </div>
      <ol className="sr-only">
        <li>Our burger is built in this order, from the bottom:</li>
        {STEPS.map((s) => (
          <li key={s.id}>{s.title}</li>
        ))}
      </ol>
    </section>
  );
}
