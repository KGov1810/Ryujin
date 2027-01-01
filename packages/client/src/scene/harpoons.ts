import { beatOf, breedOf, enemies, enemyPosition, isSheltered, nearestTo, ticksUntilSkill } from '@ryujin/sim';
import type { Battle, BattleEvent, DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { curvedCone, loft, V } from '../models/parts.ts';
import { bake } from './bake.ts';
import { around, between, FULL_TURN, pick } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import type { EnemyCrowd } from './enemies.ts';
import { smooth } from './ground.ts';
import { harpoon } from './harpooner.ts';
import { part } from './huntsman.ts';
import { paint } from './marsh.ts';
import { isCalm } from './motion.ts';
import { hexToWorld, toWorld } from './units.ts';

const AIMING = 34;
const FLIGHT = 5;
const PULL = 0.85;
const STILL = 1.4;
const JERK = 0.2;
const HAND = 1.8;
const CHEST = 0.55;
const SHAFT = 1.3;
const BIG = 1.45;
const DROOP = V(0, -0.79, 0.38);
const RECOVERY = 0.2;
const AIM_LINE = 2;
const TRAIL = 0.05;
const ABOVE_SPELLS = 4.5;
const SPRAY = ['#ffffff', '#bff8f4', '#6fe3df'] as const;
const SCALES = ['#fff3b0', '#ffd84a', '#ff8a5c'] as const;
const SAND = '#f6e6bd';
const COATS: Readonly<Record<DragonId, string>> = {
  okibi: '#ff5a1f',
  shizuku: '#12b7d8',
  hibana: '#3d6bff',
  ishigaki: '#b98a3e',
  wakaba: '#55b52e',
  hayate: '#3fa9e8',
  tsubame: '#2b4fae',
  tsurara: '#4fc3f2',
  dokunuma: '#9a3df0',
  kurogane: '#6d7486',
  tsukikage: '#7d6bea',
  sango: '#ff5c7a',
  sabi: '#b8602a',
  hotaru: '#b9dc2a',
  kazan: '#f0421a',
  inazuma: '#2f7df0',
  shikkoku: '#5a2fb0',
  kodama: '#4fae5a',
  kitsunebi: '#3f9cff',
  tatsuko: '#3fb488',
  ibuki: '#4a9c92',
  suigin: '#7fa6c8',
  ryusei: '#f08a2a',
  gaikotsu: '#2fbf96',
  kagami: '#7fb0f5',
  nichirin: '#ffab1a',
  kurayami: '#7a1fc4',
  enishi: '#e0304a',
  kinoko: '#d8432f',
  kiba: '#8a3a4a',
  kumo: '#5a4690',
  renge: '#f58ab0',
  mogura: '#8f6142',
  taiko: '#2f66b8',
  mamori: '#d8503a',
  goshiki: '#b07cf0',
  iai: '#4a5478',
  kogane: '#f2b81f',
  toki: '#3f4fc8',
  suzaku: '#f04a20',
};
const PARTS = { harpoon: 0, rope: 1, prey: 2, mark: 3 } as const;

const vertexShader = `
  attribute vec3 color;
  attribute float aPart;
  uniform vec4 uShown;
  uniform vec3 uHand, uTip, uHeading, uMark;
  uniform vec4 uPrey;
  uniform vec3 uCoat;
  uniform float uSlack;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vState;

  mat3 facing(vec3 z) {
    vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), z) + vec3(1e-4, 0.0, 0.0));
    return mat3(x, cross(z, x), z);
  }

  void main() {
    vColor = color;
    vNormal = normal;
    vState = vec3(aPart, position.xz);
    vec3 at;
    float shown;
    if (aPart < 0.5) {
      mat3 turn = facing(uHeading);
      at = uTip + turn * position * ${BIG.toFixed(2)};
      vNormal = turn * normal;
      shown = uShown.x;
    } else if (aPart < 1.5) {
      vec3 tail = uTip - uHeading * ${((SHAFT + 0.35) * BIG).toFixed(2)};
      vec3 line = tail - uHand;
      float along = position.z;
      mat3 turn = facing(normalize(line + vec3(0.0, 0.0, 1e-4)));
      at = uHand + line * along + turn * vec3(position.xy, 0.0);
      at.y = max(0.05, at.y - uSlack * 4.0 * along * (1.0 - along) + uSlack * 0.35 * sin(along * 14.0));
      vNormal = turn * normal;
      vState.y = along * length(line) * 9.0;
      shown = uShown.y;
      if (uShown.y > 1.5) {
        vec3 reach = uMark - uHand;
        vec3 across = normalize(vec3(-reach.z, 0.0, reach.x));
        at = vec3(uHand.x, uMark.y, uHand.z) + vec3(reach.x, 0.0, reach.z) * along * (1.0 - 0.9 * uShown.w / max(0.1, length(reach.xz))) + across * position.x * 1.5;
        vState = vec3(1.5, along * length(reach.xz), 0.0);
      }
    } else if (aPart < 2.5) {
      float c = cos(uPrey.w);
      float s = sin(uPrey.w);
      mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
      at = uPrey.xyz + turn * position * uShown.z;
      vNormal = turn * normal;
      vColor = mix(uCoat * (0.4 + color.g), vec3(1.0, 0.98, 0.92), color.r);
      shown = uShown.z;
    } else {
      at = uMark + position * uShown.w;
      shown = uShown.w;
    }
    gl_Position = shown > 0.0 ? projectionMatrix * modelViewMatrix * vec4(at, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }
`;

const fragmentShader = `
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vState;
  void main() {
    float light = dot(normalize(vNormal), normalize(vec3(0.5, 0.8, 0.2)));
    vec3 color = vColor * (0.72 + 0.5 * abs(light));
    if (vState.x > 2.5) color = vColor;
    else if (vState.x > 1.6) color = vColor * (0.85 + 0.3 * smoothstep(0.0, 0.9, abs(light)));
    else if (vState.x > 1.2) {
      if (fract(vState.y * 1.7) > 0.6) discard;
      color = ${paint('#ff4a35')};
    } else if (vState.x > 0.5) color *= 0.36 + 0.72 * step(-0.2, sin(vState.y * 1.4 + vState.z * 16.0));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const shade = (light: number, white = 0): THREE.Color => new THREE.Color().setRGB(white, light, 0);

function wing(side: number): THREE.Mesh {
  const [first, ...others] = [[0.06, 0.34], [0.52, 0.62], [1.12, 0.3], [0.86, 0.02], [0.8, -0.32], [0.54, -0.12], [0.4, -0.5], [0.24, -0.2], [0.06, -0.24]] as const;
  const shape = new THREE.Shape().moveTo(side * first[0], first[1]);
  for (const [x, z] of others) shape.lineTo(side * x, z);
  return part(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), shade(0.95), [0, 0.4, 0.1], [0, 0, side * 0.22]);
}

function spirit(): THREE.Group {
  const g = new THREE.Group();
  const scales = (_: number, up: number): THREE.Color => shade(up > 0.4 ? 0.62 : 0.2);
  g.add(
    loft([[0.42, 0.06, -1.25, 0.02, 0.03], [-0.3, 0.14, -0.8, 0.1, 0.11], [0.12, 0.28, -0.1, 0.2, 0.2], [0, 0.44, 0.42, 0.15, 0.16], [0, 0.6, 0.78, 0.13, 0.13]], { rings: 11, segs: 5, color: scales }),
    part(new THREE.IcosahedronGeometry(0.21, 0), shade(0.6), [0, 0.64, 0.84]),
    part(new THREE.ConeGeometry(0.15, 0.4, 5), shade(0.8), [0, 0.58, 1.06], [Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.2, 0.42, 3, 1, true).scale(1, 1, 0.2), shade(0.95), [0.46, 0.08, -1.36], [-Math.PI / 2, 0, 0.4]),
    wing(-1),
    wing(1),
  );
  for (const side of [-1, 1]) g.add(curvedCone(V(side * 0.1, 0.76, 0.78), V(side * 0.55, 0.6, -1), V(0, 0.2, 0), 0.5, 0.06, shade(0.5, 1), { rings: 2, segs: 3 }));
  return g;
}

function target(): THREE.Group {
  const g = new THREE.Group();
  const flat = (shape: THREE.BufferGeometry, color: string, y: number, turn = 0): THREE.Mesh => part(shape.rotateX(-Math.PI / 2), color, [0, y, 0], [0, turn, 0]);
  g.add(flat(new THREE.RingGeometry(0.78, 1, 28), '#8c1220', 0), flat(new THREE.RingGeometry(0.83, 0.95, 28), '#ff4a35', 0.01));
  for (let i = 0; i < 4; i++) {
    const turn = (i / 4) * FULL_TURN + Math.PI / 4;
    const point = flat(new THREE.CircleGeometry(0.27, 3, -Math.PI / 2), '#ff4a35', 0.02, turn);
    point.position.set(Math.sin(turn) * 0.86, 0.02, Math.cos(turn) * 0.86);
    point.rotation.y = turn + Math.PI;
    g.add(point);
  }
  return g;
}

function rope(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.075, 0.075, 1, 5, 18, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), '#f2dcaa', [0, 0, 0]));
  return g;
}

function gearShape(): THREE.BufferGeometry {
  const models = { harpoon: harpoon(SHAFT), rope: rope(), prey: spirit(), mark: target() };
  return mergeGeometries(
    (Object.keys(PARTS) as (keyof typeof PARTS)[]).map((name) => {
      const { lit } = bake(models[name]);
      lit.computeVertexNormals();
      return lit.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(lit.getAttribute('position').count).fill(PARTS[name]), 1));
    })
  );
}

interface Catch {
  thrower: number | undefined;
  hand: THREE.Vector3;
  place: THREE.Vector3;
  age: number;
}

type Named<T> = Record<'uShown' | 'uPrey', { value: THREE.Vector4 }> & Record<'uHand' | 'uTip' | 'uHeading' | 'uMark', { value: THREE.Vector3 }> & Record<'uCoat', { value: THREE.Color }> & T;

export class Harpoons {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: Named<{ uSlack: { value: number } }>;
  private readonly effects: Effects;
  private readonly crowd: EnemyCrowd;
  private readonly rise: (hex: Hex) => number;
  private readonly size: number;
  private readonly scratch = new THREE.Vector3();
  private caught: Catch | null = null;
  private trail = 0;

  constructor(effects: Effects, crowd: EnemyCrowd, rise: (hex: Hex) => number) {
    this.effects = effects;
    this.crowd = crowd;
    this.rise = rise;
    this.uniforms = { uShown: { value: new THREE.Vector4() }, uPrey: { value: new THREE.Vector4() }, uHand: { value: V(0, 0, 0) }, uTip: { value: V(0, 0, 0) }, uHeading: { value: V(0, 0, 1) }, uMark: { value: V(0, 0, 0) }, uCoat: { value: new THREE.Color() }, uSlack: { value: 0 } };
    const shape = gearShape();
    this.size = shape.getAttribute('position').count;
    this.object = Object.assign(new THREE.Mesh(shape, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, transparent: true })), { frustumCulled: false, renderOrder: ABOVE_SPELLS });
    this.show(0, 0, 0, 0);
  }

  update(battle: Battle, alpha: number, elapsed: number, time: number): void {
    this.show(0, 0, 0, 0);
    this.aim(battle, alpha, time);
    if (this.caught) this.haul(this.caught, elapsed);
  }

  cast({ dragon, from, hex }: Extract<BattleEvent, { type: 'harpoon' }>, { enemies: hunters }: Battle): void {
    const thrower = hunters.find(({ kind }) => enemies[kind].harpoon)?.id;
    const place = hexToWorld(hex, this.rise(hex));
    this.caught = { thrower, hand: toWorld(from, HAND), place, age: 0 };
    this.trail = 0;
    this.uniforms.uCoat.value.set(COATS[breedOf(dragon)]);
    this.tear(place);
  }

  clear(): void {
    this.caught = null;
    this.show(0, 0, 0, 0);
  }

  private show(harpoon: number, rope: number, prey: number, mark: number): void {
    this.uniforms.uShown.value.set(harpoon, rope, prey, mark);
    this.object.geometry.setDrawRange(0, harpoon + rope + prey + mark > 0 ? this.size : 0);
  }

  private aim(battle: Battle, alpha: number, time: number): void {
    const hunter = battle.enemies.find(({ kind, health }) => enemies[kind].harpoon && health > 0);
    if (!hunter) return;
    const until = ticksUntilSkill(beatOf(enemies[hunter.kind])!, battle.tick + alpha - hunter.born);
    const prey = until < AIMING ? nearestTo(enemyPosition(battle.level, hunter.progress, hunter.route), battle.dragons.filter((dragon) => !isSheltered(battle, dragon))) : undefined;
    const hand = this.crowd.originOf(hunter.id);
    if (!prey || !hand) return;
    const { uMark, uHand, uTip, uHeading, uSlack } = this.uniforms;
    uMark.value.copy(hexToWorld(prey.hex, this.rise(prey.hex) + 0.07));
    const closing = isCalm() ? 1.1 : 1.1 + 0.75 * smooth(AIMING * 0.45, AIMING, until) + 0.06 * Math.sin(time * 16);
    const isFlying = until < FLIGHT && !isCalm();
    this.show(isFlying ? 1 : 0, isFlying ? 1 : AIM_LINE, 0, closing);
    uHand.value.copy(hand);
    if (!isFlying) return;
    this.scratch.copy(uMark.value).setY(uMark.value.y + CHEST);
    uHeading.value.subVectors(this.scratch, hand).normalize();
    uTip.value.lerpVectors(hand, this.scratch, 1 - until / FLIGHT);
    uSlack.value = 0.5 * (until / FLIGHT);
  }

  private haul(caught: Catch, elapsed: number): void {
    caught.age += elapsed;
    const { hand, place, age, thrower } = caught;
    const span = isCalm() ? STILL : PULL;
    if (age >= span) return this.drop(caught);
    const live = thrower === undefined ? undefined : this.crowd.originOf(thrower);
    if (live) hand.copy(live).addScaledVector(DROOP, smooth(0, RECOVERY, age));
    const { uHand, uTip, uHeading, uSlack, uPrey } = this.uniforms;
    const pulled = isCalm() ? 0 : smooth(JERK, 1.25, age / span) / smooth(JERK, 1.25, 1);
    uHand.value.copy(hand);
    uTip.value.lerpVectors(place, hand, pulled * 0.86);
    uTip.value.y = THREE.MathUtils.lerp(place.y + CHEST, hand.y, pulled ** 3) + Math.abs(Math.sin(pulled * Math.PI * 2.5)) * 0.5 * (1 - pulled);
    uHeading.value.set(place.x - hand.x, -0.5, place.z - hand.z).normalize();
    uSlack.value = isCalm() ? 0 : 0.35 * Math.max(0, 1 - age / (JERK * span));
    uPrey.value.set(uTip.value.x, uTip.value.y - 0.4, uTip.value.z, Math.atan2(uHeading.value.x, uHeading.value.z) + (isCalm() ? 0 : Math.sin(age * 22) * 0.35));
    this.show(1, 1, isCalm() ? 0 : 1.75 * (1 - 0.4 * pulled), 0);
    this.trail += elapsed;
    if (isCalm() || this.trail < TRAIL || pulled === 0) return;
    this.trail = 0;
    const foot = uTip.value.clone().setY(place.y + 0.1);
    this.effects.sparks.emit({ look: 'dust', at: foot, velocity: around(between(0, FULL_TURN), 0.4, 0.4), color: SAND, size: 0.55, span: 0.7 });
    this.effects.several(2, () => this.effects.sparks.emit({ look: 'drop', at: foot, velocity: around(between(0, FULL_TURN), 1.1, between(1.6, 2.8)), color: pick(SPRAY), size: between(0.14, 0.22), span: 0.45, gravity: 8 }));
  }

  private tear(place: THREE.Vector3): void {
    const { effects } = this;
    const at = place.clone().setY(place.y + CHEST);
    effects.rings.burst('dust', place, 1.9, 0.6, place.y);
    effects.dust(place, 1.1, 6, SAND);
    effects.several(22, (share) => effects.sparks.emit({ look: 'drop', at, velocity: around(share * FULL_TURN, between(1.6, 3.4), between(2.6, 5)), color: pick(SPRAY), size: between(0.2, 0.36), span: between(0.6, 0.85), gravity: 9 }));
    effects.several(10, (share) => effects.sparks.emit({ look: 'shard', at, velocity: around(share * FULL_TURN, between(1.8, 3), between(1.6, 3.6)), color: pick(SCALES), size: between(0.14, 0.2), span: between(0.5, 0.7), gravity: 6 }));
    effects.quake(place, 1.6, 0.25);
  }

  private drop({ hand }: Catch): void {
    this.caught = null;
    if (isCalm()) return;
    const { effects } = this;
    effects.several(12, (share) => effects.sparks.emit({ look: 'drop', at: hand, velocity: around(share * FULL_TURN, between(1, 2), between(1, 2.6)), color: pick(SPRAY), size: between(0.14, 0.24), span: 0.5, gravity: 8 }));
  }
}
