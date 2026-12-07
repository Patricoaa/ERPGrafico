---
layer: 20-contracts
doc: component-button
status: active
owner: frontend-team
last_review: 2026-12-07
stability: contract-changes-require-ADR
---

# Button

El sistema de botones de ERPGrafico es una **jerarquía de 3 capas**. Pertenecen al nivel **Atomic Elements** de la jerarquía de radios (`rounded-sm`), con la excepción documentada de los botones de toolbar como `ToolbarCreateButton` que usan `rounded-md` para alinearse visualmente con los inputs de filtros compactos. Elegir la capa correcta es obligatorio; crear un botón ad-hoc con estilos en línea está **prohibido**.

---

## 1. Jerarquía de 3 Capas

```
Capa 1 — Primitiva base:   components/ui/button.tsx          (shadcn/ui)
Capa 2 — Acciones de ERP:  components/shared/ActionButtons.tsx (Submit/Cancel/Danger/IconButton)
                           construidos directamente sobre la Capa 1 (ADR-0088)
Capa 3 — Acciones de toolbar: components/shared/ToolbarCreateButton.tsx
```

**Regla de uso:** Usar siempre la capa **más específica** que aplique. Solo bajar a la capa anterior cuando la superior no cubre el caso.

---

## 2. Capa 1 — Primitiva `Button` (`@/components/ui/button`)

Variantes disponibles (definidas por CVA):

| Variante       | Visual                                | Cuándo usar en ERP |
|----------------|---------------------------------------|--------------------|
| `default`      | Fondo `primary`, texto blanco         | Acción principal de una vista (Crear, Confirmar, Procesar) cuando **no** hay un wrapper de Capa 2 |
| `destructive`  | Fondo rojo, texto blanco              | Eliminar (sólo si no se puede usar `DangerButton`) |
| `outline`      | Borde, fondo transparente             | Acción secundaria neutral (Cancelar **sólo si** no se usa `CancelButton`) |
| `secondary`    | Fondo `secondary`                     | Acción alternativa de menor jerarquía (ej. "Vista previa") |
| `ghost`        | Sin fondo, hover suave                | Acciones terciarias en tablas, íconos de contexto |
| `link`         | Solo texto subrayado                  | Navegación en línea dentro de texto corrido |
| `unstyled`     | Ninguno: el DOM es el de `<button>`   | Controles que no son botones de acción (ADR-0184), ver abajo |

### `variant="unstyled"` (ADR-0184)

Para elementos pulsables que traen todo su aspecto: filas seleccionables, cabeceras plegables, anillos de selección, entradas de navegación o controles incrustados en un campo. No añade clases, atributos ni `type`, y `size` no se aplica: hay que pasar `type="button"`.

**No** sirve para acciones (guardar, crear, eliminar, cancelar): esas usan la Capa 2 o una variante con estilo.

Tamaños disponibles:

| Size       | Altura | Uso típico                      |
|------------|--------|---------------------------------|
| `default`  | 40px (`h-control-lg`)   | Botones estándar en modales/forms |
| `sm`       | 36px (`h-control-md`)   | Toolbars, filtros, acciones de fila |
| `lg`       | 48px (`h-control-touch`)   | CTAs destacadas de página       |
| `icon`     | 40×40  | Botón cuadrado con solo ícono   |
| `icon-sm`  | 36×36  | Ícono en tabla/sidebar          |
| `icon-lg`  | 48×48  | Ícono en hero                   |

> **Nota:** `asChild` permite delegar el renderizado a un componente hijo (ej. `Link`). Solo usar para casos de navegación.


> **Alturas por rol (ADR-0142 D4):** los tamaños de `Button` e `IconButton` usan las utilidades `h-control-{xs,sm,md,lg,touch}` / `size-control-{…}` (28/32/36/40/48 px a `--k = 1`), no literales `h-N`. `cn()` conoce estas utilidades: `className="h-control-touch"` reemplaza al rol por defecto. Con `data-input="touch"` (o `auto` + puntero grueso) el piso `--hit-role-min` sube todos los roles a 48 px.

---

## 3. Capa 2 — `ActionButtons` (`@/components/shared`)

**Importación única:** `import { SubmitButton, CancelButton, DangerButton, IconButton } from "@/components/shared"`

Estos wrappers son la **forma correcta** de manejar acciones semánticas de ERP. Se construyen directamente sobre `ui/button.tsx` (Capa 1, ver ADR-0088) y adoptan automáticamente: altura `h-control-md` (36px), tipografía `text-3xs`, peso `font-black`, `uppercase` y `tracking-widest`. Incluyen spinner automático, íconos de precisión y `type` correcto.

### `SubmitButton` — Guardar / Procesar / Confirmar

```tsx
// Caso más simple — sin ícono por defecto
<SubmitButton loading={isPending}>Guardar</SubmitButton>

// Con texto personalizado e ícono explícito
<SubmitButton loading={isCreating} icon={<PlusCircle className="w-4 h-4" />}>
  Crear Orden
</SubmitButton>

// Procesar — cambia el label pero mismo componente
<SubmitButton loading={isProcessing} icon={<Zap className="w-4 h-4" />}>
  Procesar Producción
</SubmitButton>

// Submit de formulario asociado (patrón de Drawer/Modal)
<SubmitButton type="submit" form="product-form" loading={isSaving}>
  Guardar Cambios
</SubmitButton>
```

| prop      | tipo           | default | notas |
|-----------|----------------|---------|-------|
| `loading` | `boolean`      | `false` | Muestra spinner, deshabilita el botón |
| `icon`    | `ReactNode`    | —       | Sin icono por defecto; se oculta mientras `loading=true` |
| `children`| `ReactNode`    | `'Guardar'` | Texto del botón |
| `type`    | `string`       | `'submit'`  | Atributo nativo |

### `DangerButton` — Eliminar / Anular

```tsx
<DangerButton loading={isDeleting} onClick={handleDelete} />
<DangerButton loading={isVoiding} onClick={handleVoid}>Anular Orden</DangerButton>
```

| prop      | tipo        | default      | notas |
|-----------|-------------|--------------|-------|
| `loading` | `boolean`   | `false`      | Spinner durante la operación |
| `children`| `ReactNode` | `'Eliminar'` | |
| `type`    | `string`    | `'button'`   | Evita submit accidental |

### `CancelButton` — Cancelar / Cerrar

```tsx
<CancelButton onClick={onClose} />
<CancelButton onClick={onClose}>Volver</CancelButton>
```

> Internamente usa `variant="outline"`. NO reimplementar con `<Button variant="outline">Cancelar</Button>`.

### `IconButton` — Editar / Expandir / Acción inline de tabla

```tsx
<IconButton onClick={() => setEditMode(true)}>
  <Edit2 className="w-4 h-4" />
</IconButton>
```

> Aplica `variant="ghost"`, `size="icon"` y `hover:scale-110`. No usar `<Button size="icon" variant="ghost">` directamente para acciones de tabla. Usar el prop `circular` para iconografía redonda.

```tsx
<IconButton circular>
  <Settings className="w-4 h-4" />
</IconButton>
```

### ~~`ActionSlideButton`~~ — eliminado (ADR-0088)

El botón cinético con animación slide-in fue **retirado por completo** (archivo, export y variante muerta `ghost-cmyk`). Destinos de migración:

| Uso anterior | Destino |
|---|---|
| Submit de formulario (default `cmyk` / `primary`) | `SubmitButton` |
| `variant="destructive"` | `DangerButton` |
| `variant="success"` / `warning` puntual | `SubmitButton`/`DangerButton` + `className="bg-success…"` / `"bg-warning…"` |
| `variant="muted"` | `Button variant="outline"` (o `SubmitButton variant="outline"` si hay `loading`) |
| `size="icon"` | `IconButton` |
| Target táctil POS (`touchMode`, antes `size="lg"`) | `SubmitButton className="h-control-touch px-6 text-xs"` |

---

## 4. Capa 3 — `ToolbarCreateButton` (`@/components/shared`)

Para el botón **"+ Nueva entidad"** en toolbars de listas.

```tsx
// Abre modal
<ToolbarCreateButton label="Nueva Orden" icon={PlusCircleIcon} onClick={handleOpen} />

// Navega a una ruta
<ToolbarCreateButton label="Nuevo Producto" href="/inventory/products/new" />
```

> Ya incluye estilos de `size="sm"` (`h-control-md`), `text-xs`, `font-semibold`, `tracking-widest` y `shadow-card`. Es una excepción de la superficie toolbar (no es un botón de footer de formulario). No pasar `className` para sobreescribir estos estilos salvo casos excepcionales.

---

## 5. Matriz: Acción ERP → Componente correcto

| Acción ERP                | Componente correcto              | Variante/Config               |
|---------------------------|----------------------------------|-------------------------------|
| Crear entidad (toolbar)   | `ToolbarCreateButton`            | default                       |
| Crear entidad (modal)     | `SubmitButton`                   | default (relleno)             |
| Guardar formulario        | `SubmitButton`                   | `icon=<Save/>` (default)      |
| Procesar / Confirmar      | `SubmitButton`                   | `icon=<Zap/>` o `<Check/>`   |
| Eliminar entidad          | `DangerButton`                   | default                       |
| Anular documento          | `DangerButton`                   | `children="Anular"`           |
| Cancelar / Cerrar modal   | `CancelButton`                   | default                       |
| Editar inline (tabla)     | `IconButton`                     | con `<Edit2/>`                |
| Expandir fila             | `IconButton`                     | con `<ChevronDown/>`          |
| Acción navigation link    | `Button asChild` + `<Link>`      | `variant="link"` o `"ghost"`  |
| Acción secundaria de vista| `Button`                         | `variant="outline"`           |
| Acción terciaria / ghost  | `Button`                         | `variant="ghost" size="sm"`   |
| CTA final de wizard       | `Button`                         | `variant="default"` (directo) |

---

## 6. Uso en modales — footer estándar

El footer de todos los modales que usan `BaseModal` debe usar **obligatoriamente** `FormFooter` (importado de `@/components/shared`) para garantizar consistencia y la correcta alineación y distribución de las acciones (nunca usar un `<div>` raw):

```tsx
footer={
  <FormFooter
    actions={
      <>
        <CancelButton onClick={() => onOpenChange(false)} />
        <SubmitButton loading={isPending} form="my-form-id">
          Guardar
        </SubmitButton>
      </>
    }
  />
}
```

---

## 7. Anti-Patrones a Evitar 🚫

### ❌ Nunca usar `<button>` nativo en features

```tsx
// MAL — sin accesibilidad, sin design system
<button className="bg-blue-500 text-white px-4 py-2" onClick={save}>Guardar</button>

// BIEN
<SubmitButton loading={isSaving}>Guardar</SubmitButton>
```

### ❌ Nunca replicar el estado de carga manualmente

```tsx
// MAL — 4 líneas innecesarias, inconsistencia de animación
<Button disabled={loading}>
  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
  Guardar
</Button>

// BIEN — 1 línea
<SubmitButton loading={loading}>Guardar</SubmitButton>
```

### ❌ Nunca crear `CustomButton` locales

Si un botón tiene un estilo recurrente que no existe en las 3 capas, proponer su adición a `ActionButtons.tsx` (requiere ADR). No crear `MyFeatureButton.tsx`.

### ❌ Prohibido re-estilizar variantes con `className` largas

```tsx
// MAL — rompe la consistencia; esta es la variante "ghost" disfrazada
<Button variant="outline" className="h-control-md px-4 text-3xs font-black uppercase tracking-widest 
  bg-transparent border border-primary/30 text-primary hover:bg-primary/10 
  transition-all rounded-full shadow-none">
  Agregar
</Button>

// BIEN — si el botón es "crear" en toolbar
<ToolbarCreateButton label="Agregar" onClick={...} />
```

### ❌ Prohibido usar `variant="ghost"` para "Cancelar"

```tsx
// MAL — "ghost" no tiene suficiente contraste semántico para cancelar
<Button variant="ghost" onClick={onClose}>Cancelar</Button>

// BIEN
<CancelButton onClick={onClose} />
```

---

## 8. Checklist pre-PR

- [ ] ¿Usé `SubmitButton` para acciones afirmativas con estado de carga?
- [ ] ¿Usé `DangerButton` para eliminar/anular?
- [ ] ¿Usé `CancelButton` para cerrar/cancelar modales?
- [ ] ¿Usé `IconButton` para acciones inline de tablas?
- [ ] ¿Usé `ToolbarCreateButton` para el CTA de crear en toolbars?
- [ ] ¿No hay `<button>` nativo en ningún `.tsx` de features?
- [ ] ¿No hay `Loader2` ad-hoc dentro de un `<Button>`?
- [ ] ¿No hay `className` con más de 3 utilidades de estilo en un `<Button>`?
