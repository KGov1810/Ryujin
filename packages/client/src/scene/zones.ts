import { dragons, PACE, paceOf } from '@ryujin/sim';
import type { Battle, Zone } from '@ryujin/sim';
import * as THREE from 'three';
import { rock } from '../models/parts.ts';
import { isCalm } from './motion.ts';
import { hexToWorld, toWorld } from './units.ts';

const UNIT = 1000;
const GROUND = -0.12;
const SPIKES = 11;
const STONES = 26;
const PATCHES = 24;
const RISE = 5;
const GOLDEN_ANGLE = 2.4;
const FULL_TURN = Math.PI * 2;
const SONG_RADIUS = 1.05;
const HASTE = 1.5;
const SONG = new THREE.Color('#a99bff');
const FURY = new THREE.Color('#5fe8d4');
const BLOOM = new THREE.Color('#ffe04a');
const up = new THREE.Vector3(0, 1, 0);

type Batch = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;

function batch(shape: THREE.BufferGeometry, material: THREE.Material, capacity: number): Batch {
  const instances = new THREE.InstancedMesh(shape, material, capacity);
  instances.count = 0;
  instances.frustumCulled = false;
  return instances;
}

const solidMaterial = (color: string): THREE.Material => new THREE.MeshLambertMaterial({ color, flatShading: true });
const flatMaterial = (color: string, opacity: number): THREE.Material => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

export class Zones {
  readonly object = new THREE.Group();
  private readonly patches = batch(new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2), flatMaterial('#25491a', 0.6), PATCHES);
  private readonly crusts = batch(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2), flatMaterial('#4a160a', 0.85), PATCHES);
  private readonly lavas = batch(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2), flatMaterial('#ff7a1e', 0.95), PATCHES);
  private readonly spikes = batch(new THREE.ConeGeometry(0.12, 0.95, 5).translate(0, 0.47, 0), solidMaterial('#8ccf3f'), PATCHES * SPIKES);
  private readonly stones = batch(rock(new THREE.Vector3(), 0.6, solidMaterial('#8d8479'), 5).geometry, solidMaterial('#9a8f82'), STONES);
  private readonly songs = batch(new THREE.RingGeometry(0.84, 1, 36).rotateX(-Math.PI / 2), flatMaterial('#ffffff', 0.85), PATCHES);
  private readonly batches = [this.patches, this.crusts, this.lavas, this.spikes, this.stones, this.songs];
  private warmingUp = true;
  land: (x: number, z: number) => number = () => GROUND;

  constructor() {
    this.object.add(...this.batches);
  }

  update(battle: Battle, alpha: number, time: number): void {
    for (const instances of this.batches) instances.count = 0;
    for (const zone of battle.zones) {
      const share = Math.min(1, (zone.age + alpha) / RISE, Math.max(0, zone.left - alpha) / RISE);
      if (zone.kind === 'thorns') this.addThorns(zone, share);
      else if (zone.kind === 'lava') this.addLava(zone, share, time);
      else this.addWall(zone, share);
    }
    this.addSongs(battle, time);
    for (const instances of this.batches) {
      instances.visible = instances.count > 0 || this.warmingUp;
      instances.instanceMatrix.needsUpdate = true;
      if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    }
    this.warmingUp = false;
  }

  private put(instances: Batch, at: THREE.Vector3, turn: THREE.Quaternion, size: THREE.Vector3, color?: THREE.Color): void {
    if (instances.count >= instances.instanceMatrix.count) return;
    if (color) instances.setColorAt(instances.count, color);
    instances.setMatrixAt(instances.count++, new THREE.Matrix4().compose(at, turn, size));
  }

  private addLava(zone: Zone, share: number, time: number): void {
    const center = toWorld(zone.at, GROUND);
    const radius = (zone.radius / UNIT) * share;
    const glow = radius * (0.74 + (isCalm() ? 0 : Math.sin(time * 5 + zone.id * GOLDEN_ANGLE) * 0.08));
    const turn = new THREE.Quaternion().setFromAxisAngle(up, zone.id);
    this.put(this.crusts, center.clone().setY(GROUND + 0.03), turn, new THREE.Vector3(radius, 1, radius));
    this.put(this.lavas, center.clone().setY(GROUND + 0.045), turn, new THREE.Vector3(glow, 1, glow));
  }

  private addThorns(zone: Zone, share: number): void {
    const center = toWorld(zone.at, GROUND);
    const radius = zone.radius / UNIT;
    this.put(this.patches, center.clone().setY(GROUND + 0.03), new THREE.Quaternion(), new THREE.Vector3(radius * share, 1, radius * share));
    for (let i = 0; i < SPIKES; i++) {
      const angle = i * GOLDEN_ANGLE + zone.id;
      const away = Math.sqrt((i + 0.5) / SPIKES) * radius * 0.88;
      const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const lean = new THREE.Quaternion().setFromUnitVectors(up, out.clone().multiplyScalar(0.45).add(up).normalize());
      const height = (0.7 + ((i * 7 + zone.id) % 5) * 0.12) * share;
      this.put(this.spikes, center.clone().addScaledVector(out, away), lean, new THREE.Vector3(1, height, 1));
    }
  }

  private addWall(zone: Zone, share: number): void {
    const center = toWorld(zone.at);
    const radius = zone.radius / UNIT;
    for (let i = 0; i < STONES; i++) {
      const angle = (i / STONES) * FULL_TURN;
      const [x, z] = [center.x + Math.cos(angle) * radius, center.z + Math.sin(angle) * radius];
      const size = 0.85 + ((i * 5) % 4) * 0.12;
      const at = new THREE.Vector3(x, this.land(x, z) - 0.9 * (1 - share) + 0.18, z);
      this.put(this.stones, at, new THREE.Quaternion().setFromAxisAngle(up, i * GOLDEN_ANGLE), new THREE.Vector3(size, size * 1.35, size));
    }
  }

  private addSongs(battle: Battle, time: number): void {
    for (const placed of battle.dragons) {
      const isFurious = placed.fury > 0;
      const isHasty = isFurious || battle.haste.ticks > 0;
      const isBlooming = battle.bloom > 0 && dragons[placed.id].power.bloom !== undefined;
      if (!isBlooming && paceOf(battle, placed) === PACE) continue;
      const color = isBlooming ? BLOOM : isFurious ? FURY : SONG;
      const center = hexToWorld(placed.hex);
      const beat = isCalm() ? 0 : Math.sin(time * (isHasty ? 9 : 3) + center.x) * 0.08;
      const radius = SONG_RADIUS + beat;
      const size = new THREE.Vector3(radius, 1, radius);
      const height = this.land(center.x, center.z) + 0.07;
      this.put(this.songs, center.clone().setY(height), new THREE.Quaternion(), size, color);
      if (isHasty) this.put(this.songs, center.clone().setY(height + 0.02), new THREE.Quaternion(), size.clone().multiplyScalar(HASTE).setY(1), color);
    }
  }
}
