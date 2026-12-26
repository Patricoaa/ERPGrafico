---
id: 0247
title: Una región, una silueta — solo dibuja la carga quien conoce la forma final
status: Accepted
date: 2026-12-26
author: frontend-team
---

# 0247 — Una región, una silueta

**Enmienda (al aceptarse):** ADR-0209 (puntos 2, 3 y 6, y el «fuera de alcance» del cambio de vista), [component-skeleton.md](../../20-contracts/component-skeleton.md), [component-collection-toolbar.md](../../20-contracts/component-collection-toolbar.md) (§6) y [pr-review-checklist.md](../../90-governance/pr-review-checklist.md) («Loading states»). **Relacionado:** ADR-0210 (vista por defecto), ADR-0223 (datos en el cliente).

## Contexto

Al abrir una pantalla se ven varias siluetas de carga seguidas. Medido en stg con build de producción sobre 94 rutas ([auditoría](../../50-audit/skeleton-auditoria-2026-12-26.md)): en carga directa, 81 de 92 rutas muestran al menos dos skeletons (el de sesión y el del contenido); en navegación interna, 34 de 90 muestran más de uno. `/finances/analysis/ratios` muestra cuatro.

La causa es que nadie es dueño de la carga de una pantalla completa:

1. **Cada espera dibuja la suya.** Sesión, ruta, código, datos y librería de gráficos tienen cada una su silueta. El contrato lo permite: cada pieza cumple y el conjunto se ve mal.
2. **Las esperas van en serie.** Sin sesión no se monta la página; sin el código del panel no se piden los datos.
3. **Lo que define la forma llega tarde.** La vista preferida (tabla o tarjetas) se pide cuando la colección ya se está dibujando, y la silueta salta de una a otra (7 rutas).

ADR-0209 fijó un dueño único, pero solo para el cuerpo de las colecciones. Usar `SkeletonShell` en todas las capas no lo resolvería: habría la misma secuencia con la misma animación.

## Decisión

1. **Solo dibuja silueta quien conoce la forma final.** Es el componente que muestra los datos: el componente real dentro de `SkeletonShell`, o `Collection.View` en una colección. Las capas anteriores son **neutras**: no imitan barra, tabla, tarjetas ni formulario.
2. **Sesión.** `AuthGuard` y `/` muestran fondo neutro, sin silueta.
3. **Ruta.** `loading.tsx` usa `RouteLoading`: región vacía, con texto para lectores de pantalla y un indicador discreto que aparece tras 200 ms. `PageLayoutSkeleton` se retira.
4. **Página.** `page.tsx` es estática salvo necesidad real. `?modal=` y demás estado de interfaz se leen en el cliente (`useCreatePanelRoute`), no con `searchParams` en el servidor, que impide el prefetch completo.
5. **Código.** El contenido principal de una ruta se importa de forma normal. `dynamic` y `lazy` quedan para modales, drawers y paneles, con `fallback={null}`, y para librerías pesadas dentro de una región que ya tiene dueño.
6. **La forma se conoce antes de dibujar.** Lo que decide la silueta se resuelve antes que ella. La vista preferida se pide **en paralelo con la sesión**, y la sesión la espera con un tope de tiempo: si falla o tarda, se usa la vista por defecto.
7. **Gráficos.** Dentro de una región que carga, el gráfico se monta con datos de relleno, para que su librería baje mientras se esperan los datos. Todo gráfico (`role="img"`) toma el shimmer de `SkeletonShell`.
8. **Un error no es un vacío.** Si la primera carga falla, la región muestra el error con reintento, nunca «sin datos» ni la silueta de otro estado.
9. **Regiones distintas pueden terminar en momentos distintos**, cada una con una sola silueta.

### Criterio de aceptación

Con datos en frío, cada región pasa por **una sola silueta** entre abrir la ruta y ver los datos. Se comprueba con el muestreo del DOM de la auditoría, en carga directa y en navegación interna, con build de producción.

### Implantación

1. **Piloto:** `/finances/analysis/ratios` (informe) e `/inventory/products` (colección), de punta a punta. Incluye las piezas compartidas de los puntos 2, 3, 6 y 7, que afectan a todas las rutas.
   Resultado (build de producción local, API simulada con los mismos tiempos en ambos lados):

   | Ruta | Modo | Antes | Después |
   |---|---|---|---|
   | `/finances/analysis/ratios` | Directa | sesión → tarjetas → contenido → hueco | contenido |
   | | Navegación | contenido → hueco | contenido |
   | `/finances/analysis/bi` | Directa | sesión → tarjetas → contenido → hueco | contenido |
   | | Navegación | contenido → hueco | contenido |
   | `/inventory/products` | Directa | sesión → tarjetas (preferencia: tabla) | tabla |
   | | Navegación | barra → tarjetas (preferencia: tabla) | tabla |

   `/finances/analysis/bi` entra en el piloto porque comparte contenedor con ratios.

   En stg con datos reales (0.4.365, tres muestras por ruta y modo): **una silueta** en las 18 cargas. En blanco 0,58–0,72 s en carga directa. Las 7 rutas que saltaban entre tabla y tarjetas ya no lo hacen en carga directa.
2. **Aceptación:** si el piloto cumple el criterio y el fondo neutro no se percibe como un bloqueo, el ADR pasa a `Accepted` y se enmiendan los documentos de la cabecera.
3. **Extensión:** hecha en `loading.tsx` (salvo `app/pos`, sin medir), páginas con `?modal=`, layout de Tesorería, perfil, cierres, cajas POS y suscripciones. Se borraron 14 `loading.tsx` que solo cubrían redirecciones y la familia `PageLayoutSkeleton`. Quedan los `SkeletonShell` sin hijos (ajustes y paneles), que van con el punto 4.
4. **`SkeletonShell`:** su contenido pasa a ser `inert` durante la carga. El remontaje al terminar se conserva: en los usos con carga variable es la primera carga, y los formularios lo necesitan para partir de los datos reales. La única recarga a mitad de edición (variantes en la lista de materiales) se corrigió en su origen. `children` es obligatorio: los usos genéricos dibujan ahora su forma real, y las esperas sin forma conocida son neutras (`RouteLoading`, y `RecordLoading` para las fichas que se abren por id). `LoadingFallback` se retira. Quedan usos con `datos && …`, que siguen mostrando el bloque genérico hasta darles datos de relleno.
5. **Guardas:** `lib/__tests__/route-loading.contract.test.ts` impide siluetas en `loading.tsx` y layouts, y leer `?modal=` en el servidor. Pendiente: ESLint contra skeletons propios en `app/`, `features/` y `components/auth/`.

## Consecuencias

**A favor**

- La única silueta visible coincide con el resultado.
- Menos esperas en serie: vista preferida y código del panel dejan de sumar.
- Regla fácil de revisar: ¿esta capa conoce la forma final? Si no, no dibuja.

**En contra**

- En carga directa hay un instante en blanco mientras se resuelve la sesión (350–500 ms medidos), donde antes había una silueta sin relación con la página.
- La sesión espera también la preferencia de vista. Van en paralelo y con tope, así que en el peor caso añade ese tope.
- El código de los paneles de análisis entra en la carga de su ruta. Las librerías de gráficos siguen aparte.

**Lo que no resuelve**

- En móvil, la vista por defecto se decide tras medir el ancho y puede cambiar una vez.
- El POS, los modales y los drawers no se midieron.

## Alternativas descartadas

- **`SkeletonShell` en todas las capas.** Unifica la animación, no la secuencia.
- **Una silueta por tipo de página en `loading.tsx`.** Mantiene dos dueños y obliga a mantener a mano la coincidencia.
- **Guardar la vista preferida en `localStorage`.** Evita la espera, pero falla en la primera visita, exige separar por usuario en equipos compartidos y puede quedar desfasada entre equipos.
- **Montar la página mientras se resuelve la sesión.** Quita toda la espera en serie, pero la página pediría datos y pintaría menús sin conocer los permisos.

## Referencias

- [Auditoría de skeletons](../../50-audit/skeleton-auditoria-2026-12-26.md) · [ADR-0209](0209-una-region-un-duenio-skeleton-de-carga.md)
