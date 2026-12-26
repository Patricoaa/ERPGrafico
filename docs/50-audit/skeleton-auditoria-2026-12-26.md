---
layer: 50-audit
doc: skeleton-auditoria-2026-12-26
status: active
owner: frontend-team
last_review: 2026-12-26
---

# Auditoría de skeletons: `SkeletonShell` como skeleton canónico (2026-12-26)

Base de código: `origin/master` en `5d48e6686` (0.4.362). Rutas relativas a `frontend/`. Solo informe: no se cambió código.

**Segunda versión.** La primera se basaba solo en leer código. Esta incorpora una medición en navegador de 94 rutas y una revisión independiente que encontró errores (§8).

## 1. Conclusión

El problema es estructural, pero no está donde parecía. En producción **el skeleton de ruta (`loading.tsx`) no se ve nunca en la carga directa** y aparece en 27 de 90 navegaciones internas. Lo que más se repite es:

1. El **skeleton de sesión**, en toda carga directa.
2. El de **`loading.tsx`**, sobre todo en páginas que son dinámicas solo por leer `searchParams` o parámetros de ruta en el servidor.
3. Colecciones que cambian **de tabla a tarjetas (o al revés)** antes de mostrar datos.
4. Casos propios de unas pocas pantallas: análisis, cierres, socio, ajustes.

`SkeletonShell` puede ser el skeleton canónico del contenido, pero eso por sí solo no resuelve los puntos 1 a 3.

## 2. Medición en stg

**Método.** `stg.imprentapyp.com` (build de producción, Next 16.5.0), iframe de 1440×900, sesión real, caché de datos vacía en cada muestra. Se registró qué skeletons eran visibles hasta 1,2 s después de aparecer el contenido.

- **Carga directa:** abrir o recargar la URL.
- **Navegación:** desde `/hoy`, con prefetch 1 s antes.

182 muestras válidas de 187. Se descartaron 5 por saltos de muestreo.

| Skeletons distintos de contenido, sin contar el de sesión | Carga directa (92) | Navegación (90) |
|---|---|---|
| 0 | 11 | 7 |
| 1 | 67 | 49 |
| 2 | 10 | 29 |
| 3 o más | 4 | 5 |
| **Con más de uno** | **14 (15 %)** | **34 (38 %)** |
| Aparece `loading.tsx` | **0** | **27** |

En la carga directa hay que sumar siempre el de sesión: 81 de 92 rutas muestran al menos dos skeletons.

**Ratios, el caso que originó la auditoría** (carga directa):

| ms | Se ve | Origen |
|---|---|---|
| 193 | Cuadro y línea centrados | `AuthGuard` |
| 638 | 4 tarjetas genéricas | `AnalysisDashboard.tsx:15` |
| 853 | Layout real con shimmer | `RatiosDashboard.tsx:161` |
| 3274 | Rectángulo en el hueco del gráfico | `components/shared/charts/PieChart.tsx:18` |
| 3564 | Datos | |

**Límites.**
- Los tiempos son orientativos: parte de las muestras se tomó con 4 cargas en paralelo y con la pestaña ralentizada. El orden de las fases es lo fiable.
- Un usuario, una preferencia de vistas y un banco (`bankId` 1).
- No se midieron `/pos`, `/login`, modales ni drawers.
- No se midió el servidor de desarrollo, donde no hay prefetch y `loading.tsx` se verá más.

## 3. Hallazgos

### H1 · Skeleton de sesión en toda carga directa (alta)
`AuthGuard.tsx` no renderiza la aplicación mientras resuelve el usuario y dibuja un cuadro que no se parece a nada. `app/(dashboard)/page.tsx` repite la misma silueta. Dura unos 350-500 ms.

### H2 · Páginas dinámicas sin necesidad (alta)
Las 27 rutas donde se ve `loading.tsx`:
- **23 leen `searchParams` o parámetros de ruta.** Muchas solo lo hacen para saber si abrir un modal (`?modal=new`), como `sales/credits/page.tsx`. Eso impide el prefetch completo y añade unos 200 ms de barra falsa.
- **4 son estáticas** (`settings/company/general`, `settings/integrations/nextcloud`, `profile/account/preferences`, `profile/personal/payrolls`). Causa sin confirmar; podría ser que el prefetch no hubiera terminado.

Grupos afectados: asientos y plan de cuentas, socios, presupuestos, créditos, productos, bodegas, suscripciones, operaciones de tesorería y todas las páginas de un banco.

### H3 · Colecciones que cambian de vista mientras cargan (alta)
Tabla y tarjetas se suceden en 7 rutas: `accounting/entries`, `accounting/rcv/{sales,purchases}`, `hr/movements`, `inventory/products`, `production/orders`, `purchasing/dtes/orders`.

La vista preferida se pide a la API (`useViewModePreference.ts`), así que la colección empieza con la vista por defecto y salta cuando llega la respuesta. ADR-0209 lo aceptó como fuera de alcance; la medición indica que conviene reabrirlo. Las rutas dependen de las preferencias de cada usuario.

### H4 · Perfil usa el mensaje de error como silueta (alta)
`ProfileRouteProvider.tsx` envuelve en `SkeletonShell` una expresión que, sin perfil, es «No se pudo cargar el perfil» con el botón «Reintentar». Mientras carga, se ve la forma de ese error y el botón se puede enfocar. Afecta a las 6 rutas de perfil. `profile/partner` llega a 5 fases.

### H5 · Pantallas con fases propias (media)

| Ruta | Fases de contenido |
|---|---|
| `finances/analysis/{ratios,bi}` | tarjetas → layout real → hueco del gráfico |
| `accounting/closures` | 3 cambios de `SkeletonShell` vacío |
| `accounting/rcv/cuadre`, `settings/integrations/tuu` | dos regiones que terminan en momentos distintos |
| `sales/pos/cajas` | tarjetas genéricas → tabla (solo carga directa) |
| `purchasing/subscriptions` | tarjetas de la colección → otras tarjetas encima |

### H6 · Una sola silueta, pero que no corresponde (media)
- **Tarjetas genéricas:** `settings/workflow/*` (4 rutas).
- **`SkeletonShell` sin hijos:** 25 usos dibujan barras iguales para cualquier contenido, entre ellos `SectionRoot.tsx:44`, `settings/company/*` y `settings/integrations/*`.
- **Siluetas a mano:** `UserDrawer`, `PayrollPickerModal`, `VariantSelectorModal`, `SkeletonReportSection`, `BankCenterDashboard`, entre otras.

### H7 · Tres animaciones y piezas sin uso (baja)
Conviven `shimmer`, `animate-pulse` y entradas de 200, 300 y 500 ms. Sin consumidores: `AppShellSkeleton`, `PageHeaderSkeleton`, `SidebarMenuSkeleton`, `DashboardPageClient` y 9 de las 10 piezas de `SkeletonPresets`.

### H8 · Hallazgo lateral: un error se muestra como «sin datos»
`RatiosDashboard.tsx:83` y `BIAnalyticsDashboard.tsx:84` devuelven «No hay datos disponibles» cuando no hay datos y no está cargando, **aunque la causa sea un error**. En la medición, Ratios pasó de mostrar cifras a «Sin movimientos financieros» en la misma sesión; es compatible con este fallo, pero no se capturó la respuesta de la API.

## 4. Defectos de `SkeletonShell`

Comprobados con una prueba desechable sobre el componente real.

| Defecto | Efecto |
|---|---|
| Remonta a los hijos al terminar la carga (se montaron 2 veces) | Se pierde el estado local, los efectos se repiten |
| Los controles siguen enfocables durante la carga | Con teclado se puede accionar un control con datos falsos |

**La solución no es trivial:**
- Un `<div>` permanente puede romper cadenas `flex-1 min-h-0`, y `className` hoy solo se aplica durante la carga.
- `display: contents` pierde los márgenes de `space-y-*`.
- `inert` debe ir en un nodo interior, porque en el mismo nodo silencia el anuncio para lectores de pantalla. En drawers puede afectar al foco inicial.
- Alternativa a evaluar: `Slot` de Radix cuando haya un solo hijo.

## 5. Regla propuesta

> **Una región, una silueta.** El contenido se carga con el componente real dentro de `SkeletonShell`. Antes de que ese componente exista no se imita nada.

| Etapa | Regla |
|---|---|
| Sesión | Sin silueta de contenido: marco de la aplicación o fondo neutro |
| Ruta | `loading.tsx` neutro, con indicador discreto solo si tarda más de ~200 ms y texto para lectores de pantalla |
| Página | Estática salvo necesidad real; `?modal=` se lee en el cliente |
| Código | El contenido principal se importa de forma normal; `lazy` para modales y paneles, con `fallback={null}` |
| Datos | `SkeletonShell` con hijos obligatorios |
| Colección | `Collection.View` es el dueño (ADR-0209) y no dibuja hasta conocer la vista |
| Gráfico | Dentro de una región que carga, no muestra un segundo hueco |

`Skeleton` queda como pieza interna de `components/`. En selectores y popovers unas filas simples son razonables: migrarlas no reduce ninguna secuencia.

## 6. Plan

Orden por efecto visible. Cambia un contrato, así que requiere un ADR que enmiende ADR-0209 (I12).

| Fase | Contenido | Efecto medido | Riesgo |
|---|---|---|---|
| 1 | Arreglos puntuales: análisis, cajas POS, perfil, cierres; distinguir error de «sin datos» | 10 rutas | Bajo |
| 2 | Vista preferida disponible desde el primer fotograma (p. ej. copia local) | 7 rutas o más, según usuario | Medio |
| 3 | Leer `?modal=` en el cliente para que las páginas sean estáticas; `loading.tsx` neutros | hasta 27 rutas | Medio |
| 4 | `AuthGuard` y `/` sin silueta | toda carga directa | Medio |
| 5 | Corregir `SkeletonShell` (§4) | ninguno visible; evita remontajes | **Alto** |
| 6 | Dar hijos a los usos vacíos y migrar siluetas a mano | mejora la fidelidad | Medio |
| 7 | Borrar piezas sin uso y `loading.tsx` sobrantes; `children` obligatorio | mantenimiento | Bajo |

`children` solo puede ser obligatorio tras retirar los usos vacíos internos de `PageLayoutSkeleton` y `LoadingFallback`.

**Controles:** ESLint contra siluetas propias en `app/`, `features/` y `components/auth/`; ampliar el test de ADR-0209, que no detecta `purchasing/dtes/orders`, `sales/pos/cajas` ni `finances/partners/*`.

**Criterio de aceptación:** repetir esta medición y obtener como máximo una silueta por región en todas las rutas.

## 7. `loading.tsx` sobrantes

**14 se pueden borrar**; debajo solo hay redirecciones:
`accounting/{settings,tax}` · `hr/{advances,settings,settings/concepts}` · `inventory/{attributes,settings,uoms}` · `purchasing/settings/dtes` · `sales/{settings,settings/dtes}` · `settings/{audit,jobs,users}`

**No se borran** `inventory`, `production`, `profile`, `sales` ni `treasury`: cubren segmentos con contenido.

## 8. Correcciones a la primera versión

| Decía | Es |
|---|---|
| El cuerpo falso de `loading.tsx` (24 páginas) es un problema principal | En navegación se vio en 4 rutas, y nunca en carga directa |
| 19 `loading.tsx` sobrantes | 14 |
| Los gráficos usan Recharts | Usan Nivo; también se carga aparte |
| `finances/partners/*` es «vista de socios» | Es una colección |
| La sesión no aparecía en el plan | Fase 4 |
| Corregir `SkeletonShell` primero | Pasa a la fase 5: no reduce ninguna silueta visible |
| No mencionaba el perfil, el cambio de vista ni las páginas dinámicas | H2, H3 y H4 |
