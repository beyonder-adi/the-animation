// universe.js — Act 1: the midnight-blue universe around Agent 1's stage.
// Twinkling star sphere, far nebula glows and slow muted-gold motes. Cheap: 2 Points + 4 sprites, no post-processing.
import * as THREE from 'three';

const TAU = Math.PI * 2;
function radial(stops, size = 128) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const starVert = /* glsl */`
attribute float aS; attribute vec3 aC; uniform float uTime, uPx, uAmt; varying vec3 vC; varying float vA;
void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float tw = 0.62 + 0.38 * sin(uTime * (0.5 + aS * 1.8) + aS * 61.0);
  gl_PointSize = (1.8 + aS * 4.2) * uPx * (0.8 + 0.2 * tw); vC = aC; vA = (0.45 + 0.85 * aS) * tw * uAmt; }`;
const starFrag = /* glsl */`
varying vec3 vC; varying float vA;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; gl_FragColor = vec4(vC, a * vA); }`;

export function createUniverse(scene, { mobile = false, seed = 4242 } = {}) {
  const rnd = rng(seed), group = new THREE.Group(); group.name = 'universe'; scene.add(group);
  // stars on a big sphere (fog off so they stay crisp through the atmosphere)
  const n = mobile ? 650 : 1400, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
  const pal = [[.95, .92, .84], [.95, .92, .84], [.85, .88, 1], [.85, .63, .66], [.79, .64, .31]];
  for (let i = 0; i < n; i++) { const y = -0.05 + 1.05 * rnd(), a = rnd() * TAU, r = Math.sqrt(Math.max(0, 1 - y * y)), R = 52 + rnd() * 6;
    pos.set([Math.cos(a) * r * R, y * R, Math.sin(a) * r * R], i * 3); const c = pal[Math.floor(rnd() * rnd() * 5)]; col.set(c, i * 3); sz[i] = rnd() * rnd(); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('aC', new THREE.BufferAttribute(col, 3)); sg.setAttribute('aS', new THREE.BufferAttribute(sz, 1));
  sg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const su = { uTime: { value: 0 }, uPx: { value: 1 }, uAmt: { value: 0 } };
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: su, vertexShader: starVert, fragmentShader: starFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  stars.frustumCulled = false; stars.renderOrder = -2; group.add(stars);
  // far nebula glows (dusty blue / violet / pink) — big additive sprites
  const neb = [[[-.55, .32, -.78], 95, 'rgba(70,96,210,.55)', .30], [[.62, .5, -.6], 85, 'rgba(120,90,190,.45)', .22], [[0, .78, -.62], 110, 'rgba(60,84,190,.5)', .26], [[-.2, .22, -.95], 70, 'rgba(216,161,168,.38)', .17], [[.95, .24, -.05], 80, 'rgba(70,96,210,.45)', .20], [[-.95, .3, .1], 80, 'rgba(100,80,180,.4)', .18]];
  const nebs = neb.map(([d, s, c, o]) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial([[0, c], [.45, c.replace(/[\d.]+\)$/, '.12)')], [1, 'rgba(0,0,0,0)']]), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const v = new THREE.Vector3(...d).normalize().multiplyScalar(48); sp.position.copy(v); sp.scale.setScalar(s); sp.renderOrder = -3; sp.userData.o = o; group.add(sp); return sp; });
  // muted golden motes floating through the stage
  const m = mobile ? 140 : 300, mp = new Float32Array(m * 3), ms = new Float32Array(m * 2);
  for (let i = 0; i < m; i++) { mp[i * 3] = (rnd() - .5) * 18; mp[i * 3 + 1] = rnd() * 7; mp[i * 3 + 2] = (rnd() - .5) * 18 - 2; ms[i * 2] = rnd() * TAU; ms[i * 2 + 1] = .04 + rnd() * .09; }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const mtex = radial([[0, 'rgba(255,225,160,1)'], [.4, 'rgba(255,215,140,.35)'], [1, 'rgba(255,215,140,0)']], 64);
  const mat = new THREE.PointsMaterial({ size: .07, map: mtex, color: 0xd9b878, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(mg, mat); motes.frustumCulled = false; group.add(motes);

  let amt = 0, target = 1;
  return {
    group,
    /** fade the whole backdrop in/out (0..1) */
    setAmount(v) { target = v; },
    update(dt, time, pixelRatio = 1) {
      amt += (target - amt) * (1 - Math.exp(-dt * 1.1));
      su.uTime.value = time; su.uPx.value = pixelRatio; su.uAmt.value = amt; stars.rotation.y = time * .004;
      nebs.forEach((s, i) => { s.material.opacity = s.userData.o * amt * (.9 + .1 * Math.sin(time * .15 + i)); });
      mat.opacity = .55 * amt;
      const a = mg.attributes.position.array;
      for (let i = 0; i < m; i++) { a[i * 3 + 1] += dt * ms[i * 2 + 1]; a[i * 3] += Math.sin(time * .25 + ms[i * 2]) * dt * .05; if (a[i * 3 + 1] > 7) a[i * 3 + 1] = 0; }
      mg.attributes.position.needsUpdate = true;
    },
    get amount() { return amt; },
    dispose() { scene.remove(group); sg.dispose(); stars.material.dispose(); mg.dispose(); mat.dispose(); mtex.dispose(); nebs.forEach(s => { s.material.map.dispose(); s.material.dispose(); }); },
  };
}
