import { statSync } from 'node:fs';
import { expect, it } from 'vitest';

it('Ryujin stays light', () => {
  expect(statSync(new URL('../src/icons/ryujin.webp', import.meta.url)).size).toBeLessThanOrEqual(160 * 1024);
});
