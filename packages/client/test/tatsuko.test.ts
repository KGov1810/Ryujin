import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import { castAt, openStage, shotAt } from './casts.ts';

const SIZES = [0.55, 0.8, 1.08];
const MOUTHS = { still: 1.49, firing: 0.94 };
const REACH = 1.2;
const LAST = 1.08;

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }), addEventListener: () => undefined });
});

async function watch() {
  const stage = await openStage();
  const { hatch } = await import('../src/scene/casts/tatsuko.ts');
  const strips: { at: THREE.Vector3; style: PieceStyle; time: number }[] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void (shape === 'peel' && strips.push({ at: at.clone(), style, time })));
  const whip = vi.spyOn(stage.effects.ribbons, 'whip');
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 60) stage.effects.update(1 / 60);
  };
  const fallen = (): typeof strips => strips.filter(({ at }) => at.y < 0.2);
  return { ...stage, hatch, strips, fallen, whip, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

it.each(['firing', 'still'] as const)('whips harder at each of her sizes with a %s head', async (pose) => {
  calm = pose === 'still';
  const { attacks, effects, whip } = await watch();
  const target = new THREE.Vector3(1.3, 0.4, 1.9);
  const center = new THREE.Vector3(0, 0.6, 0);
  for (const size of SIZES) attacks.tatsuko(effects, shotAt([target], { center, from: new THREE.Vector3(0, 0.6 + MOUTHS[pose] * size, 0.8 * size) }));
  const widths = whip.mock.calls.map(([, , width]) => width);
  expect(widths).toHaveLength(3);
  expect(widths[1]).toBeGreaterThan(widths[0]! * 1.3);
  expect(widths[2]).toBeGreaterThan(widths[1]! * 1.3);
  attacks.tatsuko(effects, shotAt([target], { center, from: new THREE.Vector3(0, 9, 0) }));
  attacks.tatsuko(effects, shotAt([target], { center, from: center }));
  const [highest, lowest] = whip.mock.calls.slice(3).map(([, , width]) => width);
  expect(highest).toBeLessThan(widths[2]! * 1.2);
  expect(lowest).toBeGreaterThan(0.03);
});

it('sheds twenty strips around her without any enemy, and whips nobody', async () => {
  const { powers, effects, strips, fallen, whip, wait } = await watch();
  const center = new THREE.Vector3(3, 0, -2);
  powers.tatsuko(effects, castAt([], { center }));
  wait(3);
  expect(whip).not.toHaveBeenCalled();
  expect(fallen()).toHaveLength(20);
  for (const { at } of strips) expect(flat(at, center)).toBeLessThanOrEqual(REACH * LAST + 0.001);
  for (const { style, time } of strips) expect(time + style.span).toBeLessThanOrEqual(2.5);
});

it('splits her skin from the head down', async () => {
  const { powers, effects, fallen, wait } = await watch();
  powers.tatsuko(effects, castAt([]));
  wait(3);
  const heights = fallen().map(({ style }) => style.from!.y);
  expect(heights.slice(0, 5).reduce((sum, height) => sum + height)).toBeGreaterThan(heights.slice(-5).reduce((sum, height) => sum + height) + 2);
});

it('whips only the first enemy, where it will be', async () => {
  const { powers, effects, whip, wait } = await watch();
  const points = [new THREE.Vector3(1, 1.4, 2), new THREE.Vector3(-3, 0, 2)];
  powers.tatsuko(effects, castAt(points, { walks: points.map((at) => (seconds) => at.clone().setX(at.x + seconds)) }));
  wait(3);
  expect(whip).toHaveBeenCalledOnce();
  const [, to] = whip.mock.calls[0]!;
  expect(to.x).toBeGreaterThan(2);
  expect(to.y).toBeGreaterThan(1.4);
});

it.each(SIZES)('sheds ten strips in one second when she grows to %s', async (size) => {
  const { effects, hatch, strips, fallen, whip, wait } = await watch();
  const center = new THREE.Vector3(1, 0, 1);
  hatch(effects, center, size);
  wait(1.5);
  expect(fallen()).toHaveLength(10);
  expect(whip).not.toHaveBeenCalled();
  for (const { at, style, time } of strips) {
    expect(flat(at, center)).toBeLessThanOrEqual(REACH * size + 0.001);
    expect(time + style.span).toBeLessThanOrEqual(1.05);
  }
});

it('leaves only strips lying on the ground with reduced motion', async () => {
  calm = true;
  const { powers, effects, strips, wait } = await watch();
  powers.tatsuko(effects, castAt([]));
  wait(3);
  expect(strips).toHaveLength(20);
  for (const { at } of strips) expect(at.y).toBeLessThan(0.2);
});

it('finds each of her sizes from her real mouth', async () => {
  const { attacks, effects, whip } = await watch();
  vi.stubGlobal('document', { readyState: 'loading' });
  vi.doMock('../src/scene/models.ts', async (load) => ({ ...(await load<object>()), modelOf: () => ({ geometry: new THREE.BoxGeometry(1.5, 2.6, 1.5).translate(0, 1.3, 0), far: null, map: new THREE.Texture(), mask: new THREE.Texture() }) }));
  const { DragonView } = await import('../src/scene/dragons.ts');
  const target = new THREE.Vector3(1.3, 0.4, 1.9);
  for (const size of SIZES) {
    const view = new DragonView('tatsuko');
    view.grow(size);
    view.update(1, 0);
    view.attack(target);
    attacks.tatsuko(effects, shotAt([target], { from: view.mouth(), center: view.object.position.clone() }));
  }
  const [small, middle, last] = whip.mock.calls.map(([, , width]) => width);
  expect(middle).toBeGreaterThan(small! * 1.3);
  expect(last).toBeGreaterThan(middle! * 1.3);
});
