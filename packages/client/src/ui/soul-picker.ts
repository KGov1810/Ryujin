import { dragons, soulIds, souls, suits } from '@ryujin/sim';
import type { DragonId, SoulId, Souls } from '@ryujin/sim';
import { elements } from './bestiary.ts';
import { createButton, element, setText } from './dom.ts';
import { effectOf, soulShelves, unfitText } from './soul-texts.ts';
import type { SoulShelf } from './soul-texts.ts';
import { showSoul } from './souls.ts';
import { portraitOf } from './summon-tiles.ts';

const IDLE = 'Sans effet à l’entraînement.';

export class SoulPicker {
  private readonly dialog = element<HTMLDialogElement>('soul-picker');
  private readonly portrait = element<HTMLImageElement>('soul-portrait');
  private readonly shelves = element('soul-shelves');
  private readonly none = element<HTMLButtonElement>('soul-none');
  private readonly rows = new Map<SoulId, HTMLButtonElement>();
  private readonly give: (dragons: readonly DragonId[], soul: SoulId | null) => void;
  private receivers: readonly DragonId[] = [];

  constructor(give: (dragons: readonly DragonId[], soul: SoulId | null) => void) {
    this.give = give;
    for (const id of soulIds) this.rows.set(id, this.createRow(id));
    this.shelves.append(...soulShelves.map((shelf) => this.createShelf(shelf)));
    this.none.addEventListener('click', () => this.pick(null));
    element('soul-back').addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('click', ({ target }) => target === this.dialog && this.dialog.close());
  }

  open(receivers: readonly DragonId[], worn: Souls): void {
    const alone = receivers.length === 1 ? receivers[0]! : null;
    this.receivers = receivers;
    this.portrait.hidden = !alone;
    if (alone) {
      this.portrait.src = portraitOf(alone);
      this.dialog.dataset['element'] = elements[alone];
    }
    setText(element('soul-wearer'), alone ? dragons[alone].name : 'Toute l’équipe');
    setText(element('soul-invitation'), alone ? 'Choisis son âme.' : 'Choisis la même âme pour tous.');
    this.none.disabled = receivers.every((id) => !worn[id]);
    for (const [soul, row] of this.rows) this.describe(soul, row, worn);
    this.dialog.showModal();
    this.shelves.scrollTop = 0;
    this.shelves.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
  }

  private describe(soul: SoulId, row: HTMLButtonElement, worn: Souls): void {
    const suited = this.receivers.filter((id) => suits(soul, id));
    const unfit = this.receivers.filter((id) => !suits(soul, id)).map((id) => unfitText(soul, id));
    row.disabled = suited.length === 0;
    row.setAttribute('aria-pressed', String(suited.length > 0 && suited.every((id) => worn[id] === soul)));
    setText(row.querySelector('small')!, [...unfit, ...(souls[soul].learning ? [IDLE] : [])].join(' '));
  }

  private pick(soul: SoulId | null): void {
    this.give(this.receivers, soul);
    this.dialog.close();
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
    row.innerHTML = `<i class="soul-badge"></i><span><b>${souls[id].name}</b>${effectOf(id)}<small></small></span>`;
    showSoul(row.querySelector('i')!, id);
    return row;
  }
}
