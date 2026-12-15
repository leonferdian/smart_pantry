import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@smart-pantry/shared/schemas': resolve(__dirname, '../shared/schemas.ts'),
      '@smart-pantry/shared/domain': resolve(__dirname, '../shared/domain.ts'),
      '@smart-pantry/shared': resolve(__dirname, '../shared/index.ts')
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    hookTimeout: 120_000,
    testTimeout: 30_000
  }
});
