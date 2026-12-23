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

it.each([[false, 10], [true, 3]])('drops boulders between the enemies (reduced motion: %s)', async (matches, count) => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches }) });
  const { effects, play, powers } = await openStage();
  const mark = vi.spyOn(effects.rings, 'mark');
  const cast = castAt(crowdOf(5));
  const falls: [THREE.Vector3, number][] = [];
  let now = 0;
  mark.mockImplementation((kind, at, { radius }) => {
    if (kind === 'crater') falls.push([at, now]);
    if (kind === 'crater') expect(radius).toBe(0.9);
  });
  powers.kurogane(effects, cast);
  for (; now < 2; now += 1 / 30) play(1 / 60);
  expect(falls).toHaveLength(count);
  for (const [at, time] of falls) {
    expect(time).toBeGreaterThanOrEqual(0.7);
    expect(time).toBeLessThanOrEqual(1.2);
    expect(Math.hypot(at.x, at.z)).toBeLessThanOrEqual(cast.radius);
    for (const point of cast.points) expect(Math.hypot(at.x - point.x, at.z - point.z)).toBeGreaterThanOrEqual(0.8);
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
