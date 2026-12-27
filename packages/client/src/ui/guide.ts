import type { Battle, DragonId } from '@ryujin/sim';
import { element, setText } from './dom.ts';
import { hintOf } from './lesson-texts.ts';

export interface GuideActions {
  hold(): void;
  resume(): void;
  skip(): void;
}

export class Guide {
  private readonly actions: GuideActions;
  private readonly panel = element('guide');
  private readonly text = element('guide-text');
  private dragon: DragonId | null = null;
  private isHolding = false;

  constructor(actions: GuideActions) {
    this.actions = actions;
    element('guide-skip').addEventListener('click', () => actions.skip());
  }

  get isActive(): boolean {
    return this.dragon !== null;
  }

  teach(dragon: DragonId | null): void {
    this.dragon = dragon;
    this.isHolding = false;
    this.panel.dataset['hint'] = '';
  }

  follow(battle: Battle): void {
    if (!this.dragon || battle.status !== 'running') return;
    const { id, text } = hintOf(battle, this.dragon);
    const wasHolding = this.isHolding;
    this.isHolding = id === 'power';
    this.panel.dataset['hint'] = id;
    setText(this.text, text);
    if (this.isHolding) this.actions.hold();
    else if (wasHolding) this.actions.resume();
  }
}
