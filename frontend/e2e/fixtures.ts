import { test as base, expect, type Page } from '@playwright/test';

/** `test` que además falla si la API responde 5xx mientras corre la prueba. */
export const test = base.extend<{ serverErrors: void }>({
  serverErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('response', (response) => {
      const { pathname } = new URL(response.url());
      if (response.status() >= 500 && pathname.startsWith('/api/')) errors.push(`${response.status()} ${pathname}`);
    });
    await use();
    expect(errors, 'la API respondió con error de servidor').toEqual([]);
  }, { auto: true }],
});

/** Espera los datos de la pantalla. Se llama ANTES de navegar, para no perder la respuesta. */
export function apiOk(page: Page, path: string) {
  return page.waitForResponse((response) => new URL(response.url()).pathname === `/api${path}` && response.ok());
}

export { expect };
