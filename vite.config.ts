import { defineConfig } from 'vite';

// The site is served from https://<user>.github.io/<repo-name>/. Using a relative base ('./') means it
// works whatever the repo is called (it was renamed from my-world to My-world), and locally too.
// Processed data in /data is copied as-is into the build (data/layers/x.json → <site>/layers/x.json).
export default defineConfig({
  base: './',
  publicDir: 'data',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
