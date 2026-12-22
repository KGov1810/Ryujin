import { canUnleash, dragonIds, dragons, refundOf, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, DragonId, PlacementCheck, PowerCheck } from '@ryujin/sim';
import { element, setText } from './dom.ts';

const abilities: Record<DragonId, string> = {
  okibi: 'Souffle un cône de feu qui touche plusieurs ennemis et les brûle 3 secondes.',
  shizuku: 'Ses bulles ralentissent la cible de 25 % pendant 2 secondes.',
  hibana: 'Son éclair rebondit sur un deuxième ennemi proche.',
};

const powers: Record<DragonId, string> = {
  okibi: 'Embrase tous les ennemis à 3 cases ou moins.',
  shizuku: 'Inonde les ennemis à 4 cases ou moins et les ralentit de 80 % pendant 4 secondes.',
  hibana: 'Foudroie les 8 ennemis les plus avancés, où qu’ils soient.',
};

type Refusal = Exclude<PlacementCheck | PowerCheck, 'ok'>;

const refusals: Record<Refusal, string> = {
  blocked: 'Pose le dragon sur une case d’herbe libre.',
  energy: 'Pas assez d’énergie : bats des ennemis pour en gagner.',
  placed: 'Ce dragon est déjà posé.',
  absent: 'Pose d’abord ce dragon sur le terrain.',
  recharging: 'Ce pouvoir se recharge.',
  empty: 'Aucun ennemi à portée de ce pouvoir.',
};

export interface HudActions {
  pause(): void;
  speed(): void;
  unleash(dragon: DragonId): void;
  retreat(dragon: DragonId): void;
}

export class Hud {
  readonly cards = new Map<DragonId, HTMLButtonElement>();
  private readonly lives = element('lives');
  private readonly wave = element('wave');
  private readonly energy = element('energy');
  private readonly toast = element('toast');
  private readonly details = element('details');
  private shownLives = 0;
  private toastTimer = 0;
  private inspected: DragonId | null = null;
  private ranks: Battle['ranks'] = {};

  constructor(actions: HudActions) {
    element('pause').addEventListener('click', () => actions.pause());
    element('speed').addEventListener('click', () => actions.speed());
    element('unleash').addEventListener('click', () => this.inspected && actions.unleash(this.inspected));
    element('retreat').addEventListener('click', () => this.inspected && actions.retreat(this.inspected));
    const tray = element('tray');
    for (const id of dragonIds) {
      const { name, cost } = dragons[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.dataset['dragon'] = id;
      card.innerHTML = `<img src="./portraits/${id}.webp" alt="" draggable="false"><i class="card-recharge"></i><span class="card-timer"></span><span class="card-name">${name}</span><span class="card-cost"><i class="gem"></i><b>${cost}</b></span>`;
      this.cards.set(id, card);
      tray.append(card);
    }
  }

  update(battle: Battle): void {
    this.ranks = battle.ranks;
    setText(this.lives, String(battle.lives));
    if (battle.lives < this.shownLives) this.pulse(this.lives.parentElement!);
    this.shownLives = battle.lives;
    setText(this.wave, battle.wave === 0 ? 'Prépare-toi' : `Vague ${battle.wave} sur ${battle.level.waves.length}`);
    setText(this.energy, String(battle.energy));
    for (const [id, card] of this.cards) {
      const placed = battle.dragons.some((d) => d.id === id);
      const { name, cost, power } = dragons[id];
      const price = placed ? power.cost : cost;
      const recharge = placed ? battle.recharge[id] : 0;
      card.classList.toggle('is-placed', placed);
      card.classList.toggle('is-short', battle.energy < price);
      card.classList.toggle('is-ready', canUnleash(battle, id) === 'ok');
      card.style.setProperty('--recharge', String(recharge / power.recharge));
      setText(card.querySelector<HTMLElement>('.card-timer')!, recharge > 0 ? String(Math.ceil(recharge / TICKS_PER_SECOND)) : '');
      setText(card.querySelector<HTMLElement>('.card-name')!, placed ? power.name : name);
      setText(card.querySelector<HTMLElement>('.card-cost b')!, String(price));
      card.setAttribute('aria-label', placed ? `${power.name}, pouvoir de ${name}, coûte ${price} d’énergie` : `${name}, coûte ${price} d’énergie`);
    }
    if (this.inspected && !battle.dragons.some((d) => d.id === this.inspected)) this.inspect(null);
  }

  select(dragon: DragonId | null): void {
    for (const [id, card] of this.cards) card.classList.toggle('is-selected', id === dragon);
  }

  inspect(dragon: DragonId | null): void {
    this.inspected = dragon;
    this.details.hidden = !dragon;
    if (!dragon) return;
    const { name, range, power } = dragons[dragon];
    setText(element('details-name'), `${name}, niveau ${this.ranks[dragon] ?? 1}`);
    setText(element('details-text'), `${abilities[dragon]} Portée : ${range} cases.`);
    setText(element('details-power'), `${power.name} : ${powers[dragon]}`);
    setText(element('unleash'), `${power.name} (${power.cost})`);
    setText(element('retreat'), `Retirer (+${refundOf(dragon)})`);
  }

  showSpeed(speed: number, paused: boolean): void {
    setText(element('speed'), `×${speed}`);
    element('speed').setAttribute('aria-label', `Vitesse ×${speed}`);
    element('pause').classList.toggle('is-paused', paused);
    element('pause').setAttribute('aria-label', paused ? 'Reprendre' : 'Pause');
  }

  refuse(check: Refusal): void {
    this.say(refusals[check]);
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

  private pulse(target: HTMLElement): void {
    target.classList.remove('is-hit');
    void target.offsetWidth;
    target.classList.add('is-hit');
  }
}
