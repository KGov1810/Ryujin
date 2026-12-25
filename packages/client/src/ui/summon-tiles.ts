import { dragons } from '@ryujin/sim';
import type { DragonId, Rarity } from '@ryujin/sim';
import type { Draw } from '@ryujin/server/protocol';
import { rarityTexts } from './bestiary.ts';
import { typeset } from './dom.ts';
import { labelFate } from './summon-texts.ts';

export const portraitOf = (dragon: DragonId): string => `./portraits/${dragon}.webp`;

export const titleOf = (rarity: Rarity): string => rarityTexts[rarity].charAt(0).toUpperCase() + rarityTexts[rarity].slice(1);

export function create<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  if (className) created.className = className;
  if (text) created.textContent = typeset(text);
  return created;
}

export function createTile(dragon: DragonId, detail: string): HTMLLIElement {
  const tile = create('li', 'summon-tile');
  tile.dataset['rarity'] = dragons[dragon].rarity;
  const portrait = create('img');
  Object.assign(portrait, { alt: '', loading: 'lazy', draggable: false, src: portraitOf(dragon) });
  tile.append(portrait, create('b', '', dragons[dragon].name), create('span', '', detail));
  return tile;
}

export function createDrawTile(draw: Draw): HTMLLIElement {
  const tile = createTile(draw.dragon, labelFate(draw));
  tile.dataset['fate'] = draw.fate;
  tile.querySelector('b')!.after(create('small', '', titleOf(dragons[draw.dragon].rarity)));
  return tile;
}
