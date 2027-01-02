import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceShape, PieceStyle } from '../src/scene/pieces.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const TARGET = new THREE.Vector3(2.4, 0.4, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Coin {
  shape: PieceShape;
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

async function watch() {
  const stage = await openStage();
  const coins: Coin[] = [];
  const sparks: { time: number; span: number }[] = [];
  const rings = vi.spyOn(stage.effects.rings, 'burst');
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void coins.push({ shape, at: at.clone(), style, time }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ span }) => void sparks.push({ time, span }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const last = (): number => Math.max(...[...sparks, ...coins.map(({ time, style }) => ({ time, span: style.span }))].map(({ time, span }) => time + span));
  return { ...stage, coins, rings, wait, last };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const landing = ({ style, time }: Coin): number => time + style.span * style.rise!;
const lying = (coins: readonly Coin[]): Coin[] => coins.filter(({ at }) => at.y < 0.2);
const shared = (count: number, enemies: readonly THREE.Vector3[]): THREE.Vector3[] => Array.from({ length: count }, (_, i) => enemies[i % enemies.length]!.clone());

describe('the handful of coins of Kogane', () => {
  it('hits the enemy where it walks in a quarter of a second, then falls around it', async () => {
    const { attacks, effects, coins, rings, wait, last } = await watch();
    const walk = (seconds: number): THREE.Vector3 => TARGET.clone().add(new THREE.Vector3(seconds * 2, 0, 0));
    const shot = shotAt([TARGET], { walks: [walk] });
    attacks.kogane(effects, shot);
    wait(2);
    const thrown = coins.filter(({ style }) => style.from!.distanceTo(shot.from) < 0.6);
    expect(thrown.length).toBeGreaterThanOrEqual(6);
    for (const coin of thrown) {
      expect(landing(coin)).toBeLessThanOrEqual(0.27);
      expect(flat(coin.at, walk(landing(coin)))).toBeLessThan(0.5);
    }
    expect(Math.min(...thrown.map(landing))).toBeLessThanOrEqual(0.25);
    expect(lying(coins)).toHaveLength(thrown.length);
    for (const { at } of lying(coins)) expect(flat(at, TARGET)).toBeLessThan(2.5);
    expect(new Set(coins.map(({ shape }) => shape))).toEqual(new Set(['koban', 'coin']));
    expect(coins.length).toBeLessThanOrEqual(16);
    expect(rings).not.toHaveBeenCalled();
    expect(last()).toBeLessThan(1.5);
  });
});

describe('the Golden Rain of Kogane', () => {
  const rainOn = async (energy: number, enemies: readonly THREE.Vector3[]) => {
    const stage = await watch();
    stage.powers.kogane(stage.effects, castAt(shared(energy, enemies)));
    stage.wait(3);
    return { ...stage, fallen: lying(stage.coins) };
  };

  it.each([[10, 10], [100, 100], [200, 100]])('drops, for %i energy, %i coins, half of them oval', async (energy, count) => {
    const { fallen, rings, last } = await rainOn(energy, crowdOf(6));
    expect(fallen).toHaveLength(count);
    expect(fallen.filter(({ shape }) => shape === 'koban')).toHaveLength(count / 2);
    for (const { at } of fallen) expect(Math.min(...crowdOf(6).map((enemy) => flat(enemy, at)))).toBeLessThan(2.5);
    for (const coin of fallen) expect(coin.time + coin.style.span - landing(coin)).toBeGreaterThan(0.4);
    expect(rings).not.toHaveBeenCalled();
    expect(last()).toBeLessThanOrEqual(2.5);
  });

  it.each([1, 2])('spreads a hundred coins along the road around %i enemies', async (count) => {
    const enemies = [new THREE.Vector3(-1, 0, 2), new THREE.Vector3(1.5, 0, 2)].slice(0, count);
    const { fallen } = await rainOn(100, enemies);
    const gaps = fallen.map(({ at }) => Math.min(...fallen.filter((other) => other.at !== at).map((other) => flat(other.at, at))));
    expect(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length).toBeGreaterThanOrEqual(0.3);
    for (const { at } of fallen) expect(Math.min(...roadAt(2).map((cell) => flat(cell.at, at)))).toBeLessThan(1.4);
    for (const { at } of fallen) expect(Math.min(...enemies.map((enemy) => flat(enemy, at)))).toBeGreaterThan(0.4);
  });

  it('strikes each enemy it names on its way', async () => {
    const enemies = crowdOf(5);
    const walks = enemies.map((at) => (seconds: number) => at.clone().add(new THREE.Vector3(seconds * 0.5, 0, 0)));
    const { powers, effects, coins, wait } = await watch();
    powers.kogane(effects, castAt(enemies, { walks }));
    wait(3);
    const hits = coins.filter(({ at }) => at.y > 0.2 && at.y < 2);
    expect(hits).toHaveLength(5);
    for (const walk of walks) expect(hits.some((coin) => flat(coin.at, walk(landing(coin))) < 0.5)).toBe(true);
  });

  it('sets its coins down without any fall with reduced motion', async () => {
    calm = true;
    const { coins, fallen } = await rainOn(20, crowdOf(4));
    expect(fallen).toHaveLength(20);
    expect(coins).toHaveLength(20);
  });
});
