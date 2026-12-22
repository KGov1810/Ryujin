# Shield Bearer, Healer and Colossus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** confirmed by the owner on 2026-12-22.

**Goal:** Replace the faceted shield bearer, healer and colossus with sculpted, painted models.

**Architecture:** The owner's Meshy GLB files go through the existing `scripts/models.ts`. The game then downloads them and swaps them into the existing instanced batches, exactly as for the soldier. The current shapes stay as the fallback.

**Tech Stack:** TypeScript, three.js 0.188, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-heavy-hunters-design.md`

## Global Constraints

- Work on `feat/heavy-hunters`. Do not edit `packages/sim`. No new runtime dependency.
- Bearer and healer: at most 1,500 triangles and 66 KB. Colossus: at most 3,000 triangles and 140 KB. `public/models` under 3 MB in total.
- Models carry no embedded image and no compression that needs a decoder.
- Commit only when the owner asks.

## Review Focus

- A model fails to download: the current shape appears and the battle goes on (task 2).
- A model arrives during a battle: the enemy changes look in place, without a duplicate (task 2).
- The bearer's shield bends with his legs, because the walk moves everything near the ground (task 2).
- A slowed bearer looks like a normal one (task 3).
- The colossus's horns cover his health bar (task 3).

---

### Task 1: Prepare the three models

**Files:** modify `scripts/models.ts`, `packages/client/test/models.test.ts`, `packages/client/public/models/SOURCES.md`; create `bearer`, `healer` and `colossus` as `.glb` and `.webp` in `packages/client/public/models`.

**Needs:** the three textured GLB files exported from Meshy by the owner.

- [x] In `models.test.ts`, add `bearer` and `healer` to the `hunter` group, and `colossus` with `{ ...hunter, triangles: 3000, bytes: 140 * KB }`.
- [x] Run `npx vitest run packages/client/test/models.test.ts`; expect failures for the three missing files only.
- [x] In `scripts/models.ts`, add `const giant: Detail = { ...hunter, triangles: 3000, color: 512 }` and the shapes `bearer` (height 1.2, `hunter`), `healer` (1.3, `hunter`) and `colossus` (2.3, `giant`), all with `turn: 0, depth: 1`.
- [x] Run `npm run models -- <source.glb> <name>` for each. View each result from the front, side and back: it faces +Z (otherwise correct `turn`), and its shield, orb or horns are intact.
- [x] Record the three Meshy file names in `SOURCES.md`.
- [x] Run the test again; expect all passing.

### Task 2: Show them in the game

**Files:** modify `packages/client/src/scene/models.ts`, `scene/enemies.ts`, `scene/hunters.ts`; test in `packages/client/test/crowd.test.ts`.

- [x] In `crowd.test.ts`, replace "draws every kind of enemy without a model of its own with the built-in one" by two tests:
  - "asks for the models of the bearer, healer and colossus, and draws the built-in ones meanwhile": `modelOf` is called once with each name, and three batches have a count of 1.
  - "replaces the bearer, healer and colossus by their models during a battle": once `readyModel` returns `model`, each of the three batches uses `model.map` and still has a count of 1, and the number of batches is unchanged.
- [x] Run `npx vitest run packages/client/test/crowd.test.ts`; expect these two to fail.
- [x] Add the three names to `hunterNames` in `models.ts` and to `downloaded` in `enemies.ts`. Keep the current builders: they are the fallback.
- [x] In `hunters.ts`, stop the walk from moving the bearer's shield: the part in front of his legs stays rigid. Set the depth limit from the prepared model. Adjust the healer's and colossus's steps only if the robe or club visibly bends.
- [x] Run `npm test`; expect all passing.

### Task 3: Check in a real battle

- [x] Capture a battle with all seven kinds at 375 x 812 and 1440 x 900. The three new ones are recognisable next to the soldier.
- [x] Capture each one normal, hit, burning and slowed. A slowed bearer is clearly different from a normal one; otherwise make his blue greyer in the texture.
- [x] Check that health bars sit above the horns and orb; otherwise adjust `barHeights`.
- [x] Block `**/models/**` and check that the three current shapes still appear without an error.
- [x] Run `npm run build`, the client and simulation tests, and the 35 Android browser tests: all pass.
- [ ] Run on another computer: the iPhone browser test (WebKit is not installed here) and `packages/server/test/realm.test.ts` (it does not start on Windows).
- [ ] **Gate:** the owner approves the captures and checks on a phone that a wave with colossi stays smooth.
