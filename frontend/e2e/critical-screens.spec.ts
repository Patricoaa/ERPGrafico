import { apiOk, expect, test } from './fixtures';

/**
 * Humo nocturno: las pantallas críticas abren y reciben sus datos del backend real.
 * Las reglas de cada pantalla se prueban en Vitest y pytest; aquí no se crean datos.
 */
test.describe('Ventas', () => {
  test('la lista de órdenes de venta carga', async ({ page }) => {
    const data = apiOk(page, '/sales/orders/');
    await page.goto('/sales/dtes/orders');
    await data;
    await expect(page.getByRole('heading', { name: 'Órdenes de Venta', level: 1, exact: true })).toBeVisible();
  });
});

test.describe('Compras e inventario', () => {
  test('la lista de órdenes de compra carga y «Nueva Orden» abre el asistente', async ({ page }) => {
    const data = apiOk(page, '/purchasing/orders/');
    await page.goto('/purchasing/dtes/orders');
    await data;
    await expect(page.getByRole('heading', { name: 'Órdenes de Compra', level: 1, exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Nueva Orden', exact: true }).first().click();
    await expect(page.getByRole('dialog', { name: 'Nueva Orden de Compra' })).toBeVisible();
  });

  test('las existencias cargan', async ({ page }) => {
    const data = apiOk(page, '/inventory/products/stock_report/');
    await page.goto('/inventory/operations/stock');
    await data;
    await expect(page.getByRole('heading', { name: 'Existencias', level: 1, exact: true })).toBeVisible();
  });
});

test.describe('POS', () => {
  test('el punto de venta abre: bienvenida sin sesión, productos con sesión', async ({ page }) => {
    const data = apiOk(page, '/treasury/pos-sessions/current/');
    await page.goto('/pos');
    await data;
    await expect(page.getByRole('heading', { name: /^(Bienvenido al Punto de Venta|Productos)$/ })).toBeVisible();
  });

  test('el historial de sesiones carga', async ({ page }) => {
    const data = apiOk(page, '/treasury/pos-sessions/');
    await page.goto('/sales/sessions');
    await data;
    await expect(page.getByRole('heading', { name: 'Sesiones POS', level: 1, exact: true })).toBeVisible();
  });
});

test.describe('Contabilidad y cierres', () => {
  test('la pantalla de cierres carga', async ({ page }) => {
    const data = apiOk(page, '/accounting/fiscal-years/');
    await page.goto('/accounting/closures');
    await data;
    await expect(page.getByRole('heading', { name: 'Gestión de Cierres', level: 1, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cierre tributario' })).toBeVisible();
  });

  test('los asientos contables cargan', async ({ page }) => {
    const data = apiOk(page, '/accounting/entries/');
    await page.goto('/accounting/entries');
    await data;
    await expect(page.getByRole('heading', { name: 'Asientos Contables', level: 1, exact: true })).toBeVisible();
  });

  test('el plan de cuentas carga', async ({ page }) => {
    const data = apiOk(page, '/accounting/accounts/');
    await page.goto('/accounting/ledger');
    await data;
    await expect(page.getByRole('heading', { name: 'Plan de Cuentas', level: 1, exact: true })).toBeVisible();
  });

  test('el estado de resultados carga', async ({ page }) => {
    const data = apiOk(page, '/finances/api/income-statement/');
    await page.goto('/finances/statements/pl');
    await data;
    await expect(page.getByRole('heading', { name: 'Estado de Resultados', level: 1, exact: true })).toBeVisible();
  });
});

test('Ctrl+K busca una pantalla y navega a ella', async ({ page }) => {
  await page.goto('/accounting/ledger');
  const search = page.getByRole('dialog', { name: 'Búsqueda universal' });
  // El atajo solo existe cuando React ya tomó la página.
  await expect(async () => {
    if (!(await search.isVisible())) await page.keyboard.press('Control+k');
    await expect(search).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await search.getByRole('combobox').fill('asientos');
  await search.getByRole('option', { name: /Asientos Contables/ }).click();
  // Destino que otra prueba ya hizo compilar; corriendo sola, la compilación puede superar los 90 s.
  await expect(page).toHaveURL(/\/accounting\/entries$/, { timeout: 150_000 });
});
