import type { DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { dragonModels } from '../models/roster.ts';
import { bake, glowMaterial, litMaterial } from './bake.ts';
import type { BakedModel } from './bake.ts';
import { hexToWorld } from './units.ts';

const SCALE = 0.8;
const LANDING = 0.45;
const STRIKE = 0.32;
const mouths: Record<DragonId, THREE.Vector3> = {
  okibi: new THREE.Vector3(0, 1.45, 1.25),
  shizuku: new THREE.Vector3(0, 1.35, 1.25),
  hibana: new THREE.Vector3(0, 2.25, 0.45),
};
const cache = new Map<DragonId, BakedModel>();

function modelOf(id: DragonId): BakedModel {
  const known = cache.get(id);
  if (known) return known;
  const baked = bake(dragonModels[id]());
  cache.set(id, baked);
  return baked;
}

export class DragonView {
  readonly id: DragonId;
  readonly object = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private heading = 0;
  private wanted = 0;
  private strike = 0;
  private landing = LANDING;
  private readonly rhythm = Math.random() * 6;

  constructor(id: DragonId) {
    this.id = id;
    const model = modelOf(id);
    const lit = new THREE.Mesh(model.lit, litMaterial());
    lit.castShadow = true;
    this.body.add(lit);
    this.materials.push(lit.material);
    if (model.glow) {
      const glow = new THREE.Mesh(model.glow, glowMaterial());
      this.body.add(glow);
      this.materials.push(glow.material);
    }
    this.object.add(this.body);
    this.object.scale.setScalar(SCALE);
  }

  moveTo(hex: Hex): void {
    this.object.position.copy(hexToWorld(hex));
  }

  ghost(allowed: boolean): void {
    for (const material of this.materials as (THREE.MeshLambertMaterial | THREE.MeshBasicMaterial)[]) {
      material.transparent = true;
      material.opacity = 0.75;
      material.color.set(allowed ? '#ffffff' : '#ff8a80');
    }
    this.landing = 0;
  }

  face(point: THREE.Vector3): void {
    this.wanted = Math.atan2(point.x - this.object.position.x, point.z - this.object.position.z);
  }

  attack(point: THREE.Vector3): void {
    this.face(point);
    this.heading = this.wanted;
    this.strike = STRIKE;
  }

  mouth(): THREE.Vector3 {
    this.body.rotation.y = this.heading;
    this.object.updateMatrixWorld(true);
    return this.body.localToWorld(mouths[this.id].clone());
  }

  update(elapsed: number, time: number): void {
    const turn = Math.atan2(Math.sin(this.wanted - this.heading), Math.cos(this.wanted - this.heading));
    this.heading += turn * Math.min(1, elapsed * 10);
    this.landing = Math.max(0, this.landing - elapsed);
    this.strike = Math.max(0, this.strike - elapsed);
    const fall = this.landing / LANDING;
    const hit = Math.sin((this.strike / STRIKE) * Math.PI);
    const breath = Math.sin(time * 2.6 + this.rhythm) * 0.025;
    this.body.rotation.set(hit * 0.16, this.heading, 0);
    this.body.position.set(Math.sin(this.heading) * hit * 0.3, fall * fall * 5, Math.cos(this.heading) * hit * 0.3);
    this.body.scale.set(1 - breath, 1 + breath + hit * 0.05, 1 - breath);
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const material of this.materials) material.dispose();
  }
}
