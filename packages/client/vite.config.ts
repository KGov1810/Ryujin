import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { proxy: { '/api': 'http://localhost:8787' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rolldownOptions: { input: ['index.html', 'fluidity.html'] } },
  worker: { format: 'es' },
});
