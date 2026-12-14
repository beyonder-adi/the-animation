// main.js — Agent 3: the conductor. ONE renderer, ONE scene, ONE camera, ONE animation loop.
//
//   loader → ACT 1 universe → ACT 2/3 characters + reunion (Agent 1) → ACT 4/5/6 dissolution, butterflies, heart (Agent 2)
//   → ACT 7 personal message → replay (resets everything, never creates a second loop).
import * as THREE from 'three';
import { createScene, updateCamera } from './scene.js';
import { createCharacters, renderCharacters, getCharacters, setBodyCore, syncCharacterExtras } from './characters.js';
import { startReunion, resetReunion, updateReunion, getReunionState } from './reunion.js';
import { createTransformation, updateTransformation, resetTransformation, resizeTransformation, onTransformationComplete, getTransformationState } from './transformation.js';
import { createUniverse } from './universe.js';
import { Finale } from './finale.js';
import { createMusic } from './music.js';

const $ = id => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const MANUAL = qs.has('manual'), DEBUG = MANUAL || qs.has('debug');
const MOBILE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 900);
const music = createMusic(['./audio/music.mp3', './audio/music.m4a', './audio/music.ogg', './audio/music.wav'], 0.7);
const GATE = !MANUAL && !qs.has('nogate');                         // "Tap to begin" (needed so the browser allows sound)
const INTRO = qs.has('intro') ? +qs.get('intro') : 6.5;          // seconds of pure universe before the characters appear
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = x => (x = clamp(x), x * x * (3 - 2 * x));
const tick = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── state ────────────────────────────────────────────────────────────────────────────────────────────────────
let S = null;                    // everything created at boot (see boot())
let stage = 'loading';           // loading | intro | film | message
let introT = 0, clock = 0, master = 1, busy = false, loopStarted = false, paused = false;
const P0 = new THREE.Vector3(-2.2, 1.5, 15.5), L0 = new THREE.Vector3(0, 3.8, -8);       // Act 1 opening shot: low, looking out at the sky
const focus = new THREE.Vector3(), L1 = new THREE.Vector3(0, 1.25, 0), tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();   // L1 = Agent 1's first look-at

function setCharactersVisible(v) { const C = getCharacters(); if (C) Object.values(C).forEach(c => { c.group.visible = v; }); }

// ── one frame of the whole film ─────────────────────────────────────────────────────────────────────────────────
function frame(dt, draw = true) {
  const { scene3, camera, renderer, universe, tf, finale } = S;
  clock += dt;
  if (stage === 'intro') { introT += dt; if (introT >= INTRO) { stage = 'film'; setCharactersVisible(true); startReunion(); } }

  updateReunion(dt); renderCharacters();                              // Agent 1: pose + skin the typographic bodies
  const rs = getReunionState();
  updateCamera(camera, rs.time);                                      // Agent 1's cinematic dolly
  if (stage === 'intro') {                                            // Act 1: glide from the open sky into Agent 1's first shot
    const k = sm(introT / INTRO); tmpP.copy(camera.position); camera.position.lerpVectors(P0, tmpP, k);
    camera.position.x += Math.sin(clock * .35) * .15 * (1 - k); camera.lookAt(tmpL.lerpVectors(L0, L1, k));
  }
  scene3.update(dt, rs.time, focus.set((rs.positions.kritika.x + rs.positions.cindrella.x) / 2, 0, (rs.positions.kritika.z + rs.positions.cindrella.z) / 2));   // lights, pool, dust follow the couple
  universe.update(dt, clock, renderer.getPixelRatio());               // Act 1 backdrop
  updateTransformation(dt);                                           // Agent 2: dissolve → particles → butterflies → heart (takes the camera once started)
  { const ts = getTransformationState(); setBodyCore(ts.started ? 1 - sm((ts.time - .2) / 2.2) : 1); }   // the dark cores fade away as the typography starts to break apart
  syncCharacterExtras();                                              // ground reflections follow the letters

  // while the message is on screen the swarm recedes so nothing competes with the words
  const target = stage === "message" && finale.paras.length ? .15 : 1;
  master += (target - master) * (1 - Math.exp(-dt * 1.3)); tf.params.master = master;

  if (draw) renderer.render(scene3.scene, camera);
}

// ── adaptive resolution: protect the frame-rate on ordinary phones ──────────────────────────────────────────────────
const perf = { n: 0, slow: 0, skip: 90, minPR: MOBILE ? .75 : 1 };
function watchPerformance(rawDt) {
  if (perf.skip > 0) { perf.skip--; return; }                         // ignore shader-compile / startup hitches
  if (rawDt > .12) return;                                            // tab switches & one-off stalls are not "slow rendering"
  perf.n++; if (rawDt > 1 / 34) perf.slow++;
  if (perf.n >= 60) {
    if (perf.slow / perf.n > .55) { const cur = S.scene3.getPixelRatio(); if (cur > perf.minPR + .01) { const nv = Math.max(perf.minPR, cur - .25); S.scene3.setPixelRatio(nv); perf.skip = 45; if (DEBUG) console.log('[perf] pixel ratio →', nv); } }
    perf.n = perf.slow = 0;
  }
}

// ── resize / orientation ─────────────────────────────────────────────────────────────────────────────────────────
let rz = 0;
function onResize() { if (!S || rz) return; rz = requestAnimationFrame(() => { rz = 0; S.scene3.resize(); resizeTransformation(); S.finale.fit(); }); }
function bindResize() {
  addEventListener('resize', onResize); addEventListener('orientationchange', () => { onResize(); setTimeout(onResize, 250); setTimeout(onResize, 700); });
  if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
}

// ── replay: reset EVERYTHING; the existing loop keeps running (no second loop is ever created) ───────────────────────────────
async function replay() {
  if (busy || !S) return; busy = true;
  S.curtain.classList.add('on'); S.finale.button.classList.remove('on'); music.stop(); await sleep(950);
  S.finale.reset(); resetTransformation(); resetReunion();             // letters, particles, butterflies, lights, exposure, ground, shaft, camera
  setCharactersVisible(false); master = 1; S.tf.params.master = 1;
  stage = 'intro'; introT = 0; clock = 0; perf.skip = 30;
  S.universe.update(0, 0, S.renderer.getPixelRatio());
  music.start(); await tick(); await tick(); S.curtain.classList.remove('on'); await sleep(400); busy = false;
}

// ── boot ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const progress = f => { const el = $('loadbar'); if (el) el.style.transform = `scaleX(${f})`; };
async function boot() {
  const canvas = $('c');
  if (!(() => { try { return !!(canvas.getContext('webgl2') || canvas.getContext('webgl')); } catch { return false; } })()) {
    $('loadnote').textContent = 'This film needs WebGL, which this browser has turned off.'; $('loadnote').hidden = false; return; }
  await tick(); progress(.1);
  try { await Promise.race([Promise.all([document.fonts.load('italic 400 24px "Cormorant Garamond"'), document.fonts.load('400 24px "Cormorant Garamond"')]), sleep(1500)]); } catch {}
  progress(.2); await tick();

  const scene3 = createScene(canvas, { maxPixelRatio: MOBILE ? 1.5 : 1.75, antialias: true, shadowSize: MOBILE ? 512 : 1024, dust: MOBILE ? 160 : 320 });
  const { scene, camera, renderer } = scene3;
  const universe = createUniverse(scene, { mobile: MOBILE }); progress(.35); await tick();
  createCharacters(scene, { envMap: scene3.envMap, reflections: !qs.has('noreflect'), ...(qs.has('density') ? { density: +qs.get('density') } : {}) }); setCharactersVisible(false); progress(.6); await tick();
  const tf = createTransformation({ scene, camera, renderer, quality: qs.get('quality') || undefined, autoStart: true }); progress(.85); await tick();
  const finale = new Finale({ root: $('message'), scrim: $('scrim'), button: $('replay') });
  S = { scene3, camera, renderer, universe, tf, finale, curtain: $('curtain') };
  if (DEBUG) window.__film = { frame, get stage() { return stage; }, get S() { return S; }, getTransformationState, getReunionState, replay, master: () => master, perf, watchPerformance };

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); paused = true; });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  bindResize(); $('replay').addEventListener('click', replay);
  // Act 7 trigger: only when Agent 2 reports the butterfly sequence (through the heart scatter) is complete
  onTransformationComplete(() => { if (stage !== 'film') return; stage = 'message'; music.duck(); finale.show(); });

  universe.setAmount(0); frame(0, true); progress(1); await tick();    // first frame compiles the remaining programs while the loader is still up
  if (GATE) {                                                         // wait for one tap: unlocks audio and starts the film
    const begin = $('begin'); begin.hidden = false; $('loadbar').parentElement.style.opacity = 0;
    await new Promise(r => begin.addEventListener('click', r, { once: true }));
    music.start();
  }
  const mute = $('mute');                                             // play / pause button for the music (the film itself never stops)
  if (GATE && music.available) { mute.hidden = false; mute.addEventListener('click', () => { const off = music.toggleMute(); mute.classList.toggle('off', off); $('slash').style.display = off ? '' : 'none'; $('pausei').style.display = off ? 'none' : ''; mute.setAttribute('aria-label', off ? 'Play music' : 'Pause music'); }); }
  if (GATE) setTimeout(() => { if (!music.available) mute.hidden = true; }, 2000);
  stage = 'intro'; introT = 0; clock = 0; universe.setAmount(1);
  $('begin').hidden = true; $('loader').classList.add('done'); S.curtain.classList.remove('on');
  setTimeout(() => $('loader').remove(), 1600);

  if (!MANUAL) startLoop(); else window.__ready = true;
}

function startLoop() {
  if (loopStarted) return; loopStarted = true; let last = performance.now();                  // the single animation loop of the page
  S.renderer.setAnimationLoop(now => {
    const raw = (now - last) / 1000; last = now; if (paused) return;
    frame(Math.min(.05, raw)); watchPerformance(raw);
  });
}
boot().catch(err => { console.error(err); const n = $('loadnote'); if (n) { n.textContent = 'Something went wrong while loading. Please refresh.'; n.hidden = false; } });
