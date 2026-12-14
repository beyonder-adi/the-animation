// music.js — background music with clock-based fades, a mute toggle and safe failure (no file = silent film).
// Browsers only allow sound after a tap, so start() must be called from a click/tap handler (see main.js "Tap to begin").
// `src` may be one path or a list: the first that loads is used (so music.mp3, music.m4a, music.ogg, music.wav all work).
export function createMusic(src, volume = 0.7) {
  const list = [].concat(src); let li = 0;
  const a = new Audio(); a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', ''); a.src = list[0];
  let target = 0, muted = false, failed = false, tick = 0, f = null;
  a.addEventListener('error', () => {
    if (li < list.length - 1) { a.src = list[++li]; if (target > 0 && !muted) a.play().catch(() => {}); return; }   // try the next format
    failed = true; console.info('[music] no audio found (', list.join(', '), ') — the film will play silently.'); });
  const run = () => {                                    // volume follows the clock, not the frame-rate
    const k = Math.min(1, (performance.now() - f.t0) / f.dur), e = k * k * (3 - 2 * k);
    a.volume = Math.min(1, Math.max(0, f.v0 + (f.v1 - f.v0) * e));
    if (k >= 1) { clearInterval(tick); tick = 0; if (f.v1 === 0) a.pause(); }
  };
  const fadeTo = (v, seconds = 2) => {
    target = v; const goal = muted ? 0 : v;
    if (a.paused && goal > 0 && !failed) a.play().catch(() => {});
    f = { t0: performance.now(), v0: a.volume, v1: goal, dur: Math.max(250, seconds * 1000 * Math.min(1, Math.abs(goal - a.volume) / volume + .15)) };
    clearInterval(tick); tick = setInterval(run, 40); run();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) a.pause(); else if (target > 0 && !muted && !failed) a.play().catch(() => {}); });
  return {
    get available() { return !failed; },
    start() { try { a.currentTime = 0; } catch {} a.volume = 0; fadeTo(volume, 3); },   // call from a tap
    duck() { fadeTo(volume * 0.45, 3); },                                              // quieter under the message
    restore() { fadeTo(volume, 2); },
    stop() { fadeTo(0, 0.9); },
    toggleMute() { muted = !muted; fadeTo(target, 0.6); return muted; },
  };
}
