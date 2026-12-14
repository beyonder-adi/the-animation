# Kritika · Cindrella · Mushku — a 3D romantic film

One complete, working 3D website (Three.js r160, bundled locally — **no CDN, no build step, no installs**).
It starts with one tap on **Tap to begin** (browsers only allow sound after a tap), then plays by itself: universe → typographic characters → reunion → dissolution → butterflies → heart → your personal message → replay.

## 0. Add your music

Put your song in the **`audio`** folder and name it **`music.mp3`** (`music.m4a`, `music.ogg` or `music.wav` also work) (keep it under about 5 MB; GitHub's web upload limit is 25 MB per file; use a song you have the rights to, because a public repository can be downloaded by anyone).

* Starts when the visitor taps **Tap to begin**, fades in, and loops.
* Fades down to under half volume while your message is on screen, fades out on Replay and restarts with the film.
* A small round button (top-right) pauses and plays the music; the film itself keeps going either way. If there is no `music.mp3`, the button is hidden and the film simply plays silently.
* Volume: change `0.7` in `createMusic('./audio/music.mp3', 0.7)` in `main.js` (0 to 1).
* Music pauses when the tab is hidden. On iPhones the volume fade is ignored by the system (sound plays at the device volume); Android and desktop fade normally.
* Testing without the tap screen: add `?nogate` to the address (no sound will play).

## Task 2 update (butterflies, colours, controls)

* **Eight butterfly colours**, shuffled so every colour appears in the sky and inside the heart: pearl white, ivory, blush pink, dusty rose, lavender, pale lilac, champagne gold, soft blue (`BUTTERFLY_COLOURS` at the top of `butterflies.js`).
* Butterflies now fly through the **whole universe**: close to the viewer, mid-space, far background, and out to the sides, above and behind the camera; far ones travel wider paths instead of hovering.
* The heart is deeper (more volume) and multicoloured; wings glow a little more softly against the dark.
* **Soul look (`characters.js`)**: Kritika and Cindrella are now luminous souls made of words: delicate glowing letters over a softly lit body that goes from midnight-blue inside to brilliant white at the edges, wrapped in a layered halo, with their own names drifting up around them like sparks. Smoother shapes too (round head, flowing gown for her, long coat for him). Phones use fewer glow layers and fewer drifting words to stay smooth.
* **Ball dance, faster and fuller (`reunion.js`)**: ten distinct moves in 24 seconds at a quicker tempo: bow, close hold with a fast rock, waltz circuit round the floor, pirouette apart with hands joined, reversed circuit with a whirl, hop-spin, dip, twirl, wide pendulum sway, tight swirl into the hug.
* (older note) **Ball dance (`reunion.js`)**: the dance is now a long, 24-second ballroom number: formal bow and clasp, close ballroom hold with a rocking sway, a grand waltz where the couple glides twice round the floor in a closed hold (with the 3-beat rise and fall and a flaring skirt), a whirl of natural turns, a romantic dip, a twirl under the joined hand, then a tight swirl melting into the hug. The camera sweeps wide to follow them and the lights warm to rose. The film is about 17 seconds longer overall; the cat, hug, and everything after are shifted to match.
* Music button is now a clear **pause / play** button; several audio formats are accepted.
* Replay also resets the butterfly counter.

## 1. Add your personal message (the only thing you need to edit)

Open **`message.js`** and replace the placeholder text:

```js
export const PERSONAL_MESSAGE = "[MESSAGE WILL BE PROVIDED LATER]";
```

* A **blank line** starts a new paragraph (paragraphs fade in one after another).
* `\n` (or a real line break inside a backtick string) is a line break inside a paragraph.
* Wording is shown **exactly as typed** (it is inserted as plain text, never rewritten).
* While the placeholder is still there, nothing is shown at the end — only the Replay button.
* For long messages use backticks so you can press Enter normally:
  ```js
  export const PERSONAL_MESSAGE = `First line
  second line

  New paragraph.`;
  ```
* The font (Cormorant Garamond, included in `fonts/`) covers Latin letters. Other scripts fall back to the phone's own serif font.

## 2. Test on your computer

The page must be served over http (browsers block ES modules from `file://`). Any one of these, run inside this folder:

```
python3 -m http.server 8000      # then open http://localhost:8000
npx serve .                      # alternative
```

Add `?intro=0.5` to the address to skip most of the opening, or `?quality=mobile` / `?quality=desktop` to force a quality preset.

## 3. Publish on GitHub Pages

1. Create a new repository on github.com (public, e.g. `for-kritika`).
2. Upload **everything in this folder** (drag the files and the `vendor`, `fonts`, `docs` folders into "Add file → Upload files") so that **`index.html` is at the top level of the repository**. Include the hidden file `.nojekyll` (already in the folder; if your uploader hides it, it is optional).
3. Go to **Settings → Pages**. Under *Build and deployment* choose **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, then **Save**.
4. After about a minute the site is at `https://<your-username>.github.io/<repository-name>/`.

All paths are relative, so it works both at a project URL (`…/repo-name/`) and at a custom domain. Nothing is fetched from other websites.

## 4. Project structure

| File | Origin | Role |
|---|---|---|
| `index.html`, `styles.css`, `main.js` | Agent 3 | page, loader, overlays; `main.js` is the single conductor / single animation loop |
| `universe.js` | Agent 3 | Act 1: twinkling stars, far nebula glows, golden motes |
| `music.js`, `audio/` | Agent 3 | background music, fades, mute; **put `music.mp3` in `audio/`** |
| `finale.js`, `message.js` | Agent 3 | Act 7: message reveal + Replay button; **`message.js` is where your text goes** |
| `scene.js`, `characters.js`, `reunion.js` | Agent 1 | scene/lighting/camera, typographic bodies, walk–hug–cat-jump (small edits, see §6) |
| `transformation.js`, `dissolve.js`, `particles.js`, `butterflies.js`, `butterflyGeometry.js`, `shaders.js`, `cameraDirector.js`, `atmosphere.js`, `config.js` | Agent 2 | dissolution, particle merge, butterflies, heart, second-half camera (one small edit, see §6) |
| `vendor/three.module.min.js` | Three.js r160 (MIT) | the 3D engine, bundled locally |
| `fonts/` | Cormorant Garamond (SIL OFL) | message typography |
| `docs/` | — | preview image |

## 5. How the film is sequenced (about 105 seconds + reading time)

| Time (after tap) | Act | Driven by |
|---|---|---|
| tap | Loader waits for "Tap to begin"; music starts | `main.js`, `music.js` |
| 0–6.5 s | 1 Universe: near-black midnight sky, faint stars/nebula, sparse dust; camera glides in | `universe.js`, `main.js` |
| 6.5–9.5 s | 2 Characters materialise facing each other (letters assemble bottom-up) | `characters.js`, `reunion.js` |
| 9.5–13.5 s | 3a They walk toward each other (a little quicker); the cat trots after Kritika | `reunion.js` |
| 13.5–20.5 s | 3b **Dance** (7 s, five moves): clasp and passionate rock, fast waltz spin, romantic dip, twirl under the joined hand, tight swirl | `reunion.js` |
| 20.5–22.6 s | 3c Embrace (arms reach round each other's backs) | `reunion.js` |
| 22.5–29 s | 3d The cat walks over, crouches, hops and lands beside Kritika, then sits; all three hold together | `reunion.js` |
| 29–41 s | 4 Dissolution and particle merge (starts only after the reunion completes) | Agent 2 |
| 41–58 s | 5 Butterflies hatch and fly | Agent 2 |
| 58–82 s | 6 Heart, then scatter | Agent 2 |
| ≈ 82 s → | 7 Your message fades in (only after the butterflies finish), then Replay | `finale.js` |

Replay fades to dark, resets characters, letters, particles, butterflies, lights, camera and message, and plays again. It never starts a second animation loop.

## 6. Modifications made to Agent 1 and Agent 2 code

### Task 1 (characters, choreography, universe) — see `docs/HANDOFF.md` for the full technical description
* `characters.js` (rewritten, same public functions): the names are now laid out as an orderly 3D typographic lattice (~300 larger words per human instead of ~1,900 tiny random ones; ~3–4 cm letters, wider letter spacing, sturdier strokes), still real extruded 3D words. Better proportions (waist, hips, shoulders, long hair and a skirt for Kritika; broader shoulders for Cindrella), rounded joints, a near-invisible dark body core that separates front lettering from back lettering, a champagne-metal material with a procedural studio reflection map, and a mirrored ground reflection that shares the letters' instance buffers. The cat has an articulated four-legged rig (two-bone legs, curled tail, ears).
* `rig.js` (new): two-bone IK so arms reach real targets on the partner's body and feet stay planted on the ground.
* `reunion.js` (rewritten, same public API): materialise → face each other → gradual approach → **5-second dance with a turn** → natural embrace → Mushku follows Kritika, approaches, crouches, makes a small hop, lands **beside** them and settles. No floating or hanging limbs.
* `scene.js` (rewritten): near-black midnight background, soft light pool and volumetric shaft that follow the couple, champagne key / dusty-pink to rose-gold rim lighting that evolves with the story, translucent ground for reflections, new camera path (wide → two-shot → slow orbit around the dance → close embrace framing). `universe.js`: fainter nebulae. `main.js`: small wiring (environment map, light focus, core fade, reflection sync, lighter settings on phones).
* Agent 2's transformation, butterflies, heart, `finale.js`, `message.js`, `music.js`: unchanged.

### Earlier tasks
* Integration: instanced word meshes are added to the scene (not the group) so instance matrices are not transformed twice; `scene.js` got `createScene` options and a canvas-size-based resize; `atmosphere.js` lost one line that eased the ground gloss; `reunion.js` got `resetReunion()`.
* Agent 3 (new): local three.js, loader, Act 1 universe, single loop and state machine, message and replay, music, adaptive resolution, orientation handling, context-loss handling.

## 7. What was tested (and how)

All of the following were run in a real Chromium browser (software WebGL) against this exact code, stepping the film frame by frame and inspecting screenshots, with **no console errors or warnings**:

| # | Check | Result |
|---|---|---|
| 1 | Initial loading (loader → fade into universe) | pass |
| 2 | Character appearance | pass (letters assemble into bodies) |
| 3 | Walking | pass (planted-foot IK, ≤ ~2.3 m/s foot peak, no pops in a frame-by-frame joint-speed scan) |
| 4 | Dance (5 s) and hug | pass (arms wrap around real targets on the partner's back; checked from side, top and front) |
| 5 | Cat: walk, follow, crouch, hop, land beside them, sit | pass (inspected frame by frame up close) |
| 6 | Typography dissolution | pass (real KRITIKA/CINDRELLA/MUSHKU/BHONDU letters tumble apart, thousands of particles) |
| 7 | Particle merging | pass |
| 8–9 | Butterfly emergence and flight | pass (130 mobile preset / 240 desktop preset) |
| 10 | Heart formation | pass (recognisable on landscape and portrait) |
| 11 | Butterfly scattering | pass |
| 12 | Message reveal (with a temporary test text, multi-paragraph, multi-line) | pass; placeholder correctly shows nothing |
| 13 | Replay via the real button, twice | pass; state fully reset; second run identical |
| 14 | Mobile: Android UA, 390×844 portrait, rotation to/from 844×390 landscape, no scroll/overflow | pass |
| 15 | Memory/leaks: scene objects 91→91, geometries 15→15, textures 13→13, shader programs 15→15 after a full replay; JS heap did not grow | pass |
| — | Music: tap gate, play, loop, mute/unmute, quieter under message, fade-out + restart on Replay, silent fallback when no file (tested with a generated test tone) | pass |
| — | Adaptive resolution (simulated slow frames steps 1.5→0.75, fast frames untouched) | pass |
| — | JS cost per frame (mobile preset): ≈0.55 ms reunion (incl. IK), ≈0.7 ms dissolve/merge, ≈1.6 ms butterflies on a desktop-class CPU | measured |

## 8. Known limitations (please read)

* The bodies are stylised typographic sculptures (columns of names running down limbs, a faceted mannequin-like silhouette, simple blocky heads), not realistic people. The names read top-to-bottom on limbs and torso (and left-to-right on the cat's flanks).
* The dance and hug are procedural (IK to targets), not motion-captured; arms and torsos can overlap slightly at some angles during the turn.
* The cat settles into a low seated "loaf" beside Kritika (the same pose from every angle).
* Frame rate on real phones is still unmeasured: ~27 draw calls and ~320k triangles per frame on the phone preset, reflections at half density on phones (`?noreflect` turns them off).

* **Not tested on a physical phone.** The sandbox only has software WebGL, so real frame-rate on your Android phone is unmeasured. The design is conservative for phones (lighter preset, capped pixel ratio, automatic resolution step-down), and GPU fill-rate from the glowing particles is the likeliest bottleneck. If a phone struggles, lower `maxPixelRatio` in `main.js` or use `?quality=mobile`.
* No true post-processed depth of field (too costly for phones): depth cues come from fog, soft light, vignette and Agent 2's defocus on particles. Reflections are a faint floor sheen, not a mirror.
* Butterfly wings are alpha-blended without per-wing depth sorting, so heavily overlapping wings can blend in slightly arbitrary order.
* The message typeface covers Latin characters only (other scripts use the device font).
* Sound needs the one "Tap to begin" (a browser rule, not a choice). The music is not synchronised to the animation beats; it just plays and loops. The film plays once per load (Replay restarts it) and is not skippable by design.
