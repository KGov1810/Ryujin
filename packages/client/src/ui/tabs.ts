import { createButton, element, setText } from './dom.ts';

export interface Tab<Id extends string> {
  id: Id;
  name: string;
  page: HTMLElement;
}

const STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

export class Tabs<Id extends string> {
  private readonly tabs: readonly Tab<Id>[];
  private readonly buttons = new Map<Id, HTMLButtonElement>();
  private readonly panel: HTMLElement;
  private readonly changed: (id: Id) => void;
  private chosen: Id;

  constructor(panel: string, tabs: readonly Tab<Id>[], changed: (id: Id) => void = () => undefined) {
    this.panel = element(panel);
    this.tabs = tabs;
    this.changed = changed;
    this.chosen = tabs[0]!.id;
    for (const { id, name, page } of tabs) {
      const button = createButton('tab', () => this.show(id));
      button.id = `${panel}-tab-${id}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', page.id);
      setText(button, name);
      page.setAttribute('role', 'tabpanel');
      page.setAttribute('aria-labelledby', button.id);
      this.buttons.set(id, button);
    }
    const bar = element(`${panel}-tabs`);
    bar.append(...this.buttons.values());
    bar.addEventListener('keydown', (event) => this.step(event));
    this.mark();
  }

  get current(): Id {
    return this.chosen;
  }

  show(id: Id): void {
    this.chosen = id;
    this.mark();
    this.changed(id);
  }

  buttonOf(id: Id): HTMLButtonElement {
    return this.buttons.get(id)!;
  }

  private mark(): void {
    this.panel.dataset['tab'] = this.chosen;
    for (const { id, page } of this.tabs) {
      const isChosen = id === this.chosen;
      const button = this.buttonOf(id);
      button.setAttribute('aria-selected', String(isChosen));
      button.tabIndex = isChosen ? 0 : -1;
      page.hidden = !isChosen;
      if (isChosen) page.scrollTop = 0;
    }
  }

  private step(event: KeyboardEvent): void {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const index = this.tabs.findIndex(({ id }) => id === this.chosen);
    const { id } = this.tabs[(index + step + this.tabs.length) % this.tabs.length]!;
    this.show(id);
    this.buttonOf(id).focus();
  }
}
