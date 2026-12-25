import { test, expect } from '@playwright/test';

/**
 * Flujo Cierre Fiscal (T-63)
 * Cubre: Períodos tributarios, F29, cierre anual, asientos contables
 *
 * Estos tests verifican que las rutas críticas del flujo fiscal carguen
 * y no produzcan errores 500. Las acciones destructivas (cierre de período)
 * requieren estado de DB específico y se ejecutan en el pipeline nocturno.
 */
test.describe('Flujo Cierre Fiscal', () => {
  test('los cierres (períodos, F29 y cierre anual) cargan sin error', async ({ page }) => {
    // /accounting/tax redirige aquí: los períodos, el F29 y el cierre anual viven en esta pantalla.
    await page.goto('/accounting/closures');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/accounting\/closures/);
    await expect(page.getByText(/error 500|internal server error/i)).not.toBeVisible();
    await expect(page.locator('main').first()).toBeVisible({ timeout: 8_000 });
  });

  test('el listado de asientos contables carga', async ({ page }) => {
    await page.goto('/accounting/entries');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/accounting\/entries/);
    await expect(page.getByText(/error 500|internal server error/i)).not.toBeVisible();

    // Verificar que existe tabla o estado vacío (no un error en blanco)
    const hasTable = await page.locator('table, [role="table"]').count() > 0;
    const hasEmpty = await page.getByText(/sin asientos|no hay asientos|empty/i).count() > 0;
    const hasContent = await page.locator('main > *').count() > 1;
    expect(hasTable || hasEmpty || hasContent).toBeTruthy();
  });
});
