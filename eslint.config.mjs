import {defineConfig, globalIgnores} from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const employeeLiteralRestriction = {
  selector: 'Literal[value=/U010[0-9][0-9]/]',
  message: 'Use capabilities for authorization; keep historical identity data in the data modules.',
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'dist/**',
    '.sites-runtime/**',
    '.wrangler/**',
    '.agents/**',
    '.codex/**',
    'outputs/**',
    'work/**',
    'vendor/**',
    'public/vendor/**',
    'public/office-export/**',
    'components/public/catalog.js',
  ]),
  {
    files: ['**/*.{ts,tsx,mts}'],
    rules: {
      // Legacy domain modules still have flexible JSON rows. Strict tsc stays
      // enabled; replace these gradually at data/input boundaries.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['lib/api/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.property.name=/^(prepare|batch)$/]",
          message: 'Keep D1 queries in lib/data; API handlers must call the data layer.',
        },
        employeeLiteralRestriction,
      ],
    },
  },
  {
    files: ['lib/**/*.ts'],
    ignores: [
      'lib/api/**',
      'lib/data/**',
      'lib/capability-definitions.ts',
      'lib/october-followups.ts',
    ],
    rules: {'no-restricted-syntax': ['error', employeeLiteralRestriction]},
  },
  {
    files: ['lib/data/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'Request', 'Response'],
      'no-restricted-imports': ['error', {patterns: ['../api/*', './api/*']}],
    },
  },
  {
    files: ['components/maker/**/*.js'],
    ignores: [
      'components/maker/core.js',
      'components/maker/maker-qr.js',
      'components/maker/owner-review.js',
      'components/maker/quiz-content.js',
    ],
    rules: {
      'no-undef': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.object.name='window'][left.property.name=/^(open[A-Z]|mount[A-Z]|currentMakerUser|staffGroup|staffNameLabel)/]",
          message: 'Export and import Maker views through ES modules and the view registry.',
        },
        {
          selector: "VariableDeclarator[id.name='esc']",
          message: 'Import esc from core.js so escaping has one implementation.',
        },
        employeeLiteralRestriction,
      ],
    },
  },
  {
    files: ['**/*.{js,cjs,mjs}'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-this-alias': 'off',
    },
  },
]);

export default eslintConfig;
