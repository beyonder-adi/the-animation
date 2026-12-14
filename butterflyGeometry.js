// butterflyGeometry.js — one procedural 3D butterfly (unit wingspan = 1, body along +Z, wings along ±X, up = +Y).
// Two forewings + two hindwings (each a flexible grid so the vertex shader can bend/flap them), a lathed body and antennae.
// Attributes: position, normal, aPart (0 body, 1 fore, 2 hind, 3 antenna), aWuv (wing s/t coordinates).
import * as THREE from 'three';

const foreShape = s => {                       // [trailing z, leading z] of the forewing at span fraction s
  const zc = 0.05 + 0.20 * s, hc = 0.012 + 0.17 * Math.sqrt(Math.max(0, 1 - Math.pow(s, 2.4)));
  return [zc - hc * 0.95, zc + hc];
};
const hindShape = s => {                       // rounder hindwing with a soft swallow-tail
  const zc = -0.10 - 0.10 * Math.sin(Math.min(1, s) * Math.PI * 0.9);
  const hc = 0.02 + 0.155 * Math.sqrt(Math.max(0, 1 - Math.pow(s * 0.97, 2.6)));
  const tail = 0.09 * Math.exp(-Math.pow((s - 0.62) / 0.10, 2));
  return [zc - hc - tail, zc + hc * 0.9];
};

export function createButterflyGeometry({ wingS = 8, wingT = 6 } = {}) {
  const pos = [], nor = [], part = [], wuv = [], idx = [];
  const vtx = (x, y, z, nx, ny, nz, p, s = 0, t = 0) => { pos.push(x, y, z); nor.push(nx, ny, nz); part.push(p); wuv.push(s, t); return pos.length / 3 - 1; };

  // wings: mirrored pairs
  for (const [shape, id, dy] of [[foreShape, 1, 0], [hindShape, 2, -0.006]]) {
    for (const side of [1, -1]) {
      const base = pos.length / 3;
      for (let i = 0; i <= wingS; i++) {
        const s = i / wingS, [zt, zl] = shape(s), x = side * (0.025 + s * 0.475);
        for (let j = 0; j <= wingT; j++) { const t = j / wingT; vtx(x, dy, zt + (zl - zt) * t, 0, 1, 0, id, s, t); }
      }
      for (let i = 0; i < wingS; i++) for (let j = 0; j < wingT; j++) {
        const a = base + i * (wingT + 1) + j, b = a + 1, c = a + wingT + 1, d = c + 1;
        if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
    }
  }

  // body: lathe with a tapered abdomen, fuller thorax and small head
  const prof = [[-0.25, 0], [-0.22, 0.010], [-0.16, 0.016], [-0.08, 0.019], [0.0, 0.024], [0.06, 0.026], [0.10, 0.022], [0.135, 0.022], [0.16, 0.017], [0.18, 0]];
  const seg = 6, b0 = pos.length / 3;
  for (const [z, r] of prof) for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    vtx(c * r, s * r * 0.95, z, c, s, 0, 0);
  }
  for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < seg; k++) {
    const a = b0 + i * seg + k, b = b0 + i * seg + (k + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }

  // antennae: thin curved ribbons
  for (const side of [1, -1]) {
    const base = pos.length / 3, N = 4;
    for (let i = 0; i <= N; i++) {
      const u = i / N, x = side * (0.012 + 0.06 * u * u + 0.02 * u), y = 0.012 + 0.07 * u - 0.03 * u * u, z = 0.165 + 0.19 * u, w = 0.0035 * (1 - 0.6 * u);
      vtx(x - w, y, z, 0, 1, 0, 3); vtx(x + w, y, z, 0, 1, 0, 3);
    }
    for (let i = 0; i < N; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('aWuv', new THREE.Float32BufferAttribute(wuv, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);   // instances are never culled individually
  return g;
}
