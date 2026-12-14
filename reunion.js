// reunion.js — Act 2/3 choreography. Drive with updateReunion(dt) each frame (it also poses the characters).
//
//   0 – 3.0   materialise: Kritika (left) and Cindrella (right) fade into being, facing each other; Mushku appears behind Kritika
//   3 – 7.0   approach: they walk towards each other gradually (planted-foot IK), hands rise to offer; the cat trots after Kritika
//   7 – 31.0  BALL DANCE (24 s, ten moves, quick tempo): 1 bow & clasp  2 close hold, fast rocking sway  3 waltz circuit round the floor  4 pirouette apart, hands joined overhead
//             5 reverse circuit with a whirl of natural turns  6 hop-spin  7 dip  8 twirl under the joined hand  9 wide pendulum sway  10 tight swirl, forehead to forehead → embrace
//   31 – 33.1 embrace: the hold melts into a hug — arms reach round each other's backs (IK to real targets on the partner's body)
//   33 – 37   the cat walks to the couple, crouches, makes a small hop and lands beside Kritika's feet, then sits and settles
//   37 – 39.6 all three hold together; then complete (Agent 2's transformation starts)
//
// Public API (unchanged): startReunion, resetReunion, updateReunion, getReunionState, onReunionComplete. New: REUNION_TIMELINE.
import * as THREE from 'three';
import { getCharacters } from './characters.js';
import { solveTwoBone, flattenBone } from './rig.js';
const V = THREE.Vector3;
export const REUNION_TIMELINE = { appearK: [0, 2.5], appearD: [.5, 3], appearM: [1, 3.5], walk0: 3.0, dance0: 7.0,
  bow: [7.2, 8.6], close: [8.6, 10.2], c1: [10.4, 15.6], pir: [15.6, 17.6], c2: [17.6, 22.0], whirl: [18.6, 21.4], hop: [22.1, 24.1], dip0: 24.2, twirl0: 26.0, twirl1: 27.6, pend: [27.6, 29.2], swirl: [29.2, 31.0],
  hug0: 31.0, hug1: 33.1, catGo: 33.0, crouch: 34.6, jump: 35.2, land: 35.95, sit: 36.2, end: 39.6 };
const T = REUNION_TIMELINE;
const R_START = 6.4, R_MEET = .95, R_HOLD = .58, R_HUG = .42, RC = .95, BAR = 1.1, R_APART = 1.1;   // RC = radius of the couple's circuit round the dance floor
const lerp = (a, b, x) => a + (b - a) * x, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

let t = 0, running = false, done = false, cbs = [];
const wK = { phase: 0, px: null, pz: null, speed: 0 }, wD = { phase: 0, px: null, pz: null, speed: 0 };
const cat = { x: -4.6, z: .9, yaw: Math.PI / 2, speed: 0, phase: 0, sit: 0, wasAir: false, last: null };
function resetState() { t = 0; done = false; for (const w of [wK, wD]) { w.phase = 0; w.px = w.pz = null; w.speed = 0; } Object.assign(cat, { x: -4.6, z: .9, yaw: Math.PI / 2, speed: 0, phase: 0, sit: 0, wasAir: false }); }

function phaseName() { return t < T.walk0 ? 'materialise' : t < T.dance0 ? 'approach' : t < T.hug0 ? 'dance' : t < T.catGo ? 'embrace' : t < T.crouch ? 'cat-approach' : t < T.jump ? 'cat-crouch' : t < T.land ? 'cat-jump' : t < T.sit ? 'cat-landed' : t < T.end ? 'settle' : 'complete'; }

// ── geometry helpers ───────────────────────────────────────────────────────────────────────────────────────────────
const frameOf = c => { const th = c.group.rotation.y; return { p: c.group.position, th, f: new V(Math.sin(th), 0, Math.cos(th)), l: new V(Math.cos(th), 0, -Math.sin(th)) }; };   // f = forward, l = local +x (character's LEFT)
const toW = (fr, x, y, z) => new V(fr.p.x + fr.l.x * x + fr.f.x * z, y, fr.p.z + fr.l.z * x + fr.f.z * z);
const _t = new V();

// ── walking: planted-foot gait driven by distance travelled ─────────────────────────────────────────────────────────────────────
function stepWalker(w, x, z, fm) { if (w.px === null) { w.px = x; w.pz = z; } const dx = x - w.px, dz = z - w.pz, d = Math.hypot(dx, dz); w.px = x; w.pz = z; w.sgn = d > 1e-5 && dx * fm.f.x + dz * fm.f.z < -.6 * d ? -1 : 1; return d; }   // sgn = -1 when travelling backwards (the follower in a waltz)
function gaitZ(phase, S, lift, idle) {               // foot offset along the walking direction and its lift, for one leg
  const beta = .62; let z, l = 0;
  if (phase < beta) z = (1 - 2 * phase / beta) * S / 2;
  else { const u = (phase - beta) / (1 - beta), e = u * u * (3 - 2 * u); z = -S / 2 + S * e; l = Math.sin(Math.PI * u) * lift; }
  return [z * (1 - idle), l * (1 - idle)]; }

function poseHuman(c, o, dt, ctx) {
  const isK = c === ctx.K, b = c.bones, H = c.height, rg = c.rig, w = isK ? wK : wD, fm = frameOf(c), fo = frameOf(o), sgn = isK ? 1 : -1;
  const d = stepWalker(w, c.group.position.x, c.group.position.z, fm), cycle = 1.0 * H / 1.7;
  w.phase = (((w.phase + (w.sgn || 1) * d / cycle) % 1) + 1) % 1; w.speed += (d / Math.max(dt, 1e-3) - w.speed) * Math.min(1, dt * 8);
  const idle = 1 - cl(w.speed / .12), amp = cl(w.speed / .4), S = .62 * cycle;
  // body: bob, sway, lean
  const ph2 = Math.PI * 2 * w.phase, wDance = ctx.wDance, wHug = ctx.wHug, sway = (Math.sin(t * 5.2) * wDance * (1 - wHug * .85) * (1 + 1.2 * (1 - sm(T.c1[0] - .5, T.c1[0] + .3, t))) + ctx.wPend * 2.6 * Math.sin(Math.PI * 2 * (t - T.pend[0]) / 1.8));
  b.root.position.x = sgn * .03 * H * sway; b.root.position.z = 0;
  b.root.position.y = c.hipY - .008 * H * amp * Math.abs(Math.sin(ph2)) + .009 * H * wDance * Math.sin(t * 10.4) + ctx.hopY * H - .006 * H * wHug - (isK ? .03 : .06) * H * ctx.wDip - (isK ? .03 : .05) * H * ctx.wBow - .02 * H * ctx.wWaltz * (.5 - .5 * Math.cos(Math.PI * 2 * t / BAR));   // waltz rise and fall: one swell per 3-beat bar
  b.root.rotation.set(0, 0, -sgn * .08 * sway);
  const lean = isK ? lerp(-.05, .14, wHug) : lerp(.03, .14, wHug), lw = wDance * (1 - wHug);
  b.spine.rotation.set(lean * Math.max(wHug, lw) + .02 * amp + (isK ? -.62 : .38) * ctx.wDip + (isK ? .45 : .32) * ctx.wBow + .08 * ctx.wTw * (isK ? -1 : 1), Math.sin(ph2) * .05 * amp, sgn * .03 * sway);
  b.chest.rotation.set(0, 0, 0);
  b.neck.rotation.set(.04 + .12 * wHug * (isK ? 1 : 1.6) - (isK ? .35 : -.15) * ctx.wDip + .3 * ctx.wBow, 0, 0);
  const hh = Math.max(wHug, .6 * wDance); b.head.rotation.set(.04 * hh, isK ? -.25 * hh : .2 * hh, (isK ? -1 : 1) * (.24 * wDance + .06 * wHug));
  if (b.skirt) b.skirt.rotation.set(-.05 * amp, 0, .16 * Math.sin(t * 5.2 - .6) * wDance * (1 - ctx.wWaltz) + .14 * ctx.wWaltz * Math.sin(Math.PI * 2 * t / BAR - .6) + .04 * Math.sin(ph2) * amp);
  c.group.updateMatrixWorld(true);
  // legs: IK onto planted feet
  for (const sd of [1, -1]) { const S_ = sd > 0 ? 'L' : 'R', pr = (w.phase + (sd > 0 ? 0 : .5)) % 1, [gz, lift] = gaitZ(pr, S, .06 * H / 1.7, idle);
    const tgt = toW(fm, sd * rg.hipX * 1.05, c.ankle + lift + ctx.hopY * H * 1.1, gz);
    solveTwoBone(b['th' + S_], b['kn' + S_], rg.leg1, rg.leg2, tgt, new V(fm.f.x, 0, fm.f.z));
    flattenBone(b['ft' + S_], fm.th, lift > .004 ? -.35 * (lift / (.06 * H / 1.7)) : 0); }
  // arms: IK onto targets chosen by the choreography
  for (const sg of [1, -1]) { const S_ = sg > 0 ? 'L' : 'R', tg = handTarget(c, o, fm, fo, sg, isK, w, amp, ctx);
    solveTwoBone(b['ua' + S_], b['fa' + S_], rg.l1, rg.l2, tg.p, tg.pole); }
}

/** World-space target and elbow-pole for one hand, blended between hanging / offering / dance-hold / hug. */
function handTarget(c, o, fm, fo, sg, isK, w, amp, ctx) {
  const H = c.height, Ho = o.height, side = sg > 0 ? fm.l.clone() : fm.l.clone().negate();
  const swing = -sg * Math.sin(Math.PI * 2 * w.phase) * .1 * H * amp;
  // hanging
  let p = toW(fm, sg * .124 * H, .43 * H, swing), pole = side.clone().multiplyScalar(.4).add(new V(0, -1, -.0)).addScaledVector(fm.f, -.3);
  const clasp = isK ? -1 : 1;                                      // Kritika's RIGHT hand and Cindrella's LEFT hand join
  const mid = ctx.mid, rightK = ctx.rightK;
  // offering (hands rise towards each other as they come within ~2 m)
  let off, offPole = side.clone().multiplyScalar(.5).add(new V(0, -1, 0)).addScaledVector(fm.f, -.2);
  if (sg === clasp) off = new V(mid.x + rightK.x * .14, 1.17, mid.z + rightK.z * .14); else off = toW(fm, sg * .2 * H, .6 * H, .24 * H);
  p.lerp(off, ctx.wOffer); pole.lerp(offPole, ctx.wOffer);
  // dance hold (ballroom frame): joined hands out to the side, free hands on the partner
  let hold, holdPole = side.clone().add(new V(0, -.9, 0)).addScaledVector(fm.f, -.3);
  if (sg === clasp) { const off = .5 - .12 * ctx.wTw - .5 * ctx.wPir; hold = new V(ctx.C.x + rightK.x * off, 1.3 + .22 * ctx.wFlare, ctx.C.z + rightK.z * off); }
  else hold = isK ? toW(fo, -.17, .775 * Ho, 0) : toW(fo, .15, .72 * Ho, -.06);
  if (sg !== clasp) hold.lerp(toW(fm, sg * .3 * H, .66 * H, .08 * H), ctx.wFlare);   // free hand opens out gracefully
  const wh = sg === clasp ? ctx.wHold : ctx.wHoldF; p.lerp(hold, wh); pole.lerp(holdPole, wh);
  // embrace: arms round the partner's back
  let hug, hugPole = side.clone().multiplyScalar(.5).add(new V(0, -1, 0)).addScaledVector(fm.f, -.35);
  if (isK) hug = toW(fo, -sg * .08, .6 * Ho, -.135); else hug = toW(fo, -sg * .08, .74 * Ho, -.105);
  p.lerp(hug, ctx.wHug); pole.lerp(hugPole, ctx.wHug);
  return { p, pole };
}

// ── cat ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const LEGS = [['flL', 'flLb', 1, 1, 0], ['hlR', 'hlRb', -1, -1, .25], ['flR', 'flRb', -1, 1, .5], ['hlL', 'hlLb', 1, -1, .75]];
const LAND = new V(-.64, 0, .12), TAKEOFF = new V(-1.6, 0, .12), SPECT = new V(-1.9, 0, 1.35);
function poseCat(M, K, D, dt) {
  const g = M.group, b = M.bones, rg = M.rig;
  // where is the cat trying to go?
  const kp = K.group.position; let tx, tz, vmax = 1.0, mode = 'follow';
  if (t < T.dance0 + .6) { tx = kp.x - .95; tz = kp.z + .55; }                       // trot after Kritika, a little behind her
  else if (t < T.catGo) { tx = SPECT.x; tz = SPECT.z; vmax = .8; mode = 'watch'; }  // settle at a spectator spot while they dance
  else if (t < T.jump) { tx = TAKEOFF.x; tz = TAKEOFF.z; vmax = .8; mode = 'approach'; }
  else mode = 'air';
  let air = 0, crouch = 0, tuck = 0, p = 0, land = 0;
  if (mode === 'air') { p = cl((t - T.jump) / (T.land - T.jump)); }
  if (t < T.jump || t >= T.land) {                                                   // ground locomotion
    const dx = tx - cat.x, dz = tz - cat.z, dist = Math.hypot(dx, dz);
    if (t >= T.land) { cat.x = LAND.x; cat.z = LAND.z; cat.speed = 0; }
    else if (t >= T.crouch) { cat.speed = 0; }
    else { const v = dist > .06 ? Math.min(vmax, dist * 1.3 + .05) : 0; cat.speed += (v - cat.speed) * Math.min(1, dt * 4.5);
      if (dist > .01) { const step = Math.min(dist, cat.speed * dt); cat.x += dx / dist * step; cat.z += dz / dist * step; cat.phase = (cat.phase + step / .34) % 1; }
      const want = dist > .25 ? Math.atan2(dx, dz) : (mode === 'approach' ? Math.PI / 2 : Math.atan2(-cat.x, -cat.z));
      cat.yaw += angDiff(cat.yaw, want) * Math.min(1, dt * (dist > .25 ? 5 : 2.5)); }
    if (t >= T.land) cat.yaw += angDiff(cat.yaw, Math.PI / 2) * Math.min(1, dt * 4);
  } else { cat.speed = 0; cat.x = lerp(TAKEOFF.x, LAND.x, p * p * (3 - 2 * p)); cat.z = lerp(TAKEOFF.z, LAND.z, p); cat.yaw += angDiff(cat.yaw, Math.PI / 2) * Math.min(1, dt * 6); }
  g.position.set(cat.x, 0, cat.z); g.rotation.y = cat.yaw;
  // sitting: while watching and after landing
  const wantSit = (mode === 'watch' && cat.speed < .05 && t > T.dance0 + 3 && t < T.catGo - .2) || (t >= T.land + .35) ? 1 : 0;
  cat.sit += (wantSit - cat.sit) * Math.min(1, dt * (t >= T.land ? 2.2 : 3));
  const sit = cat.sit * (1 - sm(T.catGo - .2, T.catGo + .5, t) * (t < T.land ? 1 : 0));
  if (t >= T.crouch && t < T.jump) crouch = sm(T.crouch, T.jump - .1, t);
  if (mode === 'air') { air = sm(.02, .16, p) * (1 - sm(.84, .99, p)); tuck = Math.sin(Math.PI * p); }
  if (t >= T.land) land = Math.exp(-6 * (t - T.land)) * Math.cos(14 * (t - T.land));
  // body pose
  const bobAmt = cat.speed > .05 ? 1 : 0, ph2 = Math.PI * 2 * cat.phase;
  let y = M.hipY, pitch = 0;
  y += -.004 * bobAmt * Math.abs(Math.sin(ph2 * 2)) - .05 * crouch + .24 * 4 * p * (1 - p) * (mode === 'air' ? 1 : 0) + .028 * land - .075 * sit;
  pitch += .16 * crouch + (mode === 'air' ? lerp(-.45, .25, p) : 0) - .5 * sit + .02 * land;
  b.root.position.set(0, y, 0); b.root.rotation.set(pitch, 0, Math.sin(ph2) * .02 * bobAmt);
  b.head.rotation.set(Math.sin(t * 2) * .03 - .3 * sit - .12 * crouch * 0 + (mode === 'air' ? -.2 * (1 - p) : 0), 0, 0);
  // head looks at the couple when it is close enough to matter
  const look = cl((t - T.dance0) / 1.5) * (mode === 'air' ? 0 : 1);
  if (look > 0) { const hw = D.bones.neck.getWorldPosition(new V()), lp = g.worldToLocal(hw); b.head.rotation.y = cl(Math.atan2(lp.x, lp.z), -.9, .9) * look * (1 - air); b.head.rotation.x -= .22 * look * sit; }
  b.earL.rotation.set(0, 0, -.12 + Math.sin(t * 5.3) * .02 * sit); b.earR.rotation.set(0, 0, .12 - Math.sin(t * 5.1) * .02 * sit);
  b.tl1.rotation.set(lerp(2.25, 1.75, sit) + Math.sin(t * 1.3) * .07 - .25 * air, 0, Math.sin(t * 2.4) * .28 + .5 * sit);
  b.tl2.rotation.set(-.3, 0, Math.sin(t * 2.4 - .8) * .3 + .45 * sit); b.tl3.rotation.set(-.35, 0, Math.sin(t * 2.4 - 1.6) * .35 + .35 * sit); b.tl4.rotation.set(-.4, 0, Math.sin(t * 2.4 - 2.4) * .4 + .3 * sit);
  g.updateMatrixWorld(true);
  // legs: IK onto planted paws (gait on the ground, tucked in the air, folded when sitting)
  const S = .26, lift = .05, idle = cat.speed < .05 ? 1 : 0;
  for (const [u, l, sx, fz, off] of LEGS) {
    const front = fz > 0, ph = (cat.phase + off) % 1, [gz, lf] = gaitZ(ph, S, lift, 0), gw = bobAmt;
    const gnd = new V(sx * .052, M.ankle + lf * gw, (front ? .135 : -.14) + gz * gw * .5 * (front ? 1 : .9) + (front ? 0 : sit * .1));
    if (!front && sit > 0) { gnd.x = sx * (.07 - .015 * sit); gnd.z = lerp(gnd.z, -.02, sit); }
    const worldGround = g.localToWorld(gnd.clone());
    const airT = b.root.localToWorld(new V(sx * .05, front ? -.1 : -.12, front ? .17 : -.16 + .06 * p));
    const target = worldGround.lerp(airT, air);
    solveTwoBone(b[u], b[l], front ? rg.f1 : rg.h1, front ? rg.f2 : rg.h2, target, new V(-Math.sin(cat.yaw), 0, -Math.cos(cat.yaw))); }
}

// ── main update ──────────────────────────────────────────────────────────────────────────────────────────────────
/** Advance the reunion by dt seconds (also poses the characters). */
export function updateReunion(dt) {
  const C = getCharacters(); if (!C) return; if (running) t += dt;
  const { kritika: K, cindrella: D, mushku: M } = C, d = Math.max(dt, 1e-3);
  K.reveal = sm(T.appearK[0], T.appearK[1], t); D.reveal = sm(T.appearD[0], T.appearD[1], t); M.reveal = sm(T.appearM[0], T.appearM[1], t);
  // pair geometry: separation R, turning angle psi (a = axis from Kritika to Cindrella)
  const e = x => x * x * (3 - 2 * x);
  let R = lerp(R_START, R_MEET, e(cl((t - T.walk0) / (T.dance0 - T.walk0))));   // smoothstep: each walks at most ~1 m/s
  const win = (a, b, c, d) => sm(a, b, t) * (1 - sm(c, d, t));
  const wDip = win(T.dip0, T.dip0 + .5, T.dip0 + 1.1, T.dip0 + 1.6), wTw = win(T.twirl0, T.twirl0 + .5, T.twirl1 - .4, T.twirl1), wBow = win(T.bow[0], T.bow[0] + .6, T.bow[1] - .6, T.bow[1]),
    wPir = win(T.pir[0], T.pir[0] + .6, T.pir[1] - .6, T.pir[1]), wPend = win(T.pend[0], T.pend[0] + .3, T.pend[1] - .3, T.pend[1]), wWaltz = Math.max(win(T.c1[0] - .2, T.c1[0] + .6, T.c1[1] - .4, T.c1[1] + .2), win(T.c2[0] - .2, T.c2[0] + .6, T.c2[1] - .4, T.c2[1] + .2));
  const hp = cl((t - T.hop[0]) / (T.hop[1] - T.hop[0])), hopY = (hp > 0 && hp < 1 ? .05 * Math.abs(Math.sin(Math.PI * 2 * hp)) * Math.sin(Math.PI * hp) ** .5 : 0);   // two joyful hops
  if (t >= T.dance0) { const toHold = sm(T.close[0], T.close[1], t); R = lerp(R_MEET, R_HOLD, toHold) + .03 * Math.sin(t * 4.4) * toHold * (1 - sm(T.c1[0] - .5, T.c1[0], t)) - .08 * wDip + .42 * wTw + (R_APART - R_HOLD) * wPir - .03 * sm(T.swirl[0], T.swirl[1], t); }
  if (t >= T.hug0) R = lerp(R_HOLD, R_HUG, sm(T.hug0, T.hug1, t));
  // two circuits round the floor (first anticlockwise, then reversed), each leaving from and returning to the centre; the axis stays along the line of dance
  const pr1 = sm(T.c1[0], T.c1[1], t), pr2 = sm(T.c2[0], T.c2[1], t), th1 = -Math.PI / 2 + Math.PI * 2 * pr1, th2 = Math.PI / 2 - Math.PI * 2 * pr2;
  const rho1 = RC * win(T.c1[0], T.c1[0] + 1.2, T.c1[1] - 1.0, T.c1[1]), rho2 = RC * win(T.c2[0], T.c2[0] + 1.2, T.c2[1] - 1.0, T.c2[1]);
  const cx = rho1 * Math.cos(th1) + rho2 * Math.cos(th2), cz = rho1 * Math.sin(th1) + rho2 * Math.sin(th2);
  const psi = -Math.PI * 2 * pr1 + Math.PI * 2 * pr2 + Math.PI * 2 * sm(T.whirl[0], T.whirl[1], t) + Math.PI * 2 * sm(T.hop[0], T.hop[1], t) + Math.PI * 2 * sm(T.swirl[0], T.swirl[1], t),
    a = new V(Math.cos(psi), 0, -Math.sin(psi)), th = Math.PI / 2 + psi;
  K.group.position.set(cx - a.x * R / 2, 0, cz - a.z * R / 2); D.group.position.set(cx + a.x * R / 2, 0, cz + a.z * R / 2);
  const pirSpin = Math.PI * 4 * sm(T.pir[0] + .3, T.pir[1] - .3, t);                    // move 4: each spins twice on the spot, hands joined
  K.group.rotation.y = th + Math.PI * 2 * sm(T.twirl0 + .2, T.twirl1 - .4, t) + pirSpin; D.group.rotation.y = th + Math.PI + pirSpin;
  K.group.updateMatrixWorld(true); D.group.updateMatrixWorld(true);
  const rightK = new V(Math.sin(psi), 0, Math.cos(psi));
  const ctx = { K, D, C: new V(cx, 0, cz), mid: new V(cx, 0, cz), rightK, wDip, wTw, wBow, wWaltz, wPend, wPir, hopY, wFlare: Math.max(wTw, wPir), wHoldF: sm(T.close[0] - .4, T.close[1] - .2, t), wOffer: sm(0, 1, (2.4 - R) / 1.3), wHold: sm(T.dance0 + .2, T.dance0 + 1.4, t), wHug: sm(T.hug0, T.hug1 - .2, t), wDance: sm(T.dance0 + .2, T.dance0 + 1.2, t) * (1 - sm(T.hug1 - .4, T.hug1 + .6, t)) };
  poseHuman(K, D, d, ctx); poseHuman(D, K, d, ctx);
  poseCat(M, K, D, d);
  if (!done && t >= T.end) { done = true; running = true; const s = getReunionState(); cbs.forEach(f => f(s)); }
}

/** Reset and play the sequence from the beginning. */
export function startReunion() { resetState(); running = true; }
/** Return to the un-started state (t = 0, paused, characters unrevealed). startReunion() then plays from the beginning. */
export function resetReunion() { resetState(); running = false; }
/** Snapshot: { phase, time, duration, progress, complete, positions:{kritika,cindrella,mushku}, characters }. */
export function getReunionState() {
  const C = getCharacters() || {}, p = k => C[k] ? C[k].group.position.clone() : new THREE.Vector3();
  return { phase: phaseName(), time: t, duration: T.end, progress: cl(t / T.end), complete: done,
    positions: { kritika: p('kritika'), cindrella: p('cindrella'), mushku: p('mushku') }, characters: C }; }
/** Register a completion callback (fires once per run, receives the state). Returns an unsubscribe function. */
export function onReunionComplete(cb) { cbs.push(cb); return () => { cbs = cbs.filter(f => f !== cb); }; }
