import { bestFloor, canOpen, describeFloor, floorsOf, lands } from '@ryujin/sim';
import type { Player } from '@ryujin/server/protocol';
import { biomeTexts } from './cards.ts';
import { createButton, element, setLabel } from './dom.ts';
import { create } from './summon-tiles.ts';
import { climbedBy, floorLabel } from './tenkaku-texts.ts';

export class TowerPicker {
  private readonly cells = new Map<number, HTMLButtonElement>();

  constructor(pick: (floor: number) => void) {
    element('tenkaku-tower').replaceChildren(
      ...lands.toReversed().map((biome) => {
        const row = create('div', 'tower-land');
        row.dataset['land'] = biome;
        row.append(create('span', '', biomeTexts[biome].name), ...floorsOf(biome).map((floor) => this.cellOf(floor, pick)));
        return row;
      }),
    );
  }

  private cellOf(floor: number, pick: (floor: number) => void): HTMLButtonElement {
    const cell = createButton('tower-floor', () => pick(floor));
    cell.append(create('b', '', String(floor)), ...(describeFloor(floor).boss ? [create('small', '', 'Boss')] : []));
    this.cells.set(floor, cell);
    return cell;
  }

  update(player: Player, picked: number): void {
    const climbed = climbedBy(player);
    for (const [floor, cell] of this.cells) {
      const isOpen = canOpen(floor, bestFloor(climbed));
      cell.classList.toggle('is-won', climbed.includes(floor));
      cell.disabled = !isOpen;
      cell.setAttribute('aria-pressed', String(floor === picked));
      setLabel(cell, floorLabel(floor, climbed, isOpen));
    }
  }
}
