import * as THREE from 'three';
import { rubble } from '../effects.ts';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import type { Spell } from './spell.ts';

const DUST = '#e6d3b0';
const TREMOR = 0.8;
const BOULDERS = 10;
const BOULDER_GRAVITY = 19;
const BOULDER_REST = 0.45;
const CLEARANCE = 0.8;
const APART = 1.5;
const TRIES = 24;

function graze(effects: Effects, center: THREE.Vector3, radius: number, count: number, size: number): void {
  effects.several(count, (share) => {
    const velocity = around((share + spread(0.02)) * FULL_TURN, radius * between(1.8, 2.6), between(0.5, 1.1));
    effects.sparks.emit({ look: 'shard', at: center.clone().setY(center.y + 0.25), velocity, color: pick(rubble.iron), size: size * between(0.8, 1.2), span: 0.38, gravity: 3 });
  });
}

function clearing(center: THREE.Vector3, radius: number, angle: number, enemies: readonly THREE.Vector3[], boulders: readonly THREE.Vector3[]): THREE.Vector3 {
  const nearest = (spot: THREE.Vector3, others: readonly THREE.Vector3[]): number => Math.min(...others.map(({ x, z }) => Math.hypot(spot.x - x, spot.z - z)));
  const gapOf = (spot: THREE.Vector3): number => Math.min(CLEARANCE, nearest(spot, enemies), (nearest(spot, boulders) * CLEARANCE) / APART);
  let best = center.clone().add(around(angle, radius * between(0.45, 0.9), 0));
  for (let i = 0; i < TRIES && gapOf(best) < CLEARANCE; i++) {
    const spot = center.clone().add(around(angle + spread(0.8), radius * between(0.35, 0.95), 0));
    if (gapOf(spot) > gapOf(best)) best = spot;
  }
  return best;
}

function boulder(effects: Effects, center: THREE.Vector3, end: THREE.Vector3): void {
  const flight = between(0.76, 1.08);
  const from = center.clone().lerp(end, 0.7);
  const velocity = end.clone().sub(from).divideScalar(flight).setY((BOULDER_GRAVITY * flight) / 2);
  const size = between(0.35, 0.6);
  effects.rings.mark('shade', end, { radius: size * 1.3, span: flight, ground: end.y });
  effects.crystals.toss(pick(['stone', 'stone', 'rock']), from, velocity, size, flight + BOULDER_REST, BOULDER_GRAVITY);
  effects.later(flight, () => {
    effects.rings.mark('crater', end, { radius: 0.9, span: 0.9, ground: end.y });
    effects.debris('stone', end, 4, 1.6, 0.1);
    effects.dust(end, 0.9, 5, DUST);
  });
}

export const kurogane: Spell = {
  attack: (effects, { center, radius }) => {
    effects.rings.mark('rupture', center, { radius, span: 0.75, ground: center.y });
    graze(effects, center, radius, 10, 0.12);
    effects.debris('stone', center, 9, radius * 0.9, 0.12);
    effects.debris('iron', center, 5, radius * 0.7, 0.1);
    effects.dust(center, radius * 0.7, 9, DUST);
  },
  power: (effects, { center, radius, points }) => {
    effects.quake(center, radius, TREMOR);
    effects.rings.mark('rupture', center, { radius, span: 1.9, ground: center.y });
    graze(effects, center, radius * 0.6, 16, 0.2);
    effects.debris('stone', center, 22, radius * 0.85, 0.17);
    effects.debris('iron', center, 8, radius * 0.6, 0.15);
    effects.dust(center, radius * 0.55, 16, DUST);
    effects.later(0.14, () => effects.dust(center, radius, 26, DUST));
    const start = between(0, FULL_TURN);
    const ends: THREE.Vector3[] = [];
    effects.several(BOULDERS, (share) => ends.push(clearing(center, radius, start + share * FULL_TURN, points, ends)));
    for (const end of ends) boulder(effects, center, end);
  },
};
