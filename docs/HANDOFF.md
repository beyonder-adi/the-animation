# HANDOFF — characters, choreography, scene (Task 1)

For the next agent (transformation / butterflies / heart / message). **Nothing in the transformation, butterfly, heart or message code was functionally changed.**
The characters you dissolve are different objects now (fewer, larger, structured words; see below) — everything you used before still works.

## 1. Architecture (one shared scene / renderer / loop)

```
main.js            single conductor + single animation loop (renderer.setAnimationLoop). Per frame, in this order:
   updateReunion(dt)            reunion.js     poses characters (bones) from the choreography clock
   renderCharacters()           characters.js  CPU-skins every word instance from the bones
   updateCamera(camera, t)      scene.js       camera path keyed to reunion time (intro glide in main.js)
   scene3.update(dt, t, focus)  scene.js       lights / pool / shaft / dust follow the couple
   universe.update(...)         universe.js    stars, nebulae, golden motes
   updateTransformation(dt)     transformation.js (Agent 2, untouched)  -- starts itself on onReunionComplete
   setBodyCore(1 -> 0)          characters.js  dark body cores fade out as the dissolution starts (driven by transformation state)
   syncCharacterExtras()        characters.js  ground-reflection meshes follow the letters' visibility
   renderer.render(...)
```
Files changed/added in this task: `characters.js` (rewritten), `reunion.js` (rewritten), `rig.js` (new), `scene.js` (rewritten), `universe.js` (tuned), `main.js` (small wiring edits), `README.md`, `docs/HANDOFF.md`.
Unchanged: `transformation.js, dissolve.js, particles.js, butterflies.js, butterflyGeometry.js, shaders.js, cameraDirector.js, atmosphere.js, config.js, finale.js, message.js, music.js`.

## 2. Characters (`characters.js`)

`createCharacters(scene, { density, envMap, reflections, reflectionShare })` -> `{ kritika, cindrella, mushku }`; `getCharacters()` returns the same object.
Each character:

| field | meaning |
|---|---|
| `group` | THREE.Group at ground level. `group.position` = world position, `group.rotation.y` = facing (local +z is "forward", local +x is the character's LEFT). Moved by reunion.js. |
| `bones` | map of `THREE.Bone` (see rigs below). Posed by reunion.js; **world matrices are what instances follow**. |
| `meshes` | `[{ mesh: InstancedMesh, items: [{bone, L, thr, col}] }]` — same shape as before. Kritika/Cindrella: 1 mesh (their name). Mushku: 2 meshes (MUSHKU, BHONDU). Instance matrix = `bone.matrixWorld * item.L` (uniform scale), rewritten each frame. |
| `material` | one shared MeshStandardMaterial. `emissiveIntensity` is driven by renderCharacters() before the transformation and by dissolve.js afterwards (as before). `setBodyCore()` also blends its emissive colour from the ivory baseline to the original tinted glow so your glow ramp is not washed out. |
| `reveal` (0..1) | materialisation progress (set by reunion.js). Letters scale in bottom-up. |
| `core` | one SkinnedMesh of near-black body volume (separates front lettering from back lettering). Fades with `setBodyCore(a)`; it is invisible after the dissolution starts. |
| `mirrors` | `[{ mesh, source }]` ground-reflection InstancedMeshes that **share the source's instanceMatrix/instanceColor buffers** (so letters dissolving/flying are mirrored automatically). `syncCharacterExtras()` copies `source.visible`. |
| `height, hipY, ankle, rig, count, male` | metrics (`rig` = segment lengths used by IK). `hipY` is the standing root height. |

Typography: **real extruded 3D word meshes** (`wordGeometry(word)`, width normalised to 1, facing +z). Words run down the axis of each limb/torso/cat flank in columns (reading downwards; upright on the cat's flanks) so they stay flat on curved surfaces. Letters are ~3–4 cm tall (cat ~2.5–3 cm), advance 1.7, stroke .26 (clear gaps).
Counts (desktop): Kritika ≈ 295, Cindrella ≈ 350, Mushku ≈ 220 words (`density` < 1 → fewer, larger words; phones use 0.6).

Rigs (`THREE.Bone` names):
* Human: `root > spine > chest > neck > head`; `root > thL/thR > knL/knR > ftL/ftR`; `chest > uaL/uaR > faL/faR`; Kritika also `root > skirt`. L = character's left (+x).
  Arm segments l1 = .17H (shoulder→elbow), l2 = .18H (elbow→hand centre); legs .245H / .24H.
* Cat: `root > head > earL/earR`; `root > tl1 > tl2 > tl3 > tl4`; `root > flL>flLb, flR>flRb, hlL>hlLb, hlR>hlRb` (2-bone legs).

Exports: `createCharacters, getCharacters, renderCharacters, wordGeometry, setBodyCore(a), syncCharacterExtras()`.

## 3. Rig helpers (`rig.js`)
* `solveTwoBone(upper, lower, l1, l2, targetWorld, poleDir)` analytic IK (arms, legs, cat legs). Puts the END of `lower` on the target (clamped to reach); `poleDir` = world direction the elbow/knee bends toward.
* `flattenBone(bone, yaw, pitch)` keeps a foot level.

## 4. Choreography (`reunion.js`) — `REUNION_TIMELINE` (seconds, reunion clock)

| time | phase (`getReunionState().phase`) | what happens |
|---|---|---|
| 0 – 3.0 | `materialise` | Kritika (x = −3.2) and Cindrella (x = +3.2) materialise facing each other; Mushku appears behind Kritika (x ≈ −4.6) |
| 3.0 – 9.0 | `approach` | they walk toward each other (separation 6.4 m → 0.95 m, smoothstep, planted-foot IK); hands rise to offer; the cat trots after Kritika (follows her with a lag) |
| 9.0 – 14.0 | `dance` | **5 s dance**: hands clasped, sway, small bob, one graceful full turn (ψ 0→2π, t = 10.2–14.0) while drawing into a ballroom hold (separation → 0.58 m). Ends with the pair oriented exactly as at the start |
| 14.0 – 16.1 | `embrace` | the hold melts into the hug (separation → 0.42 m, both lean in, arms IK to the partner's back, heads tilt) |
| 16.0 – 17.6 | `cat-approach` | cat walks to the take-off point (−1.6, 0, .12) |
| 17.6 – 18.2 | `cat-crouch` | crouch |
| 18.2 – 18.95 | `cat-jump` | small hop (peak ≈ .24 m) with tucked paws |
| 18.95 – 19.2 | `cat-landed` | lands beside Kritika's feet at (−.64, 0, .12) |
| 19.2 – 22.6 | `settle` | sits, tail curls; couple holds the embrace |
| 22.6 | `complete` | `onReunionComplete` fires → Agent 2's transformation starts (unchanged) |

Pair geometry: couple centre is the world origin (so Agent 2's `STAGE.center` ≈ (0, 1.32, .12) still matches the embrace). Final embrace: Kritika at x = −.21 facing +x, Cindrella at x = +.21 facing −x.
Public API: `startReunion(), resetReunion(), updateReunion(dt), getReunionState() -> { phase, time, duration, progress, complete, positions, characters }, onReunionComplete(cb), REUNION_TIMELINE`.
Gait: distance-driven (feet plant while the body moves; no skating), cycle length ≈ 1 m, hands/feet/head tilt blend with weights (`wOffer`, `wHold`, `wHug`, `wDance`) computed in `updateReunion`.

## 5. Scene (`scene.js`, `universe.js`)
* Background `#04070f`, fog `FogExp2(.04)`; stars (2 layers of Points), very faint nebula sprites, sparse dust, muted-gold motes.
* Lights: hemisphere (cool, low), **key** (champagne, casts shadows), **rim** (animated blue → dusty pink → rose-gold), cool fill, warm point that follows the couple. `LK` keyframes (reunion time) in scene.js drive their colour/intensity — "lighting evolves as the characters move".
* Letters use a procedural studio environment (`scene3.envMap`: champagne softbox, pink strip, blue rim) — only the letters use it.
* Ground is slightly translucent (opacity .8) so the mirrored letter meshes read as a gentle reflection; the soft light pool and volumetric shaft follow the couple. **Agent 2 still animates the shaft's opacity and the ground's roughness/exposure restore values** — I only modulate the shaft's *colour*.
* `createScene(canvas, { maxPixelRatio, antialias, shadowSize, dust, studioEnv })`; `update(dt, reunionTime, focusVec3)`; `updateCamera(camera, reunionTime)` (portrait phones are pulled back slightly after t = 13 s).

## 6. Things to know when you extend this
* Don't parent instanced meshes to `group` (their matrices are already world-space). They live in the scene.
* IK reads world matrices: call `group.updateMatrixWorld(true)` after moving a group.
* Don't scale bones non-uniformly (IK assumes rigid bones).
* `setBodyCore(a)` is the only call that must follow the transformation state (main.js does this each frame).
* Query params: `?noreflect` (disable ground reflections), `?density=0.5`, `?quality=mobile|desktop`, `?intro=sec`, `?nogate`, `?debug` (exposes `window.__film`), `?manual` (frame stepping; test only).


## Task 3 changes
`butterflies.js`: `BUTTERFLY_COLOURS` (8 colourways), shuffled colour assignment, new far-all-around flight class, wider wander for distant butterflies, deeper heart. `music.js`: format fallback list. `main.js`/`index.html`: pause/play button. `transformation.js`: reset clears swarm.alive.

`reunion.js` (dance): dance0 7.0; moves keyed by REUNION_TIMELINE rock1 8.4, spin1 10.2, dip1 11.4, twirl1 12.8, turn1 14.0; ctx gains wDip/wTw. hug0/hug1/cat/end times unchanged.

Ball dance: REUNION_TIMELINE now dance0 7.0, bow 7.2-9, close 9.2-11, trav0 11.5 .. trav1 26 (grand waltz, centre glides on circle radius RC, 2 loops), spin0/1 17.5-22.5 (whirl), dip0 26.2, twirl0/1 28-29.6, hug0 31, hug1 33.1, cat +17 s, end 39.6. scene.js KF/LK and the portrait pull-back were re-timed to match. Gait phase is signed so the follower steps backwards when dancing backwards.

Soul look: characters.js SOUL_VS/SOUL_FS (body shell, uAmt fades it), AURA_VS/AURA_FS (layered halo shells, o.shells), drifting name wisps (updateWisps), letters STROKE .19 DEPTH .16, material emissive-driven (c.baseE). Dance: REUNION_TIMELINE now has windows bow, close, c1, pir, c2, whirl, hop, dip0, twirl0/1, pend, swirl; BAR = 1.1 s waltz bar; hopY lifts body and feet.
