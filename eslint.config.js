import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['vendor/', 'engine/build/', 'node_modules/', 'data/', 'out/'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-control-regex': 'off', // sanitizeText strips control characters on purpose
      eqeqeq: 'error',
      'prefer-const': 'error',
    },
  },
];
