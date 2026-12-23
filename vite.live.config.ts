import { defineConfig } from 'vitest/config';

// npm run verify:live — real requests to Sefaria, run on demand.
export default defineConfig({
  test: { include: ['live/**/*.test.ts'], fileParallelism: false, sequence: { concurrent: false } },
});
