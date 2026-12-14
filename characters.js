// characters.js — typographic characters: KRITIKA, CINDRELLA and MUSHKU/BHONDU.
//
// Every body is built from INSTANCED, EXTRUDED 3D WORD MESHES (the real names, letter by letter — never textures or flat text).
// The words are laid out as an orderly typographic lattice that follows the body surface: columns of names that run down every
// limb, the torso and the cat's flanks, sized so that individual letters (~3-4 cm) stay legible in the close shots.
// Underneath the letters sits a near-black "core" (one SkinnedMesh per character): it only separates the front lettering from the
// far-side lettering so the names read clearly; it fades out when the dissolution starts (see setBodyCore).
//
// Rig: THREE.Bone hierarchies per character (see CHARACTER SPECS below). Instances are CPU-skinned every frame in renderCharacters().
// Public API (unchanged names): createCharacters, getCharacters, renderCharacters, wordGeometry. New: setBodyCore, syncCharacterExtras.
import * as THREE from 'three';
const V = THREE.Vector3, M4 = THREE.Matrix4;

const G = { // stroke glyphs in a 1 x 1 box: [x1,y1,x2,y2]
K:[[0,0,0,1],[1,1,0,.5],[0,.5,1,0]], R:[[0,0,0,1],[0,1,.8,1],[.8,1,.8,.5],[.8,.5,0,.5],[.3,.5,1,0]],
I:[[.5,0,.5,1]], T:[[0,1,1,1],[.5,1,.5,0]], A:[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],
C:[[1,1,0,1],[0,1,0,0],[0,0,1,0]], N:[[0,0,0,1],[0,1,1,0],[1,0,1,1]],
D:[[0,0,0,1],[0,1,.8,.8],[.8,.8,.8,.2],[.8,.2,0,0]], E:[[0,0,0,1],[0,1,1,1],[0,.5,.7,.5],[0,0,1,0]],
L:[[0,0,0,1],[0,0,1,0]], M:[[0,0,0,1],[0,1,.5,.4],[.5,.4,1,1],[1,1,1,0]],
U:[[0,1,0,0],[0,0,1,0],[1,0,1,1]], S:[[1,1,0,1],[0,1,0,.5],[0,.5,1,.5],[1,.5,1,0],[1,0,0,0]],
H:[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]], B:[[0,0,0,1],[0,1,.8,1],[.8,1,.8,.5],[0,.5,.8,.5],[.8,.5,.8,0],[.8,0,0,0]],
O:[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]] };

let seed = 7; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

function merge(gs) { const p = [], n = [], ix = []; let o = 0;
  for (const g of gs) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array);
    ix.push(...Array.from(g.index.array, i => i + o)); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  m.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); m.setIndex(ix); return m; }

// Letter design: generous advance (clear gaps between letters) and sturdier strokes than the first version -> legible at small sizes.
const ADV = 1.7, STROKE = .19, DEPTH = .16;
/** Extruded 3D word, normalised to width 1 (bounding-box centred), facing +z. */
export function wordGeometry(word) { const parts = []; let x = 0;
  for (const ch of word) { for (const [a, b, c, e] of G[ch]) { const ax = x + a, ay = b * 1.5, bx = x + c, by = e * 1.5;
      const g = new THREE.BoxGeometry(Math.hypot(bx - ax, by - ay) + STROKE, STROKE, DEPTH);
      g.rotateZ(Math.atan2(by - ay, bx - ax)); g.translate((ax + bx) / 2, (ay + by) / 2, 0); parts.push(g); } x += ADV; }
  const g = merge(parts); g.computeBoundingBox(); const bb = g.boundingBox, w = bb.max.x - bb.min.x;
  g.translate(-(bb.max.x + bb.min.x) / 2, -(bb.max.y + bb.min.y) / 2, 0); g.scale(1 / w, 1 / w, 1 / w); g.computeBoundingBox(); return g; }

// ───────────────────────────── surface lattice ─────────────────────────────
// A "part" is a lathe-like tube with elliptical cross-section: prof = [[y, rx, rz], ...] (ascending y, metres), optional centre offset c=[cx,cz],
// optional axis 'z' (profile runs along the bone's +Z, used by the cat body and feet). Words run ALONG the axis (reading downwards), in
// columns around the circumference, so they stay flat on the surface even where the body is strongly curved.
const FZ = new M4().makeRotationX(Math.PI / 2);          // part frame -> bone frame when axis:'z'  (part y -> bone z, part z -> bone -y)
function radiiAt(prof, y) { let k = 0; while (k < prof.length - 2 && y > prof[k + 1][0]) k++;
  const [y0, a0, b0] = prof[k], [y1, a1, b1] = prof[k + 1], u = Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)));
  return [a0 + (a1 - a0) * u, b0 + (b1 - b0) * u, (a1 - a0) / (y1 - y0 || 1), (b1 - b0) / (y1 - y0 || 1)]; }
const perim = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
function arcThetas(a, b, n, phase) {                      // n angles equally spaced by ARC LENGTH on the ellipse x=a cos, z=b sin
  const N = 72, cum = [0]; let px = a, pz = 0;
  for (let i = 1; i <= N; i++) { const t = i / N * 6.28319, x = a * Math.cos(t), z = b * Math.sin(t); cum.push(cum[i - 1] + Math.hypot(x - px, z - pz)); px = x; pz = z; }
  const tot = cum[N], out = [];
  for (let i = 0; i < n; i++) { const f = (((i + phase) / n) % 1) * tot; let j = 0; while (j < N - 1 && cum[j + 1] < f) j++;
    out.push((j + (f - cum[j]) / ((cum[j + 1] - cum[j]) || 1)) / N * 6.28319); }
  return out; }

function layoutPart(part, base, hrOf) {
  const prof = part.prof, y0 = prof[0][0], y1 = prof[prof.length - 1][0], len = y1 - y0, F = part.axis === 'z' ? FZ : null;
  const hr = (Math.min(...hrOf) + Math.max(...hrOf)) / 2, lhT = base.lh * (part.lh ?? 1), Wt = lhT / hr;
  const nAx = Math.max(1, Math.round(len / Wt)), W = Math.min(Wt * 1.25, len / nAx * .94), lh = W * hr, out = [];
  const cx = part.c?.[0] || 0, cz = part.c?.[1] || 0;
  for (let j = 0; j < nAx; j++) {
    const yc = y0 + (j + .5) * len / nAx, [a, b, da, db] = radiiAt(prof, yc), n = Math.max(1, Math.round(perim(a, b) / (lh * 1.42))), ph = part.phase ?? rnd();
    arcThetas(a, b, n, ph + (nAx > 1 && j % 2 ? .5 : 0)).forEach((th, i) => {
      const c = Math.cos(th), s = Math.sin(th);
      const pos = new V(cx + a * c, yc, cz + b * s);
      const nor = new V(c / a, -(c * c * da / a + s * s * db / b), s / b).normalize();           // outward normal of the (tapered) elliptical tube
      const dp = new V(da * c, 1, db * s).normalize(), x = dp.clone().negate();                  // reading direction: down the axis
      const yv = nor.clone().cross(x).normalize();
      pos.addScaledVector(nor, .004);
      if (F) { pos.applyMatrix4(F); nor.transformDirection(F); x.transformDirection(F); yv.transformDirection(F); }
      if (part.upright && yv.y < 0) { x.negate(); yv.negate(); }                                  // cat flanks: letters always stand upright
      const jit = (rnd() - .5) * .06, ax = (rnd() - .5) * Math.max(0, len / nAx - W) * .5;
      pos.addScaledVector(x, ax);
      out.push({ pos, x, y: yv, n: nor, W, jit, word: part.words ? part.words(j, i, n) : 0 });
    });
  }
  return out; }

/** Closed lathe geometry (elliptical cross-section) in the BONE frame, for the dark core. */
function coreGeometry(part, shrink = .975) {
  const S = 14, pos = [], idx = [], cx = part.c?.[0] || 0, cz = part.c?.[1] || 0, F = part.axis === 'z' ? FZ : null;
  const nodes = [[part.prof[0][0] - .004, 0, 0], ...part.prof.map(([y, a, b]) => [y, a * shrink, b * shrink]), [part.prof[part.prof.length - 1][0] + .004, 0, 0]];
  nodes.forEach(([y, a, b]) => { for (let s = 0; s < S; s++) { const t = s / S * 6.28319, p = new V(cx + a * Math.cos(t), y, cz + b * Math.sin(t)); if (F) p.applyMatrix4(F); pos.push(p.x, p.y, p.z); } });
  for (let r = 0; r < nodes.length - 1; r++) for (let s = 0; s < S; s++) { const a = r * S + s, b = r * S + (s + 1) % S, c = (r + 1) * S + s, d = (r + 1) * S + (s + 1) % S; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }

// ───────────────────────────── CHARACTER SPECS ─────────────────────────────
// Human rig (all lengths scale with H):  root(hips) > spine > chest > neck > head ; root > thL/R > knL/R > ftL/R ; chest > uaL/R > faL/R ; root > skirt (Kritika)
// 'L' bones are on the character's LEFT (+x local). The character faces +z. Arm segments: l1 = .17H (shoulder-elbow), l2 = .18H (elbow-hand centre).
const ell = (cy, ry, rx, rz, a0 = -65, a1 = 65, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const f = a0 + (a1 - a0) * i / n, s = Math.sin(f * Math.PI / 180), c = Math.cos(f * Math.PI / 180); return [cy + ry * s, rx * c, rz * c]; });

function human(name, H, male, palette, glow, lh) {
  const h = v => v * H, pf = a => a.map(([y, rx, rz]) => [y * H, rx * H, rz * H]), sh = male ? .118 : .098;
  const bones = { spine: ['root', 0, 0, 0], chest: ['spine', 0, h(.13), 0], neck: ['chest', 0, h(.15), 0], head: ['neck', 0, h(.045), 0],
    thL: ['root', h(.05), 0, 0], thR: ['root', -h(.05), 0, 0], knL: ['thL', 0, -h(.245), 0], knR: ['thR', 0, -h(.245), 0], ftL: ['knL', 0, -h(.24), 0], ftR: ['knR', 0, -h(.24), 0] };
  bones.skirt = ['root', 0, 0, 0];
  const torso = male ? [[-.015, .080, .056], [0, .086, .060], [.06, .081, .057], [.13, .080, .056], [.2, .100, .064], [.255, .108, .066], [.29, .085, .050]]
                     : [[-.015, .090, .062], [0, .098, .068], [.06, .082, .058], [.13, .069, .048], [.2, .084, .056], [.255, .088, .056], [.29, .068, .044]];
  const head = [[-.05, .03, .03], [-.02, .027, .027], ...ell(.062, .071, .053, .063, -72, 74, 9)];
  const parts = [
    { b: 'spine', prof: pf(torso), lh: 1.05, acc: male ? .35 : .3 },
    { b: 'head', prof: pf(head), lh: .38, acc: .2 }];
  if (male) parts.push({ b: 'skirt', prof: pf([[-.3, .112, .082], [-.18, .1, .074], [-.05, .096, .07], [0, .092, .066]]), lh: 1.0, acc: .5 });   // long flowing coat
  else parts.push({ b: 'head', prof: pf([[-.13, .014, .012], [-.08, .036, .022], [-.02, .046, .028], [.04, .05, .03], [.08, .048, .03]]), c: [0, -h(.062)], lh: .7, acc: .6 },   // long flowing hair
    { b: 'skirt', prof: pf([[-.37, .17, .135], [-.22, .13, .105], [-.07, .102, .08], [0, .096, .07]]), lh: 1.0, acc: .6 });   // flowing gown
  for (const sd of ['L', 'R']) { const sg = sd === 'L' ? 1 : -1;
    bones['ua' + sd] = ['chest', sg * h(sh + .015), h(.12), 0]; bones['fa' + sd] = ['ua' + sd, 0, -h(.17), 0];
    const tk = male ? 1.1 : 1;
    parts.push(
      { b: 'ua' + sd, prof: pf([[-.192, .014, .014], [-.178, .024, .024], [-.17, .0264, .0264], [-.08, .031, .031], [0, .034, .034], [.022, .032, .032], [.036, .016, .016]]), lh: .85, acc: .3 },
      { b: 'fa' + sd, prof: pf([[-.155, .0198, .0198], [-.08, .023, .023], [0, .0264, .0264], [.016, .022, .022], [.026, .012, .012]]), lh: .78, acc: .3 },
      { b: 'fa' + sd, prof: pf([[-.208, .008, .006], [-.18, .017, .012], [-.152, .010, .007]]), lh: .4, acc: .1 },
      { b: 'th' + sd, prof: pf([[-.266, .022 * tk, .022 * tk], [-.255, .038 * tk, .038 * tk], [-.245, .040 * tk, .040 * tk], [-.12, .051 * tk, .051 * tk], [0, .060 * tk, .060 * tk], [.02, .052 * tk, .052 * tk], [.032, .03 * tk, .03 * tk]]), lh: .9, acc: male ? .5 : .25 },
      { b: 'kn' + sd, prof: pf([[-.24, .026 * tk, .026 * tk], [-.12, .034 * tk, .034 * tk], [0, .042 * tk, .042 * tk], [.016, .036 * tk, .036 * tk], [.028, .02 * tk, .02 * tk]]), lh: .8, acc: male ? .5 : .25 },
      { b: 'ft' + sd, axis: 'z', c: [0, h(.022)], prof: pf([[-.03, .012, .012], [0, .022, .019], [.04, .025, .02], [.085, .022, .016], [.11, .012, .01]]), lh: .45, acc: .2 }); }
  return { name, H, hipY: h(.515), ankle: h(.042), lh, words: [name.toUpperCase()], palette, glow, bones, parts, shadow: .5, kind: 'human', male,
    rig: { l1: h(.17), l2: h(.18), leg1: h(.245), leg2: h(.24), shoulderY: h(.26), shoulderX: h(sh + .015), hipX: h(.05) } };
}

// Cat rig (faces +z, metres): root(body) > head > earL/R ; root > tl1>tl2>tl3>tl4 ; root > flL>flLb, flR>flRb, hlL>hlLb, hlR>hlRb  (2-bone legs, IK-driven)
function cat(palette) {
  const bones = { head: ['root', 0, .07, .2], earL: ['head', .042, .075, 0], earR: ['head', -.042, .075, 0],
    tl1: ['root', 0, .025, -.2, 2.25], tl2: ['tl1', 0, -.085, 0, -.3], tl3: ['tl2', 0, -.085, 0, -.35], tl4: ['tl3', 0, -.075, 0, -.4],
    flL: ['root', .052, -.04, .135], flLb: ['flL', 0, -.09, 0], flR: ['root', -.052, -.04, .135], flRb: ['flR', 0, -.09, 0],
    hlL: ['root', .052, -.03, -.14], hlLb: ['hlL', 0, -.1, 0], hlR: ['root', -.052, -.03, -.14], hlRb: ['hlR', 0, -.1, 0] };
  const byWord = (j, i) => i % 2;                                  // alternate MUSHKU / BHONDU column by column
  const parts = [
    { b: 'root', axis: 'z', upright: true, words: byWord, prof: [[-.21, .03, .04], [-.17, .058, .07], [-.08, .068, .08], [.03, .07, .083], [.12, .074, .086], [.18, .062, .074], [.21, .03, .04]], lh: 1.0, acc: .3 },
    { b: 'head', words: byWord, c: [0, .045], prof: ell(.03, .06, .068, .065, -62, 66, 5), lh: .42, acc: .25 },
    { b: 'head', c: [0, .1], prof: [[.0, .02, .02], [.02, .03, .026], [.04, .02, .02]], lh: .3, acc: .1 },
    { b: 'earL', prof: [[0, .03, .012], [.03, .022, .009], [.065, .004, .003]], lh: .3, acc: .2 }, { b: 'earR', prof: [[0, .03, .012], [.03, .022, .009], [.065, .004, .003]], lh: .3, acc: .2 },
    { b: 'tl1', prof: [[-.085, .018, .018], [0, .021, .021]], lh: .45, acc: .2 }, { b: 'tl2', prof: [[-.085, .017, .017], [0, .018, .018]], lh: .45, acc: .2 },
    { b: 'tl3', prof: [[-.085, .015, .015], [0, .017, .017]], lh: .45, acc: .2 }, { b: 'tl4', prof: [[-.075, .008, .008], [0, .015, .015]], lh: .4, acc: .2 }];
  for (const sd of ['L', 'R']) parts.push(
    { b: 'fl' + sd, prof: [[-.09, .02, .02], [-.04, .025, .025], [.01, .028, .028]], lh: .5, acc: .25 },
    { b: 'fl' + sd + 'b', prof: [[-.095, .014, .014], [-.05, .017, .017], [0, .02, .02]], lh: .42, acc: .25 },
    { b: 'fl' + sd + 'b', prof: [[-.122, .01, .01], [-.103, .02, .019], [-.088, .012, .012]], lh: .3, acc: .1 },
    { b: 'hl' + sd, prof: [[-.1, .021, .021], [-.04, .029, .029], [.01, .033, .033]], lh: .55, acc: .25 },
    { b: 'hl' + sd + 'b', prof: [[-.1, .014, .014], [-.05, .017, .017], [0, .02, .02]], lh: .42, acc: .25 },
    { b: 'hl' + sd + 'b', prof: [[-.127, .01, .01], [-.108, .02, .019], [-.093, .012, .012]], lh: .3, acc: .1 });
  return { name: 'Mushku', H: .4, hipY: .21, ankle: .02, lh: .03, words: ['MUSHKU', 'BHONDU'], palette, glow: 0xe8a0b0, bones, parts, shadow: .32, kind: 'cat',
    rig: { f1: .09, f2: .1, h1: .1, h2: .1 } };
}

const SOUL_VS = `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const SOUL_FS = `uniform float uAmt; uniform vec3 uTint; varying vec3 vN; varying vec3 vV;
void main(){
  float f = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 1.6);
  vec3 inner = vec3(0.38, 0.50, 0.88) + uTint * 0.06;
  vec3 col = mix(inner, vec3(0.93, 0.97, 1.0), clamp(f * 1.05, 0.0, 1.0));
  gl_FragColor = vec4(col, uAmt);
}`;
const AURA_VS = `#include <common>
#include <skinning_pars_vertex>
uniform float uGrow; varying vec3 vN; varying vec3 vV;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  transformed += normalize(objectNormal) * uGrow;
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const AURA_FS = `uniform float uAmt; uniform float uA; uniform vec3 uTint; varying vec3 vN; varying vec3 vV;
void main(){
  float f = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float a = pow(f, 1.2) * uA * uAmt;
  gl_FragColor = vec4(mix(vec3(0.62, 0.78, 1.0), vec3(1.0), 0.4) + uTint * 0.1, a);
}`;

function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

// ───────────────────────────── build ─────────────────────────────
function merge2(gs) { const p = [], n = [], si = [], sw = [], ix = []; let off = 0;
  for (const g of gs) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); si.push(...g.attributes.skinIndex.array); sw.push(...g.attributes.skinWeight.array);
    ix.push(...Array.from(g.index.array, i => i + off)); off += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  m.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); m.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); m.setIndex(ix); return m; }

/** Dim, depth-faded copy of the letters for the ground reflection (opaque; the ground is drawn translucent on top of it). */
function makeReflectionMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vRY = wp.y; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRY;')
      .replace('#include <dithering_fragment>', 'gl_FragColor.rgb *= 0.9 * exp(vRY * 2.2);\n#include <dithering_fragment>'); };
  return m; }

function build(spec, scene, o) {
  const group = new THREE.Group(); group.name = spec.name; scene.add(group);
  const bones = { root: new THREE.Bone() }; bones.root.name = 'root'; group.add(bones.root); bones.root.position.y = spec.hipY;
  for (const [n, [p, x, y, z, rx]] of Object.entries(spec.bones)) { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); if (rx) b.rotation.x = rx; bones[p].add(b); bones[n] = b; }
  group.updateMatrixWorld(true);
  const geos = spec.words.map(w => wordGeometry(w)), hrOf = geos.map(g => g.boundingBox.max.y - g.boundingBox.min.y);
  const base = { lh: spec.lh * o.lhScale }, items = spec.words.map(() => []), boneList = Object.values(bones), cg = [];
  for (const p of spec.parts) {
    for (const it of layoutPart(p, base, hrOf)) {
      const L = new M4().makeBasis(it.x, it.y, it.n).setPosition(it.pos).multiply(new M4().makeRotationZ(it.jit)).multiply(new M4().makeScale(it.W, it.W, it.W));
      const k = Math.min(it.word, items.length - 1), acc = rnd() < (p.acc ?? .3);
      items[k].push({ bone: bones[p.b], L, thr: 0, col: spec.palette[acc ? 1 : 0].clone().multiplyScalar(.95 + rnd() * .25) }); }
    const g = coreGeometry(p), bi = boneList.indexOf(bones[p.b]), n = g.attributes.position.count;
    g.applyMatrix4(bones[p.b].matrixWorld);      // skinned vertices live in rest-pose WORLD space (the skeleton's bone inverses map them back into each bone)
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).map((_, i) => i % 4 === 0 ? bi : 0), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 === 0 ? 1 : 0), 4)); cg.push(g); }
  group.updateMatrixWorld(true);
  // the soul body: an opaque, softly glowing shell (deep midnight blue inside, brilliant white at the edges) that separates the front lettering from the far side;
  // plus a thin additive halo around the silhouette. Both fade away when the dissolution starts (see setBodyCore).
  const tint = new THREE.Color(spec.glow);
  const coreMat = new THREE.ShaderMaterial({ transparent: true, uniforms: { uAmt: { value: 1 }, uTint: { value: new THREE.Vector3(tint.r, tint.g, tint.b) } },
    vertexShader: SOUL_VS, fragmentShader: SOUL_FS });
  const core = new THREE.SkinnedMesh(merge2(cg), coreMat); core.name = spec.name + '-core'; core.frustumCulled = false;
  group.add(core); core.bind(new THREE.Skeleton(boneList));
  const gs = spec.kind === 'cat' ? .45 : 1, auras = o.shells.map(([gr, al], k) => {   // layered shells = a soft halo with no hard edge
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAmt: { value: 1 }, uA: { value: al }, uGrow: { value: gr * gs }, uTint: coreMat.uniforms.uTint },
      vertexShader: AURA_VS, fragmentShader: AURA_FS });
    const a = new THREE.SkinnedMesh(core.geometry, m); a.name = spec.name + '-aura' + k; a.frustumCulled = false; a.renderOrder = 3; group.add(a); a.bind(core.skeleton); return a; });
  const aura = auras[0];
  // letters: glowing, nearly unlit script
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0, emissive: new THREE.Color(0xcfdcff), emissiveIntensity: .8, envMap: null });
  const reflMat = o.reflections ? makeReflectionMaterial() : null, meshes = [], mirrors = [];
  geos.forEach((geo, k) => { const m = new THREE.InstancedMesh(geo, mat, items[k].length); m.frustumCulled = false; m.castShadow = true; m.name = spec.name + '-' + spec.words[k]; scene.add(m);
    items[k].forEach((it, i) => { const y = new V().setFromMatrixPosition(new M4().multiplyMatrices(it.bone.matrixWorld, it.L)).y;
      it.thr = Math.min(1, Math.max(0, y / spec.H)) * .8 + rnd() * .2; m.setColorAt(i, it.col); });
    meshes.push({ mesh: m, items: items[k] });
    if (reflMat) {                                                       // mirror image under the (slightly translucent) ground: shares the SAME instance buffers
      const r = new THREE.InstancedMesh(geo, reflMat, items[k].length); r.instanceMatrix = m.instanceMatrix; r.instanceColor = m.instanceColor;
      r.count = Math.max(1, Math.round(items[k].length * o.reflectionShare)); r.scale.y = -1; r.frustumCulled = false; r.renderOrder = -2; r.name = m.name + '-reflection'; scene.add(r); r.updateMatrixWorld(true); mirrors.push({ mesh: r, source: m }); } });
  let wisps = null;
  if (spec.kind === 'human' && o.wisps > 0) {                     // a drift of the person's own name rising round them like sparks of the soul
    const wm = new THREE.InstancedMesh(geos[0], new THREE.MeshBasicMaterial({ color: 0xd6e4ff, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), o.wisps);
    wm.frustumCulled = false; wm.name = spec.name + '-wisps'; wm.renderOrder = 4; scene.add(wm);
    wisps = { mesh: wm, n: o.wisps, seed: Array.from({ length: o.wisps }, () => [rnd(), rnd(), rnd(), rnd()]) }; }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(spec.shadow * 2, spec.shadow * 2), new THREE.MeshBasicMaterial({ map: o.tex, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = .01; group.add(sh);
  const emIvory = mat.emissive.clone(), emGlow = new THREE.Color(spec.glow).multiplyScalar(.6);   // soul-white baseline while standing; tinted glow for the dissolution
  return { name: spec.name, kind: spec.kind, baseE: .8, emIvory, emGlow, group, bones, meshes, material: mat, core, aura, auras, wisps, mirrors, reveal: 0, height: spec.H, hipY: spec.hipY, ankle: spec.ankle, rig: spec.rig,
    male: !!spec.male, count: items.reduce((a, b) => a + b.length, 0) };
}

let chars = null, coreAmt = 1; const list = [];
/**
 * Build all three characters into `scene`. Returns { kritika, cindrella, mushku }; each has:
 *   group, bones (THREE.Bone map), meshes [{mesh, items}], material, core, mirrors, reveal, height, hipY, ankle, rig (segment lengths), count.
 * opts: { density (0.3..1, lower = fewer/larger words), envMap (THREE.Texture), reflections (bool), reflectionShare (0..1) }
 */
export function createCharacters(scene, opts = {}) {
  const mobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent), d = Math.min(1, Math.max(.3, opts.density ?? (mobile ? .6 : 1)));
  const o = { lhScale: Math.min(1.45, 1 / Math.sqrt(d)), envMap: opts.envMap || null, reflections: opts.reflections ?? true, reflectionShare: opts.reflectionShare ?? (mobile ? .5 : 1), tex: typeof document !== 'undefined' ? glowTex() : null, wisps: opts.wisps ?? (mobile ? 14 : 30),
    shells: mobile ? [[.014, .3], [.04, .15], [.085, .06]] : [[.008, .27], [.02, .2], [.034, .14], [.05, .1], [.072, .07], [.1, .045], [.13, .025]] };
  const C = c => new THREE.Color(c);
  chars = {
    kritika: build(human('Kritika', 1.62, false, [C(0xf2f5ff), C(0xffd3e3)], 0xd890a0, .036), scene, o),
    cindrella: build(human('Cindrella', 1.82, true, [C(0xeef4ff), C(0xfff0c4)], 0xc9a24f, .034), scene, o),
    mushku: build(cat([C(0xf2f5ff), C(0xffd6e2)]), scene, o) };
  list.length = 0; list.push(chars.kritika, chars.cindrella, chars.mushku); coreAmt = 1; return chars; }
export const getCharacters = () => chars;

/** 0..1 visibility of the dark cores (main.js fades them to 0 when the dissolution begins so only the typography remains). */
export function setBodyCore(a) { coreAmt = a; for (const c of list) c.material.emissive.copy(c.emGlow).lerp(c.emIvory, a); }
/** Call once per frame AFTER the transformation update: keeps the ground reflections in step with the letters (visibility, e.g. while dissolving). */
export function syncCharacterExtras() { for (const c of list) for (const m of c.mirrors) m.mesh.visible = m.source.visible; }

let wispT = 0; const tmp = new M4(), sc = new M4(), wd = new THREE.Object3D();
function updateWisps(c, amt) {
  const w = c.wisps, g = c.group.position, H = c.height; w.mesh.visible = amt > .02;
  for (let i = 0; i < w.n; i++) { const [a, b, d, e] = w.seed[i], u = (wispT * (.05 + .06 * b) + a) % 1, ang = d * 6.283 + wispT * (.25 + .3 * e) * (i % 2 ? 1 : -1), r = (.2 + .16 * e + .06 * Math.sin(wispT + a * 9)) * H / 1.7;
    wd.position.set(g.x + Math.cos(ang) * r, (.12 + u * 1.05) * H, g.z + Math.sin(ang) * r);
    wd.rotation.set(0, -ang + 1.57 + Math.sin(wispT * .6 + a * 7) * .5, Math.sin(wispT * .8 + b * 5) * .25);
    const sca = (.07 + .09 * b) * Math.pow(Math.sin(Math.PI * u), .7) * amt; wd.scale.setScalar(Math.max(1e-4, sca)); wd.updateMatrix(); w.mesh.setMatrixAt(i, wd.matrix); }
  w.mesh.instanceMatrix.needsUpdate = true; }
/** Re-skin every instance from the current bone pose. Call once per frame after updateReunion(). */
export function renderCharacters() {
  wispT += 1 / 60;
  for (const c of list) { c.group.updateMatrixWorld(true); const rv = c.reveal;
    c.material.emissiveIntensity = c.baseE + (rv > 0 && rv < 1 ? 2.2 * Math.sin(rv * Math.PI) : 0);
    const ca = coreAmt * Math.min(1, Math.max(0, (rv - .35) / .65)); c.core.material.uniforms.uAmt.value = ca; c.core.material.depthWrite = ca > .98; c.core.visible = ca > .01;
    { const br = ca * (.88 + .12 * Math.sin(wispT * 1.7 + c.height)); for (const a of c.auras) { a.material.uniforms.uAmt.value = br; a.visible = ca > .01; } }
    if (c.wisps) updateWisps(c, ca);
    for (const { mesh, items } of c.meshes) { for (let i = 0; i < items.length; i++) { const it = items[i];
        tmp.multiplyMatrices(it.bone.matrixWorld, it.L);
        if (rv < 1) { let s = Math.min(1, Math.max(0, (rv * 1.35 - it.thr) / .35)); s = Math.max(1e-4, s * s * (3 - 2 * s)); tmp.multiply(sc.makeScale(s, s, s)); }
        mesh.setMatrixAt(i, tmp); }
      mesh.instanceMatrix.needsUpdate = true; } } }
