# Celestial Dragons and Biome Maps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** confirmed by the owner on 2026-12-22, with the AI 3D generator for the Okibi test. Mockup confirmed the same day.

**Amended on 2026-12-22 after Kévin's answers; confirmed by the owner the same day.**

**Second amendment, after delivery 2 reached `main` (d412a5f): generated terrains and the world map. Confirmed by the owner the same day.**

**Goal:** Give Ryujin celestial dragons, a smooth forest map built as the first biome, and dragon-themed buttons, without changing combat.

**Architecture:** Dragons and hunters become downloaded models, prepared by a script and loaded before the first battle. The terrain is generated from the level plus a `Biome` description, so a new biome is new data and props. Button effects are a short-lived overlay that never delays a click.

**Tech Stack:** TypeScript, three.js 0.188 (including its `GLTFLoader`), Vite, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-celestial-dragons-design.md`

## Global Constraints

- Do not edit `packages/sim`. No new runtime dependency.
- Player-facing text is French; code and comments are English.
- New files: at most 3 MB in total, 700 KB per dragon.
- Triangles: at most 15,000 per dragon, 1,500 per hunter, 600 for the hound, which comes in hordes.
- At least 30 fps with 90 enemies; loading under 5 seconds on 4G.
- Until delivery 2 is on `main`, change only `scene/dragons.ts`, `src/models/`, the 3D files and new files outside `scripts/` and `e2e/`. Tasks 4 to 7 start from the updated `main`.
- Button effects end within 500 ms. Respect `prefers-reduced-motion`.
- The security policy in `packages/client/public/_headers` stays unchanged. It blocks WebAssembly decoders and `blob:` downloads, so models carry no compression that needs a decoder and no embedded textures.
- Commit only when the owner asks.

Paths below are under `packages/client/src` unless they start with `packages`, `scripts` or `e2e`.

## Review Focus

- A model is late or fails to download: the current dragon appears instead, and "Jouer" never waits (task 2).
- The deployed security policy blocks a model or texture that worked in development (task 2).
- A dragon is dragged but not placed: the red or white preview tint still works on textured models (task 2).
- "Jouer" hides itself when pressed: the effect still plays (task 6).
- Pausing with a dragon sheet open: the sheet closes and the battle still resumes (task 7).

---

### Task 1: Mockup of the chosen style

- [x] In the existing Figma file (board "Chosen style: celestial dragons, forest biome", node 12:6870), make the three phone screens and the button storyboard with Direction 4 dragons on the forest biome, with no space background.
- [ ] In Figma, make the hexagons translucent and enlarge the hunters, as in the confirmed mockup (kept outside the repository) (tool call limit reached on 2026-12-22).
- [x] **Gate:** the owner confirmed the mockup on 2026-12-22.

### Task 2: Okibi alone, in the game

**Files:** create `scripts/models.ts`, `scene/models.ts`, `scene/celestial.ts`, `packages/client/public/models/okibi.glb`, `okibi.webp`, `okibi-mask.webp`, `packages/client/test/models.test.ts`; modify `scene/dragons.ts`. After delivery 2: `scripts/models.ts`, the `models` command in `package.json`, and `e2e/play.spec.ts`. No credits line: Okibi was made on a paid Meshy plan. `main.ts` and `index.html` are not changed.

**Interfaces:**
- `scripts/models.ts`, run with `npm run models -- <source.fbx> <color.png> <name>`: writes a GLB with geometry only, a 1024 x 1024 colour texture and a mask (red: starry parts, green: glowing parts), both WebP. It uses the installed Playwright browser for image conversion.
- `type ModelName`, limited to the models that exist (now `okibi`)
- `modelOf(name: ModelName): Model | null`, with `Model` as `{ geometry: BufferGeometry; map: Texture; mask: Texture }`; null means use the current dragon. `scene/models.ts` starts the downloads itself after the page `load` event. A failed download is tried again the next time that dragon is requested.
- `celestial(model: Model): { material, time, fury }` with smooth normals, edge light, stars, and wing and tail sway in the vertex shader. `fury` (0 to 1) brightens the stars.

- [x] Obtain Okibi's model by the method the owner confirmed. Record its source and licence in `packages/client/public/models/SOURCES.md`.
- [x] Write failing unit tests: every GLB in `public/models` has at most the allowed triangles, has normals and texture coordinates, lists no embedded image and no required extension; files respect the size limits.
- [x] Remove the retry notice and the wait on "Jouer" from `main.ts` and `index.html`, and set aside the `package.json`, `scripts/` and `e2e/` changes until delivery 2 is on `main`.
- [x] Write a failing unit test: `modelOf` returns null before loading and after a failed download, and the model once loaded.
- [x] After delivery 2, write an e2e test: with `**/models/**` blocked, the battle starts and Okibi can be placed (`e2e/models.spec.ts`).
- [x] Implement. The dragon and its mouth position are chosen together when the dragon is created; a dragon already placed keeps its look. Shizuku and Hibana keep their current models until task 3. `mouths`, `ghost`, `attack` and `unleash` keep their current signatures.
- [ ] Run `npx vitest run packages/client` and `npm run e2e -- play`; expect all passing. The e2e server applies `_headers`; also check that the browser console reports no blocked file.
- [ ] Measure fps with 90 enemies, then capture Okibi at rest, attacking and using Brasier at 375 x 812.
- [ ] Run the normal `npm run e2e`, once the server package is installed on this computer. Until then the 10 battle tests ran on the built game with the same security headers.
- [ ] Confirm the Meshy licence of the model, and credit Meshy if it is CC BY 4.0.
- [x] **Gate:** the owner tried Okibi on their phone on 2026-12-22, found it smooth, and chose to continue with Shizuku and Hibana.

### Task 3: Shizuku, Hibana and the portraits

**Files:** add both dragons' files to `packages/client/public/models`; create `packages/client/portraits.html`, `portraits.ts`, `scripts/portraits.ts`; replace `packages/client/public/portraits/*.webp`; modify `scene/dragons.ts`. Keep `models/roster.ts` and `models/anatomy.ts`: they are the fallback dragons.

- [x] Prepare both models; the task 2 unit tests must pass on them.
- [x] Set each dragon's mouth position so breath, bubble and lightning start at the mouth. Check with captures.
- [x] Render the three portraits from the models at 384 x 384, WebP, at most 40 KB each. The build output must not contain the portrait page.
- [x] Capture the three dragons together: each is recognisable at battle size.

### Task 4: Forest biome

**Files:** create `scene/biomes.ts`, `scene/ground.ts`, `scene/props.ts`, `packages/client/test/ground.test.ts`; modify `scene/terrain.ts`, `scene/decor.ts`, `scene/worldmap.ts`, `scene/stage.ts`, `scene/highlight.ts`, `game.ts`.

**Interfaces:**
- `interface Biome { id: Level['biome']; ground: [string, string]; path: string; mist: string; sky: string; sun: { color: string; intensity: number }; shade: { sky: string; ground: string; intensity: number }; plants: () => Prop[]; rocks: () => Prop[]; particle: { color: string; size: number; fall: number } | null }`; `Prop` is `{ geometry: BufferGeometry; share: number }`. `Level['biome']` comes from delivery 2.
- `biomeOf(level: Level): Biome`
- `createGround(level: Level): Land`, with `height(x, z)`, `pathDistance(x, z)` and `isInside(x, z)`
- `createTerrain(level: Level, biome: Biome): { object: Group; update(time: number): void }`
- `Stage.applyBiome(biome: Biome): void` for light, sky and mist

- [x] Write failing tests: height is 0 at the centre of every buildable cell and -0.12 at the centre of every path cell; the path is continuous between neighbouring path cells; (-6, 4) is outside the board.
- [x] Show everything delivery 2 adds to a level: `detour`, `highlands`, `circles` and any visible effect of `rule`. Test the ground heights on both entrances.
- [x] Keep `heightAt` and `discard`, which `game.ts` and `worldmap.ts` use: changing level must free the old terrain. Run the ground tests on all 40 terrains.
- [ ] Give the world map the same biome, keeping its five place states and badges. **Gate:** the owner approves a capture of the map.
- [x] Implement the smooth ground, plants, rocks, sanctuary, gate, petals and mist. Colours come only from `Biome`. `Game` skips `update` with reduced motion.
- [x] Run unit tests; expect all passing.
- [x] Capture at 375 x 812, 320 x 568, 768 x 1024, 1440 x 900 and 812 x 375: no map edge, no facets, path and lit hexagons readable.

### Task 5: Hunters and battle effects

**Files:** add four hunter models; modify `scene/enemies.ts`, `scene/effects.ts`.

- [x] Prepare soldier, runner, hound and the flying `glider`; the task 2 unit tests must pass on them. Keep one `InstancedMesh` per kind for up to 90 enemies, no animated skeletons, and the health bars.
- [x] Restyle breath, bubble, lightning and the three powers: solar flames, water ribbons, crystal lightning.
- [x] Capture a full battle: hunter kinds are distinguishable, and burn, slow and hit colours are readable.

### Task 6: Dragon buttons

**Files:** create `ui/rouse.ts`; modify `ui/hud.ts`, `main.ts`, `style.css`; test in `e2e/play.spec.ts`.

**Interfaces:** `type Element = 'fire' | 'water' | 'lightning'`, `rouse(button: HTMLButtonElement, at?: { x: number; y: number }): void`, `watchButtons(root: HTMLElement): void`. The overlay is `.rouse[data-element]`, `aria-hidden`, with `pointer-events: none`, placed in `document.body`.

- [x] Write failing e2e tests: "Jouer" shows `.rouse[data-element=fire]` on the play screen and it is gone within 1 s; Shizuku shows `water` and Hibana `lightning`; five quick taps leave at most one overlay; a cancelled drag leaves none; reduced motion shows no horns.
- [x] Implement scales, lit edge and horns, also for keyboard activation. A selected card glows in its element colour.
- [x] Run the e2e tests; expect all passing.

### Task 7: Layout fixes

**Files:** modify `style.css`, `main.ts`; test in `e2e/play.spec.ts`.

- [x] Write failing e2e tests: at 320 x 568, `#wave` is one line high and the hint does not overlap the first path cell; the price does not overlap the top half of the portrait; pausing hides `#details`, and resuming restarts the battle.
- [x] Implement, then run the tests; expect all passing.

### Task 8: Final check

- [ ] `npm test`, `npm run build` and `npm run e2e` all pass; fingerprints unchanged.
- [ ] New files total at most 3 MB. The game is playable within 5 seconds with the browser limited to 4G speed.
- [ ] The owner checks 30 fps with 90 enemies on their phones.
- [ ] Show before and after captures at the five sizes of task 4.
