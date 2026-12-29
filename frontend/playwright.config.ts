import { defineConfig, devices } from '@playwright/test';

// Dev de Oracle (https://dev.imprentapyp.com) está detrás de Cloudflare Access: un service token entra por cabeceras, sin código por correo.
// Solo se envía a dominios propios y solo si hay token (docs/30-playbooks/remote-dev-server.md §11).
const baseURL = process.env.BASE_URL ?? 'http://localhost:3000';
const accessId = process.env.CF_ACCESS_CLIENT_ID;
const accessSecret = process.env.CF_ACCESS_CLIENT_SECRET;
const accessHeaders: Record<string, string> =
  accessId && accessSecret && new URL(baseURL).hostname.endsWith('.imprentapyp.com')
    ? { 'CF-Access-Client-Id': accessId, 'CF-Access-Client-Secret': accessSecret }
    : {};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,  // E2E flows share DB state — run sequentially
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  // El servidor de desarrollo compila cada pantalla en su primera visita y puede tardar hasta dos minutos.
  timeout: 240_000,
  expect: { timeout: 30_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    extraHTTPHeaders: accessHeaders,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/user.json',
      },
      dependencies: ['setup'],
    },
  ],
});
