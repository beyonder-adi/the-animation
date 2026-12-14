// finale.js — Act 7: the personal message and the replay button (DOM overlay above the canvas).
// The text is never edited, paraphrased or reformatted: it is shown through textContent, exactly as supplied in message.js.
import { PERSONAL_MESSAGE, MESSAGE_PLACEHOLDER } from './message.js';

export class Finale {
  constructor({ root, scrim, button }) { this.root = root; this.scrim = scrim; this.button = button; this.timers = []; this.shown = false; this.paras = [];
    const raw = String(PERSONAL_MESSAGE ?? '').replace(/\r\n?/g, '\n').trim();
    this.text = raw === '' || raw === MESSAGE_PLACEHOLDER ? '' : raw;
    if (!this.text) console.info('[finale] No personal message set yet (see message.js) — nothing will be displayed at the end.');
    else this._build();
    this._fit = () => this.fit(); addEventListener('resize', this._fit); }

  _build() {
    this.root.textContent = '';
    this.paras = this.text.split(/\n[ \t]*\n+/).map(p => p.replace(/^\n+|\n+$/g, '')).filter(Boolean).map(p => {
      const el = document.createElement('p'); p.split('\n').forEach((line, i) => { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(line)); });
      this.root.appendChild(el); return el; });
  }

  /** Shrink the type (never below a readable floor) until the whole message fits the screen without scrolling. */
  fit() {
    if (!this.paras.length) return;
    const style = this.root.style; let size = Math.min(34, Math.max(19, innerWidth * .045 + 8)); const floor = 15;
    const avail = innerHeight * (innerWidth < 600 ? .74 : .70);
    style.fontSize = size + 'px';
    while (size > floor && this.root.scrollHeight > avail) { size -= 1; style.fontSize = size + 'px'; }
  }

  show(onDone) {
    this.shown = true; this.clear();
    const after = (ms, f) => this.timers.push(setTimeout(f, ms));
    if (!this.paras.length) { after(1800, () => { this.button.hidden = false; requestAnimationFrame(() => this.button.classList.add('on')); onDone && onDone(); }); return; }
    this.root.hidden = false; this.fit();
    this.scrim.classList.add('on');
    const gap = this.paras.length > 1 ? 2800 : 0, first = 1600;
    this.paras.forEach((p, i) => after(first + i * gap, () => p.classList.add('on')));
    const end = first + (this.paras.length - 1) * gap + 4200;                 // last paragraph has finished fading in
    after(end + 2600, () => { this.button.hidden = false; requestAnimationFrame(() => this.button.classList.add('on')); onDone && onDone(); });
  }

  clear() { this.timers.forEach(clearTimeout); this.timers.length = 0; }

  /** Instantly return to the pristine, hidden state (used by Replay). */
  reset() {
    this.clear(); this.shown = false;
    this.paras.forEach(p => p.classList.remove('on')); this.root.hidden = true;
    this.scrim.classList.remove('on'); this.button.classList.remove('on'); this.button.hidden = true;
  }
  dispose() { this.clear(); removeEventListener('resize', this._fit); }
}
