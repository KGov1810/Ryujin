import { aimOf, definitionOf, enemies, enemyPosition, footingOf, isDiving, isHalted, isSheltered, livingEnemies, nextWisp, paceOf, routeLength, ruleOf, toPlane } from '@ryujin/sim';
import type { Battle, Candidate, DragonId, Fighter, PlacedDragon, Point } from '@ryujin/sim';
import * as THREE from 'three';

export type Gesture = 'slam' | 'spit' | 'flap' | 'claw' | 'whip' | 'hold';

export interface Style {
  gesture: Gesture;
  wings?: true;
  heads?: number;
}

export const styles: Readonly<Record<DragonId, Style>> = {
  okibi: { gesture: 'spit', wings: true },
  shizuku: { gesture: 'whip' },
  hibana: { gesture: 'spit', wings: true },
  ishigaki: { gesture: 'slam' },
  wakaba: { gesture: 'spit', wings: true },
  hayate: { gesture: 'flap', wings: true },
  tsubame: { gesture: 'flap', wings: true },
  tsurara: { gesture: 'spit', wings: true },
  dokunuma: { gesture: 'spit', wings: true },
  kurogane: { gesture: 'slam', wings: true },
  tsukikage: { gesture: 'flap', wings: true },
  sango: { gesture: 'whip' },
  sabi: { gesture: 'claw' },
  hotaru: { gesture: 'spit', wings: true },
  kazan: { gesture: 'spit', wings: true },
  inazuma: { gesture: 'flap', wings: true },
  shikkoku: { gesture: 'claw', wings: true },
  kodama: { gesture: 'spit' },
  kitsunebi: { gesture: 'whip' },
  tatsuko: { gesture: 'whip' },
  ibuki: { gesture: 'spit' },
  suigin: { gesture: 'spit', heads: 3 },
  ryusei: { gesture: 'whip' },
  gaikotsu: { gesture: 'spit', wings: true },
  kagami: { gesture: 'spit', wings: true },
  nichirin: { gesture: 'hold', wings: true },
  kurayami: { gesture: 'flap', wings: true },
  enishi: { gesture: 'whip' },
  kinoko: { gesture: 'spit' },
  kiba: { gesture: 'claw' },
  kumo: { gesture: 'spit' },
  renge: { gesture: 'whip', wings: true },
  mogura: { gesture: 'spit' },
  taiko: { gesture: 'slam' },
  mamori: { gesture: 'spit' },
  goshiki: { gesture: 'spit' },
  iai: { gesture: 'claw' },
  kogane: { gesture: 'spit' },
  toki: { gesture: 'whip' },
  suzaku: { gesture: 'flap', wings: true },
};

export const WINDUP = 0.16;
export const RELEASE = 0.07;
export const SETTLE = 0.35;
const CANCEL = 0.2;
const SHORTEST_WINDUP = 0.05;
const HEAD_LAG = 0.08;
const HOLD = 0.4;
const HOLD_RATE = 18;

type Phase = 'rest' | 'recoil' | 'cancel' | 'release' | 'settle';

const smooth = (share: number): number => share * share * (3 - 2 * share);

const curves: Readonly<Record<Phase, (share: number, from: number) => number>> = {
  rest: () => 0,
  recoil: (share, from) => from + (-1 - from) * smooth(share),
  cancel: (share, from) => from * (1 - smooth(share)),
  release: (share, from) => 1 + (from - 1) * (1 - share) ** 2,
  settle: (share) => (1 - smooth(share)) * Math.cos(Math.PI * share),
};

export class Strike {
  value = 0;
  private phase: Phase = 'rest';
  private from = 0;
  private age = 0;
  private span = 1;
  private wait = 0;
  private readonly lag: number;

  constructor(lag = 0) {
    this.lag = lag;
  }

  get isAtRest(): boolean {
    return this.phase === 'rest' && this.wait <= 0;
  }

  get isFiring(): boolean {
    return this.phase === 'release';
  }

  aim(delay: number | null): void {
    if (this.wait > 0 || this.phase === 'release') return;
    if (delay === null) {
      if (this.phase === 'recoil') this.begin('cancel', CANCEL);
    } else if (this.phase !== 'recoil') this.begin('recoil', Math.max(delay, SHORTEST_WINDUP));
  }

  fire(): void {
    if (this.lag > 0) this.wait = this.lag;
    else this.begin('release', RELEASE);
  }

  advance(elapsed: number): void {
    this.age += elapsed;
    if (this.wait > 0) {
      this.wait -= elapsed;
      if (this.wait <= 0) this.begin('release', RELEASE, -this.wait);
    }
    if (this.phase === 'release' && this.age >= RELEASE) this.begin('settle', SETTLE, this.age - RELEASE);
    if ((this.phase === 'settle' || this.phase === 'cancel') && this.age >= this.span) this.begin('rest', 1);
    this.value = curves[this.phase](Math.min(1, this.age / this.span), this.from);
  }

  private begin(phase: Phase, span: number, age = 0): void {
    this.phase = phase;
    this.from = this.value;
    this.span = span;
    this.age = age;
  }
}

export class Spring {
  value = 0;
  private speed = 0;

  follow(away: number, rate: number, elapsed: number): void {
    const push = (this.speed - rate * away) * elapsed;
    const fade = Math.exp(-rate * elapsed);
    this.value += away + (push - away) * fade;
    this.speed = (this.speed - rate * push) * fade;
  }
}

export class Hold {
  private readonly spring = new Spring();
  private left = 0;

  get value(): number {
    return this.spring.value;
  }

  get isAtRest(): boolean {
    return this.left <= 0 && Math.abs(this.value) < 0.001;
  }

  get isFiring(): boolean {
    return this.left === HOLD;
  }

  aim(delay: number | null): void {
    if (delay !== null) this.left = HOLD;
  }

  fire(): void {
    this.left = HOLD;
  }

  advance(elapsed: number): void {
    this.spring.follow((this.left > 0 ? 1 : 0) - this.value, HOLD_RATE, elapsed);
    this.left -= elapsed;
  }
}

export type Strikes = readonly [Strike | Hold, ...(Strike | Hold)[]];

export function strikeOf({ gesture, heads = 1 }: Style): Strikes {
  if (gesture === 'hold') return [new Hold()];
  return [new Strike(), ...Array.from({ length: heads - 1 }, (_, i) => new Strike((i + 1) * HEAD_LAG))];
}

const calmPose = { lean: 0, rear: 0, swing: 0, tail: 0, neck: 0, head: 0, reach: 0, raise: 0, sweep: 0, lunge: 0, lift: 0, pitch: 0, roll: 0, squash: 0 };

export type Pose = typeof calmPose;

const gestures: Readonly<Record<Gesture, { recoil: Partial<Pose>; release: Partial<Pose> }>> = {
  slam: {
    recoil: { rear: -0.7, neck: -0.25, head: 0.25, lunge: -0.15 },
    release: { rear: 0.03, neck: 0.15, squash: 0.22, tail: 0.3, lunge: 0.2 },
  },
  spit: {
    recoil: { neck: -0.6, head: 0.35, reach: -0.1, lean: -0.15, lunge: -0.18, raise: 0.25, sweep: -0.12, swing: 0.2 },
    release: { neck: 0.4, head: -0.25, reach: 0.14, lean: 0.14, lunge: 0.36, raise: -0.2, sweep: 0.12, swing: -0.25, tail: 0.2 },
  },
  flap: {
    recoil: { raise: 0.7, sweep: -0.3, neck: -0.3, head: 0.2, lean: -0.2, lift: 0.2, lunge: -0.15 },
    release: { raise: -0.75, sweep: 0.5, neck: 0.3, head: -0.2, reach: 0.12, lean: 0.25, lunge: 0.35, tail: 0.3 },
  },
  claw: {
    recoil: { squash: 0.26, lunge: -0.4, neck: -0.35, head: 0.3, raise: 0.5, sweep: -0.4, tail: 0.25, roll: 0.12 },
    release: { lunge: 1.1, lift: 0.4, rear: -0.2, neck: 0.25, reach: 0.15, raise: -0.35, sweep: 0.3, tail: 0.3, swing: 0.3, roll: -0.25 },
  },
  whip: {
    recoil: { lean: -0.5, neck: 0.2, reach: -0.12, lunge: -0.3, swing: 0.3 },
    release: { lean: 0.4, neck: 0.35, head: -0.45, reach: 0.18, lunge: 0.25, swing: -0.3 },
  },
  hold: {
    recoil: {},
    release: { lean: 0.1, neck: 0.2, head: -0.1, reach: 0.12, raise: 0.25, sweep: 0.12, lunge: 0.2 },
  },
};

const fury: Partial<Pose> = { pitch: -0.2, rear: -0.3, lift: 1.1, neck: -0.3, head: 0.25, raise: 0.4, sweep: -0.15, tail: 0.25 };

const parts = Object.keys(calmPose) as (keyof Pose)[];

export function poseOf(gesture: Gesture, value: number, rage = 0): Pose {
  const { recoil, release } = gestures[gesture];
  const [stance, share] = value < 0 ? [recoil, -value] : [release, value];
  return Object.fromEntries(parts.map((part) => [part, (stance[part] ?? 0) * share + (fury[part] ?? 0) * rage])) as Pose;
}

export interface Shape {
  mouth: THREE.Vector3;
  span: number;
  tail: number;
  wings: number;
}

export interface Bends {
  uMouth: { value: THREE.Vector3 };
  uFrame: { value: THREE.Vector3 };
  uTrunk: { value: THREE.Vector4 };
  uNecks: { value: THREE.Vector3 };
  uLimbs: { value: THREE.Vector4 };
}

export type Necks = readonly [middle: number, left: number, right: number];

export function bendsOf({ mouth, span, tail, wings }: Shape): Bends {
  return { uMouth: { value: mouth }, uFrame: { value: new THREE.Vector3(span, tail, wings) }, uTrunk: { value: new THREE.Vector4() }, uNecks: { value: new THREE.Vector3() }, uLimbs: { value: new THREE.Vector4() } };
}

export function setBends({ uTrunk, uNecks, uLimbs }: Bends, { lean, rear, swing, tail, head, reach, raise, sweep }: Pose, necks: Necks): void {
  uTrunk.value.set(lean, rear, swing, tail);
  uNecks.value.set(...necks);
  uLimbs.value.set(head, reach, raise, sweep);
}

const bending = `
  uniform vec3 uMouth;
  uniform vec3 uFrame;
  uniform vec4 uTrunk;
  uniform vec3 uNecks;
  uniform vec4 uLimbs;
  void turn(inout vec2 place, inout vec2 way, vec2 pivot, float angle) {
    mat2 spin = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
    place = pivot + spin * (place - pivot);
    way = spin * way;
  }
  void bend(inout vec3 place, inout vec3 way) {
    float side = place.x < 0.0 ? -1.0 : 1.0;
    float wide = abs(place.x);
    float high = place.y / uMouth.y;
    float ahead = place.z / uMouth.z;
    vec2 shoulder = vec2(0.14 * uFrame.x, 0.6 * uMouth.y);
    vec2 arm = vec2(wide, place.y) - shoulder;
    float stretch = length(arm);
    float back = max(0.0, -place.z / uFrame.y);
    float wing = uFrame.z * smoothstep(0.0, 0.3 * uFrame.x, stretch) * smoothstep(0.04, 0.3, arm.x / max(stretch, 0.001));
    wing *= smoothstep(0.35, 0.6, high - 0.6 * max(0.0, back - 0.5));
    wing *= 1.0 - smoothstep(0.15, 0.4, ahead) * (1.0 - smoothstep(0.34, 0.6, wide / uFrame.x));
    wing *= 1.0 - smoothstep(1.2, 1.45, high) * (1.0 - smoothstep(0.3, 0.45, wide / uFrame.x));
    vec2 nape = vec2(0.5, 0.25) * uMouth.yz;
    vec2 spine = uMouth.yz - nape;
    float along = dot(place.yz - nape, spine) / dot(spine, spine);
    float neck = smoothstep(0.0, 0.6, along) * smoothstep(0.2, 0.5, high) * (1.0 - wing);
    float skull = smoothstep(0.4, 0.75, along) * (1.0 - wing);
    float tail = smoothstep(0.2, 1.0, back) * (1.0 - smoothstep(0.5, 1.2, high)) * (1.0 - wing);
    float bow = mix(uNecks.x, place.x < 0.0 ? uNecks.y : uNecks.z, smoothstep(0.15, 0.4, wide / uFrame.x));
    float upright = smoothstep(0.1, 0.8, high) * (1.0 - 0.6 * tail);
    float front = smoothstep(-0.35, 0.35, ahead);
    turn(place.yz, way.yz, nape + 0.6 * spine, uLimbs.x * skull);
    place.yz += spine * uLimbs.y * neck;
    turn(place.yz, way.yz, nape, bow * neck);
    turn(place.xy, way.xy, vec2(side, 1.0) * shoulder, side * uLimbs.z * wing);
    turn(place.xz, way.xz, vec2(side * shoulder.x, 0.0), side * uLimbs.w * wing);
    turn(place.zy, way.zy, vec2(-0.2 * uFrame.y, 0.3 * uMouth.y), -uTrunk.w * tail);
    turn(place.xz, way.xz, vec2(0.0, -0.2 * uFrame.y), uTrunk.z * tail);
    turn(place.yz, way.yz, vec2(0.15 * uMouth.y, 0.0), uTrunk.x * upright);
    turn(place.yz, way.yz, vec2(0.3, -0.3) * uMouth.yz, uTrunk.y * front);
  }
`;

export function addBends(shader: { uniforms: object; vertexShader: string }, bends: Bends): void {
  Object.assign(shader.uniforms, bends);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${bending}`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 unbent = position;\nbend(unbent, objectNormal);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 unturned = vec3(0.0);\nbend(transformed, unturned);');
}

const { smoothstep } = THREE.MathUtils;

function turned(across: number, up: number, [x, y]: readonly [number, number], angle: number): [number, number] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x + (across - x) * cos - (up - y) * sin, y + (across - x) * sin + (up - y) * cos];
}

export function bend(place: THREE.Vector3, { mouth, span, tail: length, wings }: Shape, pose: Pose, necks: Necks): THREE.Vector3 {
  const side = place.x < 0 ? -1 : 1;
  const wide = Math.abs(place.x);
  const high = place.y / mouth.y;
  const ahead = place.z / mouth.z;
  const shoulder = { x: 0.14 * span, y: 0.6 * mouth.y };
  const stretch = Math.hypot(wide - shoulder.x, place.y - shoulder.y);
  const back = Math.max(0, -place.z / length);
  const root = smoothstep(stretch, 0, 0.3 * span) * smoothstep((wide - shoulder.x) / Math.max(stretch, 0.001), 0.04, 0.3);
  const above = smoothstep(high - 0.6 * Math.max(0, back - 0.5), 0.35, 0.6);
  const horns = smoothstep(ahead, 0.15, 0.4) * (1 - smoothstep(wide / span, 0.34, 0.6));
  const crown = smoothstep(high, 1.2, 1.45) * (1 - smoothstep(wide / span, 0.3, 0.45));
  const wing = wings * root * above * (1 - horns) * (1 - crown);
  const nape = { y: 0.5 * mouth.y, z: 0.25 * mouth.z };
  const spine = { y: mouth.y - nape.y, z: mouth.z - nape.z };
  const along = ((place.y - nape.y) * spine.y + (place.z - nape.z) * spine.z) / (spine.y ** 2 + spine.z ** 2);
  const neck = smoothstep(along, 0, 0.6) * smoothstep(high, 0.2, 0.5) * (1 - wing);
  const skull = smoothstep(along, 0.4, 0.75) * (1 - wing);
  const tail = smoothstep(back, 0.2, 1) * (1 - smoothstep(high, 0.5, 1.2)) * (1 - wing);
  const bow = THREE.MathUtils.lerp(necks[0], place.x < 0 ? necks[1] : necks[2], smoothstep(wide / span, 0.15, 0.4));
  const upright = smoothstep(high, 0.1, 0.8) * (1 - 0.6 * tail);
  const front = smoothstep(ahead, -0.35, 0.35);
  let { x, y, z } = place;
  [y, z] = turned(y, z, [nape.y + 0.6 * spine.y, nape.z + 0.6 * spine.z], pose.head * skull);
  y += spine.y * pose.reach * neck;
  z += spine.z * pose.reach * neck;
  [y, z] = turned(y, z, [nape.y, nape.z], bow * neck);
  [x, y] = turned(x, y, [side * shoulder.x, shoulder.y], side * pose.raise * wing);
  [x, z] = turned(x, z, [side * shoulder.x, 0], side * pose.sweep * wing);
  [z, y] = turned(z, y, [-0.2 * length, 0.3 * mouth.y], -pose.tail * tail);
  [x, z] = turned(x, z, [0, -0.2 * length], pose.swing * tail);
  [y, z] = turned(y, z, [0.15 * mouth.y, 0], pose.lean * upright);
  [y, z] = turned(y, z, [0.3 * mouth.y, -0.3 * mouth.z], pose.rear * front);
  return place.set(x, y, z);
}

export interface Shot {
  tick: number;
  at: Point;
}

function whereabouts(battle: Battle, ticks: number): Candidate[] {
  const { speed: pace } = ruleOf(battle.level.rule);
  return livingEnemies(battle).flatMap(({ enemy }) => {
    if (isDiving(enemy, battle.tick + ticks)) return [];
    const { kind, route, progress, heldBy, stunTicks, slowTicks, slowPercent, barred } = enemy;
    const speed = Math.trunc((enemies[kind].speed * pace * footingOf(battle.level, progress, route)) / 10_000);
    const halted = Math.max(stunTicks, barred);
    const steps = heldBy ? 0 : Math.max(0, ticks - halted);
    const slowed = Math.min(steps, Math.max(0, slowTicks - halted));
    const ahead = progress + speed * (steps - slowed) + Math.trunc((speed * (100 - slowPercent)) / 100) * slowed;
    const remaining = routeLength(battle.level, route) - ahead;
    return remaining > 0 ? [{ enemy, at: enemyPosition(battle.level, ahead, route), remaining }] : [];
  });
}

function targetOf(battle: Battle, placed: PlacedDragon, candidates: Candidate[]): Point | undefined {
  const { wisps } = definitionOf(battle, placed.id);
  if (wisps && !wisps.every) {
    const next = nextWisp(battle, placed);
    return next ? toPlane(next) : undefined;
  }
  const aim = aimOf(battle, placed, candidates);
  const kept = aim?.dragon.beam && aimOf(battle, placed, candidates.filter(({ enemy }) => enemy.id === placed.focus));
  return (kept || aim)?.targets[0]?.at;
}

export function shotsAhead(battle: Battle, horizon: number): Map<Fighter, Shot> {
  const shots = new Map<Fighter, Shot>();
  if (battle.status !== 'running' || battle.enemies.length === 0) return shots;
  const known: Candidate[][] = [];
  for (const placed of battle.dragons) {
    if (placed.held > 0) continue;
    for (let ticks = Math.ceil(placed.cooldown / paceOf(battle, placed)) + 1; ticks <= horizon; ticks++) {
      if (isHalted(battle.level, placed.hex, battle.tick + ticks) && !isSheltered(battle, placed)) continue;
      const at = targetOf(battle, placed, (known[ticks] ??= whereabouts(battle, ticks)));
      if (!at) continue;
      shots.set(placed.id, { tick: battle.tick + ticks, at });
      break;
    }
  }
  return shots;
}
