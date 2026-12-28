import { dragons, soulIds, souls } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { elements } from './bestiary.ts';
import { createButton, element, setText, typeset } from './dom.ts';
import type { SoulLine } from './soul-offers.ts';
import { effectOf, soulShelves } from './soul-texts.ts';
import type { SoulShelf } from './soul-texts.ts';
import { showSoul } from './souls.ts';
import { portraitOf } from './summon-tiles.ts';

export const CHOSEN = 'chosen';

export interface SoulOffer {
  receivers: readonly DragonId[];
  invitation: string;
  lines: ReadonlyMap<SoulId, SoulLine>;
  isBare: boolean;
  give(soul: SoulId | null): void;
}

export class SoulPicker {
  private readonly dialog = element<HTMLDialogElement>('soul-picker');
  private readonly portrait = element<HTMLImageElement>('soul-portrait');
  private readonly shelves = element('soul-shelves');
  private readonly none = element<HTMLButtonElement>('soul-none');
  private readonly rows = new Map<SoulId, HTMLButtonElement>();
  private offer: SoulOffer | null = null;

  constructor() {
    for (const id of soulIds) this.rows.set(id, this.createRow(id));
    this.shelves.append(...soulShelves.map((shelf) => this.createShelf(shelf)));
    this.none.addEventListener('click', () => this.pick(null));
    element('soul-back').addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('click', ({ target }) => target === this.dialog && this.dialog.close());
  }

  open(offer: SoulOffer): void {
    const { receivers, invitation, lines, isBare } = offer;
    const alone = receivers.length === 1 ? receivers[0]! : null;
    this.offer = offer;
    this.portrait.hidden = !alone;
    if (alone) {
      this.portrait.src = portraitOf(alone);
      this.dialog.dataset['element'] = elements[alone];
    }
    setText(element('soul-wearer'), alone ? dragons[alone].name : 'Toute l’équipe');
    setText(element('soul-invitation'), invitation);
    this.none.disabled = isBare;
    this.none.hidden = this.shelves.hidden = lines.size === 0;
    for (const [soul, row] of this.rows) this.describe(row, lines.get(soul));
    this.dialog.returnValue = '';
    this.dialog.showModal();
    this.shelves.scrollTop = 0;
    this.shelves.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
  }

  private describe(row: HTMLButtonElement, line: SoulLine | undefined): void {
    row.hidden = !line;
    row.disabled = !line?.isFit;
    row.setAttribute('aria-pressed', String(Boolean(line?.isWorn)));
    setText(row.querySelector('em')!, line?.count ?? '');
    setText(row.querySelector('small')!, line?.note ?? '');
  }

  private pick(soul: SoulId | null): void {
    this.offer!.give(soul);
    this.dialog.close(CHOSEN);
  }

  private createShelf({ rarity, name, ids }: SoulShelf): HTMLElement {
    const shelf = document.createElement('section');
    shelf.className = 'soul-shelf';
    shelf.dataset['rarity'] = rarity;
    shelf.innerHTML = `<h3>${name}</h3>`;
    shelf.append(...ids.map((id) => this.rows.get(id)!));
    return shelf;
  }

  private createRow(id: SoulId): HTMLButtonElement {
    const row = createButton('soul', () => this.pick(id));
    row.innerHTML = `<i class="soul-badge"></i><span><b>${souls[id].name} <em></em></b>${typeset(effectOf(id))}<small></small></span>`;
    showSoul(row.querySelector('i')!, id);
    return row;
  }
}
