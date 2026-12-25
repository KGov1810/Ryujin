import type { Level } from '@ryujin/sim';
import { Game } from '../game.ts';
import { Hero } from './hero.ts';
import type { Listener, Rates, Show } from './play.ts';
import { Sanctuary } from './sanctuary.ts';
import { nothing } from './view.ts';
import type { View } from './view.ts';

const LONGEST_FRAME = 0.05;

export class Theatre implements Show {
  readonly game: Game;
  readonly sanctuary: Sanctuary;
  view: View = nothing;
  isReady = false;
  private readonly hero: Hero;
  private previous = 0;

  constructor(canvas: HTMLCanvasElement, density: number, level: Level, listener: Listener) {
    this.game = new Game(canvas, density, level, listener);
    this.hero = new Hero(this.game);
    this.sanctuary = new Sanctuary(this.game.stage, (state) => listener.sanctuary(state));
    canvas.addEventListener('webglcontextlost', () => listener.lost());
  }

  get isLost(): boolean {
    return this.game.stage.isLost;
  }

  get rates(): Rates {
    const { framesPerSecond, sharpness, isStill } = this.game.stage;
    return { framesPerSecond, sharpness, isStill };
  }

  update(now: number, view: View): void {
    this.view = view;
    this.frame(now);
  }

  frame(now: number): void {
    const { summon, hero, isHidden } = this.view;
    if (!this.sanctuary.frame(now, summon) && !isHidden) {
      this.game.frame(now);
      this.hero.update(Math.min((now - this.previous) / 1000, LONGEST_FRAME), now / 1000, hero);
    }
    this.previous = now;
    this.isReady = true;
  }
}
