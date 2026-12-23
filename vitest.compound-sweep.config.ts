import { defineConfig } from 'vitest/config';
// Pre-release sweep over 52 common compounds (pnpm test:compound-sweep). Not part of vitest.config.ts: *.regression.ts does not match the default include.
export default defineConfig({ test: {
  environment: 'node',
  include: ['tests/compound-sweep/**/*.regression.ts'],
  testTimeout: 600_000,
  hookTimeout: 120_000,
  pool: 'forks',
} });
