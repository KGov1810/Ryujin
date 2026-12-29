import { dragons, levelOf, MAX_RANK, rarities, summonableIds, teamSize } from '@ryujin/sim';
import type { Card, DragonId, SoulId } from '@ryujin/sim';
import type { DragonProgress, Player } from '@ryujin/server/protocol';
import { recall, retain } from '../session.ts';
import { abilityOf, elements, listed, powerTexts, rarityTexts } from './bestiary.ts';
import { eventTexts, noticeOf, ruleTexts } from './cards.ts';
import { element, setLabel, setText, setVariable } from './dom.ts';
import type { Equipment } from './equipment.ts';
import { soulOfText, wornText } from './soul-offers.ts';
import { soulWornBy } from './soul-stock.ts';
import { showSoul } from './souls.ts';

const CHOICE_KEY = 'ryujin.team';
const INVITATION = 'Touche un dragon pour le prendre ou le retirer. Ton choix compte dès maintenant.';
const FULL = 'Ton équipe est pleine\u00a0: retire d’abord un dragon.';

const inOrder = (team: readonly DragonId[]): DragonId[] => summonableIds.filter((id) => team.includes(id));

export function isAllowed(team: readonly DragonId[], { rank, dragons: owned }: Player): boolean {
  return team.length > 0 && team.length <= teamSize(rank) && new Set(team).size === team.length && team.every((id) => owned.some((dragon) => dragon.id === id));
}

function bestTeam({ rank, dragons: owned }: Player): DragonId[] {
  const rarityOf = ({ id }: DragonProgress): number => rarities.indexOf(dragons[id].rarity);
  return [...owned].sort((a, b) => b.rank - a.rank || rarityOf(b) - rarityOf(a)).slice(0, teamSize(rank)).map(({ id }) => id);
}

export function keptTeam(player: Player, choice: readonly DragonId[] | null): DragonId[] {
  return inOrder([choice ?? [], player.team].find((team) => isAllowed(team, player)) ?? bestTeam(player));
}

export function withDragon(team: readonly DragonId[], id: DragonId, size: number): DragonId[] | null {
  if (team.includes(id)) return team.filter((other) => other !== id);
  return team.length < size ? inOrder([...team, id]) : null;
}

export function nextPlace(rank: number): { place: number; rank: number } | null {
  for (let next = rank + 1; next <= MAX_RANK; next++) {
    if (teamSize(next) > teamSize(rank)) return { place: teamSize(next), rank: next };
  }
  return null;
}

export function costWarning(team: readonly DragonId[], startEnergy: number): string {
  const cheapest = Math.min(...team.map((id) => dragons[id].cost));
  return team.length > 0 && cheapest > startEnergy ? `Équipe chère\u00a0: tu commences avec ${cheapest}\u00a0d’énergie, de quoi poser un seul dragon.` : '';
}

export function emptyWarning(kept: readonly DragonId[]): string {
  return `Ton équipe est vide\u00a0: en revenant à la carte, tu reprends ${listed(kept.map((id) => dragons[id].name))}.`;
}

function readChoice(): DragonId[] | null {
  const stored = recall(CHOICE_KEY);
  return stored ? (stored.split(',') as DragonId[]) : null;
}

export function fill(parent: HTMLElement, children: readonly HTMLElement[]): void {
  if (parent.childElementCount === children.length && children.every((child, index) => parent.children[index] === child)) return;
  parent.replaceChildren(...children);
}

function createPlace(id?: DragonId): HTMLElement {
  const place = document.createElement('i');
  if (!id) return place;
  place.dataset['element'] = elements[id];
  place.innerHTML = `<img src="./portraits/${id}.webp" alt="" loading="lazy" draggable="false">`;
  return place;
}

export function createRecruit(id: DragonId, choose: () => void): HTMLButtonElement {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'recruit';
  tile.dataset['element'] = elements[id];
  tile.innerHTML = `<img src="./portraits/${id}.webp" alt="" loading="lazy" draggable="false"><i class="fusions"></i><b>${dragons[id].name}</b><span></span><i class="soul-badge"></i>`;
  tile.addEventListener('click', choose);
  return tile;
}

export class Squad {
  private readonly opener = element('open-squad');
  private readonly note = element('squad-note');
  private readonly slot = element('squad-soul');
  private readonly tiles = new Map(summonableIds.map((id) => [id, createRecruit(id, () => this.toggle(id))]));
  private readonly portraits = new Map(summonableIds.map((id) => [id, createPlace(id)]));
  private readonly freePlaces = Array.from({ length: teamSize(MAX_RANK) }, () => createPlace());
  private player: Player | null = null;
  private choice = readChoice();
  private startEnergy = 0;
  private touched: DragonId | null = null;

  constructor(equipment: Equipment) {
    this.slot.addEventListener('click', () => this.touched && equipment.open(this.touched, this.slot, (message) => this.render(message)));
  }

  get team(): DragonId[] {
    return this.player ? keptTeam(this.player, this.choice) : [];
  }

  update(player: Player): void {
    this.player = player;
    this.render();
  }

  open(card: Card, refusal = ''): void {
    const { name, advice } = noticeOf(card);
    if (refusal) this.remember(null);
    this.startEnergy = levelOf(card).startEnergy;
    this.touched = null;
    for (const part of ['squad-page', 'squad-roster']) element(part).scrollTop = 0;
    setText(element('squad-threat'), name);
    setText(element('squad-level'), `Difficulté ${card.difficulty}`);
    setText(element('squad-advice'), advice);
    element('squad-rule').hidden = card.rule === null;
    if (card.rule) {
      setText(element('squad-rule-name'), ruleTexts[card.rule].name);
      setText(element('squad-rule-effect'), ruleTexts[card.rule].effect);
    }
    element('squad-event').hidden = card.event === null;
    if (card.event) {
      setText(element('squad-event-name'), eventTexts[card.event].name);
      setText(element('squad-event-effect'), eventTexts[card.event].effect(card.biome));
    }
    setText(this.note, refusal || INVITATION);
    this.render();
  }

  close(): void {
    if (this.choice?.length !== 0) return;
    this.remember(null);
    this.render();
  }

  engage(team: DragonId[]): void {
    this.remember(null);
    if (this.player) this.update({ ...this.player, team });
  }

  private remember(choice: DragonId[] | null): void {
    this.choice = choice;
    retain(CHOICE_KEY, choice && choice.join());
  }

  private get picked(): DragonId[] {
    return this.choice?.length === 0 ? [] : this.team;
  }

  private toggle(id: DragonId): void {
    if (!this.player) return;
    const { name, rarity, cost, power, range } = dragons[id];
    const fusions = this.player.dragons.find((dragon) => dragon.id === id)?.fusions;
    const team = withDragon(this.picked, id, teamSize(this.player.rank));
    setText(this.note, `${name}, ${rarityTexts[rarity]}, coûte ${cost}. ${abilityOf(id, fusions)} ${power.name}\u00a0: ${powerTexts[id](power.range ?? range)}`);
    if (team) this.remember(team);
    this.touched = id;
    this.render(team ? '' : FULL);
    this.tiles.get(id)!.scrollIntoView({ block: 'nearest' });
  }

  private render(refusal = ''): void {
    if (!this.player) return;
    const { rank, dragons: owned, souls: stock } = this.player;
    const { picked } = this;
    const size = teamSize(rank);
    const next = nextPlace(rank);
    const free = size - picked.length;
    fill(element('squad-places'), [...picked.map((id) => this.portraits.get(id)!), ...this.freePlaces.slice(0, free)]);
    setLabel(this.opener, `Équipe : ${picked.map((id) => dragons[id].name).join(', ')}${free > 0 ? `, ${free} place${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}` : ''}`);
    for (const { id, rank: level, fusions } of owned) {
      const tile = this.tiles.get(id)!;
      const soul = soulWornBy(stock, id);
      showSoul(tile.querySelector<HTMLElement>('.soul-badge')!, soul);
      tile.setAttribute('aria-pressed', String(picked.includes(id)));
      setVariable(tile, '--fusions', String(fusions));
      setText(tile.querySelector('span')!, `Niveau ${level}`);
      setLabel(tile, `${dragons[id].name}, niveau ${level}${fusions > 0 ? `, ${fusions} fusion${fusions > 1 ? 's' : ''}` : ''}${wornText(soul)}`);
    }
    fill(element('squad-dragons'), inOrder(owned.map(({ id }) => id)).map((id) => this.tiles.get(id)!));
    setText(element('squad-count'), `${picked.length} sur ${size}`);
    setText(element('squad-next'), next ? `Une ${next.place}e place s’ouvre au niveau ${next.rank}.` : '');
    setText(element('squad-alert'), refusal || (picked.length > 0 ? costWarning(picked, this.startEnergy) : emptyWarning(this.team)));
    this.slot.hidden = !this.touched;
    if (this.touched) this.describeSoul(this.touched, soulWornBy(stock, this.touched));
  }

  private describeSoul(dragon: DragonId, soul: SoulId | undefined): void {
    showSoul(element('squad-badge'), soul);
    setText(element('squad-soul-name'), soulOfText(dragon, soul));
  }
}
