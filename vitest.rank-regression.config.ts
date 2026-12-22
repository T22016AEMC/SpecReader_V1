import { defineConfig } from 'vitest/config';
// Pre-release rank regression (pnpm test:rank-regression). Not part of vitest.config.ts: the files are named *.regression.ts, which the default include (**/*.test.ts) does not match.
export default defineConfig({ test: {
  environment: 'node',
  include: ['tests/rank-regression/**/*.regression.ts'],
  testTimeout: 1_800_000,
  hookTimeout: 120_000,
  fileParallelism: true,
  pool: 'forks',
} });
