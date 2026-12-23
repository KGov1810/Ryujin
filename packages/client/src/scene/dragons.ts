import type { DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { dragonModels } from '../models/roster.ts';
import { bake, glowMaterial, litMaterial } from './bake.ts';
import type { BakedModel } from './bake.ts';
import { celestial } from './celestial.ts';
import type { Celestial, Light } from './celestial.ts';
import { modelOf, sculptedIds } from './models.ts';
import type { Model } from './models.ts';
import { bend, bendsOf, poseOf, setBends, Spring, strikeOf, styles } from './strikes.ts';
import type { Bends, Necks, Pose, Shape, Strikes } from './strikes.ts';
import { hexToWorld } from './units.ts';

const SCALE = 0.8;
const LANDING = 0.45;
const UNLEASH = 0.75;
const IDLE_TURN = 14;
const QUICK_TURN = 35;
const mouths: Record<DragonId, THREE.Vector3> = {
  okibi: new THREE.Vector3(0, 1.45, 1.25),
  shizuku: new THREE.Vector3(0, 1.35, 1.25),
  hibana: new THREE.Vector3(0, 2.25, 0.45),
  ishigaki: new THREE.Vector3(0, 0.9, 1.6),
  wakaba: new THREE.Vector3(0, 1.75, 1.25),
  hayate: new THREE.Vector3(0, 2.1, 1.2),
  tsurara: new THREE.Vector3(0, 2.3, 1.95),
  dokunuma: new THREE.Vector3(0, 1, 1.4),
  kurogane: new THREE.Vector3(0, 1.2, 1.9),
  tsukikage: new THREE.Vector3(0, 2.15, 1.1),
  sango: new THREE.Vector3(0, 2.25, 1.2),
  kazan: new THREE.Vector3(0, 2.25, 2),
  inazuma: new THREE.Vector3(0, 2.4, 1.55),
  shikkoku: new THREE.Vector3(0, 1.35, 2.15),
  kodama: new THREE.Vector3(0, 2.4, 1.95),
  suigin: new THREE.Vector3(0, 2.9, 1.55),
  ryusei: new THREE.Vector3(-0.1, 3.05, 1.75),
  gaikotsu: new THREE.Vector3(0, 2.5, 2.1),
  nichirin: new THREE.Vector3(0, 2.4, 2.05),
  kurayami: new THREE.Vector3(0, 2.4, 2),
};

interface Sculpture {
  mouth: THREE.Vector3;
  light: Light;
  slender?: true;
}

const sculptures: Record<(typeof sculptedIds)[number], Sculpture> = {
  okibi: { mouth: new THREE.Vector3(-0.1, 1.95, 1), light: { stars: '#ffeec9', edge: '#ffc48a' } },
  shizuku: { mouth: new THREE.Vector3(0, 1.92, 1.08), light: { stars: '#dff6ff', edge: '#8fd8ff' }, slender: true },
  hibana: { mouth: new THREE.Vector3(0.2, 1.9, 1.3), light: { stars: '#cfe9ff', edge: '#5fd0ff' } },
};

const SIDE_LEAN = 0.3;
const SLENDER_TILT = -0.75;
const SLENDER_FORWARD = 0.7;
const shadowShape = new THREE.CircleGeometry(0.88, 20).rotateX(-Math.PI / 2);
const cache = new Map<DragonId, BakedModel>();

function bakedOf(id: DragonId): BakedModel {
  const known = cache.get(id);
  if (known) return known;
  const baked = bake(dragonModels[id]());
  cache.set(id, baked);
  return baked;
}

function sculptureOf(id: DragonId): Sculpture | null {
  return (sculptures as Partial<Record<DragonId, Sculpture>>)[id] ?? null;
}

export function prepareDragon(id: DragonId): void {
  if (!sculptureOf(id)) bakedOf(id);
}

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

function shapeOf(id: DragonId, mouth: THREE.Vector3, geometries: readonly THREE.BufferGeometry[]): Shape {
  const box = new THREE.Box3();
  for (const geometry of geometries) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return { mouth, span: Math.max(box.max.x, -box.min.x), tail: -box.min.z, wings: styles[id].wings ? 1 : 0 };
}

const angleTo = (wanted: number, now: number): number => Math.atan2(Math.sin(wanted - now), Math.cos(wanted - now));

function sideways(heading: number): number {
  const side = Math.sin(heading) < 0 ? -1 : 1;
  const lean = Math.atan2(Math.cos(heading), Math.abs(Math.sin(heading)));
  return side * (Math.PI / 2 - THREE.MathUtils.clamp(lean, -SIDE_LEAN, SIDE_LEAN));
}

export class DragonView {
  readonly id: DragonId;
  readonly object = new THREE.Group();
  private readonly stand = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly shadow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly materials: THREE.Material[] = [];
  private readonly sculpture: Sculpture | null;
  private readonly sky: Celestial | null = null;
  private readonly shape: Shape;
  private readonly bends: Bends;
  private readonly strikes: Strikes;
  private readonly heading = new Spring();
  private readonly bearing = new Spring();
  private wanted = 0;
  private target = 0;
  private fury = 0;
  private landing = LANDING;
  private breath = 0;
  private readonly rhythm = Math.random() * 6;

  constructor(id: DragonId) {
    this.id = id;
    const model = modelOf(id);
    this.sculpture = model && sculptureOf(id);
    this.strikes = strikeOf(styles[id]);
    if (model && this.sculpture) {
      this.shape = shapeOf(id, this.sculpture.mouth, [model.geometry]);
      this.bends = bendsOf(this.shape);
      this.sky = this.addSculpted(model, this.sculpture);
    } else {
      const baked = bakedOf(id);
      this.shape = shapeOf(id, mouths[id], baked.glow ? [baked.lit, baked.glow] : [baked.lit]);
      this.bends = bendsOf(this.shape);
      this.addBaked(baked);
    }
    this.heading.value = this.wanted = this.limit(0);
    this.body.rotation.order = 'YXZ';
    if (this.sculpture?.slender) this.stand.rotation.x = SLENDER_TILT;
    this.stand.add(this.body);
    this.shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({ color: '#2f3d22', transparent: true, opacity: 0.32, depthWrite: false }));
    this.shadow.position.y = 0.04;
    this.object.add(this.shadow, this.stand);
    this.object.scale.setScalar(SCALE);
  }

  private addSculpted(model: Model, { light }: Sculpture): Celestial {
    const sky = celestial(model, light, this.bends);
    this.body.add(new THREE.Mesh(model.geometry, sky.material));
    this.materials.push(sky.material);
    return sky;
  }

  private addBaked({ lit, glow }: BakedModel): void {
    const parts = [new THREE.Mesh(lit, litMaterial(this.bends)), ...(glow ? [new THREE.Mesh(glow, glowMaterial(this.bends))] : [])];
    this.body.add(...parts);
    this.materials.push(...parts.map(({ material }) => material));
  }

  get isOutdated(): boolean {
    return !this.sky && modelOf(this.id) !== null;
  }

  get isBusy(): boolean {
    return this.fury > 0 || this.landing > 0 || this.strikes.some(({ isAtRest }) => !isAtRest);
  }

  moveTo(hex: Hex): void {
    this.object.position.copy(hexToWorld(hex));
  }

  ghost(allowed: boolean): void {
    for (const material of this.materials as (THREE.MeshLambertMaterial | THREE.MeshBasicMaterial)[]) {
      material.transparent = true;
      material.forceSinglePass = true;
      material.opacity = 0.75;
      material.color.set(allowed ? '#ffffff' : '#ff8a80');
    }
    this.landing = 0;
  }

  face(point: THREE.Vector3): void {
    this.target = Math.atan2(point.x - this.object.position.x, point.z - this.object.position.z);
    this.wanted = this.limit(this.target);
  }

  private limit(heading: number): number {
    return this.sculpture?.slender ? sideways(heading) : heading;
  }

  aim(point: THREE.Vector3 | null, delay = 0): void {
    if (still.matches) return;
    if (point) this.face(point);
    for (const strike of this.strikes) strike.aim(point && delay);
  }

  attack(point: THREE.Vector3): void {
    this.face(point);
    if (!still.matches) for (const strike of this.strikes) strike.fire();
  }

  unleash(): void {
    this.fury = UNLEASH;
  }

  mouth(): THREE.Vector3 {
    const { isFiring } = this.strikes[0];
    const pose = isFiring ? this.take([1, 1, 1], this.wanted, this.target) : this.take(this.stances(), this.heading.value, this.bearing.value);
    this.object.updateMatrixWorld(true);
    const mouth = this.body.localToWorld(bend(this.shape.mouth.clone(), this.shape, pose, [pose.neck, pose.neck, pose.neck]));
    if (isFiring) this.take(this.stances(), this.heading.value, this.bearing.value);
    return mouth;
  }

  update(elapsed: number, time: number): void {
    const rate = this.strikes[0].isAtRest ? IDLE_TURN : QUICK_TURN;
    this.heading.follow(angleTo(this.wanted, this.heading.value), rate, elapsed);
    this.bearing.follow(angleTo(this.target, this.bearing.value), rate, elapsed);
    this.landing = Math.max(0, this.landing - elapsed);
    this.fury = Math.max(0, this.fury - elapsed);
    for (const strike of this.strikes) strike.advance(elapsed);
    if (this.sky) {
      this.sky.fury.value = this.rage;
      if (!still.matches) this.sky.time.value = time + this.rhythm;
    }
    this.breath = Math.sin(time * 2.6 + this.rhythm) * 0.025;
    this.take(this.stances(), this.heading.value, this.bearing.value);
  }

  private get rage(): number {
    return Math.sin((this.fury / UNLEASH) * Math.PI);
  }

  private stances(): Necks {
    const [middle, left = middle, right = left] = this.strikes;
    return [middle.value, left.value, right.value];
  }

  private take(stances: Necks, heading: number, bearing: number): Pose {
    const { rage } = this;
    const { gesture } = styles[this.id];
    const whole = poseOf(gesture, stances[0], rage);
    const pose = still.matches ? { ...poseOf(gesture, 0), pitch: whole.pitch, lift: whole.lift } : whole;
    const neckAt = (stance: number): number => (stance === stances[0] || still.matches ? pose.neck : poseOf(gesture, stance, rage).neck);
    setBends(this.bends, pose, [pose.neck, neckAt(stances[1]), neckAt(stances[2])]);
    const fall = (this.landing / LANDING) ** 2;
    const lift = fall * 5 + pose.lift;
    this.stand.position.set(Math.sin(bearing) * pose.lunge, lift, Math.cos(bearing) * pose.lunge + (this.sculpture?.slender ? SLENDER_FORWARD : 0));
    this.body.rotation.set(pose.pitch, heading, pose.roll);
    const swell = 1 + rage * 0.35;
    const width = (1 - this.breath + pose.squash * 0.5) * swell;
    this.body.scale.set(width, (1 + this.breath - pose.squash) * swell, width);
    this.shadow.position.set(this.stand.position.x, 0.04, Math.cos(bearing) * pose.lunge);
    this.shadow.scale.setScalar(1 - Math.min(0.6, fall * 0.6 + pose.lift * 0.23));
    return pose;
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const material of [...this.materials, this.shadow.material]) material.dispose();
  }
}
