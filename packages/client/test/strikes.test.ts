import { createBattle, dragonIds, dragons, forestEdge, rangeOf, sameRank, step } from '@ryujin/sim';
import type { Battle, DragonId, Hex, SoulId } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { bend, Hold, poseOf, RELEASE, SETTLE, shotsAhead, Strike, strikeOf, styles, WINDUP } from '../src/scene/strikes.ts';
import type { Bends, Gesture, Shot } from '../src/scene/strikes.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null }));

const gestures: Record<Gesture, DragonId[]> = {
  slam: ['ishigaki', 'kurogane', 'taiko'],
  spit: ['okibi', 'hibana', 'wakaba', 'tsurara', 'dokunuma', 'kazan', 'kodama', 'suigin', 'gaikotsu', 'hotaru', 'ibuki', 'kagami', 'kinoko', 'kumo', 'mogura', 'mamori', 'goshiki', 'kogane'],
  flap: ['hayate', 'tsukikage', 'inazuma', 'kurayami', 'tsubame', 'suzaku'],
  claw: ['shikkoku', 'sabi', 'kiba', 'iai'],
  whip: ['shizuku', 'sango', 'ryusei', 'kitsunebi', 'tatsuko', 'enishi', 'renge', 'toki'],
  hold: ['nichirin'],
};

const MOMENT = 1 / 2000;
const reduced = { matches: false };

beforeEach(() => {
  vi.resetModules();
  reduced.matches = false;
  vi.stubGlobal('window', { matchMedia: () => reduced });
});

function run(strike: Strike | Hold, seconds: number): number[] {
  return Array.from({ length: Math.round(seconds / MOMENT) }, () => {
    strike.advance(MOMENT);
    return strike.value;
  });
}

const largestJump = (values: readonly number[]): number => values.reduce((jump, value, i) => Math.max(jump, i === 0 ? 0 : Math.abs(value - values[i - 1]!)), 0);

it('gives each dragon the gesture of the design', () => {
  for (const id of dragonIds) expect(gestures[styles[id].gesture], id).toContain(id);
});

it('rests, winds up, releases, and settles with a small overshoot', () => {
  const strike = new Strike();
  expect(strike.value).toBe(0);
  expect(run(strike, 1).every((value) => value === 0)).toBe(true);
  strike.aim(WINDUP);
  expect(run(strike, WINDUP).at(-1)).toBeCloseTo(-1);
  strike.fire();
  expect(run(strike, RELEASE).at(-1)).toBeCloseTo(1);
  const settling = run(strike, SETTLE);
  expect(Math.min(...settling)).toBeLessThan(-0.03);
  expect(Math.min(...settling)).toBeGreaterThan(-0.2);
  expect(settling.at(-1)).toBeCloseTo(0);
  expect(strike.isAtRest).toBe(true);
  expect(RELEASE + SETTLE).toBeLessThanOrEqual(0.45);
});

it('returns to rest when the target is lost during the wind-up', () => {
  const strike = new Strike();
  strike.aim(WINDUP);
  run(strike, WINDUP * 0.7);
  strike.aim(null);
  expect(run(strike, 0.45).at(-1)).toBe(0);
  expect(strike.isAtRest).toBe(true);
});

it('never jumps, whatever happens and whenever', () => {
  const strike = new Strike();
  const values = [strike.value];
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const dice = random();
    if (dice < 0.4) strike.aim(random() * WINDUP);
    else if (dice < 0.6) strike.aim(null);
    else strike.fire();
    values.push(strike.value, ...run(strike, random() * 0.3));
  }
  expect(largestJump(values)).toBeLessThan(0.05);
  expect(values.every((value) => Math.abs(value) <= 1)).toBe(true);
});

it('holds the pose of a beam without flickering, then lets it go', () => {
  const hold = new Hold();
  const values: number[] = [];
  for (let shot = 0; shot < 12; shot++) {
    hold.fire();
    values.push(...run(hold, 0.25));
  }
  expect(largestJump(values)).toBeLessThan(0.02);
  expect(Math.min(...values.slice(Math.round(0.5 / MOMENT)))).toBeGreaterThan(0.95);
  expect(run(hold, 1.5).at(-1)).toBeCloseTo(0);
});

it('strikes with the heads of Suigin one after the other', () => {
  const heads = strikeOf(styles.suigin);
  expect(heads).toHaveLength(3);
  for (const head of heads) head.fire();
  const peaks = heads.map((head) => {
    const values = run(head, 0.6);
    return values.indexOf(Math.max(...values)) * MOMENT;
  });
  expect(peaks[1]! - peaks[0]!).toBeGreaterThan(0.04);
  expect(peaks[2]! - peaks[1]!).toBeGreaterThan(0.04);
});

async function shapeOf(id: DragonId) {
  const { DragonView } = await import('../src/scene/dragons.ts');
  let mesh: THREE.Mesh | undefined;
  new DragonView(id).object.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshLambertMaterial) mesh = node;
  });
  const shader = { uniforms: {} as Bends, vertexShader: '' };
  (mesh!.material as THREE.Material).onBeforeCompile(shader as never, null as never);
  const { uMouth, uFrame } = shader.uniforms;
  const { x: span, y: tail, z: wings } = uFrame.value;
  return { position: mesh!.geometry.getAttribute('position'), shape: { mouth: uMouth.value, span, tail, wings } };
}

it.each(dragonIds)('%s pulls its head back, then throws it at the target', async (id) => {
  const { shape } = await shapeOf(id);
  const reachAt = (value: number): number => {
    const pose = poseOf(styles[id].gesture, value);
    return bend(shape.mouth.clone(), shape, pose, [pose.neck, pose.neck, pose.neck]).z + pose.lunge;
  };
  const rest = reachAt(0);
  expect(rest).toBeCloseTo(shape.mouth.z);
  expect(reachAt(1)).toBeGreaterThan(rest + 0.1);
  if (styles[id].gesture !== 'hold') expect(reachAt(-1)).toBeLessThan(rest - 0.1);
});

it.each(dragonIds)('%s stays above the ground and keeps its shape', async (id) => {
  const { position, shape } = await shapeOf(id);
  const points = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
  const ground = Math.min(0, ...points.map(({ y }) => y));
  let edges = 0;
  let distorted = 0;
  for (const value of [-1, -0.5, 0.5, 1]) {
    const pose = poseOf(styles[id].gesture, value);
    const bent = points.map((point) => bend(point.clone(), shape, pose, [pose.neck, pose.neck, pose.neck]));
    expect(Math.min(...bent.map(({ y }) => y)) + pose.lift, `at ${value}`).toBeGreaterThan(ground - 0.12);
    for (let i = 0; i < points.length; i++) {
      const next = i % 3 === 2 ? i - 2 : i + 1;
      const length = points[i]!.distanceTo(points[next]!);
      if (length < 0.05) continue;
      const change = bent[i]!.distanceTo(bent[next]!) / length;
      edges += 1;
      if (change > 1.6 || change < 0.6) distorted += 1;
    }
  }
  expect(distorted / edges).toBeLessThan(0.04);
});

function battleOf(id: DragonId, soul?: SoulId, level = forestEdge): Battle {
  const battle = createBattle(level, 3, sameRank([id], 1), {}, soul ? { [id]: soul } : {});
  battle.energy[0] = 1000;
  const cells: Iterable<string> = dragons[id].holds ? battle.road : battle.buildable;
  const hex = [...cells].map((key): Hex => {
    const [q, r] = key.split(',').map(Number);
    return { q: q!, r: r! };
  })[4]!;
  step(battle, [{ type: 'place', dragon: id, hex }]);
  return battle;
}

const wet = { ...forestEdge, mud: forestEdge.path.slice(1, -1) };

it.each([['okibi', 400, forestEdge], ['hayate', 400, forestEdge], ['nichirin', 400, forestEdge], ['suigin', 400, forestEdge], ['kazan', 400, forestEdge], ['okibi', 20, wet], ['hibana', 20, wet], ['kitsunebi', 20, forestEdge]] as const)('foresees the shots of %s to less than %i, without touching the battle', (id, closeness, level) => {
  const battle = battleOf(id, undefined, level);
  const ahead = 3;
  const forecasts: (Shot | undefined)[] = [];
  let shots = 0;
  let foreseen = 0;
  while (battle.tick < 1500 && battle.status === 'running') {
    const before = structuredClone(battle);
    forecasts.push(shotsAhead(battle, ahead).get(id));
    expect(battle).toEqual(before);
    const event = step(battle, []).find(({ type }) => type === 'attack');
    if (event?.type !== 'attack') continue;
    shots += 1;
    const forecast = forecasts.at(-ahead);
    const [at] = event.at;
    if (forecast?.tick === battle.tick && Math.hypot(forecast.at.x - at!.x, forecast.at.z - at!.z) < closeness) foreseen += 1;
  }
  expect(shots).toBeGreaterThan(5);
  expect(foreseen / shots).toBeGreaterThan(0.8);
});

it.each([['vivacity'], ['spyglass']] as const)('foresees the shots of a dragon wearing the %s soul', (soul) => {
  const [battle, bare] = [battleOf('okibi', soul), battleOf('okibi')];
  const rhythmAndRange = (worn: Battle): number[] => {
    const shots: number[] = [];
    while (shots.length < 6 && worn.status === 'running') if (step(worn, []).some(({ type }) => type === 'attack')) shots.push(worn.tick);
    return [...shots, rangeOf(worn, 'okibi', worn.dragons[0]!.hex)];
  };
  expect(rhythmAndRange(structuredClone(battle))).not.toEqual(rhythmAndRange(bare));
  const ahead = 3;
  const forecasts: (Shot | undefined)[] = [];
  let [shots, foreseen] = [0, 0];
  while (battle.tick < 1500 && battle.status === 'running') {
    forecasts.push(shotsAhead(battle, ahead).get('okibi'));
    const event = step(battle, []).find(({ type }) => type === 'attack');
    if (event?.type !== 'attack') continue;
    shots += 1;
    const forecast = forecasts.at(-ahead);
    if (forecast?.tick === battle.tick && Math.hypot(forecast.at.x - event.at[0]!.x, forecast.at.z - event.at[0]!.z) < 400) foreseen += 1;
  }
  expect(shots).toBeGreaterThan(5);
  expect(foreseen / shots).toBeGreaterThan(0.8);
});

it('foresees nothing for a dragon held by a net or without enemies', () => {
  const battle = battleOf('hayate');
  expect(shotsAhead(battle, 20).size).toBe(0);
  while (shotsAhead(battle, 20).size === 0) step(battle, []);
  battle.dragons[0]!.held = 40;
  expect(shotsAhead(battle, 20).size).toBe(0);
});

it('does not foresee a shot at an enemy that a wall keeps out of reach', () => {
  const battle = battleOf('okibi');
  while (!shotsAhead(battle, 20).has('okibi')) step(battle, []);
  const { tick, at } = shotsAhead(battle, 20).get('okibi')!;
  expect(tick - battle.tick).toBeGreaterThan(10);
  battle.zones = [{ id: 1, kind: 'wall', dragon: 'ishigaki', at, radius: 5000, left: 100, age: 0, every: 0, damage: 0 }];
  step(battle, []);
  expect(shotsAhead(battle, 20).size).toBe(0);
});

const FRAME = 1 / 60;
const target = new THREE.Vector3(-3, 0, -2);

async function viewOf(id: DragonId) {
  const { DragonView } = await import('../src/scene/dragons.ts');
  const view = new DragonView(id);
  view.update(1, 0);
  view.update(1, 0);
  return view;
}

function matrixOf(view: { object: THREE.Object3D }): number[] {
  view.object.updateMatrixWorld(true);
  const values: number[] = [];
  view.object.traverse((node) => {
    if (node instanceof THREE.Mesh) values.push(...node.matrixWorld.elements);
  });
  return values;
}

it.each(dragonIds)('%s turns to its target smoothly and fires from its mouth', async (id) => {
  const view = await viewOf(id);
  const steps: THREE.Vector3[] = [view.mouth()];
  for (let left = WINDUP; left > 0; left -= FRAME / 8) {
    view.aim(target, left);
    view.update(FRAME / 8, 0);
    steps.push(view.mouth());
  }
  for (let i = 1; i < steps.length; i++) expect(steps[i]!.distanceTo(steps[i - 1]!)).toBeLessThan(0.25);
  view.attack(target);
  const origin = view.mouth();
  expect(origin.clone().setY(0).normalize().dot(target.clone().normalize())).toBeGreaterThan(0.9);
  for (let i = 0; i < 7; i++) view.update(0.01, 0);
  expect(view.mouth().distanceTo(origin)).toBeLessThan(0.15);
});

it.each(dragonIds)('%s keeps still when motion is reduced', async (id) => {
  reduced.matches = true;
  const view = await viewOf(id);
  view.face(target);
  view.update(1, 0);
  view.update(1, 0);
  const rest = matrixOf(view);
  const mouth = view.mouth();
  view.aim(target, WINDUP / 2);
  view.update(FRAME, 0);
  view.attack(target);
  view.update(FRAME * 3, 0);
  matrixOf(view).forEach((value, i) => expect(value).toBeCloseTo(rest[i]!));
  expect(view.mouth().distanceTo(mouth)).toBeLessThan(0.01);
});
