# Shield bearer, healer and colossus: design

**Status:** confirmed by the owner on 2026-12-22.

## Why

The soldier, runner and hound are sculpted and painted. The shield bearer, healer and colossus are still built from simple faceted shapes, so they clash with the rest of the game. They must match the new style and stay recognisable at a glance.

## Decided by the owner

- The three enemies are redone with 3D models that the owner makes in Meshy.
- The colossus has horns pointing up and a closed, full-face helmet.

## What the player sees

| Enemy | Look | Recognised by |
|---|---|---|
| Shield bearer (`bearer`) | Blue steel and gold armour, helmet with a red crest | A tower shield almost as tall as he is, held in front. The soldier's shield is small and round. |
| Healer (`healer`) | Ivory robe, green hood and sash, no weapon | A staff with a bright green orb. The healing circle on the ground stays. |
| Colossus (`colossus`) | Dark iron plates, burgundy cloth, closed full-face helmet, two ivory horns pointing up | His size, huge shoulders and club. His walk stays heavy. |

- Colours follow Kévin's current versions.
- The bearer's blue must not be mistaken for the blue tint of a slowed enemy.
- Hit, burn and slow tints, health bars and shadows work as they do on the other hunters.

## Approaches

- **A. Meshy models, prepared by `npm run models` (chosen):** same method and same look as the three existing hunters. The owner makes the models; the Figma tool limit is reached, so they start from text prompts instead of reference images.
- **B. Sculpted in code, like the glider:** no Meshy step, but further from the look of the others.

## Limits

- `packages/sim` is not touched: combat, balance and fingerprints stay identical.
- Bearer and healer: at most 1,500 triangles and 66 KB each, like the soldier. Colossus: at most 3,000 triangles and 140 KB, because he is large and comes at most 3 per group.
- All files in `public/models` stay under 3 MB in total (about 2 MB today).
- One instanced batch per kind, no animated skeleton, no new runtime dependency.
- Until a model is ready, or if it fails to load, the current shape is used, with no message.
- Sources and licence are recorded in `SOURCES.md`.

## Not included

- The glider, new enemies, new effects, and any change to the cards or their text.

## Calls made while writing, to check

- Heights: bearer 1.2, healer 1.3 with his staff, colossus 2.3 with his horns, close to the current shapes, so health bars do not move.
- The orb is painted bright green; it has no light effect of its own.
