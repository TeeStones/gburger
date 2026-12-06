import * as THREE from "three";
import { LAYER_FRAG, LAYER_VERT } from "./shaders";

export type Shared = {
  uTime: THREE.IUniform<number>;
  uLightDir: THREE.IUniform<THREE.Vector3>;
  uKey: THREE.IUniform<THREE.Vector3>;
  uFill: THREE.IUniform<THREE.Vector3>;
  uRim: THREE.IUniform<THREE.Vector3>;
  uSky: THREE.IUniform<THREE.Vector3>;
  uGround: THREE.IUniform<THREE.Vector3>;
};

export function createShared(): Shared {
  return {
    uTime: { value: 0 },
    uLightDir: { value: new THREE.Vector3(0.5, 0.9, 0.7).normalize() },
    uKey: { value: new THREE.Vector3(2.3, 1.95, 1.55) },
    uFill: { value: new THREE.Vector3(0.45, 0.6, 1.0) },
    uRim: { value: new THREE.Vector3(1.0, 0.7, 0.35) },
    uSky: { value: new THREE.Vector3(0.2, 0.22, 0.3) },
    uGround: { value: new THREE.Vector3(0.12, 0.08, 0.05) },
  };
}

type Params = {
  shine: number;
  spec: number;
  sss: number;
  trans: number;
  bump: number;
  bumpScale: number;
  fres: number;
  wet: number;
  wobble: number;
  melt: boolean;
  tint: [number, number, number];
  edge: [number, number, number];
};

const DEFAULTS: Params = {
  shine: 24,
  spec: 0.15,
  sss: 0.2,
  trans: 0,
  bump: 0.02,
  bumpScale: 12,
  fres: 0.25,
  wet: 0,
  wobble: 0,
  melt: false,
  tint: [1, 1, 1],
  edge: [1, 0.6, 0.15],
};

/** Per-layer look. Tweak freely: higher wet = glossier, higher trans = light glowing through the layer. */
const LAYER_PARAMS: Record<string, Partial<Params>> = {
  bun_bottom: { shine: 18, spec: 0.12, sss: 0.35, bump: 0.03, bumpScale: 16, fres: 0.3 },
  patty: { shine: 12, spec: 0.1, sss: 0.1, bump: 0.06, bumpScale: 10, wet: 0.25, fres: 0.2 },
  cheese_premium: { shine: 40, spec: 0.5, sss: 0.5, trans: 0.35, bump: 0.012, bumpScale: 6, fres: 0.35, wet: 0.2 },
  coleslaw: { shine: 30, spec: 0.35, sss: 0.45, bump: 0.06, bumpScale: 22, wet: 0.15, fres: 0.3 },
  cheese_melted: { shine: 60, spec: 0.7, sss: 0.5, trans: 0.4, bump: 0.01, bumpScale: 5, wet: 0.5, fres: 0.4, melt: true },
  mustard_mayo: { shine: 50, spec: 0.6, sss: 0.3, bump: 0.008, bumpScale: 8, wet: 0.5 },
  onions: { shine: 35, spec: 0.4, sss: 0.3, bump: 0.03, bumpScale: 18, wet: 0.35, fres: 0.3 },
  vinaigrette: { shine: 90, spec: 1.0, sss: 0.2, bump: 0.006, bumpScale: 8, wet: 1.0, fres: 0.5 },
  texmex_chilli: { shine: 25, spec: 0.35, sss: 0.2, bump: 0.05, bumpScale: 20, wet: 0.4 },
  g_sauce: { shine: 60, spec: 0.7, sss: 0.3, bump: 0.008, bumpScale: 8, wet: 0.6 },
  salad: { shine: 45, spec: 0.35, sss: 0.5, trans: 0.55, bump: 0.025, bumpScale: 12, wobble: 1, fres: 0.35, wet: 0.15 },
  bun_top: { shine: 70, spec: 0.5, sss: 0.3, bump: 0.015, bumpScale: 10, wet: 0.25, fres: 0.35 },
  sesame: { shine: 30, spec: 0.25, sss: 0.3, bump: 0, bumpScale: 10 },
};

export function createLayerMaterial(name: string, shared: Shared): THREE.ShaderMaterial {
  const p = { ...DEFAULTS, ...(LAYER_PARAMS[name] ?? {}) };
  return new THREE.ShaderMaterial({
    vertexShader: LAYER_VERT,
    fragmentShader: LAYER_FRAG,
    vertexColors: true,
    side: THREE.DoubleSide,
    uniforms: {
      ...shared,
      uReveal: { value: 1 },
      uMelt: { value: p.melt ? 1 : -1 },
      uWobble: { value: p.wobble },
      uShine: { value: p.shine },
      uSpec: { value: p.spec },
      uSSS: { value: p.sss },
      uTrans: { value: p.trans },
      uBump: { value: p.bump },
      uBumpScale: { value: p.bumpScale },
      uFres: { value: p.fres },
      uWet: { value: p.wet },
      uTint: { value: new THREE.Vector3(...p.tint) },
      uEdge: { value: new THREE.Vector3(...p.edge) },
    },
  });
}
