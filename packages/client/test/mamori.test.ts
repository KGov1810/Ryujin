import type { Battle, Fighter } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DragonView } from '../src/scene/dragons.ts';
import type { PieceShape, PieceStyle } from '../src/scene/pieces.ts';
import { castAt, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Shown {
  shape: PieceShape;
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const landing = ({ time, style }: Shown): number => time + style.span * style.rise!;
const teamOf = (count: number): THREE.Vector3[] => Array.from({ length: count }, (_, i) => new THREE.Vector3((i % 6) * 1.732, 0, Math.trunc(i / 6) * -1.5));

async function watch() {
  const stage = await openStage();
  const shown: Shown[] = [];
  const ends: number[] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    shown.push({ shape, at: at.clone(), style, time });
    ends.push(time + style.span);
  });
  const { Pool } = await import('../src/scene/pool.ts');
  vi.spyOn(Pool.prototype, 'add').mockImplementation((span) => void ends.push(time + span));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const flights = (): Shown[] => shown.filter(({ shape, style }) => shape === 'talisman' && style.from);
  return { ...stage, shown, ends, flights, wait };
}

describe('the talismans of Mamori', () => {
  it.each([['walking', 0.4], ['flying', 1.95]])('stick three times to a %s enemy within a quarter of a second', async (_, height) => {
    const { attacks, effects, flights, wait } = await watch();
    const walk = (seconds: number): THREE.Vector3 => new THREE.Vector3(2.4 - seconds, height, 2);
    attacks.mamori(effects, shotAt([walk(0)], { walks: [walk] }));
    wait(1.5);
    expect(flights()).toHaveLength(3);
    for (const flight of flights()) {
      expect(landing(flight)).toBeLessThanOrEqual(0.25);
      expect(flat(flight.at, walk(landing(flight)))).toBeLessThan(0.6);
      expect(Math.abs(flight.at.y - height)).toBeLessThan(0.8);
    }
  });

  it('leave from the mouth of Kagami when copied', async () => {
    const { attacks, effects, flights, wait } = await watch();
    const from = new THREE.Vector3(5, 2, 5);
    attacks.mamori(effects, shotAt([new THREE.Vector3(2.4, 0.4, 2)], { from, copied: true }));
    wait(0.3);
    for (const { style } of flights()) expect(style.from!.distanceTo(from)).toBeLessThan(0.4);
  });
});

describe('the Protection of Mamori', () => {
  it.each([1, 3, 12, 40])('sends talismans to each of %i dragons and is over in 2.5 seconds', async (count) => {
    const { powers, effects, shown, ends, flights, wait } = await watch();
    const dragons = teamOf(count);
    powers.mamori(effects, castAt([], { dragons }));
    wait(3);
    for (const dragon of dragons) expect(flights().some(({ at, time }) => time < 1 && flat(at, dragon) < 0.87)).toBe(true);
    expect(Math.max(...ends)).toBeLessThanOrEqual(2.5);
    expect(shown.length).toBeLessThanOrEqual(160);
  });

  it('ties nothing where a dragon was sold in the meantime', async () => {
    const { powers, effects, flights, wait } = await watch();
    const dragons = teamOf(3);
    powers.mamori(effects, castAt([], { dragons, stands: (i) => i !== 2 }));
    wait(3);
    const tied = flights().filter(({ time }) => time > 1.5);
    expect(dragons.map((dragon) => tied.some(({ at }) => flat(at, dragon) < 0.87))).toEqual([true, true, false]);
  });

  it.each([0.3, 0.7, 1.2, 1.8])('clears at once the talismans of a dragon sold %d s after the cast', async (sale) => {
    const { powers, effects, play } = await openStage();
    const dragons = teamOf(3);
    let isSold = false;
    powers.mamori(effects, castAt([], { dragons, stands: (i) => i !== 2 || !isSold }));
    const leftAt = (dragon: THREE.Vector3): number => {
      const mesh = effects.pieces.object.children.find(({ name }) => name === 'talisman') as THREE.InstancedMesh | undefined;
      if (!mesh?.visible) return 0;
      const life = mesh.geometry.getAttribute('aLife');
      return Array.from({ length: mesh.count }, (_, i) => i).filter((i) => {
        const placed = new THREE.Matrix4();
        mesh.getMatrixAt(i, placed);
        return effects.pieces['time'].value < life.getX(i) + life.getY(i) && flat(new THREE.Vector3().setFromMatrixPosition(placed), dragon) < 0.87;
      }).length;
    };
    play(sale);
    if (sale > 0.6) expect(leftAt(dragons[2]!)).toBeGreaterThan(0);
    isSold = true;
    for (let time = sale; time < 2.1; time += 0.1) {
      play(0.1);
      expect(leftAt(dragons[2]!)).toBe(0);
      if (time > 0.7 && time < 1.9) expect(leftAt(dragons[0]!)).toBeGreaterThan(0);
    }
  });

  it('bends the grass away from the road and the dragons', async () => {
    const { powers, effects, shown, wait } = await watch();
    const cast = castAt([], { dragons: teamOf(3) });
    powers.mamori(effects, cast);
    wait(1);
    const grass = shown.filter(({ shape }) => shape === 'tuft');
    expect(grass.length).toBeGreaterThan(10);
    for (const { at } of grass) for (const other of [...cast.road.map((cell) => cell.at), ...cast.dragons]) expect(flat(at, other)).toBeGreaterThan(0.7);
  });
});

it('throws no cord with reduced motion, but still shows the talismans', async () => {
  calm = true;
  const { attacks, powers, effects, shown, wait } = await watch();
  const cord = vi.spyOn(effects.ribbons, 'cord');
  attacks.mamori(effects, shotAt([new THREE.Vector3(2.4, 0.4, 2)]));
  powers.mamori(effects, castAt([]));
  wait(2);
  expect(cord).not.toHaveBeenCalled();
  expect(shown.filter(({ shape }) => shape === 'talisman').length).toBeGreaterThan(6);
});

describe('the lasting protection', () => {
  const ARRIVED = 2.5;

  async function protect(isDressed = true) {
    const { Charms } = await import('../src/scene/charms.ts');
    const charms = new Charms();
    if (isDressed) charms.dress(new THREE.BoxGeometry());
    const views = new Map<Fighter, DragonView>();
    const put = (id: Fighter, x: number): void => void views.set(id, { object: { position: new THREE.Vector3(x, 0, 0), scale: new THREE.Vector3(0.8, 0.8, 0.8) } } as DragonView);
    put('okibi', 0);
    put('mamori', 4);
    let time = 0;
    const show = (shelter: number, elapsed = FRAME): void => charms.update({ shelter } as Battle, views, elapsed, (time += elapsed));
    const cards = charms.object.children[0] as THREE.InstancedMesh;
    const places = (): THREE.Vector3[] => {
      if (!charms.object.visible) return [];
      return Array.from({ length: cards.count }, (_, i) => {
        const placed = new THREE.Matrix4();
        cards.getMatrixAt(i, placed);
        return new THREE.Vector3().setFromMatrixPosition(placed);
      });
    };
    return { charms, views, put, show, places, cards };
  }

  it('ties three talismans to each dragon until the end, whatever its length', async () => {
    const { show, places, charms } = await protect();
    show(0);
    expect(places()).toHaveLength(0);
    for (const shelter of [160, 240]) {
      show(shelter, ARRIVED);
      expect(places()).toHaveLength(6);
    }
    show(0);
    expect(charms.object.visible).toBe(false);
  });

  it('burns them in the last second only, and mends them when the protection comes back', async () => {
    const { show, charms } = await protect();
    const burntAt = (shelter: number): number => {
      show(shelter, ARRIVED);
      return charms.burnt.value;
    };
    expect(burntAt(160)).toBe(0);
    expect(burntAt(20)).toBe(0);
    expect(burntAt(19)).toBeGreaterThan(0);
    expect(burntAt(5)).toBeGreaterThan(burntAt(15));
    expect(burntAt(160)).toBe(0);
  });

  it('follows the dragons that leave, move and arrive', async () => {
    const { views, put, show, places } = await protect();
    show(160, ARRIVED);
    views.delete('mamori');
    show(100);
    expect(places()).toHaveLength(3);
    put('okibi', 8);
    show(99);
    for (const place of places()) expect(Math.abs(place.x - 8)).toBeLessThan(0.87);
    put('hibana', -4);
    show(98);
    expect(places()).toHaveLength(6);
  });

  it('waits for its shape', async () => {
    const { show, places } = await protect(false);
    show(160, ARRIVED);
    expect(places()).toHaveLength(0);
  });

  it.each([false, true])('sways, but not with reduced motion (%s)', async (isCalm) => {
    calm = isCalm;
    const { show, cards, places } = await protect();
    const seen = [0, 1, 2].map(() => {
      show(160, ARRIVED);
      return cards.instanceMatrix.array.slice(0, 48).join();
    });
    expect(new Set(seen).size > 1).toBe(!isCalm);
    expect(places()).toHaveLength(6);
  });
});
