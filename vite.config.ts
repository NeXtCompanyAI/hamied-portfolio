import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { ensureOgImage } from './scripts/generate-og-image';

// The social preview image is a generated placeholder asset. Making sure it is on
// disk here covers every entry point that reads `public/`: the dev server, the
// production build and the test run (Vitest loads this same config).
ensureOgImage();

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
