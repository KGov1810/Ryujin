import { dragons, FUSION_DAMAGE, HEALTH_UNIT, rehearse, replay, souls } from '@ryujin/sim';
import type { Battle, DragonId, Recording, SoulId, Souls } from '@ryujin/sim';
import { element, setText } from './dom.ts';
import { showSoul } from './souls.ts';
import { formatCount } from './summon-texts.ts';
import { create, portraitOf } from './summon-tiles.ts';
import { withSoul } from './training.ts';

export interface Effort {
  dragon: DragonId;
  soul: SoulId | undefined;
  damage: number;
  energy: number;
}

const LUCKY_TRIES = 4;

export type Ending = Pick<Battle, 'status' | 'lives' | 'wave'>;

const dealtBy = ({ stats }: Battle, dragon: DragonId): number => stats.dealt[dragon] ?? 0;

export function effortsOf(battle: Battle): Effort[] {
  const { stats, souls: worn } = battle;
  const efforts = stats.placed.map((dragon) => ({ dragon, soul: worn[dragon], damage: Math.round(dealtBy(battle, dragon) / HEALTH_UNIT), energy: stats.spared[dragon] ?? 0 }));
  return efforts.toSorted((a, b) => b.damage - a.damage);
}

export function sureGain(soul: SoulId, fusions: number): number {
  const { damage = 0, fusions: extra = 0 } = souls[soul];
  const fused = (100 + (fusions + extra) * FUSION_DAMAGE) / (100 + fusions * FUSION_DAMAGE);
  return Math.round(fused * (100 + damage) - 100);
}

export function measureGain(battle: Battle, seed: number, recording: Recording, { dragon, soul }: { dragon: DragonId; soul: SoulId }): number {
  const { souls: worn, fusions } = battle;
  const { doubling, repeating } = souls[soul];
  const tries = Array.from({ length: doubling || repeating ? LUCKY_TRIES : 1 }, (_, i) => seed + i);
  const dealtWith = (kept: Souls): number => tries.reduce((sum, luck) => sum + dealtBy(rehearse(battle, luck, recording, kept), dragon), 0);
  const usual = dealtWith(withSoul(worn, [dragon], null));
  const measured = usual > 0 ? Math.round((100 * dealtWith(worn)) / usual - 100) : 0;
  return Math.max(measured, sureGain(soul, fusions[dragon] ?? 0));
}

export const hurtsMore = (soul: SoulId): boolean => {
  const { learning, slow, discount, gleaning } = souls[soul];
  return !learning && !slow && !discount && !gleaning;
};

export function giftText({ soul, damage, energy }: Effort): string {
  if (!soul) return '';
  if (souls[soul].learning) return 'hors combat';
  if (souls[soul].slow) return 'ralentit';
  if (hurtsMore(soul)) return damage > 0 ? '…' : '';
  return `+${formatCount(energy)}\u00a0énergie`;
}

export const gainText = (gain: number): string => `+${formatCount(gain)}\u00a0%`;

export function bareText({ status, lives, wave }: Ending): string {
  const ending = status === 'won' ? `victoire avec ${lives} vie${lives > 1 ? 's' : ''}` : `défaite à la vague ${wave}`;
  return `Le même combat sans tes âmes\u00a0: ${ending}.`;
}

function createRow(effort: Effort, most: number): HTMLLIElement {
  const row = create('li', 'effort');
  const portrait = create('img');
  Object.assign(portrait, { alt: '', src: portraitOf(effort.dragon), draggable: false });
  const badge = create('i', 'soul-badge');
  showSoul(badge, effort.soul);
  const facts = create('span');
  const bar = create('i', 'effort-bar');
  bar.style.setProperty('--share', String(most > 0 ? effort.damage / most : 0));
  facts.append(create('b', '', dragons[effort.dragon].name), create('small', '', `${formatCount(effort.damage)}\u00a0dégâts`), bar);
  row.append(portrait, badge, facts, create('strong', '', giftText(effort)));
  return row;
}

const pause = (): Promise<void> => new Promise((resolve) => window.setTimeout(resolve));

export class DrillReport {
  private shown: Battle | null = null;

  hide(): void {
    this.shown = null;
    element('report').hidden = true;
  }

  async show(battle: Battle, seed: number, recording: Recording): Promise<void> {
    this.shown = battle;
    const efforts = effortsOf(battle);
    const isBare = efforts.every(({ soul }) => !soul);
    const rows = efforts.map((effort) => createRow(effort, efforts[0]!.damage));
    element('report-efforts').replaceChildren(...rows);
    element('report-bare').hidden = isBare;
    element('report-note').hidden = isBare;
    element('report').hidden = efforts.length === 0;
    if (isBare) return;
    setText(element('report-bare'), bareText(replay(battle.level, seed, battle.ranks, recording, battle.fusions)));
    for (const [i, { dragon, soul, damage }] of efforts.entries()) {
      if (!soul || !hurtsMore(soul) || damage === 0) continue;
      await pause();
      if (this.shown !== battle) return;
      setText(rows[i]!.querySelector('strong')!, gainText(measureGain(battle, seed, recording, { dragon, soul })));
    }
  }
}
