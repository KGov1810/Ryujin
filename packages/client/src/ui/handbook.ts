import { createButton, element, setLabel, setText } from './dom.ts';
import { chapters } from './handbook-texts.ts';
import type { Chapter, ChapterId, Topic } from './handbook-texts.ts';
import { create } from './summon-tiles.ts';

function createTopic({ title, text, list = [] }: Topic): HTMLElement {
  const topic = create('section');
  const [heading, words, rows] = [create('h4'), create('p'), create('ul')];
  setText(heading, title);
  setText(words, text);
  for (const [name, effect] of list) {
    const [row, term, rest] = [create('li'), create('b'), create('span')];
    setText(term, name);
    setText(rest, effect);
    row.append(term, ' ', rest);
    rows.append(row);
  }
  topic.append(heading, ...(text ? [words] : []), ...(list.length > 0 ? [rows] : []));
  return topic;
}

function createChapter({ title, topics }: Chapter): HTMLDetailsElement {
  const chapter = create('details');
  const summary = create('summary');
  const heading = create('h3');
  setText(heading, title);
  summary.append(heading);
  chapter.append(summary, ...topics.map(createTopic));
  return chapter;
}

export class Handbook {
  private readonly dialog = element<HTMLDialogElement>('handbook');
  private readonly pages = new Map<ChapterId, HTMLDetailsElement>();

  constructor(chapterNow: () => ChapterId) {
    element('open-handbook').addEventListener('click', () => this.open());
    element('pause-handbook').addEventListener('click', () => this.open(chapterNow()));
  }

  private open(chosen?: ChapterId): void {
    if (this.pages.size === 0) this.write();
    for (const [id, page] of this.pages) page.open = id === chosen;
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
  }

  private write(): void {
    const back = createButton('chip return', () => this.dialog.close());
    const title = create('h2');
    back.append(create('i', 'back'));
    setLabel(back, 'Retour');
    setText(title, 'Guide');
    for (const chapter of chapters) this.pages.set(chapter.id, createChapter(chapter));
    this.dialog.append(back, title, ...this.pages.values());
  }
}
