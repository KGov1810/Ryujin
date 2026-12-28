import { defineConfig } from 'vite';
import { farModels } from './far-models.ts';

export default defineConfig({
  base: './',
  plugins: [farModels()],
  server: { proxy: { '/api': 'http://localhost:8787' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
});
