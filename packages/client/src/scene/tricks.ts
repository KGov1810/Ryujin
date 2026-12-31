import type { BattleEvent } from '@ryujin/sim';
import * as THREE from 'three';
import { around, between, FULL_TURN, spread } from './casts/chance.ts';
import { above, footOf, MANY, QUARTER } from './casts/ground.ts';
import { burstSpores } from './casts/kinoko.ts';
import { closeWeb } from './casts/kumo.ts';
import { openGround } from './casts/mogura.ts';
import { blaze, plumes, wings } from './casts/suzaku.ts';
import { dial, hand, motes } from './casts/toki.ts';
import type { Effects } from './effects.ts';

type ImpactKind = Extract<BattleEvent, { type: 'impact' }>['kind'];

export const impacts: Readonly<Partial<Record<ImpactKind, (effects: Effects, at: THREE.Vector3) => void>>> = { spore: burstSpores, snare: closeWeb };

const EARTH = '#8a6238';
const DIGGING = 0.16;

const TICK = 0.06;
const TICKS = 5;
const TRAIL = 0.5;
const STRANDS = [[0, 0.12], [3, 0.07]] as const;

const WARM = '#ffb648';
const RELIT = [0, 0.45, 0.9, 1.35] as const;

export function swallow(effects: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  openGround(effects, from, 1.35, 1.3);
  effects.several(8, (share) => effects.sparks.emit({ look: 'dust', at: footOf(from).add(around(share * FULL_TURN, 1.2, 0.5)), velocity: around(share * FULL_TURN, -1.6, -0.5), color: EARTH, size: between(0.6, 0.85), span: 0.5 }));
  effects.later(DIGGING, () => openGround(effects, to, 1, 1.2));
}

export function rewind(effects: Effects, center: THREE.Vector3, from: readonly THREE.Vector3[], to: readonly THREE.Vector3[]): void {
  effects.rings.burst('azure', footOf(center), 3, 0.7);
  dial(effects, center, { radius: 2.2, hours: 12, width: 0.08, span: 0.9 });
  for (let turn = 0; turn < TICKS; turn++) effects.later(turn * TICK, () => hand(effects, center, -turn * (QUARTER / 1.5) - QUARTER, 1.8, 0.16, turn === TICKS - 1 ? 0.5 : TICK * 1.8));
  const isFull = from.length <= MANY;
  from.forEach((start, i) => {
    const end = to[i]!;
    for (const [turn, width] of STRANDS.slice(0, isFull ? 2 : 1)) effects.ribbons.trail('lightning', above(start, 0.5), above(end, 0.5), width, turn + spread(0.4), TRAIL);
    motes(effects, above(start, 0.5), isFull ? 4 : 2, 1.4);
    effects.later(TRAIL * 0.6, () => motes(effects, above(end, 0.5), isFull ? 5 : 2, 1.8));
  });
}

export function relight(effects: Effects, shrine: THREE.Vector3): void {
  effects.rings.burst('gold', shrine, 3.6, 1.1, shrine.y);
  effects.sparks.emit({ look: 'sun', at: above(shrine, 1.1), color: WARM, size: 4, span: 1.9 });
  wings(effects, above(shrine, 0.6), 2.8, 1.5);
  RELIT.forEach((wait) => effects.later(wait, () => {
    blaze(effects, above(shrine, 0.1), 10, 1.5, 1.7);
    plumes(effects, above(shrine, 0.7), 10, 2, 3, 0.3);
  }));
}
