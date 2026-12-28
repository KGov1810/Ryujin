import { floorLevel, FLOORS, forestEdge, MOST_PLAYERS } from '@ryujin/sim';
import { beforeEach, expect, it, vi } from 'vitest';

const insets = { top: 110, bottom: 190 };

beforeEach(() => void vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) }));

it.each([
  ['a solo card on a phone', forestEdge, 393, 852, false],
  ['the last floor on a phone', floorLevel(FLOORS, MOST_PLAYERS), 393, 852, false],
  ['the last floor on a small phone', floorLevel(FLOORS, MOST_PLAYERS), 320, 568, true],
])('sees the dragons from afar on %s, until a zoom shows them large', async (_, level, width, height, isAlwaysFar) => {
  const { CameraRig } = await import('../src/scene/camera.ts');
  const rig = new CameraRig(level);
  rig.fit(width, height, insets);
  expect(rig.isFar).toBe(true);
  rig.zoomBy(10);
  expect(rig.isFar).toBe(isAlwaysFar);
});
