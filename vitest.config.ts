import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['packages/*/test/**/*.test.ts'], maxWorkers: '100%', testTimeout: 15_000 },
});
