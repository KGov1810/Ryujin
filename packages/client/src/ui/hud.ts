import { dragonIds, dragons, refundOf } from '@ryujin/sim';
import type { Battle, DragonId, PlacementCheck } from '@ryujin/sim';
import { element, setText } from './dom.ts';

const abilities: Record<DragonId, string> = {
  okibi: 'Souffle un cône de feu qui touche plusieurs ennemis et les brûle 3 secondes.',
  shizuku: 'Ses bulles ralentissent la cible de 25 % pendant 2 secondes.',
  hibana: 'Son éclair rebondit sur un deuxième ennemi proche.',
};

const refusals: Record<Exclude<PlacementCheck, 'ok'>, string> = {
  blocked: 'Pose le dragon sur une case d’herbe libre.',
  energy: 'Pas assez d’énergie : bats des ennemis pour en gagner.',
  placed: 'Ce dragon est déjà posé.',
};

export interface HudActions {
  pause(): void;
  speed(): void;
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

  constructor(actions: HudActions) {
    element('pause').addEventListener('click', () => actions.pause());
    element('speed').addEventListener('click', () => actions.speed());
    element('retreat').addEventListener('click', () => this.inspected && actions.retreat(this.inspected));
    const tray = element('tray');
    for (const id of dragonIds) {
      const { name, cost } = dragons[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.dataset['dragon'] = id;
      card.innerHTML = `<img src="./portraits/${id}.webp" alt="" draggable="false"><span class="card-name">${name}</span><span class="card-cost"><i class="gem"></i>${cost}</span><span class="card-placed">Posé</span>`;
      card.setAttribute('aria-label', `${name}, coûte ${cost} d’énergie`);
      this.cards.set(id, card);
      tray.append(card);
    }
  }

  update(battle: Battle): void {
    setText(this.lives, String(battle.lives));
    if (battle.lives < this.shownLives) this.pulse(this.lives.parentElement!);
    this.shownLives = battle.lives;
    setText(this.wave, battle.wave === 0 ? 'Prépare-toi' : `Vague ${battle.wave} sur ${battle.level.waves.length}`);
    setText(this.energy, String(battle.energy));
    for (const [id, card] of this.cards) {
      const placed = battle.dragons.some((d) => d.id === id);
      card.classList.toggle('is-placed', placed);
      card.classList.toggle('is-short', !placed && battle.energy < dragons[id].cost);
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
    const { name, range } = dragons[dragon];
    setText(element('details-name'), name);
    setText(element('details-text'), `${abilities[dragon]} Portée : ${range} cases.`);
    setText(element('retreat'), `Retirer (+${refundOf(dragon)} énergie)`);
  }

  showSpeed(speed: number, paused: boolean): void {
    setText(element('speed'), `×${speed}`);
    element('speed').setAttribute('aria-label', `Vitesse ×${speed}`);
    element('pause').classList.toggle('is-paused', paused);
    element('pause').setAttribute('aria-label', paused ? 'Reprendre' : 'Pause');
  }

  refuse(check: Exclude<PlacementCheck, 'ok'>): void {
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
