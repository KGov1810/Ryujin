import { dragonIds } from '@ryujin/sim';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';
import type { Trace } from './casts.ts';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

const signatureOf = (trace: Trace): string => JSON.stringify([trace.rings, trace.sparks, trace.ribbons, trace.crystals, trace.streams, trace.pieces].map((shapes) => shapes.toSorted()));

it.each(['attackOf', 'powerOf'] as const)('gives each dragon a shape of its own, whatever the colour (%s)', async (act) => {
  const stage = await openStage();
  const [first, ...others] = crowdOf(3);
  const signatures = dragonIds.map((id) => signatureOf(act === 'attackOf' ? stage.attackOf(id, shotAt([first!, ...others])) : stage.powerOf(id, castAt(crowdOf(3)))));
  const twins = dragonIds.filter((_, i) => signatures.indexOf(signatures[i]!) !== i);
  expect(twins).toEqual([]);
});
