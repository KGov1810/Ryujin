import { CELL_LENGTH, enemies, enemyPosition } from '@ryujin/sim';
import type { Battle, Enemy, EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { V, curvedCone, mesh, solid } from '../models/parts.ts';
import { bake } from './bake.ts';
import { glider } from './glider.ts';
import { clock, hunterMaterial } from './hunters.ts';
import { huntsman } from './huntsman.ts';
import { modelOf, readyModel } from './models.ts';
import type { HunterName } from './models.ts';
import { isCalm } from './motion.ts';
import { toWorld } from './units.ts';

const CAPACITY = 200;
const GROUND = -0.12;
const ALTITUDE = 1.15;
const CELL_WIDTH = 1.732;
const AURA_HEIGHT = 0.06;
const SIZE = 1.2;
const LEAN = 0.45;
const kinds = Object.keys(enemies) as EnemyKind[];
const downloaded: HunterName[] = ['soldier', 'runner', 'swarm', 'bearer', 'healer', 'colossus'];
const barHeights: Record<EnemyKind, number> = { soldier: 1.65, runner: 1.5, swarm: 1.05, glider: 1.5, bearer: 1.65, healer: 1.6, colossus: 2.9, huntsman: 3.6 };
const paces: Record<EnemyKind, number> = { soldier: 130, runner: 190, swarm: 130, glider: 400, bearer: 130, healer: 130, colossus: 210, huntsman: 190 };
const widths: Partial<Record<EnemyKind, number>> = { colossus: 1.9, huntsman: 2.3 };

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

const builders: Record<Exclude<EnemyKind, 'glider'>, () => THREE.Group> = { soldier, runner, swarm: hound, bearer, healer, colossus, huntsman };

const SLIDE = 0.3;
const JUMP = 400;
const GHOST = new THREE.Color(0.35, 2.1, 1.25);
const FROZEN = new THREE.Color(1.1, 1.9, 2.8);
const STUNNED = new THREE.Color(1.9, 1.7, 0.7);

export class EnemyCrowd {
  readonly object = new THREE.Group();
  private readonly bodies: Record<EnemyKind, THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>;
  private readonly missing = new Set<HunterName>(downloaded);
  private readonly shadows: THREE.InstancedMesh;
  private readonly auras: THREE.InstancedMesh;
  private readonly barBack: THREE.InstancedMesh;
  private readonly barFill: THREE.InstancedMesh;
  private readonly previous = new Map<number, number>();
  private readonly flashes = new Map<number, number>();
  private readonly flying = new Set<number>();
  private readonly iced = new Set<number>();
  private readonly slides = new Map<number, { offset: number; left: number }>();
  land: (x: number, z: number) => number = () => GROUND;

  constructor() {
    const crowd = (kind: EnemyKind) => {
      const shape = kind === 'glider' ? glider() : bake(builders[kind]()).lit;
      shape.setAttribute('stride', new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1));
      return new THREE.InstancedMesh(shape, hunterMaterial(kind, null, kind !== 'glider'), CAPACITY);
    };
    this.bodies = Object.fromEntries(kinds.map((kind) => [kind, crowd(kind)])) as typeof this.bodies;
    const disc = new THREE.CircleGeometry(0.26, 12).rotateX(-Math.PI / 2);
    this.shadows = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#3a3020', transparent: true, opacity: 0.28, depthWrite: false }), CAPACITY);
    const bar = new THREE.PlaneGeometry(1, 1);
    this.barBack = new THREE.InstancedMesh(bar, new THREE.MeshBasicMaterial({ color: '#1e2233', depthTest: false, transparent: true }), CAPACITY);
    this.barFill = new THREE.InstancedMesh(bar, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), CAPACITY);
    this.auras = new THREE.InstancedMesh(new THREE.RingGeometry(0.93, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1fc97a', transparent: true, opacity: 0.75, depthWrite: false }), CAPACITY);
    this.barBack.renderOrder = 5;
    this.barFill.renderOrder = 6;
    const all = [...Object.values(this.bodies), this.shadows, this.auras, this.barBack, this.barFill];
    for (const instances of all) Object.assign(instances, { frustumCulled: false, count: 0 });
    this.object.add(...all);
  }

  clear(): void {
    this.flashes.clear();
    this.iced.clear();
    this.slides.clear();
  }

  remember(battle: Battle): void {
    this.previous.clear();
    this.flying.clear();
    for (const enemy of battle.enemies) {
      this.previous.set(enemy.id, enemy.progress);
      if (enemies[enemy.kind].flies) this.flying.add(enemy.id);
    }
  }

  follow(battle: Battle): void {
    for (const { id, progress } of battle.enemies) {
      const before = this.previous.get(id);
      if (before === undefined || Math.abs(before - progress) < JUMP) continue;
      this.slides.set(id, { offset: before - progress + this.slideOf(id), left: SLIDE });
      this.previous.set(id, progress);
    }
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
  }

  ice(id: number): void {
    this.iced.add(id);
  }

  heightOf(id: number): number {
    return this.flying.has(id) ? ALTITUDE : 0;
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
      body.geometry.setAttribute('stride', before.getAttribute('stride'));
      body.material = hunterMaterial(kind, model);
      before.dispose();
      material.dispose();
    }
  }

  private request(counts: Record<EnemyKind, number>): void {
    for (const kind of this.missing) if (counts[kind] > 0 && this.bodies[kind].count === 0) modelOf(kind);
  }

  private altitudeOf({ kind }: Enemy): number {
    return enemies[kind].flies ? ALTITUDE : 0;
  }

  update(battle: Battle, alpha: number, elapsed: number, time: number, camera: THREE.Camera): void {
    const counts = Object.fromEntries(kinds.map((kind) => [kind, 0])) as Record<EnemyKind, number>;
    this.upgrade();
    const calm = isCalm();
    if (!calm) clock.value = time;
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const size = V(SIZE, SIZE, SIZE);
    const lean = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -LEAN);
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
      const width = widths[enemy.kind] ?? 1;
      matrix.makeScale(width, 1, width).setPosition(at.x, (altitude > 0 ? this.land(at.x, at.z) : GROUND) + 0.02, at.z);
      this.shadows.setMatrixAt(index, matrix);
      const stride = progress / paces[enemy.kind] + enemy.id;
      const hop = altitude > 0 ? altitude + (calm ? 0 : Math.sin(time * 2 + enemy.id) * 0.08) : calm ? 0 : Math.abs(Math.sin(stride)) * 0.09;
      turn.setFromAxisAngle(up, Math.atan2(direction.x, direction.z)).premultiply(lean);
      const body = this.bodies[enemy.kind];
      const slot = counts[enemy.kind]++;
      body.setMatrixAt(slot, matrix.compose(V(at.x, at.y + hop, at.z), turn, size));
      body.geometry.getAttribute('stride').setX(slot, calm ? 0 : stride);
      const flash = this.flashes.get(enemy.id) ?? 0;
      const pulse = calm ? 0 : Math.sin(time * 14 + enemy.id);
      if (enemy.stunTicks === 0) this.iced.delete(enemy.id);
      if (flash > 0) color.setRGB(2.6, 2.4, 2.2);
      else if (enemy.stunTicks > 0) color.copy(this.iced.has(enemy.id) ? FROZEN : STUNNED);
      else if (enemy.burnTicks > 0) color.setRGB(2.3, 1.4 + pulse * 0.55, 0.45);
      else if (enemy.poisonTicks > 0) color.setRGB(1.35, 0.6 + pulse * 0.2, 2.2);
      else if (enemy.slowTicks > 0) color.setRGB(0.5, 1.25, 2.1);
      else color.setRGB(1, 1, 1);
      body.setColorAt(slot, color);
      if (flash > 0) this.flashes.set(enemy.id, flash - elapsed);
      const { heal } = enemies[enemy.kind];
      if (heal) {
        const phase = (((battle.tick + enemy.id) % heal.every) + alpha) / heal.every;
        const radius = heal.range * CELL_WIDTH * (0.2 + phase * 1.6);
        if (phase < 0.5) this.auras.setMatrixAt(auras++, matrix.compose(V(at.x, AURA_HEIGHT, at.z), new THREE.Quaternion(), V(radius, 1, radius)));
      }
      if (enemy.health >= enemy.maxHealth || enemies[enemy.kind].net) return;
      const ratio = Math.max(0.04, enemy.health / enemy.maxHealth);
      const height = barHeights[enemy.kind];
      const top = V(at.x, at.y + altitude + height * Math.cos(LEAN), at.z - height * Math.sin(LEAN));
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
      body.geometry.getAttribute('stride').setX(slot, 0);
      body.setColorAt(slot, GHOST);
    }
    this.settle(elapsed);
    this.request(counts);
    for (const kind of kinds) {
      this.commit(this.bodies[kind], counts[kind]);
      this.bodies[kind].geometry.getAttribute('stride').needsUpdate = true;
    }
    this.commit(this.shadows, battle.enemies.length);
    this.commit(this.auras, auras);
    this.commit(this.barBack, bars);
    this.commit(this.barFill, bars);
  }

  private commit(instances: THREE.InstancedMesh, count: number): void {
    instances.count = count;
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
  }
}
