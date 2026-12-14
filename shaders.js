// shaders.js — all GLSL for the transformation, as ES-module strings (no extra file fetches, works with any static server).
// Output is written in display space (no tone mapping) so the hex palette matches Agent 1's ivory / dusty pink / muted gold.
import { PATH } from './config.js';
const f = n => Number(n).toFixed(4);

/* ------------------------------------------------------------------ dust / formation particles */
export const particleVert = /* glsl */`
uniform float uTime, uD0, uD1, uG0, uGdur, uE0, uE1, uM0, uM1;
uniform vec3  uCenter;
uniform float uCountNorm;
uniform float uPixelScale, uSize, uMaxSize, uFocus, uAperture, uGlow, uMaster, uFogDensity, uMoteAmt, uAmbient;
attribute vec4 aSeed;   // 4 random numbers
attribute vec4 aInfo;   // x: group selector (<.36 mote, >.74 ring), y: release time 0..1, z: size, w: palette
varying vec3 vColor; varying float vAlpha;

const vec3 IVORY = vec3(0.953, 0.918, 0.843);
const vec3 PINK  = vec3(0.847, 0.631, 0.659);
const vec3 GOLD  = vec3(0.95, 0.74, 0.36);

// Shared luminous formation: a swirling oblate orb with a tilted halo ring (inner layers spin faster).
vec3 formPoint(vec4 sd, float sel, float time) {
  float th = sd.x * 6.2831853 + time * (0.35 + 0.55 / (0.6 + sd.y * 2.0));
  vec3 p;
  if (sel > 0.74) {
    float rr = 0.62 + 0.40 * sd.y;
    p = vec3(cos(th) * rr, (sd.z - 0.5) * 0.05, sin(th) * rr);
    float c = cos(0.45), s = sin(0.45);
    p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  } else {
    float ph = acos(2.0 * sd.z - 1.0);
    float rs = 0.27 + 0.23 * sd.y;
    p = rs * vec3(sin(ph) * cos(th), cos(ph) * 0.9, sin(ph) * sin(th));
  }
  return p * (1.0 + 0.05 * sin(time * 2.3 + sd.w * 12.0));
}

void main() {
  vec3 start = position;                          // a real point on a real letter surface (world space)
  float tRel = mix(uD0, uD1, aInfo.y);            // when this particle's letter lets go
  float life = uTime - tRel;
  float L = max(life, 0.0);
  bool isMote = aInfo.x < 0.36;

  // 1) pre-release: some particles hover as glowing motes around the characters
  float T0 = min(uTime, tRel);
  float rad = isMote ? (0.03 + 0.20 * aSeed.z) * smoothstep(0.0, 3.0, T0 - uM0) : 0.0;
  float ha = T0 * (0.4 + 0.8 * aSeed.x) + aSeed.y * 6.2831853;
  vec3 base = start + vec3(cos(ha) * rad, sin(T0 * 0.7 + aSeed.w * 20.0) * rad * 0.8 + rad * 0.4, sin(ha) * rad);
  float moteIn = smoothstep(0.0, 1.0, (uTime - uM0 - aSeed.w * (uM1 - uM0)) / 1.6);
  float appear = smoothstep(-0.25, 0.2, life);
  float alpha = max(isMote ? moteIn * uMoteAmt * 0.6 : 0.0, appear);

  // 2) dissolution: dust lifts off the letter, drifts and turbulates
  vec3 rel0 = start - uCenter;
  vec3 outDir = normalize(rel0 + vec3(0.0001));
  vec3 rnd = aSeed.xyz * 2.0 - 1.0;
  vec3 dir = normalize(outDir * 0.35 + rnd * 0.9 + vec3(0.0, 0.55, 0.0));
  float k = 1.0 - exp(-L * ${f(PATH.driftRate)});
  float dist = 0.55 + 1.5 * aSeed.z * aSeed.z;
  vec3 turb = vec3(sin(L * 1.7 + aSeed.x * 40.0), sin(L * 2.3 + aSeed.y * 40.0), sin(L * 1.3 + aSeed.z * 40.0)) * ${f(PATH.turbulence)} * k;
  vec3 dpos = base + dir * dist * k + turb + vec3(0.0, 0.25 * k, 0.0);

  // 3) merging: spiral towards the shared formation
  float gs = max(tRel + ${f(PATH.gatherDelay)}, uG0) + aSeed.w * ${f(PATH.gatherJitter)};
  float gt = clamp((uTime - gs) / uGdur, 0.0, 1.0);
  float g = gt * gt * (3.0 - 2.0 * gt);
  vec3 rel = dpos - uCenter;
  float ang = g * (${f(PATH.swirlBase)} + ${f(PATH.swirlRand)} * aSeed.x);
  float ca = cos(ang), sa = sin(ang);
  rel.xz = vec2(ca * rel.x + sa * rel.z, -sa * rel.x + ca * rel.z);
  vec3 form = formPoint(aSeed, aInfo.x, uTime);
  rel = mix(rel, form, pow(g, 1.3));
  rel += sin(g * 3.14159) * 0.22 * vec3(sin(uTime * 1.1 + aSeed.x * 30.0), sin(uTime * 0.9 + aSeed.y * 30.0), cos(uTime * 1.3 + aSeed.z * 30.0));

  // 4) emergence: the formation blooms into slowly drifting golden dust
  float eT = clamp((uTime - uE0 - aSeed.w * (uE1 - uE0) * 0.8) / 7.0, 0.0, 1.0);
  float ee = 1.0 - pow(1.0 - eT, 2.5);
  vec3 bd = normalize(form + rnd * 0.7 + vec3(0.0, 0.15, 0.0));
  rel += bd * ee * (1.0 + 9.0 * aSeed.z * aSeed.z);
  rel += ee * 0.35 * vec3(sin(uTime * 0.23 + aSeed.x * 20.0), sin(uTime * 0.19 + aSeed.y * 20.0), sin(uTime * 0.21 + aSeed.z * 20.0));
  vec3 pos = uCenter + rel;

  // colour: ivory / dusty pink / gold per particle, converging on a warm gold-pink as it merges
  float cs = aInfo.w;
  vec3 baseCol = cs < 0.42 ? IVORY : (cs < 0.72 ? PINK : GOLD);
  vec3 col = mix(baseCol, mix(vec3(1.0, 0.60, 0.20), vec3(0.95, 0.42, 0.55), aSeed.y * 0.75), g * 0.95);   // saturated gold→dusty-pink so additive overlap stays warm, not white
  float heat = exp(-L * 1.3);
  col *= 0.8 + 0.9 * heat + 0.55 * uGlow * g * (1.0 - ee);
  alpha *= (0.78 + 0.22 * sin(uTime * (2.5 + aSeed.x * 5.0) + aSeed.y * 50.0)) * mix(1.0, uAmbient, smoothstep(0.0, 0.9, ee)) * mix(1.0, 0.5, g * (1.0 - ee));

  // projection, cheap depth-of-field (bigger + dimmer away from the focus plane), atmosphere
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float d = max(-mv.z, 0.05);
  float coc = clamp(abs(d - uFocus) * uAperture, 0.0, 1.5);
  float size = uSize * aInfo.z * (0.55 + 0.45 * appear) * (1.0 + 0.15 * g) * (1.0 + 1.8 * coc);
  alpha *= exp(-pow(uFogDensity * d, 2.0)) / (1.0 + 1.6 * coc * coc) * uMaster * smoothstep(0.15, 0.6, d) * 0.62 * uCountNorm;
  gl_PointSize = clamp(size * uPixelScale / d, 1.5, uMaxSize);
  vColor = col; vAlpha = alpha;
  if (alpha < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }
  else gl_Position = projectionMatrix * mv;
}`;

export const softPointFrag = /* glsl */`
varying vec3 vColor; varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 6.0), halo = exp(-r2 * 2.2) * 0.45;
  gl_FragColor = vec4(vColor * (1.0 + core * 0.6), (core + halo) * vAlpha);
}`;

/* ------------------------------------------------------------------ glowing butterfly trails */
export const trailVert = /* glsl */`
attribute float aA; attribute float aS; attribute vec3 aC;
uniform float uCountNorm;
uniform float uPixelScale, uSize, uMaxSize, uMaster, uFogDensity;
varying vec3 vColor; varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = max(-mv.z, 0.05);
  float a = aA * uMaster * exp(-pow(uFogDensity * 0.6 * d, 2.0)) * smoothstep(0.2, 0.8, d);
  gl_PointSize = clamp(uSize * aS * uPixelScale / d, 1.0, uMaxSize);
  vColor = aC; vAlpha = a;
  if (a < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }
  else gl_Position = projectionMatrix * mv;
}`;

/* ------------------------------------------------------------------ distant star dust ("universe") */
export const starVert = /* glsl */`
attribute float aS; uniform float uTime, uAmt, uPx; varying float vA;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float tw = 0.65 + 0.35 * sin(uTime * (0.8 + aS * 2.0) + aS * 100.0);
  vA = uAmt * tw * (0.3 + 0.7 * aS);
  gl_PointSize = (1.0 + 1.8 * aS) * uPx;
}`;
export const starFrag = /* glsl */`
varying float vA;
void main() {
  vec2 c = gl_PointCoord - 0.5; float r2 = dot(c, c) * 4.0; if (r2 > 1.0) discard;
  gl_FragColor = vec4(vec3(0.93, 0.9, 0.84), exp(-r2 * 3.5) * vA);
}`;

/* ------------------------------------------------------------------ 3D butterflies (instanced, GPU flapping) */
export const butterflyVert = /* glsl */`
attribute float aPart;   // 0 body, 1 forewing, 2 hindwing, 3 antenna
attribute vec2  aWuv;    // wing coordinates: s root→tip, t trailing→leading edge
attribute vec4  aB;      // per instance: phase, beat frequency (Hz), glide seed, spawn time
attribute vec4  aCol1;   // per instance: main colour rgb, glow
attribute vec3  aCol2;   // per instance: accent colour
uniform float uTime, uFlapTime;
varying vec2 vUv; varying float vPart, vGlow, vSpawn; varying vec3 vN, vWorld, vC1, vC2;

void main() {
  vec3 p = position, n = normal;
  float age = uTime - aB.w;
  float unfold = smoothstep(0.0, 1.7, age);
  float ph = uFlapTime * 6.2831853 * aB.y + aB.x;
  // flap–flap–glide rhythm: a slow envelope sometimes lets the wings rest half open
  float amp = mix(0.28, 1.0, smoothstep(-0.25, 0.5, sin(uTime * 0.23 * (0.6 + aB.z) + aB.x * 5.0)));
  if (aPart > 0.5 && aPart < 2.5) {
    float side = p.x >= 0.0 ? 1.0 : -1.0;
    float r = abs(p.x);
    float hind = aPart > 1.5 ? 1.0 : 0.0;
    float lag = 0.55 * aWuv.x + 0.45 * hind;                    // tips lag the roots, hindwings lag the forewings
    float fl = sin(ph - lag) + 0.22 * sin(2.0 * (ph - lag) + 0.9);
    float th = mix(1.55, 0.42 + 0.95 * amp * fl, unfold);       // newborn wings start folded upright
    float cth = cos(th), sth = sin(th);
    float b = p.y - 0.11 * r * r * (0.5 + 0.5 * fl) * unfold;   // slight cupping that breathes with the beat
    p = vec3(side * (r * cth - b * sth), r * sth + b * cth, p.z + 0.03 * r * sin(ph - lag * 2.0) * unfold);
    n = vec3(-side * sth, cth, 0.0);
  }
  p.y += 0.018 * sin(ph * 2.0 + 1.0) * amp;                     // body bobs with the beat
  mat4 M = modelMatrix * instanceMatrix;
  vec4 wp = M * vec4(p, 1.0);
  vWorld = wp.xyz; vN = normalize(mat3(M) * n);
  vUv = aWuv; vPart = aPart; vGlow = aCol1.a; vC1 = aCol1.rgb; vC2 = aCol2;
  vSpawn = age < 0.0 ? 0.0 : 1.0 - smoothstep(0.0, 1.8, age);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const butterflyFrag = /* glsl */`
uniform vec3 uLightDir, uFogColor; uniform float uFogDensity, uMaster, uGlowAmt;
varying vec2 vUv; varying float vPart, vGlow, vSpawn; varying vec3 vN, vWorld, vC1, vC2;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorld);
  float nd = abs(dot(N, uLightDir));
  vec3 col; float alpha;
  if (vPart < 0.5 || vPart > 2.5) {                               // body + antennae: warm, mostly opaque
    col = mix(vC2 * 0.55, vec3(0.20, 0.14, 0.10), 0.55) * (0.45 + 0.8 * nd) + vC1 * 0.12 * vGlow * uGlowAmt;
    alpha = 1.0;
  } else {                                                         // translucent patterned wings
    float s = vUv.x, t = vUv.y;
    float edge = max(smoothstep(0.80, 1.0, s), max(smoothstep(0.84, 1.0, t), smoothstep(0.16, 0.0, t)));
    float vein = smoothstep(0.40, 0.5, abs(fract(t * 5.0 + s * (vPart > 1.5 ? -0.8 : 1.2)) - 0.5));
    vec2 f = fract(vec2(s * 4.5, t * 3.0)) - 0.5;
    float spot = smoothstep(0.22, 0.10, length(f)) * step(0.45, s) * step(s, 0.92) * step(0.12, t) * step(t, 0.88);
    vec3 base = mix(vC1, mix(vC1, vC2, 0.7), smoothstep(0.0, 0.9, s));
    base = mix(base, vC2, edge * 0.8);
    base = mix(base, vec3(1.0, 0.97, 0.9), vein * 0.22);
    base = mix(base, vC2 * 1.15, spot * 0.7);
    float trans = pow(max(0.0, dot(-V, uLightDir) * 0.5 + 0.5), 2.0);    // light shining through the wing
    col = base * (0.5 + 0.6 * nd) + base * trans * 0.45;
    col += vC1 * vGlow * uGlowAmt * (0.16 + 0.55 * pow(1.0 - abs(dot(N, V)), 2.0));
    alpha = mix(0.60, 0.95, clamp(vein * 0.6 + edge * 0.8 + spot, 0.0, 1.0));
    alpha *= 1.0 - 0.55 * smoothstep(0.93, 1.0, max(s, max(t, 1.0 - t)));
  }
  col += vec3(1.0, 0.85, 0.6) * vSpawn * 0.7;                      // golden flash at birth
  float dd = distance(cameraPosition, vWorld);
  float ff = 1.0 - exp(-pow(uFogDensity * dd, 2.0));               // same midnight atmosphere as Agent 1's fog (lighter)
  col = mix(col, uFogColor, ff * 0.85);
  gl_FragColor = vec4(col, alpha * (1.0 - ff * 0.5) * uMaster);
}`;
