import type { Battle } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const FLYING = new THREE.Vector3(2.4, 1.95, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Needle {
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

interface Cord {
  from: THREE.Vector3;
  to: THREE.Vector3;
  sag: number;
  span: number;
  time: number;
}

async function watch() {
  const stage = await openStage();
  const needles: Needle[] = [];
  const cords: Cord[] = [];
  const sparks: { time: number; span: number }[] = [];
  const dims = vi.fn();
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    expect(shape).toBe('needle');
    needles.push({ at: at.clone(), style, time });
  });
  vi.spyOn(stage.effects.ribbons, 'cord').mockImplementation((from, to, _, sag, span) => void cords.push({ from: from.clone(), to: to.clone(), sag, span, time }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ span }) => void sparks.push({ time, span }));
  stage.effects.onDim = dims;
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  return { ...stage, needles, cords, sparks, dims, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const landing = ({ style, time }: Needle): number => time + style.span * style.rise!;

describe('the needle of Enishi', () => {
  it.each([['walking', new THREE.Vector3(2.4, 0.4, 2)], ['flying', FLYING]])('goes through a %s enemy within a quarter of a second and plants itself behind', async (_, target) => {
    const { attacks, effects, needles, cords, wait } = await watch();
    attacks.enishi(effects, shotAt([target]));
    wait(1);
    const [flight, planted, ...others] = needles;
    expect(others).toHaveLength(0);
    expect(landing(flight!)).toBeLessThanOrEqual(0.25);
    expect(flat(flight!.at, target)).toBeLessThan(0.7);
    expect(Math.abs(flight!.at.y - target.y)).toBeLessThan(0.6);
    expect(planted!.at.y).toBeLessThan(0.2);
    expect(flat(planted!.at, target)).toBeGreaterThan(0.5);
    expect(planted!.at.length()).toBeGreaterThan(flat(target, new THREE.Vector3()));
    expect(cords).toHaveLength(2);
    for (const end of [cords[0]!.to, cords[1]!.from]) expect(flat(end, target)).toBeLessThan(0.3);
  });
});

describe('the Destinies of Enishi', () => {
  it.each([2, 5, 40])('sew each of %i walking enemies with six needles, without dimming', async (count) => {
    const { powers, effects, needles, cords, dims, wait } = await watch();
    const points = crowdOf(count);
    const walks = points.map((at) => (seconds: number) => at.clone().add(new THREE.Vector3(seconds, 0, 0)));
    powers.enishi(effects, castAt(points, { walks }));
    wait(0.55);
    expect(needles).toHaveLength(6);
    wait(2);
    for (const walk of walks) expect(cords.some(({ from, to, time }) => [from, to].some((end) => flat(end, walk(time + 0.2)) < 0.6))).toBe(true);
    for (let i = 1; i < count; i++) expect(cords.some(({ from, to, time }) => flat(from, walks[i - 1]!(time + 0.2)) < 0.6 && flat(to, walks[i]!(time + 0.2)) < 0.6)).toBe(true);
    expect(cords.length).toBeLessThanOrEqual(130);
    expect(needles.length).toBeLessThanOrEqual(160);
    expect(dims).not.toHaveBeenCalled();
  });

  it('leave six needles in the ground, then are over in 2.5 seconds', async () => {
    const { powers, effects, needles, cords, sparks, wait } = await watch();
    powers.enishi(effects, castAt(crowdOf(40)));
    wait(3);
    expect(needles.filter(({ at, time, style }) => at.y < 0.2 && time + style.span > 1.9)).toHaveLength(6);
    for (const { time, span } of [...cords, ...sparks, ...needles.map(({ time, style }) => ({ time, span: style.span }))]) expect(time + span).toBeLessThanOrEqual(2.5);
  });
});

describe('the threads', () => {
  const REST = 4;

  async function hang(webs: Partial<Battle['webs'][number]>[], time = REST) {
    const { Threads } = await import('../src/scene/threads.ts');
    const threads = new Threads(20);
    const placed = new THREE.Matrix4();
    const show = (now: number): void => {
      [0, 2, 4].forEach((x, id) => threads.hold(id, new THREE.Vector3(x, id === 2 ? 4 : 2, 0)));
      threads.weave({ webs: webs.map((web) => ({ dragon: 'enishi', enemies: [0, 1, 2], share: 35, left: 40, rest: 0, isWide: false, ...web })) }, now);
    };
    show(0);
    threads.count();
    show(time);
    const seen = (index: number, mesh = threads.object): THREE.Vector3 => {
      mesh.getMatrixAt(index, placed);
      return new THREE.Vector3().setFromMatrixScale(placed);
    };
    const placeOf = (index: number): THREE.Vector3 => {
      threads.knots.getMatrixAt(index, placed);
      return new THREE.Vector3().setFromMatrixPosition(placed);
    };
    return { threads, seen, placeOf };
  }

  it('tie one knot on each bound enemy, at its height, even in two webs', async () => {
    const { threads, seen, placeOf } = await hang([{}, { isWide: true }, { enemies: [0, 9, 2] }]);
    expect(threads.tied()).toBe(3);
    expect(seen(0, threads.knots).x).toBeCloseTo(1);
    expect(placeOf(2).y - placeOf(1).y).toBeCloseTo(2);
    threads.weave({ webs: [] }, REST);
    expect(threads.tied()).toBe(0);
  });

  it.each([false, true])('hang at rest and pull straight when a blow passes (reduced motion: %s)', async (isCalm) => {
    calm = isCalm;
    const rest = (await hang([{}])).seen(0).z;
    const shock = await Promise.all([10, 9, 8, 7].map(async (left) => (await hang([{ rest: left }])).seen(0).z));
    expect(rest).toBeGreaterThan(0.2);
    for (const sag of shock) expect(sag).toBeLessThan(rest / 1.5);
    expect(new Set(shock.map((sag) => sag.toFixed(4))).size > 1).toBe(!isCalm);
  });

  it('stand still while the game is paused in a blow', async () => {
    const seen = await Promise.all([0, 0.02, 0.04].map(async (later) => (await hang([{ rest: 9 }], REST + later)).seen(0).z));
    expect(new Set(seen).size).toBe(1);
  });

  it('wait for the needles, then tighten all at once', async () => {
    const wide = [{ isWide: true }];
    expect((await hang(wide, 0.5)).seen(0).x).toBe(0);
    expect((await hang(wide, 1.3)).seen(0).x).toBeGreaterThan(0.04);
    calm = true;
    expect((await hang(wide, 1.5)).seen(0).z).toBeLessThan((await hang(wide, 1.3)).seen(0).z / 4);
  });
});
