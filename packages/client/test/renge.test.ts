import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 60;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Petal {
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

async function watch() {
  const stage = await openStage();
  const petals: Petal[] = [];
  const sparks: { at: THREE.Vector3; time: number; span: number }[] = [];
  const rings = vi.spyOn(stage.effects.rings, 'burst');
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    expect(shape).toBe('petal');
    petals.push({ at: at.clone(), style, time });
  });
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ at, span }) => void sparks.push({ at: at.clone(), time, span }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const last = (): number => Math.max(...[...sparks, ...petals.map(({ time, style }) => ({ time, span: style.span }))].map(({ time, span }) => time + span));
  return { ...stage, petals, sparks, rings, wait, last };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const tipOf = ({ at, style: { size, way } }: Petal, angle: number): THREE.Vector3 =>
  new THREE.Vector3(0, (size as THREE.Vector3).y, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), angle).applyQuaternion(way!).add(at);
const shutTip = (petal: Petal): THREE.Vector3 => tipOf(petal, petal.style.tilt!.from);
const openTip = (petal: Petal): THREE.Vector3 => tipOf(petal, petal.style.tilt!.to!);
const around = (petals: readonly Petal[], ally: THREE.Vector3): Petal[] => petals.filter(({ at, style }) => !style.tint && flat(at, ally) < 0.6);
const reachOf = (petals: readonly Petal[], ally: THREE.Vector3): number => Math.max(...around(petals, ally).map((petal) => flat(openTip(petal), ally)));
const team = (count: number): THREE.Vector3[] => Array.from({ length: count }, (_, i) => new THREE.Vector3((i % 4) * 5 - 8, 0, -6 - Math.trunc(i / 4) * 5));
const center = new THREE.Vector3();

describe('the Bouton of Renge', () => {
  it.each([['walking', 0.4], ['flying', 1.95]])('shuts on a %s enemy in a quarter of a second, then bursts open', async (_, height) => {
    const { attacks, effects, petals, rings, wait, last } = await watch();
    const shot = shotAt([new THREE.Vector3(2, height, 2)], { walks: [(seconds) => new THREE.Vector3(2 - seconds, height, 2)] });
    attacks.renge(effects, shot);
    wait(0.25);
    const bud = [...petals];
    const middle = bud.reduce((sum, { at }) => sum.add(at), new THREE.Vector3()).divideScalar(bud.length);
    expect(bud.length).toBeGreaterThanOrEqual(5);
    expect(flat(middle, shot.walks[0]!(0.25))).toBeLessThan(0.6);
    for (const { time, style: { span, rise, tilt, from } } of bud) {
      expect(from!.distanceTo(shot.from)).toBeLessThan(0.5);
      expect(time + span * Math.max(rise!, tilt!.end!)).toBeLessThanOrEqual(0.25);
      expect(time + span).toBeGreaterThan(0.45);
    }
    const width = (tips: THREE.Vector3[]): number => Math.max(...tips.flatMap((a) => tips.map((b) => flat(a, b))));
    expect(width(bud.map((petal) => tipOf(petal, petal.style.tilt!.to!)))).toBeLessThan(0.5);
    wait(2);
    const flower = petals.slice(bud.length);
    expect(width(flower.map(openTip))).toBeGreaterThan(1.8);
    expect(width(flower.map(shutTip))).toBeLessThan(1);
    expect(petals.length).toBeLessThanOrEqual(16);
    expect(rings).not.toHaveBeenCalled();
    expect(last()).toBeLessThan(1.3);
  });
});

describe('the Éveil of Renge', () => {
  it.each([1, 5, 12, 20])('opens a flower around each of %i allies, none around itself, over at 2.5 s', async (count) => {
    const { powers, effects, petals, rings, wait, last } = await watch();
    const allies = team(count);
    powers.renge(effects, castAt([], { center, dragons: [center, ...allies] }));
    wait(3);
    for (const ally of allies) {
      const flower = around(petals, ally);
      expect(flower.length).toBeGreaterThanOrEqual(5);
      expect(flower.length).toBeLessThanOrEqual(9);
      for (const petal of flower) expect(flat(openTip(petal), ally)).toBeGreaterThan(flat(shutTip(petal), ally) + 0.3);
    }
    expect(around(petals, center)).toEqual([]);
    expect(petals.length).toBeLessThanOrEqual(160);
    expect(rings).not.toHaveBeenCalled();
    expect(last()).toBeLessThanOrEqual(2.5);
  });

  it('opens smaller flowers, which do not touch, around neighbours', async () => {
    const { powers, effects, petals, wait } = await watch();
    const [left, right, alone] = [new THREE.Vector3(5, 0, -5), new THREE.Vector3(6.73, 0, -5), new THREE.Vector3(-6, 0, -6)];
    powers.renge(effects, castAt([], { center, dragons: [center, left!, right!, alone!] }));
    wait(3);
    expect(reachOf(petals, left!) + reachOf(petals, right!)).toBeLessThan(1.73);
    expect(reachOf(petals, alone!)).toBeGreaterThan(reachOf(petals, left!) + 0.3);
  });

  it('keeps its petals off the middle of the road', async () => {
    const { powers, effects, petals, wait } = await watch();
    const beside = new THREE.Vector3(6, 0, 0.5);
    powers.renge(effects, castAt([], { center, dragons: [center, beside], road: roadAt(2) }));
    wait(3);
    expect(Math.max(...petals.map((petal) => openTip(petal).z))).toBeLessThan(1.6);
  });

  it('raises less pollen around each ally beyond five', async () => {
    const perAlly = async (count: number): Promise<number> => {
      vi.resetModules();
      const { powers, effects, sparks, wait } = await watch();
      powers.renge(effects, castAt([], { center, dragons: [center, ...team(count)] }));
      wait(3);
      expect(sparks.length).toBeLessThanOrEqual(400);
      return sparks.length / count;
    };
    const few = await perAlly(5);
    expect(few).toBeGreaterThan(20);
    expect(await perAlly(12)).toBeLessThan(few * 0.6);
  });

  it('opens around Renge when Kagami copies it, and around the caster when it stands alone', async () => {
    const { powers, effects, petals, wait } = await watch();
    const renge = new THREE.Vector3(5, 0, -5);
    powers.renge(effects, castAt([], { center, dragons: [renge, center], copied: true }));
    wait(3);
    expect(around(petals, renge)).toHaveLength(9);
    expect(around(petals, center)).toEqual([]);
    powers.renge(effects, castAt([], { center, dragons: [center] }));
    wait(3);
    expect(around(petals, center)).toHaveLength(9);
  });

  it('shows the flowers without pollen in reduced motion', async () => {
    calm = true;
    const { powers, effects, petals, sparks, wait } = await watch();
    const allies = team(3);
    powers.renge(effects, castAt([], { center, dragons: [center, ...allies] }));
    wait(3);
    for (const ally of allies) expect(around(petals, ally)).toHaveLength(9);
    expect(sparks.filter(({ at }) => flat(at, center) > 1)).toEqual([]);
  });
});
