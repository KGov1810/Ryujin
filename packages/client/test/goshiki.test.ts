import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cast, Shot } from '../src/scene/spells.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const FIRE = 0;
const LIGHTNING = 2;
const VENOM = 3;
const WIND = 4;
const HELD = 1;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Sight {
  name: string;
  at: THREE.Vector3;
  from?: THREE.Vector3 | undefined;
  time: number;
  lands: number;
  ends: number;
  size: number;
}

async function watch() {
  const stage = await openStage();
  const { effects } = stage;
  const seen: Sight[] = [];
  let time = 0;
  const note = (name: string, at: THREE.Vector3, span: number, more: Partial<Sight> = {}): void => void seen.push({ name, at: at.clone(), time, lands: time, ends: time + span, size: 0, ...more });
  vi.spyOn(effects.pieces, 'show').mockImplementation((shape, at, { size, span, from, rise = 0 }) => note(shape, at, span, { from: from?.clone(), lands: time + span * rise, size: typeof size === 'number' ? size : size.y }));
  vi.spyOn(effects.sparks, 'emit').mockImplementation(({ look, at, span }) => note(`spark:${look}`, at, span));
  vi.spyOn(effects.crystals, 'link').mockImplementation((element, from, to, _, span) => note(element, from.clone().lerp(to, 0.5), span));
  vi.spyOn(effects.crystals, 'sprout').mockImplementation((element, from, _, __, span) => note(element, from, span));
  vi.spyOn(effects.ribbons, 'trail').mockImplementation((_, from, to, __, ___, span) => note('trail', to, span, { from: from.clone() }));
  vi.spyOn(effects.ribbons, 'curl').mockImplementation((at, _, __, ___, span) => note('curl', at, span));
  vi.spyOn(effects.streams, 'run').mockImplementation((_, path, { span, grow }) => note('stream', path[Math.floor(path.length / 2)]!, span, { from: path[0]!.clone(), lands: time + grow }));
  const circles = [vi.spyOn(effects.rings, 'burst'), vi.spyOn(effects.ribbons, 'orbit')];
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      effects.update(FRAME);
    }
  };
  const powerOf = (cast: Cast): void => {
    stage.powers.goshiki(effects, cast);
    wait(3);
  };
  const attackOf = (shot: Shot): void => {
    stage.attacks.goshiki(effects, shot);
    wait(2);
  };
  const named = (name: string): Sight[] => seen.filter((sight) => sight.name === name);
  return { ...stage, seen, circles, wait, powerOf, attackOf, named };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const SIGHT = new THREE.Vector3(0, 0.88, 0.48).normalize();
const onScreen = (at: THREE.Vector3, target: THREE.Vector3): number => new THREE.Ray(target, SIGHT).distanceToPoint(at);
const target = (): THREE.Vector3 => new THREE.Vector3(2.4, 0.4, 2);

describe('the five breaths of Goshiki', () => {
  it.each([0, 1, 2, 3, 4])('breath %i leaves its own tail and reaches the enemy in a quarter of a second', async (breath) => {
    const { attackOf, seen, circles } = await watch();
    const { tailOf } = await import('../src/scene/casts/goshiki.ts');
    const shot = shotAt([target()], { breath });
    attackOf(shot);
    const starts = seen.filter(({ time }) => time < 0.02);
    expect(starts.length).toBeGreaterThan(0);
    for (const { from, at } of starts) expect((from ?? at).distanceTo(tailOf(shot.center, shot.points[0], breath))).toBeLessThan(0.6);
    const hits = seen.filter(({ lands, at }) => lands > 0.15 && lands <= 0.25 && onScreen(at, target()) < 1.2);
    expect(hits.length).toBeGreaterThan(0);
    expect(Math.max(...seen.map(({ ends }) => ends))).toBeLessThan(1.1);
    for (const circle of circles) expect(circle).not.toHaveBeenCalled();
  });

  it('puts each tail on its own side of the dragon, whatever it faces', async () => {
    const { tailOf } = await import('../src/scene/casts/goshiki.ts');
    const sideways = [0, 1, 2, 3, 4].map((breath) => tailOf(new THREE.Vector3(), new THREE.Vector3(-3, 0, 0), breath).z);
    expect(sideways).toEqual([...sideways].sort((a, b) => a - b));
    for (let breath = 0; breath < 5; breath++) expect(tailOf(new THREE.Vector3(5, 0, 5), new THREE.Vector3(5, 0, 9), breath).z).toBeLessThan(5);
  });

  it.each([0, 1, 2, 3, 4])('breath %i starts from the mouth of Kagami when copied', async (breath) => {
    const { attackOf, seen } = await watch();
    const shot = shotAt([target()], { breath, copied: true });
    attackOf(shot);
    for (const { from, at } of seen.filter(({ time }) => time < 0.02)) expect((from ?? at).distanceTo(shot.from)).toBeLessThan(0.6);
  });

  it('bounces the lightning on two other enemies', async () => {
    const { attackOf, named } = await watch();
    const points = [target(), new THREE.Vector3(4, 0.4, 2), new THREE.Vector3(5.6, 0.4, 2)] as const;
    attackOf(shotAt([...points], { breath: LIGHTNING }));
    for (const point of points) expect(named('bolt').some(({ at, time }) => time > 0.2 && onScreen(at, point) < 0.8)).toBe(true);
  });

  it('throws one heavy drop of venom and several flames, and rolls the wind up', async () => {
    const shown = await Promise.all([VENOM, FIRE, WIND].map(async (breath) => {
      const { attackOf, seen } = await watch();
      attackOf(shotAt([target()], { breath }));
      return seen;
    }));
    const [venom, fire, wind] = shown.map((seen) => seen.filter(({ name }) => !name.startsWith('spark')));
    expect(venom!.filter(({ name, size }) => name === 'drop' && size > 0.9)).toHaveLength(1);
    expect(fire!.filter(({ name, time }) => name === 'ember' && time < 0.1)).toHaveLength(8);
    expect(wind!.filter(({ name, time }) => name === 'stream' && time > 0.2)).toHaveLength(2);
  });
});

describe('the Arc-en-ciel of Goshiki', () => {
  const walking = (count: number) => crowdOf(count).map((at) => (seconds: number) => at.clone().add(new THREE.Vector3(seconds * 0.5, 0, 0)));
  const bent = (): Cast['road'] => Array.from({ length: 16 }, (_, order) => ({ at: order < 8 ? new THREE.Vector3((order - 8) * 1.7, 0, 2) : new THREE.Vector3((order - 8) * 0.85, 0, 2 - (order - 8) * 1.5), order }));
  const isInCord = ({ name, time, ends }: Sight): boolean => !name.startsWith('spark') && name !== 'trail' && time < HELD && ends > HELD;

  it('plaits five strands above the road, bends included', async () => {
    const { powerOf, seen } = await watch();
    const road = bent();
    powerOf(castAt(crowdOf(5), { road, radius: 7.8 }));
    const cord = seen.filter(isInCord);
    expect(new Set(cord.map(({ name }) => name))).toEqual(new Set(['ember', 'ice', 'bolt', 'drop', 'stream']));
    for (const { at } of cord) {
      expect(at.y).toBeGreaterThan(1.7);
      expect(Math.min(...road.map((cell) => flat(cell.at, at)))).toBeLessThan(1.7);
    }
    for (const { at } of road.filter((cell) => cell.at.length() < 6.5)) expect(Math.min(...cord.map((sight) => flat(sight.at, at)))).toBeLessThan(1.5);
  });

  it('comes undone from its middle', async () => {
    const { powerOf, seen } = await watch();
    powerOf(castAt(crowdOf(5)));
    const embers = seen.filter((sight) => isInCord(sight) && sight.name === 'ember').sort((a, b) => a.at.x - b.at.x);
    const middle = embers.reduce((best, sight) => (sight.ends < best.ends ? sight : best));
    expect(Math.abs(embers.indexOf(middle) - (embers.length - 1) / 2)).toBeLessThan(3);
    for (const end of [embers[0]!, embers.at(-1)!]) expect(end.ends).toBeGreaterThan(middle.ends + 0.2);
  });

  it.each([1, 5, 40])('gives the five matters to each of %i walking enemies', async (count) => {
    const { powerOf, seen, circles } = await watch();
    const walks = walking(count);
    powerOf(castAt(crowdOf(count), { walks }));
    const marks = seen.filter(({ name, time, ends }) => !name.startsWith('spark') && time > HELD && ends > 2.2);
    for (const walk of walks) for (const names of [['ember'], ['ice'], ['bolt'], ['drop'], ['curl', 'stream']]) expect(marks.some(({ name, at }) => names.includes(name) && onScreen(at, walk(1.9)) < 1.4), names[0]).toBe(true);
    if (count === 40) {
      expect(seen.filter(({ name }) => ['ember', 'bolt', 'drop'].includes(name)).length).toBeLessThanOrEqual(160);
      expect(seen.filter(({ name }) => name.startsWith('spark')).length).toBeLessThanOrEqual(400);
    }
    expect(Math.max(...seen.map(({ ends }) => ends))).toBeLessThanOrEqual(2.5);
    for (const circle of circles) expect(circle).not.toHaveBeenCalled();
  });

  it('keeps its cord with reduced motion, but lets nothing fall from it', async () => {
    const [usual, quiet] = [await watch(), await watch()];
    usual.powerOf(castAt(crowdOf(3)));
    calm = true;
    quiet.powerOf(castAt(crowdOf(3)));
    const falling = (seen: readonly Sight[]): number => seen.filter(({ at, time, from }) => time > HELD && from && from.y > 1.7 && at.y > 0.4 && from.distanceTo(at) < 2).length;
    expect(quiet.seen.filter(isInCord)).toHaveLength(usual.seen.filter(isInCord).length);
    expect(falling(quiet.seen)).toBeLessThan(falling(usual.seen) / 3);
  });
});
