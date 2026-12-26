import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import i18nJsonPlugin from 'eslint-plugin-i18n-json';
import tseslint from 'typescript-eslint';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default tseslint.config(
  {
    ignores: [
      '.expo',
      '/android',
      '/ios',
      'node_modules',
      'tailwind.config.js',
      'metro.config.js',
      'babel.config.js',
      '.prettierrc.js',
      'tsconfig.json',
      'package.json',
    ],
  },
  {
    files: ['**/*.json'],
    plugins: { 'i18n-json': i18nJsonPlugin },
    processor: {
      meta: { name: '.json' },
      ...i18nJsonPlugin.processors['.json'],
    },
    rules: {
      ...i18nJsonPlugin.configs.recommended.rules,
      'i18n-json/valid-message-syntax': 'off',
      'i18n-json/sorted-keys': 'off',
      'i18n-json/identical-keys': 'off',
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      globals: {
        require: 'readonly',
      },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: __dirname,
      },
    },
  },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { globals: { module: 'writable', require: 'readonly' } },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      // Metro resolves bundled images through require().
      '@typescript-eslint/no-require-imports': [
        'error',
        { allow: ['\\.(png|jpe?g|webp|gif)$'] },
      ],
    },
  },
  eslintConfigPrettier,
);
