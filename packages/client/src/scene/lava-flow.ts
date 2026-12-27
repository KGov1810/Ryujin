import { buildableCells, isMolten, isScorched, isShoreOfLava, LAVA, neighbors, sameHex } from '@ryujin/sim';
import type { Battle, Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { between, pick, spread } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import { PATH_LEVEL } from './ground.ts';
import { isCalm } from './motion.ts';
import { tone } from './pool.ts';
import { hexToWorld } from './units.ts';

const SIDES = 6;
const APOTHEM = 0.866;
const HALF_WIDTH = 0.56;
const SPILL = 0.95;
const FLOW_HEIGHT = 0.05;
const RIM_HEIGHT = 0.035;
const SOURCE = new THREE.Vector3(0, 0, -1.732);
const MOLTEN = LAVA.ticks / LAVA.pace;
const CYCLE = LAVA.every / LAVA.pace;
const FADED = 2.6;
const LEAD = 6;
const WARNING = 40;
const KINDLING = 7;
const EMBERS = { molten: 16, warning: 18, dragon: 5 };
const LAVA_COLORS = ['#ffc83c', '#ff8e14', '#ff5a10'] as const;
const SOOT = ['#4d4340', '#6b5a54'] as const;

const frontAt = (tick: number): number => (tick - LAVA.first) / LAVA.pace;

function warningAt(tick: number): number {
  const left = tick < LAVA.first ? LAVA.first - tick : LAVA.every - ((tick - LAVA.first) % LAVA.every);
  return left > WARNING ? 0 : 1 - left / WARNING;
}

const helpers = `
  float scatter(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(scatter(cell), scatter(cell + vec2(1.0, 0.0)), f.x), mix(scatter(cell + vec2(0.0, 1.0)), scatter(cell + 1.0), f.x), f.y);
  }
`;

const flowVertex = `
  attribute vec4 place;
  attribute vec4 links;
  uniform float uFront;
  uniform float uWarning;
  varying vec2 vOwn;
  varying vec2 vWorld;
  flat varying vec4 vLinks;
  flat varying float vStep;

  void main() {
    vOwn = position.xz;
    vWorld = place.xz + vOwn;
    vLinks = links;
    vStep = place.w;
    float since = uFront - place.w;
    float age = since < 0.0 ? since : mod(since, ${CYCLE.toFixed(4)});
    bool isQuiet = age < -${LEAD.toFixed(1)} || (age > ${(MOLTEN + FADED + 1).toFixed(2)} && age < ${(CYCLE - LEAD).toFixed(2)});
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isQuiet && (uWarning <= 0.0 || place.w > 2.5)) return;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place.xyz + position, 1.0);
  }
`;

const flowFragment = `
  uniform float uFront;
  uniform float uWarning;
  uniform float uTime;
  uniform vec3 uRim;
  uniform vec3 uDeep;
  uniform vec3 uWarm;
  uniform vec3 uBright;
  varying vec2 vOwn;
  varying vec2 vWorld;
  flat varying vec4 vLinks;
  flat varying float vStep;
  ${helpers}

  const vec2 SUN = vec2(0.707, -0.707);

  vec4 plate(vec2 p) {
    vec4 best = vec4(9.0);
    for (int i = 0; i < 9; i++) {
      vec2 cell = floor(p) + vec2(mod(float(i), 3.0), floor(float(i) / 3.0)) - 1.0;
      float luck = scatter(cell);
      vec2 away = p - cell - 0.5 - (vec2(luck, scatter(cell + 17.0)) - 0.5) * 0.8;
      float far = length(away);
      best = far < best.x ? vec4(far, best.x, luck, dot(away, SUN) / max(0.01, far)) : vec4(best.x, min(best.y, far), best.zw);
    }
    return best;
  }

  float shareOf(vec2 link) {
    return dot(vOwn, link) / max(0.001, dot(link, link));
  }

  void main() {
    float back = shareOf(vLinks.xy);
    float next = shareOf(vLinks.zw);
    if (back > 0.5 || next > 0.5) discard;
    float off = min(length(vOwn - vLinks.xy * max(0.0, back)), length(vOwn - vLinks.zw * max(0.0, next)));
    float along = vStep + max(0.0, next) - max(0.0, back);
    vec2 ahead = mix(-vLinks.xy, vLinks.zw, smoothstep(-0.4, 0.4, next - back));
    float since = uFront - along;
    float age = since < 0.0 ? since : mod(since, ${CYCLE.toFixed(4)});
    if (age > ${(CYCLE - LEAD).toFixed(2)}) age -= ${CYCLE.toFixed(4)};

    float lobes = noise(vWorld * 1.9) * 0.6 + noise(vWorld * 4.7 + 7.0) * 0.4;
    float across = off / ${HALF_WIDTH.toFixed(2)};
    float front = age - 0.42 * across * across + (lobes - 0.5) * 0.7;
    float side = ${HALF_WIDTH.toFixed(2)} * (0.9 + 0.24 * lobes) - off;
    float edge = min(side, front * 1.2);
    float body = smoothstep(0.0, 0.035, edge);
    float cooled = clamp(front / ${MOLTEN.toFixed(1)}, 0.0, 1.0);
    float left = ${(MOLTEN + FADED).toFixed(2)} - age;
    float hot = 1.0 - smoothstep(0.92, 1.02, age / ${MOLTEN.toFixed(1)});

    vec2 drift = vWorld - ahead * (1.0 - exp(-max(0.0, front) * 0.3)) * 0.45;
    vec2 warp = vec2(noise(vWorld * 0.9 + uTime * 0.11), noise(vWorld * 0.9 + 31.0 - uTime * 0.09)) - 0.5;
    float stream = noise(drift * 1.7 + warp * 1.6) * 0.6 + noise(drift * 3.9 + warp + 5.0) * 0.4;
    float heat = smoothstep(0.18, 0.72, stream) * 0.62 + 0.3 + 0.5 * exp(-max(0.0, front) * 0.9);
    heat *= (0.95 + 0.05 * sin(uTime * 2.4 + vWorld.x * 1.3 + vWorld.y)) * mix(1.0, 0.62, cooled) * smoothstep(-0.06, 0.16, edge + 0.04) * hot;
    vec3 color = mix(uRim, uDeep, smoothstep(0.0, 0.26, heat));
    color = mix(color, uWarm, smoothstep(0.24, 0.55, heat));
    color = mix(color, uBright, smoothstep(0.6, 1.0, heat));
    color = mix(color, vec3(1.0, 0.95, 0.72), smoothstep(0.95, 1.2, heat));

    vec4 tile = plate((drift + warp * 0.5) * 1.75);
    float gap = tile.y - tile.x;
    float opening = 0.06 + 0.12 * noise(vWorld * 1.1 + 40.0) + 0.9 * exp(-max(0.0, front - 0.7 * tile.z) * 0.55) - 0.2 * smoothstep(0.74, 1.0, cooled);
    float crust = smoothstep(opening - 0.03, opening + 0.03, gap) * smoothstep(0.02, 0.08, side);
    float bevel = smoothstep(opening + 0.22, opening, gap);
    float grit = noise(vWorld * 9.0) * 0.6 + noise(vWorld * 21.0) * 0.4;
    vec3 rock = mix(vec3(0.17, 0.12, 0.12), vec3(0.36, 0.29, 0.28), tile.z * 0.55 + grit * 0.4) * (1.0 + tile.w * (0.16 + 0.5 * bevel));
    rock = mix(rock, vec3(0.44, 0.38, 0.38) * (0.7 + 0.42 * grit + 0.2 * tile.w) * mix(0.42, 1.0, smoothstep(0.02, 0.12, gap)), 1.0 - hot);
    rock += uDeep * smoothstep(opening + 0.16, opening, gap) * 0.55 * heat;
    color = mix(color, rock, crust);
    color = mix(uRim * 0.7, color, smoothstep(0.0, 0.05, side));

    float gone = smoothstep(0.0, 0.5, left - ${(FADED - 0.6).toFixed(2)} * tile.z);
    float alpha = body * gone;
    float reach = max(0.0, -side);
    float lead = max(0.0, -front);
    float glow = hot * (1.0 - body) * exp(-reach * 7.0) * exp(-lead * 1.5) * step(-3.0, front);
    float gate = uWarning * smoothstep(2.4, -0.6, along) * smoothstep(${SPILL.toFixed(2)}, 0.1, off) * (0.75 + 0.25 * sin(uTime * 7.0)) * (1.0 - body);
    float cracks = smoothstep(0.16, 0.03, gap) * gate;
    vec3 light = uWarm * (glow * 0.85 + gate * 0.8) + uBright * cracks * 1.1;
    gl_FragColor = vec4(color * alpha + light, max(alpha, gate * 0.65));
    if (alpha + light.r < 0.01) discard;
  }
`;

const rimVertex = `
  attribute vec3 place;
  attribute vec3 heat0;
  attribute vec3 heat1;
  varying vec2 vOwn;
  varying vec2 vWorld;
  flat varying vec3 vHeat0;
  flat varying vec3 vHeat1;

  void main() {
    vOwn = position.xz;
    vWorld = place.xz + vOwn;
    vHeat0 = heat0;
    vHeat1 = heat1;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (dot(heat0 + heat1, vec3(1.0)) < 0.01) return;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place + position, 1.0);
  }
`;

const sides = neighbors({ q: 0, r: 0 }).map((hex, i) => {
  const { x, z } = hexToWorld(hex).normalize();
  const heat = `vHeat${Math.trunc(i / 3)}.${'xyz'[i % 3]}`;
  return `
    away = ${APOTHEM.toFixed(3)} - dot(vOwn, vec2(${x.toFixed(4)}, ${z.toFixed(4)}));
    near = min(near, away);
    burning = max(burning, ${heat} * exp(-away * 6.5));
    wash = max(wash, ${heat} * (1.0 - away * 0.45));
    most = max(most, ${heat});`;
});

const rimFragment = `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uWarm;
  uniform vec3 uBright;
  varying vec2 vOwn;
  varying vec2 vWorld;
  flat varying vec3 vHeat0;
  flat varying vec3 vHeat1;
  ${helpers}

  void main() {
    float near = 9.0;
    float burning = 0.0;
    float wash = 0.0;
    float most = 0.0;
    float away;
    ${sides.join('')}
    if (near < 0.0) discard;
    float shimmer = noise(vWorld * 3.2 + vec2(0.0, uTime * 0.7)) * 0.6 + noise(vWorld * 7.0 - vec2(uTime * 0.5, uTime)) * 0.4;
    float tongues = smoothstep(0.42 - burning * 0.5, 0.62, shimmer * (0.35 + burning * 1.3));
    float outline = smoothstep(0.1, 0.05, near) * smoothstep(0.0, 0.02, near) * most;
    float stain = wash * (0.26 + 0.2 * shimmer);
    vec3 color = mix(uDeep, uWarm, clamp(burning * 1.2 + outline * 0.5, 0.0, 1.0));
    color = mix(color, uBright, smoothstep(0.55, 1.0, burning) * tongues);
    float light = clamp(burning * (0.45 + 0.7 * tongues) + outline * 0.85, 0.0, 1.0);
    float cover = clamp(stain + light * 0.6, 0.0, 0.92);
    gl_FragColor = vec4(uDeep * 0.62 * stain + color * light, cover * most);
    if (cover * most < 0.01) discard;
  }
`;

const palette = { uRim: '#4a0d05', uDeep: '#d8330a', uWarm: '#ff8014', uBright: '#ffc83c' };

type Patches = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

interface Shore {
  hex: Hex;
  steps: number[][];
}

const flat = (count: number, size: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
const filled = (values: number[], size: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(values), size);

function patches(shape: THREE.BufferGeometry, attributes: Record<string, THREE.InstancedBufferAttribute>, uniforms: Record<string, THREE.IUniform>, look: { vertexShader: string; fragmentShader: string }): Patches {
  const geometry = new THREE.InstancedBufferGeometry().setIndex(shape.getIndex()).setAttribute('position', shape.getAttribute('position'));
  for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
  geometry.instanceCount = 0;
  const colors = Object.fromEntries(Object.entries(palette).map(([name, color]) => [name, { value: new THREE.Vector3(...tone(color)) }]));
  const material = new THREE.ShaderMaterial({ ...look, uniforms: { ...uniforms, ...colors }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return Object.assign(new THREE.Mesh(geometry, material), { frustumCulled: false });
}

const isShown = ({ geometry }: Patches): boolean => geometry.instanceCount > 0;

function show({ geometry }: Patches, shown: boolean): void {
  geometry.instanceCount = shown ? geometry.getAttribute('place').count : 0;
}

export class LavaFlow {
  readonly object = new THREE.Group();
  private readonly level: Level;
  private readonly effects: Effects;
  private readonly shores: readonly Shore[];
  private readonly road: readonly THREE.Vector3[];
  private readonly front = { value: -Infinity };
  private readonly warning = { value: 0 };
  private readonly time = { value: 0 };
  private readonly flow: Patches;
  private readonly rims: Patches;

  constructor(level: Level, effects: Effects, rise: (hex: Hex) => number) {
    this.level = level;
    this.effects = effects;
    const path = level.lava ? level.path : [];
    const isIn = (cells: readonly Hex[], hex: Hex): boolean => cells.some((cell) => sameHex(cell, hex));
    const detour = (level.detour ?? []).filter((hex) => !isIn(path, hex));
    this.shores = [...buildableCells(level), ...detour].filter((hex) => isShoreOfLava(level, hex)).map((hex) => ({ hex, steps: neighbors(hex).map((cell) => path.flatMap((other, step) => (sameHex(other, cell) ? [step] : []))) }));
    this.road = path.map((hex) => hexToWorld(hex, PATH_LEVEL + FLOW_HEIGHT));
    const cells = this.road.length > 0 ? [this.road[0]!.clone().add(SOURCE), ...this.road] : [];
    const links = cells.flatMap((at, i) => [cells[i - 1] ?? at.clone().add(SOURCE), cells[i + 1] ?? at].flatMap((other) => [other.x - at.x, other.z - at.z]));
    this.flow = patches(
      new THREE.PlaneGeometry(2 * SPILL, 2 * SPILL).rotateX(-Math.PI / 2),
      { place: filled(cells.flatMap(({ x, y, z }, i) => [x, y, z, i - 1]), 4), links: filled(links, 4) },
      { uFront: this.front, uWarning: this.warning, uTime: this.time },
      { vertexShader: flowVertex, fragmentShader: flowFragment },
    );
    this.flow.renderOrder = 1;
    const count = this.shores.length;
    const beds = this.shores.flatMap(({ hex }) => hexToWorld(hex, (isIn(detour, hex) ? PATH_LEVEL : rise(hex)) + RIM_HEIGHT).toArray());
    this.rims = patches(new THREE.CircleGeometry(1, SIDES, Math.PI / 2).rotateX(-Math.PI / 2), { place: filled(beds, 3), heat0: flat(count, 3), heat1: flat(count, 3) }, { uTime: this.time }, { vertexShader: rimVertex, fragmentShader: rimFragment });
    this.object.add(this.rims, this.flow);
    this.clear();
  }

  clear(): void {
    this.warning.value = 0;
    this.front.value = -LEAD;
    for (const patch of [this.flow, this.rims]) show(patch, false);
    for (const heat of this.heats) {
      heat.array.fill(0);
      heat.needsUpdate = true;
    }
  }

  update(battle: Battle, alpha: number, elapsed: number, time: number): void {
    if (this.road.length === 0) return;
    const { tick } = battle;
    const calm = isCalm();
    const moment = tick + alpha - 1;
    this.time.value = calm ? 0 : time % 1000;
    this.front.value = frontAt(moment);
    this.warning.value = warningAt(moment);
    show(this.flow, this.warning.value > 0 || this.isFlowing(this.front.value));
    this.warm(tick, calm ? 1 : elapsed * KINDLING);
    if (!calm && elapsed > 0) this.smoulder(battle, elapsed);
  }

  private get heats(): THREE.InstancedBufferAttribute[] {
    return ['heat0', 'heat1'].map((name) => this.rims.geometry.getAttribute(name) as THREE.InstancedBufferAttribute);
  }

  private isFlowing(front: number): boolean {
    return front >= 0 && front % CYCLE < this.road.length + MOLTEN + FADED;
  }

  private warm(tick: number, pace: number): void {
    const { heats } = this;
    let warmest = 0;
    this.shores.forEach(({ steps }, i) =>
      steps.forEach((near, side) => {
        const heat = heats[Math.trunc(side / 3)]!;
        const slot = i * 3 + (side % 3);
        const change = near.some((step) => isMolten(this.level, step, tick)) ? pace : -pace;
        heat.array[slot] = THREE.MathUtils.clamp(heat.array[slot]! + change, 0, 1);
        warmest = Math.max(warmest, heat.array[slot]!);
      })
    );
    if (warmest > 0 || isShown(this.rims)) for (const heat of heats) heat.needsUpdate = true;
    show(this.rims, warmest > 0);
  }

  private smoulder({ tick, dragons }: Battle, elapsed: number): void {
    const { sparks } = this.effects;
    const chance = (perSecond: number): boolean => Math.random() < perSecond * elapsed;
    if (this.warning.value > 0 && chance(EMBERS.warning * (0.5 + this.warning.value))) {
      const at = this.road[0]!.clone().add(new THREE.Vector3(spread(0.5), 0.1, -1.1 + spread(0.4)));
      sparks.emit({ look: 'dust', at, velocity: new THREE.Vector3(spread(0.15), between(0.7, 1.2), 0), color: pick(SOOT), size: between(0.5, 0.9), span: between(0.9, 1.4) });
      sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(spread(0.6), between(1, 2.2), spread(0.4)), color: pick(LAVA_COLORS), size: 0.08, span: 0.7, gravity: 1.5 });
    }
    const molten = this.road.filter((_, step) => isMolten(this.level, step, tick));
    if (molten.length === 0) return;
    const over = (at: THREE.Vector3, reach: number): THREE.Vector3 => at.clone().add(new THREE.Vector3(spread(reach), 0.08, spread(reach)));
    if (chance(EMBERS.molten)) sparks.emit({ look: 'shard', at: over(pick(molten), 0.6), velocity: new THREE.Vector3(spread(0.3), between(0.8, 1.7), spread(0.3)), color: pick(LAVA_COLORS), size: between(0.04, 0.07), span: between(0.5, 0.9) });
    if (chance(EMBERS.molten)) sparks.emit({ look: 'drop', at: over(molten.at(-1)!, 0.4), velocity: new THREE.Vector3(spread(1), between(1.6, 2.8), spread(1)), color: pick(LAVA_COLORS), size: between(0.07, 0.13), span: between(0.35, 0.5), gravity: 11 });
    for (const { hex } of dragons) if (isScorched(this.level, hex, tick) && chance(EMBERS.dragon)) this.lick(hex, tick);
  }

  private lick(hex: Hex, tick: number): void {
    const near = neighbors(hex).flatMap((cell) => this.road.filter((_, step) => sameHex(this.level.path[step]!, cell) && isMolten(this.level, step, tick)));
    if (near.length === 0) return;
    const [from, to] = [hexToWorld(hex), pick(near)];
    const across = new THREE.Vector3(from.z - to.z, 0, to.x - from.x).multiplyScalar(spread(0.3));
    this.effects.sparks.emit({ look: 'flame', at: from.lerp(to, 0.45).add(across).setY(0.15), velocity: new THREE.Vector3(0, between(0.5, 0.9), 0), size: between(0.16, 0.26), span: between(0.4, 0.6) });
  }
}
