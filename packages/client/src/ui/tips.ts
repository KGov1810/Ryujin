import { canFuse, describeFloor, dragons, teamSize } from '@ryujin/sim';
import type { TipId } from '@ryujin/sim';
import type { Player } from '@ryujin/server/protocol';
import type { Account } from '../account.ts';
import { element } from './dom.ts';
import type { Hud } from './hud.ts';
import { climbedBy } from './tenkaku-texts.ts';

export type TipPlace = 'home' | 'map';

interface Tip {
  id: TipId;
  place: TipPlace;
  target: string;
  isDue(player: Player): boolean;
  text(player: Player): string;
}

const READING_TIME = 9000;

const doubleOf = ({ dragons: owned }: Player): string => dragons[owned.find(canFuse)!.id].name;

export const tips: readonly Tip[] = [
  { id: 'play', place: 'home', target: 'play', isDue: ({ won }) => won.length === 0, text: () => 'Ton équipe est prête : touche « Jouer » pour ouvrir la carte du monde.' },
  { id: 'souls', place: 'home', target: 'open-hoard', isDue: ({ sealed }) => sealed > 0, text: () => 'Tu as une âme scellée. Va l’ouvrir dans « Mes âmes », puis donne son pouvoir à un dragon.' },
  { id: 'fusions', place: 'home', target: 'open-collection', isDue: ({ dragons: owned }) => owned.some(canFuse), text: (player) => `Tu as ${doubleOf(player)} en double : ouvre ta « Collection » pour le fusionner et le renforcer.` },
  { id: 'quests', place: 'home', target: 'open-quests', isDue: ({ won }) => won.length > 0, text: () => 'Tes victoires font avancer les quêtes du jour : touche-les pour voir tes gains.' },
  { id: 'squad', place: 'map', target: 'open-squad', isDue: ({ rank, dragons: owned }) => owned.length > teamSize(rank), text: ({ rank }) => `Touche une tour, puis « Équipe » pour choisir tes ${teamSize(rank)} dragons.` },
  { id: 'tower', place: 'map', target: 'map-tenkaku', isDue: (player) => player.rank >= describeFloor(1).difficulty && climbedBy(player).length === 0, text: () => 'Tes amis jouent aussi ? Touche la tour ronde, à droite, pour défendre le sanctuaire ensemble.' },
];

export function nextTip(place: TipPlace, player: Player): Tip | null {
  return tips.find((tip) => tip.place === place && player.tips.includes(tip.id) && tip.isDue(player)) ?? null;
}

export class Tips {
  private readonly account: Account;
  private readonly hud: Hud;
  private shown: Tip | null = null;

  constructor(account: Account, hud: Hud) {
    this.account = account;
    this.hud = hud;
    for (const tip of tips) element(tip.target).addEventListener('click', () => this.follow(tip));
  }

  get isShown(): boolean {
    return this.shown !== null;
  }

  show(place: TipPlace): boolean {
    const { player } = this.account;
    if (!player || this.shown || document.body.classList.contains('is-loading')) return false;
    const tip = nextTip(place, player);
    if (!tip) return false;
    this.shown = tip;
    element(tip.target).classList.add('is-pointed');
    this.hud.say(tip.text(player), READING_TIME);
    void this.account.hideTip(tip.id);
    return true;
  }

  leave(): void {
    if (!this.shown) return;
    element(this.shown.target).classList.remove('is-pointed');
    this.shown = null;
    this.hud.hush();
  }

  private follow({ id, isDue }: Tip): void {
    const { player } = this.account;
    if (player?.tips.includes(id) && isDue(player)) void this.account.hideTip(id);
  }
}
