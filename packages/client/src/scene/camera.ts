import { fromOffset } from '@ryujin/sim';
import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { SCENERY } from './backdrop.ts';
import { isCalm } from './motion.ts';
import { hexToWorld } from './units.ts';

export interface Insets {
  top: number;
  bottom: number;
  right?: number;
}

export const TILT = 1.07;
const MIN_ZOOM = 0.45;
const TREMOR = 26;
const CLOSE_UP = 60;

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  private readonly bounds = new THREE.Box3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly home = new THREE.Vector3();
  private readonly pan = new THREE.Vector3();
  private distance = 20;
  private zoom = 1;
  private shake = 0;
  private size = { width: 1, height: 1 };

  constructor(level: Level) {
    this.camera.layers.enable(SCENERY);
    this.frame(level);
  }

  frame({ columns, rows }: Level): void {
    const corners = [fromOffset(0, 0), fromOffset(columns - 1, 1), fromOffset(0, rows - 1), fromOffset(columns - 1, rows - 1)];
    this.bounds.setFromPoints(corners.map((hex) => hexToWorld(hex))).expandByVector(new THREE.Vector3(0.95, 0, 0.95));
    this.pan.set(0, 0, 0);
    this.zoom = 1;
  }

  fit(width: number, height: number, insets: Insets): void {
    this.size = { width, height };
    this.camera.aspect = width / height;
    this.camera.clearViewOffset();
    this.bounds.getCenter(this.home);
    this.distance = 20;
    const zoom = this.zoom;
    this.zoom = 1;
    const wanted = { top: 1 - (2 * insets.top) / height, bottom: -1 + (2 * insets.bottom) / height };
    for (let i = 0; i < 12; i++) {
      this.apply();
      const seen = this.project();
      const scale = Math.max((seen.max.x - seen.min.x) / 1.98, (seen.max.y - seen.min.y) / (wanted.top - wanted.bottom));
      const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.distance;
      this.home.z -= (((seen.max.y + seen.min.y) / 2 - (wanted.top + wanted.bottom) / 2) * half) / Math.sin(TILT);
      this.distance *= scale;
    }
    this.zoom = zoom;
    this.update(0);
  }

  get reach(): number {
    return this.distance * this.zoom;
  }

  get isFar(): boolean {
    return this.size.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.reach) < CLOSE_UP;
  }

  drag(dx: number, dy: number): void {
    const scale = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.distance * this.zoom) / this.size.height;
    this.pan.x -= dx * scale;
    this.pan.z -= (dy * scale) / Math.sin(TILT);
    this.clamp();
  }

  zoomBy(factor: number): void {
    this.zoom = Math.min(1, Math.max(MIN_ZOOM, this.zoom / factor));
    this.clamp();
  }

  jolt(seconds = 0.3): void {
    if (!isCalm()) this.shake = Math.max(this.shake, seconds);
  }

  settle(): void {
    this.shake = 0;
  }

  update(elapsed: number): void {
    this.shake = Math.max(0, this.shake - elapsed);
    this.apply();
    this.tremble();
  }

  private tremble(): void {
    if (this.shake === 0) {
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      return;
    }
    const { width, height } = this.size;
    const force = this.shake * TREMOR;
    this.camera.setViewOffset(width, height, Math.round(Math.sin(this.shake * 90) * force), Math.round(Math.cos(this.shake * 70) * force), width, height);
  }

  groundPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    const pointer = new THREE.Vector2((clientX / this.size.width) * 2 - 1, 1 - (clientY / this.size.height) * 2);
    this.raycaster.setFromCamera(pointer, this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
  }

  toScreen(world: THREE.Vector3): { x: number; y: number } {
    const p = world.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.width, y: ((1 - p.y) / 2) * this.size.height };
  }

  private clamp(): void {
    const room = (1 - this.zoom) * 9;
    this.pan.x = THREE.MathUtils.clamp(this.pan.x, -room * 0.7, room * 0.7);
    this.pan.z = THREE.MathUtils.clamp(this.pan.z, -room, room);
  }

  private apply(): void {
    const target = this.home.clone().add(this.pan);
    this.camera.position.set(target.x, Math.sin(TILT) * this.reach, target.z + Math.cos(TILT) * this.reach);
    this.camera.lookAt(target.x, 0, target.z);
    this.camera.updateMatrixWorld();
  }

  private project(): THREE.Box2 {
    const { min, max } = this.bounds;
    const box = new THREE.Box2();
    for (const x of [min.x, max.x]) {
      for (const z of [min.z, max.z]) {
        const p = new THREE.Vector3(x, 0, z).project(this.camera);
        box.expandByPoint(new THREE.Vector2(p.x, p.y));
      }
    }
    return box;
  }
}
