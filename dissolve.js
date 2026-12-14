// dissolve.js — takes over Agent 1's instanced typography once the transformation starts.
//
// Agent 1 stores every body as InstancedMesh(es) of a real extruded word (KRITIKA / CINDRELLA / MUSHKU / BHONDU).
// We read the transforms that are ACTUALLY rendered (instanceMatrix, in mesh-local space; mesh.matrixWorld gives world),
// snapshot them, then drive each instance along the same drift → swirl → formation path as the GPU dust, so the real
// letters tumble apart, shrink into the luminous formation and shed particles sampled from their true surfaces.
import * as THREE from 'three';
import { PATH } from './config.js';

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/** Same orb + halo-ring formation as the GPU shader (formPoint). Writes into o = [x,y,z]. */
export function formPoint(sx, sy, sz, sw, sel, time, o) {
  const th = sx * 6.2831853 + time * (0.35 + 0.55 / (0.6 + sy * 2.0));
  let x, y, z;
  if (sel > 0.74) {
    const rr = 0.62 + 0.40 * sy; x = Math.cos(th) * rr; y = (sz - 0.5) * 0.05; z = Math.sin(th) * rr;
    const c = Math.cos(0.45), s = Math.sin(0.45), y2 = y * c - z * s; z = y * s + z * c; y = y2;
  } else {
    const ph = Math.acos(2 * sz - 1), rs = 0.27 + 0.23 * sy;
    x = rs * Math.sin(ph) * Math.cos(th); y = rs * Math.cos(ph) * 0.9; z = rs * Math.sin(ph) * Math.sin(th);
  }
  const m = 1 + 0.05 * Math.sin(time * 2.3 + sw * 12.0);
  o[0] = x * m; o[1] = y * m; o[2] = z * m;
}

function compose(a, o, px, py, pz, x, y, z, w, s) {
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  a[o] = (1 - (yy + zz)) * s; a[o + 1] = (xy + wz) * s; a[o + 2] = (xz - wy) * s; a[o + 3] = 0;
  a[o + 4] = (xy - wz) * s; a[o + 5] = (1 - (xx + zz)) * s; a[o + 6] = (yz + wx) * s; a[o + 7] = 0;
  a[o + 8] = (xz + wy) * s; a[o + 9] = (yz - wx) * s; a[o + 10] = (1 - (xx + yy)) * s; a[o + 11] = 0;
  a[o + 12] = px; a[o + 13] = py; a[o + 14] = pz; a[o + 15] = 1;
}

/** Area-weighted random surface points of a BufferGeometry (the real letter strokes). */
function sampleSurface(geo, count, rnd) {
  const P = geo.attributes.position.array, I = geo.index ? geo.index.array : null;
  const nTri = I ? I.length / 3 : P.length / 9, cum = new Float64Array(nTri);
  const v = k => { const i = I ? I[k] : k; return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; };
  let tot = 0;
  for (let t = 0; t < nTri; t++) {
    const a = v(t * 3), b = v(t * 3 + 1), c = v(t * 3 + 2);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    tot += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); cum[t] = tot;
  }
  const out = new Float32Array(count * 3);
  for (let n = 0; n < count; n++) {
    const target = rnd() * tot; let lo = 0, hi = nTri - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid; }
    const a = v(lo * 3), b = v(lo * 3 + 1), c = v(lo * 3 + 2); let r1 = rnd(), r2 = rnd(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    for (let k = 0; k < 3; k++) out[n * 3 + k] = a[k] + r1 * (b[k] - a[k]) + r2 * (c[k] - a[k]);
  }
  return out;
}

export class Dissolver {
  /** @param chars result of getCharacters(); @param center world-space gathering point (THREE.Vector3) */
  constructor(chars, center, rnd) {
    this.center = center.clone(); this.entries = []; this.frozen = false; this.ordered = false; this.visible = true;
    this.shadowPlanes = []; this._tmp = [0, 0, 0]; this._m = new THREE.Matrix4(); this._p = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
    Object.values(chars).forEach((c, ci) => {
      for (const { mesh, items } of c.meshes) {
        const n = items.length, seed = new Float32Array(n * 4);
        for (let i = 0; i < seed.length; i++) seed[i] = rnd();
        this.entries.push({ ci, char: c, mesh, n, seed, snap: new Float32Array(n * 8), rel: new Float32Array(n),
          world: new THREE.Matrix4(), inv: new THREE.Matrix4(), cl: new THREE.Vector3(), samples: sampleSurface(mesh.geometry, 640, rnd) });
      }
      for (const ch of c.group.children) if (ch.isMesh && !ch.isInstancedMesh && ch.geometry.type === 'PlaneGeometry') this.shadowPlanes.push({ mesh: ch, opacity: ch.material.opacity });
    });
    this.total = this.entries.reduce((a, e) => a + e.n, 0);
  }

  /** Copy the currently rendered instance transforms (call every frame until the dissolution starts). */
  snapshot() {
    const m = this._m, p = this._p, q = this._q, s = this._s;
    for (const e of this.entries) {
      e.world.copy(e.mesh.matrixWorld); e.inv.copy(e.world).invert(); e.cl.copy(this.center).applyMatrix4(e.inv);
      const a = e.mesh.instanceMatrix.array, o = e.snap;
      for (let i = 0; i < e.n; i++) {
        m.fromArray(a, i * 16).decompose(p, q, s);
        const k = i * 8; o[k] = p.x; o[k + 1] = p.y; o[k + 2] = p.z; o[k + 3] = q.x; o[k + 4] = q.y; o[k + 5] = q.z; o[k + 6] = q.w; o[k + 7] = s.x;
      }
    }
    if (!this.ordered) this._assignRelease();
  }

  /** Release order: outermost letters first, coherent-noise ragged edge, the heart of the hug last; characters slightly staggered. */
  _assignRelease() {
    const v = this._p, raw = []; let dmax = 1e-6, lo = 1e9, hi = -1e9;
    for (const e of this.entries) for (let i = 0; i < e.n; i++) {
      const k = i * 8; v.set(e.snap[k], e.snap[k + 1], e.snap[k + 2]).applyMatrix4(e.world);
      const d = v.distanceTo(this.center); dmax = Math.max(dmax, d);
      const coh = 0.5 + 0.25 * Math.sin(v.x * 7.3 + v.y * 5.1) + 0.25 * Math.sin(v.z * 9.7 - v.y * 6.3 + 1.3);
      raw.push([d, coh]);
    }
    let n = 0; const stag = [0, 0.05, 0.1];
    for (const e of this.entries) for (let i = 0; i < e.n; i++, n++) {
      const [d, coh] = raw[n], noise = 0.6 * coh + 0.4 * e.seed[i * 4 + 3];
      const r = 0.55 * (1 - d / dmax) + 0.45 * noise + stag[e.ci]; e.rel[i] = r; lo = Math.min(lo, r); hi = Math.max(hi, r);
    }
    for (const e of this.entries) for (let i = 0; i < e.n; i++) e.rel[i] = (e.rel[i] - lo) / (hi - lo);
    this.ordered = true;
  }

  /** World-space point on the surface of instance i (local sample index `pt`), using the frozen snapshot. */
  surfacePoint(e, i, pt, out) {
    const k = i * 8, s = e.snap[k + 7], S = e.samples, vx = S[pt * 3] * s, vy = S[pt * 3 + 1] * s, vz = S[pt * 3 + 2] * s;
    const qx = e.snap[k + 3], qy = e.snap[k + 4], qz = e.snap[k + 5], qw = e.snap[k + 6];
    const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
    const lx = e.snap[k] + vx + qw * tx + (qy * tz - qz * ty), ly = e.snap[k + 1] + vy + qw * ty + (qz * tx - qx * tz), lz = e.snap[k + 2] + vz + qw * tz + (qx * ty - qy * tx);
    const w = e.world.elements;
    out[0] = w[0] * lx + w[4] * ly + w[8] * lz + w[12]; out[1] = w[1] * lx + w[5] * ly + w[9] * lz + w[13]; out[2] = w[2] * lx + w[6] * ly + w[10] * lz + w[14];
  }

  /** Move the real letter instances. Returns the number still visible. Must run AFTER renderCharacters(). */
  apply(t, TL) {
    const D0 = TL.pauseEnd, D1 = TL.dissolveEnd, G0 = TL.gatherStart, Gd = TL.gatherDur, o3 = this._tmp;
    let alive = 0;
    for (const e of this.entries) {
      const a = e.mesh.instanceMatrix.array, S = e.snap, sd = e.seed, c = e.cl;
      for (let i = 0; i < e.n; i++) {
        const k = i * 8, j = i * 16, si = i * 4;
        let px = S[k], py = S[k + 1], pz = S[k + 2];
        const qx = S[k + 3], qy = S[k + 4], qz = S[k + 5], qw = S[k + 6], sc = S[k + 7];
        const tRel = D0 + e.rel[i] * (D1 - D0), life = t - tRel;
        if (life <= 0) {                                              // still part of the body: tremble just before letting go
          const w = 1 - clamp01(-life / 0.9); const tr = 0.0035 * w * w;
          compose(a, j, px + tr * Math.sin(t * 47 + i * 1.7), py + tr * Math.sin(t * 53 + i * 2.3), pz + tr * Math.sin(t * 41 + i * 0.9), qx, qy, qz, qw, sc); alive++; continue;
        }
        const k1 = 1 - Math.exp(-life * PATH.driftRate);
        let rx = px - c.x, ry = py - c.y, rz = pz - c.z; const rl = Math.hypot(rx, ry, rz) + 1e-4;
        const n0 = sd[si] * 2 - 1, n1 = sd[si + 1] * 2 - 1, n2 = sd[si + 2] * 2 - 1;
        let dx = rx / rl * 0.35 + n0 * 0.9, dy = ry / rl * 0.35 + n1 * 0.9 + 0.55, dz = rz / rl * 0.35 + n2 * 0.9;
        const dl = Math.hypot(dx, dy, dz) + 1e-6, dist = (0.55 + 1.5 * sd[si + 2] * sd[si + 2]) * 0.6;
        dx = dx / dl * dist * k1; dy = dy / dl * dist * k1; dz = dz / dl * dist * k1;
        const tb = PATH.turbulence * k1;
        px += dx + Math.sin(life * 1.7 + sd[si] * 40) * tb; py += dy + 0.25 * k1 + Math.sin(life * 2.3 + sd[si + 1] * 40) * tb; pz += dz + Math.sin(life * 1.3 + sd[si + 2] * 40) * tb;
        const gs = Math.max(tRel + PATH.gatherDelay, G0) + sd[si + 3] * PATH.gatherJitter;
        const gt = clamp01((t - gs) / Gd), g = gt * gt * (3 - 2 * gt);
        rx = px - c.x; ry = py - c.y; rz = pz - c.z;
        const ang = g * (PATH.swirlBase + PATH.swirlRand * sd[si]), ca = Math.cos(ang), sa = Math.sin(ang);
        const rx2 = ca * rx + sa * rz, rz2 = -sa * rx + ca * rz; rx = rx2; rz = rz2;
        formPoint(sd[si], sd[si + 1], sd[si + 2], sd[si + 3], sd[si + 3], t, o3);
        const gm = Math.pow(g, 1.3), wob = Math.sin(g * 3.14159) * 0.22;
        rx += (o3[0] * 0.85 - rx) * gm + wob * Math.sin(t * 1.1 + sd[si] * 30); ry += (o3[1] * 0.85 - ry) * gm + wob * Math.sin(t * 0.9 + sd[si + 1] * 30); rz += (o3[2] * 0.85 - rz) * gm + wob * Math.cos(t * 1.3 + sd[si + 2] * 30);
        const scale = sc * (1 - 0.25 * k1) * (1 - sstep(0.5, 0.98, g));
        if (scale < 1e-4) { a.fill(0, j, j + 16); continue; }
        // tumble: slow start, eased by the drift
        let ax = n0, ay = n1, az = n2; const al = Math.hypot(ax, ay, az) + 1e-6; ax /= al; ay /= al; az /= al;
        const th = (1.5 + 3.5 * sd[si + 1]) * life * k1 * 0.5, sh = Math.sin(th), ch = Math.cos(th), tx = ax * sh, ty = ay * sh, tz = az * sh;
        const ox = ch * qx + tx * qw + ty * qz - tz * qy, oy = ch * qy - tx * qz + ty * qw + tz * qx, oz = ch * qz + tx * qy - ty * qx + tz * qw, ow = ch * qw - tx * qx - ty * qy - tz * qz;
        compose(a, j, c.x + rx, c.y + ry, c.z + rz, ox, oy, oz, ow, scale); alive++;
      }
      e.mesh.instanceMatrix.needsUpdate = true;
    }
    return alive;
  }

  /** Glow, contact-shadow fade and visibility around the dissolution; restores everything when t is before it. */
  present(t, TL, alive) {
    const glow = 0.7 * sstep(1.0, TL.pauseEnd + 1.0, t) * (1 - sstep(TL.dissolveEnd, TL.mergeEnd, t)) * (1 + 0.25 * Math.sin(t * 3.2));
    const fade = 1 - sstep(TL.pauseEnd + 1.5, TL.dissolveEnd + 3, t);
    const vis = alive > 0 || t < TL.pauseEnd;
    for (const e of this.entries) { e.char.material.emissiveIntensity = (e.char.baseE ?? 0.25) + glow; e.mesh.visible = vis; }
    for (const s of this.shadowPlanes) { s.mesh.material.opacity = s.opacity * fade; s.mesh.visible = fade > 0.002; }
    this.visible = vis;
  }

  restore() {
    for (const e of this.entries) e.mesh.visible = true;
    for (const s of this.shadowPlanes) { s.mesh.material.opacity = s.opacity; s.mesh.visible = true; }
    this.visible = true;
  }
}
