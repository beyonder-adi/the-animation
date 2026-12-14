// cameraDirector.js — the second half's camera: a smooth cubic-Hermite path in spherical coordinates around a moving
// target. It begins exactly where Agent 1's camera ended (read from the live camera at start), pushes in, holds,
// orbits the formation, pulls back through the butterflies and settles on a hero shot of the heart.
// pose(t) is a pure function of time, so Agent 3 can also use it to preview or retime shots.
import * as THREE from 'three';

const D = Math.PI / 180;
const CH = 6; // az, el, r, tx, ty, tz

export class CameraDirector {
  constructor(stage) {
    this.stage = stage; this.keys = []; this.vals = []; this.hero = 8; this.aspect = 16 / 9; this.tanHalf = Math.tan(21 * D);
    this._p = new THREE.Vector3(); this._t = new THREE.Vector3(); this._v = new THREE.Vector3();
  }

  /** Capture the live camera (Agent 1's final shot) as the first key and lay out the rest of the path. */
  begin(camera, TL) {
    const C = this.stage.center, H = this.stage.heartCenter, p = camera.position;
    const dir = camera.getWorldDirection(this._v), dist = 3.4;                       // Agent 1 looks at ≈ (0,.95,.1) from ≈3.3 m
    const tx = p.x + dir.x * dist, ty = p.y + dir.y * dist, tz = p.z + dir.z * dist;
    const ox = p.x - tx, oy = p.y - ty, oz = p.z - tz, r0 = Math.hypot(ox, oy, oz);
    const T = TL;
    // [time, azimuth°, elevation°, radius, target x,y,z]
    this.keys = [
      [0, Math.atan2(ox, oz) / D, Math.asin(oy / r0) / D, r0, tx, ty, tz],
      [T.pauseEnd, -3, 6, 2.35, 0, 1.12, C[2]],                               // S1: slow push-in on the embrace
      [T.dissolveEnd, 8, 9, 2.15, 0, 1.22, C[2]],                             // S2: stay close while the letters let go
      [T.mergeEnd, 42, 15, 2.9, C[0], C[1] + 0.05, C[2]],                     // S3: begin to circle the formation
      [T.emergeEnd - 1, 80, 19, 3.9, 0, 1.6, C[2]],                           // S4: butterflies hatch around us
      [T.fillEnd - 2, 30, 12, 6.0, 0, 2.2, 0.3],                              // S5: pull back through the swarm
      [T.heartArriveEnd, 0, 3, 8, H[0], H[1] - 0.1, H[2]],                    // S6: hero shot (radius fitted to the screen)
      [T.completeAt + 6, -4, 3, 7.2, H[0], H[1] - 0.1, H[2]],
    ];
    this.TL = T; this.aspect = camera.aspect; this.tanHalf = Math.tan(camera.fov * D / 2); this._fitHero();
  }

  /** Re-fit the hero radius to the current aspect ratio / fov (portrait phones need to stand further back). */
  setView(aspect, fov) { this.aspect = aspect; this.tanHalf = Math.tan(fov * D / 2); this._fitHero(); }
  _fitHero() {
    const W = this.stage.heartWidth, fitW = (W * 0.5 / 0.62) / (this.tanHalf * this.aspect), fitH = (W * 0.95 * 0.5 / 0.62) / this.tanHalf;
    this.hero = Math.min(16, Math.max(6.5, fitW, fitH));
    if (this.keys.length > 6) { this.keys[6][3] = this.hero; this.keys[7][3] = this.hero * 0.9; }
  }

  _val(j, c) { return this.keys[j][c + 1]; }
  _eval(t, c) {
    const K = this.keys, n = K.length;
    if (t <= K[0][0]) return K[0][c + 1]; if (t >= K[n - 1][0]) return K[n - 1][c + 1];
    let j = 0; while (j < n - 2 && t >= K[j + 1][0]) j++;
    const t0 = K[j][0], t1 = K[j + 1][0], h = t1 - t0, u = (t - t0) / h, p0 = K[j][c + 1], p1 = K[j + 1][c + 1];
    const m0 = j === 0 ? 0 : (p1 - K[j - 1][c + 1]) / (t1 - K[j - 1][0]);                      // zero velocity at both ends of the whole path
    const m1 = j + 1 === n - 1 ? 0 : (K[j + 2][c + 1] - p0) / (K[j + 2][0] - t0);
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * h * m1;
  }

  /** Pure query: camera position and look-at target at time t (no hand-held sway). */
  pose(t, outPos = this._p, outTarget = this._t) {
    if (!this.keys.length) return { pos: outPos, target: outTarget };
    const az = this._eval(t, 0) * D, el = this._eval(t, 1) * D, r = this._eval(t, 2);
    outTarget.set(this._eval(t, 3), this._eval(t, 4), this._eval(t, 5));
    outPos.set(outTarget.x + r * Math.cos(el) * Math.sin(az), outTarget.y + r * Math.sin(el), outTarget.z + r * Math.cos(el) * Math.cos(az));
    return { pos: outPos, target: outTarget, radius: r };
  }

  /** Apply to a THREE.Camera, with a whisper of hand-held drift for a filmed feel. */
  apply(camera, t) {
    const { pos, target, radius } = this.pose(t);
    pos.x += Math.sin(t * 0.37) * 0.035 + Math.sin(t * 0.91) * 0.01; pos.y += Math.sin(t * 0.29 + 1.0) * 0.025;
    camera.position.copy(pos); camera.lookAt(target);
    return radius;
  }
}
