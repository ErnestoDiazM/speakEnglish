import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    // Logica pura (parsers, clientes con fetch simulado, tokens): no hace falta DOM.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
