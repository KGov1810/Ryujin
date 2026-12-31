import { createBattle, forestEdge, sameRank, step, toPlane } from '@ryujin/sim';
import type { Battle, BattleEvent, Wisp } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Spark } from '../src/scene/sparks.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const TARGET = new THREE.Vector3(3, 0.4, 2);
let calm = false;

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

afterEach(() => vi.restoreAllMocks());

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function sparksOf(run: (stage: Awaited<ReturnType<typeof openStage>>) => void): Promise<(Spark & { time: number })[]> {
  const stage = await openStage();
  const sparks: (Spark & { time: number })[] = [];
  let time = 0;
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation((spark) => void sparks.push({ ...spark, at: spark.at.clone(), time }));
  run(stage);
  for (; time < 3; time += FRAME) stage.effects.update(FRAME);
  return sparks;
}

describe('the five breaths of Goshiki', () => {
  const lookOf = async (breath?: number, mixed?: number) => {
    const { attackOf } = await openStage();
    const [first, ...others] = crowdOf(3);
    return attackOf('goshiki', shotAt([first!, ...others], { ...(breath !== undefined && { breath }), ...(mixed && { mixed }) }));
  };

  it('all look different, and start with fire', async () => {
    const looks = await Promise.all([0, 1, 2, 3, 4].map((breath) => lookOf(breath)));
    expect(new Set(looks.map((look) => JSON.stringify(look))).size).toBe(5);
    expect(looks.map(({ sparks, crystals, streams, ribbons }) => [sparks.includes('flame'), crystals.includes('ice'), crystals.includes('lightning'), streams.includes('mud'), ribbons.includes('curl')].indexOf(true))).toEqual([0, 1, 2, 3, 4]);
    expect((await lookOf()).sparks).toEqual(looks[0]!.sparks);
  });

  it('are mixed two by two once fully fused, the last one with the first', async () => {
    const icy = await lookOf(1, 2);
    expect(icy.crystals).toContain('ice');
    expect(icy.crystals).toContain('lightning');
    const windy = await lookOf(4, 2);
    expect(windy.ribbons).toContain('curl');
    expect(windy.sparks).toContain('flame');
  });
});

describe('the golden rain of Kogane', () => {
  const falling = (sparks: readonly Spark[]): Spark[] => sparks.filter(({ look, at }) => look === 'seal' && at.y > 5);

  it.each([[10, 10], [40, 40], [200, 40]])('drops, for %i energy, %i coins', async (energy, coins) => {
    const { MOST_COINS } = await import('../src/scene/casts/kogane.ts');
    expect(MOST_COINS).toBe(40);
    const enemies = crowdOf(3);
    const sparks = falling(await sparksOf(({ powers, effects }) => powers.kogane(effects, castAt(Array.from({ length: energy }, (_, i) => enemies[i % 3]!)))));
    expect(sparks).toHaveLength(coins);
    for (const { at } of sparks) expect(Math.min(...enemies.map((enemy) => flat(enemy, at)))).toBeLessThan(0.6);
  });

  it('has fewer coins with reduced motion', async () => {
    calm = true;
    expect(falling(await sparksOf(({ powers, effects }) => powers.kogane(effects, castAt(crowdOf(200)))))).toHaveLength(12);
  });
});

describe('the webs of Kumo', () => {
  const fire: Wisp = { id: 1, dragon: 'kitsunebi', hex: forestEdge.path[3]!, isStrewn: false, damage: 86, radius: 1800 };
  const webAt = (id: number, change: Partial<Wisp> = {}): Wisp => ({ id, dragon: 'kumo', hex: forestEdge.path[id]!, isStrewn: false, damage: 90, radius: 800, hold: 30, ...change });

  async function hang(wisps: Wisp[]) {
    const { Foxfires } = await import('../src/scene/foxfires.ts');
    const { Webs } = await import('../src/scene/webs.ts');
    const battle: Battle = createBattle(forestEdge, 1, sameRank(['kitsunebi', 'kumo'], 1));
    battle.wisps = wisps;
    const [fires, webs] = [new Foxfires(), new Webs()];
    const spun: { spider: string; at: THREE.Vector3 }[] = [];
    webs.onSpin = (spider, at) => spun.push({ spider, at });
    const show = (time: number): void => [fires, webs].forEach((layer) => layer.update(battle, time, () => 0));
    const flames = fires.object.children[1] as THREE.InstancedMesh;
    const placed = new THREE.Matrix4();
    const sizeOf = (index: number): number => {
      webs.object.getMatrixAt(index, placed);
      return new THREE.Vector3().setFromMatrixScale(placed).x;
    };
    return { battle, webs, flames, spun, show, sizeOf };
  }

  it('lie on the road, and are not drawn as fox fires', async () => {
    const { hexToWorld } = await import('../src/scene/units.ts');
    const { webs, flames, show } = await hang([fire, webAt(5), webAt(6)]);
    show(0);
    expect([flames.count, webs.object.count]).toEqual([1, 2]);
    const placed = new THREE.Matrix4();
    webs.object.getMatrixAt(1, placed);
    const at = new THREE.Vector3().setFromMatrixPosition(placed);
    expect(flat(at, hexToWorld(forestEdge.path[6]!))).toBeLessThan(0.01);
    expect(at.y).toBeLessThan(0.1);
  });

  it('open when the thread lands, one after the other, and leave when they are torn', async () => {
    const { battle, webs, show, sizeOf } = await hang([webAt(5, { isStrewn: true }), webAt(6, { isStrewn: true })]);
    show(0);
    expect(sizeOf(0)).toBe(0);
    show(0.45);
    expect(sizeOf(0)).toBeGreaterThan(sizeOf(1));
    show(2);
    for (const web of [0, 1]) expect(sizeOf(web)).toBeCloseTo(1);
    battle.wisps = [];
    show(2.1);
    expect(webs.object.count).toBe(0);
  });

  it('are spun once by Kumo, except those of her power, which has its own threads', async () => {
    const { spun, show } = await hang([fire, webAt(5), webAt(6, { isStrewn: true })]);
    show(0);
    show(1);
    expect(spun.map(({ spider }) => spider)).toEqual(['kumo']);
  });

  it('are eighty at most', async () => {
    const { webs, show } = await hang(Array.from({ length: 100 }, (_, i) => webAt(i + 1, { hex: forestEdge.path[i % forestEdge.path.length]! })));
    show(0);
    expect(webs.object.count).toBe(80);
  });
});

describe('the special actions', () => {
  const [FROM, TO] = [new THREE.Vector3(3, 0, 2), new THREE.Vector3(-3, 0, 2)];
  const acts = {
    drum: async (stage: Awaited<ReturnType<typeof openStage>>) => (await import('../src/scene/casts/taiko.ts')).beat(stage.effects, new THREE.Vector3(), 6, crowdOf(30)),
    swallow: async (stage: Awaited<ReturnType<typeof openStage>>) => (await import('../src/scene/tricks.ts')).swallow(stage.effects, FROM, TO),
    rewind: async (stage: Awaited<ReturnType<typeof openStage>>) => (await import('../src/scene/tricks.ts')).rewind(stage.effects, new THREE.Vector3(), [FROM, FROM], [TO, TO]),
    revive: async (stage: Awaited<ReturnType<typeof openStage>>) => (await import('../src/scene/tricks.ts')).relight(stage.effects, TO),
    spore: async (stage: Awaited<ReturnType<typeof openStage>>) => (await import('../src/scene/tricks.ts')).impacts.spore!(stage.effects, FROM),
    snare: async (stage: Awaited<ReturnType<typeof openStage>>) => (await import('../src/scene/tricks.ts')).impacts.snare!(stage.effects, FROM),
  };

  it.each(Object.keys(acts) as (keyof typeof acts)[])('%s shows at once, then leaves nothing', async (act) => {
    const stage = await openStage();
    stage.play(0.1);
    const drawn = (): number => stage.effects.object.children.filter((child) => child.visible).length;
    await acts[act](stage);
    stage.play(0.1);
    expect(drawn()).toBeGreaterThan(0);
    stage.play(3);
    expect(drawn()).toBe(0);
  });

  it('a swallowed enemy leaves a hole behind, then another where it comes out', async () => {
    const stage = await openStage();
    const mark = vi.spyOn(stage.effects.rings, 'mark');
    await acts.swallow(stage);
    expect(mark.mock.calls.map(([, at]) => at.x)).toEqual([FROM.x]);
    stage.play(0.3);
    expect(mark.mock.calls.map(([, at]) => at.x)).toEqual([FROM.x, TO.x]);
  });

  it('a rewound enemy leaves a trail from where it was to where it is back', async () => {
    const stage = await openStage();
    const trail = vi.spyOn(stage.effects.ribbons, 'trail');
    await acts.rewind(stage);
    expect(trail).toHaveBeenCalledTimes(4);
    for (const [element, from, to] of trail.mock.calls) {
      expect(element).toBe('lightning');
      expect([from.x, to.x]).toEqual([FROM.x, TO.x]);
    }
  });

  it('the warm light of Suzaku falls on the shrine', async () => {
    const shrine = new THREE.Vector3(8, 0, 6);
    const sparks = await sparksOf(({ powers, effects }) => powers.suzaku(effects, castAt([TARGET], { shrine })));
    expect(sparks.filter(({ look }) => look === 'sun').map(({ at }) => flat(at, shrine))).toEqual([0]);
  });
});

describe('an enemy swallowed by Mogura', () => {
  async function swallowed() {
    const { EnemyCrowd } = await import('../src/scene/enemies.ts');
    const { hexToWorld } = await import('../src/scene/units.ts');
    const battle = createBattle(forestEdge, 1);
    const crowd = new EnemyCrowd();
    while (battle.enemies.length === 0) step(battle, []);
    const [enemy] = battle.enemies;
    battle.enemies = [enemy!];
    enemy!.progress = 6000;
    crowd.remember(battle);
    enemy!.progress = 2000;
    const event: BattleEvent = { type: 'swallow', dragon: 'mogura', enemy: enemy!.id, from: toPlane(forestEdge.path[6]!), at: toPlane(forestEdge.path[2]!) };
    crowd.follow(battle, [event]);
    const camera = new THREE.PerspectiveCamera();
    const show = (elapsed: number): THREE.Vector3 => {
      crowd.update(battle, 1, elapsed, 0, camera);
      const body = crowd.object.children.find((child) => (child as THREE.InstancedMesh).count === 1) as THREE.InstancedMesh;
      const placed = new THREE.Matrix4();
      body.getMatrixAt(0, placed);
      return new THREE.Vector3().setFromMatrixPosition(placed);
    };
    return { show, home: hexToWorld(forestEdge.path[2]!) };
  }

  it('waits under the ground where it comes out, without sliding along the road', async () => {
    const { show, home } = await swallowed();
    const buried = show(0.05);
    expect(flat(buried, home)).toBeLessThan(0.5);
    expect(buried.y).toBeLessThan(-1);
    const out = show(1);
    expect(flat(out, home)).toBeLessThan(0.5);
    expect(out.y).toBeGreaterThan(-0.2);
  });

  it('is there at once with reduced motion', async () => {
    calm = true;
    const { show, home } = await swallowed();
    const out = show(0.05);
    expect(flat(out, home)).toBeLessThan(0.5);
    expect(out.y).toBeGreaterThan(-0.2);
  });
});
