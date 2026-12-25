import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    pool: 'threads',
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      include: ['app/**/*.tsx', 'app/conversation.ts', 'app/evaluation.ts'],
      thresholds: { lines: 90, branches: 85 },
    },
  },
});
