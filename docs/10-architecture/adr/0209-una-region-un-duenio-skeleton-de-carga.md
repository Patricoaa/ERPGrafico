---
id: 0209
title: Una región, un dueño — el skeleton de carga de una ruta con colección lo dibuja solo `Collection.View`
status: Accepted
date: 2026-12-11
author: frontend-team
---

# 0209 — Una región, un dueño: skeleton de carga de rutas con colección

> **Enmendado por [ADR-0247](0247-una-region-una-silueta.md) (2026-12-26):** `loading.tsx` ya no dibuja chrome ni cuerpo, en ninguna ruta (puntos 2, 3 y 4); usa `RouteLoading`, neutro. `Collection.View` sigue siendo el único dueño del cuerpo de una colección (punto 1).

**Enmienda (al aceptarse):** [component-skeleton.md](../../20-contracts/component-skeleton.md) (árbol de decisión y «Regla para `loading.tsx` de ruta»), [component-collection-toolbar.md](../../20-contracts/component-collection-toolbar.md) (§6, fila «loading inicial») y [pr-review-checklist.md](../../90-governance/pr-review-checklist.md) (sección «Loading states»). **Relacionado:** ADR-0158 (barra de colección unificada), ADR-0183 (margen único de página), ADR-0087 (entity-view), issue #682 (unificar `viewPolicy` con `views({ card })`).

## Contexto

Al entrar a una lista, el usuario ve varias siluetas de carga seguidas. Medido en el dev server al navegar a `/contacts` con los datos en frío (muestreo del DOM en cada fotograma):

| t (ms) | Qué se ve | Dueño |
|---|---|---|
| ~420 | Skeleton de ruta («Cargando página»), cabecera y cuerpo genéricos, sin buscador | `loading.tsx` |
| ~950 | Skeleton de tabla de la ruta («Cargando tabla»), 1631×368 px | ruta |
| ~1670 | Aparece la colección con buscador y 8 filas de skeleton | `Collection.View` |
| ~1670–2100 | Un segundo skeleton de tabla («Cargando…») apilado **bajo** la colección, 1631×368 px | `Suspense` de un drawer `lazy` |
| ~2400 | Datos | — |

Con los datos ya en caché solo se ve el skeleton de ruta (~900 ms) y luego los datos: el problema aparece con datos fríos.

Causas, revisadas por código sobre 63 `loading.tsx` y 50 `ClientView` con `Collection`:

1. **Dos dueños del mismo cuerpo.** `component-skeleton.md` exige que todo `loading.tsx` use `PageLayoutSkeleton` con cuerpo; `component-collection-toolbar.md` §6 dice que el loading inicial de una colección es el «skeleton de `Collection.View`». Ninguna regla dice cuál gana. 50 `loading.tsx` declaran cuerpo `table`, 10 `form` y 1 `card`; 41 páginas del dashboard importan una `ClientView` y solo 2 hacen prefetch en servidor, así que 39 muestran el skeleton de ruta y luego el de la colección, con dos toolbars (la falsa del `PageLayoutSkeleton` y la real de `Collection.Toolbar`).
2. **`loading.tsx` no puede acertar la vista.** Next solo le pasa el segmento de ruta, no `searchParams`: no sabe si el usuario pidió `?view=list` o `card`. 24 entidades tienen `defaultView: 'card'` frente a 50 `loading.tsx` de tabla: se entra a tabla y se sale en tarjetas.
3. **Un `loading.tsx` de módulo cubre rutas mixtas.** Next aplica el del ancestro más cercano, así que un `loading.tsx` con cuerpo no puede acertar el tipo de contenido de todas sus rutas hijas.
4. **Fallbacks de `Suspense` de paneles que pintan cuerpo.** `EntityPanelTab` renderiza siempre sus hijos, aunque el drawer esté cerrado: un `lazy` dentro de `<Suspense fallback={<LoadingFallback />}>` suspende al montar y pinta una tabla de skeleton bajo la colección.

## Decisión

1. **Una región, un dueño.** En una ruta cuyo contenido principal es una colección, el cuerpo de datos (tabla o tarjetas) lo dibuja únicamente `Collection.View`, con la silueta de la vista ya resuelta (`?view=` o preferencia guardada).
2. **`loading.tsx` de una ruta con colección dibuja solo chrome** (cabecera, pestañas y barra si aportan valor), nunca cuerpo de tabla o tarjetas. Se expresa con `PageLayoutSkeleton contentType="none"` (valor nuevo); no se crea un componente aparte.
3. **Las rutas sin colección** (formularios, informes, detalle) conservan `PageLayoutSkeleton` con su `contentType`.
4. **Un `loading.tsx` ancestro con cuerpo no puede cubrir una ruta con colección.** Si ocurre, se sombrea con un `loading.tsx` hoja solo de chrome en esa ruta. Se evita declarar `contentType` de cuerpo en `loading.tsx` de módulos con rutas mixtas.
5. **El fallback de `Suspense` de un drawer, modal o panel nunca pinta cuerpo de tabla o tarjetas.** Se usa `fallback={null}` (o no se monta el `lazy` hasta que `open` sea verdadero).
6. **Regiones distintas pueden tener cada una su skeleton** (p. ej. `MetricStrip` junto a la colección, o los conteos de una barra), siempre que cada región tenga un único dueño y una geometría que no se solape con el cuerpo.
7. **Guardas automáticas, en la misma PR que la regla:**
   - un test recorre `app/**/loading.tsx`: si el `page.tsx` hermano importa una `ClientView` con `Collection`, el `loading.tsx` no puede declarar `contentType` de cuerpo (`table`, `card`);
   - un test de `ClientView`: un `<Suspense>` cuyo hijo es un panel o drawer no usa `LoadingFallback` como fallback.
8. **Criterio de aceptación medible.** Al entrar a una lista con datos en frío, en cada instante hay como máximo **una** silueta de cuerpo en el DOM. Se comprueba con el mismo muestreo del DOM de este ADR.

### Implantación

Estado (2026-12-12): el piloto está en `master` (#687: `/contacts`, `/sales/sessions`, `/inventory/products/categories`, `/inventory/products/attributes`, con medición en navegador en las tres primeras) y los contratos de la cabecera están enmendados. El barrido de las 42 páginas que seguían con cuerpo de ruta terminó (#689–#693) y el test guardia (`lib/__tests__/loading-collection-chrome.contract.test.ts`) ya no tiene lista de excepciones.

1. Piloto en 3–4 rutas (`/contacts`, `/inventory/products/categories` y dos más, una con `defaultView: 'card'`), con medición antes/después en navegador.
2. Si el piloto no muestra un hueco perceptible sin cuerpo mientras llega el RSC, barrido del resto (~30 hojas nuevas y ~11 archivos editados).
3. Enmienda de los tres documentos de la cabecera, en la PR que acepta este ADR.

## Consecuencias

- Desaparece la contradicción entre contratos: queda una regla con un dueño por región.
- El único skeleton de cuerpo que se ve es el de la vista ya resuelta, así que deja de contradecir `?view=` y la preferencia guardada.
- **Coste:** una ventana breve sin cuerpo durante el RSC (se mitiga con el prefetch de Next); unos 30 `loading.tsx` hoja nuevos; el piloto decide si el hueco se nota.
- **Riesgo:** olvidar el `loading.tsx` hoja en una ruta nueva. Lo cubre el test del punto 7.
- Una `loading.tsx` de ruta deja de poder usarse como «silueta de la página»: quien necesite ver la forma del cuerpo debe verla en `Collection.View`.

## Alternativas descartadas

- **B. Silueta compartida:** extraer el skeleton de `Collection.View` a un `CollectionBodySkeleton` y usarlo también en `PageLayoutSkeleton`. Sigue habiendo dos fases y, si `?view` difiere del default, la silueta salta.
- **C. Prefetch en servidor de todas las listas.** Duplica el fetch y complica la caché y la coherencia con el cliente. Solo se justifica para rutas de tráfico muy alto, no como norma.
- **D. Leer la vista en el servidor** (cookie del `view_mode`) para que `loading.tsx` acierte la silueta. `loading.tsx` seguiría sin `searchParams`; añadiría cookie y middleware por un frame de ganancia.
- **E. Mantener el estado actual.** Descartado: la medición muestra tres siluetas en Contactos.

## Fuera de alcance

- Unificar `viewPolicy` con `views({ card })` (issue #682).
- El frame inicial con el default del registro antes de que llegue la preferencia guardada: queda aceptado; el arreglo de `useViewMode` estabiliza la URL (#683).
- Verificar el `getViewModeUrl` mientras la preferencia no resuelve.

## Referencias

- PR #683 (`useViewMode`), #684 (binding de `?view` y tarjeta en FiscalMatch), #685 (contrato de política de vistas del registry).
- [component-skeleton.md](../../20-contracts/component-skeleton.md), [component-collection-toolbar.md](../../20-contracts/component-collection-toolbar.md), [ADR-0183](0183-layout-y-margen-unico-de-paginas.md).
