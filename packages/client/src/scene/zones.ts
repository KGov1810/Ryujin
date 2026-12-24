import { dragons, PACE, paceOf, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Level, Zone } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, curvedCone, loft, seeded } from '../models/parts.ts';
import { chromeMaterial, SPIKES, spikesAt, spikeShape } from './casts/suigin.ts';
import { crescentAt } from './casts/tsukikage.ts';
import { pose, rampartsOf, stonesOf } from './fortress.ts';
import type { Stone, StoneShape } from './fortress.ts';
import { clinkerShape, CORNER, lavaMaterial, lavaShape, LINKS, SPEED, START, STATE } from './lava.ts';
import { isCalm } from './motion.ts';
import { castFrom, shadeMaterial } from './shade.ts';
import { hexToWorld, toWorld } from './units.ts';

const UNIT = 1000;
const GROUND = -0.12;
const PATCHES = 24;
const CLINKERS = 5;
const NEIGHBOUR = 1.9;
const POPPING = 0.25;
const FALL = 0.9;
const CLODS = 18;
const DUSTY = 3;
const stoneRoom: Record<StoneShape, number> = { block: 160, tile: 64, tower: 8, earth: 64 };
const stoneColors: Record<StoneShape, string> = { block: '#d8cdb4', tile: '#4a4852', tower: '#6b6a68', earth: '#6f5434' };
const GOLDEN_ANGLE = 2.4;
const FULL_TURN = Math.PI * 2;
const SONG_RADIUS = 1.05;
const ECLIPSE = dragons.tsukikage.power.haste!.ticks / TICKS_PER_SECOND;
const SONG = new THREE.Color('#a99bff');
const BLOOM = new THREE.Color('#ffe04a');
const STEMS = 6;
const VERGES = 2;
const FOLIAGE = 26;
const BORDER = 4;
const BLOOMS = 2;
const GREENS = [new THREE.Color(1.5, 1.4, 1.1), new THREE.Color(1.2, 1.25, 1), new THREE.Color(1, 1.05, 0.9), new THREE.Color(2, 1.6, 1.2)];
const PINKS = [new THREE.Color(1.8, 0.72, 1.2), new THREE.Color(1.9, 1, 1.4)];
const PLAIN = new THREE.Color(1, 1, 1);
const DRY = new THREE.Color(1.5, 0.52, 0.9);
const JUNGLE = { wait: 0.42, pace: 9 };
const SPROUTING = 0.14;
const GROWING = 0.32;
const DRYING = 0.8;
const SINKING = 0.45;
const HOLDING = 1;
const WINDING = 1.8;
const up = new THREE.Vector3(0, 1, 0);

type Batch = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;

function batch(shape: THREE.BufferGeometry, material: THREE.Material, capacity: number): Batch {
  const instances = new THREE.InstancedMesh(shape, material, capacity);
  instances.count = 0;
  instances.frustumCulled = false;
  return instances;
}

const flatMaterial = (color: string, opacity: number): THREE.Material => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

const THORN = '#ffe9b8';
const ARCH = [V(-0.62, -0.08, 0.05), V(-0.4, 0.3, -0.08), V(0.02, 0.46, 0.06), V(0.36, 0.26, 0.02), V(0.58, -0.1, -0.12)];

function thornyStem(points: THREE.Vector3[], [foot, tip]: readonly [number, number], thorns: number, rings: number, colors: readonly [string, string]): THREE.BufferGeometry[] {
  const [old, young] = colors.map((color) => new THREE.Color(color));
  const wide = (share: number): number => THREE.MathUtils.lerp(foot, tip, share);
  const curve = new THREE.CatmullRomCurve3(points);
  const stem = loft(points.map(({ x, y, z }, i) => { const thick = wide(i / (points.length - 1)); return [x, y, z, thick, thick]; }), { rings, segs: 5, color: (share) => old!.clone().lerp(young!, Math.min(1, share * 1.6)) });
  const spines = Array.from({ length: thorns }, (_, i) => {
    const share = (i + 0.8) / (thorns + 0.6);
    const ahead = curve.getTangent(share);
    const out = V(-ahead.z, 0, ahead.x).multiplyScalar(i % 2 ? 0.8 : -0.8).addScaledVector(ahead, -0.3).setY(0.7);
    return curvedCone(curve.getPoint(share), out, ahead.multiplyScalar(-0.25), 0.2, 0.035, THORN, { segs: 4, rings: 2 });
  });
  return [stem, ...spines].map(({ geometry }) => geometry);
}

const brambleShape = (): THREE.BufferGeometry => mergeGeometries(thornyStem(ARCH, [0.075, 0.035], 7, 9, ['#6b6a2c', '#93cc34']));

function coilShape(): THREE.BufferGeometry {
  const helix = (turns: number, high: number, wide: number, narrow: number): THREE.Vector3[] => Array.from({ length: 15 }, (_, i) => {
    const share = i / 14;
    const angle = turns * FULL_TURN * share;
    const away = THREE.MathUtils.lerp(wide, narrow, share) * (1 + 0.2 * Math.sin(angle * 2.3 + high * 9));
    return V(Math.cos(angle) * away, high * share ** 0.85 + 0.09 * Math.sin(angle * 1.7) * share - 0.03, Math.sin(angle) * away);
  });
  const young = ['#3f7a22', '#a2dc3c'] as const;
  return mergeGeometries([...thornyStem(helix(1.45, 0.86, 0.6, 0.42), [0.08, 0.035], 9, 26, young), ...thornyStem(helix(-1.15, 0.45, 0.72, 0.56), [0.07, 0.03], 7, 20, young)]);
}

function plainStone(shape: StoneShape): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry().translate(0, 0.5, 0);
  if (shape === 'tower') box.scale(0.5, 1, 0.5);
  return coloured(box, stoneColors[shape]);
}

function coloured(shape: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const { r, g, b } = new THREE.Color(color);
  return shape.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: shape.getAttribute('position').count }, () => [r, g, b]).flat(), 3));
}

function earthShape(): THREE.BufferGeometry {
  const patch = new THREE.RingGeometry(0, 1, CLODS, 4).rotateX(-Math.PI / 2);
  const position = patch.getAttribute('position');
  const { r, g, b } = new THREE.Color(stoneColors.earth);
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const away = Math.hypot(x, z);
    const spread = away < 0.01 ? 0 : (0.5 + Math.sin((i % (CLODS + 1)) % CLODS * 5) * 0.09 * away) / Math.max(Math.abs(x), Math.abs(z)) ** 0.6;
    position.setXYZ(i, x * spread, 0, z * spread);
    const clod = 0.8 + 0.4 * THREE.MathUtils.euclideanModulo(Math.sin(((i % (CLODS + 1)) % CLODS) * 12.9 + Math.round(away * 4) * 78.2) * 43758.5, 1);
    colors.push(r * clod, g * clod, b * clod, away > 0.9 ? 0 : 0.88);
  }
  return patch.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
}

interface Sprig {
  batch: 'stem' | 'coil' | 'leaf' | 'blossom';
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: THREE.Vector3;
  color: THREE.Color;
  born: number;
  luck: number;
  ends: number;
}

/** Where the road goes at this point: the hedge lines both of its sides. */
function headingAt({ path, detour }: Level, at: THREE.Vector3): number {
  const steps = [path, detour ?? []].flatMap((route) => route.slice(1).map((hex, i) => [hexToWorld(route[i]!), hexToWorld(hex)] as const));
  const away = ([from, to]: (typeof steps)[number]): number => new THREE.Line3(from, to).closestPointToPoint(at, true, new THREE.Vector3()).distanceTo(at);
  const [from, to] = steps.sort((a, b) => away(a) - away(b))[0]!;
  return Math.atan2(to.z - from.z, to.x - from.x);
}

function hedgeOf(center: THREE.Vector3, radius: number, heading: number, seed: number, start: number, isJungle: boolean): Sprig[] {
  const random = seeded(seed * 97);
  const between = (low: number, high: number): number => low + random() * (high - low);
  const pick = <T>(list: readonly T[]): T => list[Math.trunc(random() * list.length)]!;
  const sprig = (batch: Sprig['batch'], [along, side]: readonly [number, number], { angle = 0, lift = 0, high = 0, size = 1, color = pick(GREENS), late = 0, ends = Infinity }): Sprig => {
    const at = center.clone().add(new THREE.Vector3(along, 0, side).applyAxisAngle(up, -heading).multiplyScalar(radius)).add(V(0, high, 0));
    const turn = new THREE.Quaternion().setFromAxisAngle(up, FULL_TURN / 4 - heading - angle).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -lift));
    return { batch, at, turn, size: new THREE.Vector3(size, size, size), color, born: start + late + between(0, 0.2), luck: random(), ends };
  };
  const spots = (count: number, wide: number): [number, number][] => Array.from({ length: count }, (_, i) => {
    const away = Math.sqrt((i + 0.5) / count) * wide;
    const angle = i * GOLDEN_ANGLE + seed;
    return [Math.cos(angle) * away, Math.sin(angle) * away];
  });
  const plants = spots(isJungle ? STEMS - VERGES : 3, 0.62).map((spot, i) => sprig('stem', spot, { angle: FULL_TURN / 4 + between(-0.7, 0.7) + (i % 2) * Math.PI, size: between(0.85, 1.1) }));
  const foliage = spots(isJungle ? 18 : 7, 0.85).map((spot) => sprig('leaf', spot, { angle: between(0, FULL_TURN), lift: between(0.1, 0.6), size: between(0.34, 0.5), late: 0.08 }));
  if (!isJungle) {
    const ends = start + HOLDING;
    const wrapping = spots(5, 0.62).map(([, side], i) => i * GOLDEN_ANGLE + side).map((angle, i) => sprig('leaf', [Math.cos(angle) * 0.55, Math.sin(angle) * 0.55], { angle, lift: 0.3, high: 0.12 + i * 0.12, size: 0.36, late: 0.06, ends }));
    return [{ ...sprig('coil', [0, 0], { color: PLAIN, ends }), born: start }, ...plants, ...foliage, ...wrapping];
  }
  const borders = [-1, 1].flatMap((side) => Array.from({ length: BORDER }, (_, i) => sprig('leaf', [((i + 0.5) / BORDER - 0.5) * 1.75 + between(-0.08, 0.08), side * between(0.62, 0.74)], { angle: (side * FULL_TURN) / 4 + between(-0.5, 0.5), lift: between(0.25, 0.5), size: between(0.55, 0.8), late: 0.16 })));
  const verges = [-1, 1].map((side) => sprig('stem', [between(-0.2, 0.2), side * 0.86], { angle: FULL_TURN / 4 + between(-0.25, 0.25), size: between(1.25, 1.45) }));
  const blooms = [-1, 1].map((side) => sprig('blossom', [between(-0.6, 0.6), side * between(0.4, 0.62)], { high: 0.34, size: between(0.5, 0.64), color: pick(PINKS), late: 0.45 }));
  return [...plants, ...verges, ...foliage, ...borders, ...blooms];
}

interface Clinker {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: THREE.Vector3;
  born: number;
  luck: number;
}

interface Pour {
  at: THREE.Vector3;
  home: THREE.Vector3;
  links: readonly number[];
  clinkers: readonly Clinker[];
}

interface Fort {
  stones: Stone[];
  ended?: number;
}

export class Zones {
  readonly object = new THREE.Group();
  private readonly magma = lavaMaterial();
  private readonly lavas = batch(lavaShape(PATCHES), this.magma, PATCHES);
  private readonly clinkers = batch(clinkerShape(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), PATCHES * CLINKERS);
  private readonly soil = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  private readonly masonry = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly plants = { stem: batch(brambleShape(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), PATCHES * STEMS), coil: batch(coilShape(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), PATCHES), leaf: batch(new THREE.BufferGeometry(), this.masonry, PATCHES * FOLIAGE), blossom: batch(new THREE.BufferGeometry(), this.masonry, PATCHES * BLOOMS) };
  private readonly stones = { block: this.quarry('block'), tile: this.quarry('tile'), tower: this.quarry('tower'), earth: this.quarry('earth') };
  private readonly songs = batch(new THREE.RingGeometry(0.84, 1, 36).rotateX(-Math.PI / 2), flatMaterial('#ffffff', 0.85), PATCHES);
  private readonly spikes = batch(spikeShape(), chromeMaterial(), SPIKES);
  private readonly moons = batch(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), PATCHES);
  private readonly batches = [this.lavas, this.clinkers, ...Object.values(this.plants), ...Object.values(this.stones), this.songs, this.spikes, this.moons];
  private readonly forts = new Map<number, Fort>();
  private readonly hedges = new Map<number, Sprig[]>();
  private readonly pours = new Map<number, Pour>();
  private battle: Battle | undefined;
  private warmingUp = true;
  land: (x: number, z: number) => number = () => GROUND;
  onCrumble: (at: THREE.Vector3) => void = () => undefined;

  constructor() {
    this.object.add(...this.batches);
    const shade = shadeMaterial('void main() { gl_Position = shaded((instanceMatrix * vec4(position, 1.0)).xyz, 0.0); }');
    for (const solid of [this.clinkers, this.stones.block, this.stones.tile, this.stones.tower, ...Object.values(this.plants), this.spikes]) castFrom(solid, shade);
    for (const painted of [...Object.values(this.plants), ...Object.values(this.stones)]) painted.setColorAt(0, new THREE.Color());
  }

  fill(geometries: ReadonlyMap<string, THREE.BufferGeometry>): void {
    for (const [shape, instances] of Object.entries({ ...this.stones, leaf: this.plants.leaf, blossom: this.plants.blossom, moon: this.moons })) instances.geometry = geometries.get(shape) ?? instances.geometry;
  }

  update(battle: Battle, alpha: number, time: number): void {
    if (battle !== this.battle) for (const known of [this.forts, this.hedges, this.pours]) known.clear();
    this.battle = battle;
    for (const instances of this.batches) instances.count = 0;
    this.magma.uniforms['uTime']!.value = isCalm() ? 0 : time;
    for (const zone of battle.zones) {
      if (zone.kind === 'thorns') this.addThorns(battle, zone, alpha);
      else if (zone.kind === 'lava') this.addLava(battle, zone, alpha);
      else this.addWall(battle, zone, alpha);
    }
    for (const known of [this.hedges, this.pours]) for (const id of known.keys()) if (!battle.zones.some((zone) => zone.id === id)) known.delete(id);
    this.addRuins(battle, time);
    this.addSongs(battle, alpha, time);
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

  private addLava(battle: Battle, zone: Zone, alpha: number): void {
    const { at, home, links, clinkers } = this.pours.get(zone.id) ?? this.pour(battle, zone);
    const [age, left] = [(zone.age + alpha) / TICKS_PER_SECOND, (zone.left - alpha) / TICKS_PER_SECOND];
    const { geometry, count } = this.lavas;
    if (count < PATCHES) {
      const write = (name: string, values: readonly number[]): void => void ((geometry.getAttribute(name) as THREE.InstancedBufferAttribute).set(values, count * values.length).needsUpdate = true);
      write(STATE, [age, left, home.x, home.z]);
      write(LINKS, links.slice(0, 4));
      write(CORNER, links.slice(4, 6));
    }
    const radius = zone.radius / UNIT;
    this.put(this.lavas, at, new THREE.Quaternion(), new THREE.Vector3(radius, 1, radius));
    for (const { at: place, turn, size, born, luck } of clinkers) {
      const share = THREE.MathUtils.smoothstep(age, born, born + POPPING) * THREE.MathUtils.smoothstep(left, luck * 0.4, luck * 0.4 + POPPING);
      if (share > 0) this.put(this.clinkers, place, turn, size.clone().multiplyScalar(share));
    }
  }

  private pour(battle: Battle, zone: Zone): Pour {
    const random = seeded(zone.id * 71);
    const between = (low: number, high: number): number => low + random() * (high - low);
    const at = toWorld(zone.at, GROUND + 0.02);
    const root = battle.dragons.find(({ id }) => id === zone.dragon);
    const home = root ? hexToWorld(root.hex) : at;
    const nearby = battle.zones.filter(({ id, kind, dragon }) => kind === 'lava' && dragon === zone.dragon && id !== zone.id).map((other) => toWorld(other.at, at.y).sub(at)).filter((link) => link.length() < NEIGHBOUR * (zone.radius / UNIT));
    const heading = headingAt(battle.level, at);
    const clinkers = Array.from({ length: CLINKERS }, (_, i): Clinker => {
      const spot = new THREE.Vector3(between(-0.7, 0.7), 0, (i % 2 ? -1 : 1) * between(0.42, 0.7)).applyAxisAngle(up, -heading).multiplyScalar(zone.radius / UNIT).add(at);
      const size = between(0.1, 0.23);
      return { at: spot.setY(Math.max(at.y, this.land(spot.x, spot.z))), turn: new THREE.Quaternion().setFromAxisAngle(up, between(0, FULL_TURN)), size: new THREE.Vector3(size, size * between(0.7, 1), size * between(0.75, 1.1)), born: START + spot.distanceTo(home) / SPEED + between(0.2, 0.6), luck: random() };
    });
    const pour = { at, home, links: [...nearby.flatMap(({ x, z }) => [x, z]), 0, 0, 0, 0, 0, 0], clinkers };
    this.pours.set(zone.id, pour);
    return pour;
  }

  private addThorns(battle: Battle, zone: Zone, alpha: number): void {
    const [age, left] = [(zone.age + alpha) / TICKS_PER_SECOND, (zone.left - alpha) / TICKS_PER_SECOND];
    for (const { batch, at, turn, size, color, born, luck, ends } of this.hedges.get(zone.id) ?? this.plant(battle, zone)) {
      const rest = Math.min(left, ends - age);
      const young = THREE.MathUtils.clamp((age - born) / GROWING, 0, 1) - 1;
      const share = (1 + 2.4 * young ** 3 + 1.4 * young ** 2) * THREE.MathUtils.smoothstep(rest, 0, SINKING * (0.4 + luck * 0.6));
      if (share <= 0) continue;
      const wound = batch === 'coil' ? turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, young * WINDING)) : turn;
      this.put(this.plants[batch], at, wound, size.clone().multiplyScalar(share), rest < DRYING ? DRY.clone().lerp(color, rest / DRYING) : color);
    }
  }

  private plant(battle: Battle, zone: Zone): Sprig[] {
    const center = toWorld(zone.at);
    center.setY(this.land(center.x, center.z));
    const isJungle = zone.age + zone.left > dragons[zone.dragon].thorns!.ticks;
    const root = battle.dragons.find(({ id }) => id === zone.dragon);
    const start = isJungle && root ? JUNGLE.wait + center.distanceTo(hexToWorld(root.hex)) / JUNGLE.pace : SPROUTING;
    const hedge = hedgeOf(center, zone.radius / UNIT, headingAt(battle.level, center), zone.id, start, isJungle);
    this.hedges.set(zone.id, hedge);
    return hedge;
  }

  private quarry(shape: StoneShape): Batch {
    return batch(shape === 'earth' ? earthShape() : plainStone(shape), shape === 'earth' ? this.soil : this.masonry, stoneRoom[shape]);
  }

  private addWall(battle: Battle, zone: Zone, alpha: number): void {
    const fort = this.forts.get(zone.id) ?? this.fortify(battle, zone);
    this.lay(fort, (zone.age + alpha) / TICKS_PER_SECOND, 0);
  }

  private fortify({ level }: Battle, zone: Zone): Fort {
    const center = toWorld(zone.at);
    const lines = [level.path, ...(level.detour ? [level.detour] : [])].map((route) => route.map((hex) => hexToWorld(hex)));
    const fort = { stones: stonesOf(center, rampartsOf(center, zone.radius / UNIT, lines), this.land) };
    this.forts.set(zone.id, fort);
    return fort;
  }

  private addRuins({ zones }: Battle, time: number): void {
    for (const [id, fort] of this.forts) {
      if (zones.some((zone) => zone.id === id)) continue;
      if (fort.ended === undefined) fort.stones.filter(({ shape }) => shape === 'earth').forEach(({ foot }, i) => i % DUSTY === 0 && this.onCrumble(foot));
      fort.ended ??= time;
      const gone = (time - fort.ended) / FALL;
      if (gone < 1) this.lay(fort, Infinity, gone);
      else this.forts.delete(id);
    }
  }

  private lay({ stones }: Fort, seconds: number, gone: number): void {
    for (const stone of stones) {
      const instances = this.stones[stone.shape];
      const place = pose(stone, seconds, gone, isCalm());
      if (!place || instances.count >= instances.instanceMatrix.count) continue;
      instances.setColorAt(instances.count, stone.tint);
      instances.setMatrixAt(instances.count++, place);
    }
  }

  private addSongs(battle: Battle, alpha: number, time: number): void {
    const secondsLeft = (ticks: number): number => Math.max(0, ticks - alpha) / TICKS_PER_SECOND;
    for (const placed of battle.dragons) {
      const center = hexToWorld(placed.hex);
      center.setY(this.land(center.x, center.z));
      const { fury } = dragons[placed.id].power;
      if (fury && placed.fury > 0) this.addSpikes(center, fury.ticks / TICKS_PER_SECOND, secondsLeft(placed.fury));
      if (battle.haste.ticks > 0) this.addMoon(center, ECLIPSE, secondsLeft(battle.haste.ticks));
      const isBlooming = battle.bloom > 0 && dragons[placed.id].power.bloom !== undefined;
      if (!isBlooming && (placed.fury > 0 || battle.haste.ticks > 0 || paceOf(battle, placed) === PACE)) continue;
      const radius = SONG_RADIUS + (isCalm() ? 0 : Math.sin(time * 3 + center.x) * 0.08);
      this.put(this.songs, center.setY(center.y + 0.07), new THREE.Quaternion(), new THREE.Vector3(radius, 1, radius), isBlooming ? BLOOM : SONG);
    }
  }

  private addSpikes(center: THREE.Vector3, span: number, left: number): void {
    for (const { at, turn, size } of spikesAt(span - left, left)) this.put(this.spikes, at.add(center), turn, size);
  }

  private addMoon(center: THREE.Vector3, span: number, left: number): void {
    const { at, size } = crescentAt(center, span - left, left);
    if (size > 0) this.put(this.moons, at, new THREE.Quaternion(), new THREE.Vector3(size, size, size));
  }
}
