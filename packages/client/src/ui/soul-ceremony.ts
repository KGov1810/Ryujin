import { rarities, souls } from '@ryujin/sim';
import type { Rarity, SoulId } from '@ryujin/sim';
import type { OwnedSoul } from '@ryujin/server/protocol';
import { element, setText, setVariable } from './dom.ts';
import { describeOpening, soulRarities } from './hoard-texts.ts';
import { effectOf } from './soul-texts.ts';
import { showSoul } from './souls.ts';
import { lightsOf } from './summon-texts.ts';
import { create } from './summon-tiles.ts';

type Phase = 'sleep' | 'reveal' | 'board';

const lengths: Readonly<Record<Rarity, number>> = { common: 4000, uncommon: 5000, rare: 6000, epic: 7500, legendary: 9000 };
const CLIMAX = 2000;
const HASTE = 0.4;
const SWING = 80;
const REST = 500;
const PATIENCE = 2000;

const SCENE = `
<div id="hatching-stage" aria-hidden="true">
  <div id="hatching-lights">${rarities.map((rarity) => `<i data-rarity="${rarity}"></i>`).join('')}</div>
  <div id="hatching-egg"><img src="./souls/sealed.svg" alt="" draggable="false"><img src="./souls/sealed.svg" alt="" draggable="false"></div>
  <div id="hatching-soul"><div id="hatching-dragon"></div><i id="hatching-symbol" class="soul-badge"></i></div>
</div>
<i id="hatching-flash" aria-hidden="true"></i>
<header><span id="hatching-count" class="chip"></span><button id="hatching-all" class="chip" type="button">Tout passer</button></header>
<div id="hatching-words" role="status" aria-live="assertive" aria-atomic="true"><p id="hatching-rarity"></p><p id="hatching-name"></p><p id="hatching-effect"></p></div>
<ol id="hatching-board"></ol>
<button id="hatching-next" class="button plain" type="button" autofocus></button>`;

const pictureOf = (rarity: Rarity): string => `./souls/open-${rarity}.webp`;

function shake(length: number, pace: number): Keyframe[] {
  return Array.from({ length: Math.round(length / SWING) + 1 }, (_, swing) => {
    const force = Math.max(0, (swing * SWING) / pace / 1000 - 1);
    const side = swing % 2 ? 1 : -1;
    return { transform: `translateX(${(side * force * 0.3).toFixed(2)}%) rotate(${(side * force * 1.2).toFixed(2)}deg)` };
  });
}

function createTile(soul: SoulId, index: number): HTMLLIElement {
  const { name, rarity } = souls[soul];
  const tile = create('li');
  const badge = create('i', 'soul-badge');
  tile.dataset['rarity'] = rarity;
  setVariable(tile, '--turn', String(index));
  showSoul(badge, soul);
  tile.append(badge, create('b', '', name), create('span', '', soulRarities[rarity]));
  return tile;
}

export class SoulCeremony {
  private readonly dialog = element<HTMLDialogElement>('hatching');
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly pictures = new Map<string, HTMLImageElement>();
  private readonly next: HTMLButtonElement;
  private readonly all: HTMLButtonElement;
  private readonly board: HTMLElement;
  private readonly lights: HTMLElement[];
  private souls: OwnedSoul[] = [];
  private index = 0;
  private phase: Phase = 'sleep';
  private ready = false;
  private shaking: Animation | null = null;
  private crack = 0;
  private rest = 0;
  private shown = (): void => {};
  private leave = (): void => {};

  constructor() {
    this.dialog.innerHTML = SCENE;
    this.next = element<HTMLButtonElement>('hatching-next');
    this.all = element<HTMLButtonElement>('hatching-all');
    this.board = element('hatching-board');
    this.lights = [...this.dialog.querySelectorAll<HTMLElement>('#hatching-lights i')];
    this.dialog.addEventListener('click', ({ target }) => {
      if (target === this.all) this.gather();
      else if (target === this.next || this.phase !== 'board') this.advance();
    });
    this.dialog.addEventListener('keydown', (event) => event.key === 'Escape' && this.skip(event));
    this.dialog.addEventListener('cancel', (event) => this.skip(event));
    this.dialog.addEventListener('close', () => this.end());
  }

  get isPlaying(): boolean {
    return this.dialog.open;
  }

  play(opened: OwnedSoul[], shown: () => void): Promise<void> {
    this.souls = opened;
    this.shown = shown;
    this.showSeveral(false);
    this.board.hidden = true;
    this.write('', '', '');
    this.light([]);
    element('hatching-dragon').replaceChildren();
    this.enter('sleep', 'Passer');
    this.settle(false);
    this.dialog.showModal();
    void this.preload().then(() => this.dialog.open && this.begin(0));
    return new Promise((resolve) => {
      this.leave = resolve;
    });
  }

  private async preload(): Promise<void> {
    const paths = this.souls.flatMap(({ soul }) => [pictureOf(souls[soul].rarity), `./souls/${soul}.svg`]);
    const loadings = [...new Set(paths)].map((path) => {
      const picture = create('img');
      Object.assign(picture, { alt: '', draggable: false, src: path });
      this.pictures.set(path, picture);
      return picture.decode();
    });
    await Promise.race([Promise.allSettled(loadings), new Promise((resolve) => window.setTimeout(resolve, PATIENCE))]);
  }

  private begin(index: number): void {
    this.index = index;
    const { soul } = this.souls[index]!;
    const { rarity } = souls[soul];
    const pace = index > 0 ? HASTE : 1;
    const length = lengths[rarity] * pace;
    this.dialog.dataset['rarity'] = rarity;
    element('hatching-dragon').replaceChildren(this.pictures.get(pictureOf(rarity))!);
    showSoul(element('hatching-symbol'), soul);
    this.showSeveral(this.souls.length > 1);
    setText(element('hatching-count'), `${index + 1} sur ${this.souls.length}`);
    this.write('', '', '');
    if (this.calm.matches) return this.reveal();
    rarities.forEach((colour, step) => setVariable(this.lights[step]!, '--at', `${(lengths[colour] - CLIMAX) * pace}ms`));
    this.light(lightsOf(rarity));
    this.enter('sleep', 'Passer');
    this.shaking = element('hatching-egg').animate(shake(length, pace), length);
    this.crack = window.setTimeout(() => this.reveal(), length);
  }

  private reveal(): void {
    const { soul } = this.souls[this.index]!;
    const { name, rarity } = souls[soul];
    this.light([rarity]);
    this.enter('reveal', 'Continuer');
    this.write(`Âme ${soulRarities[rarity]}`, name, effectOf(soul));
    if (this.souls.length === 1) this.shown();
  }

  private gather(): void {
    this.enter('board', 'C’est bon');
    this.showSeveral(false);
    this.board.replaceChildren(...this.souls.map(({ soul }, index) => createTile(soul, index)));
    this.board.hidden = false;
    this.write('', `Tes ${this.souls.length} âmes`, describeOpening(this.souls));
    this.shown();
    this.dialog.scrollTop = 0;
  }

  private advance(): void {
    if (!this.ready) return;
    if (this.phase === 'sleep') return this.reveal();
    if (this.phase === 'board' || this.souls.length === 1) return this.dialog.close();
    if (this.index + 1 < this.souls.length) this.begin(this.index + 1);
    else this.gather();
  }

  private skip(event: Event): void {
    event.preventDefault();
    this.advance();
  }

  private end(): void {
    this.settle(false);
    this.shown();
    this.leave();
  }

  private enter(phase: Phase, label: string): void {
    this.phase = phase;
    this.dialog.dataset['phase'] = phase;
    setText(this.next, label);
    this.settle(false);
    this.rest = window.setTimeout(() => this.settle(true), REST);
  }

  private settle(ready: boolean): void {
    if (!ready) {
      for (const timer of [this.crack, this.rest]) window.clearTimeout(timer);
      this.shaking?.cancel();
    }
    this.ready = ready;
    this.next.setAttribute('aria-disabled', String(!ready));
  }

  private light(colours: readonly Rarity[]): void {
    rarities.forEach((colour, step) => {
      this.lights[step]!.hidden = !colours.includes(colour);
    });
  }

  private showSeveral(isSeveral: boolean): void {
    this.all.hidden = !isSeveral;
    element('hatching-count').hidden = !isSeveral;
  }

  private write(rarity: string, name: string, effect: string): void {
    setText(element('hatching-rarity'), rarity);
    setText(element('hatching-name'), name);
    setText(element('hatching-effect'), effect);
  }
}
