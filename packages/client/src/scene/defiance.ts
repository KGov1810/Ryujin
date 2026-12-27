import { dragons, enemies, isBraced, livingEnemies, squaredDistance, SWAYS } from '@ryujin/sim';
import type { Battle, BattleEvent, DragonId, EnemyKind, Touch } from '@ryujin/sim';
import * as THREE from 'three';
import { bake } from './bake.ts';
import { part } from './huntsman.ts';
import { isCalm } from './motion.ts';
import type { Reaction } from './reactions.ts';

const OUTLINE = '#5b2f0c';
const RIM = '#ffbf3a';
const PALE = '#fff3c4';
const SHADE = '#ffdc84';
const SPAN = 0.85;
const POP = 0.1;
const SETTLE = 0.1;
const LEAVE = 0.16;
const SWELL = 1.35;
const SIZE = 0.62;
const RAYS = 7;
const HALF = [[0, 0.46], [0.44, 0.34], [0.41, -0.08], [0, -0.54]] as const;
const HOLDS: ReadonlySet<Reaction> = new Set(['freeze', 'pull']);

function half(side: number, size: number, color: string): THREE.Mesh {
  return part(new THREE.ShapeGeometry(new THREE.Shape(HALF.map(([x, y]) => new THREE.Vector2(x * side * size, y * size)))), color, [0, 0, 0]);
}

function ray(i: number): THREE.Mesh {
  const turn = ((i / (RAYS - 1)) * 2 - 1) * 1.9;
  return part(new THREE.CircleGeometry(0.13, 3).scale(0.42, 1, 1).rotateZ(-turn), i % 2 ? PALE : RIM, [Math.sin(turn) * 0.72, Math.cos(turn) * 0.72, 0]);
}

function emblem(): THREE.BufferGeometry {
  const g = new THREE.Group();
  g.add(...Array.from({ length: RAYS }, (_, i) => ray(i)), half(-1, 1.18, OUTLINE), half(1, 1.18, OUTLINE), half(-1, 1, RIM), half(1, 1, RIM), half(-1, 0.76, PALE), half(1, 0.76, SHADE));
  return bake(g).lit;
}

const sizeAt = (age: number): number => {
  if (isCalm()) return 1;
  if (age < POP) return (SWELL * age) / POP;
  return Math.max(1, SWELL - ((SWELL - 1) * (age - POP)) / SETTLE) * Math.min(1, (SPAN - age) / LEAVE);
};

const isHolding = ({ slow, stun, push }: Touch): boolean => Boolean(slow || stun || push);

function isShruggedOff(dragon: DragonId, kind: EnemyKind, isSpent: boolean): boolean {
  const { power } = dragons[dragon];
  const { steady, dauntless } = enemies[kind];
  return isHolding(power) && (isSpent || dauntless) ? true : Boolean((steady || dauntless) && (power.push || power.gathers));
}

export class Defiance {
  readonly object: THREE.InstancedMesh;
  private readonly swayed = new Map<number, number>();
  private readonly dauntless = new Set<number>();
  private readonly resisted = new Set<number>();
  private readonly passing = new Set<number>();
  private readonly ages = new Map<number, number>();
  private shown = 0;

  constructor(capacity: number) {
    this.object = new THREE.InstancedMesh(emblem(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide }), capacity);
    this.object.renderOrder = 7;
  }

  clear(): void {
    for (const kept of [this.swayed, this.dauntless, this.resisted, this.passing, this.ages]) kept.clear();
  }

  remember({ enemies: crowd }: Battle): void {
    const alive = new Set(crowd.map(({ id }) => id));
    for (const kept of [this.ages, this.passing]) for (const id of kept.keys()) if (!alive.has(id)) kept.delete(id);
    for (const kept of [this.swayed, this.dauntless, this.resisted]) kept.clear();
    for (const { id, kind, swayed } of crowd) {
      this.swayed.set(id, swayed);
      if (enemies[kind].dauntless) this.dauntless.add(id);
    }
  }

  follow(battle: Battle, events: readonly BattleEvent[]): void {
    for (const event of events) if (event.type === 'power') this.withstand(battle, event.dragon, event.targets);
    this.crossWalls(battle);
  }

  refuses(id: number, reaction: Reaction): boolean {
    return this.resisted.has(id) || (this.dauntless.has(id) && HOLDS.has(reaction));
  }

  private withstand({ enemies: crowd }: Battle, dragon: DragonId, targets: readonly number[]): void {
    for (const { id, kind } of crowd) {
      if (!targets.includes(id)) continue;
      const swayed = this.swayed.get(id) ?? 0;
      if (isShruggedOff(dragon, kind, swayed >= SWAYS.length)) this.flash(id);
      else if (isHolding(dragons[dragon].power)) this.swayed.set(id, swayed + 1);
    }
  }

  private crossWalls(battle: Battle): void {
    const walls = battle.zones.filter(({ kind }) => kind === 'wall');
    if (walls.length === 0) return this.passing.clear();
    for (const { enemy, at } of livingEnemies(battle)) {
      const { flies, steady, dauntless } = enemies[enemy.kind];
      const ignores = !flies && !enemy.barred && (steady || dauntless || isBraced(enemy));
      if (!ignores || !walls.some((wall) => squaredDistance(wall.at, at) <= wall.radius ** 2)) this.passing.delete(enemy.id);
      else if (!this.passing.has(enemy.id)) {
        this.passing.add(enemy.id);
        this.flash(enemy.id);
      }
    }
  }

  private flash(id: number): void {
    this.resisted.add(id);
    this.ages.set(id, 0);
  }

  hold(id: number, above: THREE.Vector3, facing: THREE.Quaternion, elapsed: number): void {
    const before = this.ages.get(id);
    if (before === undefined) return;
    const age = before + elapsed;
    if (age >= SPAN) {
      this.ages.delete(id);
      return;
    }
    this.ages.set(id, age);
    const size = SIZE * sizeAt(age);
    this.object.setMatrixAt(this.shown++, new THREE.Matrix4().compose(above, facing, new THREE.Vector3(size, size, 1)));
  }

  count(): number {
    const { shown } = this;
    this.shown = 0;
    return shown;
  }
}
