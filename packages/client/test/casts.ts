import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { vi } from 'vitest';
import type { Effects } from '../src/scene/effects.ts';
import type { Cast, Shot } from '../src/scene/spells.ts';

const FRAME = 1 / 30;

export interface Trace {
  rings: string[];
  sparks: string[];
  ribbons: string[];
  crystals: string[];
  streams: string[];
  pieces: string[];
}

export const roadAt = (z: number): Cast['road'] => Array.from({ length: 28 }, (_, order) => ({ at: new THREE.Vector3(order - 14, -0.12, z), order }));

export const shotAt = (points: Shot['points'], change: Partial<Shot> = {}): Shot => ({ road: roadAt(2), from: new THREE.Vector3(0, 2, 0), center: new THREE.Vector3(), radius: 2.6, points, walks: points.map((at) => () => at.clone()), special: false, heat: 0, ...change });

export const castAt = (points: THREE.Vector3[], change: Partial<Cast> = {}): Cast => ({
  center: new THREE.Vector3(),
  radius: 6,
  points,
  walks: points.map((at) => () => at.clone()),
  rocks: [],
  strays: 0,
  fall: 1,
  place: points[0] ?? new THREE.Vector3(3, 0, 2),
  dragons: [new THREE.Vector3(), new THREE.Vector3(4, 0, 4)],
  road: roadAt(2),
  ...change,
});

export const crowdOf = (count: number): THREE.Vector3[] => Array.from({ length: count }, (_, i) => new THREE.Vector3(Math.cos(i) * 4, 0.4, Math.sin(i) * 4));

export async function openStage() {
  const { Effects } = await import('../src/scene/effects.ts');
  const { Rings } = await import('../src/scene/rings.ts');
  const { Ribbons } = await import('../src/scene/ribbons.ts');
  const { Crystals } = await import('../src/scene/crystals.ts');
  const { Sparks } = await import('../src/scene/sparks.ts');
  const { Streams } = await import('../src/scene/streams.ts');
  const { Pieces, pieceShapes } = await import('../src/scene/pieces.ts');
  const { Spreads } = await import('../src/scene/spreads.ts');
  const { attacks, powers } = await import('../src/scene/spells.ts');
  const effects = new Effects();
  effects.pieces.fill(new Map(pieceShapes.map((shape) => [shape, new THREE.BoxGeometry()])));
  const play = (seconds: number): void => {
    for (let t = 0; t < seconds; t += FRAME) effects.update(FRAME);
  };

  function trace(run: (effects: Effects) => void, seconds = 3): Trace {
    const spies = {
      burst: vi.spyOn(Rings.prototype, 'burst'),
      mark: vi.spyOn(Rings.prototype, 'mark'),
      emit: vi.spyOn(Sparks.prototype, 'emit'),
      trail: vi.spyOn(Ribbons.prototype, 'trail'),
      orbit: vi.spyOn(Ribbons.prototype, 'orbit'),
      beam: vi.spyOn(Ribbons.prototype, 'beam'),
      blade: vi.spyOn(Ribbons.prototype, 'blade'),
      whip: vi.spyOn(Ribbons.prototype, 'whip'),
      cut: vi.spyOn(Ribbons.prototype, 'cut'),
      cord: vi.spyOn(Ribbons.prototype, 'cord'),
      curl: vi.spyOn(Ribbons.prototype, 'curl'),
      flame: vi.spyOn(Ribbons.prototype, 'flame'),
      link: vi.spyOn(Crystals.prototype, 'link'),
      sprout: vi.spyOn(Crystals.prototype, 'sprout'),
      toss: vi.spyOn(Crystals.prototype, 'toss'),
      run: vi.spyOn(Streams.prototype, 'run'),
      show: vi.spyOn(Pieces.prototype, 'show'),
    };
    run(effects);
    play(seconds);
    const { burst, mark, emit, link, sprout, toss } = spies;
    const result: Trace = {
      rings: [...burst.mock.calls.map(([element]) => element), ...mark.mock.calls.map(([kind]) => `mark:${kind}`)],
      sparks: emit.mock.calls.map(([{ look }]) => look),
      ribbons: (['trail', 'orbit', 'beam', 'blade', 'whip', 'cut', 'cord', 'curl', 'flame'] as const).flatMap((path) => spies[path].mock.calls.map(() => path)),
      crystals: [...[...link.mock.calls, ...sprout.mock.calls].map(([element]) => element), ...toss.mock.calls.map(([element]) => `toss:${element}`)],
      streams: spies.run.mock.calls.map(([look]) => look),
      pieces: spies.show.mock.calls.map(([shape]) => shape),
    };
    for (const spy of Object.values(spies)) spy.mockRestore();
    return result;
  }

  return {
    effects,
    play,
    trace,
    pools: { rings: Rings, sparks: Sparks, ribbons: Ribbons, crystals: Crystals, streams: Streams, spreads: Spreads },
    attackOf: (id: DragonId, shot: Shot) => trace((stage) => attacks[id](stage, shot)),
    powerOf: (id: DragonId, cast: Cast) => trace((stage) => powers[id](stage, cast)),
    attacks,
    powers,
  };
}
