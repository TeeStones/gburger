"use client";

import "./lenis.css";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { AdaptiveDpr, PerformanceMonitor, useGLTF, useProgress } from "@react-three/drei";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { FINALE, MODEL_URL, STEPS, T, TOP_LEVEL, captionIndex, makeRig, type Rig } from "./config";
import { createLayerMaterial, createShared, type Shared } from "./materials";
import { FLAT_VERT, PLATE_FRAG, SHADOW_FRAG } from "./shaders";

useGLTF.preload(MODEL_URL);

const DROP = 2.2;
const { damp, smoothstep } = THREE.MathUtils;

/* ------------------------------------------------------------------ 3D scene */

function Burger({ rig, shared, pointer, coarse }: { rig: Rig; shared: Shared; pointer: React.RefObject<{ x: number; y: number }>; coarse: boolean }) {
  const { scene } = useGLTF(MODEL_URL);
  const root = useMemo(() => scene.clone(true), [scene]);
  const group = useRef<THREE.Group>(null);
  const mats = useRef(new Map<string, THREE.ShaderMaterial>());
  const tops = useRef(new Map<string, { obj: THREE.Object3D; rest: number }>());
  const cur = useRef<number[]>(STEPS.map((_, i) => (i === 0 ? 1 : 0)));
  const cam = useRef({ dist: rig.dist, elev: rig.elev, look: rig.look, x: 0 });

  useLayoutEffect(() => {
    const m = mats.current;
    const t = tops.current;
    m.clear();
    t.clear();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      (mesh.material as THREE.Material).dispose();
      const mat = createLayerMaterial(mesh.name, shared);
      mesh.material = mat;
      m.set(mesh.name, mat);
    });
    TOP_LEVEL.forEach((name) => {
      const obj = root.getObjectByName(name);
      if (obj) t.set(name, { obj, rest: obj.position.y });
      else console.warn(`[burger] node "${name}" not found in ${MODEL_URL}`);
    });
    return () => {
      m.forEach((mat) => mat.dispose());
    };
  }, [root, shared]);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    shared.uTime.value += dt;

    // ---- layers ----
    STEPS.forEach((step, i) => {
      const target = rig.l[i] ?? 0;
      let e = damp(cur.current[i], target, 9, dt);
      if (Math.abs(e - target) < 0.0005) e = target;
      cur.current[i] = e;
      const reveal = smoothstep(e, 0, 0.7);
      for (const name of step.nodes) {
        const mat = mats.current.get(name);
        if (mat) {
          mat.uniforms.uReveal.value = reveal;
          if (name === "cheese_melted") mat.uniforms.uMelt.value = smoothstep(e, 0.75, 1);
        }
        const t = tops.current.get(name);
        if (!t) continue;
        t.obj.visible = e > 0.002;
        t.obj.position.y = t.rest + DROP * (1 - e);
        t.obj.rotation.y = (i % 2 ? 1 : -1) * (1 - e) * (1 - e) * 1.6;
        // impact squash just before settling; the patty arrives as a thick ball and gets smashed flat
        const hit = Math.exp(-(((e - 0.94) / 0.045) ** 2));
        let sy = 1 - 0.07 * hit;
        let sxz = 1 + 0.03 * hit;
        if (name === "patty") {
          const k = smoothstep(e, 0.55, 0.95);
          sy *= 1.55 - 0.55 * k;
          sxz *= 0.8 + 0.2 * k;
        }
        t.obj.scale.set(sxz, sy, sxz);
      }
    });

    // ---- spin, tilt, camera ----
    g.rotation.y = damp(g.rotation.y, rig.spin, 6, dt);
    const px = coarse ? 0 : pointer.current.x;
    const py = coarse ? 0 : pointer.current.y;
    g.rotation.x = damp(g.rotation.x, -py * 0.06, 4, dt);

    const c = cam.current;
    c.dist = damp(c.dist, rig.dist, 6, dt);
    c.elev = damp(c.elev, rig.elev, 6, dt);
    c.look = damp(c.look, rig.look, 6, dt);
    c.x = damp(c.x, px * 0.35, 3, dt);
    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / state.size.height;
    const portrait = aspect < 1;
    const fit = portrait ? 1 + (1 - aspect) * 0.95 : 1;
    camera.position.set(c.x, c.elev, c.dist * fit);
    camera.lookAt(0, c.look - (portrait ? 0.3 : 0.12), 0);
  });

  return (
    <group ref={group}>
      <primitive object={root} />
    </group>
  );
}

function Plate({ shared }: { shared: Shared }) {
  const uniforms = useMemo(() => ({ uTime: shared.uTime }), [shared]);
  return (
    <group>
      <mesh position={[0, -0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.85, 96]} />
        <shaderMaterial vertexShader={FLAT_VERT} fragmentShader={PLATE_FRAG} uniforms={uniforms} />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 3.4]} />
        <shaderMaterial vertexShader={FLAT_VERT} fragmentShader={SHADOW_FRAG} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ stage (canvas + scroll wiring + captions) */

export default function BurgerStage({ trigger, onFail }: { trigger: HTMLElement; onFail: () => void }) {
  const rig = useRef<Rig>(makeRig());
  const shared = useMemo(() => createShared(), []);
  const pointer = useRef({ x: 0, y: 0 });
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(true);
  const coarse = useMemo(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches, []);
  const [dpr, setDpr] = useState(coarse ? 1.25 : 1.5);
  const { active, progress } = useProgress();

  // GSAP timeline scrubbed by ScrollTrigger, with Lenis smoothing the scroll itself
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on("scroll", () => ScrollTrigger.update());
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const r = rig.current;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
          onUpdate: (self) => setStep((prev) => {
            const next = captionIndex(self.progress * T.total);
            return next === prev ? prev : next;
          }),
        },
      });
      tl.fromTo(r, { dist: 6.6, elev: 1.7 }, { dist: 5.7, elev: 1.4, duration: T.intro, ease: "power2.out" }, 0);
      for (let k = 1; k < STEPS.length; k++) {
        tl.fromTo(r.l, { [k]: 0 }, { [k]: 1, duration: T.stepLen, ease: "power3.out" }, T.stepStart(k));
      }
      tl.fromTo(r, { look: 0.3 }, { look: 0.85, duration: T.finale - T.intro, ease: "power1.inOut" }, T.intro);
      tl.to(r, { dist: 5.2, elev: 0.55, look: 0.8, duration: T.total - T.finale, ease: "power2.inOut" }, T.finale);
      tl.fromTo(r, { spin: 0 }, { spin: Math.PI * 3, duration: T.total }, 0);
    });
    const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 150);

    return () => {
      window.clearTimeout(refresh);
      ctx.revert();
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, [trigger]);

  // pointer parallax (desktop) and pausing the render loop when the section is off-screen
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    if (!coarse) window.addEventListener("pointermove", onMove, { passive: true });
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "200px" });
    io.observe(trigger);
    return () => {
      window.removeEventListener("pointermove", onMove);
      io.disconnect();
    };
  }, [trigger, coarse]);

  const finale = step === FINALE;
  const current = STEPS[Math.min(step, STEPS.length - 1)];

  return (
    <div className="absolute inset-0">
      <div className="pointer-events-none absolute inset-0" style={{ touchAction: "pan-y" }}>
        <Canvas
          dpr={dpr}
          frameloop={visible ? "always" : "never"}
          camera={{ fov: 32, near: 0.1, far: 50, position: [0, 1.7, 6.6] }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
            gl.domElement.addEventListener("webglcontextlost", (e) => {
              e.preventDefault();
              onFail();
            });
          }}
        >
          <PerformanceMonitor onChange={({ factor }) => setDpr(Math.round((0.75 + (coarse ? 0.75 : 1.25) * factor) * 10) / 10)} />
          <AdaptiveDpr />
          <Plate shared={shared} />
          <Burger rig={rig.current} shared={shared} pointer={pointer} coarse={coarse} />
        </Canvas>
      </div>

      {active && (
        <div className="absolute inset-0 grid place-items-center text-sm text-zinc-300" role="status">
          Firing up the grill… {Math.round(progress)}%
        </div>
      )}

      {/* progress rail (desktop) */}
      <ol className="pointer-events-none absolute left-6 top-1/2 hidden -translate-y-1/2 space-y-2 lg:block" aria-hidden="true">
        {STEPS.map((s, i) => (
          <li key={s.id} className={`flex items-center gap-3 text-xs transition-colors duration-300 ${i === step ? "text-white" : i < step || finale ? "text-zinc-400" : "text-zinc-600"}`}>
            <span className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-8 bg-amber-glow" : i < step || finale ? "w-3 bg-amber-glow/60" : "w-3 bg-white/15"}`} />
            {s.title}
          </li>
        ))}
      </ol>

      {/* caption */}
      <div className="pointer-events-none absolute inset-x-0 bottom-8 mx-auto max-w-xl px-6 text-center" aria-hidden={!finale}>
        {finale ? (
          <div key="finale" className="animate-[fadeUp_.5s_ease-out_both]">
            <p className="font-display text-3xl font-bold sm:text-4xl">Built fresh. Ready for pickup.</p>
            <Link href="/menu" className="btn-primary pointer-events-auto mt-4 inline-flex">
              Order for pickup
            </Link>
          </div>
        ) : (
          <div key={current.id} className="animate-[fadeUp_.5s_ease-out_both]" aria-hidden="true">
            <p className="text-xs uppercase tracking-[0.2em] text-amber-glow">
              {String(step + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">{current.title}</p>
            <p className="mt-1 text-zinc-300">{current.text}</p>
          </div>
        )}
      </div>
    </div>
  );
}
