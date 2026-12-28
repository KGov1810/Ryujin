import { neighbors, SANCTUARY, suits } from '@ryujin/sim';
import type { DragonId, Hex, SoulId } from '@ryujin/sim';
import type { Player } from '@ryujin/server/protocol';
import type { Account } from '../account.ts';
import type { MapSight } from '../scene/map-sight.ts';
import type { Atlas } from './atlas.ts';
import type { Collection } from './collection.ts';
import { element } from './dom.ts';
import { CHOSEN } from './soul-picker.ts';
import { soulWornBy } from './soul-stock.ts';
import { boxOf, Visit } from './visit.ts';
import type { Box, Stop } from './visit.ts';
import { CHOOSE, DONE, mapTexts, NEXT, seeText, soulTexts, START } from './visit-texts.ts';

const TOWER = 0.56;
const SLOT_STOP = 1;
const WORN_STOP = 2;

export interface Gift {
  soul: SoulId;
  dragon: DragonId;
}

export function giftOf({ souls, team, dragons }: Player): Gift | null {
  if (souls.some(({ dragon }) => dragon !== null)) return null;
  const receivers = [...new Set([...team, ...dragons.map(({ id }) => id)])];
  for (const { soul } of souls.toReversed()) {
    const dragon = receivers.find((id) => suits(soul, id));
    if (dragon) return { soul, dragon };
  }
  return null;
}

export class Visits {
  private readonly account: Account;
  private readonly atlas: Atlas;
  private readonly map: MapSight;
  private readonly openCollection: () => Collection;
  private readonly visit = new Visit();
  private readonly slot = element<HTMLButtonElement>('dossier-soul');
  private receiver: DragonId | null = null;
  private screen = '';

  constructor(account: Account, atlas: Atlas, map: MapSight, openCollection: () => Collection) {
    this.account = account;
    this.atlas = atlas;
    this.map = map;
    this.openCollection = openCollection;
    const picker = element<HTMLDialogElement>('soul-picker');
    picker.addEventListener('close', () => {
      if (this.receiver && picker.returnValue !== CHOSEN) this.visit.goTo(SLOT_STOP);
    });
  }

  showMap(): boolean {
    const { player } = this.account;
    if (!player?.tips.includes('map') || document.body.classList.contains('is-loading')) return false;
    this.screen = 'map';
    this.visit.start(this.mapStops(player), () => void this.account.hideTip('map'));
    return true;
  }

  showSouls(): void {
    const { player } = this.account;
    const gift = player && giftOf(player);
    if (!gift || !player.tips.includes('wear')) return;
    this.screen = 'hoard';
    this.visit.start(this.soulStops(gift), () => {
      this.receiver = null;
      void this.account.hideTip('wear');
    });
  }

  update(): void {
    const { player } = this.account;
    if (!player || !this.receiver || !soulWornBy(player.souls, this.receiver)) return;
    this.receiver = null;
    this.visit.goTo(WORN_STOP);
  }

  leave(screen: string): void {
    if (screen === this.screen) return;
    this.receiver = null;
    this.visit.stop();
  }

  private mapStops({ events }: Player): Stop[] {
    const { advised } = this.atlas;
    const sheetOf = (...ids: string[]) => () => boxOf(...ids.map((id) => element(id)));
    return [
      { text: () => mapTexts.world, next: NEXT, light: () => this.towerBox(SANCTUARY) },
      { text: () => mapTexts.tower, next: NEXT, light: () => this.towerBox(advised), arrive: () => this.map.glideTo(advised) },
      { text: () => mapTexts.mist, next: NEXT, light: () => this.mistBox() },
      ...(events.length > 0 ? [{ text: () => mapTexts.events, next: NEXT, light: sheetOf('map-events') }] : []),
      { text: () => mapTexts.level, next: NEXT, light: sheetOf('sheet-title', 'sheet-level'), arrive: () => this.atlas.lead(advised) },
      { text: () => mapTexts.gains, next: NEXT, light: () => boxOf(...element('sheet').querySelectorAll<HTMLElement>('dl > div:nth-last-child(-n + 2)')) },
      { text: () => mapTexts.fight, next: START, light: sheetOf('open-squad', 'explore') },
    ];
  }

  private soulStops({ soul, dragon }: Gift): Stop[] {
    const row = element('hoard-shelves').querySelector(`[data-soul='${soul}']`)!.closest<HTMLElement>('.lot')!;
    const light = (): Box | null => boxOf(this.slot);
    return [
      { text: () => soulTexts.found(soul, dragon), next: seeText(dragon), light: () => boxOf(row), arrive: () => row.scrollIntoView({ block: 'center' }) },
      { text: () => soulTexts.slot(dragon), next: CHOOSE, light, arrive: () => this.meet(dragon), act: () => this.choose() },
      { text: () => soulTexts.worn(soulWornBy(this.account.player!.souls, dragon)!, dragon), next: DONE, light },
    ];
  }

  private meet(dragon: DragonId): void {
    if (this.screen === 'collection') return;
    this.screen = 'collection';
    this.receiver = dragon;
    this.openCollection().choose(dragon);
  }

  private choose(): void {
    this.visit.wait();
    this.slot.click();
  }

  private towerBox(hex: Hex): Box {
    const { x, y } = this.map.screenOf(hex);
    const beside = this.map.screenOf(neighbors(hex)[0]!);
    const radius = Math.hypot(beside.x - x, beside.y - y) * TOWER;
    return { left: x - radius, top: y - radius, width: 2 * radius, height: 2 * radius, isRound: true };
  }

  private mistBox(): Box | null {
    const far = this.map.openPlaces().flatMap(neighbors).filter((hex) => this.map.placeAt(hex) === 'far' && this.map.isInView(hex));
    if (far.length === 0) return null;
    return this.towerBox(far.reduce((best, hex) => (this.map.screenOf(hex).y < this.map.screenOf(best).y ? hex : best)));
  }
}
