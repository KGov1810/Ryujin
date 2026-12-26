import { CALLS_FOR_CHALLENGE, canCall, canUnleash, challengeState, dragons, enemies, fusionsOf, isCircle, isHighland, POWERS_FOR_CHALLENGE, powerCostOf, powerRangeOf, rangeOf, refundOf, souls, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Card, ChallengeId, DragonId, EnemyKind, Hex, PlacementCheck, PowerCheck, Souls } from '@ryujin/sim';
import { abilityOf, cellsText, counted, elements, groundOf, powerTexts } from './bestiary.ts';
import { challengeTexts, circleText, enemyTexts, highlandText, ruleTexts } from './cards.ts';
import { element, setLabel, setText, setVariable } from './dom.ts';
import { effectOf } from './soul-texts.ts';
import { showSoul } from './souls.ts';

const counters: Partial<Record<ChallengeId, (battle: Battle) => string>> = {
  powerful: ({ stats }) => ` (${Math.min(stats.powers, POWERS_FOR_CHALLENGE)} sur ${POWERS_FOR_CHALLENGE})`,
  swift: ({ stats }) => ` (${Math.min(stats.calls, CALLS_FOR_CHALLENGE)} sur ${CALLS_FOR_CHALLENGE})`,
};

type Refusal = Exclude<PlacementCheck | PowerCheck, 'ok'>;

const refusals: Record<Refusal, string | ((dragon: DragonId) => string)> = {
  blocked: (dragon) => `Pose ${dragons[dragon].name} sur ${groundOf(dragon)} libre.`,
  energy: 'Pas assez d’énergie : bats des ennemis pour en gagner.',
  placed: 'Ce dragon est déjà posé.',
  absent: 'Pose d’abord ce dragon sur le terrain.',
  recharging: 'Ce pouvoir se recharge.',
  empty: 'Aucun ennemi à portée de ce pouvoir.',
  held: 'Ce dragon est pris au filet : touche-le pour le libérer.',
};

const ONE_ROW = 4;
const RECHARGE_STEPS = 50;

export interface HudActions {
  pause(): void;
  speed(): void;
  callWave(): void;
  unleash(dragon: DragonId): void;
  retreat(dragon: DragonId): void;
}

export class Hud {
  readonly dock = element('dock');
  private readonly cards = new Map<DragonId, HTMLButtonElement>();
  private readonly lives = element('lives');
  private readonly wave = element<HTMLButtonElement>('wave');
  private readonly energy = element('energy');
  private readonly toast = element('toast');
  private readonly details = element('details');
  private readonly boss = element('boss');
  private shownLives = 0;
  private toastTimer = 0;
  private inspected: DragonId | null = null;
  private battle: Battle | null = null;
  private card: Card | null = null;
  private readonly introduced = new Set<EnemyKind>();

  constructor(actions: HudActions) {
    element('pause').addEventListener('click', () => actions.pause());
    element('speed').addEventListener('click', () => actions.speed());
    this.wave.addEventListener('click', () => actions.callWave());
    element('unleash').addEventListener('click', () => this.inspected && actions.unleash(this.inspected));
    element('retreat').addEventListener('click', () => this.inspected && actions.retreat(this.inspected));
  }

  prepare(card: Card | null, team: readonly DragonId[], worn: Souls): void {
    this.card = card;
    this.field(team);
    for (const [id, button] of this.cards) showSoul(button.querySelector<HTMLElement>('.soul-badge')!, worn[id]);
    element('goals').hidden = !card;
    element('goal-rule').hidden = !card?.rule;
    if (card?.rule) setText(element('goal-rule'), ruleTexts[card.rule].name);
  }

  update(battle: Battle): void {
    this.battle = battle;
    setText(this.lives, String(battle.lives));
    if (battle.lives < this.shownLives) this.pulse(this.lives.parentElement!);
    this.shownLives = battle.lives;
    const callable = battle.wave > 0 && canCall(battle);
    this.wave.disabled = !callable;
    setText(this.wave, callable ? `Lancer la vague ${battle.wave + 1}` : battle.wave === 0 ? 'Prépare-toi' : `Vague ${battle.wave} sur ${battle.level.waves.length}`);
    this.introduce(battle);
    this.showBoss(battle);
    if (this.card) this.showChallenge(battle, this.card.challenge);
    setText(this.energy, String(battle.energy));
    for (const [id, card] of this.cards) {
      const dragon = battle.dragons.find((d) => d.id === id);
      const placed = dragon !== undefined;
      const held = placed && dragon.held > 0;
      const dulled = placed && !held && dragon.dulled > 0;
      const { name, cost, power } = dragons[id];
      const price = placed ? powerCostOf(battle, id) : cost;
      const recharge = placed ? battle.recharge[id] : 0;
      card.classList.toggle('is-placed', placed);
      card.classList.toggle('is-held', held);
      card.classList.toggle('is-dulled', dulled);
      card.classList.toggle('is-short', battle.energy < price);
      card.classList.toggle('is-ready', canUnleash(battle, id) === 'ok');
      setVariable(card, '--recharge', String(Math.ceil((recharge / power.recharge) * RECHARGE_STEPS) / RECHARGE_STEPS));
      setText(card.querySelector<HTMLElement>('.card-timer')!, recharge > 0 ? String(Math.ceil(recharge / TICKS_PER_SECOND)) : '');
      setText(card.querySelector<HTMLElement>('.card-name')!, held ? 'Libérer' : placed ? power.name : name);
      setText(card.querySelector<HTMLElement>('.card-cost b')!, String(price));
      const soul = battle.souls[id];
      const worn = soul ? `, âme ${souls[soul].name}` : '';
      setLabel(card, held ? `Libérer ${name} du filet` : placed ? `${power.name}, pouvoir de ${name}, coûte ${price} d’énergie${worn}${dulled ? ', ralenti par la fiole' : ''}` : `${name}, coûte ${price} d’énergie${worn}`);
    }
    if (this.inspected && !battle.dragons.some((d) => d.id === this.inspected)) this.inspect(null);
  }

  select(dragon: DragonId | null): void {
    for (const [id, card] of this.cards) card.classList.toggle('is-selected', id === dragon);
  }

  inspect(dragon: DragonId | null): void {
    this.inspected = dragon;
    this.details.hidden = !dragon;
    const placed = this.battle?.dragons.find((d) => d.id === dragon);
    if (!dragon || !this.battle || !placed) return;
    this.details.dataset['element'] = elements[dragon];
    const { level, ranks, fusions } = this.battle;
    const { name, power } = dragons[dragon];
    const place = this.bonusAt(placed.hex);
    const fused = fusions[dragon] ?? 0;
    const soul = this.battle.souls[dragon];
    setText(element('details-name'), `${name}, niveau ${ranks[dragon] ?? 1}${fused > 0 ? `, ${counted(fused, 'fusion')}` : ''}`);
    setText(element('details-text'), `${abilityOf(dragon, fusionsOf(this.battle, dragon))} Portée : ${cellsText(rangeOf(this.battle, dragon, placed.hex))}. ${place}`.trim());
    element('details-soul').hidden = !soul;
    showSoul(element('details-badge'), soul);
    setText(element('details-effect'), soul ? `Âme ${souls[soul].name}\u00a0: ${effectOf(soul)}` : '');
    setText(element('details-power'), `${power.name}\u00a0: ${powerTexts[dragon](powerRangeOf(level, dragon, placed.hex))}`);
    setText(element('unleash'), `${power.name} (${powerCostOf(this.battle, dragon)})`);
    setText(element('retreat'), `Retirer (+${refundOf(dragon)})`);
  }

  showSpeed(speed: number, paused: boolean): void {
    setText(element('speed'), `×${speed}`);
    element('speed').setAttribute('aria-label', `Vitesse ×${speed}`);
    element('pause').classList.toggle('is-paused', paused);
    element('pause').setAttribute('aria-label', paused ? 'Reprendre' : 'Pause');
  }

  refuse(check: Refusal, dragon: DragonId): void {
    const text = refusals[check];
    this.say(typeof text === 'string' ? text : text(dragon));
  }

  say(message: string, duration = 2200): void {
    window.clearTimeout(this.toastTimer);
    setText(this.toast, message);
    this.toast.classList.add('is-visible');
    if (duration > 0) this.toastTimer = window.setTimeout(() => this.hush(), duration);
  }

  hush(): void {
    this.toast.classList.remove('is-visible');
  }

  hint(hex: Hex): void {
    const text = this.bonusAt(hex);
    if (text) this.say(text, 1500);
  }

  private field(team: readonly DragonId[]): void {
    if (team.length === this.cards.size && team.every((id) => this.cards.has(id))) return;
    this.cards.clear();
    for (const id of team) this.cards.set(id, this.createCard(id));
    element('tray').replaceChildren(...this.cards.values());
    const cells = team.length + 1;
    this.dock.classList.toggle('is-tight', team.length > 3);
    this.dock.classList.toggle('is-double', team.length > ONE_ROW);
    this.dock.style.setProperty('--columns', String(team.length > ONE_ROW ? Math.ceil(cells / 2) : cells));
  }

  private createCard(id: DragonId): HTMLButtonElement {
    const { name, cost } = dragons[id];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.dataset['dragon'] = id;
    card.dataset['element'] = elements[id];
    card.innerHTML = `<img src="./portraits/${id}.webp" alt="" draggable="false"><i class="card-recharge"></i><span class="card-timer"></span><span class="card-name">${name}</span><span class="card-cost"><i class="gem"></i><b>${cost}</b></span><i class="soul-badge"></i>`;
    return card;
  }

  private introduce(battle: Battle): void {
    for (const { kind } of battle.enemies) {
      const text = enemyTexts[kind];
      if (!text || this.introduced.has(kind)) continue;
      this.introduced.add(kind);
      this.say(`${text.name} : ${text.trait}`, 4000);
    }
  }

  private showBoss(battle: Battle): void {
    const hunter = battle.enemies.find(({ kind }) => enemies[kind].steady);
    this.boss.hidden = !hunter;
    if (!hunter) return;
    const { net, vial } = enemies[hunter.kind];
    const { every } = (net ?? vial)!;
    const name = enemyTexts[hunter.kind]?.name ?? '';
    setLabel(this.boss, name);
    setText(this.boss.querySelector('strong')!, name);
    setText(element('boss-net'), `${net ? 'Filet' : 'Fiole'} dans ${Math.ceil((every - ((battle.tick - hunter.born) % every)) / TICKS_PER_SECOND)} s`);
    element('boss-bar').style.setProperty('--left', String(Math.max(0, hunter.health / hunter.maxHealth)));
  }

  private bonusAt(hex: Hex): string {
    if (!this.battle) return '';
    if (isCircle(this.battle.level, hex)) return circleText;
    return isHighland(this.battle.level, hex) ? highlandText : '';
  }

  private showChallenge(battle: Battle, challenge: ChallengeId): void {
    const goal = element('goal-challenge');
    goal.dataset['state'] = challengeState(battle, challenge);
    setText(goal, `Défi : ${challengeTexts[challenge]}${counters[challenge]?.(battle) ?? ''}`);
  }

  private pulse(target: HTMLElement): void {
    target.classList.remove('is-hit');
    void target.offsetWidth;
    target.classList.add('is-hit');
  }
}
