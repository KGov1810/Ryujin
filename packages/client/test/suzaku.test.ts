import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QUARTER, SIGHT } from '../src/scene/casts/ground.ts';
import type { PieceStyle } from '../src/scene/pieces.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const SHRINE = new THREE.Vector3(-14, 0, 2);
const SKY = 4;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Plume {
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

async function watch() {
  const stage = await openStage();
  const plumes: Plume[] = [];
  const sparks: { time: number; span: number }[] = [];
  const rings = vi.spyOn(stage.effects.rings, 'burst');
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    expect(shape).toBe('plume');
    plumes.push({ at: at.clone(), style, time });
  });
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ span }) => void sparks.push({ time, span }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const last = (): number => Math.max(...[...sparks, ...plumes.map(({ time, style }) => ({ time, span: style.span }))].map(({ time, span }) => time + span));
  return { ...stage, plumes, rings, wait, last };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const landing = ({ style, time }: Plume): number => time + style.span * style.rise!;
const isOnShrine = ({ at }: Plume): boolean => flat(at, SHRINE) < 0.5;
const isOnGrass = (plume: Plume): boolean => plume.at.y < 0.1 && !isOnShrine(plume);
const fallen = (plumes: readonly Plume[]): Plume[] => plumes.filter(({ at, style }) => style.from && style.from.y - at.y > SKY);

describe('the Plume of Suzaku', () => {
  it.each([['walking', new THREE.Vector3(2.4, 0.4, 2)], ['flying', new THREE.Vector3(2.4, 1.95, 2)]])('flies from the dragon into a %s enemy in a quarter of a second, quill first', async (_, target) => {
    const { attacks, effects, plumes, rings, wait, last } = await watch();
    const shot = shotAt([target]);
    attacks.suzaku(effects, shot);
    expect(plumes).toHaveLength(1);
    const [dart] = plumes;
    expect(dart!.style.from!.distanceTo(shot.from)).toBe(0);
    expect(landing(dart!)).toBeLessThanOrEqual(0.25);
    expect(new THREE.Ray(target, SIGHT.clone().normalize()).distanceToPoint(dart!.at)).toBeLessThan(0.6);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(dart!.style.way!).dot(shot.from.clone().sub(dart!.at))).toBeGreaterThan(0);
    wait(2);
    expect(plumes.length).toBeLessThanOrEqual(16);
    expect(rings).not.toHaveBeenCalled();
    expect(last()).toBeLessThan(1.4);
  });
});

describe('the Flambée of Suzaku', () => {
  const walking = (count: number) => crowdOf(count).map((at) => (seconds: number) => at.clone().add(new THREE.Vector3(seconds, 0, 0)));

  it.each([1, 5, 40])('drops one plume on each of %i walking enemies and one on the shrine', async (count) => {
    const { powers, effects, plumes, rings, wait, last } = await watch();
    const walks = walking(count);
    powers.suzaku(effects, castAt(crowdOf(count), { walks, shrine: SHRINE }));
    wait(3);
    const falls = fallen(plumes);
    const hits = falls.filter((plume) => !isOnShrine(plume) && !isOnGrass(plume));
    expect(hits).toHaveLength(count);
    for (const walk of walks) expect(hits.some((plume) => flat(plume.at, walk(landing(plume))) < 0.6)).toBe(true);
    expect(falls.filter(isOnShrine)).toHaveLength(1);
    expect(plumes.length).toBeLessThanOrEqual(160);
    expect(rings).not.toHaveBeenCalled();
    expect(last()).toBeLessThanOrEqual(2.5);
  });

  it('leaves the road clear, with fewer plumes on the grass in a crowd', async () => {
    const grass = await Promise.all([5, 40].map(async (count) => {
      const { powers, effects, plumes, wait } = await watch();
      const cast = castAt(crowdOf(count), { walks: walking(count), shrine: SHRINE });
      powers.suzaku(effects, cast);
      wait(3);
      const strays = fallen(plumes).filter(isOnGrass);
      for (const { at } of strays) expect(Math.min(...cast.road.map((cell) => flat(cell.at, at)))).toBeGreaterThan(1);
      return strays.length;
    }));
    expect(grass[1]).toBeGreaterThan(0);
    expect(grass[1]).toBeLessThan(grass[0]!);
  });

  it('does not open the tail of Suzaku on Kagami', async () => {
    const shown = await Promise.all([{}, { copied: true as const }].map(async (change) => {
      const { powers, effects, plumes, wait } = await watch();
      powers.suzaku(effects, castAt(crowdOf(5), { shrine: SHRINE, ...change }));
      wait(0.5);
      return plumes.length;
    }));
    expect(shown).toEqual([5, 0]);
  });
});

describe('the shrine raised by Suzaku', () => {
  it('is wrapped by a wing on each side, which opens again', async () => {
    const { effects, plumes, rings, wait, last } = await watch();
    (await import('../src/scene/tricks.ts')).relight(effects, SHRINE);
    wait(3);
    const [left, right] = [-1, 1].map((side) => plumes.filter(({ at }) => Math.sign(at.x - SHRINE.x) === side));
    expect(left!.length).toBeGreaterThan(8);
    expect(right).toHaveLength(left!.length);
    for (const { at } of plumes) expect(flat(at, SHRINE)).toBeLessThan(3);
    const folds = plumes.map(({ style }) => [style.tilt!.from, style.tilt!.to]);
    const closing = folds.filter(([start, end]) => start === 0 && end! > QUARTER);
    expect(closing).toHaveLength(plumes.length / 2);
    expect(folds.filter(([start, end]) => start! > QUARTER && end === 0)).toHaveLength(closing.length);
    expect(rings).not.toHaveBeenCalled();
    expect(last()).toBeLessThanOrEqual(2.5);
  });
});

it('sets its plumes down without any flight with reduced motion', async () => {
  calm = true;
  const { attacks, powers, effects, play } = await openStage();
  attacks.suzaku(effects, shotAt([new THREE.Vector3(2.4, 0.4, 2)]));
  powers.suzaku(effects, castAt(crowdOf(5), { shrine: SHRINE }));
  (await import('../src/scene/tricks.ts')).relight(effects, SHRINE);
  play(1.3);
  const plumes = effects.pieces.object.children.find(({ name }) => name === 'plume') as THREE.InstancedMesh;
  expect(plumes.count).toBeGreaterThan(20);
  const [paths, tilts] = ['aPath', 'aTilt'].map((name) => [...plumes.geometry.getAttribute(name).array]);
  expect(paths!.every((value) => value === 0)).toBe(true);
  for (let i = 0; i < plumes.count; i++) expect(tilts![i * 4]).toBe(tilts![i * 4 + 1]);
});
