// atmosphere.js — the mood layer: warm formation light, soft additive glow/haze, distant star dust and a gentle boost of
// Agent 1's existing volumetric light shaft. Everything is additive to Agent 1's lighting; nothing of theirs is removed.
import * as THREE from 'three';
import { starVert, starFrag } from './shaders.js';
import { PALETTE } from './config.js';

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };

function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(0.6, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Atmosphere {
  constructor(scene, renderer, center, q, rnd) {
    this.scene = scene; this.renderer = renderer; this.center = center.clone(); this.baseExposure = renderer.toneMappingExposure;
    // light: added at construction time so shader programs are compiled before the show, never mid-animation
    this.light = new THREE.PointLight(0xffc88a, 0, 12, 2); this.light.position.copy(center); this.light.name = 'transformation-light'; scene.add(this.light);
    this.tex = radialTexture();
    const mk = (hex, order) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.position.copy(center); s.renderOrder = order; s.visible = false; scene.add(s); return s; };
    this.glow = mk(0xffc27a, 12); this.haze = mk(0xd8a1a8, 5); this.glow.name = 'transformation-glow'; this.haze.name = 'transformation-haze';
    // stars (distant, upper hemisphere)
    const n = q.stars, pos = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { const y = 0.06 + 0.94 * rnd(), a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y), R = 44 + rnd() * 14;
      pos.set([Math.cos(a) * r * R, y * R, Math.sin(a) * r * R], i * 3); s[i] = rnd() * rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.starU = { uTime: { value: 0 }, uAmt: { value: 0 }, uPx: { value: 1 } };
    this.starMat = new THREE.ShaderMaterial({ uniforms: this.starU, vertexShader: starVert, fragmentShader: starFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false; this.stars.renderOrder = 1; this.stars.visible = false; this.stars.name = 'transformation-stars'; scene.add(this.stars);
    // Agent 1's light shaft (a ConeGeometry mesh) — boosted a little during the merge for soft volumetric light
    this.ground = null; this.shaft = null; scene.traverse(o => { if (!this.ground && o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry' && o.material.isMeshStandardMaterial) this.ground = { mesh: o, rough: o.material.roughness, metal: o.material.metalness }; });
    scene.traverse(o => { if (o.isMesh && o.geometry && o.geometry.type === 'ConeGeometry' && !this.shaft) this.shaft = { mesh: o, opacity: o.material.opacity }; });
  }

  /** Returns the formation intensity (0..1) so the particle shader can share the same glow envelope. */
  update(t, TL, env) {
    const P = env.params, pre = sstep(1.5, TL.pauseEnd, t), orb = sstep(TL.gatherStart + 2, TL.mergeEnd - 1, t) * (1 - 0.65 * sstep(TL.emergeEnd - 3, TL.emergeEnd + 5, t)), after = sstep(TL.emergeEnd, TL.fillEnd, t);
    const m = P.master, pulse = 1 + 0.08 * Math.sin(t * 2.3);
    this.light.intensity = (1.6 * pre + 11 * orb + 2.2 * after * (1 - sstep(TL.heartArriveEnd, TL.heartScatterEnd, t))) * m * P.glow;
    this.light.color.setRGB(1.0, 0.78 - 0.14 * orb, 0.54 + 0.10 * orb);
    const gs = (0.5 * pre + 1.5 * orb + 0.5 * after) * pulse;
    this.glow.visible = this.haze.visible = (orb > 0.003 || pre > 0.01 || after > 0.01) && m > 0;
    this.glow.scale.setScalar(0.4 + 0.9 * gs); this.glow.material.opacity = Math.min(0.4, (0.04 * pre + 0.30 * orb + 0.03 * after)) * m * P.glow;
    this.haze.scale.setScalar(1.8 + 3 * gs); this.haze.material.opacity = (0.015 * pre + 0.05 * orb + 0.01 * after) * m * P.glow;
    this.renderer.toneMappingExposure = this.baseExposure * (1 + 0.05 * orb * P.glow);
    if (this.shaft) this.shaft.mesh.material.opacity = this.shaft.opacity * (1 - 0.75 * sstep(TL.pauseEnd, TL.mergeEnd - 3, t)) * (1 - 0.8 * sstep(TL.emergeEnd - 4, TL.fillEnd - 4, t));
    // [A3] ground easing removed: the ground material is already matte enough in scene.js, so it stays constant (consistent look across all acts).
    this.starU.uTime.value = t; this.starU.uAmt.value = sstep(TL.dissolveEnd + 2, TL.emergeEnd + 2, t) * 0.9 * P.stars * m; this.starU.uPx.value = env.pixelRatio;
    this.stars.visible = this.starU.uAmt.value > 0.002;
    return orb;
  }

  /** Put every property we touched back the way Agent 1 left it. */
  reset() {
    this.light.intensity = 0; this.glow.visible = this.haze.visible = this.stars.visible = false;
    this.renderer.toneMappingExposure = this.baseExposure; if (this.shaft) this.shaft.mesh.material.opacity = this.shaft.opacity;
    if (this.ground) { this.ground.mesh.material.roughness = this.ground.rough; this.ground.mesh.material.metalness = this.ground.metal; }
  }

  dispose() {
    this.reset(); this.scene.remove(this.light, this.glow, this.haze, this.stars);
    this.tex.dispose(); this.glow.material.dispose(); this.haze.material.dispose(); this.stars.geometry.dispose(); this.starMat.dispose();
  }
}
