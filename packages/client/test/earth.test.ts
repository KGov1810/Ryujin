import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

const targets = (count: number): [THREE.Vector3, ...THREE.Vector3[]] => [new THREE.Vector3(3, 0.4, 2), ...crowdOf(count - 1)];

it('cracks the ground under the hammer of Kurogane', async () => {
  const { attackOf, effects, attacks } = await openStage();
  const attack = attackOf('kurogane', shotAt(targets(2)));
  expect(attack.rings).toEqual(['mark:rupture']);
  expect(attack.crystals.some((name) => name.startsWith('toss:'))).toBe(true);
  const mark = vi.spyOn(effects.rings, 'mark');
  const quake = vi.spyOn(effects, 'quake');
  attacks.kurogane(effects, shotAt(targets(2)));
  expect(mark.mock.calls[0]![2].radius).toBe(2.6);
  expect(quake).not.toHaveBeenCalled();
});

it('tears the whole zone open with Séisme', async () => {
  const { powerOf, effects, play, powers } = await openStage();
  const power = powerOf('kurogane', castAt([]));
  expect(power.rings).not.toContain('bands');
  expect(power.crystals.filter((name) => name.startsWith('toss:')).length).toBeGreaterThanOrEqual(30);
  const mark = vi.spyOn(effects.rings, 'mark');
  const quake = vi.spyOn(effects, 'quake');
  const cast = castAt([]);
  powers.kurogane(effects, cast);
  play(0.2);
  const rupture = mark.mock.calls.find(([kind]) => kind === 'rupture')!;
  expect(rupture[2].radius).toBe(cast.radius);
  expect(rupture[2].span).toBeGreaterThanOrEqual(1.2);
  expect(quake).toHaveBeenCalledExactlyOnceWith(cast.center, cast.radius, 0.8);
});

it.each([[false, 1], [true, 1], [false, 0.5]])('drops each rock on its victim, and the others where nobody stands (reduced motion: %s, fall: %d s)', async (matches, fall) => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches }) });
  const { effects, play, powers } = await openStage();
  const mark = vi.spyOn(effects.rings, 'mark');
  const crowd = crowdOf(5);
  const cast = castAt(crowd, { rocks: [crowd[0]!, crowd[0]!, crowd[3]!], strays: 4, fall });
  const falls: [THREE.Vector3, number][] = [];
  let now = 0;
  mark.mockImplementation((kind, at) => {
    if (kind === 'crater') falls.push([at, now]);
  });
  powers.kurogane(effects, cast);
  for (; now < 2; now += 1 / 30) play(1 / 60);
  expect(falls).toHaveLength(7);
  const gapTo = (at: THREE.Vector3, point: THREE.Vector3): number => Math.hypot(at.x - point.x, at.z - point.z);
  const hits = falls.filter(([at]) => crowd.some((point) => gapTo(at, point) < 0.72));
  expect(hits.filter(([at]) => gapTo(at, crowd[0]!) < 0.72)).toHaveLength(2);
  expect(hits.filter(([at]) => gapTo(at, crowd[3]!) < 0.72)).toHaveLength(1);
  expect(hits).toHaveLength(3);
  expect(hits[0]![0].distanceTo(hits[1]![0])).toBeGreaterThan(1.2);
  for (const [at, time] of hits) {
    expect(at.y).toBe(0);
    expect(Math.abs(time - fall)).toBeLessThanOrEqual(0.05);
  }
  for (const [at, time] of falls) {
    expect(Math.abs(time - fall)).toBeLessThanOrEqual(0.25 * fall + 0.04);
    expect(Math.hypot(at.x, at.z)).toBeLessThanOrEqual(cast.radius);
  }
});

it('lands every blow in time', async () => {
  const { effects, play, attacks, pools } = await openStage();
  const burst = vi.fn();
  for (const act of ['burst', 'mark'] as const) vi.spyOn(pools.rings.prototype, act).mockImplementation(burst);
  for (const id of ['kurogane'] as const) {
    burst.mockClear();
    attacks[id](effects, shotAt(targets(5)));
    play(0.26);
    expect(burst, id).toHaveBeenCalled();
    play(0.4);
    const landed = burst.mock.calls.length;
    play(1);
    expect(burst, id).toHaveBeenCalledTimes(landed);
  }
});
