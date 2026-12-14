// scene.js — nearly-black midnight universe, cinematic lighting that evolves with the choreography, light shaft, dust, camera path.
// Exports: createScene(canvas, opts) -> { renderer, scene, camera, update(dt, reunionTime, focus?), resize(), setPixelRatio(v), getPixelRatio(), dust, envMap, lights }
//          updateCamera(camera, reunionTime)
import * as THREE from 'three';
const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const lerp = (a, b, x) => a + (b - a) * x;
function radial(inner, outer, size = 64) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c); }

/** Procedural "studio in a night sky" reflection map: champagne key softbox, dusty-pink strip, cool blue rim, tiny gold kicker. Used only by the letters. */
function studioEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
  const g = new THREE.SphereGeometry(20, 32, 16), col = [], p = g.attributes.position, top = new THREE.Color(0x0b1636), mid = new THREE.Color(0x060b1c), bot = new THREE.Color(0x020409);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20, c = y > 0 ? mid.clone().lerp(top, y) : mid.clone().lerp(bot, -y); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const box = (w, h, pos, rgb) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m); };
  box(9, 6, [-9, 11, 10], [5.2, 4.2, 2.9]);          // champagne key softbox (front-left, high)
  box(2.2, 12, [12, 4, -8], [3.4, 1.7, 2.1]);        // dusty-pink strip (back-right)
  box(2.5, 10, [-12, 5, -9], [1.3, 1.9, 4.0]);       // cool blue rim (back-left)
  box(3, 3, [8, 9, 9], [3.2, 2.4, 1.2]);             // small gold kicker (front-right)
  const t = pm.fromScene(s, .035).texture; pm.dispose(); s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); return t; }

// lighting keyframes (reunion time): [t, keyI, keyRGB, rimI, rimRGB, warmI, shaft, pool]
const LK = [
  [0,    1.5, [1, .90, .74], .9, [.45, .55, 1],   1.6, .55, .16],
  [3.5,  1.9, [1, .88, .70], 1.1, [.50, .60, 1],   2.4, .75, .2],
  [9,    2.2, [1, .85, .62], 1.5, [.90, .60, .85], 3.8, .9, .24],
  [12,   2.5, [1, .82, .56], 1.9, [.98, .55, .66], 4.6, 1, .28],        // dance: warm champagne, dusty-pink rim
  [19,   2.6, [1, .80, .58], 2.0, [.96, .52, .72], 4.8, 1, .3],         // grand waltz: a little rosier
  [28,   2.5, [1, .82, .56], 1.9, [.98, .55, .66], 4.6, 1, .28],
  [33.2, 2.3, [1, .86, .68], 1.7, [1, .72, .58],   4.2, 1.1, .3],       // embrace: ivory-gold, rose-gold rim
  [39.6, 2.2, [1, .88, .72], 1.6, [1, .74, .62],   3.9, 1.1, .3]];
function lightAt(time) { let i = 0; while (i < LK.length - 2 && time > LK[i + 1][0]) i++; const a = LK[i], b = LK[i + 1], k = sm((time - a[0]) / (b[0] - a[0]));
  return { keyI: lerp(a[1], b[1], k), key: a[2].map((v, j) => lerp(v, b[2][j], k)), rimI: lerp(a[3], b[3], k), rim: a[4].map((v, j) => lerp(v, b[4][j], k)), warmI: lerp(a[5], b[5], k), shaft: lerp(a[6], b[6], k), pool: lerp(a[7], b[7], k) }; }

export function createScene(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.antialias ?? true, powerPreference: 'high-performance' });
  let maxPR = opts.maxPixelRatio ?? 1.75, pr = Math.min(devicePixelRatio || 1, maxPR);   // [A3] adaptive resolution support
  renderer.setPixelRatio(pr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const BG = 0x04070f;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(BG); scene.fog = new THREE.FogExp2(BG, .04);
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 80);
  const envMap = opts.studioEnv === false ? null : studioEnvironment(renderer);
  // ---- lights: soft ambient, champagne key (casts the shadows), animated rim, cool fill, warm point that follows the couple ----
  const hemi = new THREE.HemisphereLight(0x3a4f9a, 0x05070f, .5); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe2c0, 2.2); key.position.set(-3, 7, 5); key.castShadow = true; key.shadow.mapSize.set(opts.shadowSize || 1024, opts.shadowSize || 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 }); key.shadow.bias = -.0006; key.shadow.radius = 3; key.target.position.set(0, 1, 0); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x7390ff, 1.4); rim.position.set(4, 3, -6); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8aa0e8, .55); fill.position.set(4, 2, 5); scene.add(fill);
  const warm = new THREE.PointLight(0xffb98a, 4, 5, 2); warm.position.set(0, 1.9, 1.2); scene.add(warm);
  // ---- ground: dark, slightly translucent so the mirrored letters (characters.js) show through as a gentle reflection ----
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshPhysicalMaterial({ color: 0x03050f, roughness: .62, metalness: .1, specularIntensity: .035, transparent: true, opacity: .8 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -1; scene.add(ground);
  const poolMat = new THREE.MeshBasicMaterial({ map: radial('rgba(235,226,214,.42)', 'rgba(0,0,0,0)', 128), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .4 });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), poolMat); pool.rotation.x = -Math.PI / 2; pool.position.y = .02; pool.renderOrder = 0; scene.add(pool);
  // ---- soft volumetric shaft (fresnel-faded cone). Agent 2 animates this mesh's OPACITY during the transformation; we only modulate its colour ----
  const gc = document.createElement('canvas'); gc.width = 4; gc.height = 64; const gx = gc.getContext('2d'), gg = gx.createLinearGradient(0, 0, 0, 64);
  gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(255,255,255,1)'); gx.fillStyle = gg; gx.fillRect(0, 0, 4, 64);
  const shaftMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), color: 0xcfd8ff, transparent: true, opacity: .09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  shaftMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSN; varying vec3 vSV;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSN = normalize(normalMatrix * normal); vSV = (modelViewMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSN; varying vec3 vSV;').replace('#include <dithering_fragment>', 'gl_FragColor.a *= pow(abs(dot(normalize(vSN), normalize(-vSV))), 1.8);\n#include <dithering_fragment>'); };
  const shaft = new THREE.Mesh(new THREE.ConeGeometry(2.3, 9.5, 32, 1, true), shaftMat); shaft.position.set(0, 4.75, 0); shaft.renderOrder = 1; scene.add(shaft);
  // ---- sparse floating dust (near field) ----
  const N = opts.dust ?? 320, pa = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pa[i * 3] = (Math.random() - .5) * 16; pa[i * 3 + 1] = Math.random() * 6; pa[i * 3 + 2] = (Math.random() - .5) * 16; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  const dust = new THREE.Points(pg, new THREE.PointsMaterial({ size: .045, map: radial('rgba(255,244,220,1)', 'rgba(255,244,220,0)'), transparent: true, opacity: .4, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(dust);
  // [A3] size comes from the canvas' own CSS box (correct under mobile URL-bar / orientation changes); main.js owns the listeners.
  const resize = () => { const w = Math.max(1, canvas.clientWidth || innerWidth), h = Math.max(1, canvas.clientHeight || innerHeight);
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w / h < 1 ? 58 : 42; camera.updateProjectionMatrix(); };
  const setPixelRatio = v => { pr = Math.min(devicePixelRatio || 1, maxPR, Math.max(.5, v)); resize(); return pr; };
  resize();
  const c1 = new THREE.Color();
  /** time = reunion time (s); focus = world point between the two characters (lights and pool follow them). */
  const update = (dt, time, focus) => {
    const p = pg.attributes.position; for (let i = 0; i < N; i++) { p.array[i * 3 + 1] += dt * (.05 + (i % 7) * .008);
      p.array[i * 3] += Math.sin(time * .3 + i) * dt * .03; if (p.array[i * 3 + 1] > 6) p.array[i * 3 + 1] = 0; } p.needsUpdate = true;
    const L = lightAt(time), f = focus || new THREE.Vector3(), breathe = 1 + .04 * Math.sin(time * .9);
    key.intensity = L.keyI * breathe; key.color.setRGB(...L.key); key.target.position.set(f.x, 1, f.z);
    key.position.set(f.x - 3 + Math.sin(time * .12) * .8, 7, f.z + 5);
    rim.intensity = L.rimI; rim.color.setRGB(...L.rim); rim.position.set(f.x + 4 * Math.cos(time * .08), 3, f.z - 6);
    warm.intensity = L.warmI * breathe; warm.position.set(f.x, 1.9, f.z + 1.2);
    pool.position.x = f.x; pool.position.z = f.z; poolMat.opacity = L.pool;
    shaft.position.x = f.x; shaft.position.z = f.z; shaftMat.color.setRGB(.81 * L.shaft, .85 * L.shaft, 1 * L.shaft);
  };
  return { renderer, scene, camera, update, resize, setPixelRatio, getPixelRatio: () => pr, dust, envMap, lights: { hemi, key, rim, fill, warm }, ground, pool, shaft };
}

// Camera path keyed to reunion time (seconds): wide establishing shot → approach two-shot → slow orbit around the dance → close embrace shot that frames the cat too.
const KF = [[0, [0, 2.7, 9.4], [0, 1.25, 0]], [3.2, [.5, 2.1, 7.8], [0, 1.2, 0]], [6.5, [0, 1.55, 5.9], [0, 1.1, 0]], [9.2, [.5, 1.45, 4.7], [0, 1.1, 0]],
  [11.5, [1.1, 1.5, 4.9], [0, 1.1, 0]], [14, [-1.1, 1.75, 5.2], [0, 1.08, 0]], [16.6, [.3, 1.5, 4.2], [0, 1.15, 0]], [19, [.9, 1.95, 5.3], [0, 1.05, 0]], [21.8, [-.9, 1.7, 5.0], [0, 1.08, 0]],      // wide sweeps follow the circuits, closer for the pirouette
  [24.4, [.3, 1.4, 4.0], [0, 1.12, 0]], [27, [1.0, 1.4, 3.9], [0, 1.12, 0]], [31, [-.8, 1.4, 4.0], [0, 1.12, 0]], [33, [-.3, 1.35, 3.5], [0, 1.05, .05]], [36, [-.36, 1.3, 3.3], [-.17, .98, .1]], [39.6, [-.34, 1.3, 3.27], [-.17, .98, .1]]];
const P = new THREE.Vector3(), L = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
export function updateCamera(camera, time) { let i = 0; while (i < KF.length - 2 && time > KF[i + 1][0]) i++;
  const a = KF[i], b = KF[i + 1], k = sm((time - a[0]) / (b[0] - a[0]));
  P.lerpVectors(A.fromArray(a[1]), B.fromArray(b[1]), k); L.lerpVectors(A.fromArray(a[2]), B.fromArray(b[2]), k);
  if (camera.aspect < .9) { const k = sm((time - 30) / 4), w = sm((time - 10) / 1.5) * (1 - sm((time - 22) / 1.5)); P.z += .35 * k + 1.0 * w; L.x -= .13 * k; }          // portrait phones: pull back / shift a little so the cat beside them stays in frame
  P.x += Math.sin(time * .4) * .08; P.y += Math.sin(time * .3) * .04; camera.position.copy(P); camera.lookAt(L); }
