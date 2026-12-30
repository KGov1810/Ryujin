import { dragonIds } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { Cast, Shot } from '../src/scene/spells.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const TARGET = new THREE.Vector3(3, 0.4, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

afterEach(() => vi.restoreAllMocks());

interface Shown {
  shape: string;
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function watch(run: (stage: Awaited<ReturnType<typeof openStage>>) => void) {
  const stage = await openStage();
  const panes: Shown[] = [];
  const rays: { from: THREE.Vector3; to: THREE.Vector3; time: number; span: number }[] = [];
  const ends: number[] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    panes.push({ shape, at, style, time });
    ends.push(time + style.span);
  });
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ span }) => void ends.push(time + span));
  vi.spyOn(stage.effects.ribbons, 'beam').mockImplementation((_, from, to, __, span) => {
    rays.push({ from, to, time, span });
    ends.push(time + span);
  });
  run(stage);
  for (; time < 3; time += FRAME) stage.effects.update(FRAME);
  return { panes, rays, ends };
}

const attack = (shot: Shot) => watch(({ attacks, effects }) => attacks.kagami(effects, shot));
const power = (cast: Cast) => watch(({ powers, effects }) => powers.kagami(effects, cast));

describe('the broken ray', () => {
  it('leaves from the mirror on his back and breaks on the target in eight shards', async () => {
    const center = new THREE.Vector3(1, 0, -1);
    const { panes, rays } = await attack(shotAt([TARGET], { center, from: new THREE.Vector3(2, 2, 0) }));
    expect(flat(rays[0]!.from, center)).toBeLessThan(0.5);
    expect(rays[0]!.from.y).toBeGreaterThan(1.5);
    expect(rays[0]!.to).toEqual(TARGET);
    expect(panes.map(({ shape }) => shape)).toEqual(Array(8).fill('pane'));
    for (const { style, time, at } of panes) {
      expect(flat(style.from!, TARGET)).toBe(0);
      expect(flat(at, TARGET)).toBeGreaterThan(1);
      expect(time).toBeLessThanOrEqual(0.25);
      expect(at.y).toBeLessThan(1);
    }
  });
});

describe('the echo', () => {
  it.each([[new THREE.Vector3()], [new THREE.Vector3(5, 0, -4)]])('forms a mirror of 18 shards above him at 0.5 s (%o)', async (center) => {
    const { panes } = await power(castAt([], { center }));
    const mirror = panes.filter(({ time }) => time === 0);
    expect(mirror).toHaveLength(18);
    for (const { at, style, time } of mirror) {
      expect(time + style.span * style.rise!).toBeLessThanOrEqual(0.5);
      expect(time + style.span).toBeGreaterThan(1.5);
      expect(at.y).toBeGreaterThan(2);
      expect(flat(at, center)).toBeLessThan(4.4);
    }
  });

  it('drops its shards on top of a hill', async () => {
    const { panes } = await watch(({ powers, effects }) => {
      effects.streams.land = () => 0.34;
      powers.kagami(effects, castAt([], { center: new THREE.Vector3(0, 0.34, 0) }));
    });
    for (const { at } of panes.filter(({ time }) => time > 1)) expect(at.y).toBeGreaterThan(0.34);
  });

  it.each([[2], [1.73], [-1.73]])('drops its shards off the road at z = %f, and is over by 2.5 s', async (z) => {
    const road = roadAt(z);
    const { panes, ends } = await power(castAt([], { road }));
    const fallen = panes.filter(({ time }) => time > 1);
    expect(fallen).toHaveLength(18);
    for (const { at } of fallen) {
      expect(at.y).toBeLessThan(0.2);
      expect(Math.min(...road.map((cell) => flat(cell.at, at)))).toBeGreaterThan(0.85);
    }
    expect(Math.max(...ends)).toBeLessThanOrEqual(2.5);
  });

  it('stays still in the air with reduced motion', async () => {
    calm = true;
    const { panes } = await power(castAt([]));
    expect(panes).toHaveLength(18);
    for (const { at, style } of panes) {
      expect(at.y).toBeGreaterThan(2);
      expect(style.span).toBeGreaterThan(2);
    }
  });

  it('shares the pools with every power he copies', async () => {
    for (const id of dragonIds.filter((other) => other !== 'kagami')) {
      vi.resetModules();
      vi.restoreAllMocks();
      const { effects, play, powers } = await openStage();
      const { Pool } = await import('../src/scene/pool.ts');
      const ends = new Map<object, number[]>();
      const full = new Set<string>();
      const add = Pool.prototype.add;
      let time = 0;
      vi.spyOn(Pool.prototype, 'add').mockImplementation(function (this: InstanceType<typeof Pool>, span, values) {
        const living = (ends.get(this) ?? []).filter((end) => end > time);
        if (living.length >= this.object.geometry.getAttribute('aLife').count) full.add(`${id}:${this.constructor.name}`);
        ends.set(this, [...living, time + span]);
        add.call(this, span, values);
      });
      const show = vi.spyOn(effects.pieces, 'show');
      const cast = castAt(crowdOf(20));
      powers.kagami(effects, cast);
      powers[id](effects, cast);
      for (; time < 2.5; time += 1 / 30) play(1 / 30);
      expect(show.mock.calls.length, id).toBeLessThanOrEqual(320);
      expect(show.mock.calls.filter(([shape]) => shape === 'pane').length, id).toBeLessThanOrEqual(160);
      expect([...full]).toEqual([]);
    }
  }, 30_000);
});
