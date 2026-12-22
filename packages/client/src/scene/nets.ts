import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { isCalm } from './motion.ts';

const SIZE = 64;
const MESHES = 4;
const RADIUS = 1.12;
const HEIGHT = 1.75;
const FLIGHT = 0.3;
const ARC = 1.6;
const OPENING = 0.18;
const CALL_RADIUS = 1.35;

interface Net {
  object: THREE.Group;
  dome: THREE.Mesh;
  call: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
}

function drawMesh(): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const cell = SIZE / 2;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const [x, y] = [i % SIZE, Math.trunc(i / SIZE)];
    const away = Math.min(Math.abs((((x + y) % cell) + cell) % cell - cell / 2), Math.abs((((x - y) % cell) + cell) % cell - cell / 2));
    const light = Math.round(255 * (1 - away * 0.12));
    data.set([light, light, light, away < 3.4 ? 255 : 0], i * 4);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(MESHES * 2, MESHES);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export class Nets {
  readonly object = new THREE.Group();
  private readonly nets = new Map<DragonId, Net>();
  private readonly shape = new THREE.SphereGeometry(RADIUS, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, HEIGHT / RADIUS, 1);
  private readonly rope = new THREE.MeshLambertMaterial({ map: drawMesh(), color: '#f0dfb4', emissive: '#6b5a34', alphaTest: 0.5, side: THREE.DoubleSide });
  private readonly circle = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  private readonly light = new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });

  has(dragon: DragonId): boolean {
    return this.nets.has(dragon);
  }

  cast(dragon: DragonId, from: THREE.Vector3, to: THREE.Vector3): void {
    this.remove(dragon);
    const object = new THREE.Group();
    const dome = new THREE.Mesh(this.shape, this.rope);
    const call = new THREE.Mesh(this.circle, this.light);
    call.position.y = 0.08;
    call.renderOrder = 7;
    object.add(dome, call);
    this.object.add(object);
    this.nets.set(dragon, { object, dome, call, from: from.clone(), to: to.clone(), age: 0 });
    this.settle(this.nets.get(dragon)!, 0);
  }

  remove(dragon: DragonId): boolean {
    const net = this.nets.get(dragon);
    if (!net) return false;
    net.object.removeFromParent();
    return this.nets.delete(dragon);
  }

  clear(): void {
    for (const dragon of [...this.nets.keys()]) this.remove(dragon);
  }

  update(elapsed: number, time: number): void {
    for (const net of this.nets.values()) {
      net.age += elapsed;
      this.settle(net, time);
    }
  }

  private settle({ object, dome, call, from, to, age }: Net, time: number): void {
    const flight = isCalm() ? 1 : Math.min(1, age / FLIGHT);
    const opening = isCalm() ? 1 : THREE.MathUtils.clamp((age - FLIGHT * 0.6) / OPENING, 0, 1);
    object.position.lerpVectors(from, to, flight);
    object.position.y += Math.sin(flight * Math.PI) * ARC;
    dome.scale.setScalar(0.3 + 0.7 * opening);
    dome.rotation.y = (1 - flight) * 9 + (isCalm() ? 0 : Math.sin(time * 13) * 0.05);
    const beat = isCalm() ? 0 : (time * 1.6) % 1;
    call.visible = flight === 1;
    call.scale.setScalar(CALL_RADIUS * (1 + beat * 0.35));
  }
}
