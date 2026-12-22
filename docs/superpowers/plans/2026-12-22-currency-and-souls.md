# Energy, Shards and Souls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** confirmed by the owner on 2026-12-22.

**Goal:** Give energy and shards their approved icons in the game, and store the approved soul art for milestone 4.

**Architecture:** Three SVG files become backgrounds of the existing `.gem` and `.shard` elements. A new spark look draws the hexagons dropped by enemies. Soul art lives in `docs/`, outside the game build.

**Tech Stack:** SVG, CSS, TypeScript, three.js 0.188, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-currency-and-souls-design.md`

## Global Constraints

- Do not edit `packages/sim` or `packages/server`. No new dependency. No price, gain or name changes.
- Each SVG: at most 4 KB, no script, font or external link.
- Player-facing text is French; code is English.
- Commit only when the owner asks.

## Review Focus

- The security policy blocks an icon in the built game (task 1).
- At 320 px wide, a wider icon pushes a price or name onto two lines (task 1).
- A price the player cannot afford must still turn red and stay readable (task 1).
- A swarm enemy that gives no energy must drop no hexagon (task 2).

---

### Task 1: Icons in the interface

**Files:** create `packages/client/src/icons/energy.svg`, `energy-small.svg`, `shard.svg`; modify `packages/client/src/style.css`, `packages/client/index.html`; test in `e2e/interface.spec.ts`.

- [x] Write failing e2e tests:
  - "energy and shards have their own icons": the computed `background-image` of `.energy .gem`, `.card-cost .gem` and `.shard` is not `none`; the first two differ; no Content Security Policy message appears in the console.
  - "prices stay on one line on a small phone": at 320 x 568, every `.card-cost` is less than 1.5 times its line height, and each `.gem` is inside its card.
- [x] Run `npm run e2e -- interface`; expect the first to fail.
- [x] Export the approved P4 seal, its simpler version and the crystals as SVG.
- [x] In `style.css`, draw `.gem` with `energy.svg` at 1.1em square, `.card-cost .gem` with `energy-small.svg` at 1.05em square, and `.shard` with `shard.svg` at 1.1em square. Remove their gradients and clip paths.
- [x] In `index.html`, add `<i class="shard"></i>` next to `#sheet-shards` and `#gains-shards`.
- [x] Run the tests again; expect all passing.

### Task 2: Hexagons dropped by enemies

**Files:** modify `packages/client/src/scene/sparks.ts`, `scene/effects.ts`; test in `packages/client/test/effects.test.ts`.

**Interfaces:** `SparkLook` gains `'seal'` (6): an upright gold hexagon with a red centre that shrinks as it ends.

- [x] Write a failing test: `puff(at, 2)` emits 6 sparks of look `seal` and none of look `shard`; `puff(at, 0)` emits no `seal`.
- [x] Run `npx vitest run packages/client/test/effects.test.ts`; expect it to fail.
- [x] Add the look to both shaders and use it in `puff`, with the current number, speed and duration. Other uses of `shard` stay.
- [x] Run the test again; expect it to pass.

### Task 3: Soul art and design document

**Files:** create `docs/art/souls/sealed.svg` and `common.webp`, `uncommon.webp`, `rare.webp`, `epic.webp`, `legendary.webp` (512 x 512); modify `docs/design.md`.

- [x] Export the approved art. The seal character is drawn as a path, so no font is needed.
- [x] In "Âmes de dragon" of `docs/design.md`, describe the egg, the opened souls and the need for 15 effect symbols; adapt steps 1 and 3 of the opening to the egg.
- [x] Check that `npm run build` puts no soul file in `packages/client/dist`.

### Task 4: Final check

- [x] Capture the battle, a defeated enemy, the map, the account and the result at 375 x 812, and the battle at 320 x 568.
- [x] Run the unit tests, `npm run build` and `npm run e2e`; expect all passing.
- [x] **Gate:** the owner approved the captures on 2026-12-22.
