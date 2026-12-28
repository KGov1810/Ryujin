import { dragons, rarities } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
import type { Draw } from '@ryujin/server/protocol';
import { element, setText, setVariable } from './dom.ts';
import { flights } from './hatch-shots.ts';
import { paceOf } from './summon-shots.ts';
import type { Moment } from './summon-shots.ts';
import { climbs, describeFate, describeHaul, lightsOf } from './summon-texts.ts';
import { create, createDrawTile, portraitOf, titleOf } from './summon-tiles.ts';

type Phase = 'climb' | 'flight' | 'reveal' | 'haul';

const SPARKS = 40;
const REST = 500;
const COMING = 260;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const between = (low: number, high: number): number => low + Math.random() * (high - low);

function createLights(className: string): Map<Rarity, HTMLElement> {
  return new Map(rarities.map((rarity) => {
    const light = create('i', className);
    light.dataset['rarity'] = rarity;
    setVariable(light, '--at', `${climbs[rarity].light}ms`);
    return [rarity, light];
  }));
}

function createSpark(): HTMLElement {
  const spark = create('i');
  setVariable(spark, '--from', between(-1, 1).toFixed(2));
  setVariable(spark, '--rise', between(0.5, 1.2).toFixed(2));
  setVariable(spark, '--dot', `${between(3, 8).toFixed(1)}px`);
  setVariable(spark, '--life', `${Math.round(between(1500, 3200))}ms`);
  setVariable(spark, '--late', `${Math.round(between(-3200, 0))}ms`);
  return spark;
}

export class Ceremony {
  private readonly dialog = element<HTMLDialogElement>('ceremony');
  private readonly next = element<HTMLButtonElement>('ceremony-next');
  private readonly all = element<HTMLButtonElement>('ceremony-all');
  private readonly haul = element('ceremony-haul');
  private readonly glows = createLights('glow');
  private readonly waves = createLights('wave');
  private draws: Draw[] = [];
  private index = 0;
  private phase: Phase = 'climb';
  private since = 0;
  private ready = false;
  private burst = 0;
  private rest = 0;
  private coming = 0;
  private shown = (): void => {};
  private leave = (): void => {};

  constructor() {
    element('glows').append(...this.glows.values());
    element('waves').append(...this.waves.values());
    element('sparks').append(...Array.from({ length: SPARKS }, createSpark));
    this.dialog.addEventListener('click', ({ target }) => {
      if (target === this.all) this.gather();
      else if (target === this.next || this.phase !== 'haul') this.advance();
    });
    this.dialog.addEventListener('keydown', (event) => event.key === 'Escape' && this.skip(event));
    this.dialog.addEventListener('cancel', (event) => this.skip(event));
    this.dialog.addEventListener('close', () => this.end());
  }

  get isPlaying(): boolean {
    return this.dialog.open;
  }

  get moment(): Moment | null {
    if (!this.isPlaying) return null;
    const { phase, index } = this;
    const time = performance.now() - this.since;
    if (phase === 'haul') return { phase, time };
    const { rarity } = dragons[this.draws[index]!.dragon];
    return phase === 'reveal' ? { phase, time, rarity } : { phase, time, rarity, isFirst: index === 0 };
  }

  play(draws: Draw[], shown: () => void): Promise<void> {
    this.draws = draws;
    this.shown = shown;
    this.all.hidden = draws.length < 2;
    element('ceremony-count').hidden = draws.length < 2;
    this.haul.hidden = true;
    this.dialog.showModal();
    this.begin(0);
    return new Promise((resolve) => {
      this.leave = resolve;
    });
  }

  private begin(index: number): void {
    this.index = index;
    const { dragon, fate } = this.draws[index]!;
    const { rarity } = dragons[dragon];
    const { burst, end } = climbs[rarity];
    const pace = paceOf(index === 0);
    this.dialog.dataset['rarity'] = rarity;
    this.dialog.dataset['fate'] = fate;
    setVariable(this.dialog, '--pace', String(pace));
    setVariable(this.dialog, '--burst', `${burst * pace}ms`);
    setVariable(this.dialog, '--entrance', `${(end - burst) * pace}ms`);
    for (const id of ['ceremony-light', 'ceremony-portrait']) element<HTMLImageElement>(id).src = portraitOf(dragon);
    setText(element('ceremony-count'), `${index + 1} sur ${this.draws.length}`);
    this.write('', '', '');
    this.come(0);
    if (calm.matches) return this.reveal();
    this.light(lightsOf(rarity));
    this.enter('climb', 'Passer');
    const open = this.since + burst * pace;
    this.burst = window.setTimeout(() => this.release(open, open + flights[rarity] * pace), burst * pace);
  }

  private release(open: number, home: number): void {
    const left = home - performance.now();
    if (left <= 0 || document.hidden || !document.body.classList.contains('has-sanctuary')) return this.reveal();
    this.come(Math.max(0, left - COMING));
    this.enter('flight', 'Passer', open);
    this.tell();
    this.burst = window.setTimeout(() => this.reveal(home), left);
  }

  private reveal(since = performance.now()): void {
    const { rarity } = dragons[this.draws[this.index]!.dragon];
    this.light([rarity]);
    this.enter('reveal', 'Continuer', since);
    this.tell();
  }

  private tell(): void {
    const draw = this.draws[this.index]!;
    const { name, rarity } = dragons[draw.dragon];
    this.write(titleOf(rarity), name, describeFate(draw));
    if (this.draws.length === 1) this.shown();
  }

  private skipAhead(): void {
    if (this.phase === 'flight') this.come(Math.min(this.coming, performance.now() - this.since));
    this.reveal();
  }

  private come(delay: number): void {
    this.coming = delay;
    setVariable(this.dialog, '--come', `${Math.round(delay)}ms`);
  }

  private gather(): void {
    this.enter('haul', 'C’est bon');
    this.all.hidden = true;
    element('ceremony-count').hidden = true;
    this.haul.replaceChildren(...this.draws.map(createDrawTile));
    [...this.haul.children].forEach((tile, i) => setVariable(tile as HTMLElement, '--turn', String(i)));
    this.haul.hidden = false;
    this.write('', `Tes ${this.draws.length} dragons`, describeHaul(this.draws));
    this.shown();
    this.dialog.scrollTop = 0;
  }

  private advance(): void {
    if (!this.ready) return;
    if (this.phase === 'climb' || this.phase === 'flight') return this.skipAhead();
    if (this.phase === 'haul' || this.draws.length === 1) return this.dialog.close();
    if (this.index + 1 < this.draws.length) this.begin(this.index + 1);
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

  private enter(phase: Phase, label: string, since = performance.now()): void {
    this.phase = phase;
    this.since = since;
    this.dialog.dataset['phase'] = phase;
    setText(this.next, label);
    if (phase === 'flight') return;
    this.settle(false);
    this.rest = window.setTimeout(() => this.settle(true), REST);
  }

  private settle(ready: boolean): void {
    if (!ready) for (const timer of [this.burst, this.rest]) window.clearTimeout(timer);
    this.ready = ready;
    this.next.setAttribute('aria-disabled', String(!ready));
  }

  private light(colours: Rarity[]): void {
    for (const lights of [this.glows, this.waves]) for (const [colour, light] of lights) light.hidden = !colours.includes(colour);
  }

  private write(rarity: string, name: string, fate: string): void {
    setText(element('ceremony-rarity'), rarity);
    setText(element('ceremony-name'), name);
    setText(element('ceremony-fate'), fate);
  }
}
