---
id: 0168
title: Un solo navegador de documentos — `useNavigator` abre, `?open=label:id` es el único enlace profundo y el backend no emite URLs de documento
status: Accepted
date: 2026-11-30
author: core-team
---

# 0168 — Navegador único de documentos

**Enmienda:** ADR-0080 (decisión 3: `DocumentRef.url`; decisión 6: URL canónica y resolvedor `/d/{label}/{id}`), ADR-0152 (`?selected` como enlace profundo), ADR-0020 (estado de URL `?selected` / `?action` en listas). **Relacionado:** ADR-0100 (el drill-down apila sobre la lista de origen), ADR-0101 (barra de trabajo), ADR-0028 (registro de drawers), ADR-0166 (QR internos, no afectados). Issue #395.

## Contexto

Abrir «el documento X» tiene hoy una respuesta distinta según el punto de entrada:

- **Cinco mapas de URL** que se presentan como fuente de verdad: `canonical_url` en los `relations.py` (en cuatro formatos: `?selected={id}`, `/x/{id}`, función o `None` → `/d/`), `detail_url_pattern` en los `apps.py` (servido por `core/entity-config/`), `listUrl` + `detailUrlPattern` en `lib/entity-registry.ts`, `lib/searchableEntityRoutes.ts` y `getEntityModule` (deducido de `listUrl`).
- **Siete mecanismos de apertura:** `openEntity` (211 usos), `useOpenDocument`, `useDeepLinkEntity` (36 vistas), `useDocumentSheetRoute` (11), `useEntityRouteActions` (`?selected&action=`), 24 páginas `app/**/[id]/page.tsx` cuyo único trabajo es `redirect(listUrl?selected=id)` y el resolvedor `DocumentResolverView`.
- **El backend también genera rutas del frontend:** `Notification.link` (`WorkflowService._get_link_for_task` → `/production/orders/{id}`, `/workflow/tasks/{id}`; `inventory/tasks.py` → `/inventory/products?tab=products&action=edit&id=`).

La causa de fondo es una restricción del motor de pestañas: `GlobalModalProvider` cierra todas las pestañas al cambiar de ruta (ADR-0101). Quien navega a una lista no puede abrir la pestaña después, así que **cada lista** tuvo que leer `?selected` y reabrirla por su cuenta. Cuando una lista no lo hace, el enlace no abre nada.

El inventario del issue #395 lo confirma. De los 15 tipos que se resuelven por `/d/`, siete no se abren al llegar a su lista:

- `sales.saledelivery`, `sales.salereturn`, `purchasing.purchasereceipt`, `purchasing.purchasereturn`: las vistas «fulfillment» no leen `?selected`. `SalesDeliveriesView`, `SalesReturnsView`, `PurchaseReceiptsView` y `PurchaseReturnsView`, que sí lo hacían, ya no se montan en ninguna ruta.
- `inventory.stockmove`: `MovementClientView` no se monta.
- `treasury.check` y `treasury.terminalbatch`: el `listUrl` del registro es incorrecto.

Hoy funcionan solo porque el resolvedor abre la ficha sobre su propia página vacía.

No existe producción, y ninguna URL de documento vive fuera del código salvo `Notification.link`. No hay correos con enlaces, y ningún PDF ni QR usa `/d/`.

## Decisión

1. **Un solo registro de rutas del frontend.** `ENTITY_REGISTRY` (`lib/entity-registry.ts`) es la única fuente de rutas por `label`. Guarda:
   - `listUrl`: la página de fondo del tipo;
   - opcionalmente, `listUrlFor(ref)`, cuando el fondo depende del registro (factura de venta o de compra).

   Se eliminan `detailUrlPattern`, `lib/searchableEntityRoutes.ts` y `detail_url_pattern` (backend y `core/entity-config/`). Un test de contrato verifica que cada `listUrl` corresponde a una ruta existente.

2. **`useNavigator()` es el único punto de apertura de «otro documento».** Vive en `hooks/useNavigator.ts`:

   ```ts
   interface NavRef { label: string; id: number; display?: string; view?: string }
   function useNavigator(): {
     open(ref: NavRef): void     // pestaña sobre la página actual; sin ficha → go()
     go(ref: NavRef): void       // router.push(`${fondo}?open=${label}:${id}`), siempre por runGuarded
     hrefFor(ref: NavRef): string // `${fondo}?open=${label}:${id}` para <a href>, ctrl-clic y copiar enlace
   }
   ```

   Lo usan todas las superficies que enlazan a otro documento: `DocumentRefLink`, `SourceDocumentLink`, la celda `docRef`, la pestaña de relaciones, el buscador universal, las notificaciones y la bandeja de tareas.

   `openEntity` sigue siendo la primitiva del motor de pestañas. Se llama directamente solo para abrir registros **de la propia página** (fila de su colección, botón «nuevo») y desde el navegador.

3. **`?open=label:id` es el único enlace profundo y tiene un solo lector.**
   - `GlobalModalProvider` lee `?open` (y `&view=`) después del reinicio por cambio de ruta. Abre la pestaña una vez, con `OpenEntityOptions.view`, y limpia la URL. Funciona en cualquier página: el fondo es contexto, no requisito.
   - `view` selecciona una vista de la ficha (por ejemplo `execution` en un presupuesto). Una ficha que no la reconoce la ignora.
   - Las acciones que ejecutan algo (depositar un cheque, editar) **no** son enlaces profundos. El enlace abre la ficha y la acción se elige en ella.
   - Se eliminan `useDeepLinkEntity`, `useDocumentSheetRoute` y `useEntityRouteActions`, junto con los lectores manuales de `?selected` / `?action`. Ese resaltado de fila activa pasa a un selector del proveedor.
   - Un test de contrato (que reemplaza a `manual-selected-readers.contract.test.ts`) prohíbe leer `open`, `selected` o `action` de la URL fuera del núcleo.

4. **El backend no emite URLs de documento.**
   - `DocumentType.canonical_url` se reemplaza por `open_as(obj) -> (label, id)`, opcional. Sirve para registros que se abren como otra entidad: pago de remuneración → `hr.payroll`, cuota de préstamo → `treasury.bankloan`, transacción de socio → `contacts.partner`.
   - `DocumentRef` pierde `url` y gana `open: {label, id}`, que es el propio documento salvo que `open_as` diga otra cosa.
   - `RESOLVER_URL` desaparece.
   - `open_as` lee solo FKs ya cargadas (`*_id`) y no ejecuta consultas (ADR-0118).

5. **Las notificaciones abren su objeto, no una URL.**
   - El serializer de `Notification` expone `target` (`DocumentRef.open` de `content_object`) cuando el objeto es un tipo registrado. El frontend llama a `navigator.open(target)`.
   - `link` queda solo para destinos que no son documentos (por ejemplo `/sales/pos?draftId=`).
   - Se eliminan los enlaces a documentos de `_get_link_for_task` e `inventory/tasks.py`.
   - Una migración de datos vacía `link` donde `content_object` es un documento registrado.

6. **Se eliminan el resolvedor `/d/{label}/{id}` y las 24 páginas redirectoras `[id]/page.tsx`.** Se conservan las rutas `[id]` que son vistas reales:
   - `accounting/accounts/[id]/ledger`
   - `finances/statements/[statement]`
   - `treasury/bank-center/[bankId]/**`

7. **Errores dentro de la pestaña.** Si la ficha responde 404 o 403, la pestaña muestra «no existe» o «sin permiso» sobre la lista del módulo. Un `label` desconocido en `?open` se descarta con un aviso.

8. **Sin modo de compatibilidad.** Al terminar la migración solo existe `?open`. Durante la serie de PR, `/d/` pasa en el primero a ser un paso de transición que llama a `go()` (lo que arregla los siete tipos rotos sin tocar sus listas), y se elimina en el último.

## Consecuencias

**Positivas**

- Una pregunta, una respuesta: «abrir documento» es `navigator.open`, «enlace a documento» es `navigator.hrefFor`, y la ruta de un tipo está en una sola entrada del registro.
- Las listas dejan de participar en la apertura. Un tipo nuevo solo necesita su entrada en el registro y su ficha en `ENTITY_DRAWERS`, sin lector propio.
- Los siete tipos rotos se arreglan sin tocar sus vistas.
- El backend deja de acoplarse a las rutas del frontend. Renombrar una ruta toca un solo archivo.
- `go()` pasa siempre por la guarda de cambios sin guardar.
- Se elimina código: 24 páginas, el resolvedor, 4 hooks, 36 lectores, 2 mapas de rutas y al menos 4 vistas muertas.

**Negativas**

- Un enlace copiado (`/sales/dtes/fulfillment?open=…`) depende de la ruta de la lista. Si la ruta cambia, los enlaces copiados antes dejan de funcionar. Se mitiga con `redirects()` en `next.config` cuando ocurra.
- Si en el futuro el backend necesita generar enlaces por su cuenta (correos con enlace al documento, QR que abran la web), habrá que reintroducir una ruta permanente. Sería una ruta de pocas líneas que llama a `go()`.
- Migración amplia: alrededor de 120 archivos del frontend, `relations.py` de 10 apps, notificaciones y las pruebas e2e que navegan a URLs viejas.

## Alternativas consideradas

- **Mantener `/d/{label}/{id}` como enlace permanente.** Desacopla los enlaces de las rutas, pero hoy nadie los genera fuera de la app: no hay correos, PDF ni QR que los usen. Mantenerlo suma un formato de enlace, una ruta y una página intermedia. Se descarta hasta que exista un consumidor real.
- **Arreglar cada lista rota con su propio `useDeepLinkEntity`.** Arregla el síntoma y conserva 36+ lectores y la dependencia de que cada lista nueva recuerde agregar el suyo. Así se llegó al estado actual.
- **Conservar el nombre `?selected`.** Hoy lo leen lectores manuales con semánticas distintas (`?selected` + `?action=deposit`, `?selected` de grupo en el cuadre fiscal). Un nombre nuevo hace visible cualquier lector que quede sin migrar.
- **Reflejar las pestañas abiertas en la URL.** Contradice ADR-0101 y ADR-0152 (pestañas efímeras por página) y no lo pide ningún caso.
- **Modo de compatibilidad para URLs viejas.** No hay producción ni enlaces guardados fuera de `Notification`, que se migra.

## Plan de implementación

| PR | Alcance |
|----|---------|
| 1 | Este ADR. Registro corregido (`listUrl` de `treasury.check` y `treasury.terminalbatch`). `useNavigator`, lector de `?open` + `view` en `GlobalModalProvider`, `/d/` → `go()` (transición). Tests de contrato del registro y del proveedor (orden reinicio → apertura). |
| 2–5 | Migración por módulo (ventas y compras; inventario y producción; tesorería; contabilidad, finanzas y RR.HH.). Consumidores a `useNavigator`. Se borran los lectores, `useEntityRouteActions` y las páginas `[id]` del módulo. Se reescriben sus e2e. |
| 6 | Retiro del frontend viejo: `searchableEntityRoutes`, `detailUrlPattern`, `useDeepLinkEntity`, `useDocumentSheetRoute`, `useOpenDocument` y las vistas muertas. Test de contrato que prohíbe lectores fuera del núcleo. |
| 7 | Backend: `open_as`, `DocumentRef.open`, se eliminan `url`, `canonical_url`, `RESOLVER_URL` y `detail_url_pattern`; `Notification.target` + migración de datos; se borra `/d/`. Actualización de contratos. |

**Nota de implementación (PR 7):** `Notification.target` no se deriva de `content_object` al leer (sería una consulta
por fila, ADR-0118). Se guarda al crear en `data["target"]` (`WorkflowService.send_notification` lo toma de
`content_object` cuando su tipo está registrado) y el serializer lo expone sin consultas. La migración
`workflow/0020` pasa los enlaces `?open=` / `/d/` / `/production/orders/{id}` existentes a `target`. Además, T-103
pasó a comparar `list_url` con `lib/entity-registry.ts`: leía `searchableEntityRoutes.ts`, borrado en PR 5, y se
saltaba en silencio.

## Referencias

- Issue #395. Explicación visual de la propuesta e inventario de los 15 tipos: compartida en el issue.
- Contratos a actualizar: [document-relations.md](../../20-contracts/document-relations.md) §4, [component-entity-drawers.md](../../20-contracts/component-entity-drawers.md), [list-modal-edit-pattern.md](../../20-contracts/list-modal-edit-pattern.md) §7 (se retira), [zero-n-plus-one-policy.md](../../90-governance/zero-n-plus-one-policy.md) (`open_as` sin consultas).
- Tabla de rutas de CLAUDE.md y `docs/README.md`: la fila «Related documents / … / `/d/{label}/{id}`» pasa a «Abrir documento / enlace profundo / `useNavigator` / `?open`».
