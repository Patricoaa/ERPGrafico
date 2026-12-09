---
id: 0198
title: SimpleAPI y TUU se configuran en Configuración Global → Integraciones
status: Accepted
date: 2026-12-08
author: core-team
---

# 0198 — Integraciones en Configuración Global

## Contexto

La configuración de las API externas estaba repartida: SimpleAPI en Contabilidad («RCV / SII»), TUU en
Tesorería («Terminal de Cobro») y la API key de TUU en el drawer del proveedor. El drawer no permitía
elegir el tipo, así que un proveedor nuevo quedaba `MANUAL` y nunca mostraba el campo de la key.

## Decisión

- Configuración Global tiene un grupo «Integraciones» con **SimpleAPI** y **TUU**, también en
  `/settings/integrations/*`.
- La API key de TUU es del proveedor (una cuenta o comercio TUU); los terminales se identifican por número
  de serie y no guardan credenciales. Asociar y reemplazar usan el `PATCH` del proveedor.
- `DELETE /api/treasury/terminal-providers/{id}/api-key/` borra la key y exige
  `treasury.change_paymentterminalprovider`. El proveedor **sigue siendo TUU**: sin key no es elegible para
  sincronizar y sus ventas históricas se siguen filtrando.
- El bloque «Cuadre» queda en la configuración de Contabilidad. El modal de configuración de Tesorería se retira.
- Las rutas `/treasury/settings`, `/treasury/settings/terminal-cobro` y `/accounting/settings/rcv` se
  eliminan sin redirección: todavía no hay producción ni enlaces externos que conservar.

## Consecuencia sobre el acceso

La entrada «Configuración» del menú exige `core.change_companysettings`. Por decisión del propietario
(2026-12-08), las integraciones se administran desde el menú solo con ese permiso: los roles Tesorero,
Contabilidad y Administración y Finanzas dejan de tener acceso por menú a las keys, las credenciales SII
y la programación de sincronización o importación.

Es una restricción **de navegación, no de permisos**: el backend no cambia, y quien tenga
`treasury.manage` o `accounting.manage` sigue pudiendo usar la API y las rutas `/settings/integrations/*`.

## Alternativas descartadas

Una tabla propia de credenciales vinculada al proveedor: exige migrar las keys cifradas y cambiar la
sincronización, y solo se justificaría con varias keys por proveedor.
