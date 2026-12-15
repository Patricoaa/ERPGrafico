---
id: 0223
title: Los datos se cargan en el cliente; el adelanto desde el servidor es una excepción medida
status: Proposed
date: 2026-12-15
author: fullstack-team
---

# 0223 — Carga de datos en el cliente por defecto

**Relacionado:** #547, ADR-0001 (App Router), ADR-0005 (TanStack Query), ADR-0209 (skeleton de carga).

## Contexto

No hay regla sobre cuándo un `page.tsx` adelanta datos con `serverFetch` (`frontend/lib/server-fetch.ts`). Nueve rutas lo hacen: `/inventory/products`, `/production/orders`, `/production/boms`, `/contacts`, `/hr/employees`, `/hr/absences`, `/hr/movements`, `/hr/payrolls` y `/security/audit`. El resto carga desde el navegador.

El adelanto es una segunda vía de lectura que debe coincidir con la del cliente, y hoy no lo garantiza:

- Siete hooks pasan `initialData` a `useQuery` sin comparar la `queryKey`: los datos sin filtrar pueden quedar como respuesta vigente de otra consulta mientras dura `staleTime`.
- `serverFetch` usa `revalidate` de 10 o 30 s en esas rutas. El Data Cache de Next.js sirve la copia vencida mientras la renueva, y el cliente la toma como recién obtenida.
- El adelanto pide `page_size=200` y descarta `count`: trunca en silencio y esquiva el `BoundedListError` de `fetchBoundedList`.

El ERP funciona tras inicio de sesión (no necesita indexación) y varios usuarios modifican los mismos datos: pesa más que el dato sea correcto y actual que adelantar el primer pintado. No se ha medido cuánto aporta el adelanto.

## Decisión

1. **Por defecto, los datos se cargan en el cliente** con el hook de la feature (TanStack Query). `page.tsx` es un Server Component que arma metadata y monta la vista; no pide datos al API.
2. **La espera se cubre con lo ya decidido:** `loading.tsx` de solo chrome y skeleton en la región de datos (ADR-0209).
3. **El adelanto es una excepción** y exige las tres condiciones:
   - Con build de producción y carga en cliente, las primeras filas tardan más de 2,5 s en verse (mediana de al menos cinco cargas).
   - El cuello de botella no se resuelve en la consulta, el endpoint o el tamaño del bundle.
   - Con el adelanto, la medición baja a 2,5 s o menos. Las cifras van en el PR.
4. **Una excepción se implementa de una sola forma:**
   - `queryClient.prefetchQuery` en el Server Component, con un `QueryClient` por request, y `HydrationBoundary` + `dehydrate`.
   - La `queryKey`, los parámetros y la forma de la respuesta salen de una definición única, sin `"use client"`, que usan el servidor y el hook.
   - `serverFetch` con `cache: "no-store"`. No se guardan respuestas autenticadas en el Data Cache.
   - La ruta se anota en la lista de excepciones de este ADR.
5. **Prohibido** pasar datos del servidor como props `initial*` para sembrar `initialData`, y usar `revalidate > 0` en lecturas autenticadas.
6. **Las nueve rutas actuales dejan de adelantar datos**, incluida `/inventory/products`, cuyo guard de `queryKey` es correcto pero usa la forma que el punto 5 prohíbe. Si alguna cumple el punto 3, vuelve como excepción.

**Excepciones vigentes:** ninguna.

## Consecuencias

**A favor**

- Una sola vía de lectura: filtros, paginación e invalidación se definen en un lugar.
- Las pantallas nuevas no requieren decidir nada.
- Recargar la página muestra lo que responde el API.

**En contra**

- En esas nueve rutas los datos aparecerán algo más tarde: hay un viaje más desde el navegador. La diferencia no está medida.
- Una excepción futura cuesta más que copiar una ruta existente: la función que consulta en el servidor no puede ser la del cliente (`lib/api.ts` lee el token de `localStorage`).

**Lo que no resuelve**

- Listas de materiales, inasistencias, movimientos y liquidaciones pedían desde el navegador sin `page_size` (50 filas). Al quitar el adelanto pasan a pedir 200, lo que antes mostraba la primera carga. Sobre 200 siguen truncando: falta paginarlas en el servidor (pagination-contract).
- Las páginas con `"use client"` en `page.tsx` quedan fuera: son una limpieza distinta.

## Implementación

1. Quitar `serverFetch` y las props `initial*` de las nueve rutas, sus vistas y sus hooks. En auditoría, `useAuditLogs` pasa a cargar siempre desde el cliente.
2. Borrar `lib/server-fetch.ts` si no queda ningún uso; una excepción lo recupera del historial.
3. `lib/__tests__/server-prefetch.contract.test.ts` falla si un archivo fuera de la lista de excepciones lee datos desde el servidor.
4. Actualizar `docs/10-architecture/data-flow.md` y `docs/30-playbooks/add-feature.md`; revisar las menciones a SSR de `docs/00-context/` y `system-diagram.md`.
5. Revisar en navegador cada listado: primera carga, filtro, cambio de página y recarga tras guardar.

**Seguimiento:** la cookie `access_token` que escribe `lib/client-token.ts` (legible desde JavaScript) se añadió para este adelanto. Si `serverFetch` se borra, evaluar quitarla tras confirmar que nada más la lee.

## Alternativas consideradas

- **Hidratación en todos los listados:** duplica la definición de cada consulta en decenas de rutas sin una ganancia medida.
- **Generalizar el patrón `InitialPage<T>` de productos:** obliga a mantener a mano la coincidencia de parámetros en cada pantalla.
- **Corregir solo el guard en los siete hooks:** quita el defecto más visible, pero deja la caché, el truncado y la falta de regla.
