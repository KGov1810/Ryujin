import { breedOf, dragons, FUSION_DAMAGE, HEALTH_UNIT, isPatron, MAX_TICKS, rehearse, replay, souls, TICKS_PER_SECOND, witnessOf } from '@ryujin/sim';
import type { Battle, DragonId, Recording, SoulId, Souls, Witness } from '@ryujin/sim';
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
  const efforts = stats.placed.map(breedOf).map((dragon) => ({ dragon, soul: worn[dragon], damage: Math.round(dealtBy(battle, dragon) / HEALTH_UNIT), energy: stats.spared[dragon] ?? 0 }));
  return efforts.toSorted((a, b) => b.damage - a.damage);
}

export function sureGain(soul: SoulId, fusions: number): number {
  const { damage = 0, fusions: extra = 0 } = souls[soul];
  const fused = (100 + (fusions + extra) * FUSION_DAMAGE) / (100 + fusions * FUSION_DAMAGE);
  return Math.round(fused * (100 + damage) - 100);
}

const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

export async function measureGain(battle: Battle, seed: number, recording: Recording, { dragon, soul }: { dragon: DragonId; soul: SoulId }, witness?: Witness, isShown = (): boolean => true): Promise<number> {
  const { souls: worn, fusions } = battle;
  const { doubling, repeating, pace = 0, range = 0 } = souls[soul];
  const tries = Array.from({ length: doubling || repeating ? LUCKY_TRIES : 1 }, (_, i) => seed + i);
  const dealtWith = async (kept: Souls): Promise<number> => {
    let dealt = 0;
    for (const luck of tries) {
      await pause();
      if (!isShown()) break;
      dealt += dealtBy(rehearse(battle, seed, recording, kept, luck, witness), dragon);
    }
    return dealt;
  };
  const usual = await dealtWith(withSoul(worn, [dragon], null));
  const measured = usual > 0 ? Math.round((100 * (await dealtWith(worn))) / usual - 100) : 0;
  return pace < 0 || range < 0 ? measured : Math.max(measured, sureGain(soul, fusions[dragon] ?? 0));
}

export const hurtsMore = (soul: SoulId): boolean => {
  const { learning, slow, discount, gleaning, refresh } = souls[soul];
  return !learning && !slow && !discount && !gleaning && !refresh && !isPatron(souls[soul]);
};

export function giftText({ soul, damage, energy }: Effort): string {
  if (!soul) return '';
  if (souls[soul].learning) return 'hors combat';
  if (souls[soul].slow) return 'ralentit';
  if (souls[soul].refresh) return 'recharge';
  if (isPatron(souls[soul])) return 'aide l’équipe';
  if (hurtsMore(soul)) return damage > 0 ? '…' : '';
  return `+${formatCount(energy)}\u00a0énergie`;
}

export const gainText = (gain: number): string => `${gain < 0 ? '−' : '+'}${formatCount(Math.abs(gain))}\u00a0%`;

export const countLives = (lives: number): string => `${lives} vie${lives > 1 ? 's' : ''}`;

export const describeLoss = ({ lives, wave }: Pick<Battle, 'lives' | 'wave'>): string =>
  lives > 0 ? `Le combat a atteint sa limite de ${MAX_TICKS / TICKS_PER_SECOND / 60} minutes, à la vague ${wave}.` : `Les chasseurs ont pris le sanctuaire à la vague ${wave}.`;

export function bareText({ status, lives, wave }: Ending): string {
  const ending = status === 'won' ? `victoire avec ${countLives(lives)}` : `défaite à la vague ${wave}`;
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

export class DrillReport {
  private shown: Battle | null = null;

  hide(): void {
    this.shown = null;
    element('report').hidden = true;
  }

  async show(battle: Battle, seed: number, recording: Recording): Promise<void> {
    this.shown = battle;
    const isShown = (): boolean => this.shown === battle && !element('result').hidden;
    let witness: Witness | undefined;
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
      if (!isShown()) return;
      witness ??= witnessOf(battle, seed, recording);
      const gain = await measureGain(battle, seed, recording, { dragon, soul }, witness, isShown);
      if (!isShown()) return;
      setText(rows[i]!.querySelector('strong')!, gainText(gain));
    }
  }
}
