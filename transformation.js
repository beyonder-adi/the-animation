// transformation.js — Agent 2: typographic dissolution → particle merge → butterflies → heart.
//
// Integration (see INTEGRATION.md):
//   import { createTransformation, updateTransformation } from './transformation.js';
//   createCharacters(scene);  createTransformation({ scene, camera, renderer });      // once, after Agent 1's setup
//   …every frame:  updateReunion(dt); renderCharacters(); updateCamera(camera, t); update(dt, t);
//                  updateTransformation(dt);                                           // ← new, BEFORE renderer.render
// The sequence starts by itself when Agent 1's onReunionComplete fires (autoStart), or call startTransformation().
import * as THREE from 'three';
import { getCharacters } from './characters.js';
import { onReunionComplete, getReunionState } from './reunion.js';
import { DEFAULT_TIMELINE, DEFAULT_PARAMS, STAGE, QUALITY, detectQuality } from './config.js';
import { Dissolver } from './dissolve.js';
import { ParticleSystem } from './particles.js';
import { ButterflySwarm } from './butterflies.js';
import { CameraDirector } from './cameraDirector.js';
import { Atmosphere } from './atmosphere.js';

const completeCbs = new Set(), phaseCbs = new Set();
let S = null;

function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function phaseAt(t, TL) {
  return t < TL.pauseEnd ? 'pause' : t < TL.dissolveEnd ? 'dissolve' : t < TL.mergeEnd ? 'merge' : t < TL.emergeEnd ? 'emerge'
    : t < TL.fillEnd ? 'fill' : t < TL.completeAt ? 'heart' : 'complete';
}
const heartStageAt = (t, TL) => t < TL.fillEnd ? null : t < TL.heartArriveEnd ? 'gather' : t < TL.heartHoldEnd ? 'hold' : t < TL.heartScatterEnd ? 'scatter' : 'settled';

/**
 * Build everything (no reunion needed yet). Adds only: dust Points, butterfly InstancedMesh, trail Points, 2 sprites, stars, 1 PointLight.
 * @param {{scene,camera,renderer, autoStart?:boolean, quality?:'desktop'|'mobile', timeline?:object, params?:object, counts?:object, seed?:number}} opts
 * @returns controller (also available from getTransformationController())
 */
export function createTransformation(opts = {}) {
  if (S) disposeTransformation();
  const { scene, camera, renderer } = opts;
  if (!scene || !camera || !renderer) throw new Error('createTransformation({scene, camera, renderer}) — pass Agent 1\'s existing scene, camera and renderer.');
  const chars = getCharacters();
  if (!chars) throw new Error('createTransformation: call createCharacters(scene) first.');

  const TL = { ...DEFAULT_TIMELINE, ...(opts.timeline || {}) }, params = { ...DEFAULT_PARAMS, ...(opts.params || {}) };
  const qualityName = opts.quality || detectQuality(), q = { ...QUALITY[qualityName], ...(opts.counts || {}) }, rnd = seeded(opts.seed ?? 20260612);
  const center = new THREE.Vector3(...STAGE.center);
  const director = new CameraDirector(STAGE); director.begin(camera, TL);          // provisional; re-captured on start
  const dissolver = new Dissolver(chars, center, rnd);
  const particles = new ParticleSystem(dissolver, q.particles, rnd, center);
  const swarm = new ButterflySwarm(q, TL, STAGE, rnd, t => director.pose(t, new THREE.Vector3(), new THREE.Vector3()));
  const atmosphere = new Atmosphere(scene, renderer, center, q, rnd);
  scene.add(particles.points, swarm.mesh, swarm.trails);

  const gl = renderer.getContext(), pr = renderer.getPixelRatio();
  const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
  S = { scene, camera, renderer, TL, params, q, qualityName, rnd, center, director, dissolver, particles, swarm, atmosphere,
    t: 0, started: false, paused: false, complete: false, phase: 'idle', lastReunionTime: 0, baked2: false, alive: dissolver.total, maxPoint: Math.min(range ? range[1] : 64, 96 * pr), unsub: null, controller: null };

  // compile every shader now (not mid-film): briefly make the new objects renderable
  const vis = [particles.points.visible, swarm.mesh.visible, swarm.trails.visible, atmosphere.glow.visible, atmosphere.stars.visible], cnt = swarm.mesh.count;
  particles.points.visible = swarm.mesh.visible = swarm.trails.visible = atmosphere.glow.visible = atmosphere.stars.visible = true; swarm.mesh.count = 1; swarm.trailGeo.setDrawRange(0, 1);
  try { renderer.compile(scene, camera); } catch (e) { /* non-fatal */ }
  [particles.points.visible, swarm.mesh.visible, swarm.trails.visible, atmosphere.glow.visible, atmosphere.stars.visible] = vis; swarm.mesh.count = cnt; swarm.trailGeo.setDrawRange(0, 0);

  if (opts.autoStart !== false) {
    S.unsub = onReunionComplete(() => startTransformation());
    if (getReunionState().complete) startTransformation();
  }

  S.controller = {
    params, timeline: TL, quality: qualityName,
    start: o => startTransformation(o), reset: () => resetTransformation(),
    restart: () => { resetTransformation(); return startTransformation({ force: true }); },
    seek(t) { S.t = Math.max(0, t); if (!S.started) { startTransformation({ force: true }); S.t = Math.max(0, t); } },
    pause() { S.paused = true; }, resume() { S.paused = false; }, setTimeScale(v) { params.timeScale = v; },
    getState: () => getTransformationState(), onPhase: cb => onTransformationPhase(cb), onComplete: cb => onTransformationComplete(cb),
    getCameraPose: t => { const p = director.pose(t, new THREE.Vector3(), new THREE.Vector3()); return { position: p.pos, target: p.target }; },
    objects: { dust: particles.points, butterflies: swarm.mesh, trails: swarm.trails, glow: atmosphere.glow, haze: atmosphere.haze, stars: atmosphere.stars, light: atmosphere.light },
    dispose: () => disposeTransformation(),
  };
  return S.controller;
}

/** Begin the transformation. Refuses to run before Agent 1's reunion has completed unless { force:true }. Returns true if started. */
export function startTransformation(o = {}) {
  if (!S) throw new Error('createTransformation() first.');
  if (!o.force && !getReunionState().complete) { console.warn('[transformation] reunion not complete yet — start ignored (use {force:true} to override).'); return false; }
  S.t = 0; S.started = true; S.complete = false; S.paused = false; S.phase = 'idle'; S.baked2 = false;
  S.director.begin(S.camera, S.TL);                                           // first key = Agent 1's final camera
  S.dissolver.ordered = false; S.dissolver.snapshot();                         // final pose → release order
  S.particles.refreshRelease(); S.particles.bake();
  S.lastReunionTime = getReunionState().time;
  return true;
}

/** Put every object we touched back and hide our effects (Agent 1's scene is restored; camera control returns to Agent 1). */
export function resetTransformation() {
  if (!S) return;
  S.started = false; S.t = 0; S.complete = false; S.phase = 'idle';
  S.dissolver.restore(); S.atmosphere.reset();
  S.particles.points.visible = false; S.swarm.mesh.visible = false; S.swarm.mesh.count = 0; S.swarm.alive = 0; S.swarm.trails.visible = false;
}

/** Call once per frame AFTER renderCharacters() and updateCamera(), BEFORE renderer.render(). dt in seconds. */
export function updateTransformation(dt) {
  if (!S) return;
  const rs = getReunionState();
  if (S.started && rs.time + 0.5 < S.lastReunionTime) { resetTransformation(); }   // Agent 1 replayed the reunion
  S.lastReunionTime = rs.time;
  if (!S.started) return;

  const { TL, params: P, camera, renderer, scene } = S, real = Math.min(dt, 0.1);
  if (!S.paused) S.t += real * P.timeScale;
  const t = S.t;

  // 1) the real letters: live until just before the dissolution, then driven by us
  const D0 = TL.pauseEnd - 0.6;
  if (t < D0) { S.dissolver.snapshot(); S.baked2 = false; S.alive = S.dissolver.total; }
  else { if (!S.baked2) { S.particles.bake(); S.baked2 = true; } S.alive = S.dissolver.apply(t, TL); }
  S.dissolver.present(t, TL, S.alive);

  // 2) camera
  S.director.setView(camera.aspect, camera.fov);
  const focus = P.cameraControl ? S.director.apply(camera, t) : camera.position.distanceTo(S.center);
  camera.updateMatrixWorld();

  // 3) shared environment for the GPU effects
  const fogD = scene.fog && scene.fog.density ? scene.fog.density : 0.045;
  const env = { params: P, realDt: real, pixelScale: renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)), pixelRatio: renderer.getPixelRatio(),
    maxPointSize: S.maxPoint, focus, fogDensity: fogD, glowRamp: 1, cameraPos: [camera.position.x, camera.position.y, camera.position.z] };
  env.glowRamp = S.atmosphere.update(t, TL, env) * 1.0 + 0.25;
  S.particles.update(t, TL, env);
  S.swarm.update(t, env);

  // 4) events
  const ph = phaseAt(t, TL);
  if (ph !== S.phase) { S.phase = ph; phaseCbs.forEach(f => f(getTransformationState())); }
  if (t >= TL.completeAt && !S.complete) { S.complete = true; completeCbs.forEach(f => f(getTransformationState())); }
  else if (t < TL.completeAt && S.complete) S.complete = false;
}

/** Snapshot of the transformation. */
export function getTransformationState() {
  if (!S) return { phase: 'uninitialised', started: false, complete: false, time: 0, duration: 0, progress: 0 };
  const { TL, t } = S;
  return { phase: S.started ? phaseAt(t, TL) : 'idle', heartStage: S.started ? heartStageAt(t, TL) : null, started: S.started, running: S.started && !S.paused, paused: S.paused,
    complete: S.complete, time: t, duration: TL.completeAt, progress: Math.min(1, t / TL.completeAt),
    counts: { particles: S.particles.count, letterFragments: S.alive, butterflies: S.swarm.alive, butterfliesTotal: S.swarm.N },
    heartProgress: S.started ? S.swarm.heartProgress(t) : 0, quality: S.qualityName, timeline: TL };
}

/** Fires once when the whole sequence (through the heart scatter) is done. Returns an unsubscribe function. */
export function onTransformationComplete(cb) { completeCbs.add(cb); return () => completeCbs.delete(cb); }
/** Fires on every phase change (pause, dissolve, merge, emerge, fill, heart, complete) — handy for Agent 3's captions/audio. */
export function onTransformationPhase(cb) { phaseCbs.add(cb); return () => phaseCbs.delete(cb); }
export const getTransformationController = () => (S ? S.controller : null);
/** Call from your resize handler (also re-fitted automatically every frame). */
export function resizeTransformation() { if (S) S.director.setView(S.camera.aspect, S.camera.fov); }

/** Remove everything we added and free GPU resources. */
export function disposeTransformation() {
  if (!S) return;
  if (S.unsub) S.unsub();
  resetTransformation();
  S.scene.remove(S.particles.points, S.swarm.mesh, S.swarm.trails);
  S.particles.dispose(); S.swarm.dispose(); S.atmosphere.dispose();
  S = null;
}
