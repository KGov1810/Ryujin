import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

const target = (): [THREE.Vector3] => [new THREE.Vector3(3, 0.4, 2)];

async function recorded() {
  const stage = await openStage();
  const run = vi.spyOn(stage.effects.streams, 'run');
  const show = vi.spyOn(stage.effects.pieces, 'show');
  return { ...stage, run, show };
}

it('strikes the target with an ice lance and frosts the ground under it', async () => {
  const { effects, play, attacks, run, show } = await recorded();
  const link = vi.spyOn(effects.crystals, 'link');
  const burst = vi.spyOn(effects.rings, 'burst');
  attacks.tsurara(effects, shotAt(target()));
  expect(link).toHaveBeenCalled();
  play(0.26);
  expect(run.mock.calls.length).toBeGreaterThan(0);
  play(1);
  expect(run.mock.calls.every(([look]) => look === 'frost')).toBe(true);
  expect(show).not.toHaveBeenCalled();
  expect(burst).not.toHaveBeenCalled();
});

it('shuts the target of the fifth attack in an ice block', async () => {
  const { effects, play, attacks, show } = await recorded();
  attacks.tsurara(effects, shotAt(target(), { special: true }));
  play(1);
  expect(show.mock.calls.map(([shape]) => shape)).toEqual(['icecube']);
  expect([show.mock.calls[0]![1].x, show.mock.calls[0]![1].z]).toEqual([3, 2]);
});

it('draws a snowflake of six frost branches from the dragon, with side twigs', async () => {
  const { effects, play, powers, run } = await recorded();
  const burst = vi.spyOn(effects.rings, 'burst');
  const cast = castAt(crowdOf(3));
  powers.tsurara(effects, cast);
  play(2.5);
  const fromDragon = ([, path]: (typeof run.mock.calls)[number]): boolean => Math.hypot(path[0]!.x - cast.center.x, path[0]!.z - cast.center.z) < 1;
  const branches = run.mock.calls.filter(fromDragon);
  expect(branches).toHaveLength(6);
  expect(run.mock.calls.length - branches.length).toBeGreaterThanOrEqual(12);
  expect(run.mock.calls.every(([look]) => look === 'frost')).toBe(true);
  const lengths = branches.map(([, path]) => Math.round(path.at(-1)!.length() * 10));
  expect(new Set(lengths).size).toBeGreaterThan(1);
  expect(burst).not.toHaveBeenCalled();
});

it.each([4.33, 6.06, 7.79, 9.53])('frosts nearly the whole of a zone of %f, without spilling over', async (radius) => {
  const { effects, play, powers, run } = await recorded();
  const sprout = vi.spyOn(effects.crystals, 'sprout');
  powers.tsurara(effects, castAt([], { radius }));
  play(2.5);
  const away = ({ x, z }: THREE.Vector3): number => Math.hypot(x, z);
  const frost = Math.max(...run.mock.calls.flatMap(([, path]) => path.map(away)));
  expect(frost / radius).toBeGreaterThan(0.92);
  expect(frost / radius).toBeLessThan(0.98);
  const spikes = sprout.mock.calls.map(([, , tip]) => away(tip) / radius);
  expect(Math.max(...spikes)).toBeGreaterThan(0.8);
  expect(Math.max(...spikes)).toBeLessThan(0.98);
});

it.each([4.33, 5.05, 6.06, 7.79, 9.53])('grows no spike over an enemy in a zone of %f', async (radius) => {
  const { effects, play, powers } = await recorded();
  const sprout = vi.spyOn(effects.crystals, 'sprout');
  const enemies = Array.from({ length: 24 }, (_, i) => new THREE.Vector3(((i % 6) - 2.5) * radius * 0.3, 0.4, (Math.floor(i / 6) - 1.5) * radius * 0.35));
  powers.tsurara(effects, castAt(enemies, { radius }));
  play(2.5);
  expect(sprout).toHaveBeenCalled();
  for (const [, , tip] of sprout.mock.calls) for (const enemy of enemies) expect(Math.hypot(tip.x - enemy.x, tip.z - enemy.z)).toBeGreaterThan(0.4);
});

it.each([[3, 3], [30, 20]])('closes a block around each of %i enemies', async (enemies, blocks) => {
  const { effects, play, powers, show } = await recorded();
  powers.tsurara(effects, castAt(crowdOf(enemies)));
  play(2.5);
  const cubes = show.mock.calls.filter(([shape]) => shape === 'icecube');
  expect(cubes).toHaveLength(blocks);
  expect(new Set(cubes.map(([, , { turn }]) => turn)).size).toBe(blocks);
});

it('ends Blizzard within two and a half seconds', async () => {
  const { effects, play, powers, run, show } = await recorded();
  const ends: number[] = [];
  let now = 0;
  run.mockImplementation((_look, _path, { span }) => ends.push(now + span));
  show.mockImplementation((_shape, _at, { span }) => ends.push(now + span));
  powers.tsurara(effects, castAt(crowdOf(20)));
  for (; now < 2.5; now += 1 / 30) play(1 / 60);
  expect(Math.max(...ends)).toBeLessThanOrEqual(2.5);
});
