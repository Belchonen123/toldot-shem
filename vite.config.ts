import { defineConfig } from 'vitest/config';

// Relative base: the build works from any folder, GitHub Pages included.
export default defineConfig({
  base: './',
  build: { target: 'es2022', outDir: 'dist' },
  test: { include: ['tests/**/*.test.ts'] },
});
