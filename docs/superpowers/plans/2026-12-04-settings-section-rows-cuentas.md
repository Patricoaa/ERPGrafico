# Section.Row en configuración global: Cuentas contables — Plan

**Spec:** `docs/superpowers/specs/2026-12-04-settings-section-rows-design.md` (fase 3). Ejecución directa, pedida por el usuario («y después lo que queda por migrar»).

1. `AccountRow` (nuevo, `features/settings/components/`): misma firma que `AccountField`; `Section.Row stackControl` + `AccountSelector variant="inline" ariaLabel={label}` + error de la fila. El disparador inline de `AccountSelector` lleva borde, como los de usuario y grupo.
2. `UnifiedAccountsView`: cada bloque `h2` + grid pasa a `Section title/description` con los mismos textos, orden y grupos. El bloque de movimientos POS se divide en 3 secciones (sus subtítulos actuales). Estructura: fila `stat` para la vista previa, `Select` para niveles y separador, 5 filas de prefijos y una fila con la acción IFRS.
3. Sin cambios en esquemas, hooks, autosave ni mapeo de datos.

**Pruebas:** por pestaña, número de filas y que seleccionar en todas las filas guarde cada campo del esquema; Estructura: vista previa, guardado y confirmación IFRS. Además, comparación automática de `(name, label, accountType)` contra la versión anterior.
