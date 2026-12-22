# Celestial dragons and biome maps: design

**Status:** confirmed by the owner on 2026-12-22, with the AI 3D generator for the Okibi test. Mockup confirmed the same day.

**Amended on 2026-12-22 after Kévin's answers; confirmed by the owner the same day.**

**Second amendment, after delivery 2 reached `main` (d412a5f): generated terrains and the world map. Confirmed by the owner the same day.**

**Reference:** [Figma, Direction 4](https://www.figma.com/design/KK8ynVfcOuUFmpzFCwPNy0?node-id=8-6672), for the dragons. Its space background is not used for the maps.

## Why

The game reads as a low-poly board game. The dragons should look like majestic celestial beings, in the spirit of modern fantasy games such as League of Legends, and the maps should be beautiful places without visible facets. Buttons should feel like dragons.

## Decided by the owner

- The style is Direction 4, chosen over the mix of Directions 3 and 4.
- The cosmic look is not the look of the maps. There will be different maps in different biomes.
- Spec and plan are both confirmed before any code.

## What the player sees

**Dragons**
- **Okibi, solar fire:** black horns, flame mane, crimson and ember body, small suns glowing in the wings and tail.
- **Shizuku, moon and tide:** coral antlers and fins, pearl chest, deep blue starry body, water ribbons.
- **Hibana, storm:** bronze antlers, crystal wings, blue nebula body, floating crystals.
- Smooth sculpted models with painted textures. Stars drift slowly inside the starry parts and flare during a special power.
- Wings and tail move gently at rest. Existing landing, attack and power movements stay.
- Our own designs: nothing copied from League of Legends or another game.

**Maps**
- Each biome has its own ground, path, plants, rocks, light, sky and drifting particles. Dragons stay readable on all of them.

| Biome | Look | When |
|---|---|---|
| Forest | Meadow, cherry trees, pines, mossy rocks, morning mist, petals | This work |
| Marsh | Dark water, reeds, lanterns, green mist, fireflies | Step 5 |
| Reef | Turquoise shallows, coral, shells, light ripples | Step 5 |
| Volcano | Black rock, lava cracks, embers, red glow | Step 5 |
| Storm sky | High peaks in the clouds, wind, distant lightning | Step 5 |

- The sanctuary (torii, stone dragons, glowing egg) and the hunters' gate appear in every biome.
- The ground is one smooth surface. The path follows the real level exactly. Hexagons only light up while placing or inspecting a dragon.
- The land fades into the biome's mist, so the map edge is never visible.

**Generated terrains and world map (second amendment)**
- Delivery 2 plays on 40 generated forest terrains, not one level. The same forest look must work on all of them, with one or two entrances.
- High rocks stay raised, stone circles stay visibly magical, the fog rule stays thicker, and the flying enemy's line stays readable.
- The world map takes the same forest look: smooth land, the same trees and sanctuary, mist over unknown land. Won, open and distant places stay easy to tell apart, and difficulty badges stay readable. It is not in the mockup, so the owner sees a capture before it is finished.

**Hunters**
- The three current kinds and delivery 2's flying enemy (`glider`) get smooth models in the same style. Red soldier, orange runner and dark hound keep their colours, so they stay recognisable.

**Buttons**
- On press, glowing scales spread from the finger, the edge lights up and two small horns flare out, in under 0.5 s.
- Solar flames for general buttons and Okibi, water ribbons for Shizuku, lightning and crystals for Hibana.
- The action starts at once. A selected card keeps a glow in its dragon's colour.
- With reduced motion: a simple glow, no drifting stars or particles.

**Layout fixes**
- Card price clear of the dragon's face.
- At 320 px wide, "Prépare-toi" stays on one line and the opening hint does not cover the gate or path.
- Pausing closes the dragon sheet.

## Approaches: where the dragon models come from

The current dragons are assembled from simple shapes in code. That method cannot reach Direction 4.

- **A. AI 3D generator, from the Figma artwork (recommended):** fastest way to see our own dragons in the game. Quality varies, and wings may need several attempts. Needs an account on a generator, perhaps a paid one, whose terms allow use in a game.
- **B. 3D artist:** best and most predictable quality. Costs the most and takes the longest.
- **C. Ready-made models:** quick, but they will not look like Okibi, Shizuku and Hibana, or match each other.

**Okibi is tested alone first.** If the test disappoints, we move to B before spending effort on the other two.

## Limits

- `packages/sim` is not touched: combat, balance and fingerprints stay identical.
- At least 30 frames per second on the owner's phones with 90 enemies, and loading under 5 seconds on 4G, stricter than the 60 enemies in `docs/design.md`.
- New files: at most 3 MB in total, and 700 KB per dragon.
- No new runtime dependency. Only models and artwork we have the right to use.
- Models download after the home screen is shown and never delay "Jouer". Until a model is ready, or if it fails, the current dragon is used instead, with no error message. This replaces the message and retry button.
- Up to 90 enemies at once, drawn in one instanced batch per kind, with no animated skeleton per enemy.
- The source and licence of every model are recorded in the repository. If a licence requires credit, the game shows a credits line.

## Working alongside delivery 2

- Now: Okibi only, in `scene/dragons.ts`, `src/models/`, the 3D files and new files.
- After delivery 2 is on `main`: the forest, hunters and buttons, and small changes to `game.ts`, `main.ts`, `index.html`, `ui/hud.ts`, `package.json`, `scripts/` and `e2e/`.
- Delivery 2 adds `biome` to `Level` (`'forest'` for now), a possible second entrance (`detour`), high rocks (`highlands`), stone circles (`circles`), a special rule (`rule`) and a flying enemy (`glider`). They change how the game plays, so the new scenery must show all of them.

## Not included

- The four other biomes, new levels, new dragons and new enemies.
- "Tester ce téléphone" stays as it is.

## Calls made while writing, to check

- The forest is the only biome built now, because it is the only one with a level. Its structure lets the others be added without rewriting it.
- Maps are not floating islands: that belonged to the space background.
- Hunters are restyled too, otherwise they would clash with the dragons.
