import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    conditions: ['source']
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts']
  }
});
