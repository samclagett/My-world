import { defineConfig } from 'vite';

// The site is served from https://<user>.github.io/my-world/, so every URL is prefixed with /my-world/.
// Processed data in /data is copied as-is into the build (data/layers/x.json → /my-world/layers/x.json).
export default defineConfig({
  base: '/my-world/',
  publicDir: 'data',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
