import { VIAL } from '@ryujin/sim';
import type { DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { fabledModels } from '../models/fabled.ts';
import { mythicModels } from '../models/mythic.ts';
import { dragonModels } from '../models/roster.ts';
import { wildModels } from '../models/wild.ts';
import { youngModels } from '../models/young.ts';
import { bake, glowMaterial, litMaterial } from './bake.ts';
import type { BakedModel } from './bake.ts';
import { celestial } from './celestial.ts';
import type { Celestial, Light } from './celestial.ts';
import { modelOf, readyModel, sculptedIds } from './models.ts';
import type { Model } from './models.ts';
import { isCalm } from './motion.ts';
import { bend, bendsOf, poseOf, setBends, Spring, strikeOf, styles } from './strikes.ts';
import type { Bends, Necks, Pose, Shape, Strikes } from './strikes.ts';
import { hexToWorld } from './units.ts';

const SCALE = 0.8;
const LANDING = 0.45;
const UNLEASH = 0.75;
const IDLE_TURN = 14;
const QUICK_TURN = 35;
const STICKY = '#c49ae8';
const mouths: Record<DragonId, THREE.Vector3> = {
  okibi: new THREE.Vector3(0, 1.45, 1.25),
  shizuku: new THREE.Vector3(0, 1.35, 1.25),
  hibana: new THREE.Vector3(0, 2.25, 0.45),
  ishigaki: new THREE.Vector3(0, 0.9, 1.6),
  wakaba: new THREE.Vector3(0, 1.75, 1.25),
  hayate: new THREE.Vector3(0, 2.1, 1.2),
  tsubame: new THREE.Vector3(0, 1.62, 1.5),
  tsurara: new THREE.Vector3(0, 2.3, 1.95),
  dokunuma: new THREE.Vector3(0, 1, 1.4),
  kurogane: new THREE.Vector3(0, 1.2, 1.9),
  tsukikage: new THREE.Vector3(0, 2.15, 1.1),
  sango: new THREE.Vector3(0, 2.25, 1.2),
  sabi: new THREE.Vector3(0, 0.75, 2.1),
  hotaru: new THREE.Vector3(0, 1.4, 1.25),
  kazan: new THREE.Vector3(0, 2.25, 2),
  inazuma: new THREE.Vector3(0, 2.4, 1.55),
  shikkoku: new THREE.Vector3(0, 1.35, 2.15),
  kodama: new THREE.Vector3(0, 2.4, 1.95),
  kitsunebi: new THREE.Vector3(0, 1.62, 1.6),
  tatsuko: new THREE.Vector3(0, 2, 0.95),
  ibuki: new THREE.Vector3(0, 1.75, 1.65),
  suigin: new THREE.Vector3(0, 2.9, 1.55),
  ryusei: new THREE.Vector3(-0.1, 3.05, 1.75),
  gaikotsu: new THREE.Vector3(0, 2.5, 2.1),
  kagami: new THREE.Vector3(0, 2.4, 1.85),
  nichirin: new THREE.Vector3(0, 2.4, 2.05),
  kurayami: new THREE.Vector3(0, 2.4, 2),
  enishi: new THREE.Vector3(-0.1, 3.3, 1.6),
  kinoko: new THREE.Vector3(0, 1.25, 1.25),
  kiba: new THREE.Vector3(0, 1.5, 2.2),
  kumo: new THREE.Vector3(0, 1.15, 1.65),
  renge: new THREE.Vector3(0, 2.05, 1.35),
  mogura: new THREE.Vector3(0, 1.35, 1.9),
  taiko: new THREE.Vector3(0, 2.05, 1.25),
  mamori: new THREE.Vector3(0, 1.65, 1.6),
  goshiki: new THREE.Vector3(0, 2.05, 1.75),
  iai: new THREE.Vector3(0, 2.2, 1.6),
  kogane: new THREE.Vector3(0, 2.05, 1.25),
  toki: new THREE.Vector3(0.1, 2.7, 1.3),
  suzaku: new THREE.Vector3(0, 2.65, 1.65),
};

interface Sculpture {
  mouth: THREE.Vector3;
  light: Light;
}

const sculptures: Record<(typeof sculptedIds)[number], Sculpture> = {
  okibi: { mouth: new THREE.Vector3(-0.1, 1.95, 1), light: { stars: '#ffeec9', edge: '#ffc48a' } },
  shizuku: { mouth: new THREE.Vector3(0.04, 1.67, 1.27), light: { stars: '#dff6ff', edge: '#8fd8ff' } },
  hibana: { mouth: new THREE.Vector3(0.2, 1.9, 1.3), light: { stars: '#cfe9ff', edge: '#5fd0ff' } },
  ishigaki: { mouth: new THREE.Vector3(0, 1.2, 1.65), light: { stars: '#ffe6b0', edge: '#c9b98a' } },
  wakaba: { mouth: new THREE.Vector3(0.15, 1.6, 0.68), light: { stars: '#f4ffc9', edge: '#c8f08a' } },
  hayate: { mouth: new THREE.Vector3(0, 1.88, 1.49), light: { stars: '#ffffff', edge: '#bfe2ff' } },
  tsurara: { mouth: new THREE.Vector3(0.03, 1.88, 0.82), light: { stars: '#ffffff', edge: '#bdeaff' } },
  dokunuma: { mouth: new THREE.Vector3(0, 1.29, 1.48), light: { stars: '#eac2ff', edge: '#b06cff' } },
  kurogane: { mouth: new THREE.Vector3(0, 1.78, 1.38), light: { stars: '#ffd9a8', edge: '#c98a55' } },
  tsukikage: { mouth: new THREE.Vector3(0.02, 2.03, 0.6), light: { stars: '#fff6d8', edge: '#dccbff' } },
  sango: { mouth: new THREE.Vector3(-0.36, 1.78, 0.77), light: { stars: '#d8fff8', edge: '#ffb8a0' } },
  kazan: { mouth: new THREE.Vector3(0.03, 1.65, 1.34), light: { stars: '#ffd9a0', edge: '#ff7a33' } },
  inazuma: { mouth: new THREE.Vector3(0.29, 1.95, 0.81), light: { stars: '#fff3b8', edge: '#8fdcff' } },
  shikkoku: { mouth: new THREE.Vector3(0.28, 1.25, 1.28), light: { stars: '#e0c4ff', edge: '#8a4dff' } },
  kodama: { mouth: new THREE.Vector3(0.2, 1.75, 1.15), light: { stars: '#fff0a8', edge: '#b9e27a' } },
  tatsuko: { mouth: new THREE.Vector3(-0.12, 1.86, 0.97), light: { stars: '#fff0b8', edge: '#8ff0c4' } },
  tsubame: { mouth: new THREE.Vector3(0, 1.81, 1.44), light: { stars: '#ffffff', edge: '#9fc0ff' } },
  sabi: { mouth: new THREE.Vector3(0, 1.24, 2.07), light: { stars: '#ffd9a8', edge: '#e08a3c' } },
  hotaru: { mouth: new THREE.Vector3(0, 1.6, 1.48), light: { stars: '#f4ffb0', edge: '#c4f23a' } },
  kitsunebi: { mouth: new THREE.Vector3(0, 1.8, 1.82), light: { stars: '#c9f4ff', edge: '#5fb6ff' } },
  ibuki: { mouth: new THREE.Vector3(0, 1.65, 1.73), light: { stars: '#d8fff2', edge: '#9dffe0' } },
  kagami: { mouth: new THREE.Vector3(0, 2.09, 1.35), light: { stars: '#ffffff', edge: '#a9d2ff' } },
  enishi: { mouth: new THREE.Vector3(-0.02, 2.16, 1.22), light: { stars: '#ffd0d6', edge: '#ff8a96' } },
  suigin: { mouth: new THREE.Vector3(-0.13, 1.87, 0.98), light: { stars: '#dffaff', edge: '#c4e6ff' } },
  ryusei: { mouth: new THREE.Vector3(-0.32, 1.75, 1.11), light: { stars: '#ffe9b8', edge: '#ffc890' } },
  gaikotsu: { mouth: new THREE.Vector3(-0.02, 2.2, 0.36), light: { stars: '#c8ffe6', edge: '#6fe8b4' } },
  nichirin: { mouth: new THREE.Vector3(0.12, 2.02, 0.8), light: { stars: '#fff3c4', edge: '#ffd27a' } },
  kurayami: { mouth: new THREE.Vector3(0, 2, 0.61), light: { stars: '#f0d8ff', edge: '#a050ff' } },
  kinoko: { mouth: new THREE.Vector3(-0.19, 1.23, 1.62), light: { stars: '#fff0c4', edge: '#ffb078' } },
  kiba: { mouth: new THREE.Vector3(-0.22, 1.62, 1.53), light: { stars: '#fff1d6', edge: '#e0808a' } },
  mamori: { mouth: new THREE.Vector3(-0.23, 1.76, 0.93), light: { stars: '#fff3cf', edge: '#ffb39a' } },
  suzaku: { mouth: new THREE.Vector3(0, 1.7, 1.73), light: { stars: '#ffe7a8', edge: '#ff8a4a' } },
  iai: { mouth: new THREE.Vector3(0, 1.19, 1.79), light: { stars: '#ffffff', edge: '#c3cbe0' } },
  taiko: { mouth: new THREE.Vector3(-0.08, 1.66, 0.91), light: { stars: '#ffe9b0', edge: '#8fb4ff' } },
  mogura: { mouth: new THREE.Vector3(0, 1.08, 1.59), light: { stars: '#ffe2c0', edge: '#d09a70' } },
  kumo: { mouth: new THREE.Vector3(0, 1.2, 1.68), light: { stars: '#e6dcff', edge: '#a98cff' } },
  renge: { mouth: new THREE.Vector3(0, 2.02, 1.04), light: { stars: '#ffe6ef', edge: '#ff9cc0' } },
  goshiki: { mouth: new THREE.Vector3(0.07, 1.82, 1.81), light: { stars: '#ffffff', edge: '#d9c8ff' } },
  kogane: { mouth: new THREE.Vector3(-0.48, 1.38, 1.07), light: { stars: '#fff3b8', edge: '#ffcf5a' } },
  toki: { mouth: new THREE.Vector3(-0.03, 2.12, 0.79), light: { stars: '#d8f8ff', edge: '#8fdcf4' } },
};

const shadowShape = new THREE.CircleGeometry(0.88, 20).rotateX(-Math.PI / 2);
const cache = new Map<DragonId, BakedModel>();

function bakedOf(id: DragonId): BakedModel {
  const known = cache.get(id);
  if (known) return known;
  const baked = bake({ ...dragonModels, ...youngModels, ...fabledModels, ...wildModels, ...mythicModels }[id]());
  cache.set(id, baked);
  return baked;
}

function sculptureOf(id: DragonId): Sculpture | null {
  return (sculptures as Partial<Record<DragonId, Sculpture>>)[id] ?? null;
}

export function prepareDragon(id: DragonId): void {
  if (!readyModel(id)) bakedOf(id);
}

export function uploadDragon(id: DragonId, renderer: THREE.WebGLRenderer): boolean {
  const model = readyModel(id);
  if (model) for (const texture of [model.map, model.mask]) renderer.initTexture(texture);
  return model !== null;
}

function shapeOf(id: DragonId, mouth: THREE.Vector3, geometries: readonly THREE.BufferGeometry[]): Shape {
  const box = new THREE.Box3();
  for (const geometry of geometries) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return { mouth, span: Math.max(box.max.x, -box.min.x), tail: -box.min.z, wings: styles[id].wings ? 1 : 0 };
}

const angleTo = (wanted: number, now: number): number => Math.atan2(Math.sin(wanted - now), Math.cos(wanted - now));

export class DragonView {
  readonly id: DragonId;
  readonly object = new THREE.Group();
  private readonly stand = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly shadow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly materials: THREE.Material[] = [];
  private readonly sculpture: Sculpture | null;
  private readonly sky: Celestial | null = null;
  private statue: { mesh: THREE.Mesh; model: Model } | null = null;
  private readonly shape: Shape;
  private readonly bends: Bends;
  private strikes: Strikes;
  private readonly heading = new Spring();
  private target = 0;
  private fury = 0;
  private landing = LANDING;
  private breath = 0;
  private readonly rhythm = Math.random() * 6;
  private pace = 1;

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
    this.body.rotation.order = 'YXZ';
    this.stand.add(this.body);
    this.shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({ color: '#2f3d22', transparent: true, opacity: 0.32, depthWrite: false }));
    this.shadow.position.y = 0.04;
    this.object.add(this.shadow, this.stand);
    this.object.scale.setScalar(SCALE);
  }

  private addSculpted(model: Model, { light }: Sculpture): Celestial {
    const sky = celestial(model, light, this.bends);
    this.statue = { mesh: new THREE.Mesh(model.geometry, sky.material), model };
    this.body.add(this.statue.mesh);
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

  renewed(): DragonView {
    if (this.sky || !readyModel(this.id)) return this;
    const next = new DragonView(this.id);
    next.object.position.copy(this.object.position);
    next.heading.value = this.heading.value;
    next.target = this.target;
    next.strikes = this.strikes;
    next.fury = this.fury;
    next.landing = this.landing;
    this.object.parent?.add(next.object);
    this.dispose();
    next.update(0, 0);
    return next;
  }

  get isBusy(): boolean {
    return this.fury > 0 || this.landing > 0 || this.strikes.some(({ isAtRest }) => !isAtRest);
  }

  standBack(isFar: boolean): void {
    if (this.statue) this.statue.mesh.geometry = this.statue.model[isFar ? 'far' : 'geometry'];
  }

  grow(size: number): void {
    this.object.scale.setScalar(SCALE * size);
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

  dull(isDulled: boolean): void {
    if (isDulled === (this.pace < 1)) return;
    this.pace = isDulled ? 1 - VIAL.percent / 100 : 1;
    for (const material of this.materials as (THREE.MeshLambertMaterial | THREE.MeshBasicMaterial)[]) material.color.set(isDulled ? STICKY : '#ffffff');
  }

  face(point: THREE.Vector3): void {
    this.target = Math.atan2(point.x - this.object.position.x, point.z - this.object.position.z);
  }

  aim(point: THREE.Vector3 | null, delay = 0): void {
    if (isCalm()) return;
    if (point) this.face(point);
    for (const strike of this.strikes) strike.aim(point && delay * this.pace);
  }

  attack(point: THREE.Vector3): void {
    this.face(point);
    if (!isCalm()) for (const strike of this.strikes) strike.fire();
  }

  unleash(): void {
    this.fury = UNLEASH;
  }

  mouth(): THREE.Vector3 {
    const { isFiring } = this.strikes[0];
    const pose = isFiring ? this.take([1, 1, 1], this.target) : this.take(this.stances(), this.heading.value);
    this.object.updateMatrixWorld(true);
    const mouth = this.body.localToWorld(bend(this.shape.mouth.clone(), this.shape, pose, [pose.neck, pose.neck, pose.neck]));
    if (isFiring) this.take(this.stances(), this.heading.value);
    return mouth;
  }

  update(elapsed: number, time: number): void {
    const rate = this.strikes[0].isAtRest ? IDLE_TURN : QUICK_TURN;
    this.heading.follow(angleTo(this.target, this.heading.value), rate, elapsed);
    this.landing = Math.max(0, this.landing - elapsed);
    this.fury = Math.max(0, this.fury - elapsed);
    for (const strike of this.strikes) strike.advance(elapsed * this.pace);
    if (this.sky) {
      this.sky.fury.value = this.rage;
      if (!isCalm()) this.sky.time.value = time + this.rhythm;
    }
    this.breath = Math.sin(time * 2.6 + this.rhythm) * 0.025;
    this.take(this.stances(), this.heading.value);
  }

  private get rage(): number {
    return Math.sin((this.fury / UNLEASH) * Math.PI);
  }

  private stances(): Necks {
    const [middle, left = middle, right = left] = this.strikes;
    return [middle.value, left.value, right.value];
  }

  private take(stances: Necks, heading: number): Pose {
    const { rage } = this;
    const { gesture } = styles[this.id];
    const whole = poseOf(gesture, stances[0], rage);
    const pose = isCalm() ? { ...poseOf(gesture, 0), pitch: whole.pitch, lift: whole.lift } : whole;
    const neckAt = (stance: number): number => (stance === stances[0] || isCalm() ? pose.neck : poseOf(gesture, stance, rage).neck);
    setBends(this.bends, pose, [pose.neck, neckAt(stances[1]), neckAt(stances[2])]);
    const fall = (this.landing / LANDING) ** 2;
    const lift = fall * 5 + pose.lift;
    this.stand.position.set(Math.sin(heading) * pose.lunge, lift, Math.cos(heading) * pose.lunge);
    this.body.rotation.set(pose.pitch, heading, pose.roll);
    const swell = 1 + rage * 0.35;
    const width = (1 - this.breath + pose.squash * 0.5) * swell;
    this.body.scale.set(width, (1 + this.breath - pose.squash) * swell, width);
    this.shadow.position.set(this.stand.position.x, 0.04, Math.cos(heading) * pose.lunge);
    this.shadow.scale.setScalar(1 - Math.min(0.6, fall * 0.6 + pose.lift * 0.23));
    return pose;
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const material of [...this.materials, this.shadow.material]) material.dispose();
  }
}
