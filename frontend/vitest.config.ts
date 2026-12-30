import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';

// La suite corre en la zona del negocio, igual en el CI (UTC) que en local (ADR-0272).
process.env.TZ = 'America/Santiago';
const dirname = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  test: {
    coverage: {
      provider: 'v8',
      include: ['features/**', 'components/shared/**', 'hooks/**'],
      exclude: ['**/*.test.*', '**/*.spec.*', 'node_modules', '.next'],
      // Ratchet: current floor, raise it as coverage grows. Target in docs/40-quality/testing.md.
      thresholds: {
        lines: 50,
        branches: 40
      },
      reporter: ['text', 'lcov']
    },
    projects: [{
      extends: true,
      test: {
        environment: 'jsdom',
        // Node ≥ 25 expone su propio `localStorage` global (sin `--localstorage-file` queda
        // indefinido) y tapa el de jsdom: los tests que lo usan fallan. Se desactiva en los workers.
        execArgv: ['--no-experimental-webstorage'],
        setupFiles: ['./vitest.setup.ts'],
        // A full run shares the CPU with the repo-wide contract scans (type-aware eslint,
        // TS AST): integration renders that take <1 s alone went past the 5 s default.
        testTimeout: 15_000,
        hookTimeout: 30_000,
        globals: true,
        exclude: ['node_modules', '.next', 'e2e/**']
      }
    }, {
      extends: true,
      plugins: [
      // The plugin will run tests for the stories defined in your Storybook config
      // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
      storybookTest({
        configDir: path.join(dirname, '.storybook')
      })],
      test: {
        name: 'storybook',
        browser: {
          enabled: true,
          headless: true,
          provider: playwright({}),
          instances: [{
            browser: 'chromium'
          }]
        }
      }
    }]
  }
});