import { canFuse, dragonIds, dragons } from '@ryujin/sim';
import type { DragonId, Rarity, SoulId } from '@ryujin/sim';
import type { DragonProgress } from '@ryujin/server/protocol';
import type { Account } from '../account.ts';
import { abilityOf, cellsText, counted, elements, powerTexts, rarityTexts } from './bestiary.ts';
import { fusionsText, labelOf, marksOf, nextFusion, oddsText, readyFusions, shelves, sparesText } from './collection-texts.ts';
import type { Mark, Shelf } from './collection-texts.ts';
import { element, setLabel, setText, setVariable } from './dom.ts';
import type { Equipment } from './equipment.ts';
import { explain } from './messages.ts';
import { slotText } from './soul-offers.ts';
import { soulWornBy } from './soul-stock.ts';
import { effectOf } from './soul-texts.ts';
import { showSoul } from './souls.ts';
import { portraitOf, titleOf } from './summon-tiles.ts';
import { Tabs } from './tabs.ts';

const FUSING = 'is-fusing';
const NOTHING = { fusions: 0, spares: 0 };

function showMarks(parent: HTMLElement, marks: Mark[]): void {
  while (parent.childElementCount < marks.length) parent.append(document.createElement('i'));
  marks.forEach((mark, index) => {
    (parent.children[index] as HTMLElement).dataset['state'] = mark;
  });
}

class Tile {
  readonly button = document.createElement('button');
  private readonly id: DragonId;
  private readonly rank: HTMLElement;
  private readonly marks: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly soul: HTMLElement;

  constructor(id: DragonId, choose: () => void) {
    this.id = id;
    this.button.type = 'button';
    this.button.className = 'collectible';
    this.button.dataset['element'] = elements[id];
    this.button.innerHTML = `<img src="${portraitOf(id)}" alt="" loading="lazy" draggable="false"><span class="collectible-text"><span class="collectible-name">${dragons[id].name}</span><span class="collectible-rank"></span><span class="marks"></span></span><b class="collectible-badge"></b><i class="soul-badge"></i>`;
    this.rank = this.button.querySelector('.collectible-rank')!;
    this.marks = this.button.querySelector('.marks')!;
    this.badge = this.button.querySelector('.collectible-badge')!;
    this.soul = this.button.querySelector('.soul-badge')!;
    this.button.addEventListener('click', choose);
  }

  show(owned: DragonProgress | undefined, soul: SoulId | undefined): void {
    this.button.classList.toggle('is-missing', !owned);
    setLabel(this.button, labelOf(this.id, owned, soul));
    showSoul(this.soul, soul);
    this.rank.hidden = this.marks.hidden = !owned;
    this.badge.hidden = !owned || !canFuse(owned);
    if (!owned) return;
    setText(this.rank, `Niveau ${owned.rank}`);
    setText(this.badge, `+${readyFusions(owned)}`);
    showMarks(this.marks, marksOf(owned));
  }
}

export class Collection {
  private readonly account: Account;
  private readonly equipment: Equipment;
  private readonly tiles = new Map<DragonId, Tile>();
  private readonly counts = new Map<Shelf, HTMLElement>();
  private readonly panel = element('collection');
  private readonly tabs: Tabs<Rarity>;
  private readonly gallery = element('gallery');
  private readonly dossier = element('dossier');
  private readonly back = element('dossier-close');
  private readonly fuseButton = element<HTMLButtonElement>('dossier-fuse');
  private readonly slot = element<HTMLButtonElement>('dossier-soul');
  private owned = new Map<DragonId, DragonProgress>();
  private chosen: DragonId | null = null;
  private busy = false;

  constructor(account: Account, equipment: Equipment, summon: () => void) {
    this.account = account;
    this.equipment = equipment;
    const pages = shelves.map((shelf) => this.createShelf(shelf));
    this.gallery.append(...pages);
    this.tabs = new Tabs('gallery', shelves.map(({ rarity }, index) => ({ id: rarity, name: titleOf(rarity), page: pages[index]! })));
    for (const { rarity } of shelves) this.tabs.buttonOf(rarity).dataset['rarity'] = rarity;
    this.back.addEventListener('click', () => this.close());
    element('dossier-summon').addEventListener('click', () => {
      this.close();
      summon();
    });
    this.fuseButton.addEventListener('click', () => void this.fuse());
    this.slot.addEventListener('click', () => this.equip());
    this.panel.addEventListener('keydown', ({ key }) => {
      if (key === 'Escape') this.close();
    });
    this.show();
  }

  open(): void {
    this.close();
    this.tabs.show(this.tabs.current);
  }

  update(): void {
    const { player } = this.account;
    if (!player) return;
    const before = this.chosen && this.owned.get(this.chosen);
    this.owned = new Map(player.dragons.map((dragon) => [dragon.id, dragon]));
    this.show();
    if (!this.chosen) return;
    this.describe(this.chosen);
    const fusions = this.owned.get(this.chosen)?.fusions ?? 0;
    if (before && fusions > before.fusions) this.celebrate();
  }

  private show(): void {
    const { owned } = this;
    for (const [id, tile] of this.tiles) tile.show(owned.get(id), this.soulOf(id));
    for (const [{ ids }, count] of this.counts) setText(count, `${ids.filter((id) => owned.has(id)).length} sur ${ids.length}`);
    for (const { rarity, ids } of shelves) {
      const ready = ids.filter((id) => canFuse(owned.get(id) ?? NOTHING)).length;
      const tab = this.tabs.buttonOf(rarity);
      tab.dataset['news'] = ready > 0 ? String(ready) : '';
      setLabel(tab, ready > 0 ? `${titleOf(rarity)}, ${counted(ready, 'dragon')} à fusionner` : titleOf(rarity));
    }
    setText(element('gallery-count'), `${owned.size} sur ${dragonIds.length}`);
    setVariable(element('gallery-bar'), '--share', String(owned.size / dragonIds.length));
  }

  private createShelf(shelf: Shelf): HTMLElement {
    const section = document.createElement('section');
    section.id = `gallery-${shelf.rarity}`;
    section.className = 'shelf page';
    section.dataset['rarity'] = shelf.rarity;
    section.innerHTML = `<div class="choice"><h3>${shelf.name}</h3><p></p></div><div class="shelf-tiles"></div>`;
    this.counts.set(shelf, section.querySelector('p')!);
    for (const id of shelf.ids) {
      const tile = new Tile(id, () => this.choose(id));
      this.tiles.set(id, tile);
      section.querySelector('.shelf-tiles')!.append(tile.button);
    }
    return section;
  }

  choose(id: DragonId): void {
    this.chosen = id;
    this.tabs.show(dragons[id].rarity);
    this.dossier.classList.remove(FUSING);
    setText(element('dossier-error'), '');
    for (const name of ['dossier-portrait', 'dossier-double']) element<HTMLImageElement>(name).src = portraitOf(id);
    this.describe(id);
    this.gallery.hidden = true;
    this.back.hidden = this.dossier.hidden = false;
    element('dossier-text').scrollTop = 0;
    this.dossier.focus({ preventScroll: true });
  }

  private close(): void {
    if (!this.chosen) return;
    const { button } = this.tiles.get(this.chosen)!;
    this.chosen = null;
    this.back.hidden = this.dossier.hidden = true;
    this.gallery.hidden = false;
    button.focus();
  }

  private describe(id: DragonId): void {
    const owned = this.owned.get(id);
    const { name, rarity, cost, range, power } = dragons[id];
    this.dossier.dataset['element'] = elements[id];
    this.dossier.dataset['rarity'] = rarity;
    this.dossier.classList.toggle('is-missing', !owned);
    setText(element('dossier-name'), name);
    setText(element('dossier-rarity'), rarityTexts[rarity]);
    setText(element('dossier-cost'), String(cost));
    setText(element('dossier-range'), cellsText(range));
    setText(element('dossier-ability'), abilityOf(id, owned?.fusions));
    setText(element('dossier-power'), power.name);
    setText(element('dossier-power-text'), powerTexts[id](power.range ?? range));
    setText(element('dossier-odds'), oddsText(id));
    for (const part of ['dossier-level', 'dossier-soul', 'dossier-fusion']) element(part).hidden = !owned;
    for (const part of ['dossier-missing', 'dossier-summon']) element(part).hidden = Boolean(owned);
    this.fuseButton.hidden = !owned || !canFuse(owned);
    this.lock();
    this.describeSoul(this.soulOf(id));
    if (owned) this.describeFusions(owned);
  }

  private soulOf(id: DragonId): SoulId | undefined {
    return soulWornBy(this.account.player?.souls ?? [], id);
  }

  private describeSoul(soul: SoulId | undefined): void {
    setLabel(this.slot, `${slotText(soul)}. ${soul ? 'Changer' : 'Choisir'}`);
    showSoul(element('dossier-badge'), soul);
    setText(element('dossier-soul-name'), slotText(soul));
    setText(element('dossier-soul-effect'), soul ? effectOf(soul) : 'Touche ici pour lui en donner une.');
  }

  private equip(): void {
    const id = this.chosen;
    if (!id) return;
    setText(element('dossier-error'), '');
    this.equipment.open(id, this.slot, (message) => this.chosen === id && setText(element('dossier-error'), message));
  }

  private describeFusions(owned: DragonProgress): void {
    const { id, rank, fusions } = owned;
    const next = nextFusion(id, fusions);
    setText(element('dossier-rank'), String(rank));
    setText(element('dossier-fusions'), fusionsText(fusions));
    setText(element('dossier-spares'), sparesText(id, owned));
    showMarks(element('dossier-marks'), marksOf(owned));
    element('dossier-next').hidden = !next;
    setText(element('dossier-next-damage'), next?.damage ?? '');
    element('dossier-next-ability').hidden = !next?.ability;
    setText(element('dossier-next-ability'), `Sa capacité devient\u00a0: ${next?.ability}`);
  }

  private async fuse(): Promise<void> {
    const id = this.chosen;
    if (!id || this.busy) return;
    this.busy = true;
    this.lock();
    setText(element('dossier-error'), '');
    try {
      await this.account.fuse(id);
    } catch (error) {
      if (this.chosen === id) setText(element('dossier-error'), explain(error));
      await this.account.load();
    }
    this.busy = false;
    this.lock();
  }

  private lock(): void {
    this.fuseButton.disabled = this.busy || !this.account.player;
  }

  private celebrate(): void {
    setText(element('dossier-error'), '');
    element('dossier-text').scrollTop = 0;
    this.dossier.classList.remove(FUSING);
    void this.dossier.offsetWidth;
    this.dossier.classList.add(FUSING);
  }
}
