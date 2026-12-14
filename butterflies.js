// butterflies.js — an instanced swarm of real 3D butterflies (one draw call) with GPU wing flapping,
// organic analytic flight paths (stateless: position = f(time)), a 3D heart assembled from the flyers themselves,
// and delicate glowing trails (one more draw call).
import * as THREE from 'three';
import { createButterflyGeometry } from './butterflyGeometry.js';
import { butterflyVert, butterflyFrag, trailVert, softPointFrag } from './shaders.js';
import { PALETTE } from './config.js';

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const sm = x => { x = clamp01(x); return x * x * (3 - 2 * x); };

// The eight butterfly colourways requested: [name, main, accent] in display space. Main = body of the wing, accent = rim, spots and tail.
// Every colour is light and soft so it glows against the midnight universe.
export const BUTTERFLY_COLOURS = [
  ['pearl white',   [0.95, 0.96, 1.00], [0.76, 0.84, 0.97]],
  ['ivory',         [0.98, 0.93, 0.80], [0.88, 0.78, 0.58]],
  ['blush pink',    [1.00, 0.76, 0.82], [0.92, 0.55, 0.68]],
  ['dusty rose',    [0.84, 0.54, 0.62], [0.95, 0.74, 0.76]],
  ['lavender',      [0.72, 0.62, 0.95], [0.50, 0.40, 0.84]],
  ['pale lilac',    [0.86, 0.78, 0.98], [0.68, 0.56, 0.90]],
  ['champagne gold',[0.96, 0.82, 0.52], [0.82, 0.62, 0.28]],
  ['soft blue',     [0.56, 0.75, 1.00], [0.36, 0.54, 0.92]],
];

/** Unit-width 3D heart: outline curve, shell-heavy fill, puffed in depth. Returns Float32Array(M*3) in [-.5,.5] units. */
export function makeHeartSlots(M, rnd) {
  const out = new Float32Array(M * 3), shell = Math.round(M * 0.62);
  const ol = t => [16 * Math.pow(Math.sin(t), 3) / 32, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 32];
  for (let m = 0; m < M; m++) {
    let t, rho;
    if (m < shell) { t = Math.PI * 2 * (m + rnd() * 0.8) / shell; rho = 0.9 + 0.1 * rnd(); }
    else { t = rnd() * Math.PI * 2; rho = 0.15 + 0.7 * Math.sqrt(rnd()); }
    const [x, y] = ol(t), cx = 0, cy = 0.02;
    out[m * 3] = cx + rho * (x - cx); out[m * 3 + 1] = cy + rho * (y - cy);
    out[m * 3 + 2] = (rnd() * 2 - 1) * 0.21 * Math.sqrt(Math.max(0, 1 - rho * rho)) + (rnd() - 0.5) * 0.02;
  }
  return out;
}

export class ButterflySwarm {
  /**
   * @param q quality preset  @param TL timeline  @param stage {center,heartCenter,heartWidth}
   * @param camAt (t) => {pos:Vector3,target:Vector3}  pure camera-path query (used to aim the fly-by butterflies)
   */
  constructor(q, TL, stage, rnd, camAt) {
    const N = this.N = q.butterflies, C = this.C = new THREE.Vector3(...stage.center), H = this.H = new THREE.Vector3(...stage.heartCenter);
    this.heartWidth = stage.heartWidth; this.flapTime = 0; this.alive = 0;
    const f32 = n => new Float32Array(n);
    this.spawn = f32(N); this.size = f32(N); this.dir = f32(N * 3); this.axis = f32(N * 3); this.D = f32(N); this.tb = f32(N); this.curve = f32(N);
    this.fo = f32(N * 3); this.w = f32(N * 18); this.hIdx = new Int16Array(N).fill(-1);
    const camHero = new THREE.Vector3(H.x, H.y + 0.2, H.z + 9);
    const toCam = camHero.clone().sub(C).normalize(), v = new THREE.Vector3(), ax = new THREE.Vector3(), tmp = new THREE.Vector3();
    const flyby = new Set(); const nFly = Math.min(14, Math.round(N * 0.055));
    while (flyby.size < nFly) flyby.add(Math.floor(N * (0.12 + 0.55 * rnd())));

    for (let i = 0; i < N; i++) {
      // staggered hatching: slow at first, then a steady stream
      this.spawn[i] = TL.butterflySpawnStart + (TL.butterflySpawnEnd - TL.butterflySpawnStart) * Math.pow((i + rnd()) / N, 1.25);
      const r = rnd();
      this.size[i] = i < 6 ? 0.38 + rnd() * 0.17 : r < 0.07 ? 0.52 + rnd() * 0.18 : r < 0.38 ? 0.34 + rnd() * 0.12 : 0.20 + rnd() * 0.12;
      const cr = rnd(), cls = flyby.has(i) ? 3 : cr < 0.22 ? 0 : cr < 0.42 ? 1 : cr < 0.62 ? 4 : 2;   // 0 near the viewer, 1 far background, 4 far all around (sides, above, behind), 2 mid-space everywhere
      let D;
      if (cls === 3) {                                  // aimed at the lens: arrives near the camera at its own moment
        const tArr = TL.emergeEnd + rnd() * (TL.fillEnd - TL.emergeEnd - 1);
        const tb = Math.max(4.5, tArr - this.spawn[i]), cam = camAt(this.spawn[i] + tb);
        const fwd = cam.target.clone().sub(cam.pos).normalize(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
        const anchor = cam.pos.clone().addScaledVector(fwd, 1.6 + rnd() * 1.4).addScaledVector(right, (rnd() - 0.5) * 2.2).add(tmp.set(0, (rnd() - 0.4) * 1.1, 0));
        v.copy(anchor).sub(C); D = v.length(); v.normalize(); this.tb[i] = tb;
      } else if (cls === 0) {                           // towards the camera (and past it)
        v.set(rnd() - 0.5, (rnd() - 0.3) * 0.5, rnd() - 0.5).multiplyScalar(0.55).add(toCam).normalize(); D = 4 + rnd() * 8; this.tb[i] = 6 + D * 0.3 + rnd() * 2;
      } else if (cls === 1) {                           // off into the distance
        v.set((rnd() - 0.5) * 1.8, rnd() * 0.6, -1).normalize(); D = 14 + rnd() * 26; this.tb[i] = 7 + D * 0.17 + rnd() * 2.5;
      } else if (cls === 4) {                           // the whole sphere of the universe: left, right, high, low and behind the lens
        v.set(rnd() * 2 - 1, rnd() * 1.15 - 0.12, rnd() * 2 - 1).normalize(); D = 14 + rnd() * 20; this.tb[i] = 8 + D * 0.2 + rnd() * 3;
      } else {                                          // everywhere else, biased upwards
        v.set(rnd() * 2 - 1, rnd() * 1.1 - 0.15, rnd() * 2 - 1).normalize(); D = 3 + rnd() * 15; this.tb[i] = 6 + D * 0.3 + rnd() * 2.5;
      }
      this.D[i] = D; this.dir.set([v.x, v.y, v.z], i * 3);
      ax.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(v).normalize(); this.axis.set([ax.x, ax.y, ax.z], i * 3);
      this.curve[i] = (rnd() - 0.5) * 2.2;
      const rr = Math.cbrt(rnd()) * 0.25; tmp.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(rr); this.fo.set([tmp.x, tmp.y, tmp.z], i * 3);
      const A = (0.8 + rnd() * 2.2) * (0.75 + D * 0.045), b = i * 18;                         // wander: two harmonics per axis
      for (let k = 0; k < 3; k++) { const sc = k === 1 ? 0.55 : 1, o = b + k * 6;
        this.w[o] = A * sc; this.w[o + 1] = 0.35 + rnd() * 0.6; this.w[o + 2] = rnd() * 6.283; this.w[o + 3] = A * sc * 0.4; this.w[o + 4] = 0.8 + rnd() * 0.9; this.w[o + 5] = rnd() * 6.283; }
    }

    // ---- heart membership + timings
    const M = this.M = Math.min(q.heart, N); this.slot = makeHeartSlots(M, rnd);
    this.hs = f32(M); this.hd = f32(M); this.ss = f32(M); this.sd = f32(M); this.arc = f32(M); this.slotFwd = f32(M * 3); this.jit = f32(M * 3);
    const order = Array.from({ length: N }, (_, i) => i).sort(() => rnd() - 0.5);
    const span = TL.heartArriveEnd - TL.fillEnd, hold = TL.heartHoldEnd, scat = TL.heartScatterEnd - TL.heartHoldEnd;
    for (let m = 0; m < M; m++) {
      this.hIdx[order[m]] = m;
      this.hs[m] = TL.fillEnd + rnd() * 0.4 * span; this.hd[m] = 0.5 * span + rnd() * 0.1 * span;
      this.ss[m] = hold + rnd() * 0.3 * scat; this.sd[m] = 0.6 * scat + rnd() * 0.1 * scat;
      this.arc[m] = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.9);
      const a = (rnd() - 0.5) * 2.4; this.slotFwd.set([Math.sin(a), Math.cos(a), 0], m * 3); this.jit.set([rnd() * 6.28, rnd() * 6.28, rnd() * 6.28], m * 3);
    }

    // ---- colours: shuffled round-robin so all eight appear everywhere (the heart members are picked from a shuffled order, so the heart is multicoloured too)
    this.colourOf = new Uint8Array(N); { const cyc = Array.from({ length: N }, (_, i) => i % BUTTERFLY_COLOURS.length); for (let i = N - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [cyc[i], cyc[k]] = [cyc[k], cyc[i]]; } cyc.forEach((c, i) => { this.colourOf[i] = c; }); }

    // ---- mesh
    const geo = createButterflyGeometry({ wingS: q.wingS, wingT: q.wingT });
    const aB = new Float32Array(N * 4), c1 = new Float32Array(N * 4), c2 = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const sz = this.size[i], freq = Math.min(4.2, Math.max(1.4, 1.6 + (0.3 - sz) * 7 + rnd() * 0.8));
      aB.set([rnd() * 6.283, freq, rnd(), this.spawn[i]], i * 4);
      const [, m, a] = BUTTERFLY_COLOURS[this.colourOf[i]], j = 0.94 + 0.12 * rnd();
      c1.set([m[0] * j, m[1] * j, m[2] * j, i < 6 ? 1.5 : 0.85 + rnd() * 0.7], i * 4); c2.set([a[0] * j, a[1] * j, a[2] * j], i * 3);
    }
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4)); geo.setAttribute('aCol1', new THREE.InstancedBufferAttribute(c1, 4)); geo.setAttribute('aCol2', new THREE.InstancedBufferAttribute(c2, 3));
    this.geometry = geo;
    this.uniforms = { uTime: { value: 0 }, uFlapTime: { value: 0 }, uLightDir: { value: new THREE.Vector3(-3, 7, 5).normalize() }, uFogColor: { value: new THREE.Vector3(0.027, 0.051, 0.141) },
      uFogDensity: { value: 0.025 }, uMaster: { value: 1 }, uGlowAmt: { value: 1 } };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: butterflyVert, fragmentShader: butterflyFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, this.material, N); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.name = 'transformation-butterflies';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.visible = false;

    // ---- trails: K history samples per trail butterfly, evaluated analytically (no state)
    const T = this.T = Math.min(q.trailBflies, N), K = this.K = q.trailLen;
    this.trailIdx = Array.from({ length: T }, (_, k) => Math.floor((k + 0.5) * N / T));
    const tp = new Float32Array(T * K * 3), ta = new Float32Array(T * K), ts = new Float32Array(T * K), tc = new Float32Array(T * K * 3);
    this.trailIdx.forEach((bi, k) => { const gold = rnd() < 0.6; const col = gold ? PALETTE.glowGold : PALETTE.glowPink;
      for (let s = 0; s < K; s++) { const n = k * K + s; ts[n] = (0.045 + 0.03 * rnd()) * (1 - 0.6 * s / K) * (0.7 + this.size[bi] * 1.6); tc.set(col, n * 3); } });
    const tg = new THREE.BufferGeometry();
    this.tPos = new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage); this.tA = new THREE.BufferAttribute(ta, 1).setUsage(THREE.DynamicDrawUsage);
    tg.setAttribute('position', this.tPos); tg.setAttribute('aA', this.tA); tg.setAttribute('aS', new THREE.BufferAttribute(ts, 1)); tg.setAttribute('aC', new THREE.BufferAttribute(tc, 3));
    tg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); tg.setDrawRange(0, 0); this.trailGeo = tg;
    this.tU = { uPixelScale: { value: 700 }, uSize: { value: 1 }, uMaxSize: { value: 48 }, uMaster: { value: 1 }, uFogDensity: { value: 0.025 } };
    this.trailMat = new THREE.ShaderMaterial({ uniforms: this.tU, vertexShader: trailVert, fragmentShader: softPointFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.trails = new THREE.Points(tg, this.trailMat); this.trails.frustumCulled = false; this.trails.renderOrder = 11; this.trails.visible = false; this.trails.name = 'transformation-trails';
    this._o = [0, 0, 0]; this._p0 = [0, 0, 0]; this._pm = [0, 0, 0]; this._pp = [0, 0, 0]; this._hw = 0;
  }

  /** Organic free flight: curved outward arc + two-harmonic wander + gentle floor. Writes o=[x,y,z]. */
  freePos(i, t, o) {
    const C = this.C, age = t - this.spawn[i], tb = this.tb[i];
    const e = sm(age / tb), d = this.dir, ax = this.axis, ang = this.curve[i] * e, c = Math.cos(ang), s = Math.sin(ang);
    const dx = d[i * 3], dy = d[i * 3 + 1], dz = d[i * 3 + 2], kx = ax[i * 3], ky = ax[i * 3 + 1], kz = ax[i * 3 + 2], kd = (kx * dx + ky * dy + kz * dz) * (1 - c);
    const R = this.D[i] * e;
    let x = C.x + (dx * c + (ky * dz - kz * dy) * s + kx * kd) * R, y = C.y + (dy * c + (kz * dx - kx * dz) * s + ky * kd) * R, z = C.z + (dz * c + (kx * dy - ky * dx) * s + kz * kd) * R;
    const f = this.fo, inv = (1 - e) * (1 - e), ph = t * 0.9, cf = Math.cos(ph), sf = Math.sin(ph);   // starts inside the swirling formation
    x += (f[i * 3] * cf + f[i * 3 + 2] * sf) * inv; y += f[i * 3 + 1] * inv; z += (-f[i * 3] * sf + f[i * 3 + 2] * cf) * inv;
    const wa = sm((age - 0.6) / 3.5), W = this.w, b = i * 18;
    x += wa * (W[b] * Math.sin(W[b + 1] * t + W[b + 2]) + W[b + 3] * Math.sin(W[b + 4] * t + W[b + 5]));
    y += wa * (W[b + 6] * Math.sin(W[b + 7] * t + W[b + 8]) + W[b + 9] * Math.sin(W[b + 10] * t + W[b + 11]));
    z += wa * (W[b + 12] * Math.sin(W[b + 13] * t + W[b + 14]) + W[b + 15] * Math.sin(W[b + 16] * t + W[b + 17]));
    if (y < 40) y = 0.7 + 0.35 * Math.log(1 + Math.exp((y - 0.7) / 0.35));                       // soft floor: never sink below the ground
    o[0] = x; o[1] = y; o[2] = z;
  }

  /** Free flight blended with the heart formation. Returns heart weight 0..1. */
  pos(i, t, o, P) {
    this.freePos(i, t, o);
    const m = this.hIdx[i]; if (m < 0) return 0;
    const a = sm((t - this.hs[m]) / this.hd[m]), b = sm((t - this.ss[m]) / this.sd[m]), hw = a * (1 - b);
    if (hw < 0.0005) return 0;
    const H = this.H, W = this.heartWidth * P.heartScale, j = this.jit, sl = this.slot;
    const sx = H.x + sl[m * 3] * W + 0.07 * Math.sin(t * 1.3 + j[m * 3]), sy = H.y + sl[m * 3 + 1] * W + 0.07 * Math.sin(t * 1.1 + j[m * 3 + 1]), sz = H.z + sl[m * 3 + 2] * W + 0.07 * Math.sin(t * 0.9 + j[m * 3 + 2]);
    const dx = sx - o[0], dy = sy - o[1], dz = sz - o[2], arc = Math.sin(Math.PI * hw) * this.arc[m];
    let px = dz, pz = -dx; const pl = Math.hypot(px, pz) + 1e-4; px = px / pl * arc; pz = pz / pl * arc;     // sideways bulge: curved, never straight
    o[0] += dx * hw + px; o[1] += dy * hw + Math.abs(arc) * 0.25; o[2] += dz * hw + pz;
    if (b > 0) { const kx = sl[m * 3], ky = sl[m * 3 + 1], kl = Math.hypot(kx, ky) + 1e-3, k = Math.sin(Math.PI * b) * 1.4; o[0] += kx / kl * k; o[1] += ky / kl * k; }   // gentle outward scatter
    return hw;
  }

  heartProgress(t) { let s = 0; for (let m = 0; m < this.M; m++) s += sm((t - this.hs[m]) / this.hd[m]) * (1 - sm((t - this.ss[m]) / this.sd[m])); return s / this.M; }

  update(t, env) {
    const P = env.params, N = this.N, a = this.mesh.instanceMatrix.array, o = this._o, p0 = this._p0, pm = this._pm, pp = this._pp, cam = env.cameraPos;
    let n = 0; while (n < N && this.spawn[n] <= t) n++;
    this.alive = n; this.mesh.count = n; this.mesh.visible = n > 0 && P.master > 0; this.flapTime += env.realDt * P.flapSpeed;
    const u = this.uniforms; u.uTime.value = t; u.uFlapTime.value = this.flapTime; u.uMaster.value = P.master; u.uGlowAmt.value = P.glow; u.uFogDensity.value = env.fogDensity * 0.55;
    const dt = 0.08;
    for (let i = 0; i < n; i++) {
      const hw = this.pos(i, t, p0, P); this.pos(i, t - dt, pm, P); this.pos(i, t + dt, pp, P);
      let vx = pp[0] - pm[0], vy = pp[1] - pm[1], vz = pp[2] - pm[2]; const sp = Math.hypot(vx, vy, vz) / (2 * dt) + 1e-5; vx /= 2 * dt * sp; vy /= 2 * dt * sp; vz /= 2 * dt * sp;
      // bank into turns: horizontal curvature from two one-sided velocities
      const ax = (p0[0] - pm[0]), az = (p0[2] - pm[2]), bx = (pp[0] - p0[0]), bz = (pp[2] - p0[2]);
      const turn = (ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) * dt + 1e-4), bank = Math.max(-0.9, Math.min(0.9, turn * 0.9));
      // heading: velocity, blended into the slot's heading as the butterfly settles into the heart
      let fx = vx, fy = vy, fz = vz, ux = 0, uy = 1, uz = 0;
      if (hw > 0) {
        const m = this.hIdx[i], h2 = hw * hw, wv = (1 - h2) * Math.min(1, sp / 0.4) + 0.02, wf = h2 + 0.02;
        fx = vx * wv + this.slotFwd[m * 3] * wf; fy = vy * wv + this.slotFwd[m * 3 + 1] * wf; fz = vz * wv;
        ux = cam[0] - p0[0]; uy = cam[1] - p0[1]; uz = cam[2] - p0[2]; const ul = Math.hypot(ux, uy, uz) + 1e-5;                    // wings turn to face the camera
        ux = ux / ul * h2 + 0 * (1 - h2); uy = uy / ul * h2 + (1 - h2); uz = uz / ul * h2;
      }
      const fl = Math.hypot(fx, fy, fz) + 1e-6; fx /= fl; fy /= fl; fz /= fl;
      const cb = Math.cos(bank * (1 - hw)), sb = Math.sin(bank * (1 - hw));                                            // roll about heading
      const ud = ux * fx + uy * fy + uz * fz; const cx = fy * uz - fz * uy, cy = fz * ux - fx * uz, cz = fx * uy - fy * ux;
      ux = ux * cb + cx * sb + fx * ud * (1 - cb); uy = uy * cb + cy * sb + fy * ud * (1 - cb); uz = uz * cb + cz * sb + fz * ud * (1 - cb);
      let Xx = uy * fz - uz * fy, Xy = uz * fx - ux * fz, Xz = ux * fy - uy * fx; let Xl = Math.hypot(Xx, Xy, Xz);
      if (Xl < 1e-3) { ux = 1; uy = 0; uz = 0; Xx = uy * fz - uz * fy; Xy = uz * fx - ux * fz; Xz = ux * fy - uy * fx; Xl = Math.hypot(Xx, Xy, Xz) + 1e-6; }
      Xx /= Xl; Xy /= Xl; Xz /= Xl;
      const Yx = fy * Xz - fz * Xy, Yy = fz * Xx - fx * Xz, Yz = fx * Xy - fy * Xx;
      const s = this.size[i] * P.butterflyScale * sm((t - this.spawn[i]) / 0.9), j = i * 16;
      a[j] = Xx * s; a[j + 1] = Xy * s; a[j + 2] = Xz * s; a[j + 3] = 0; a[j + 4] = Yx * s; a[j + 5] = Yy * s; a[j + 6] = Yz * s; a[j + 7] = 0;
      a[j + 8] = fx * s; a[j + 9] = fy * s; a[j + 10] = fz * s; a[j + 11] = 0; a[j + 12] = p0[0]; a[j + 13] = p0[1]; a[j + 14] = p0[2]; a[j + 15] = 1;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this._updateTrails(t, env, n);
  }

  _updateTrails(t, env, n) {
    const P = env.params, K = this.K, dtT = 0.07, o = this._o, o2 = this._pm, pa = this.tPos.array, aa = this.tA.array;
    let tAlive = 0; while (tAlive < this.T && this.trailIdx[tAlive] < n) tAlive++;
    this.trails.visible = tAlive > 0 && P.trails > 0 && P.master > 0;
    this.trailGeo.setDrawRange(0, tAlive * K);
    this.tU.uPixelScale.value = env.pixelScale; this.tU.uMaxSize.value = env.maxPointSize; this.tU.uMaster.value = P.master * P.trails; this.tU.uSize.value = P.particleSize; this.tU.uFogDensity.value = env.fogDensity * 0.55;
    if (!this.trails.visible) return;
    for (let k = 0; k < tAlive; k++) {
      const bi = this.trailIdx[k], sp0 = this.spawn[bi];
      this.pos(bi, t - 0.12, o2, P); this.pos(bi, t, o, P);
      const speed = Math.hypot(o[0] - o2[0], o[1] - o2[1], o[2] - o2[2]) / 0.12, sf = clamp01(speed / 0.7) * sm((t - sp0) / 1.2);
      for (let s = 0; s < K; s++) {
        const tt = t - s * dtT, n3 = (k * K + s) * 3; this.pos(bi, Math.max(tt, sp0), o2, P);
        pa[n3] = o2[0]; pa[n3 + 1] = o2[1]; pa[n3 + 2] = o2[2];
        aa[k * K + s] = tt < sp0 ? 0 : Math.pow(1 - s / K, 1.6) * 0.5 * sf;
      }
    }
    this.tPos.needsUpdate = true; this.tA.needsUpdate = true;
  }

  dispose() { this.geometry.dispose(); this.material.dispose(); this.trailGeo.dispose(); this.trailMat.dispose(); this.mesh.dispose(); }
}
