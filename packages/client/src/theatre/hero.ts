import * as THREE from 'three';
import type { Game } from '../game.ts';
import { DragonView } from '../scene/dragons.ts';
import { homeDragon, modelOf } from '../scene/models.ts';
import { isCalm } from '../scene/motion.ts';
import { isPage } from '../scene/pictures.ts';
import type { HeroRoom } from './view.ts';

const NEARNESS = 0.4;
const PROFILE = -1.05;
const FILL = 0.8;

export class Hero {
  private readonly game: Game;
  private readonly size = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), PROFILE);
  private view: DragonView | null = null;
  private wait = 0.2;
  private nextTry = 0;

  constructor(game: Game) {
    this.game = game;
  }

  update(elapsed: number, time: number, room: HeroRoom | null): void {
    if (room && !this.view && time >= this.nextTry && (!isPage || document.readyState === 'complete')) this.arrive(time);
    if (!this.view) return;
    this.view.object.visible = room !== null;
    if (!room) return;
    this.view.update(isCalm() ? 1 : elapsed, isCalm() ? 0 : time);
    this.settle(this.view.object, room);
  }

  private arrive(time: number): void {
    this.nextTry = time + this.wait;
    this.wait *= 1.6;
    if (!modelOf(homeDragon)) return;
    const view = new DragonView(homeDragon);
    view.object.children[0]!.visible = false;
    view.object.quaternion.copy(this.turn);
    const box = new THREE.Box3().setFromObject(view.object, true);
    box.getSize(this.size);
    box.getCenter(this.center);
    this.size.divide(view.object.scale);
    this.center.divide(view.object.scale);
    this.game.stage.scene.add(view.object);
    this.view = view;
  }

  private settle(object: THREE.Object3D, room: HeroRoom): void {
    const { width, height } = room.screen;
    const { camera } = this.game.rig;
    const distance = this.game.rig.reach * NEARNESS;
    const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360) * distance) / height;
    const scale = Math.min(room.width / this.size.x, room.height / this.size.y) * FILL * pixel;
    object.scale.setScalar(scale);
    object.position
      .set((room.x - width / 2) * pixel - this.center.x * scale, (height / 2 - room.y) * pixel - this.center.y * scale, -distance)
      .applyMatrix4(camera.matrixWorld);
    object.quaternion.copy(camera.quaternion).multiply(this.turn);
  }
}
