---
id: 0162
title: Sidebar único con identidad de empresa y módulos como primer nivel
status: Accepted
date: 2026-11-26
author: frontend-team
---

# 0162 — Sidebar único con identidad de empresa y módulos como primer nivel

**Relacionado:**
- ADR-0079 (establece el shell de dos columnas; enmienda 1.6 queda reemplazada).
- ADR-0101 (barra de trabajo; los accesos POS/Calculadora dejan de vivir en el pie del panel).
- `docs/20-contracts/module-layout-navigation.md` §2.1, `docs/20-contracts/typography-scale.md` § chrome del shell.

## Contexto

ADR-0079 definió `ModuleRail` (56 px, iconos de módulos + logo + avatar) y `ModuleSidebarPanel` (224 px, navegación del módulo activo). Su enmienda 1.6 prohibía explícitamente un selector de módulos en el panel «porque el riel ya cambia de módulo». En la práctica eso obliga a dos columnas para una sola decisión de navegación: elegir módulo y elegir vista.

Además, los accesos globales estaban repartidos: Buscar y Bandeja arriba del panel; POS y Calculadora en su pie; Configuración y Cuenta en el pie del riel de iconos. La cabecera del panel mostraba el nombre del módulo activo, información ya presente en la barra de trabajo y en el propio listado.

## Decisión

1. **Shell de una sola columna.** Se elimina `ModuleRail`. `DashboardShell` renderiza únicamente `ModuleSidebarPanel` (224 px) en desktop y dentro del `Sheet` en móvil. El contenido gana los 56 px liberados.
2. **Cabecera de empresa.** El bloque `h-12` del panel pasa a mostrar logo + nombre (`trade_name || name` de `useBranding`), con iniciales como fallback y tooltip para el nombre truncado. El logo conserva el enlace a «Inicio». El nombre del módulo activo deja de ocupar la cabecera.
3. **Módulos como primer nivel.** El área con scroll lista `MODULE_ORDER` (filtrado por `Can`) con icono y etiqueta. El módulo activo se marca y despliega debajo las vistas que publica su `[Module]Header` vía `navigation`. `ModuleNavTree` gana `renderDepth` (solo sangría) y `embedded` para reutilizar la resolución de activo sin duplicarla ni anidar `<nav>`. No hay colapso a nivel módulo: la fila es un enlace directo a la vista por defecto del módulo.
4. **Utilidades globales juntas y fijas.** Buscar, Bandeja de entrada, Punto de Venta y Calculadora de Costos se agrupan en el bloque superior, antes del área con scroll. POS mantiene su permiso y la Calculadora su estado de pestaña activa (ADR-0101).
5. **Pie del panel.** Configuración (`core.change_companysettings`) y Cuenta (dropdown de perfil/sesión del avatar) se mueven desde el extinto riel de iconos al pie del panel. `onProfileOpen` pasa de `ModuleRail` a `ModuleSidebarPanel`.

### Enmienda 1 (2026-11-26) — acordeón de primer nivel y ajustes del panel

Aplica sobre los puntos 2, 3 y 4 de la Decisión:

1. **Cabecera centrada.** La cabecera `h-12` muestra un único elemento centrado: el logo de `useBranding`, o el nombre de la empresa (`trade_name || name`) como fallback cuando no hay logo. Se retiran las iniciales y el nombre junto al logo. El enlace a «Inicio» y el tooltip con el nombre completo se conservan.
2. **Acordeón en todo el primer nivel.** Ninguna fila de módulo navega: las nueve son cabeceras de acordeón (`expanded` / `aria-expanded` en `SidebarNavItem`) que contraen o despliegan sus vistas. La del módulo activo arranca expandida y solo un módulo está abierto a la vez: abrir otro contrae el anterior (ajuste 2026-11-28, evita que el panel se estire con las vistas de varios módulos). El módulo activo usa el `navigation` publicado por su `[Module]Header` (`HeaderProvider.moduleNavigation`, con bancos y preferencias de vista resueltos). Para los inactivos, `module-nav-fallback.ts` deriva el árbol de las constantes canónicas `*_TABS` de cada feature; Contactos y Producción, que no tienen `navigation.ts`, declaran allí sus vistas mínimas. Sólo las vistas (nivel ≥ 1) son enlaces.
3. **Bandeja y POS contiguas.** Se elimina el separador entre `SidebarUtilityNav` y `SidebarQuickActions`. El separador bajo el bloque de utilidades, antes de los módulos, se mantiene.
4. **Cuenta como fila simple.** La fila de Cuenta se alinea con el resto de ítems de navegación: sin chevron, etiqueta a la izquierda y blobatar del mismo tamaño que los iconos (`h-4 w-4`). El dropdown de Perfil/Cerrar Sesión no cambia.

### Enmienda 2 (2026-11-27) — herramientas de apoyo al riel derecho

Aplica sobre los puntos 3 y 4 de la Decisión y el punto 3 de la Enmienda 1. Spec: `docs/superpowers/specs/2026-11-27-riel-herramientas-design.md`.

1. **Riel derecho de herramientas.** `ToolRail` (52 px, solo íconos, visible desde `md`) se monta en `DashboardShell` a la derecha del área de trabajo, **bajo** la barra de trabajo (que cruza todo el ancho), con fondo de tinta `bg-cyan/10` (estados hover/activo en `cyan/15`/`cyan/25`) para marcarlo como barra de apoyo y sus botones centrados verticalmente (ajuste 2026-11-28). Orden: **Buscar** (Ctrl+K) · **Calculadora de Costos** · **Bandeja de entrada** (insignia de pendientes) · ⚙ **configuración del módulo activo**. En móvil el riel se oculta y la misma botonera se pinta como fila (`variant="row"`) arriba del bloque de utilidades del `Sheet` de navegación.
2. **El sidebar queda para navegar.** El bloque de utilidades conserva solo el **Punto de Venta** (central). `SidebarUtilityNav` se elimina; el conteo de pendientes pasa a `usePendingTasksCount` (`@/features/workflow`). Configuración global y Cuenta siguen al pie.
3. **Paneles anclados al riel.** Bandeja y Calculadora son overlays bloqueantes (`CollapsibleSheet` `fullViewport` + `blockingOverlay`, scrim `.rail-overlay`) cuyo borde derecho termina en el riel (`--tool-rail-width`: 0 en móvil, 52 px desde `md`). El riel sigue visible y clicable (`[data-tool-rail]`, `pointer-events-auto`): un clic en él no cierra el overlay; el riel alterna el panel activo o cambia de herramienta.
4. **⚙ del módulo.** Los `[Module]Header` dejan el botón ⚙ de `titleActions` y publican `settings: { label, open }` vía `PageHeader` → `HeaderProvider.moduleSettings`, que sobrevive a headers anidados sin `settings` y se descarta al cambiar de módulo. El modal y `?modal=settings` siguen en cada header.
5. **Un solo buscador.** `DashboardShell` monta un único `UniversalSearch` controlado; lo abren el riel, la fila móvil y Ctrl+K. Elegir un resultado lo abre con `openEntity` (pestaña de registro, ADR-0152) y cierra el panel activo del riel; ya no navega a una URL armada por el backend.

### Enmienda 3 (2026-11-30) — Punto de Venta en el pie y riel con fondo neutro

Aplica sobre el punto 4 de la Decisión, la Enmienda 1 (punto 3) y la Enmienda 2 (punto 1).

1. **Punto de Venta en el pie.** `SidebarQuickActions` sale del bloque superior y se renderiza en el pie del panel, inmediatamente sobre Configuración global y Cuenta. El bloque superior solo se monta en móvil para la fila de herramientas (`toolRow`); en desktop esas herramientas siguen en el riel derecho. POS conserva su permiso (`sales.view_dashboard_sales`).
2. **Fondo del riel derecho.** `ToolRail` en variante `rail` usa `bg-muted/30`, el mismo fondo de `ModuleSidebarPanel`, en lugar de `bg-cyan/10`. Los estados hover/activo mantienen el acento cyan para distinguir la herramienta activa; la variante `row` del menú móvil sigue sin fondo propio.

### Enmienda 4 (2026-11-30) — herramientas en la barra de pestañas y solapa en las pestañas inactivas

Aplica sobre la Enmienda 2 (puntos 1 y 3) y la Enmienda 3 (punto 2).

1. **Sin riel derecho.** Se elimina `ToolRail` y el `<aside>` de 52 px de `DashboardShell`. `WorkspaceTools` lleva Buscar, Calculadora, Bandeja y el ⚙ del módulo activo al extremo derecho de `WorkspaceTabBar`, con el marcador `data-tool-rail` para conservar los clics bajo un overlay bloqueante. La fila móvil del `Sheet` desaparece: las cuatro acciones están siempre en la barra.
2. **Overlays a ancho completo.** `--tool-rail-width` queda fijo en 0 y el scrim de los overlays bloqueantes arranca en `--header-height`, de modo que la barra sigue visible y operable.
3. **Pestañas inactivas con solapa.** Fondo `bg-muted/30` con `border-border/60`; la esquina superior derecha se recorta 6 px sobre una altura `h-9` (≈10°) y el recorte se rellena con el color del borde para emular una solapa de archivado. La pestaña activa conserva `bg-card` y `rounded-tr-md`.
4. **Estados neutros.** Al desaparecer el fondo cyan, hover y activo de las herramientas pasan a `foreground/5` y `bg-accent` (sin tinta Layer 1).

### Enmienda 5 (2026-11-30) — herramientas como modales y pestañas sin tope

Sustituye los puntos 1–3 de la Enmienda 4 y el punto 3 de la Enmienda 2.

1. **Cuatro modales consistentes.** Buscar (`md`), Calculadora de Costos (`2xl`), Bandeja de Entrada (`md`, igual que el buscador) y la configuración del módulo se abren con `BaseModal`. Se retiran `CostCalculatorDrawer` y `TaskInboxSidebar` (`CollapsibleSheet` con `blockingOverlay`); `useToolPanels` pasa a gestionar tres booleanos excluyentes. El marcador `data-tool-rail` y el token `--tool-rail-width` quedan como legado sin consumidores.
2. **Pestañas sin límite.** `GlobalModalProvider` ya no recorta a 8 pestañas. `WorkspaceTabBar` permite que cada pestaña se comprima hasta `min-w-12` y, a partir de ahí, la fila se desplaza horizontalmente; al abrir o cambiar de pestaña, la activa se centra en el área visible (`scrollIntoView`).
3. **Solapa de 15° en todas.** Activas e inactivas llevan `rounded-tr-md` y un recorte de 10 px sobre `h-9` (≈15°). El hueco trasero se pinta `bg-muted/30`, igual que la barra. Las inactivas solo llevan borde arriba, izquierda y derecha (`border-x border-t`), sin borde inferior; la cruz de cierre no muestra fondo en hover.
4. **Sin separador inicial.** `WorkspaceTools` elimina la línea divisoria a la izquierda del grupo; se conserva únicamente la separación entre la Bandeja y el ⚙ del módulo.

### Enmienda 6 (2026-12-12) — atajo de tema en el menú de Cuenta

Aplica sobre el punto 4 de la Enmienda 1 y `docs/20-contracts/module-layout-navigation.md` §2.1.

1. **Atajo de tema.** El dropdown de Cuenta añade, bajo Perfil, una fila `Tema` con tres opciones de ícono (claro `Sun`, oscuro `Moon`, sistema `Monitor`). La preferencia es la misma de Configuración de cuenta (`useThemeSync`, PATCH a `/core/auth/me/`): ambas superficies comparten estado y persistencia.
2. **Control accesible dentro del menú.** Se implementa con `DropdownMenuRadioGroup`/`DropdownMenuRadioItem` (`menuitemradio`), con las tres opciones en íconos alineadas a la derecha, no con `ToggleGroup`: el menú de Radix bloquea `Tab` y su roving focus solo recorre ítems registrados, así que un `ToggleGroup` quedaría inalcanzable con teclado. `onSelect` con `preventDefault` mantiene el menú abierto para comparar temas.
3. **Configuración de cuenta intacta.** La sección de Preferencias conserva sus tres opciones; el atajo no la sustituye.
4. **Alineación.** El menú se abre arriba de la fila de Cuenta y sin separadores internos; Perfil y Cerrar Sesión llevan el ícono a la derecha, y el atajo usa íconos del mismo tamaño que los de esas acciones.

## Consecuencias

### Positivas

- Una sola columna decide módulo y vista; se elimina la duplicidad de selector.
- Las cuatro acciones globales más usadas quedan juntas y siempre visibles, sin depender del scroll del árbol.
- La identidad de la empresa tiene presencia permanente en el shell, como en el login.

### Negativas

- El panel con todos los módulos es más largo; el área con scroll crece y el módulo activo queda más abajo en la lista.
- La cabecera deja de nombrar el módulo activo; ese contexto se lee ahora en la fila marcada del primer nivel y en la barra de trabajo.
- Se reemplaza ADR-0079 §1 y enmienda 1.6; `ModuleRail.tsx` y sus referencias desaparecen.

## Alternativas consideradas

- **Mantener el riel de iconos y añadir el selector al panel.** Rechazado: duplica la navegación de módulos y conserva dos columnas para una sola decisión.
- **Panel de 280 px (56 + 224) al eliminar el riel.** Rechazado: prioriza la densidad del contenido sobre el ancho del chrome.
- **Cabecera con el módulo activo y la empresa en el pie.** Rechazado: la empresa es identidad persistente; el módulo ya se lee en el primer nivel.

## References

- `frontend/components/layout/DashboardShell.tsx`
- `frontend/components/layout/ModuleSidebarPanel.tsx`
- `frontend/components/layout/ModuleNavTree.tsx`
- `frontend/components/layout/module-nav-fallback.ts`
- `frontend/components/layout/SidebarQuickActions.tsx`
- `frontend/components/layout/WorkspaceTools.tsx` (Enmiendas 2–5)
- `frontend/components/layout/WorkspaceTabBar.tsx` (Enmiendas 4–5)
- `frontend/components/tools/CostCalculatorModal.tsx` (Enmienda 5)
- `frontend/features/workflow/components/TaskInboxModal.tsx` (Enmienda 5)
- `frontend/components/layout/UserSidebarMenu.tsx`
- `frontend/hooks/useThemeSync.ts` (Enmienda 6)
