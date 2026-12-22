# Energy, shards and dragon souls: visual design

**Status:** looks approved by the owner on 2026-12-22; spec confirmed the same day.

## Why

Energy and shards are both small faceted stones in the old low-poly style, so they look alike and clash with the new crest logo. Dragon souls have rules in `docs/design.md` but no look yet.

## Decided by the owner

Only the look changes: no name, price, gain or balance.

| Object | Look |
|---|---|
| Energy (spent during a level) | P4: gold hexagonal seal, red centre, open dragon eye |
| Draconic shards (kept between levels) | Cluster of turquoise crystals |
| Sealed soul | S1: sleeping egg with night-blue scales, two glowing cracks, gold belt and red hexagonal seal |
| Opened soul | Spectral dragon in the gold hexagon of the logo; grey, green, blue, violet or gold by rarity |

## What the player sees now

- The seal replaces the yellow gem in the energy reserve and on each dragon and power price. Next to prices, a simpler seal keeps only the hexagon and a larger eye.
- A defeated enemy drops small gold hexagons instead of yellow splinters, as many as today.
- The crystals replace the turquoise stone on the map, on the home screen, and appear next to the shards won in the map sheet and result screen.

## Souls: prepared, not in the game

Souls arrive at milestone 4. This work stores the approved art in the repository and updates `docs/design.md`. Nothing is added to the downloaded game.

- The sealed egg is the same for every rarity, so it reveals nothing.
- The opening keeps its four steps and its rule of rising light. The seal cracks, the egg bursts and the spectral dragon comes out.
- To avoid the idea that a new dragon hatches, the light inside and the dragon stay spectral.
- Milestone 4 must add a small symbol for each of the 15 effects.

## Approaches

- **A. SVG files used by the style sheet (chosen):** sharp at every size, about 2 KB each, one place to change.
- **B. WebP pictures:** heavier and blurred at 18 px.
- **C. Shapes in CSS only, as today:** cannot draw the eye or the crystals.

## Limits

- `packages/sim` and `packages/server` are not touched. No new dependency.
- Icons stay decorative; the existing "Énergie" and "Éclats draconiques" labels remain for screen readers.
- Each SVG is at most 4 KB, with no script, font or external link.
- The layout does not move, including at 320 px wide.
