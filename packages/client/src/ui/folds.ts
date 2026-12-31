import { createButton } from './dom.ts';
import { create } from './summon-tiles.ts';

export interface Fold {
  name: string;
  detail: string;
  body: HTMLElement[];
  rarity?: string;
}

let count = 0;

export function createFolds(folds: readonly Fold[], opened: number | null): HTMLElement[] {
  const rows = folds.map(({ name, detail, body, rarity }) => {
    count += 1;
    const [section, title, page] = [create('section', 'fold'), create('h4'), create('div', 'fold-page')];
    const button = createButton('fold-head', () => {
      open(section.classList.contains('is-open') ? null : section);
      section.scrollIntoView({ block: 'nearest' });
    });
    page.id = `fold-${count}`;
    button.setAttribute('aria-controls', page.id);
    button.append(create('span', '', name), create('b', '', detail));
    if (rarity) section.dataset['rarity'] = rarity;
    page.append(...body);
    title.append(button);
    section.append(title, page);
    return section;
  });
  const open = (chosen: HTMLElement | null): void => {
    for (const row of rows) {
      const isOpen = row === chosen;
      row.classList.toggle('is-open', isOpen);
      row.querySelector('.fold-head')!.setAttribute('aria-expanded', String(isOpen));
      row.querySelector<HTMLElement>('.fold-page')!.hidden = !isOpen;
    }
  };
  open(opened === null ? null : (rows[opened] ?? null));
  return rows;
}
