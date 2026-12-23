import type { DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { dragonModels } from '../models/roster.ts';
import { bake, glowMaterial, litMaterial } from './bake.ts';
import type { BakedModel } from './bake.ts';
import { celestial } from './celestial.ts';
import type { Celestial, Light } from './celestial.ts';
import { modelOf, readyModel, sculptedIds } from './models.ts';
import type { Model } from './models.ts';
import { hexToWorld } from './units.ts';

const SCALE = 0.8;
const LANDING = 0.45;
const STRIKE = 0.32;
const UNLEASH = 0.75;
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
  suigin: { mouth: new THREE.Vector3(-0.13, 1.87, 0.98), light: { stars: '#dffaff', edge: '#c4e6ff' } },
  ryusei: { mouth: new THREE.Vector3(-0.32, 1.75, 1.11), light: { stars: '#ffe9b8', edge: '#ffc890' } },
  gaikotsu: { mouth: new THREE.Vector3(-0.02, 2.2, 0.36), light: { stars: '#c8ffe6', edge: '#6fe8b4' } },
  nichirin: { mouth: new THREE.Vector3(0.12, 2.02, 0.8), light: { stars: '#fff3c4', edge: '#ffd27a' } },
  kurayami: { mouth: new THREE.Vector3(0, 2, 0.61), light: { stars: '#f0d8ff', edge: '#a050ff' } },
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
  if (!readyModel(id)) bakedOf(id);
}

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

function sideways(heading: number): number {
  const side = Math.sin(heading) < 0 ? -1 : 1;
  const lean = Math.atan2(Math.cos(heading), Math.abs(Math.sin(heading)));
  return side * (Math.PI / 2 - THREE.MathUtils.clamp(lean, -SIDE_LEAN, SIDE_LEAN));
}

export class DragonView {
  readonly id: DragonId;
  readonly object = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly shadow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly materials: THREE.Material[] = [];
  private readonly sculpture: Sculpture | null;
  private readonly sky: Celestial | null = null;
  private heading = 0;
  private wanted = 0;
  private strike = 0;
  private fury = 0;
  private landing = LANDING;
  private readonly rhythm = Math.random() * 6;

  constructor(id: DragonId) {
    this.id = id;
    const model = modelOf(id);
    this.sculpture = model && sculptureOf(id);
    if (model && this.sculpture) this.sky = this.addSculpted(model, this.sculpture);
    else this.addBaked(id);
    this.heading = this.wanted = this.limit(0);
    this.shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({ color: '#2f3d22', transparent: true, opacity: 0.32, depthWrite: false }));
    this.shadow.position.y = 0.04;
    this.object.add(this.shadow, this.body);
    this.object.scale.setScalar(SCALE);
  }

  private addSculpted(model: Model, { light }: Sculpture): Celestial {
    const sky = celestial(model, light);
    this.body.add(new THREE.Mesh(model.geometry, sky.material));
    this.materials.push(sky.material);
    return sky;
  }

  private addBaked(id: DragonId): void {
    const model = bakedOf(id);
    const lit = new THREE.Mesh(model.lit, litMaterial());
    this.body.add(lit);
    this.materials.push(lit.material);
    if (model.glow) {
      const glow = new THREE.Mesh(model.glow, glowMaterial());
      this.body.add(glow);
      this.materials.push(glow.material);
    }
  }

  get isOutdated(): boolean {
    return !this.sky && modelOf(this.id) !== null;
  }

  renewed(): DragonView {
    if (this.sky || !readyModel(this.id)) return this;
    const next = new DragonView(this.id);
    next.object.position.copy(this.object.position);
    next.wanted = next.limit(this.wanted);
    next.heading = next.limit(this.heading);
    next.strike = this.strike;
    next.fury = this.fury;
    next.landing = this.landing;
    this.object.parent?.add(next.object);
    this.dispose();
    next.update(0, 0);
    return next;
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
    this.wanted = this.limit(Math.atan2(point.x - this.object.position.x, point.z - this.object.position.z));
  }

  private limit(heading: number): number {
    return this.sculpture?.slender ? sideways(heading) : heading;
  }

  attack(point: THREE.Vector3): void {
    this.face(point);
    this.heading = this.wanted;
    this.strike = STRIKE;
  }

  unleash(): void {
    this.fury = UNLEASH;
  }

  mouth(): THREE.Vector3 {
    this.body.rotation.y = this.heading;
    this.object.updateMatrixWorld(true);
    return this.body.localToWorld((this.sculpture?.mouth ?? mouths[this.id]).clone());
  }

  update(elapsed: number, time: number): void {
    const turn = Math.atan2(Math.sin(this.wanted - this.heading), Math.cos(this.wanted - this.heading));
    this.heading += turn * Math.min(1, elapsed * 10);
    this.landing = Math.max(0, this.landing - elapsed);
    this.strike = Math.max(0, this.strike - elapsed);
    this.fury = Math.max(0, this.fury - elapsed);
    const rage = Math.sin((this.fury / UNLEASH) * Math.PI);
    if (this.sky) {
      this.sky.fury.value = rage;
      if (!still.matches) this.sky.time.value = time + this.rhythm;
    }
    const fall = this.landing / LANDING;
    const hit = Math.sin((this.strike / STRIKE) * Math.PI);
    const breath = Math.sin(time * 2.6 + this.rhythm) * 0.025;
    const slender = this.sculpture?.slender === true;
    this.body.rotation.set((slender ? SLENDER_TILT : 0) + hit * 0.16 - rage * 0.3, this.heading + (this.fury / UNLEASH) * Math.PI * 2, 0);
    this.body.position.set(Math.sin(this.heading) * hit * 0.3, fall * fall * 5 + rage * 1.1, Math.cos(this.heading) * hit * 0.3 + (slender ? SLENDER_FORWARD : 0));
    const swell = 1 + rage * 0.35;
    this.shadow.scale.setScalar(1 - Math.min(0.6, fall * fall * 0.6 + rage * 0.25));
    this.body.scale.set((1 - breath) * swell, (1 + breath + hit * 0.05) * swell, (1 - breath) * swell);
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const material of [...this.materials, this.shadow.material]) material.dispose();
  }
}
