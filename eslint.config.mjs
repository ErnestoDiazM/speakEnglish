import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Base flat config reusable by workspaces (e.g. apps/web can spread it). */
export const baseConfig = tseslint.config(
  { ignores: ['**/dist/**', '**/.next/**', '**/coverage/**', '**/node_modules/**', '**/.turbo/**', '**/generated/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
  },
);

export default baseConfig;
