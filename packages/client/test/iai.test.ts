import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StreamLook, StreamStyle } from '../src/scene/streams.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const PARTED = 0.5;
const WALKING = new THREE.Vector3(2.4, 0, 2);
const FLYING = new THREE.Vector3(2.4, 1.15, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Stroke {
  look: StreamLook;
  path: THREE.Vector3[];
  style: StreamStyle;
  time: number;
}

interface Lasting {
  time: number;
  span: number;
}

async function watch() {
  const stage = await openStage();
  const { OPENING } = await import('../src/scene/casts/iai.ts');
  const strokes: Stroke[] = [];
  const scars: (Lasting & { at: THREE.Vector3; from: THREE.Vector3 })[] = [];
  const glints: Lasting[] = [];
  const chips: (Lasting & { look: string })[] = [];
  const marks = [vi.spyOn(stage.effects.rings, 'mark'), vi.spyOn(stage.effects.rings, 'burst')];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void strokes.push({ look, path: path.map((at) => at.clone()), style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((_, at, { from, span }) => void scars.push({ at: at.clone(), from: from!.clone(), time, span }));
  vi.spyOn(stage.effects.ribbons, 'cut').mockImplementation((_, __, ___, ____, _____, span) => void glints.push({ time, span }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ look, span }) => void chips.push({ look, time, span }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  return { ...stage, OPENING, strokes, scars, glints, chips, marks, wait };
}

const walking = (at: THREE.Vector3) => (seconds: number): THREE.Vector3 => at.clone().add(new THREE.Vector3(seconds, 0, 0));
const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const middle = ({ path }: Stroke): THREE.Vector3 => path[0]!.clone().lerp(path.at(-1)!, 0.5);
const opens = ({ style, time }: Stroke): number => time + style.ragged!;

function missOf({ path: [start, end] }: Stroke, at: THREE.Vector3): number {
  const way = end!.clone().sub(start!).setY(0).normalize();
  const reach = at.clone().sub(start!).setY(0);
  return reach.addScaledVector(way, -reach.dot(way)).length();
}

describe('the line of Iai', () => {
  it.each([['walking', WALKING], ['flying', FLYING]])('crosses a %s enemy on a diagonal within a quarter of a second', async (_, target) => {
    const { attacks, effects, strokes, marks, chips, wait } = await watch();
    const aimed = target.clone().setY(target.y + 0.4);
    attacks.iai(effects, shotAt([aimed], { walks: [walking(aimed)] }));
    wait(0.3);
    expect(strokes).toHaveLength(1);
    const [line] = strokes;
    const way = line!.path[1]!.clone().sub(line!.path[0]!);
    expect(line!.look).toBe('steel');
    expect(line!.time + line!.style.grow).toBeLessThanOrEqual(0.25);
    expect(missOf(line!, walking(target)(0.2))).toBeLessThan(0.3);
    for (const { y } of line!.path) expect(y - target.y).toBeGreaterThan(0.8);
    expect(Math.min(Math.abs(way.x), Math.abs(way.z))).toBeGreaterThan(2);
    wait(1.5);
    expect(chips.every(({ look }) => look === 'petal')).toBe(true);
    for (const mark of marks) expect(mark).not.toHaveBeenCalled();
  });

  it('opens on the enemy once the blade is back, then leaves a scar that follows it', async () => {
    const { attacks, effects, strokes, wait } = await watch();
    attacks.iai(effects, shotAt([WALKING], { walks: [walking(WALKING)] }));
    wait(2);
    const [line, gash, ...scar] = strokes;
    expect(opens(gash!)).toBeGreaterThan(line!.time + line!.style.grow);
    expect(gash!.style.width).toBeGreaterThan(line!.style.width);
    expect(flat(middle(gash!), walking(WALKING)(gash!.time))).toBeLessThan(0.3);
    expect(scar.length).toBeGreaterThan(2);
    for (const mark of scar) expect(flat(middle(mark), walking(WALKING)(mark.time))).toBeLessThan(0.3);
  });

  it('leaves no scar where the enemy fell', async () => {
    const { attacks, effects, strokes, wait } = await watch();
    attacks.iai(effects, shotAt([WALKING]));
    wait(2);
    expect(strokes).toHaveLength(2);
  });

  it('shows no blade when Kagami copies it', async () => {
    const { attacks, powers, effects, strokes, glints, wait } = await watch();
    attacks.iai(effects, shotAt([WALKING], { copied: true }));
    powers.iai(effects, castAt([WALKING], { copied: true }));
    wait(3);
    expect(glints).toEqual([]);
    expect(strokes.length).toBeGreaterThan(2);
  });
});

describe('the drawn blade of Iai', () => {
  const bend = [...Array.from({ length: 5 }, (_, i) => new THREE.Vector3(i * 1.732 - 5.2, -0.12, 2)), ...Array.from({ length: 5 }, (_, i) => new THREE.Vector3(2.6 + i * 0.866, -0.12, 3.5 + i * 1.5))].map((at, i) => ({ at, order: 20 - i }));

  it.each([1, 5, 40])('draws one line along the road for %i enemies and opens it with the bodies', async (count) => {
    const { powers, effects, strokes, OPENING, wait } = await watch();
    const points = crowdOf(count);
    powers.iai(effects, castAt(points, { walks: points.map(walking) }));
    wait(3);
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.look).toBe('steel');
    expect(opens(strokes[0]!)).toBeCloseTo(OPENING, 1);
    expect(strokes[0]!.time + strokes[0]!.style.span).toBeGreaterThanOrEqual(OPENING + PARTED);
  });

  it('follows the bends, from the first cell in reach to the one after the last, at one height', async () => {
    const { powers, effects, strokes, wait } = await watch();
    powers.iai(effects, castAt([WALKING], { road: bend, radius: 5 }));
    wait(1);
    const inReach = bend.filter(({ at }) => Math.hypot(at.x, at.z) <= 5);
    const { path } = strokes[0]!;
    const shift = path[0]!.clone().sub(inReach[0]!.at);
    expect(path).toHaveLength(inReach.length + 1);
    inReach.forEach(({ at }, i) => expect(path[i]!.clone().sub(shift).distanceTo(at)).toBeLessThan(0.001));
    expect(shift.y).toBeGreaterThan(0.8);
  });

  it('draws one line for each piece of road in reach', async () => {
    const { powers, effects, strokes, wait } = await watch();
    powers.iai(effects, castAt([WALKING], { road: [...roadAt(3), ...roadAt(-3).map(({ at, order }) => ({ at, order: order + 100 }))] }));
    wait(1);
    expect(strokes.map(({ path }) => Math.sign(path[0]!.z)).sort()).toEqual([-1, 1]);
  });

  it('cuts a flying enemy apart from the road, at its height and at the same time', async () => {
    const { powers, effects, strokes, OPENING, wait } = await watch();
    const points = [WALKING, FLYING];
    powers.iai(effects, castAt(points, { walks: points.map(walking) }));
    wait(3);
    const [road, wing] = strokes;
    expect(strokes).toHaveLength(2);
    expect(wing!.path[0]!.y - road!.path[0]!.y).toBeGreaterThan(1.15);
    expect(opens(wing!)).toBe(opens(road!));
    expect(missOf(wing!, FLYING)).toBeLessThan(0.3);
    expect(Math.abs(middle(wing!).x - walking(FLYING)(OPENING + PARTED / 2).x)).toBeLessThan(0.01);
  });

  it('never runs more than forty lines', async () => {
    const { powers, effects, strokes, wait } = await watch();
    const points = crowdOf(60).map((at) => at.setY(1.15));
    powers.iai(effects, castAt(points, { walks: points.map(walking) }));
    wait(1);
    expect(strokes).toHaveLength(40);
  });

  it('leaves a scar that goes with each enemy still walking, none where one fell', async () => {
    const { powers, effects, scars, OPENING, wait } = await watch();
    powers.iai(effects, castAt([WALKING, new THREE.Vector3(-2, 0, 2)], { walks: [walking(WALKING), () => new THREE.Vector3(-2, 0, 2)] }));
    wait(3);
    expect(scars).toHaveLength(1);
    const [{ at, from, time, span }] = scars as [(typeof scars)[number]];
    expect(time).toBeGreaterThan(OPENING);
    expect(Math.abs(from.x - walking(WALKING)(time).x)).toBeLessThan(0.05);
    expect(Math.abs(at.x - walking(WALKING)(time + span).x)).toBeLessThan(0.05);
  });

  it.each([false, true])('is over in 2.5 seconds (reduced motion: %s)', async (isCalm) => {
    calm = isCalm;
    const { powers, effects, strokes, scars, glints, chips, wait } = await watch();
    powers.iai(effects, castAt([WALKING, FLYING], { walks: [WALKING, FLYING].map(walking) }));
    wait(3);
    for (const { time, span } of [...strokes.map(({ time, style }) => ({ time, span: style.span })), ...scars, ...glints, ...chips]) expect(time + span).toBeLessThanOrEqual(2.5);
    expect(strokes).toHaveLength(2);
    expect(scars).toHaveLength(isCalm ? 0 : 2);
  });
});
