import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { rampartsOf } from '../fortress.ts';
import { between, pick } from './chance.ts';
import { footOf, roadPath } from './ground.ts';
import type { Road, Spell } from './spell.ts';

const DUST = '#d8ccb4';
const STONES = ['#f2f6ff', '#a2a8b2', '#dfe5ee', '#8d949e'];
const KEYS = 8;
const FIRST_KEY = 1;
const KEY_STEP = 0.32;
const PITS = 4;
const KEY_WAIT = 0.028;
const KEY_SPAN = 0.8;
const ON_ROAD = 1;
const TREMOR = 0.5;

const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function armsOf(road: Road, center: THREE.Vector3, reach: number): THREE.Vector3[][] {
  return roadPath(road, center, reach).flatMap((run) => {
    const here = run.findIndex((at) => gap(at, center) < ON_ROAD);
    return here < 0 ? [] : [run.slice(0, here + 1).reverse(), run.slice(here)].filter((arm) => arm.length > 1);
  });
}

function straight(center: THREE.Vector3, target: THREE.Vector3, reach: number): THREE.Vector3[] {
  const aim = target.clone().sub(center).setY(0);
  if (aim.length() < 0.01) aim.set(1, 0, 0);
  return [center, center.clone().addScaledVector(aim.normalize(), reach)];
}

function placeOn(arm: readonly THREE.Vector3[], away: number): { at: THREE.Vector3; ahead: THREE.Vector3 } {
  let left = away;
  for (let i = 1; ; i++) {
    const [from, to] = [arm[i - 1]!, arm[i]!];
    const length = gap(from, to);
    const ahead = to.clone().sub(from).setY(0).normalize();
    if (left <= length || i === arm.length - 1) return { at: from.clone().lerp(to, Math.min(1, left / length)).addScaledVector(ahead, Math.max(0, left - length)), ahead };
    left -= length;
  }
}

function playKeys(effects: Effects, arm: readonly THREE.Vector3[], pits: number): void {
  const last = FIRST_KEY + (KEYS - 1) * KEY_STEP;
  for (let i = 0; i < pits; i++) {
    const { at, ahead } = placeOn(arm, THREE.MathUtils.lerp(FIRST_KEY, last, (i + 0.5) / pits));
    effects.later((i / pits) * KEYS * KEY_WAIT, () => effects.rings.mark('gash', at, { radius: 0.85, span: 1.4 - (i / pits) * KEYS * KEY_WAIT, turn: Math.atan2(ahead.x, -ahead.z), ground: at.y }));
  }
  for (let i = 0; i < KEYS; i++) {
    const { at, ahead } = placeOn(arm, FIRST_KEY + i * KEY_STEP);
    const height = 0.85 + 0.12 * Math.sin(i * 2.4);
    const side = new THREE.Vector3(-ahead.z, 0, ahead.x).multiplyScalar(i % 2 ? 1 : -1);
    effects.later(i * KEY_WAIT, () => effects.pieces.show('column', at, { size: new THREE.Vector3(0.6, height, 2), span: KEY_SPAN, turn: Math.atan2(-ahead.z, ahead.x), tint: STONES[i % STONES.length]!, rise: 0.12, fall: 0.35, from: at.clone().setY(at.y - height) }));
    if (i % 2) effects.later(i * KEY_WAIT + 0.05, () => effects.several(2, () => effects.sparks.emit({ look: 'dust', at: at.clone().addScaledVector(side, 0.6).setY(at.y + 0.2), velocity: side.clone().multiplyScalar(between(0.8, 1.5)).setY(0.3), color: DUST, size: between(0.5, 0.8), span: between(0.45, 0.7) })));
  }
}

export const ishigaki: Spell = {
  attack: (effects, { center, radius, points, road }) => {
    const arms = armsOf(road, center, radius + 1.2);
    const nearest = (target: THREE.Vector3): THREE.Vector3[] => {
      const missOf = (arm: THREE.Vector3[]): number => gap(placeOn(arm, gap(target, center)).at, target);
      return arms.reduce((best, arm) => (missOf(arm) < missOf(best) ? arm : best), arms[0] ?? straight(center, target, radius));
    };
    const used = arms.length > 0 ? new Set(points.map(nearest)) : [nearest(points[0])];
    const played = [...used].slice(0, 2);
    for (const arm of played) playKeys(effects, arm, PITS / played.length);
  },
  power: (effects, { center, radius, road }) => {
    effects.quake(center, radius, TREMOR);
    const ramparts = rampartsOf(center, radius, roadPath(road, center, radius * 1.7));
    ramparts.forEach(({ out, face }, side) => {
      const next = ramparts[(side + 1) % 4]!;
      const before = ramparts[(side + 3) % 4]!;
      const spotOf = (share: number): THREE.Vector3 => {
        const along = THREE.MathUtils.lerp(-before.face, next.face, share);
        return footOf(center).add(new THREE.Vector3(out.x * (face + 0.3) + next.out.x * along, 0.15, out.y * (face + 0.3) + next.out.y * along));
      };
      const away = new THREE.Vector3(out.x, 0, out.y);
      const blow = (share: number, size: number): void => effects.sparks.emit({ look: 'dust', at: spotOf(share), velocity: away.clone().multiplyScalar(between(0.6, 1.4)).setY(0.25), color: DUST, size, span: between(0.6, 1) });
      effects.several(8, (share) => effects.later(between(0.02, 0.4), () => blow(share + between(0, 0.1), between(0.7, 1.1))));
      effects.several(6, (share) => effects.later(0.05 + share * 0.2, () => effects.crystals.toss(pick(['stone', 'rock']), spotOf(between(0.1, 0.9)), away.clone().multiplyScalar(between(-0.6, 1.4)).setY(between(2, 3.4)), between(0.08, 0.17), 0.9, 9)));
      effects.later(0.54 + side * 0.03, () => effects.dust(spotOf(1), 1, 5, DUST));
    });
  },
};
