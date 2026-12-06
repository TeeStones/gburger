/** GLSL for the burger scene. Plain strings, compiled by three's ShaderMaterial (WebGL2 only). */

export const LAYER_VERT = /* glsl */ `
uniform float uTime;
uniform float uMelt;
uniform float uWobble;
uniform float uReveal;
varying vec3 vPos;
varying vec3 vNW;
varying vec3 vWP;
varying vec3 vCol;

void main() {
  vec3 p = position;
  // cheese drips grow as the slice melts (only when uMelt >= 0)
  if (uMelt >= 0.0 && p.y < -0.03) {
    p.y = -0.03 + (p.y + 0.03) * mix(0.12, 1.0, uMelt);
  }
  // lettuce flutters while falling, then settles to a faint breath
  float w = uWobble * (0.012 + 0.07 * (1.0 - uReveal));
  p.y += w * sin(p.x * 3.2 + uTime * 1.4) * cos(p.z * 3.0 + uTime * 1.1);

  vPos = p;
  vCol = color;
  vNW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const LAYER_FRAG = /* glsl */ `
uniform float uReveal;
uniform float uShine;
uniform float uSpec;
uniform float uSSS;
uniform float uTrans;
uniform float uBump;
uniform float uBumpScale;
uniform float uFres;
uniform float uWet;
uniform vec3 uLightDir;
uniform vec3 uKey;
uniform vec3 uFill;
uniform vec3 uRim;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uTint;
uniform vec3 uEdge;
varying vec3 vPos;
varying vec3 vNW;
varying vec3 vWP;
varying vec3 vCol;

float h31(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vn(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z
  );
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * vn(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s / 0.9375;
}

void main() {
  // --- everything that needs screen-space derivatives happens before any discard ---
  vec3 Ng = normalize(vNW);
  if (!gl_FrontFacing) Ng = -Ng;
  float hgt = fbm(vPos * uBumpScale);
  vec3 dpdx = dFdx(vWP);
  vec3 dpdy = dFdy(vWP);
  float hdx = dFdx(hgt);
  float hdy = dFdy(hgt);
  vec3 r1 = cross(dpdy, Ng);
  vec3 r2 = cross(Ng, dpdx);
  float det = dot(dpdx, r1);
  vec3 N = Ng;
  if (abs(det) > 1e-12) {
    vec3 grad = sign(det) * (hdx * r1 + hdy * r2);
    N = normalize(abs(det) * Ng - uBump * grad);
  }

  // --- dissolve reveal with a hot amber edge ---
  float n = fbm(vPos * 3.5 + 11.0);
  float thr = (1.0 - uReveal) * 1.05 - 0.05;
  if (n < thr) discard;
  float band = 1.0 - smoothstep(0.0, 0.09, n - thr);
  float glow = band * (1.0 - smoothstep(0.8, 1.0, uReveal)) * step(0.001, uReveal);

  // --- lighting: wrapped diffuse, hemispheric ambient, fill, two speculars, fresnel, back-light transmission ---
  vec3 V = normalize(cameraPosition - vWP);
  vec3 L = normalize(uLightDir);
  float ndl = dot(N, L);
  float wrapd = clamp((ndl + uSSS) / (1.0 + uSSS), 0.0, 1.0);
  vec3 alb = pow(vCol, vec3(2.2)) * uTint;
  alb *= mix(0.72, 1.06, hgt);

  vec3 amb = mix(uGround, uSky, N.y * 0.5 + 0.5);
  vec3 col = alb * (uKey * wrapd + amb);
  vec3 L2 = normalize(vec3(-0.85, 0.25, -0.5));
  col += alb * uFill * clamp(dot(N, L2) * 0.5 + 0.5, 0.0, 1.0) * 0.35;

  vec3 Hh = normalize(L + V);
  float nh = max(dot(N, Hh), 0.0);
  float spec = pow(nh, uShine) * uSpec * step(0.0, ndl);
  spec += pow(nh, 260.0) * uWet * (0.6 + 0.8 * vn(vPos * 40.0));
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col += uKey * spec;
  col += uRim * fres * uFres;
  col += uSky * fres * uWet * 0.5;
  float tr = pow(clamp(dot(V, -L), 0.0, 1.0), 2.5) * uTrans;
  col += alb * uKey * tr;
  col += uEdge * glow * 2.4;

  // filmic tone map, then gamma
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

export const FLAT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Dark serving plate with a thin glowing rim. */
export const PLATE_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 c = vUv - 0.5;
  float d = length(c) * 2.0;
  vec3 base = mix(vec3(0.075, 0.075, 0.1), vec3(0.03, 0.03, 0.045), smoothstep(0.0, 1.0, d));
  float ring = smoothstep(0.93, 0.965, d) * (1.0 - smoothstep(0.975, 1.0, d));
  vec3 glow = vec3(1.0, 0.62, 0.15) * ring * (0.8 + 0.2 * sin(uTime * 1.6));
  float sheen = smoothstep(0.7, 0.2, length(c - vec2(-0.12, 0.14)) * 2.0) * 0.06;
  gl_FragColor = vec4(base + glow + sheen, 1.0);
}
`;

/** Soft contact shadow under the burger (no shadow maps needed). */
export const SHADOW_FRAG = /* glsl */ `
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.35, 1.0, d)) * 0.6;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}
`;
