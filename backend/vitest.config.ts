import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/helpers/globalSetup.ts'],
    testTimeout: 30000,
    hookTimeout: 45000,
    fileParallelism: false,
  },
});
