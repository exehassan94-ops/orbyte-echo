import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [
  {
    ignores: [
      '**/.next/**',
      '**/next-env.d.ts',
      'test-results/**',
      'playwright-report/**',
      '**/dist/**',
      '**/.turbo/**',
      '.local-tools/**',
      '**/coverage/**',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
];
