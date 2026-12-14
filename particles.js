// particles.js — thousands of glowing dust particles born on the REAL letter surfaces, animated entirely on the GPU.
// One THREE.Points / one draw call / one ShaderMaterial. Motion is a pure function of uTime (stateless → seek/replay for free).
import * as THREE from 'three';
import { particleVert, softPointFrag } from './shaders.js';

export class ParticleSystem {
  constructor(dissolver, count, rnd, center) {
    this.d = dissolver; this.count = count;
    const N = dissolver.total, ents = dissolver.entries, P = count;
    this.pEntry = new Uint8Array(P); this.pInst = new Uint32Array(P); this.pPt = new Uint16Array(P);
    const seed = new Float32Array(P * 4), info = new Float32Array(P * 4), pos = new Float32Array(P * 3);
    const offs = []; let acc = 0; for (const e of ents) { offs.push(acc); acc += e.n; }
    for (let p = 0; p < P; p++) {
      const g = Math.min(N - 1, Math.floor((p + rnd()) * N / P));          // stratified over every letter instance
      let ei = ents.length - 1; while (offs[ei] > g) ei--;
      const e = ents[ei], i = g - offs[ei];
      this.pEntry[p] = ei; this.pInst[p] = i; this.pPt[p] = Math.floor(rnd() * (e.samples.length / 3));
      for (let k = 0; k < 4; k++) seed[p * 4 + k] = rnd();
      const w = rnd(), pal = e.ci === 0 ? w * 0.85 : e.ci === 1 ? 0.2 + w * 0.8 : w * 0.72;   // Kritika pink, Cindrella gold, Mushku ivory/pink
      info[p * 4] = rnd(); info[p * 4 + 1] = e.rel[i]; info[p * 4 + 2] = 0.010 + 0.020 * rnd() * rnd() + (rnd() < 0.03 ? 0.02 : 0); info[p * 4 + 3] = pal;
    }
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.geometry = g;
    this.uniforms = {
      uTime: { value: 0 }, uD0: { value: 0 }, uD1: { value: 1 }, uG0: { value: 0 }, uGdur: { value: 5 }, uE0: { value: 0 }, uE1: { value: 1 }, uM0: { value: 0 }, uM1: { value: 1 },
      uCenter: { value: center.clone() }, uPixelScale: { value: 700 }, uSize: { value: 1 }, uMaxSize: { value: 64 }, uFocus: { value: 4 }, uAperture: { value: 0.2 },
      uGlow: { value: 1 }, uMaster: { value: 1 }, uFogDensity: { value: 0.03 }, uMoteAmt: { value: 1 }, uAmbient: { value: 0.35 }, uCountNorm: { value: Math.min(1, Math.max(0.3, 7500 / count)) },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: particleVert, fragmentShader: softPointFrag,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.points = new THREE.Points(g, this.material); this.points.frustumCulled = false; this.points.renderOrder = 10; this.points.visible = false; this.points.name = 'transformation-dust';
  }

  /** Re-read each source letter's release time (they only exist once the final pose has been snapshotted). */
  refreshRelease() {
    const info = this.geometry.attributes.aInfo, ents = this.d.entries;
    for (let p = 0; p < this.count; p++) info.array[p * 4 + 1] = ents[this.pEntry[p]].rel[this.pInst[p]];
    info.needsUpdate = true;
  }

  /** Recompute every particle's source position from the dissolver's current snapshot (real letter surface points). */
  bake() {
    const a = this.pos.array, o = [0, 0, 0], ents = this.d.entries;
    for (let p = 0; p < this.count; p++) { this.d.surfacePoint(ents[this.pEntry[p]], this.pInst[p], this.pPt[p], o); a[p * 3] = o[0]; a[p * 3 + 1] = o[1]; a[p * 3 + 2] = o[2]; }
    this.pos.needsUpdate = true;
  }

  update(t, TL, env) {
    const u = this.uniforms;
    u.uTime.value = t; u.uD0.value = TL.pauseEnd; u.uD1.value = TL.dissolveEnd; u.uG0.value = TL.gatherStart; u.uGdur.value = TL.gatherDur;
    u.uE0.value = TL.burstStart; u.uE1.value = TL.burstEnd; u.uM0.value = TL.moteStart; u.uM1.value = TL.pauseEnd;
    u.uPixelScale.value = env.pixelScale; u.uMaxSize.value = env.maxPointSize; u.uFocus.value = env.focus; u.uAperture.value = 0.2 * env.params.dof;
    u.uSize.value = env.params.particleSize; u.uGlow.value = env.params.glow * env.glowRamp; u.uMaster.value = env.params.master; u.uFogDensity.value = env.fogDensity * 0.7;
    u.uMoteAmt.value = 1;
    this.points.visible = t >= TL.moteStart - 0.05 && env.params.master > 0;
  }

  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
