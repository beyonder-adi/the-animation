// config.js — shared constants for Agent 2's transformation (CPU + GPU read the same numbers).
// All times are seconds since startTransformation(). Agent 3 may pass overrides via
// createTransformation({ timeline: {...}, params: {...}, quality: 'mobile' | 'desktop' }).

/** Timeline. Phases: pause → dissolve → merge → emerge → fill → heart → complete. */
export const DEFAULT_TIMELINE = {
  pauseEnd: 4.5,          // S1 → S2 : emotional pause, camera pushes in, motes appear
  dissolveEnd: 12.5,      // S2 → S3 : window in which every letter-instance is released
  mergeEnd: 20.0,         // S3 → S4 : particles spiral into one luminous formation
  emergeEnd: 29.0,        // S4 → S5 : butterflies hatch out of the formation
  fillEnd: 38.0,          // S5 → S6 : butterflies spread through the whole environment
  heartArriveEnd: 44.0,   //   heart fully formed
  heartHoldEnd: 48.5,     //   heart held
  heartScatterEnd: 52.5,  //   heart gently scattered
  completeAt: 54.0,       // transformation-complete event fires; butterflies keep flying
  moteStart: 0.6,         // glowing motes begin to appear
  gatherStart: 8.5,       // earliest time any particle may start travelling to the centre
  gatherDur: 5.5,         // travel time to the formation (per particle, +jitter)
  burstStart: 20.0,       // formation begins to bloom into drifting golden dust
  burstEnd: 29.0,
  butterflySpawnStart: 20.6,
  butterflySpawnEnd: 30.5,
};

/** World-space anchor points of the sequence (derived from Agent 1's final shot). */
export const STAGE = {
  center: [0, 1.32, 0.12],     // heart of the hug: where everything gathers
  heartCenter: [0, 2.75, 0.4], // centre of the butterfly heart
  heartWidth: 4.4,             // metres
};

/** Display-space palette (matches Agent 1: ivory type, dusty pink, muted gold). */
export const PALETTE = {
  ivory: [0.953, 0.918, 0.843],
  pink: [0.847, 0.631, 0.659],
  gold: [0.788, 0.635, 0.310],
  glowGold: [1.0, 0.76, 0.38],
  glowPink: [1.0, 0.66, 0.72],
  bg: 0x070d24,
};

export const QUALITY = {
  desktop: { particles: 18000, butterflies: 240, heart: 140, trailBflies: 72, trailLen: 12, stars: 900, wingS: 8, wingT: 6, fragments: 520 },
  mobile:  { particles: 7500,  butterflies: 130, heart: 80,  trailBflies: 30, trailLen: 8,  stars: 420, wingS: 6, wingT: 4, fragments: 240 },
};

/** Same heuristic family as Agent 1 (UA) plus memory/cores/screen so low-end desktops also get the light preset. */
export function detectQuality() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const lowMem = navigator.deviceMemory && navigator.deviceMemory <= 4;
  const lowCpu = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
  return ua || lowMem || lowCpu ? 'mobile' : 'desktop';
}

/** Live-tunable parameters (Agent 3 can mutate controller.params at any time). */
export const DEFAULT_PARAMS = {
  timeScale: 1,           // playback speed
  master: 1,              // global opacity of everything this module draws
  particleSize: 1,        // multiplier on dust size
  glow: 1,                // formation / particle glow strength
  butterflyScale: 1,      // multiplier on butterfly size
  flapSpeed: 1,           // wing-beat frequency multiplier
  trails: 1,              // 0 disables glowing trails
  heartScale: 1,          // heart size multiplier
  cameraControl: true,    // false → transformation never touches the camera
  dof: 1,                 // 0 disables the cheap bokeh-style defocus on particles
  stars: 1,               // distant star dust (universe feeling)
};

/** Motion constants shared by the GPU particle shader and the CPU fragment mover (keep in sync). */
export const PATH = {
  driftRate: 1.1,
  gatherDelay: 1.4,
  gatherJitter: 1.6,
  turbulence: 0.12,
  swirlBase: 2.5,
  swirlRand: 4.5,
};
