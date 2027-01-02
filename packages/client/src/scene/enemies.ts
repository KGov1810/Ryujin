import { beatOf, breedOf, CELL_LENGTH, enemies, enemyPosition, ruleOf, ticksUntilSkill } from '@ryujin/sim';
import type { Battle, BattleEvent, Enemy, EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { V, curvedCone, mesh, solid } from '../models/parts.ts';
import { apothecary, RAISED_HAND } from './apothecary.ts';
import { bake } from './bake.ts';
import { balloon } from './balloon.ts';
import { berserker } from './berserker.ts';
import { CAGE, cager } from './cager.ts';
import { Caps } from './caps.ts';
import { commodore } from './commodore.ts';
import { Defiance } from './defiance.ts';
import { diver, Dives, HELMET, SUNK } from './diver.ts';
import { Fireflies } from './fireflies.ts';
import { glider } from './glider.ts';
import { approach } from './ground.ts';
import { harpooner, MUZZLE } from './harpooner.ts';
import { Holds } from './holds.ts';
import type { HoldKind } from './holds.ts';
import { hunterMaterial, spanOf } from './hunters.ts';
import { huntsman } from './huntsman.ts';
import { joint, rigs } from './joints.ts';
import type { Point } from './joints.ts';
import { isFlyer } from './kinds.ts';
import type { Flyer, Walker } from './kinds.ts';
import { modelOf, readyModel } from './models.ts';
import type { HunterName } from './models.ts';
import { isCalm } from './motion.ts';
import { plated } from './plated.ts';
import { GULF, MAW } from './reactions.ts';
import type { Burrow, Reaction } from './reactions.ts';
import { Shells } from './shells.ts';
import { HAMMER, smith } from './smith.ts';
import { Threads } from './threads.ts';
import { toWorld } from './units.ts';

const CAPACITY = 200;
const GROUND = -0.12;
const ALTITUDE = 1.15;
const CELL_WIDTH = 1.732;
const AURA_HEIGHT = 0.06;
const SIZE = 1.2;
const LEAN = 0.45;
const BEHIND = 0.1;
const HOUND_LEAN = 0.18;
const GLIDE = 2500;
const kinds = Object.keys(enemies) as EnemyKind[];
const bosses: HunterName[] = ['huntsman', 'apothecary', 'harpooner', 'smith', 'commodore'];
const downloaded: HunterName[] = ['soldier', 'runner', 'swarm', 'bearer', 'healer', 'colossus', ...bosses];
const barHeights: Record<EnemyKind, number> = { soldier: 1.65, runner: 1.5, swarm: 1.05, glider: 1.5, bearer: 1.65, healer: 1.6, colossus: 2.9, huntsman: 3.6, cager: 2.05, apothecary: 3.4, diver: 1.65, harpooner: 3.4, plated: 1.65, smith: 3.4, balloon: 2.35, commodore: 3, berserker: 1.85 };
const cycles = Object.fromEntries(kinds.map((kind) => [kind, isFlyer(kind) ? GLIDE : (spanOf(kind) * SIZE * CELL_LENGTH) / CELL_WIDTH])) as Record<EnemyKind, number>;
const widths: Partial<Record<EnemyKind, number>> = { colossus: 1.9, huntsman: 2.3, cager: 1.35, apothecary: 2.3, harpooner: 2.3, smith: 2.3, balloon: 1.8, commodore: 4.2 };
export const girthOf = (kind: EnemyKind | undefined): number => (kind && widths[kind]) ?? 1;
const lengths: Partial<Record<EnemyKind, number>> = { commodore: 1.5 };
const origins: Partial<Record<EnemyKind, Point>> = { cager: CAGE.center, apothecary: RAISED_HAND, diver: HELMET, harpooner: MUZZLE, smith: HAMMER };

function box(size: [number, number, number], at: [number, number, number], color: string): THREE.Mesh {
  const part = mesh(new THREE.BoxGeometry(...size), solid(color));
  part.position.set(...at);
  return part;
}

function soldier(): THREE.Group {
  const g = new THREE.Group();
  const tunic = mesh(new THREE.CylinderGeometry(0.15, 0.25, 0.44, 7), solid('#8c2f3d'));
  tunic.position.y = 0.4;
  const head = mesh(new THREE.IcosahedronGeometry(0.16, 1), solid('#edc09a'));
  head.position.y = 0.76;
  const helmet = mesh(new THREE.ConeGeometry(0.2, 0.24, 7), solid('#aeb6c2'));
  helmet.position.y = 0.92;
  const shield = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 8), solid('#d9a35a'));
  shield.rotation.x = Math.PI / 2;
  shield.position.set(-0.16, 0.44, 0.2);
  const spear = mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.15, 5), solid('#6b4a34'));
  spear.position.set(0.24, 0.6, 0.08);
  const tip = curvedCone(V(0.24, 1.15, 0.08), V(0, 1, 0), V(0, 0, 0), 0.2, 0.05, '#dfe5ee', { rings: 2, segs: 4 });
  g.add(tunic, head, helmet, shield, spear, tip, box([0.1, 0.2, 0.12], [-0.09, 0.1, 0], '#3a2f38'), box([0.1, 0.2, 0.12], [0.09, 0.1, 0], '#3a2f38'));
  return g;
}

function runner(): THREE.Group {
  const g = new THREE.Group();
  const cloak = mesh(new THREE.ConeGeometry(0.23, 0.6, 6), solid('#d98a2b'));
  cloak.position.set(0, 0.46, 0);
  cloak.rotation.x = 0.35;
  const head = mesh(new THREE.IcosahedronGeometry(0.14, 1), solid('#edc09a'));
  head.position.set(0, 0.76, 0.16);
  const hood = mesh(new THREE.ConeGeometry(0.19, 0.32, 6), solid('#b86d1c'));
  hood.position.set(0, 0.86, 0.09);
  hood.rotation.x = -0.5;
  g.add(cloak, head, hood, box([0.05, 0.05, 0.34], [-0.2, 0.5, 0.26], '#dfe5ee'), box([0.05, 0.05, 0.34], [0.2, 0.5, 0.26], '#dfe5ee'), box([0.09, 0.22, 0.11], [-0.09, 0.11, -0.08], '#4a3324'), box([0.09, 0.22, 0.11], [0.09, 0.11, 0.12], '#4a3324'));
  return g;
}

function hound(): THREE.Group {
  const g = new THREE.Group();
  const coat = '#5a4d52';
  g.add(box([0.18, 0.2, 0.44], [0, 0.3, 0], coat), box([0.17, 0.17, 0.2], [0, 0.44, 0.28], '#6b5c61'), box([0.1, 0.09, 0.14], [0, 0.4, 0.43], '#3b3237'));
  [-0.06, 0.06].forEach((x) => {
    g.add(curvedCone(V(x, 0.51, 0.24), V(x * 2, 1, -0.2), V(0, 0, 0), 0.13, 0.04, '#3b3237', { rings: 2, segs: 4 }));
    [-0.16, 0.16].forEach((z) => g.add(box([0.06, 0.22, 0.07], [x, 0.11, z], '#3b3237')));
  });
  g.add(curvedCone(V(0, 0.38, -0.2), V(0, 0.6, -1), V(0, 0.3, 0), 0.26, 0.035, coat, { rings: 3, segs: 4 }), box([0.19, 0.06, 0.08], [0, 0.4, 0.17], '#a8323f'));
  return g;
}

function bearer(): THREE.Group {
  const g = new THREE.Group();
  const tunic = mesh(new THREE.CylinderGeometry(0.19, 0.29, 0.5, 7), solid('#3b4a63'));
  tunic.position.y = 0.42;
  const head = mesh(new THREE.IcosahedronGeometry(0.16, 1), solid('#edc09a'));
  head.position.y = 0.82;
  const helmet = mesh(new THREE.CylinderGeometry(0.13, 0.21, 0.24, 7), solid('#6d7889'));
  helmet.position.y = 0.95;
  const crest = box([0.05, 0.14, 0.3], [0, 1.12, 0], '#c8402f');
  const shield = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 9, 1, false, -0.85, 1.7), solid('#8d99ab'));
  shield.position.set(0, 0.56, 0);
  const rim = mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 9, 1, false, -0.85, 1.7), solid('#d9a93f'));
  rim.position.set(0, 0.98, 0);
  const foot = rim.clone();
  foot.position.y = 0.16;
  g.add(tunic, head, helmet, crest, shield, rim, foot, box([0.14, 0.14, 0.05], [0, 0.58, 0.43], '#d9a93f'), box([0.12, 0.2, 0.13], [-0.1, 0.1, 0], '#2a2f3d'), box([0.12, 0.2, 0.13], [0.1, 0.1, 0], '#2a2f3d'));
  return g;
}

function healer(): THREE.Group {
  const g = new THREE.Group();
  const robe = mesh(new THREE.ConeGeometry(0.31, 0.82, 8), solid('#e9efe4'));
  robe.position.y = 0.42;
  const sash = mesh(new THREE.CylinderGeometry(0.175, 0.2, 0.1, 8), solid('#3fae72'));
  sash.position.y = 0.46;
  const head = mesh(new THREE.IcosahedronGeometry(0.15, 1), solid('#edc09a'));
  head.position.y = 0.88;
  const hood = mesh(new THREE.ConeGeometry(0.22, 0.34, 8), solid('#3fae72'));
  hood.position.set(0, 1.03, -0.03);
  const staff = mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.2, 5), solid('#6b4a34'));
  staff.position.set(0.3, 0.62, 0.1);
  const orb = mesh(new THREE.IcosahedronGeometry(0.13, 0), solid('#7dffb0'));
  orb.position.set(0.3, 1.3, 0.1);
  g.add(robe, sash, head, hood, staff, orb);
  return g;
}

function colossus(): THREE.Group {
  const g = new THREE.Group();
  const skin = '#8a6f5c';
  const belly = mesh(new THREE.IcosahedronGeometry(0.52, 1), solid('#6e2f35'));
  belly.position.y = 0.98;
  belly.scale.set(1.1, 1.05, 0.9);
  const chest = mesh(new THREE.CylinderGeometry(0.62, 0.42, 0.44, 8), solid('#55606f'));
  chest.position.y = 1.4;
  const head = mesh(new THREE.IcosahedronGeometry(0.26, 1), solid(skin));
  head.position.set(0, 1.8, 0.1);
  const helmet = mesh(new THREE.CylinderGeometry(0.16, 0.31, 0.26, 7), solid('#3c4552'));
  helmet.position.set(0, 1.98, 0.08);
  g.add(belly, chest, head, helmet);
  for (const x of [-1, 1]) {
    const pauldron = mesh(new THREE.IcosahedronGeometry(0.27, 0), solid('#76828f'));
    pauldron.position.set(x * 0.64, 1.56, 0);
    const fist = mesh(new THREE.IcosahedronGeometry(0.19, 0), solid(skin));
    fist.position.set(x * 0.72, 0.82, 0.22);
    g.add(pauldron, fist, box([0.2, 0.62, 0.2], [x * 0.7, 1.16, 0.08], skin), box([0.27, 0.52, 0.3], [x * 0.25, 0.26, 0], '#3a3238'), curvedCone(V(x * 0.2, 2.02, 0.08), V(x, 0.7, 0), V(0, 0.8, 0), 0.36, 0.085, '#e8dfc8', { rings: 3, segs: 5 }));
  }
  const club = mesh(new THREE.CylinderGeometry(0.2, 0.08, 1.2, 7), solid('#5a4030'));
  club.position.set(0.78, 1.1, 0.5);
  club.rotation.x = 0.9;
  g.add(club);
  return g;
}

const builders: Record<Walker, () => THREE.Group> = { soldier, runner, swarm: hound, bearer, healer, colossus, huntsman, cager, apothecary, diver, harpooner, plated, smith, berserker };
const sewn: Record<Flyer, () => THREE.BufferGeometry> = { glider, balloon, commodore };

const SLIDE = 0.3;
const JUMP = 400;
const SHADE = new THREE.Color('#3a3020');
const BLAZE = new THREE.Color('#ff4a12');
const GHOST = new THREE.Color(0.35, 2.1, 1.25);
const FROZEN = new THREE.Color(1.1, 1.9, 2.8);
const STUNNED = new THREE.Color(1.9, 1.7, 0.7);
const PLAIN = new THREE.Color(1, 1, 1);
const BRASS = new THREE.Color(1, 1, -1);
const RUSTED = new THREE.Color(1.1, 0.68, 0.42);
const JERK = 0.25;
const JERK_REST = 0.45;
const DAZE = 0.25;
const HALT = 0.2;
const GUST = 20 * Math.PI;
const CHARRED = new THREE.Color(0.16, 0.12, 0.1);
const SICKLY = new THREE.Color(0.8, 1.9, 0.7);
const ROTTEN = new THREE.Color(1.5, 0.6, 2);
const EMBER = new THREE.Color(1.5, 0.5, 0.22);
const COAL = new THREE.Color(0.62, 0.3, 0.2);
const CRYSTAL = new THREE.Color(0.45, 2.5, 2.35);
const SOAKED = new THREE.Color(0.5, 1.05, 0.78);
const GILT = new THREE.Color(1.5, 1.2, 0.42);
const LACQUERED = new THREE.Color(1.25, 0.5, 0.46);
const CORRODED = new THREE.Color(0.62, 0.36, 0.24);
const LASTS: Record<Reaction, number> = { freeze: 0.9, sicken: 0.9, char: 0.9, toss: 0.45, shake: 0.5, pull: 0.6, crystal: 0.9, smoulder: 0.9, soak: 0.9, corrode: 0.9, lacquer: 0.6, gild: 0.9 };
const TOSS = 0.5;
const HOP = 0.35;
const HOP_HEIGHT = 0.35;
const RIPPLE = 0.2;
const DRAG = 0.4;
const STRETCH = 0.5;
const SHUDDER = 0.1;
const SINK = 0.12;
const MOVES: ReadonlySet<Reaction> = new Set(['toss', 'shake', 'pull']);
const LEAP = 0.45;
const LEAP_HEIGHT = 0.8;
const LEAP_PITCH = 0.7;
const STAGGER = 0.06;
const FALL = 1.15;
const DANGLE = 0.18;
const BASKET = 0.25;
const CRAMPED = 0.7;
const SUNKEN = 1.5;
const RAISING = 12;
const HURLING = 4;
const DIPPING = 0.5;
const ACROSS = V(1, 0, 0);
const CLEFT = { opens: 0.09, closes: 0.22, closed: 0.5, gap: 0.13, height: 0.42, rise: 1.2 };
const instanced = ['stride', 'jolt', 'cleft'] as const;

interface Act {
  reaction: Reaction;
  age: number;
  toward: THREE.Vector3;
  stride?: number;
}

interface Leap {
  from: THREE.Vector3;
  age: number;
  isFalling?: boolean;
  at?: THREE.Vector3;
  dig?: Burrow & { hole: THREE.Vector3 };
}

interface Pose {
  struck: number;
  daze: number;
  halt: number;
  gust: number;
}

const jerkOf = (struck: number): number => (struck < JERK ? Math.sin(Math.PI * Math.sqrt(struck / JERK)) : 0);
const envelopeOf = ({ reaction, age }: Act): number => Math.min(1, age / 0.1, (LASTS[reaction] - age) / 0.3);
const wrap = (value: number, length: number): number => ((value % length) + length) % length;
const lengthOf = (id: number): number => 0.92 + (((id * 7) % 13) / 12) * 0.16;

export class EnemyCrowd {
  readonly object = new THREE.Group();
  private readonly bodies: Record<EnemyKind, THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>;
  private readonly missing = new Set<HunterName>(downloaded);
  private readonly shells = new Shells(CAPACITY);
  private readonly shadows: THREE.InstancedMesh;
  private readonly auras: THREE.InstancedMesh;
  private readonly defiance = new Defiance(CAPACITY);
  private readonly fireflies = new Fireflies(CAPACITY);
  private readonly caps = new Caps(CAPACITY);
  private readonly holds = new Holds(CAPACITY);
  private readonly clefts = new Map<number, number>();
  private readonly dives = new Dives();
  private readonly threads = new Threads(CAPACITY);
  private readonly barBack: THREE.InstancedMesh;
  private readonly barFill: THREE.InstancedMesh;
  private readonly previous = new Map<number, number>();
  private readonly flashes = new Map<number, number>();
  private readonly flying = new Set<number>();
  private readonly iced = new Set<number>();
  private readonly singed = new Set<number>();
  private readonly poses = new Map<number, Pose>();
  private readonly slides = new Map<number, { offset: number; left: number }>();
  private readonly moves = new Map<number, Act>();
  private readonly tints = new Map<number, Act>();
  private readonly hops = new Map<number, number>();
  private readonly places = new Map<number, THREE.Vector3>();
  private readonly origins = new Map<number, THREE.Vector3>();
  private readonly leaps = new Map<number, Leap>();
  private level?: Battle['level'];
  land: (x: number, z: number) => number = () => GROUND;
  pace = 1;

  constructor() {
    const crowd = (kind: EnemyKind) => {
      const shape = isFlyer(kind) ? sewn[kind]() : bake(builders[kind]()).lit;
      if (!isFlyer(kind)) joint(shape, rigs[kind].built);
      shape.setAttribute('stride', new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 2), 2));
      shape.setAttribute('jolt', new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4));
      shape.setAttribute('cleft', new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4));
      return new THREE.InstancedMesh(shape, hunterMaterial(kind, null, !isFlyer(kind)), CAPACITY);
    };
    this.bodies = Object.fromEntries(kinds.map((kind) => [kind, crowd(kind)])) as typeof this.bodies;
    const disc = new THREE.CircleGeometry(0.26, 20).rotateX(-Math.PI / 2);
    this.shadows = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false }), CAPACITY);
    const bar = new THREE.PlaneGeometry(1, 1);
    this.barBack = new THREE.InstancedMesh(bar, new THREE.MeshBasicMaterial({ color: '#1e2233', depthTest: false, transparent: true }), CAPACITY);
    this.barFill = new THREE.InstancedMesh(bar, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), CAPACITY);
    this.auras = new THREE.InstancedMesh(new THREE.RingGeometry(0.93, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1fc97a', transparent: true, opacity: 0.75, depthWrite: false }), CAPACITY);
    this.barBack.renderOrder = 5;
    this.barFill.renderOrder = 6;
    const all = [...Object.values(this.bodies), this.shells.object, this.defiance.object, this.fireflies.object, this.caps.object, this.threads.object, this.threads.knots, this.shadows, this.auras, this.barBack, this.barFill];
    for (const instances of all) Object.assign(instances, { frustumCulled: false, count: 0 });
    for (const tinted of [...Object.values(this.bodies), this.shadows, this.barFill]) tinted.setColorAt(0, new THREE.Color());
    this.object.add(...all.slice(0, -2), this.holds.object, ...all.slice(-2));
  }

  dress(geometries: ReadonlyMap<string, THREE.BufferGeometry>): void {
    const [firefly, cap] = [geometries.get('firefly'), geometries.get('redcap')];
    if (firefly) this.fireflies.dress(firefly);
    if (cap) this.caps.dress(cap);
    this.holds.dress(geometries);
  }

  clear(): void {
    for (const kept of [this.flashes, this.iced, this.singed, this.slides, this.poses, this.moves, this.tints, this.hops, this.places, this.origins, this.leaps, this.shells, this.defiance, this.dives, this.holds, this.clefts]) kept.clear();
  }

  remember(battle: Battle): void {
    this.previous.clear();
    this.flying.clear();
    this.defiance.remember(battle);
    for (const enemy of battle.enemies) {
      this.previous.set(enemy.id, enemy.progress);
      if (enemies[enemy.kind].flies) this.flying.add(enemy.id);
    }
    for (const id of this.poses.keys()) if (!this.previous.has(id)) this.poses.delete(id);
  }

  follow(battle: Battle, events: readonly BattleEvent[] = []): void {
    this.hatch(battle, events);
    for (const event of events) {
      if (event.type === 'swallow') this.emerge(battle, event.enemy, event.from, MAW);
      if (event.type === 'power' && breedOf(event.source) === 'mogura') event.targets.forEach((id, i) => this.hasMoved(battle, id) && this.emerge(battle, id, event.at[i]!, GULF));
    }
    this.defiance.follow(battle, events);
    for (const { id, progress } of battle.enemies) {
      const before = this.previous.get(id);
      if (before === undefined || Math.abs(before - progress) < JUMP) continue;
      this.slides.set(id, { offset: before - progress + this.slideOf(id), left: SLIDE });
      this.previous.set(id, progress);
    }
  }

  private hatch(battle: Battle, events: readonly BattleEvent[]): void {
    if (isCalm()) return;
    for (const { id, progress, route } of battle.enemies) {
      if (!this.previous.has(id) && (battle.spawns[id - 1]?.progress ?? 0) > 0) this.leaps.set(id, { from: toWorld(enemyPosition(battle.level, progress, route), GROUND - SUNKEN), age: 0 });
    }
    for (const event of events) if (event.type === 'drop') this.leaps.set(event.enemy, { from: toWorld(event.from, ALTITUDE + BASKET), age: 0, isFalling: true });
    const newborn = battle.enemies.filter(({ id }) => id > battle.spawns.length && !this.previous.has(id) && !this.leaps.has(id));
    for (const event of events) {
      if (event.type !== 'death') continue;
      const { brood } = enemies[event.kind];
      if (!brood) continue;
      const from = this.originOf(event.enemy) ?? toWorld(event.at, GROUND);
      newborn.splice(0, brood.count * ruleOf(battle.level.rule).swarm).forEach(({ id }, i) => this.leaps.set(id, { from, age: -i * STAGGER }));
    }
  }

  private hasMoved(battle: Battle, enemy: number): boolean {
    const [before, after] = [this.previous.get(enemy), battle.enemies.find(({ id }) => id === enemy)];
    return before !== undefined && after !== undefined && !this.flying.has(enemy) && Math.abs(before - after.progress) >= JUMP;
  }

  private emerge(battle: Battle, enemy: number, hole: Parameters<typeof toWorld>[0], burrow: Burrow): void {
    const prey = battle.enemies.find(({ id }) => id === enemy);
    if (!prey) return;
    this.previous.set(enemy, prey.progress);
    this.slides.delete(enemy);
    if (!isCalm()) this.leaps.set(enemy, { from: toWorld(hole, GROUND - SUNKEN), age: -burrow.out, dig: { ...burrow, hole: toWorld(hole, GROUND) } });
  }

  originOf(id: number): THREE.Vector3 | undefined {
    return this.origins.get(id);
  }

  private slideOf(id: number): number {
    const slide = this.slides.get(id);
    return slide ? slide.offset * (slide.left / SLIDE) ** 2 : 0;
  }

  private settle(elapsed: number): void {
    for (const [id, slide] of this.slides) {
      slide.left -= elapsed;
      if (slide.left <= 0) this.slides.delete(id);
    }
  }

  hurt(id: number): void {
    this.flashes.set(id, 0.14);
    const pose = this.poses.get(id);
    if (pose && pose.struck > JERK_REST) pose.struck = 0;
  }

  ice(id: number): void {
    if (this.defiance.refuses(id, 'freeze')) return;
    this.iced.add(id);
    const pose = this.poses.get(id);
    if (pose) pose.struck = Infinity;
  }

  seize(id: number, kind: HoldKind, wait = 0): void {
    this.holds.seize(id, kind, wait);
  }

  cleave(ids: readonly number[], wait: number): void {
    if (!isCalm()) for (const id of ids) this.clefts.set(id, -wait);
  }

  private gapOf(id: number, elapsed: number): number {
    const before = this.clefts.get(id);
    if (before === undefined) return 0;
    const age = before + elapsed;
    if (age >= CLEFT.closed) this.clefts.delete(id);
    else this.clefts.set(id, age);
    return THREE.MathUtils.smoothstep(age, 0, CLEFT.opens) * (1 - THREE.MathUtils.smoothstep(age, CLEFT.closes, CLEFT.closed));
  }

  react(id: number, reaction: Reaction, toward: THREE.Vector3): void {
    if ((!this.previous.has(id) && !this.poses.has(id)) || this.defiance.refuses(id, reaction)) return;
    const isMove = MOVES.has(reaction);
    const acts = isMove ? this.moves : this.tints;
    const running = acts.get(id)?.reaction;
    if (running === reaction || (isMove && running)) return;
    acts.set(id, { reaction, age: 0, toward: toward.clone() });
    if (reaction === 'smoulder') this.singed.add(id);
    const pose = this.poses.get(id);
    if (reaction === 'freeze' && pose && !isCalm()) pose.struck = Infinity;
  }

  quake(at: THREE.Vector3, reach: number): void {
    if (isCalm()) return;
    for (const [id, place] of this.places) {
      const distance = Math.hypot(place.x - at.x, place.z - at.z);
      if (distance <= reach && !this.hops.has(id)) this.hops.set(id, -(distance / reach) * RIPPLE - Math.random() * 0.06);
    }
  }

  private actOf(acts: Map<number, Act>, id: number, elapsed: number): Act | undefined {
    const act = acts.get(id);
    if (!act) return undefined;
    act.age += elapsed;
    if (act.age < LASTS[act.reaction]) return act;
    acts.delete(id);
    return undefined;
  }

  private hopOf(id: number, elapsed: number): number {
    const before = this.hops.get(id);
    if (before === undefined) return 0;
    const age = before + elapsed;
    if (age >= HOP) this.hops.delete(id);
    else this.hops.set(id, age);
    return age > 0 && age < HOP ? Math.sin((Math.PI * age) / HOP) * HOP_HEIGHT : 0;
  }

  private leapOf(id: number, elapsed: number): (Leap & { share: number }) | undefined {
    const leap = this.leaps.get(id);
    if (!leap) return undefined;
    leap.age += elapsed;
    const span = (leap.isFalling ? FALL : LEAP) / this.pace;
    if (leap.age < span) return Object.assign(leap, { share: Math.max(0, leap.age / span) });
    this.leaps.delete(id);
    return undefined;
  }

  placeOf(id: number): THREE.Vector3 | undefined {
    return this.places.get(id);
  }

  fallOf(id: number): THREE.Vector3 | undefined {
    const leap = this.leaps.get(id);
    return leap?.isFalling ? leap.at : undefined;
  }

  private hurlOf({ kind, born }: Enemy, battle: Battle, alpha: number): number {
    const beat = beatOf(enemies[kind]);
    if (!beat || enemies[kind].net) return 0;
    const age = battle.tick + alpha - born;
    const until = ticksUntilSkill(beat, age);
    const raised = 1 - THREE.MathUtils.smoothstep(until, 0, RAISING);
    const hurl = age >= beat.first ? Math.max(raised, 1 - (beat.every - until) / HURLING) : raised;
    return hurl > 0 && battle.dragons.length > 0 ? hurl : 0;
  }

  private forget(alive: ReadonlySet<number>): void {
    for (const map of [this.moves, this.tints, this.hops, this.places, this.origins, this.leaps, this.clefts]) for (const id of map.keys()) if (!alive.has(id)) map.delete(id);
  }

  heightOf(id: number): number {
    return this.flying.has(id) ? ALTITUDE : 0;
  }

  private poseOf(enemy: Enemy, halted: boolean, frozen: boolean, elapsed: number, time: number): Pose {
    const dazed = enemy.stunTicks > 0 ? 1 : 0;
    let pose = this.poses.get(enemy.id);
    if (!pose) this.poses.set(enemy.id, (pose = { struck: Infinity, daze: dazed, halt: halted ? 1 : 0, gust: time + enemy.id }));
    if (frozen || (dazed && this.iced.has(enemy.id))) return pose;
    pose.struck += elapsed;
    pose.daze = approach(pose.daze, dazed, elapsed / DAZE);
    pose.halt = approach(pose.halt, halted ? 1 : 0, elapsed / HALT);
    pose.gust = wrap(pose.gust + elapsed, GUST);
    return pose;
  }

  private upgrade(): void {
    for (const kind of this.missing) {
      const model = readyModel(kind);
      if (!model) continue;
      this.missing.delete(kind);
      const body = this.bodies[kind];
      const { geometry: before, material } = body;
      body.geometry = new THREE.BufferGeometry().setIndex(model.geometry.getIndex());
      for (const [name, attribute] of Object.entries(model.geometry.attributes)) body.geometry.setAttribute(name, attribute);
      if (!isFlyer(kind)) joint(body.geometry, rigs[kind].sculpted ?? rigs[kind].built);
      for (const name of instanced) body.geometry.setAttribute(name, before.getAttribute(name));
      body.material = hunterMaterial(kind, model);
      before.dispose();
      material.dispose();
      return;
    }
  }

  private request(counts: Record<EnemyKind, number>): void {
    for (const kind of this.missing) if (counts[kind] > 0 && this.bodies[kind].count === 0) modelOf(kind);
  }

  private foresee({ level }: Battle): void {
    if (level === this.level) return;
    this.level = level;
    const expected = new Set(level.waves.flatMap(({ groups }) => groups.map(({ enemy }) => enemy)));
    for (const kind of bosses) if (this.missing.has(kind) && expected.has(kind)) modelOf(kind);
  }

  private altitudeOf({ kind }: Enemy): number {
    return enemies[kind].flies ? ALTITUDE : 0;
  }

  update(battle: Battle, alpha: number, elapsed: number, time: number, camera: THREE.Camera): void {
    const counts = Object.fromEntries(kinds.map((kind) => [kind, 0])) as Record<EnemyKind, number>;
    this.foresee(battle);
    this.upgrade();
    const calm = isCalm();
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const size = V(SIZE, SIZE, SIZE);
    const lean = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -LEAN);
    const low = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -HOUND_LEAN);
    const up = V(0, 1, 0);
    const right = V(1, 0, 0).applyQuaternion(camera.quaternion);
    const color = new THREE.Color();
    let bars = 0;
    let auras = 0;
    battle.enemies.forEach((enemy, index) => {
      const before = this.previous.get(enemy.id) ?? enemy.progress;
      const progress = Math.max(0, before + (enemy.progress - before) * alpha + this.slideOf(enemy.id));
      const at = toWorld(enemyPosition(battle.level, progress, enemy.route), GROUND);
      const ahead = toWorld(enemyPosition(battle.level, progress + CELL_LENGTH * 0.35, enemy.route), GROUND);
      const side = ((enemy.id * 37) % 11) / 11 - 0.5;
      const direction = ahead.sub(at).normalize();
      at.x += direction.z * side * 0.55;
      at.z -= direction.x * side * 0.55;
      const altitude = this.altitudeOf(enemy);
      const move = this.actOf(this.moves, enemy.id, elapsed);
      const tint = this.actOf(this.tints, enemy.id, elapsed);
      const moving = calm ? undefined : move;
      const tinted = calm ? undefined : tint;
      const wave = moving ? Math.sin((Math.PI * moving.age) / LASTS[moving.reaction]) : 0;
      let lift = this.hopOf(enemy.id, elapsed);
      let stretch = 0;
      const drag = V(0, 0, 0);
      if (altitude === 0) this.places.set(enemy.id, at.clone());
      if (moving?.reaction === 'toss' && altitude === 0) lift = Math.max(lift, wave * TOSS);
      if (widths[enemy.kind]) lift /= 2;
      const sunk = this.dives.depthOf(enemy, battle.tick + alpha, elapsed);
      lift -= sunk * SUNK;
      const leap = this.leapOf(enemy.id, elapsed);
      const dig = leap && leap.age < 0 ? leap.dig : undefined;
      const dipped = dig ? THREE.MathUtils.clamp((leap!.age + dig.out - dig.sinks) / (dig.sunk - dig.sinks), 0, 1) : 1;
      if (dig && dipped < 1) {
        at.set(dig.hole.x, at.y, dig.hole.z);
        lift = -SUNKEN * dipped ** 1.5;
      } else if (leap) {
        if (dig) leap.from.set(at.x, leap.from.y, at.z);
        at.set(THREE.MathUtils.lerp(leap.from.x, at.x, leap.share), at.y, THREE.MathUtils.lerp(leap.from.z, at.z, leap.share));
        lift += (leap.from.y - at.y) * (1 - leap.share) + (leap.isFalling ? 0 : Math.sin(Math.PI * leap.share) * LEAP_HEIGHT);
        leap.at = V(at.x, at.y + lift, at.z);
      }
      if (tinted?.reaction === 'sicken') at.y -= SINK * envelopeOf(tinted);
      if (moving?.reaction === 'shake') {
        const shudder = Math.sin(moving.age * 55) * SHUDDER * (1 - moving.age / LASTS.shake);
        at.x += direction.z * shudder;
        at.z -= direction.x * shudder;
      }
      if (moving?.reaction === 'pull') {
        drag.subVectors(moving.toward, at).setY(0);
        const distance = drag.length();
        drag.normalize();
        stretch = STRETCH * wave;
        at.addScaledVector(drag, Math.min(distance, DRAG) * wave);
      }
      const width = (widths[enemy.kind] ?? 1) * (1 - sunk);
      const buried = leap ? THREE.MathUtils.clamp(-lift / SUNKEN, 0, 1) : 0;
      matrix.makeRotationY(Math.atan2(direction.x, direction.z)).scale(V(width, 1, width * (lengths[enemy.kind] ?? 1)).multiplyScalar(1 - buried)).setPosition(at.x, (altitude > 0 ? this.land(at.x, at.z) : GROUND) + 0.02, at.z);
      this.shadows.setMatrixAt(index, matrix);
      this.shadows.setColorAt(index, enemies[enemy.kind].dauntless ? BLAZE : SHADE);
      const hop = altitude > 0 ? altitude + (calm ? 0 : Math.sin(time * 2 + enemy.id) * 0.08) : 0;
      turn.setFromAxisAngle(up, Math.atan2(direction.x, direction.z)).premultiply(enemy.kind === 'swarm' ? low : lean);
      const body = this.bodies[enemy.kind];
      const slot = counts[enemy.kind]++;
      if (leap) turn.multiply(new THREE.Quaternion().setFromAxisAngle(ACROSS, leap.isFalling ? DANGLE * Math.sin(time * 5) : dipped < 1 ? DIPPING * dipped : -LEAP_PITCH * Math.cos(Math.PI * leap.share)));
      matrix.compose(V(0, 0, 0), turn, leap && dipped === 1 ? size.clone().multiplyScalar(THREE.MathUtils.lerp(CRAMPED, 1, leap.share)) : size);
      if (stretch > 0) {
        const { x, z } = drag;
        matrix.premultiply(new THREE.Matrix4().set(1 + stretch * x * x, 0, stretch * x * z, 0, 0, 1, 0, 0, stretch * x * z, 0, 1 + stretch * z * z, 0, 0, 0, 0, 1));
      }
      body.setMatrixAt(slot, matrix.setPosition(at.x, at.y + hop + lift, at.z));
      this.shells.wear(enemy, matrix, width, barHeights[enemy.kind] / barHeights.soldier, elapsed);
      const origin = origins[enemy.kind];
      if (origin) this.origins.set(enemy.id, V(...origin).applyMatrix4(matrix));
      const length = lengthOf(enemy.id);
      const { struck, daze, halt, gust } = this.poseOf(enemy, enemy.progress === before, tinted?.reaction === 'freeze', elapsed, time);
      let step = calm ? 0 : wrap(progress / (cycles[enemy.kind] * length) + enemy.id * 0.381, 1);
      if (tinted?.reaction === 'freeze') step = tinted.stride ??= step;
      body.geometry.getAttribute('stride').setXY(slot, step, length);
      if (calm) body.geometry.getAttribute('jolt').setXYZW(slot, 0, 0, 1, 0);
      else body.geometry.getAttribute('jolt').setXYZW(slot, jerkOf(struck), daze, halt, gust);
      const gap = this.gapOf(enemy.id, elapsed);
      if (gap > 0) {
        const cut = V(direction.z, 0, -direction.x).multiplyScalar(direction.x > 0 ? 1 : -1).setY(Math.abs(direction.x) * CLEFT.rise).normalize().applyQuaternion(turn.clone().invert());
        body.geometry.getAttribute('cleft').setXYZW(slot, cut.x, cut.z, barHeights[enemy.kind] * CLEFT.height, CLEFT.gap * Math.sqrt(width) * gap);
      } else body.geometry.getAttribute('cleft').setXYZW(slot, 0, 0, 0, 0);
      const hurl = calm ? 0 : this.hurlOf(enemy, battle, alpha);
      if (hurl > 0) body.geometry.getAttribute('jolt').setX(slot, -hurl);
      const flash = this.flashes.get(enemy.id) ?? 0;
      const pulse = calm ? 0 : Math.sin(time * 14 + enemy.id);
      if (enemy.stunTicks === 0) this.iced.delete(enemy.id);
      if (enemy.burnTicks === 0) this.singed.delete(enemy.id);
      if (flash > 0) color.setRGB(2.6, 2.4, 2.2);
      else if (enemy.stunTicks > 0) color.copy(this.holds.has(enemy.id, 'clockhand') ? BRASS : this.holds.awaits(enemy.id) || this.holds.has(enemy.id, 'net') ? PLAIN : this.iced.has(enemy.id) ? FROZEN : STUNNED);
      else if (this.singed.has(enemy.id)) color.lerpColors(COAL, EMBER, 0.5 + pulse * 0.5);
      else if (enemy.burnTicks > 0) color.setRGB(2.3, 1.4 + pulse * 0.55, 0.45);
      else if (enemy.poisonTicks > 0) color.setRGB(0.75, 1.7 + pulse * 0.3, 0.45);
      else if (enemy.slowTicks > 0) color.setRGB(0.5, 1.25, 2.1);
      else if (enemy.rust > 0) color.copy(RUSTED);
      else color.setRGB(1, 1, 1);
      if (tint && flash <= 0 && enemy.stunTicks === 0) {
        if (tint.reaction === 'freeze') color.copy(FROZEN);
        if (tint.reaction === 'char' || tint.reaction === 'smoulder') color.lerp(CHARRED, envelopeOf(tint));
        if (tint.reaction === 'crystal') color.lerp(CRYSTAL, envelopeOf(tint));
        if (tint.reaction === 'soak') color.lerp(SOAKED, envelopeOf(tint));
        if (tint.reaction === 'gild') color.lerp(GILT, envelopeOf(tint));
        if (tint.reaction === 'lacquer') color.lerp(LACQUERED, envelopeOf(tint));
        if (tint.reaction === 'corrode') color.lerp(CORRODED, envelopeOf(tint));
        if (tint.reaction === 'sicken') color.lerp(SICKLY.clone().lerp(ROTTEN, 0.5 + pulse * 0.5), envelopeOf(tint));
      }
      body.setColorAt(slot, color);
      if (flash > 0) this.flashes.set(enemy.id, flash - elapsed);
      const { heal } = enemies[enemy.kind];
      if (heal) {
        const phase = (((battle.tick + enemy.id) % heal.every) + alpha) / heal.every;
        const radius = heal.range * CELL_WIDTH * (0.2 + phase * 1.6);
        if (phase < 0.5) this.auras.setMatrixAt(auras++, matrix.compose(V(at.x, AURA_HEIGHT, at.z), new THREE.Quaternion(), V(radius, 1, radius)));
      }
      const height = barHeights[enemy.kind];
      const top = V(at.x, at.y + altitude + lift + height * Math.cos(LEAN), at.z - height * Math.sin(LEAN));
      this.defiance.hold(enemy.id, top, camera.quaternion, elapsed);
      this.fireflies.hold(enemy, top, width, time);
      this.caps.hold(enemy, top, width, time);
      const behind = this.holds.has(enemy.id, 'net') ? BEHIND * width : 0;
      this.holds.hold(enemy, V(at.x - direction.x * behind, at.y + hop + lift, at.z - direction.z * behind), width, elapsed);
      if (battle.webs.length > 0) this.threads.hold(enemy.id, top);
      if (sunk > 0 || buried > 0.3 || enemy.health >= enemy.maxHealth || enemies[enemy.kind].steady) return;
      const ratio = Math.max(0.04, enemy.health / enemy.maxHealth);
      this.barBack.setMatrixAt(bars, matrix.compose(top, camera.quaternion, V(0.6 * width, 0.12, 1)));
      this.barFill.setMatrixAt(bars, matrix.compose(top.clone().addScaledVector(right, -0.27 * width * (1 - ratio)), camera.quaternion, V(0.54 * width * ratio, 0.07, 1)));
      this.barFill.setColorAt(bars, color.set(ratio > 0.5 ? '#7ddc6a' : ratio > 0.25 ? '#ffc24a' : '#ff6a55'));
      bars += 1;
    });
    for (const ghost of battle.ghosts) {
      const progress = ghost.progress + enemies[ghost.kind].speed * (1 - alpha);
      const at = toWorld(enemyPosition(battle.level, progress, ghost.route), GROUND);
      const back = toWorld(enemyPosition(battle.level, Math.max(0, progress - CELL_LENGTH * 0.35), ghost.route), GROUND).sub(at);
      const altitude = enemies[ghost.kind].flies ? ALTITUDE : 0;
      const hover = 0.12 + (calm ? 0 : Math.sin(time * 5 + ghost.id) * 0.06);
      turn.setFromAxisAngle(up, Math.atan2(back.x, back.z)).premultiply(lean);
      const body = this.bodies[ghost.kind];
      const slot = counts[ghost.kind]++;
      body.setMatrixAt(slot, matrix.compose(V(at.x, at.y + altitude + hover, at.z), turn, size));
      body.geometry.getAttribute('stride').setXY(slot, 0, 1);
      body.geometry.getAttribute('jolt').setXYZW(slot, 0, 0, 1, calm ? 0 : wrap(time + ghost.id, GUST));
      body.geometry.getAttribute('cleft').setXYZW(slot, 0, 0, 0, 0);
      body.setColorAt(slot, GHOST);
    }
    const alive = new Set(battle.enemies.map(({ id }) => id));
    this.forget(alive);
    this.shells.commit(alive);
    this.holds.commit(alive, elapsed);
    this.settle(elapsed);
    this.request(counts);
    for (const kind of kinds) {
      const body = this.bodies[kind];
      this.commit(body, counts[kind]);
      if (counts[kind] > 0) for (const name of instanced) this.send(body.geometry.getAttribute(name) as THREE.BufferAttribute, counts[kind]);
    }
    this.commit(this.shadows, battle.enemies.length);
    this.commit(this.auras, auras);
    this.commit(this.defiance.object, this.defiance.count());
    this.commit(this.fireflies.object, this.fireflies.count());
    this.commit(this.caps.object, this.caps.count());
    this.threads.weave(battle, time);
    this.commit(this.threads.object, this.threads.count());
    this.commit(this.threads.knots, this.threads.tied());
    this.commit(this.barBack, bars);
    this.commit(this.barFill, bars);
  }

  private commit(instances: THREE.InstancedMesh, count: number): void {
    instances.count = count;
    if (count === 0) return;
    this.send(instances.instanceMatrix, count);
    if (instances.instanceColor) this.send(instances.instanceColor, count);
  }

  private send(attribute: THREE.BufferAttribute, count: number): void {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}
