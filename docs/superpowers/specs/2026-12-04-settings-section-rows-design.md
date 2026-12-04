# Configuración global con `Section` + `Section.Row`

Fecha: 2026-12-04 · Rama: `feat/settings-global-section-rows` · Estado: por aprobar

Base: `~/.opencode/plan/2026-12-04-settings-section-migration-plan.md` (inventario por campo y por tab).
Donde ambos difieran, manda este documento.

## Intención

La configuración global debe verse y comportarse como las configuraciones de módulo ya migradas
(referencia: `SalesSettingsView`, `RcvSettingsView`): una cabecera de sección y una fila por ajuste,
con `Switch`, `ToggleGroup` segmentado y selectores inline en `control`.

- **No es objetivo:** cambiar API, esquemas Zod, autosave, permisos ni textos de validación.
- **Sería un fracaso:** perder un campo o un comportamiento, o filas ilegibles en pantallas angostas.

## Enfoques

| Enfoque | A favor | En contra |
|---|---|---|
| **Por fases con piloto (elegido)** | Los problemas del patrón aparecen antes de replicarlos | Más revisiones |
| Todo de una vez | Menos idas y vueltas | Un error de diseño se repite en las tres vistas |

## Fases

Cada fase termina con revisión en navegador antes de seguir.

0. **Base compartida**
   - `Section.Row` gana una prop opcional `stackControl` que apila título y control cuando la fila es
     angosta (container query, no breakpoint de ventana, porque las vistas viven dentro de un modal).
     Sin la prop nada cambia, así que las vistas ya migradas quedan igual.
   - ADR-0174 y actualización de `docs/20-contracts/component-section.md`: los **ajustes** (clave–valor
     con autosave) usan `Section.Row` con control; los **formularios** de alta/edición siguen con
     `Section.Header` + formulario propio.
   - `AccountSelector`: conservar la prop `ariaLabel` ya escrita.
1. **Empresa (piloto)**: se reescribe `CompanySettingsView.tsx` desde la versión commiteada.
2. **Workflow** (aprobaciones, tareas, notificaciones, políticas y su modal).
3. **Cuentas contables** (Estructura + 8 tabs, 72 mapeos).

Las fases 2 y 3 siguen el plan base, con los ajustes de abajo.

## Fase 1: Empresa

**General**

- Sección «Datos de la empresa»: contacto vinculado (selector de contactos canónico, con opción de quitar)
  y los 5 campos que el contacto completa: razón social, RUT, dirección, email, teléfono. Estos 5 se siguen
  ocultando cuando hay contacto vinculado. Sin botones de sincronizar ni editar ficha (ajuste tras el
  piloto): el servidor copia los datos del contacto al guardar y cuando el contacto cambia.
- Sección «Información comercial»: nombre de fantasía, giro, sitio web.
- La descripción de la fila de contacto cambia según esté vinculado o no (reemplaza el párrafo de ayuda).
- Se conserva: traer los datos al elegir contacto, limpiar los 5 campos al desvincular, formato de RUT,
  y mensajes de error por campo.

**Identidad visual**

- Logo: fila con miniatura en `leading` y acciones Cambiar / Eliminar (subir si no hay logo).
- URL externa: fila con input.
- Color de marca: fila con selector de color + input hexadecimal.

**Listo cuando:** `type-check` y `lint` pasan; sin `Labeled*`, `FormStack` ni grids en el archivo; su
entrada del baseline `form-surfaces` desaparece; pruebas nuevas cubren vincular, desvincular, formato de
RUT y ocultamiento; revisado en navegador, con y sin contacto, a ancho completo y angosto.

## Ajustes para las fases 2 y 3

- `AccountSelector variant="inline"` ignora `error` y `className`: cada fila pone su ancho y muestra su
  mensaje de error.
- La ayuda informativa va en la `description` de la sección. `Section.Note` queda solo para advertencias
  reales (muestra un triángulo).

## Queda a criterio de quien implementa

Anchos de cada control, umbral exacto de apilado, iconos de sección y estructura de las pruebas.
