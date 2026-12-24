import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { CHEST, footOf, splinter } from './ground.ts';
import type { Spell } from './spell.ts';

const ICE_TONES = ['#ffffff', '#d6f2ff', '#9cc4ff'];
const SNOW = '#f4fbff';
const BLOCK_TINT = '#e4f4ff';

const LANCE = 2;
const FLIGHT = 0.16;
const STEPS = 4;
const STUN = 0.95;
const FROZEN = 20;
const ROAD = -0.12;

const RISE = 0.25;
const GROW = 0.55;
const MELT = 0.35;
const HOLD = 1.65;
const MELT_ORDER = [0, 3, 1, 5, 2, 4];
const SIZE = 0.95;
const DRAWN = 4.83;
const REACH = [0.94, 0.8, 1, 0.87, 0.96, 0.82];
const KNOTS = [0.06, 0.24, 0.44, 0.68, 1];
const TWIGS = [{ knot: 2, length: 0.31 }, { knot: 3, length: 0.23 }];
const SPIKES = [0.3, 0.42, 0.54, 0.66, 0.77, 0.87];
const CLEARANCE = 0.4;
const LEAN = 0.48;
const FLAKES = 60;

const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function spike(effects: Effects, foot: THREE.Vector3, angle: number, height: number, width: number, span: number): void {
  effects.crystals.sprout('ice', foot, foot.clone().add(around(angle, height * 0.45, height)), width, span);
}

function crown(effects: Effects, foot: THREE.Vector3, count: number, away: number, height: number, span: number): void {
  for (let i = 0; i < count; i++) {
    const angle = ((i + Math.random() * 0.5) / count) * FULL_TURN;
    spike(effects, foot.clone().add(around(angle, away, 0)), angle, height * between(0.6, 1.1), between(0.11, 0.16), span);
  }
}

function slab(effects: Effects, middle: THREE.Vector3, angle: number, length: number, width: number, style: { span: number; grow: number; fade: number }): void {
  const half = around(angle, length / 2, 0);
  effects.streams.run('frost', [middle.clone().sub(half), middle.clone().add(half)], { ...style, width, ragged: 0.8 });
}

function patch(effects: Effects, middle: THREE.Vector3, across: number, span: number, grow: number, fade: number): void {
  const start = between(0, FULL_TURN);
  for (let i = 0; i < 3; i++) slab(effects, middle, start + (i / 3) * FULL_TURN + spread(0.2), across * between(0.85, 1.1), across * 0.55, { span, grow, fade });
}

function freeze(effects: Effects, at: THREE.Vector3, span: number): void {
  const foot = at.clone().setY(Math.max(ROAD, at.y - CHEST));
  const size = new THREE.Vector3(between(1.25, 1.4), between(1.6, 1.8), between(1.1, 1.25));
  effects.pieces.show('icecube', foot, { size, span, turn: between(0, FULL_TURN), tint: BLOCK_TINT, rise: 0.12, fall: 0.04 });
  effects.later(span - 0.06, () => splinter(effects, at, 6, ICE_TONES, 0.13));
}

function lance(effects: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  const aim = to.clone().sub(from).normalize();
  const shaft = (tip: THREE.Vector3, length: number, span: number): void => {
    const tail = tip.clone().addScaledVector(aim, -length);
    effects.crystals.link('ice', tail, tip, 0.34, span);
    effects.ribbons.beam('ice', tail, tip, 0.5, span);
  };
  const fly = (step: number): void => {
    const tip = from.clone().lerp(to, (step + 1) / STEPS).addScaledVector(aim, 0.4);
    shaft(tip, Math.min(LANCE, from.distanceTo(tip)), FLIGHT / STEPS + 0.02);
    effects.sparks.emit({ look: 'smoke', at: tip.clone().addScaledVector(aim, -1), color: SNOW, size: 0.3, span: 0.3 });
  };
  fly(0);
  for (let step = 1; step < STEPS; step++) effects.later((FLIGHT * step) / STEPS, () => fly(step));
  effects.later(FLIGHT, () => shaft(to.clone().addScaledVector(aim, 0.1), LANCE * 0.7, 0.55));
}

function branch(center: THREE.Vector3, angle: number, length: number): THREE.Vector3[] {
  const side = around(angle + FULL_TURN / 4, 1, 0);
  return KNOTS.map((share, i) => center.clone().add(around(angle, length * share, 0)).addScaledVector(side, i > 0 && i < KNOTS.length - 1 ? spread(0.14) : 0));
}

function snowflake(effects: Effects, center: THREE.Vector3, radius: number, enemies: readonly THREE.Vector3[]): void {
  const scale = (radius * SIZE) / DRAWN;
  REACH.forEach((share, i) => {
    const angle = FULL_TURN / 4 + (i * FULL_TURN) / 6 + spread(0.05);
    const length = radius * SIZE * share;
    const path = branch(center, angle, length);
    const span = HOLD + 0.085 * MELT_ORDER[i]!;
    effects.streams.run('frost', path, { width: 1.4 * scale, tip: 0.15, span, grow: GROW, fade: MELT, ragged: 0.5 });
    for (const { knot, length: part } of TWIGS) {
      const wait = GROW * KNOTS[knot]!;
      effects.later(wait, () => {
        for (const side of [-1, 1]) {
          const end = path[knot]!.clone().add(around(angle + (side * FULL_TURN) / 6 + spread(0.08), length * part * between(0.8, 1.15), 0));
          effects.streams.run('frost', [path[knot]!, end], { width: 0.68 * scale, tip: 0.08, span: span - wait - 0.1, grow: 0.22, fade: MELT * 0.6, ragged: 0.5 });
        }
      });
    }
    for (const along of SPIKES) {
      effects.later(GROW * along, () => {
        const foot = center.clone().add(around(angle, length * along, 0));
        if (enemies.some((enemy) => gap(enemy, foot) < CLEARANCE + LEAN * scale)) return;
        const height = (0.4 + along * 0.6) * scale;
        const life = span - GROW * along - between(0, 0.15);
        spike(effects, foot, angle, height * between(0.85, 1.15), (0.15 + along * 0.05) * scale, life);
        for (const side of [-1, 1]) spike(effects, foot.clone().add(around(angle + (side * FULL_TURN) / 4, 0.26 * scale, 0)), angle + side * 1.1, height * 0.55, 0.11 * scale, life);
      });
    }
    effects.several(3, (step) => effects.later(GROW * (0.4 + step * 0.6), () => effects.sparks.emit({ look: 'smoke', at: center.clone().add(around(angle, length * (0.4 + step * 0.6), 0.25)), velocity: around(angle, 0.8, 0.35), color: SNOW, size: between(0.4, 0.6), span: 0.6 })));
  });
}

export const tsurara: Spell = {
  attack: (effects, { from, points: [to], special }) => {
    const foot = footOf(to);
    lance(effects, from, to);
    effects.later(FLIGHT, () => {
      patch(effects, foot, special ? 2.3 : 1.8, special ? STUN : 0.75, 0.1, 0.3);
      crown(effects, foot, special ? 11 : 7, special ? 1.05 : 0.8, special ? 0.85 : 0.55, special ? STUN : 0.7);
      splinter(effects, to, special ? 18 : 8, ICE_TONES, 0.09);
      if (!special) return;
      freeze(effects, to, STUN);
      effects.several(8, (share) => effects.sparks.emit({ look: 'smoke', at: foot.clone().add(around(share * FULL_TURN, 0.5, 0.3)), velocity: around(share * FULL_TURN, 1.6, 0.3), color: SNOW, size: 0.45, span: 0.6 }));
    });
  },
  power: (effects, { center, radius, points }) => {
    effects.several(10, (share) => effects.sparks.emit({ look: 'smoke', at: center.clone().add(around(share * FULL_TURN, 1.6, 0.5)), velocity: around(share * FULL_TURN, -3, 1.2), color: SNOW, size: 0.5, span: 0.4 }));
    effects.later(RISE, () => snowflake(effects, center, radius, points));
    points.slice(0, FROZEN).forEach((point, i) => {
      const wait = RISE + Math.min(1, gap(point, center) / radius) * GROW * 0.8;
      effects.later(wait, () => freeze(effects, point, 2 - wait + 0.008 * i));
    });
    effects.several(FLAKES, (share) => effects.later(RISE + 0.15 + share * 1.1, () => {
      const angle = between(0, FULL_TURN);
      const at = center.clone().add(around(angle, radius * SIZE * Math.sqrt(between(0.05, 0.75)), between(0.4, 1.8)));
      effects.sparks.emit({ look: 'shard', at, velocity: around(angle + 1.2, between(1.2, 2.4), -0.5), color: pick([SNOW, ...ICE_TONES]), size: between(0.07, 0.12), span: between(0.5, 0.8) });
    }));
  },
};
