#!/usr/bin/env node
/**
 * Generates public/models/burger.glb, a layered burger with one named node per ingredient.
 * No external assets: every layer is built procedurally (lathe slabs with noise displacement,
 * tori for onions, ellipsoids for sesame and beans), then written as a binary glTF 2.0 file.
 *
 *   node scripts/build-burger-glb.mjs          build + validate
 *   node scripts/build-burger-glb.mjs --check  validate the existing file only
 *
 * Want a hand-modelled burger instead? Export a .glb from Blender with the same node names
 * (bun_bottom, patty, cheese_premium, coleslaw, cheese_melted, mustard_mayo, onions, vinaigrette,
 * texmex_chilli, g_sauce, salad, bun_top) and overwrite public/models/burger.glb. The site code only
 * relies on those names and on each node's rest position.
 */
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../public/models/burger.glb");
const TAU = Math.PI * 2;
// Global detail knobs: lower = smaller file. 0.7 / 1.25 keeps the GLB around 1 MB.
const SEG_K = 0.7;
const RING_K = 1.25;

/* ---------- deterministic randomness and noise ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash3(x, y, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const sm = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, v) => sm(clamp((v - a) / (b - a)));
function vnoise(x, y, z, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = sm(x - ix), fy = sm(y - iy), fz = sm(z - iz);
  const h = (a, b, c) => hash3(ix + a, iy + b, iz + c, seed);
  return mix(
    mix(mix(h(0, 0, 0), h(1, 0, 0), fx), mix(h(0, 1, 0), h(1, 1, 0), fx), fy),
    mix(mix(h(0, 0, 1), h(1, 0, 1), fx), mix(h(0, 1, 1), h(1, 1, 1), fx), fy),
    fz,
  );
}
function fbm(x, y, z, seed = 0, oct = 4) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * f, y * f, z * f, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/* ---------- small vector helpers ---------- */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Right-handed basis (u, n, v = u x n) around a normal, rotated by yaw about n. */
function basis(n, yaw) {
  n = norm3(n);
  const helper = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let u = norm3(cross(n, helper));
  let v = cross(u, n);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  u = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
  v = cross(u, n);
  return { u, n, v };
}
const place = (c, B, x, y, z) => [
  c[0] + B.u[0] * x + B.n[0] * y + B.v[0] * z,
  c[1] + B.u[1] * x + B.n[1] * y + B.v[1] * z,
  c[2] + B.u[2] * x + B.n[2] * y + B.v[2] * z,
];

/* ---------- mesh accumulator ---------- */
class Mesh {
  constructor() {
    this.pos = [];
    this.col = [];
    this.idx = [];
  }
  get count() {
    return this.pos.length / 3;
  }

  /** profile: [{r, y, e}] from the bottom centre, round the rim, to the top centre. */
  addLathe(profile, S, o = {}, off = [0, 0, 0]) {
    S = Math.max(24, Math.round(S * SEG_K));
    const base = this.count;
    const rows = profile.length;
    for (let i = 0; i < rows; i++) {
      const p = profile[i];
      for (let j = 0; j < S; j++) {
        const th = p.r === 0 ? 0 : (j / S) * TAU;
        const c = Math.cos(th), s = Math.sin(th);
        const ctx = { r: p.r, y: p.y, th, e: p.e ?? 0, i, j, x: p.r * c, z: p.r * s };
        let r = p.r * (o.scale ? o.scale(th) : 1);
        let y = p.y;
        const d = o.disp ? o.disp(ctx) : [0, 0];
        if (p.r > 0) r += d[0];
        y += d[1];
        const x = r * c, z = r * s;
        this.pos.push(x + off[0], y + off[1], z + off[2]);
        const col = o.color ? o.color({ ...ctx, x, y, z, rr: r }) : [1, 1, 1];
        this.col.push(col[0], col[1], col[2]);
        if (p.r === 0) {
          // keep pole vertices identical so there is no pinhole
          const k = this.pos.length - 3;
          const first = base + i * S;
          if (j > 0) {
            this.pos[k] = this.pos[first * 3];
            this.pos[k + 1] = this.pos[first * 3 + 1];
            this.pos[k + 2] = this.pos[first * 3 + 2];
          }
        }
      }
    }
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < S; j++) {
        const a = base + i * S + j, c = base + i * S + ((j + 1) % S);
        const b = base + (i + 1) * S + j, d = base + (i + 1) * S + ((j + 1) % S);
        this.idx.push(a, b, c, b, d, c);
      }
    }
  }

  addTorus(center, B, R, rr, squash, nu, nv, color) {
    const base = this.count;
    for (let i = 0; i < nu; i++) {
      const u = (i / nu) * TAU;
      for (let j = 0; j < nv; j++) {
        const v = (j / nv) * TAU;
        const rad = R + rr * Math.cos(v);
        const p = place(center, B, rad * Math.cos(u), rr * Math.sin(v) * squash, rad * Math.sin(u));
        this.pos.push(...p);
        const shade = 0.85 + 0.3 * Math.sin(v * 0.5 + 1) * 0.5;
        this.col.push(color[0] * shade, color[1] * shade, color[2] * shade);
      }
    }
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = base + i * nv + j, c = base + i * nv + ((j + 1) % nv);
        const b = base + ((i + 1) % nu) * nv + j, d = base + ((i + 1) % nu) * nv + ((j + 1) % nv);
        this.idx.push(a, c, b, b, c, d);
      }
    }
  }

  addEllipsoid(center, B, sx, sy, sz, color, nLat = 7, nLon = 10) {
    const base = this.count;
    for (let i = 0; i <= nLat; i++) {
      const th = (i / nLat) * Math.PI;
      for (let j = 0; j < nLon; j++) {
        const ph = (j / nLon) * TAU;
        const p = place(center, B, sx * Math.sin(th) * Math.cos(ph), sy * Math.cos(th), sz * Math.sin(th) * Math.sin(ph));
        this.pos.push(...p);
        this.col.push(...color);
      }
    }
    for (let i = 0; i < nLat; i++) {
      for (let j = 0; j < nLon; j++) {
        const a = base + i * nLon + j, c = base + i * nLon + ((j + 1) % nLon);
        const b = base + (i + 1) * nLon + j, d = base + (i + 1) * nLon + ((j + 1) % nLon);
        this.idx.push(a, c, b, b, c, d);
      }
    }
  }

  finalize() {
    const n = new Float64Array(this.pos.length);
    for (let t = 0; t < this.idx.length; t += 3) {
      const [a, b, c] = [this.idx[t] * 3, this.idx[t + 1] * 3, this.idx[t + 2] * 3];
      const e1 = [this.pos[b] - this.pos[a], this.pos[b + 1] - this.pos[a + 1], this.pos[b + 2] - this.pos[a + 2]];
      const e2 = [this.pos[c] - this.pos[a], this.pos[c + 1] - this.pos[a + 1], this.pos[c + 2] - this.pos[a + 2]];
      const f = cross(e1, e2);
      for (const k of [a, b, c]) {
        n[k] += f[0];
        n[k + 1] += f[1];
        n[k + 2] += f[2];
      }
    }
    for (let k = 0; k < n.length; k += 3) {
      const l = Math.hypot(n[k], n[k + 1], n[k + 2]);
      if (l < 1e-12) {
        n[k] = 0;
        n[k + 1] = 1;
        n[k + 2] = 0;
      } else {
        n[k] /= l;
        n[k + 1] /= l;
        n[k + 2] /= l;
      }
    }
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(n),
      colors: new Float32Array(this.col),
      indices: this.count < 65536 ? padU16(new Uint16Array(this.idx)) : new Uint32Array(this.idx),
      indexCount: this.idx.length,
      indexType: this.count < 65536 ? 5123 : 5125,
    };
  }
}

/** glTF buffer views must stay 4-byte aligned, so pad odd-length Uint16 data with a zero. */
function padU16(a) {
  if (a.length % 2 === 0) return a;
  const b = new Uint16Array(a.length + 1);
  b.set(a);
  return b;
}

function refine(pts, maxLen) {
  maxLen *= RING_K;
  const out = [{ e: 0, ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    const a = { e: 0, ...pts[i - 1] }, b = { e: 0, ...pts[i] };
    const n = Math.max(1, Math.ceil(Math.hypot(b.r - a.r, b.y - a.y) / maxLen));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push({ r: mix(a.r, b.r, t), y: mix(a.y, b.y, t), e: mix(a.e, b.e, t) });
    }
  }
  return out;
}
const P = (r, y, e = 0) => ({ r, y, e });
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/* ---------- the layers (bottom to top) ---------- */
const domeY = (r) => -0.04 + 0.62 * Math.pow(Math.max(0, 1 - (r / 1.03) ** 2), 0.6);

function bunBottom() {
  const m = new Mesh();
  const prof = refine([P(0, -0.14), P(0.9, -0.14), P(0.99, -0.1, 0.3), P(1.03, -0.03, 0.7), P(1.03, 0.05, 0.7), P(0.99, 0.11, 0.4), P(0.9, 0.14), P(0, 0.14)], 0.07);
  m.addLathe(prof, 88, {
    disp: ({ x, y, z, e }) => [0.012 * (fbm(x * 7, y * 7, z * 7, 3) - 0.5) * (0.3 + e), y > 0.1 ? 0.014 * fbm(x * 9, 1, z * 9, 5) : 0],
    color: ({ x, y, z }) => {
      const n = fbm(x * 8, y * 8, z * 8, 11);
      const top = y > 0.125;
      const c = top ? [0.95, 0.8, 0.52] : lerp3([0.78, 0.5, 0.2], [0.94, 0.68, 0.32], clamp((y + 0.14) / 0.2));
      return mul3(c, 0.88 + 0.24 * n);
    },
  });
  return { name: "bun_bottom", mesh: m, y0: -0.14, y1: 0.14, ov: 0.012 };
}

function patty() {
  const m = new Mesh();
  const prof = refine([P(0, -0.065), P(0.9, -0.065), P(1.03, -0.05, 0.6), P(1.08, 0, 1), P(1.06, 0.04, 0.8), P(1.0, 0.065, 0.3), P(0, 0.07)], 0.06);
  m.addLathe(prof, 112, {
    disp: ({ x, y, z, th, e }) => {
      const rag = (fbm(Math.cos(th) * 5, y * 18, Math.sin(th) * 5, 7, 4) - 0.5) * 0.11 * e;
      const lace = y > 0.03 ? 0.034 * (fbm(x * 5, 2, z * 5, 9, 4) - 0.5) + 0.012 * Math.abs(vnoise(x * 18, 3, z * 18, 2) - 0.5) : 0;
      return [rag, lace];
    },
    color: ({ x, y, z, e }) => {
      const n = fbm(x * 9, y * 9, z * 9, 21);
      const crust = 0.55 + 0.7 * n - 0.25 * e;
      return mul3([0.34, 0.17, 0.09], clamp(crust, 0.35, 1.3));
    },
  });
  return { name: "patty", mesh: m, y0: -0.065, y1: 0.065, ov: 0.02 };
}

function cheesePremium() {
  const m = new Mesh();
  const prof = refine([P(0, -0.015), P(0.9, -0.015), P(0.96, -0.01, 1), P(0.96, 0.01, 1), P(0.9, 0.015), P(0, 0.015)], 0.06);
  m.addLathe(prof, 128, {
    scale: (th) => 1 + 0.75 * (1 / Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th))) - 1) * 0.62,
    disp: ({ x, z, rr }) => {
      const R = Math.hypot(x, z);
      const droop = -0.42 * Math.pow(Math.max(0, R - 0.82), 2);
      return [0, droop + 0.01 * (fbm(x * 3, 1, z * 3, 4) - 0.5)];
    },
    color: ({ x, z }) => mul3([1.0, 0.72, 0.13], 0.92 + 0.14 * fbm(x * 5, 1, z * 5, 8)),
  });
  return { name: "cheese_premium", mesh: m, y0: -0.015, y1: 0.015, ov: 0.0 };
}

function coleslaw() {
  const m = new Mesh();
  const prof = refine([P(0, -0.05), P(0.85, -0.05), P(0.93, 0, 0.8), P(0.9, 0.06, 0.8), P(0.7, 0.1), P(0.35, 0.12), P(0, 0.13)], 0.05);
  m.addLathe(prof, 96, {
    disp: ({ x, y, z, th, e }) => {
      const lump = y > 0 ? 0.055 * (fbm(x * 4, 3, z * 4, 31) - 0.5) + 0.03 * Math.abs(vnoise(x * 11, 5, z * 11, 33) - 0.5) : 0;
      const rag = (fbm(Math.cos(th) * 4, 2, Math.sin(th) * 4, 35) - 0.5) * 0.14 * e;
      return [rag, lump];
    },
    color: ({ x, y, z }) => {
      const n = fbm(x * 7, y * 7, z * 7, 41);
      const fleck = vnoise(x * 16, y * 16, z * 16, 43);
      let c = lerp3([0.95, 0.92, 0.76], [0.8, 0.9, 0.55], smoothstep(0.35, 0.75, n));
      if (fleck > 0.8) c = lerp3(c, [1.0, 0.55, 0.18], 0.85);
      return c;
    },
  });
  return { name: "coleslaw", mesh: m, y0: -0.05, y1: 0.12, ov: 0.03 };
}

function cheeseMelted() {
  const m = new Mesh();
  const prof = refine([P(0, -0.03), P(0.82, -0.03), P(0.95, -0.025, 0.7), P(1.0, 0, 1), P(0.97, 0.03, 0.9), P(0.9, 0.04), P(0, 0.045)], 0.05);
  m.addLathe(prof, 128, {
    disp: ({ x, z, th, e, y }) => {
      const lobe = Math.pow(Math.max(0, 0.5 + 0.5 * Math.sin(th * 5 + 0.7) + 0.45 * (vnoise(Math.cos(th) * 2, 7, Math.sin(th) * 2, 51) - 0.5)), 5);
      const drip = -0.22 * e * lobe * (y <= 0.005 ? 1 : 0.5);
      return [0.05 * e * lobe, drip + 0.012 * (fbm(x * 4, 2, z * 4, 52) - 0.5)];
    },
    color: ({ x, z, e }) => mul3([1.0, 0.7, 0.1], 0.93 + 0.12 * fbm(x * 5, 2, z * 5, 53) + 0.04 * e),
  });
  return { name: "cheese_melted", mesh: m, y0: -0.03, y1: 0.04, ov: 0.01 };
}

function mustardMayo() {
  const m = new Mesh();
  const prof = refine([P(0, -0.02), P(0.8, -0.02), P(0.86, 0, 1), P(0.8, 0.02), P(0, 0.02)], 0.035);
  m.addLathe(prof, 112, {
    scale: (th) => 1 + 0.07 * Math.sin(5 * th + 1) + 0.04 * Math.sin(9 * th),
    disp: ({ x, z, r, th, y }) => [0, y > 0 && r > 0.05 ? 0.017 * Math.sin(r * 27 + th * 2) + 0.008 * (fbm(x * 6, 1, z * 6, 61) - 0.5) : 0],
    color: ({ x, z }) => mul3([0.98, 0.84, 0.36], 0.93 + 0.12 * fbm(x * 6, 4, z * 6, 62)),
  });
  return { name: "mustard_mayo", mesh: m, y0: -0.02, y1: 0.02, ov: 0.0 };
}

function onions() {
  const m = new Mesh();
  const r = rng(71);
  const placed = [];
  let guard = 0;
  while (placed.length < 17 && guard++ < 400) {
    const ang = r() * TAU, rad = Math.sqrt(r()) * 0.74;
    const R = 0.12 + r() * 0.13;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < (p.R + R) * 0.62)) continue;
    placed.push({ x, z, R });
  }
  placed.forEach((p, k) => {
    const rr = 0.026 + r() * 0.016;
    const B = basis([(r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5], r() * TAU);
    const char = r() < 0.35 ? 0.62 : 1;
    const c = mul3([0.8, 0.5, 0.15], char * (0.85 + 0.3 * r()));
    m.addTorus([p.x, 0.04 + 0.02 * r() + (k % 3) * 0.008, p.z], B, p.R, rr, 0.75, 36, 10, c);
  });
  return { name: "onions", mesh: m, y0: 0, y1: 0.085, ov: 0.015 };
}

function vinaigrette() {
  const m = new Mesh();
  const prof = refine([P(0, -0.012), P(0.72, -0.012), P(0.78, 0, 1), P(0.72, 0.012), P(0, 0.014)], 0.04);
  m.addLathe(prof, 96, {
    scale: (th) => 0.9 + 0.2 * vnoise(Math.cos(th) * 1.6 + 5, 3, Math.sin(th) * 1.6, 81),
    disp: ({ x, z, y }) => [0, y > 0 ? 0.018 * Math.max(0, fbm(x * 9, 2, z * 9, 82) - 0.5) * 4 : 0],
    color: ({ x, z }) => {
      const fleck = vnoise(x * 22, 1, z * 22, 83);
      return fleck > 0.78 ? [0.22, 0.5, 0.16] : mul3([0.86, 0.76, 0.34], 0.92 + 0.14 * fbm(x * 5, 1, z * 5, 84));
    },
  });
  return { name: "vinaigrette", mesh: m, y0: -0.012, y1: 0.014, ov: 0.0 };
}

function texmex() {
  const m = new Mesh();
  const r = rng(91);
  const prof = refine([P(0, -0.04), P(0.68, -0.04), P(0.76, -0.01, 1), P(0.72, 0.04, 0.8), P(0.5, 0.07), P(0, 0.09)], 0.05);
  m.addLathe(prof, 96, {
    disp: ({ x, y, z, th, e }) => [(fbm(Math.cos(th) * 4, 3, Math.sin(th) * 4, 92) - 0.5) * 0.12 * e, y > 0 ? 0.04 * (fbm(x * 6, 4, z * 6, 93) - 0.5) : 0],
    color: ({ x, y, z }) => {
      const n = fbm(x * 12, y * 12, z * 12, 94);
      return lerp3([0.46, 0.12, 0.05], [0.8, 0.28, 0.1], n);
    },
  });
  for (let i = 0; i < 38; i++) {
    const ang = r() * TAU, rad = Math.sqrt(r()) * 0.66;
    const B = basis([(r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4], r() * TAU);
    const kind = r();
    const col = kind < 0.45 ? [0.32, 0.12, 0.07] : kind < 0.75 ? [0.7, 0.14, 0.07] : [0.22, 0.4, 0.12];
    const s = 0.04 + r() * 0.03;
    m.addEllipsoid([Math.cos(ang) * rad, 0.065 + 0.03 * r(), Math.sin(ang) * rad], B, s * 1.25, s * 0.8, s * 0.9, col, 6, 8);
  }
  return { name: "texmex_chilli", mesh: m, y0: -0.04, y1: 0.1, ov: 0.02 };
}

function gSauce() {
  const m = new Mesh();
  const prof = refine([P(0, -0.012), P(0.58, -0.012), P(0.64, 0.004, 1), P(0.58, 0.02), P(0, 0.022)], 0.032);
  m.addLathe(prof, 112, {
    scale: (th) => 1 + 0.08 * Math.sin(4 * th + 2) + 0.05 * Math.sin(7 * th),
    disp: ({ r, th, y }) => [0, y > 0 && r > 0.04 ? 0.02 * Math.max(0, Math.sin(r * 30 - 2 * th)) : 0],
    color: ({ r, th }) => mul3([0.97, 0.45, 0.18], 0.92 + 0.14 * Math.sin(r * 30 - 2 * th)),
  });
  return { name: "g_sauce", mesh: m, y0: -0.012, y1: 0.022, ov: 0.0 };
}

function salad() {
  const m = new Mesh();
  const prof = refine([P(0, -0.01), P(0.5, -0.01), P(0.9, -0.01, 0.5), P(1.12, 0, 1), P(1.12, 0.02, 1), P(0.9, 0.012, 0.5), P(0.5, 0.01), P(0, 0.01)], 0.05);
  m.addLathe(prof, 144, {
    disp: ({ x, z, r, th, e }) => {
      const amp = 0.065 * smoothstep(0.3, 1.1, r) + 0.015;
      const w = Math.sin(th * 9 + r * 3) + 0.55 * Math.sin(th * 17 - r * 5);
      return [0.05 * (fbm(Math.cos(th) * 3, 1, Math.sin(th) * 3, 101) - 0.5) * e, amp * w * 0.6 + 0.02 * (fbm(x * 6, 1, z * 6, 102) - 0.5)];
    },
    color: ({ x, z, r }) => {
      const vein = Math.abs(Math.sin(Math.atan2(z, x) * 7)) < 0.08 ? 1.12 : 1;
      return mul3(lerp3([0.34, 0.66, 0.16], [0.62, 0.88, 0.32], smoothstep(0.2, 1.1, r)), vein * (0.9 + 0.2 * fbm(x * 6, 1, z * 6, 103)));
    },
  });
  for (const [ox, oz] of [[0.36, 0.1], [-0.4, -0.3]]) {
    const tprof = refine([P(0, -0.018), P(0.3, -0.018), P(0.34, -0.01, 1), P(0.34, 0.01, 1), P(0.3, 0.018), P(0, 0.018)], 0.04);
    m.addLathe(tprof, 40, {
      color: ({ r, y }) => (y > 0.012 && r > 0.1 && r < 0.2 ? [0.96, 0.55, 0.32] : [0.86, 0.13, 0.08]),
    }, [ox, 0.085, oz]);
  }
  return { name: "salad", mesh: m, y0: -0.01, y1: 0.1, ov: 0.03 };
}

function bunTop() {
  const m = new Mesh();
  const dome = [];
  for (const rr of [1.03, 1.0, 0.96, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0]) dome.push(P(rr, domeY(rr), rr > 0.9 ? 0.5 : 0));
  const prof = refine([P(0, -0.12), P(0.9, -0.12), P(0.98, -0.1, 0.4), ...dome], 0.07);
  m.addLathe(prof, 96, {
    disp: ({ x, y, z }) => [0, y > -0.04 ? 0.012 * (fbm(x * 8, y * 8, z * 8, 111) - 0.5) : 0],
    color: ({ x, y, z }) => {
      const n = fbm(x * 8, y * 8, z * 8, 112);
      const t = clamp((y + 0.12) / 0.74);
      const c = y <= -0.115 ? [0.95, 0.82, 0.55] : lerp3([0.93, 0.68, 0.34], [0.7, 0.34, 0.09], Math.pow(t, 0.8));
      return mul3(c, 0.9 + 0.2 * n);
    },
  });
  // sesame seeds sit on the dome, tilted to the slope
  const sesame = new Mesh();
  const r = rng(121);
  for (let i = 0; i < 64; i++) {
    const ang = r() * TAU, rad = Math.sqrt(r()) * 0.84;
    const slope = (domeY(rad + 0.01) - domeY(Math.max(0, rad - 0.01))) / 0.02;
    const n = [-slope * Math.cos(ang), 1, -slope * Math.sin(ang)];
    const B = basis(n, r() * TAU);
    sesame.addEllipsoid([Math.cos(ang) * rad, domeY(rad) + 0.004, Math.sin(ang) * rad], B, 0.048, 0.02, 0.028, [0.97, 0.9, 0.72], 5, 8);
  }
  return { name: "bun_top", mesh: m, y0: -0.12, y1: 0.62, ov: 0, child: { name: "sesame", mesh: sesame } };
}

/* ---------- GLB writer ---------- */
function writeGLB(layers) {
  const chunks = [];
  const bufferViews = [], accessors = [], meshes = [], nodes = [];
  let offset = 0;
  const push = (typed, target) => {
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target });
    chunks.push(buf);
    offset += buf.length; // all arrays are multiples of 4 bytes
    return bufferViews.length - 1;
  };
  const addMesh = (name, mesh) => {
    const g = mesh.finalize();
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < g.positions.length; i += 3)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], g.positions[i + k]);
        max[k] = Math.max(max[k], g.positions[i + k]);
      }
    const acc = (bv, componentType, count, type, extra = {}) => {
      accessors.push({ bufferView: bv, componentType, count, type, ...extra });
      return accessors.length - 1;
    };
    const aPos = acc(push(g.positions, 34962), 5126, g.positions.length / 3, "VEC3", { min, max });
    const aNor = acc(push(g.normals, 34962), 5126, g.normals.length / 3, "VEC3");
    const aCol = acc(push(g.colors, 34962), 5126, g.colors.length / 3, "VEC3");
    const aIdx = acc(push(g.indices, 34963), g.indexType, g.indexCount, "SCALAR");
    meshes.push({ name, primitives: [{ attributes: { POSITION: aPos, NORMAL: aNor, COLOR_0: aCol }, indices: aIdx, material: 0, mode: 4 }] });
    return meshes.length - 1;
  };

  const rootChildren = [];
  nodes.push({ name: "burger", children: rootChildren });
  let cursor = 0;
  layers.forEach((L, order) => {
    const y = cursor - L.y0;
    const node = { name: L.name, mesh: addMesh(L.name, L.mesh), translation: [0, +y.toFixed(5), 0], extras: { order } };
    nodes.push(node);
    const idx = nodes.length - 1;
    rootChildren.push(idx);
    if (L.child) {
      node.children = [nodes.length];
      nodes.push({ name: L.child.name, mesh: addMesh(L.child.name, L.child.mesh) });
    }
    cursor += L.y1 - L.y0 - L.ov;
  });
  // cursor was reduced by the last overlap only; total height is informational
  const json = {
    asset: { version: "2.0", generator: "gburger build-burger-glb.mjs" },
    scene: 0,
    scenes: [{ name: "burger", nodes: [0] }],
    nodes,
    meshes,
    materials: [{ name: "placeholder", pbrMetallicFactor: 0, roughnessFactor: 1 }],
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const binPad = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4, 0)]);
  const total = 12 + 8 + jsonBuf.length + 8 + binPad.length;
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binPad.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, jsonBuf, bh, binPad]);
}

/* ---------- validation ---------- */
const REQUIRED = ["bun_bottom", "patty", "cheese_premium", "coleslaw", "cheese_melted", "mustard_mayo", "onions", "vinaigrette", "texmex_chilli", "g_sauce", "salad", "bun_top", "sesame"];
function validate(file) {
  const buf = readFileSync(file);
  const fail = (m) => {
    console.error("GLB validation failed:", m);
    process.exit(1);
  };
  if (buf.readUInt32LE(0) !== 0x46546c67) fail("bad magic");
  if (buf.readUInt32LE(4) !== 2) fail("not glTF 2");
  if (buf.readUInt32LE(8) !== buf.length) fail("length header mismatch");
  const jl = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) fail("first chunk is not JSON");
  const json = JSON.parse(buf.subarray(20, 20 + jl).toString("utf8"));
  const bo = 20 + jl;
  const bl = buf.readUInt32LE(bo);
  if (buf.readUInt32LE(bo + 4) !== 0x004e4942) fail("second chunk is not BIN");
  const bin = buf.subarray(bo + 8, bo + 8 + bl);
  if (json.buffers[0].byteLength > bin.length) fail("buffer shorter than declared");
  const names = json.nodes.map((n) => n.name);
  for (const n of REQUIRED) if (!names.includes(n)) fail(`missing node ${n}`);
  let tris = 0, verts = 0, bad = 0;
  const rows = [];
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    const prim = json.meshes[node.mesh].primitives[0];
    const A = (k) => json.accessors[k];
    const view = (a) => json.bufferViews[a.bufferView];
    const pa = A(prim.attributes.POSITION), na = A(prim.attributes.NORMAL), ia = A(prim.indices), ca = A(prim.attributes.COLOR_0);
    if (na.count !== pa.count || ca.count !== pa.count) fail(`${node.name}: attribute counts differ`);
    const P = new Float32Array(bin.buffer, bin.byteOffset + view(pa).byteOffset, pa.count * 3);
    const N = new Float32Array(bin.buffer, bin.byteOffset + view(na).byteOffset, na.count * 3);
    const I = ia.componentType === 5123 ? new Uint16Array(bin.buffer, bin.byteOffset + view(ia).byteOffset, ia.count) : new Uint32Array(bin.buffer, bin.byteOffset + view(ia).byteOffset, ia.count);
    for (const v of P) if (!Number.isFinite(v)) fail(`${node.name}: NaN position`);
    for (let k = 0; k < N.length; k += 3) {
      const l = Math.hypot(N[k], N[k + 1], N[k + 2]);
      if (!(l > 0.99 && l < 1.01)) fail(`${node.name}: non-unit normal`);
    }
    let degenerate = 0, outward = 0, total = 0;
    for (let t = 0; t < I.length; t += 3) {
      if (I[t] >= pa.count || I[t + 1] >= pa.count || I[t + 2] >= pa.count) fail(`${node.name}: index out of range`);
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
      const f = cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
      const area = Math.hypot(...f);
      if (area < 1e-12) degenerate++;
      else {
        total++;
        // face normal should agree with its (smoothed) vertex normals
        const d = (f[0] * (N[a] + N[b] + N[c]) + f[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + f[2] * (N[a + 2] + N[b + 2] + N[c + 2])) / area;
        if (d > 0) outward++;
      }
    }
    bad += degenerate;
    tris += I.length / 3;
    verts += pa.count;
    const agree = total ? outward / total : 1;
    if (agree < 0.97) fail(`${node.name}: only ${(agree * 100).toFixed(1)}% of faces agree with their normals (winding)`);
    rows.push(`${node.name.padEnd(15)} verts ${String(pa.count).padStart(6)}  tris ${String(I.length / 3).padStart(6)}  y ${node.translation ? node.translation[1].toFixed(3) : "child"}  winding ${(agree * 100).toFixed(1)}%`);
  }
  console.log(rows.join("\n"));
  console.log(`\nOK  ${(buf.length / 1024).toFixed(0)} KB, ${verts} vertices, ${tris} triangles (${bad} degenerate pole triangles), ${names.length} nodes`);
}

/* ---------- main ---------- */
if (process.argv.includes("--check")) {
  if (!existsSync(OUT)) {
    console.error("No file at", OUT);
    process.exit(1);
  }
  validate(OUT);
} else {
  const layers = [bunBottom(), patty(), cheesePremium(), coleslaw(), cheeseMelted(), mustardMayo(), onions(), vinaigrette(), texmex(), gSauce(), salad(), bunTop()];
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, writeGLB(layers));
  console.log("Wrote", OUT);
  validate(OUT);
}
